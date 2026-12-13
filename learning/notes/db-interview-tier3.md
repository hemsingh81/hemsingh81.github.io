---
title: Interview bank · Tier 3, billion-row scale, deadlock forensics and zero-downtime migrations
track: Databases in Depth
date: 2026-12-02
summary: Eighteen principal-level database scenarios, from sharding a 50-billion-row order store and reading a real deadlock graph to wraparound triage, live partition key changes and multi-region writes, each answered with ShopScale diagrams, red flags and 3 a.m. follow-ups.
---

## In short

Tier 1 checked that you know what a clustered index is. Tier 2 checked that you can fix parameter sniffing, read an MVCC timeline and pick a Cosmos DB partition key. Tier 3 checks whether **you can be trusted with a company's data tier on its worst night**: the night the order store outgrows one machine, the night a deadlock graph lands in your inbox at 03:00, the night a 2-billion-row migration has to finish before the shops open.

These 18 questions (Q39 to Q56) are what a principal database architect, a staff data engineer or a database reliability lead gets in the final round. They are scenario questions. There is rarely one right answer, but there are clearly better and worse ones. The difference is almost always **judgement**: what you measure first, what you refuse to do in a panic, and how you keep every step reversible.

Every answer uses **ShopScale**, the e-commerce and fintech platform from this track. It runs:

- **Azure SQL Database** for orders and checkout, now on Hyperscale;
- **Azure Database for PostgreSQL flexible server** for the payments ledger and events;
- **Azure Cosmos DB for NoSQL** for the catalogue, carts and sessions;
- a legacy on-premises **SQL Server** order warehouse that is about to move to Azure.

Its data has grown from 10,000 rows to **50 billion**. All money amounts are in US dollars and are illustrative.

The questions are grouped into four parts:

- **Part 1**, scale (Q39 to Q42)
- **Part 2**, forensics (Q43 to Q48)
- **Part 3**, migrations (Q49 to Q53)
- **Part 4**, architecture (Q54 to Q56)

If a term here is new to you, go back to [Tier 1](#db-interview-tier1) and [Tier 2](#db-interview-tier2) first. The [cheat sheet](#db-cheatsheet) has the numbers you will want in your head.

## How principal-level database answers differ

A senior engineer knows how to fix the slow query. A principal knows **which queries matter to the business, what the fix costs on the write path, what breaks at ten times the load, and how to undo it at 03:00**. Prakash Bhandari, ShopScale's CTO, puts it like this when he interviews architects:

> **Prakash:** "I don't need someone who can recite isolation levels. I need someone who can tell me why checkout was slow last night, what we're changing, what that change costs us, and how we'll know if it made things worse."

| Lens | Senior answer | Principal answer |
|---|---|---|
| **Evidence** | "I think it's the index" | Starts from waits, plans, RU charges and log rate, and says which number would prove them wrong |
| **Scale** | "Shard it" | Asks whether sharding is needed at all, and what the measured ceiling is |
| **Engines** | Has a favourite | Compares Azure SQL, PostgreSQL and Cosmos DB against the workload's invariants |
| **Trade-offs** | Speeds up the read | Prices the read fix against write cost, log growth, storage, RUs and team skill |
| **Failure** | Fixes the bug | Asks what else holds the same lock, the same xmin or the same partition |
| **Change** | Runs the `ALTER` | Designs expand, migrate, contract, with a rollback at every step |
| **Incidents** | Restarts things | Stabilises first, preserves evidence, then fixes the root cause |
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

> **Aha!** Step 6 separates principals from seniors. Any engineer can design a migration that works when everything goes right. A principal designs the one that still works when step four fails at 03:00 and the person on call has never seen the runbook.

### How these answers are scored

Interviewers at this level usually look for four things:

1. **Evidence first:** did you ask for the deadlock graph, the Query Store history or the partition metrics before you proposed a fix?
2. **Depth on demand:** when pushed, can you go down to the page, the lock mode, the transaction ID or the RU charge?
3. **Reversibility:** is every step something you can stop, pause or undo?
4. **Communication:** could both Narendra Bhide in finance and a junior developer follow you?

Each question below has a **Short answer**, a **Full answer** with ShopScale diagrams, **What great candidates add**, **Red flags**, and two or three **Interviewer follow-ups** that test the 3 a.m. edge cases.

---

## Part 1 · Scale

### Q39. ShopScale's order store is heading for 50 billion rows across `dbo.Orders` and `dbo.OrderLines`. Do you shard it, and if so, how: Hyperscale, elastic clusters (Citus), application sharding or Cosmos DB?

**Short answer:** First split the problem. 50 billion rows is a **storage and history** problem; the **write rate** is a different problem, and only the write rate forces sharding. Keep the hot order path on **Azure SQL Hyperscale** (one writer, page servers for size, named replicas for reads) with monthly partitioning, move history reads to a read model and analytics to a lake. Plan a **merchant-sharded** design for the day the measured write load nears the primary's ceiling. Elastic clusters (Citus) are the right answer if the store is already PostgreSQL. Cosmos DB is the right answer for the order **read model**, not for the transactional core.

**Full answer:**

Start by refusing the framing. "50 billion rows" sounds like a sharding problem, but rows at rest cost storage, not throughput. What actually matters:

| Question | ShopScale's answer (illustrative) |
|---|---|
| How much data is **hot**? | About 3% of orders are from the last 90 days, and 95% of reads touch them |
| What is the **peak write rate**? | About 40,000 order-line inserts a second during a flash sale |
| What is the **transaction boundary**? | One merchant: an order and its inventory reservation commit together |
| What are the **read paths**? | Checkout (hot), "my orders" (buyer history), merchant dashboards, finance reconciliation |
| What do the **people** know? | Gangadhar Shenoy's team knows SQL Server deeply. Kamala Sundaram owns PostgreSQL for the ledger only |

Now compare the four options on that workload:

| Option | How it scales | What it costs you | Fit for ShopScale's order core |
|---|---|---|---|
| **Hyperscale** | Storage scales out through page servers; reads scale through up to 30 named replicas; **one primary** takes all writes | A single writer's log rate is the ceiling (check the current docs for the documented cap) | Strong now: same engine, same skills, no application changes |
| **Elastic clusters (Citus)** | Rows are distributed by a distribution column across worker nodes; co-located tables join locally; online rebalancing | A cross-engine migration of the core order store, plus distributed-query habits | Right if the store were PostgreSQL already. Here, a huge migration to buy headroom you don't need yet |
| **Application sharding** | Many Azure SQL databases, a shard map, routing in code | You own routing, resharding, cross-shard queries and fleet operations | The long-term answer for write scale, built when the numbers say so |
| **Cosmos DB** | Partitions split automatically; near-unlimited aggregate throughput | Multi-document ACID only inside one logical partition; RU cost on 50 billion documents; merchant reports fan out | Great for the `orders-view` read model; wrong for checkout plus inventory in one transaction |

The recommendation is a split by **access path**, not one engine for everything:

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

Three moves make the single writer last much longer:

1. **Partition `dbo.Orders` and `dbo.OrderLines` by month** on the same partition function. Old months switch out as a metadata operation and land in the lake. The live table stays near 1.5 billion rows, not 50.
2. **Move history reads off the primary.** The `orders-view` container is fed from the transactional outbox (see the [outbox chapter's insight](#messaging-outbox/h-the-insight-make-it-one-write)), so "my orders" never touches the order store.
3. **Cut log generation per order.** Ever-increasing clustered keys instead of random GUIDs (the week-1 crisis), fewer non-clustered indexes on the hot tables, and set-based inserts of order lines.

Then put a number on the ceiling. Gangadhar tracks `avg_log_write_percent` in `sys.dm_db_resource_stats` at every peak. The rule you agree with Prakash: **when peak log write reaches 60% of the cap two sales in a row, sharding work starts**. That gives the team two quarters of warning instead of a 03:00 surprise.

When that day comes, shard **by merchant**, because the merchant is the transaction boundary (Q40), and build it as deployment stamps (see [deployment stamps](#dp-geode-stamps/h-pattern-deployment-stamps)). Each stamp is a Hyperscale database holding a set of merchants.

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
- They separate **storage scale**, **read scale** and **write scale**, and name a different tool for each.
- They mention that sharding moves complexity into the application for ever: cross-shard reports, resharding, fleet-wide schema changes and per-shard backups.
- They size it roughly: 50 billion rows at a few hundred bytes each, plus indexes, is tens of terabytes. They hedge Hyperscale's maximum size ("check the current docs; sources say 100 or 128 TB") instead of quoting it confidently.
- They link sharding to **cost per order**, not just to throughput.

**Red flags:**
- "50 billion rows, so we need NoSQL." Row count is not a reason to change engine.
- Choosing Cosmos DB for the transactional core without mentioning that multi-document transactions only work inside one logical partition.
- Proposing a cross-engine rewrite of the order store with no measured ceiling.
- Not asking what fraction of the data is hot.

**Interviewer follow-up:** *It's Black Friday, 02:00. The Hyperscale primary is pinned at its log write limit and checkout latency is climbing. Sharding is two quarters away. What do you do tonight?*

**Answer:** Shed log, not orders. First, stop everything that writes and isn't checkout: index maintenance, statistics jobs that rebuild, backfills, the loyalty-points batch. Second, check `sys.dm_exec_requests` and Query Store for the top log generators; a single forgotten `UPDATE` without a `WHERE` on a big table can eat the budget. Third, if the queue in front of order creation exists, let it absorb the burst: accept the order, write it within seconds, not milliseconds (queue-based load levelling, see the [ticket-rail analogy](#services-scale/h-queue-based-load-levelling-the-restaurant-ticket-rail)). What I will **not** do at 02:00 is drop indexes I haven't measured, or scale to a different tier mid-peak without knowing how long the operation takes and what it does to connections. After the night, the post-incident review brings the sharding date forward with this evidence.

**Interviewer follow-up:** *Why not just put orders in Cosmos DB? It "scales infinitely".*

**Answer:** Aggregate throughput scales very well, but each **logical partition** is capped at 20 GB and about 10,000 RU/s, and transactions (transactional batch or stored procedures) only span **one** logical partition. Checkout writes an order and reserves inventory owned by the merchant. If the partition key is the merchant, the giant merchant 40017 is one logical partition that exceeds both limits. If it's the order, the inventory reservation crosses partitions and becomes a saga with compensation. Add the RU bill for 50 billion documents and fan-out for merchant reports, and Cosmos DB is a poor fit for the core. It's an excellent fit for `orders-view`, where each buyer's history is a natural partition.

**Interviewer follow-up:** *If ShopScale's order store had been on PostgreSQL, would you pick elastic clusters?*

**Answer:** Probably yes, when the write ceiling is close. Distributing `orders` and `order_lines` by `merchant_id` co-locates each merchant's rows on one node, so checkout transactions stay single-node, and small tables like currencies become reference tables copied to every node. Online rebalancing moves shards without an outage. The caveats I'd raise: queries that don't include the distribution column fan out to every node, cross-node transactions use two-phase commit with its own failure modes, and the giant merchant still lives on one shard unless you isolate it. I'd also check which Citus functions the managed service supports today, because managed offerings don't always expose every function.

---

### Q40. Choose the shard key for ShopScale's orders. Defend it against the obvious alternatives.

**Short answer:** **Merchant ID**, because the merchant is the transaction boundary: an order, its lines and its inventory reservation commit together, and merchant dashboards filter by it. Its weakness is skew (merchant 40017 alone is a large share of orders), so pair it with **virtual shards** and a hot-tenant escape hatch (Q42). Serve the buyer's cross-merchant history from a separate read model, and make order IDs **route themselves** so refunds don't need a lookup.

**Full answer:**

A shard key is the most expensive decision in the data tier, because changing it means moving every row. Score each candidate against five tests:

1. **Transaction locality:** do the rows that must change together land on one shard?
2. **Query locality:** do the most frequent queries hit one shard?
3. **Even spread:** of storage and, more importantly, of writes **at peak**.
4. **Stability:** the key's value never changes for a row.
5. **Growth:** no hot spot on the newest data.

| Candidate | Transactions | Queries | Spread | Verdict |
|---|---|---|---|---|
| `MerchantId` | Order plus inventory on one shard | Checkout and merchant dashboards local; buyer history fans out | Skewed by big merchants | **Chosen**, with skew handling |
| `CustomerId` | Inventory is the merchant's, so every checkout crosses shards | Buyer history local; merchant reports fan out | Even | Rejected: breaks checkout atomicity |
| `hash(OrderId)` | Inventory crosses shards | Everything except point lookups fans out | Perfect | Rejected: perfect spread, useless locality |
| `OrderDate` range | Fine | Time queries local | Every write hits the newest shard | Rejected: a hot spot by design |
| `MerchantId` then `CustomerId` | Local for the merchant | Local for both inside a merchant | Better for giants | A good second level for the hot tenant |

Here is the skew that makes the choice uncomfortable:

```mermaid
pie showData
  title Share of order lines by merchant, illustrative peak month
  "Merchant 40017" : 23
  "Next 20 merchants" : 22
  "Next 2,000 merchants" : 30
  "Long tail, 38,000 merchants" : 25
```

With 32 shards, a perfectly even shard holds about 3% of the load. Merchant 40017 alone would hold about 23%, close to a quarter. That's why the key is paired with two design choices:

**Virtual shards.** Hash `MerchantId` into, say, 4,096 **buckets**, and map buckets to physical databases in a shard map. Resharding then means moving buckets, never re-hashing every row (Q41). The giant merchant gets its own bucket mapped to its own database.

**Self-routing IDs.** Refunds and support tools arrive with only an order ID. Either keep an index table from `OrderId` to bucket (see the [index table pattern](#dp-sharding-index-static/h-pattern-index-table)) or embed the bucket in the ID itself. ShopScale's order IDs became 64-bit values whose top 12 bits are the bucket number, followed by a time-ordered sequence. The bucket bits make routing free, and the time ordering keeps inserts at the end of the clustered index instead of splitting pages.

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

For the basics of shard keys and consistent hashing, see [choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) in the System Design track. This answer assumes you have that.

**What great candidates add:**
- They test the key against **peak** distribution, not the yearly average. A flash sale concentrates writes on one merchant in a way that the monthly pie hides.
- They name the read paths the key makes expensive, and give each one a home (here, `orders-view` for buyers and the lake for finance).
- They note that a Cosmos DB hierarchical partition key (`/tenantId` then `/userId`, up to three levels) is the same idea in a managed form: the first level groups, the second level spreads.

**Red flags:**
- "Hash the order ID; it's perfectly balanced." Balance without locality turns every business query into a scatter-gather.
- Picking a key that can change, like a merchant's region or plan.
- Ignoring the giant tenant, or assuming it will "even out".

**Interviewer follow-up:** *Merchant 40017 grows from close to a quarter to 40% of all order lines. Your shard key is now wrong. What do you do?*

**Answer:** The key is still right; the **granularity** inside one tenant is what has to change. Give 40017 its own database first (a bucket move, Q41). If it outgrows one writer, sub-shard **inside** that tenant by a second-level key such as `CustomerId` hash, because for a single merchant the transaction boundary narrows: reserving stock for one SKU doesn't need to lock another buyer's order. Inventory then needs its own design, often a reservation service with per-SKU rows or sharded counters. This is exactly the shape of a hierarchical key, and it's why I'd design the shard map to allow a per-tenant override from day one.

**Interviewer follow-up:** *A developer suggests `CreatedAt` as the leading key "because most queries are recent".*

**Answer:** Recent-first queries are a **partitioning** concern inside a shard, not a sharding concern across shards. If time leads the shard key, every new write lands on the newest shard, which becomes the only hot one while the others idle. Inside each merchant shard, partition by month for cheap archiving and partition elimination. Across shards, distribute by merchant.

**Interviewer follow-up:** *Where does the bucket number come from for an order created before sharding existed?*

**Answer:** From the merchant, through the same hash function, because old orders still have a `MerchantId`. The ID-embedded bucket is an optimisation for new orders. For legacy IDs, the router falls back to a lookup table populated once during the migration, keyed by legacy order ID. The router must handle both forms for as long as legacy IDs exist in emails, receipts and partner systems, which in practice is years.

---

### Q41. Once the order store is sharded, ShopScale runs 32 shard databases. Two are running hot and you need to move merchants between shards, online, during trading hours. Walk me through it.

**Short answer:** Move one **bucket** (or tenant) at a time with the copy, catch-up, freeze, flip, fence pattern: bulk-copy the tenant's rows to the target, apply changes from change tracking or CDC until lag is near zero, freeze that tenant's writes for seconds, apply the tail, flip the shard map to a new version, and **fence** the old location so stale routers can't write there. Keep the source as a read-only rollback copy for a few days, then clean up.

**Full answer:**

Think of moving a shop to a new building while it stays open. You copy the stock in advance, keep a list of everything sold or delivered since, close the door for a minute, apply the last changes, change the sign on the street, and lock the old building so nobody delivers there by mistake.

The flow for one bucket:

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

Five details make this safe rather than lucky:

1. **Change capture starts before the copy.** Record the change-tracking version (or CDC LSN) first, then copy. Anything changed during the copy is replayed. Applying changes idempotently (upsert by primary key, deletes by key) makes a replay harmless.
2. **Convergence is a condition, not a hope.** If the change rate for the bucket is higher than the apply rate, catch-up never finishes. The controller only freezes after lag stays under a threshold for a fixed window, and it aborts the move if it can't converge within an hour.
3. **The freeze is per bucket, and short.** Writes for one bucket wait for a few seconds; the rest of the shard keeps trading. Clients see a retryable error or a short in-process wait.
4. **Fencing is enforced by the database, not by goodwill.** The source holds a tenant-state row. Every write procedure (or a trigger on the hot tables) checks it in the same transaction and fails with a specific error when the state is `Moved`. A pod with a stale map gets that error, refreshes and retries.
5. **Verification is business-shaped.** Row counts per table per day, a checksum per key range, and the sum of order totals per day. A count can match while amounts differ.

The bucket's life as a state machine, including the rollback edges:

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

How the other engines handle the same job:

| Engine | Who moves data | What you still own |
|---|---|---|
| **Azure SQL, app sharding** | You, as above | Everything: controller, fencing, verification |
| **Elastic clusters (Citus)** | The rebalancer moves shards using logical replication, with a short write block at the end | Choosing when to run it, watching replication lag, isolating giants |
| **Cosmos DB** | The service splits physical partitions automatically | Nothing for splits, but a logical partition can never be split. If one key value outgrows 20 GB, you need a new partition key (Q52) |

> **Watch out!** During a Cosmos DB physical partition split, the container's provisioned RU/s is spread over more partitions. A partition that was hot can end up with less throughput after the split than before, so a hot logical partition gets *worse*, not better.

**What great candidates add:**
- They make the shard map **versioned** and cached with a short lifetime, and they make routers fail closed when a fenced shard rejects them.
- They move the **smallest hot buckets first** to learn the runbook on low-risk tenants.
- They plan for foreign keys and identity: shards use non-colliding IDs (the bucket-in-ID design from Q40), so rows can move without being renumbered.
- They budget the extra log: a move generates log on the target and reads on the source, so they schedule big moves outside peaks.

**Red flags:**
- "Stop the application, copy, restart." That's not online.
- No fencing: "we'll update the config and restart the pods". Some pod will miss it.
- Verifying with row counts alone.

**Interviewer follow-up:** *The flip happened at 14:02. At 14:09 you find a pod that never refreshed its map and has been writing bucket 1187 orders to the old shard. Your fencing trigger was missing on `dbo.OrderLines`. What now?*

**Answer:** Stop the bleeding first: put the trigger in place (or revoke the API identity's write permission on the old shard for that bucket's rows through the state check), and recycle the stale pod. Then find the divergence: every row in bucket 1187 on the source with a modification time after 14:02. Those are real customer orders; they must not be lost or duplicated. Replay them to the target through the same idempotent apply, checking for key conflicts (with self-routing IDs, a duplicate ID means the same order). Then tell support which orders were affected in case customers saw odd confirmations. Afterwards: fencing coverage becomes a test in the move controller ("attempt a write to every table for the moved bucket on the source; expect rejection") that runs before the bucket is marked `Done`.

**Interviewer follow-up:** *Catch-up never converges for bucket 77 during trading hours. What are your options?*

**Answer:** Bucket 77 changes faster than you can apply. Options, in order: apply in parallel by table or by key range (as long as each key's changes stay in order); move it at a quieter hour; split the bucket into finer buckets first and move the busier half on its own; or accept a longer freeze for that one tenant, agreed in advance with the merchant. What I wouldn't do is freeze anyway and hope the tail is small.

---

### Q42. Merchant 40017 runs a flash sale and degrades checkout for every other merchant on its shard and in the shared services. Design hot-tenant isolation.

**Short answer:** Isolate at **every** shared layer, not just the database: admission (per-tenant rate limits and queues), compute (a dedicated pool for the giant), data (its own shard or stamp, and in Cosmos DB a hierarchical key that spreads it), background work (low priority), and the **shared dependencies** people forget (inventory, cache, identity, reference data). In Azure SQL Database you can't write your own Resource Governor rules, so data isolation means a separate database. In SQL Server or Managed Instance, Resource Governor workload groups are an extra lever.

**Full answer:**

A noisy neighbour is an availability problem for everyone who shares a resource with it. The fix is a bulkhead: a wall that stops one tenant's flood reaching the others. The trick is finding every shared room.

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
| **Admission** | Rate limit per merchant at the gateway, keyed on the merchant claim; a queue for order intake so bursts are smoothed | Protects every layer below |
| **Compute** | A dedicated node pool and deployment for the giant tenant's traffic | A Kubernetes topic; see the [Kubernetes and AKS track](#k8s-story) |
| **SQL data** | Its own database. In an elastic pool, set per-database min and max vCores so it can't take the whole pool | Azure SQL Database doesn't expose Resource Governor configuration to you. SQL Server and MI do, and SQL Server 2025 adds tempdb space governance |
| **PostgreSQL data** | In elastic clusters, isolate the tenant to its own shard and move that shard to its own node | Check which Citus isolation functions the managed service exposes |
| **Cosmos DB** | Hierarchical key `/tenantId` then `/userId` spreads one tenant over many physical partitions; priority-based execution marks background work low priority; burst capacity absorbs short spikes | Logical partition limits still apply per full key value |
| **Shared dependencies** | Inventory reservation, the product cache, session store and reference data each get their own limits | The layer people forget |

The last row is where ShopScale's sharding rehearsal broke. In the load test for a merchant 40017 sale, 40017's orders went to its own database and stayed fast, but the **shared inventory reservation procedure** was still on the shared shard, and 40017's SKUs were reserved there. The isolation stopped one floor below the fire.

> **War story:** A marketplace (not ShopScale) moved its biggest seller to a dedicated database and celebrated. The next sale took down search for everyone, because the seller's catalogue updates still flowed through one shared indexing queue with a single consumer. Isolation is a property of the whole request path, not of one database.

**Fairness under overload** is the other half. When the shared shard is busy, shed load per tenant in proportion to their share, not first-come-first-served. Otherwise the tenant sending the most requests wins the most capacity, which is exactly backwards.

**What great candidates add:**
- They decide **who** gets a silo with a policy (share of peak load, contract tier, compliance), not case by case.
- They mention that a dedicated stamp changes the cost per order for that tenant, and that finance (Narendra) should price it into the contract.
- They test isolation with a load test that floods one tenant and watches the **others'** latency.

**Red flags:**
- "Scale up the database." That raises the ceiling for the noisy tenant too; the neighbours still share it.
- Isolating only the database.
- Promising Resource Governor in Azure SQL Database.

**Interviewer follow-up:** *Another merchant is almost as big as 40017 but won't pay for a dedicated stamp. What do you do?*

**Answer:** Protect everyone else from it anyway, because isolation is for the neighbours, not a perk. It gets a strict rate limit and a lower priority for its background work, and its bucket is moved to the least-loaded shared shard. If its peak share crosses the policy threshold, it moves to a shared "large merchants" stamp with fewer, bigger tenants. The commercial conversation (pay for a dedicated stamp or accept limits) is for the account team, with the numbers I give them.

**Interviewer follow-up:** *Can you isolate a hot tenant inside one Cosmos DB container without creating a new one?*

**Answer:** Partly. With a hierarchical key, one tenant's data spreads across physical partitions by user, so its writes no longer land on one partition. Per-partition autoscale (dynamic scaling) lets hot partitions scale independently, priority-based execution throttles low-priority requests first, and burst capacity can absorb short spikes (it's not guaranteed). What you can't escape inside the container is the per-logical-partition limit for a single key value, and the fact that the container's provisioned throughput is shared. For hard guarantees, a separate container or account is the only real wall.

---
## Part 2 · Forensics

### Q43. Here is a real deadlock graph from Black Friday. Read it to me end to end, tell me the root cause, and fix it.

**Short answer:** Read it in four passes. **Victim** (who was rolled back), **processes** (what each session was running, in which isolation level, waiting for what), **resources** (which locks, who owns them, who waits), and then **draw the cycle**. Here, checkout and the inventory reservation job update the same `dbo.Inventory` rows in **opposite orders**. Fix the order (sort keys before updating), shorten the transactions, and make the victim's retry safe with an idempotency key. Under optimized locking in Azure SQL Database the cycle shows up on transaction ID (`XACT`) resources instead of key locks, but the root cause is the same.

**Full answer:**

Gangadhar captured it from the checkout database's Extended Events session and reproduced it the next morning on a test copy with optimized locking and RCSI switched off, because the graph reads more clearly that way (in Azure SQL Database, capture the database deadlock report event with your own Extended Events session or stream the Deadlocks diagnostic category to Log Analytics; check the current docs for the exact setup). It's trimmed but shaped like the real thing:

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

**Pass 1, the victim.** `process2a8`, spid 87, the checkout procedure. It had used 1,240 bytes of log; the rebalance job had used 48,612. SQL Server picks the victim by `DEADLOCK_PRIORITY` first and then by cheapest rollback, so the small checkout transaction lost. That's the worst outcome for the business: the customer-facing work was killed to save a batch job.

**Pass 2, the processes.** Both are explicit user transactions (`trancount="1"`) in **read committed** with locking reads, on the test copy with RCSI off. Both are waiting for a `U` (update) lock on a key in `PK_Inventory`, and the frame line numbers tell you which statement in each procedure.

**Pass 3, the resources.** Two key locks on the same index (same `hobtid`), with different key hashes, so two different rows. Checkout owns an `X` lock on one row and wants the other. The job owns `X` on the second row and wants the first.

**Pass 4, the cycle.**

```mermaid
flowchart LR
  P1["spid 87 checkout<br/>victim"] -->|"waits for U"| K2["Inventory row<br/>SKU 552, hash 8194"]
  K2 -->|"X owned by"| P2["spid 112 rebalance job"]
  P2 -->|"waits for U"| K1["Inventory row<br/>SKU 118, hash 61a0"]
  K1 -->|"X owned by"| P1
```

Map hashes to rows with `%%lockres%%` on a restored copy or while the rows are still there:

```sql
SELECT InventoryId, Sku, %%lockres%% AS lock_hash
FROM dbo.Inventory WITH (NOLOCK)            -- diagnostic only, never in application code
WHERE %%lockres%% IN (N'(8194443284a0)', N'(61a06abd401c)');
```

The timeline that produced it:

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

Checkout updated SKUs in **basket order** (118 then 552). The job walked SKUs in **warehouse-bin order** (552 then 118). Neither is wrong alone; together they form a cycle whenever they touch the same two rows.

**The fix, in layers:**

1. **One lock order.** Both procedures update inventory in ascending `InventoryId` order. For checkout, that means a single set-based `UPDATE` joined to a sorted table-valued parameter, or explicit sorting before a loop.
2. **Shorter transactions.** The job reserved 400 SKUs in one transaction. Batches of 50, committed separately, hold far fewer locks for far less time.
3. **Priority.** `SET DEADLOCK_PRIORITY LOW` in the job, so if a cycle still forms, the batch loses, not the customer.
4. **Safe retry.** Checkout retries error 1205 up to three times with jitter. The retry is safe because the order carries an idempotency key (see [how an idempotency key works](#services-resilience/h-how-an-idempotency-key-works)).

**On Azure SQL Database**, optimized locking (TID locking plus lock after qualification) is always on, and RCSI is on by default. Row locks are released after each row is modified; only the transaction ID lock is held to the end. That removes many reader and writer deadlocks, but **two writers updating the same two rows in opposite orders still deadlock**, because each waits on the other's transaction ID. The graph then shows `XACT` wait resources instead of `KEY` (shape only, check the current docs). Same reading method, same fix.

**What great candidates add:**
- They notice the victim choice and fix it with `DEADLOCK_PRIORITY`, because the business cares which side loses.
- They look at **every** deadlock of the past week, grouped by procedure pair, not just the one in the email. One pattern usually explains most of them.
- They mention that the frame line numbers and `sqlhandle` let you get the exact statement from the plan cache or Query Store.

**Red flags:**
- "Add `NOLOCK`." It doesn't affect writers' locks, and it reads uncommitted data.
- "Turn on retries" with no lock-order fix. Retries hide the cycle and multiply the load.
- Reading only the victim's statement.

**Interviewer follow-up:** *Another graph has only one spid in it, appearing as owner and waiter, with resources called `exchangeEvent`. What is that?*

**Answer:** An **intra-query parallelism deadlock**. The threads of one parallel plan wait on each other through exchange operators, and SQL Server resolves it by making one thread's work wait or by failing the query. It's a plan shape problem, not an application lock-order problem. Look at the plan for a parallel merge join or an order-preserving exchange over skewed data. Fixes: a better index so the plan doesn't need the parallel sort, a `MAXDOP` hint through a Query Store hint for that query, or current statistics so the estimates stop pushing the optimiser into a big parallel plan.

**Interviewer follow-up:** *Why do reader-writer deadlocks happen nightly on the on-premises warehouse but almost never in Azure?*

**Answer:** Different defaults. On-premises runs read committed with **locking** reads, so readers take shared locks and can deadlock with writers, the classic case being a key lookup: the reader holds `S` on the non-clustered index and wants the clustered row, while the writer holds `X` on the clustered row and wants to update the non-clustered index. In Azure SQL Database, RCSI means readers don't take shared locks, and optimized locking shrinks what writers hold. The fix on-premises is to enable RCSI after testing tempdb version-store capacity (Q47), or to make the reader's index covering so it needs no lookup.

**Interviewer follow-up:** *The deadlock rate is low, 20 a day. Product says ignore it. Do you?*

**Answer:** I check what each one costs. Twenty retried checkouts with idempotency are harmless. Twenty failed checkouts that the client doesn't retry are twenty lost orders and twenty angry customers a day. I'd also check the trend: deadlocks scale with concurrency squared, roughly, so 20 on a normal day can be 2,000 on Black Friday. The fix here is cheap; I'd ship it.

---

### Q44. 14:05 on Black Friday. Checkout p99 jumps from 250 ms to 9 seconds. CPU is at 30%, there are no deadlocks, and wait statistics are full of `LCK_M_U`. Diagnose it live.

**Short answer:** It's a **blocking chain**. Find the **head blocker** (the session blocking others but not blocked itself), see what it holds and what it's doing. The usual culprit is a **sleeping session with an open transaction**: code that started a transaction, updated inventory, then made a slow HTTP call before committing. Decide whether to kill it (and how long its rollback will take), then fix the root cause: no remote calls inside transactions, smaller batches, and a timeout on idle transactions.

**Full answer:**

Low CPU plus lock waits means sessions aren't working, they're **queuing**. Rukmini Oak's dashboard shows hundreds of requests waiting; the job is to find the one at the front.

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

The result: session 233, `status = sleeping`, `open_transaction_count = 1`, last request ended 41 seconds ago, last statement an `UPDATE dbo.Inventory`. A sleeping session with an open transaction is doing **nothing** while holding locks that 600 others need.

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

The design treated an HTTP call as if it were part of the database transaction. Under normal load the provider answered in 300 ms and nobody noticed. On Black Friday it took 40 seconds, and the lock hold time grew with it.

**Live decision.** Killing session 233 releases the locks but rolls back its work, and the client may then retry. With **Accelerated Database Recovery**, which is always on in Azure SQL Database, rollback is close to instant, because it reverts using the persistent version store rather than undoing log records one by one. On a SQL Server without ADR, a long transaction can take as long to roll back as it took to run, and `KILL 233 WITH STATUSONLY` will show you the estimate. Here the transaction is small and recent: kill it, and watch the chain drain.

**Root-cause fixes:**

1. **Reserve, then call, then confirm.** Reserve stock in a short transaction with a reservation row and an expiry, commit, call the provider outside any transaction, then confirm or release in a second short transaction. This is a tiny saga (see [compensating transactions](#dp-saga/h-pattern-compensating-transaction)).
2. **Timeouts that match the business.** The provider call gets a 5-second timeout and a circuit breaker.
3. **Lock escalation.** The stock-sync job in the same chain updated 8,000 rows in one statement. Past about 5,000 locks on one object, SQL Server tries to escalate to a table lock, which would have blocked every checkout. Batch it under that threshold; optimized locking also keeps far fewer row locks for the length of a transaction.
4. **Alert on the shape, not the symptom:** any session holding an open transaction while sleeping for more than 10 seconds.

The PostgreSQL version of the same incident uses `pg_stat_activity` (look for `state = 'idle in transaction'`) and `pg_blocking_pids(pid)`. Kamala sets `idle_in_transaction_session_timeout` on the ledger so an abandoned transaction is ended by the server.

**What great candidates add:**
- They know blocking is **non-linear**: lock hold time multiplied by arrival rate is the queue length, so doubling traffic can more than double waiting (see [Little's Law](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn)).
- They capture evidence **before** killing: the input buffer, the locks from `sys.dm_tran_locks`, and the host and program name, so the post-incident review has facts.
- They check whether the blocker is a person: an engineer's query window with an uncommitted transaction looks exactly like this.

**Red flags:**
- Restarting the database to "clear locks".
- Killing every blocked session instead of the head blocker.
- "Use `NOLOCK` on the checkout reads." The waits are on update locks.

**Interviewer follow-up:** *You kill the head blocker on the on-premises warehouse and it sits in `KILLED/ROLLBACK` for 25 minutes, still blocking. What now?*

**Answer:** Nothing you do will speed up a classic rollback much; restarting the instance makes it worse, because recovery must finish the rollback before the database comes online, and then everything is down, not just blocked. Communicate the estimate from `KILL ... WITH STATUSONLY`, route what you can away from the blocked tables, and wait. The real fix is preventive: enable Accelerated Database Recovery on the SQL Server (2019 and later) after testing its persistent version store size, and stop long transactions from existing.

**Interviewer follow-up:** *The load test at 500 requests a second showed no blocking. Production at 1,000 a second melted. Why didn't the test catch it?*

**Answer:** Three reasons. The test stubbed the payment provider with a 50 ms fake, so lock hold times were tiny. The test spread purchases over 50,000 SKUs, while a real sale concentrates on a few hot SKUs, so locks actually collide. And queues grow non-linearly near saturation. A useful load test replays a realistic SKU distribution, injects provider latency, and reports lock wait time per second, not just throughput.

**Interviewer follow-up:** *Should every connection set `LOCK_TIMEOUT`?*

**Answer:** Not blindly. A lock timeout turns waiting into an error, and if every client retries immediately, you've swapped a queue for a retry storm. It's useful in two places: DDL and maintenance (so a schema change gives up instead of queuing everyone behind it, Q49) and latency-critical reads that have a fallback. For checkout, a short command timeout plus idempotent retry with backoff is cleaner.

---

### Q45. On Tuesday at 03:10 an automatic statistics update fires on `dbo.Orders`. By 03:20, CPU is at 100% and checkout search takes 30 seconds. Nothing was deployed. Triage and fix it.

**Short answer:** A statistics update invalidates cached plans, and the **next compile** sniffed atypical parameter values (merchant 40017) or used a histogram that misses the newest data, producing a plan that is terrible for everyone else. Triage with **Query Store**: find the regressed query, compare the old and new plans, and **force the last good plan** (in Azure, automatic plan correction may already have done it). Then fix durably: PSP optimization at compatibility level 160 or higher, a Query Store hint, a better index, or statistics that are sampled consistently.

**Full answer:**

The night, reconstructed from Query Store and the statistics properties:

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

This is Vasant Purohit's search query from the month-2 crisis, back again. The query didn't change; the **compile moment** did. Statistics updates invalidate dependent plans, so whatever parameter arrives first after an update decides the plan for everyone until the next recompile. It isn't Vasant's fault: the ORM generated a sensible parameterised query, and the defaults did the rest.

Triage in this order:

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

In Azure SQL Database, automatic plan correction defaults to `FORCE_LAST_GOOD_PLAN = ON`, so the engine may force the previous plan on its own after it detects the regression. A newer option, `FORCE_LAST_GOOD_PLAN_EXTENDED_CHECK`, adds a longer regression check before deciding (check the current docs for its behaviour). Don't assume either acted; check.

**Root causes to separate:**

| Cause | Evidence | Durable fix |
|---|---|---|
| **Parameter sensitivity** | Estimated rows match 40017, actual rows tiny for most calls | PSP optimization (compatibility level 160 or higher) keeps several plans for one statement; or a Query Store hint |
| **Ascending key** | Recent dates beyond the histogram's last step, estimated at 1 row | Update statistics more often on the hot index; newer cardinality estimators help; filtered statistics on recent data |
| **Sampling noise** | Each auto update samples differently, plans flip on alternate nights | `UPDATE STATISTICS ... WITH FULLSCAN, PERSIST_SAMPLE_PERCENT = ON` in a maintenance window |
| **Optional parameters** | `WHERE (@x IS NULL OR col = @x)` patterns | Rewrite, or OPPO in SQL Server 2025 for the on-premises estate |

```sql
-- A durable, code-free fix for one query while the real fix is built
EXEC sys.sp_query_store_set_hints @query_id = 48213,
     @query_hints = N'OPTION (OPTIMIZE FOR (@MerchantId UNKNOWN))';
```

**What great candidates add:**
- They **stabilise first, then diagnose**. Forcing a known-good plan is reversible and fast; rewriting the query at 03:15 is neither.
- They treat a forced plan as **debt**: logged, owned and reviewed, because a forced plan silently stops being optimal as data changes.
- They ask why the alert fired 10 minutes late: CPU alerts should page at sustained 90%, and Query Store regression should be on a dashboard.

**Red flags:**
- "Clear the plan cache" (`DBCC FREEPROCCACHE`) on a busy server. Every query recompiles at once, and the next sniff might be just as bad.
- "Turn off auto-update statistics." Now every plan rots slowly instead.
- Adding `OPTION (RECOMPILE)` to a query that runs 2,000 times a second without looking at compile CPU.

**Interviewer follow-up:** *You forced plan 902 at 03:26. At 09:00 the query is slow again and `is_forced_plan` is still 1. What happened?*

**Answer:** Forcing can fail silently at compile time. Check `last_force_failure_reason_desc` and `force_failure_count` in `sys.query_store_plan`. Common reasons: the plan references an index that was dropped, renamed or rebuilt with a different definition (`NO_INDEX`), or a schema change made the plan invalid. When forcing fails, the optimiser compiles a fresh plan, which can be the bad one again. Here, a 06:00 index job had recreated the index under a new name. Fix the name, re-force, and make index changes go through review that checks forced plans.

**Interviewer follow-up:** *What's the PostgreSQL equivalent of this incident on the ledger?*

**Answer:** The closest is the **generic plan switch**: a prepared statement uses custom plans for its first five executions, then may switch to a generic plan if it looks no worse on average, which can be terrible for skewed values. Diagnose with `pg_stat_statements` and `auto_explain`, and fix with `plan_cache_mode = force_custom_plan` for that role or statement, better extended statistics, or the `pg_hint_plan` extension where available. PostgreSQL 19 adds `pg_plan_advice` and `pg_stash_advice` for plan stability, but on flexible server 19 is still in preview in one region, so I wouldn't plan production fixes around it yet. Also worth knowing: since PostgreSQL 18, `pg_upgrade` keeps planner statistics, which removes a classic post-upgrade regression.

---

### Q46. Kamala's ledger server logs: "WARNING: database "payments" must be vacuumed within 38,000,000 transactions." It's 03:00. Triage it.

**Short answer:** This is a **transaction ID wraparound** warning. PostgreSQL's 32-bit transaction IDs give about 2 billion transactions of headroom; at 40 million left it warns, and at 3 million left it **refuses new write transactions**. Don't restart and don't run `VACUUM FULL`. Find what **holds back the xmin horizon** (a long transaction, an abandoned prepared transaction, a stale replication slot, a standby's feedback), remove it, then run a targeted `VACUUM (FREEZE)` on the oldest tables with throttling turned off. Afterwards, alert on age long before the warning.

**Full answer:**

Picture a circular car park ticket counter with about 4 billion numbers. PostgreSQL can only tell "older" from "newer" for tickets within half a lap. **Freezing** stamps old rows as "visible to everyone forever", so their ticket number no longer matters. Vacuum does the freezing. If it can't keep up, the counter laps itself and old rows would appear to be in the future, so PostgreSQL stops writes before that can happen.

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

Then find what stops freezing. Vacuum can only freeze rows older than the oldest snapshot anyone still needs:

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

At ShopScale, in month 4, Kamala's alert at an age of 1 billion caught this about eight days before the warning would have appeared: the `payments` database was at 1.23 billion. Two holders turned up. A finance reporting session had sat idle in a `REPEATABLE READ` transaction for **11 days**, holding the xmin horizon. And a **logical replication slot**, `cdc_trial`, left behind by a change-data-capture trial in month 2, was inactive and pinning 41 GB of WAL. Kamala confirmed with the owners, ended the session, dropped the slot, and freezing could proceed.

Then freeze, oldest first:

```sql
SET maintenance_work_mem = '2GB';
SET vacuum_cost_delay = 0;            -- this session only: go as fast as IO allows
VACUUM (FREEZE, VERBOSE) ledger.entries;
-- watch progress from another session
SELECT relid::regclass, phase, heap_blks_scanned, heap_blks_total FROM pg_stat_progress_vacuum;
```

Since PostgreSQL 14, a table older than `vacuum_failsafe_age` (1.6 billion by default) makes vacuum enter **failsafe** mode: it skips index cleanup and ignores cost delays to freeze as fast as possible. That's helpful, but it doesn't remove whatever is holding the horizon.

If it does cross the 3-million line, the database accepts only read-only transactions. Current PostgreSQL docs say to run `VACUUM` normally as a superuser or table owner; single-user mode is no longer the recommended route. On Azure flexible server you don't get superuser or single-user mode anyway, so the plan is: a member of `azure_pg_admin` or the table owner runs the vacuums, and you open a support case in parallel (check the current docs for the managed-service specifics).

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

**Prevention** is the real answer: alert at an age of 500 million and page at 1 billion; alert on any inactive replication slot older than an hour; set `max_slot_wal_keep_size`; set `idle_in_transaction_session_timeout`; tune autovacuum per hot table (lower `autovacuum_vacuum_scale_factor`, higher worker cost limit). Partitioning helps a lot: old partitions are frozen once and never touched again.

**What great candidates add:**
- They check **multixact** age as well as XID age. Heavy use of row-level locks like `SELECT ... FOR SHARE` or foreign keys can push multixact IDs toward their own wraparound.
- They check **every database** in the cluster, including ones nobody uses, because `datfrozenxid` is per database and an old unused database can trigger the same limit.
- They estimate time honestly from table sizes and observed vacuum throughput, and give a range.

**Red flags:**
- "Restart PostgreSQL." It doesn't freeze anything.
- "Run `VACUUM FULL`." It rewrites the table under an exclusive lock and takes far longer.
- Dropping a replication slot without telling the consumer's owner (they'll need a full resync).

**Interviewer follow-up:** *Vacuum ran for an hour but `age(datfrozenxid)` barely moved. Why?*

**Answer:** Four likely reasons. Something still holds the horizon (re-check all four sources, including standbys). Vacuum froze the big table, but the database age is the **minimum** across tables, and another table, often a TOAST table or a forgotten one, is older. It's multixact age, not XID age. Or vacuum is running but throttled by a session cost limit you didn't override. Re-run the per-table query sorted by age, including TOAST tables.

**Interviewer follow-up:** *The CFO wants payments flowing again in 10 minutes. Can you promise that?*

**Answer:** No, and I'd say so. I'd say what I can promise: reads work, and writes come back when the oldest tables are frozen. Based on throughput so far, that's 60 to 90 minutes. Meanwhile, payments can queue at the API (accepted, processed later) if the payments service supports it. A false 10-minute promise turns one incident into two.

---

### Q47. Storage used on ShopScale's Azure SQL order database jumps 400 GB in six hours, and the on-premises warehouse's tempdb fills up the same night. Find out why.

**Short answer:** Both point to **row versions that can't be cleaned up**. In Azure SQL Database, Accelerated Database Recovery is always on, so versions live in the **persistent version store (PVS)** inside the user database, and a long-running or abandoned transaction stops cleanup. On the on-premises SQL Server without ADR, RCSI keeps versions in **tempdb**, so a long snapshot reader grows tempdb. Find the oldest active transaction, end it, let cleanup catch up, and add alerts. Also rule out tempdb growth from **spills**, which look similar but have a different fix.

**Full answer:**

Row versioning is like keeping old drafts so readers can see the document as it was. You can only shred a draft when nobody is still reading it. One reader who never leaves stops all shredding.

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

The oldest transaction began 6 hours earlier: a data-fix script someone ran from a query window with `BEGIN TRAN`, checked the result, and went home without committing. It held no locks that anyone needed, so no blocking alert fired, but it pinned every version written since.

Ending it (after checking with the person who ran it) lets the background cleaner work. Cleanup is asynchronous, so space comes back over minutes to hours, not instantly. Check the current docs for the procedure that triggers PVS cleanup manually.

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

Here the version store dominated. The team had enabled RCSI on the warehouse after the Q43 deadlocks (the right move), and a seven-hour finance extract was reading under it. Every update during those seven hours kept its version.

If **internal objects** had dominated instead, the cause would be **spills**: sorts and hash joins that got too small a memory grant because of bad estimates, writing to tempdb. The fix there is the estimate (statistics, indexes, Q45), not the version store.

**Fixes:**

1. An alert on the oldest active transaction older than 30 minutes, in every database, with the session's host and program.
2. Move long reports off the primary: named replicas in Hyperscale, or a snapshot copy for finance.
3. On SQL Server 2025, tempdb space resource governance can cap how much tempdb a workload group uses, so one report can't fill it for everyone.
4. Size tempdb for RCSI deliberately, with alerts at 70% and 85%.

**What great candidates add:**
- They know the version store location **changes with ADR**: tempdb without it, the user database with it. Many engineers look in tempdb on Azure and find nothing.
- They check readable secondaries too: long queries on replicas can also hold back cleanup on some configurations (check the current docs for your tier).
- They treat "open transaction in a query window" as a process problem: production write access through a tool that times out idle transactions, or through reviewed scripts.

**Red flags:**
- "Shrink the database." The space is in use by live versions; shrinking does nothing useful and fragments indexes.
- "Turn off RCSI." That brings back the reader and writer deadlocks.
- Restarting SQL Server to empty tempdb without knowing what filled it.

**Interviewer follow-up:** *You ended the transaction 20 minutes ago. PVS is still 400 GB and storage is at 92% of max size. What now?*

**Answer:** Cleanup takes time, and the risk is hitting max size first, when writes fail. Raise the max size now if the tier allows it, as a temporary buffer; that's reversible. Check that nothing else is now the oldest transaction (`oldest_active_transaction_id` should have moved). Check `current_aborted_transaction_count`: aborted transactions' versions also need cleaning. Then watch `pvs_gb` fall. Don't shrink afterwards; the space will be reused.

**Interviewer follow-up:** *Why didn't the blocking alert catch an idle transaction holding the version store?*

**Answer:** Because it wasn't blocking anyone. It had only updated a few rows in a table nobody else touched. Blocking alerts measure waiting sessions; version-store problems are measured by transaction **age**. You need both alerts: one for "sessions are waiting" and one for "the oldest open transaction is too old".

---

### Q48. During merchant 40017's flash sale, Cosmos DB returns 429s on 23% of requests. Total RU usage is only 18% of what's provisioned. Explain it and fix it.

**Short answer:** Throughput is provisioned per container but **enforced per physical partition**, and a single **logical partition** can't go above about 10,000 RU/s. Low total usage with many 429s means a **hot partition**: here, the catalogue item for the sale product, keyed by `/merchantId`, takes tens of thousands of point reads a second on one logical partition. Retries made it worse. Fix the traffic shape (cache the hot item, replicate it across keys), stop retry amplification, mark background work as low priority, and only then talk about RU/s.

**Full answer:**

The metric that matters isn't total RU; it's **Normalized RU Consumption** split by partition key range. Rukmini's chart showed the partition key range holding merchant 40017 at 100% and the rest around 15%. The average said 18%, which is why the "we're nowhere near capacity" message in the incident channel was both true and useless.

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

The result: the `products` container, partitioned by `/merchantId` in Jyoti's original 12-container design, sent every read of 40017's sale page to **one** logical partition. A point read of a 1 KB item costs about 1 RU, so 50,000 page views a second needs about 50,000 RU/s from a partition that can serve about 10,000.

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

The .NET SDK already retries 429s on its own, honouring the server's `x-ms-retry-after-ms`. An application retry policy wrapped around it multiplies the attempts. The front end refreshing on error adds a third layer.

**Fixes, in order of impact:**

1. **Don't read the same item 50,000 times a second from the database.** Cache the sale item: Azure Managed Redis or an in-process cache with a 2-second lifetime, or the Cosmos DB integrated cache through a dedicated gateway. Prices change once a minute; a 2-second stale read is fine.
2. **Spread hot read-only items.** For known hot items, write N copies with suffixed keys and read one at random. This is the read-side version of a sharded counter.
3. **Remove retry amplification.** One retry layer only: let the SDK retry with its limits, drop the app-level retry on 429, and fail fast with a cached fallback.
4. **Priority.** Mark the abandonment job and other background work as **low priority** (priority-based execution is GA, not on serverless), so they're throttled first.
5. **Fix the key.** The catalogue moves from `/merchantId` to `/productId` in the new `catalog` container, using the GA partition key change or a copy into a new container (Q52).
6. **Then RU/s.** Burst capacity can absorb short spikes from idle capacity, but it isn't guaranteed. Per-partition autoscale helps when hot partitions are uneven. Neither lifts a single logical partition's ceiling.

> **Watch out!** Raising the container from 40,000 to 200,000 RU/s during the incident would cost real money and fix nothing for one logical partition. It might even trigger partition splits that rearrange throughput mid-sale.

**What great candidates add:**
- They say a **small** 429 rate (a few percent, retried successfully) is healthy at full use. Alert on failed requests after retries and on latency, not on raw 429 counts.
- They split 429s by substatus code, because different substatuses mean different things (check the current docs for the codes).
- They link the hot item to the business: the sale page is the most valuable page of the day, so it gets a static fallback at the CDN.

**Red flags:**
- "Increase RU/s" as the first and only move.
- Not knowing the 10,000 RU/s per logical partition limit.
- Adding more retries.

**Interviewer follow-up:** *Would turning on multi-region writes spread the load?*

**Answer:** For reads, adding read regions and setting preferred regions spreads traffic geographically, which helps if the users are spread too. For one hot logical partition, every region has the same per-partition limit, and writes are replicated to every region, so write load doesn't drop at all. It's a latency and availability feature, not a hot-partition fix.

**Interviewer follow-up:** *After the cache goes in, the 429s are gone, but carts now show old prices for a few seconds after a price change. Product is unhappy.*

**Answer:** That's the staleness budget we chose; now make it explicit. The cart must **re-price at checkout** from the source of truth, so a stale display never becomes a wrong charge. For the display, invalidate the cache from the change feed when a price changes, which brings staleness close to the change-feed delay, and show "price updated" if checkout re-pricing differs. Product agrees to "displayed prices can lag by up to 5 seconds; charged prices never do".

---

## Part 3 · Migrations

### Q49. Rename `dbo.OrderLines.Price` (`money`) to `UnitPriceUsd` (`decimal(19,4)`), and split the fulfilment columns out of `dbo.OrderLines` into a new table. The table has 2 billion rows. Zero downtime.

**Short answer:** **Expand, migrate, contract**, with each phase shipped and reversible on its own. Add the new column and table (metadata-only), deploy code that writes both shapes, backfill in small resumable batches throttled by log and replica lag, verify, switch reads behind a flag, stop writing the old shape, and only weeks later drop the old columns. Every DDL statement runs with a short lock timeout so it can never queue the whole table behind it.

**Full answer:**

The month-8 crisis was a single EF Core `AlterColumn` on `dbo.Orders.CustomerEmail`. It dropped an index, then started an `UPDATE` across all 400 million rows ahead of an `ALTER COLUMN ... NOT NULL`: size-of-data work under a schema-modification lock, so writes stopped for 12 minutes. Worse, even a **fast** DDL waits for a schema lock behind any running query, and every new query then queues behind the DDL. The lock queue, not the DDL itself, is what takes production down.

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

**Expand.** `ALTER TABLE dbo.OrderLines ADD UnitPriceUsd decimal(19,4) NULL;` is metadata-only. `CREATE TABLE dbo.OrderLineFulfilment (...)` touches nothing existing. Both run with a lock timeout and a retry loop:

```sql
SET LOCK_TIMEOUT 2000;   -- give up after 2 s rather than queue everyone behind us
ALTER TABLE dbo.OrderLines ADD UnitPriceUsd decimal(19,4) NULL;
```

**Dual write.** Release N+1 writes `Price` and `UnitPriceUsd`, and inserts into `OrderLineFulfilment` alongside the old fulfilment columns. Reads still use the old shape. Rolling back this release is safe because the old shape is still complete.

**Backfill.** Walk the clustered key in batches, with a watermark so a restart resumes where it stopped:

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

Rough maths: 2 billion rows in 10,000-row batches is 200,000 batches. At about a second each, including pauses, that's around 56 hours. Plan for days, and pause during sales.

**Index the new column online:** `CREATE INDEX IX_OrderLines_OrderId_Sku ON dbo.OrderLines (OrderId, Sku) INCLUDE (Quantity, UnitPriceUsd) WITH (ONLINE = ON, RESUMABLE = ON);`. Resumable means a failover or a pause doesn't throw away hours of work.

**Verify, switch, contract.** Compare counts and checksums per key range, flip reads behind a feature flag, watch for two weeks, stop the old writes, then drop the old columns. Dropping a column is metadata-only in SQL Server, but the space isn't reclaimed until the clustered index is rebuilt, which you can do online later or never.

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

The same idea in PostgreSQL uses `ADD COLUMN` (metadata-only even with a non-volatile default since PostgreSQL 11), `CREATE INDEX CONCURRENTLY`, constraints added `NOT VALID` then validated separately, and `SET lock_timeout`. [Chapter 9](#db-schema-migrations) has the full walkthrough; the general deploy-versus-release idea is in [the database deployment section](#services-deployments/h-the-database-where-zero-downtime-goes-to-die).

**What great candidates add:**
- They make every phase deployable and **revertible** on its own, and they say what rollback means at each phase.
- They throttle on **replica lag** as well as log rate, because a lagging named replica serves stale dashboards.
- They use a view or a computed column as a compatibility shim for readers they don't control.

**Red flags:**
- `sp_rename` on a live column. Every running instance of the old code breaks at once.
- One giant `UPDATE` for the backfill: a huge transaction, huge log and long locks.
- Dropping the old column in the same release that stops writing it.

**Interviewer follow-up:** *At batch 41,212 the job fails at 03:00 and the scheduler restarts it from zero. What breaks?*

**Answer:** With the design above, nothing: it reads the watermark and the `WHERE UnitPriceUsd IS NULL` predicate makes re-running a batch harmless. Without a watermark it would rescan from the start, and without the null check it would overwrite rows that dual-write had already set correctly, which matters if the two values ever differ (for example, after a price correction). Idempotent and resumable aren't nice-to-haves for a 56-hour job.

**Interviewer follow-up:** *You're ready to drop `Price`. How do you know no one still reads it?*

**Answer:** Evidence, not memory. Search Query Store's query text for the column name over the last few weeks, check the other services' repositories, and run an Extended Events session filtered on statements touching it. Then deny `SELECT` on that column for the application identities for a week before dropping it: a denial is reversible in seconds, a drop isn't.

---

### Q50. Move the on-premises SQL Server order warehouse, 6 TB plus a 400 GB staging database, to Azure SQL Hyperscale with near-zero downtime and an instant rollback.

**Short answer:** Tool-neutral steps: **assess** (feature blockers), **prepare** the schema, **initial load**, **continuous sync**, **validate**, **rehearse**, **cut over** in a short write freeze, and keep a **reverse sync** running so rollback is a connection-string flip. Tooling has changed: the classic Azure DMS SQL Server scenarios retired on 2026-03-15, and Azure Data Studio and its migration extension retired on 2026-02-28 (Microsoft points to the MSSQL extension for VS Code). Use whatever Microsoft currently supports, or transactional replication with Azure SQL Database as a subscriber, and check the current docs. Rollback is the hard part, because Azure SQL Database can't be a transactional replication publisher.

**Full answer:**

**Assess first.** Azure SQL Database isn't an instance. `OrderWarehouse` uses 12 SQL Agent jobs (move to elastic jobs or an orchestrator), 14 cross-database queries into the 400 GB `Staging` database (merge it into `OrderWarehouse` as a `staging` schema) and four CLR and linked-server dependencies (rewrite them in the application or replace them with CDC feeds). If that list were much longer, **Managed Instance** would be the better target. Gangadhar's inventory decided it: four kinds of blocker, all fixable.

**The sync and cutover:**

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

The **reverse sync** is what makes rollback instant. Without it, rolling back after an hour of writes on Hyperscale means losing that hour or reconciling it by hand. Options: change data capture on the Hyperscale side applied to on-premises by your own small service or a third-party CDC tool, or the application dual-writing for the window. Pick the one you can test.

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

**Go and no-go criteria** are written down before the night: sync lag under 5 seconds for an hour, validation clean, both rehearsals within the time box, the reverse sync tested in rehearsal 2, and a named person (Prakash) with authority to call rollback.

**Performance surprises.** Hyperscale compute keeps a local cache in front of page servers, so the first reads after cutover can be slower until it warms. Keep the database **compatibility level** the same as on-premises at cutover, so plans don't change at the same moment as the platform. Raise it a few weeks later with a Query Store baseline.

Network and identity details (private endpoints, DNS, Entra-only auth) are covered in [the privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain) and [Entra auth to data services](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings). [Chapter 10](#db-cloud-migrations) walks through the whole migration.

**What great candidates add:**
- They treat rollback as a **feature with tests**, rehearsed like the cutover.
- They define when rollback stops being possible ("after 14 days or after schema changes on Hyperscale we only roll forward") and get the business to agree in advance.
- They hedge tool names and know that the tooling landscape moved in 2026.

**Red flags:**
- "Backup and restore over the weekend" for 6 TB with near-zero downtime. ShopScale's dry run of that took 26 hours.
- A rollback plan that says "restore the old database".
- Recommending a retired tool with confidence.

**Interviewer follow-up:** *Forty minutes after cutover, a finance report is three times slower than on-premises. Roll back?*

**Answer:** Not for one report. Rollback is for correctness or a broad outage. Check whether it's cold cache (it'll improve as the cache warms), a plan change (Query Store, compare with the on-premises plan, force or hint), or a feature difference. Move that report to a named replica if it's analytical. I'd roll back for data mismatches, failed writes or the whole checkout path being slow, and the criteria would say so before the night.

**Interviewer follow-up:** *Why Hyperscale and not Managed Instance?*

**Answer:** Feature dependencies decide. Managed Instance keeps instance-level features (SQL Agent, cross-database queries, CLR, linked servers) and is the lowest-change move. Hyperscale gives storage that scales out, fast restores, named replicas for reporting and no instance to manage, but it needs those dependencies removed. With four kinds of fixable blocker and heavy reporting, Hyperscale wins. With forty kinds, I'd go to MI first and modernise later.

---

### Q51. Move ShopScale's payouts service from SQL Server to PostgreSQL, next to the ledger. What breaks that nobody expects?

**Short answer:** The schema converts; the **behaviour** is what bites. Collation (SQL Server is usually case-insensitive and ignores trailing spaces, PostgreSQL text is case-sensitive), date and time types, GUID ordering, money types, identity values, T-SQL procedures and the ORM's assumptions. Use tool-neutral steps (assess, convert, load, CDC, validate with shadow reads, cut over, reverse sync for rollback). There's no confirmed first-party Microsoft tool for SQL Server to PostgreSQL, so plan for third-party or manual tooling and check the current docs.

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

The traps, with what ShopScale did:

| Area | SQL Server behaviour | PostgreSQL behaviour | Fix |
|---|---|---|---|
| **Case** | Default collation is case-insensitive: `'A@x.com' = 'a@x.com'` | Case-sensitive | `citext`, a non-deterministic ICU collation, or a unique index on `lower(email)` |
| **Trailing spaces** | `'abc' = 'abc  '` is true | False for `text` and `varchar` | Trim on load, find code that relies on it |
| **`datetimeoffset`** | Stores the offset | `timestamptz` stores UTC, not the original offset | Keep the offset in its own column if the business needs it |
| **`datetime`** | About 3 ms precision | Microseconds | Equality comparisons on timestamps can change |
| **`uniqueidentifier`** | Sorts by the last bytes first | `uuid` sorts byte by byte | Anything ordered by ID changes order |
| **`money`** | 4 decimal places, odd rounding in division | Use `numeric(19,4)` | Recheck rounding in payout calculations |
| **Identity** | `IDENTITY` | Identity columns or sequences | `setval` each sequence after the load |
| **T-SQL** | `TOP`, `ISNULL`, `@@ROWCOUNT`, temp tables | `LIMIT`, `COALESCE`, `GET DIAGNOSTICS` | Rewrite the 42 procedures; a PostgreSQL function can't commit, so a batch that commits per merchant becomes a procedure or service code |
| **Connections** | Large pools are fine | Each connection is a process | Built-in PgBouncer on port 6432, transaction mode |

The payouts database held about 300 million rows. **Shadow reads** catch what tables can't. For two weeks, the payouts API reads from SQL Server (the answer it returns) and asynchronously from PostgreSQL, compares, and logs differences. The first week found 214 differences, almost all case and timezone.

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
- They check **isolation behaviour**: both default to statement-level snapshots under RCSI and read committed, but PostgreSQL re-checks a row updated concurrently under read committed and `SERIALIZABLE` there is serializable snapshot isolation, which can fail transactions that SQL Server would have blocked.
- They check the **ORM**: EF Core with Npgsql needs UTC `DateTime` values for `timestamptz`, and string comparisons in LINQ become case-sensitive.
- They migrate one service, not the estate, and keep a [strangler-fig](#dp-strangler-acl/h-pattern-strangler-fig) path back.

**Red flags:**
- "It's all ANSI SQL, it'll just work."
- No plan for collation.
- No rollback after the first write lands in PostgreSQL.

**Interviewer follow-up:** *Day 2 after cutover: merchant lookups by email return "not found" for some merchants, and the unique constraint on email has let duplicates in. What happened?*

**Answer:** Case sensitivity. On SQL Server, `Finance@Merchant.example` and `finance@merchant.example` were the same value for lookups and for the unique index. On PostgreSQL they're different, so lookups with different casing miss and the unique index allows both. Fix now: a unique index on `lower(email)` (after merging the duplicates created in two days, with the service owner) and lookups on `lower(email)`, or move the column to `citext`. Then add this case to the shadow-read tests, because it should have been caught there.

**Interviewer follow-up:** *Daily payout totals differ by a few cents between the two systems.*

**Answer:** Three usual suspects: `money` arithmetic rounding differently from `numeric`, floating-point values somewhere in the path, and day boundaries computed in different time zones (`datetimeoffset` versus `timestamptz` plus the session's `TimeZone`). Reconcile at the transaction level, not the daily total, to find which. For money, every column and calculation should be `numeric` with explicit rounding rules agreed with finance.

---

### Q52. Jyoti's `carts` container is partitioned on `/merchantId` and has a hot partition. It needs to become hierarchical `/tenantId` then `/userId`, live, with 300 million carts.

**Short answer:** Hierarchical keys are set when a container is created, so this is a **move into a new container**. Two routes: the **change partition key** capability (GA since 2026-06-02, which copies into a new container; you still cut the application over, check the current docs for how it works), or a DIY change-feed migration. Either way: backfill, catch up, dual-read, switch writes, verify, retire. Watch for **deletes** (latest-version change feed doesn't deliver them) and **ordering** (only guaranteed within a logical partition).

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

1. **Deletes.** The default latest-version change feed doesn't show deletes. Either use the **all versions and deletes** mode (GA since 2026-06-02; it needs continuous backup and only shows changes within the backup retention window), or switch the app to **soft deletes** (a flag plus a TTL) for the migration window.
2. **Order and duplicates.** The change feed is ordered within a logical partition of the **source**, and the processor can redeliver. Write with a condition: carry a version number in the document and skip any upsert whose version is older than what's already in the new container.
3. **Cost.** Every document is read once from the feed and written once to the new container. At, say, 10 RU per write, 300 million carts is 3 billion RU. Run it outside sales, with the new container's throughput raised for the backfill and lowered afterwards.
4. **Cutover order.** Reads switch first (with fallback to the old container for carts not yet copied), then writes. Writes switching last means there's never a moment when both containers accept writes for the same cart.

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

[Chapter 7](#db-cosmos-partitioning) explains why `/merchantId` was hot, and the general key-design rules are in [designing the Cosmos DB partition key](#services-data/h-designing-the-cosmos-db-partition-key-the-decision-you-can-t-easily-undo).

**What great candidates add:**
- They ask whether the built-in capability supports this account's features and size before building their own, and they read its limits.
- They monitor the change feed **lag per lease**, because one slow lease means one region of keys stays stale.
- They keep the old container until a business metric (carts converted to orders) looks normal for a week.

**Red flags:**
- "Update the partition key path on the container." You can't.
- Ignoring deletes.
- Switching writes before reads.

**Interviewer follow-up:** *The change feed processor is 6 hours behind during a sale. What do you do?*

**Answer:** Parallelism is bounded by leases, roughly one per physical partition of the source, so first check that enough processor instances are running and none is stuck on one lease. Raise the target container's throughput if writes are being throttled. If it's still behind, pause the migration for the sale: the fallback read path keeps everything correct, it's just slower to finish. Lag is a schedule problem, not a correctness problem, as long as writes haven't switched.

**Interviewer follow-up:** *A customer deletes an item from their cart, and it comes back after cutover.*

**Answer:** The delete happened in the old container, the latest-version feed never delivered it, and the new container still had the item. That's why deletes need all-versions-and-deletes mode or soft deletes during the migration. To repair: compare the two containers for carts modified during the window, and for items present in the new container but absent from the old, apply the delete.

---

### Q53. ShopScale has 30 services, each with its own EF Core migrations. Design how migrations get to production safely.

**Short answer:** Treat migrations as **reviewed artefacts**, not something the app does at startup. Generate an idempotent script or a migration bundle in CI, lint it for destructive or blocking operations, apply it in a separate pipeline stage with a dedicated deploy identity **before** the app rolls out, and allow only **expand** changes in the same release as the code. Contract changes ship in a later release. Know the EF Core 10 changes: migrations are no longer wrapped in one transaction across all migrations, native `json` columns may convert existing `nvarchar` JSON columns in the next migration, and named default constraints rename every default.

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

**Rules for the fleet:**

1. **No `Database.Migrate()` at startup.** With 20 pods starting at once, they race, and the app identity would need DDL rights it should never have. (Newer EF Core versions take a lock when migrating, but that doesn't fix the permissions problem.)
2. **A separate identity applies migrations.** A managed identity used only by the pipeline stage, with schema rights; app identities get data rights only.
3. **Lint every migration.** Fail the build on `DropColumn`, `RenameColumn`, `AlterColumn` type changes and non-online index creation unless the pull request is labelled as a contract or carries an exception. EF Core generates `sp_rename` for a property rename, which breaks running pods of the previous version.
4. **Online operations need raw SQL.** EF's `CreateIndex` doesn't add `ONLINE = ON, RESUMABLE = ON`; use `migrationBuilder.Sql(...)`. For PostgreSQL, `CREATE INDEX CONCURRENTLY` can't run inside a transaction, so that migration must suppress the transaction and be written idempotently (`IF NOT EXISTS`).
5. **Roll forward.** `Down()` migrations are rarely safe in production because they often drop data. Fix forward with a new migration.
6. **Fleet visibility.** A dashboard of `__EFMigrationsHistory` per service per environment shows drift (a hotfix applied by hand in one region is visible on day one).

**EF Core 10 specifics** (it's the LTS release):

- EF Core 10 stops wrapping all pending migrations in a single transaction. If three migrations are pending and the third fails, the first two stay applied. Each migration must stand on its own.
- With `UseAzureSql` or compatibility level 170 or higher, EF Core 10 maps JSON to the native `json` type, and existing `nvarchar` JSON columns are changed in the **next migration** unless you opt out. On a 2-billion-row table, that's a size-of-data change hiding inside an unrelated migration.
- Opting into named default constraints renames every default constraint in the next migration.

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

The pipeline mechanics (rings, canaries, automated rollback) are in [CI/CD, the conveyor belt](#services-deployments/h-ci-cd-the-conveyor-belt).

**What great candidates add:**
- They rehearse migrations against a production-sized copy and record their duration, so "this migration takes 40 minutes" is known before release night.
- They scan every EF Core version upgrade for migration-shape changes like the JSON conversion.
- They make migrations **backward compatible with N-1 code**, since the old pods run during every rolling deployment.

**Red flags:**
- `Database.Migrate()` in `Program.cs` for production.
- One shared database migrated by several services.
- Generating migrations on a developer laptop and running them by hand in production.

**Interviewer follow-up:** *02:00: a migration with three statements failed on the second, in production. What state is the database in?*

**Answer:** On SQL Server, EF Core runs each migration in a transaction by default, so a failure rolls that migration back, and `__EFMigrationsHistory` doesn't record it; earlier migrations in the same run stay applied in EF Core 10. The danger is any statement that ran outside the transaction (suppressed for an online or concurrent index). That one may have half-happened, for example an invalid index left behind by a failed `CREATE INDEX CONCURRENTLY` in PostgreSQL. Check the history table, check for leftovers, drop or finish them, and re-run, which is safe only if the migration was written idempotently.

**Interviewer follow-up:** *A team upgrades to EF Core 10 and their next migration contains an `AlterColumn` to `json` on a huge table. The PR says "minor dependency bump".*

**Answer:** The lint rule catches the `AlterColumn` type change and blocks it. The team then opts out of the automatic conversion for now and plans the conversion as its own expand-and-contract migration (new `json` column, backfill, switch, drop), scheduled like Q49. Dependency upgrades that change generated SQL are schema changes, and they get reviewed as schema changes.

---

## Part 4 · Architecture

### Q54. Product wants a new "split payouts" feature: one customer payment is split between several merchants, with fees, refunds and daily settlement. Azure SQL, PostgreSQL or Cosmos DB?

**Short answer:** Start from the **invariants**, not the engine: double-entry balance, no double payouts, an audit trail, and multi-row atomic writes across accounts. Those need a relational engine with real transactions and constraints. At ShopScale the answer is **PostgreSQL flexible server**, extending Kamala's existing ledger, because the team, runbooks and monitoring already exist. Azure SQL would win if auditors want its tamper-evident ledger tables, or if the SQL Server team owned it. Cosmos DB is right for the payment-intent read model, not for the money.

**Full answer:**

The invariants, written down before anyone names an engine:

1. Every split writes entries that **sum to zero** across accounts, atomically.
2. A retried request **never** pays twice.
3. Every balance can be rebuilt from entries, and entries are never updated, only reversed.
4. Settlement reads a consistent snapshot of a day.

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
| Atomic writes across several accounts | Yes | Yes | Only inside one logical partition; across accounts it's a saga |
| Constraints (sum to zero, unique idempotency key) | Yes | Yes, plus deferrable constraints | Unique keys per partition; balance checks in code |
| Tamper evidence for auditors | Ledger tables feature | Hash chaining in the app, or an extension | Change feed plus app hashing |
| Team at ShopScale | Gangadhar's team | Kamala, already runs the ledger | Jyoti's team, catalogue and carts |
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

The idempotency key and the journal go in the **same transaction**, so a retry hits the unique constraint and returns the original result. The payout to the bank goes through the outbox (see [the outbox insight](#messaging-outbox/h-the-insight-make-it-one-write)), carrying the same key to the provider. A nightly reconciliation matches every payout with the provider's report.

**What great candidates add:**
- They state what would **change their mind**: an audit requirement for built-in tamper evidence (Azure SQL ledger tables), or a hard requirement for writes in several regions with a per-account home region (Cosmos DB with careful design).
- They weigh **team ownership** as a first-class factor. A second ledger engine doubles on-call knowledge.
- They keep the **read model** separate: merchants viewing their split history read from a projection, not from the ledger.

**Red flags:**
- "Cosmos DB because it's fast and scales." Money needs invariants first.
- Storing balances as mutable columns with no entries behind them.
- No idempotency design.

**Interviewer follow-up:** *Product wants this active-active in two regions on day one.*

**Answer:** I'd ask which failure they're buying protection from and what it's worth. Multi-writer money means two regions can both approve a payout from the same balance before they hear from each other. The safe shapes are: one writer with a fast failover (RPO greater than zero, measured in seconds with async replication), or a **home region per account**, so each account has exactly one writer and only accounts in a failed region pause. I'd start with one writer, zone-redundant high availability and a cross-region replica, and revisit after we have real volume (Q55).

**Interviewer follow-up:** *A payout is sent twice to one merchant. Walk through how your design catches it.*

**Answer:** It shouldn't happen at the database: the second attempt hits the unique idempotency key and returns the first result. If it happens anyway, it's at the edge: the outbox relay delivered twice and the provider didn't honour the idempotency key. The nightly reconciliation flags two provider transfers for one journal, finance reverses one with a journal entry (never by editing rows), and the post-incident review checks the provider integration.

---

### Q55. ShopScale opens in Europe and the US. Design the multi-region write strategy for carts, catalogue, orders and the ledger.

**Short answer:** **One strategy per data class**, chosen by what a conflict costs. Carts: Cosmos DB multi-region writes with a merge-friendly model, because a lost cart line is cheap and latency matters. Catalogue: one write region, global reads. Orders: a **home region per merchant** (write locally, fail over with a small RPO). Ledger: a single writer per account's home region, with zone-redundant HA and async cross-region replicas, never multi-master.

**Full answer:**

| Data | Conflict cost | Write model | Consistency |
|---|---|---|---|
| Carts | Low: a line re-added | Multi-region writes in Cosmos DB | Session for the shopper |
| Catalogue | Low, but writes are rare | Single write region, read everywhere | Session or Consistent prefix |
| Orders | High: a duplicated or lost order | Home region per merchant, Azure SQL failover groups for DR | Strong within the home region |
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

**Why carts need a merge-friendly model.** With multi-region writes, Cosmos DB's default conflict policy is last writer wins on the timestamp. If a shopper adds a line on their phone (served from the EU) and another on a laptop (served from the US) within the replication window, and the cart is one document, one line disappears:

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

Fix: one document **per cart line** (adds never conflict), or a custom conflict policy that merges lines. Strong consistency isn't available with multi-region writes, so don't promise it for carts. The full theory is in [conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree) and [Cosmos DB's five consistency levels](#sd-consistency/h-cosmos-db-s-five-consistency-levels).

**Orders and the ledger** use the geode-style home-region model (see [multi-region active-active](#dp-geode-stamps/h-pattern-multi-region-active-active)): every merchant and account belongs to exactly one region; a failure in that region pauses or fails over only its tenants. DR choices per data store are in [databases and messaging: DR is a data problem first](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first).

**What great candidates add:**
- They price the **write latency** of synchronous cross-region replication (a transatlantic round trip on every commit) and say why they won't pay it for orders.
- They plan **data residency**: EU customer data may have to stay in the EU, which pushes toward home regions anyway.
- They test conflict handling with a game day that writes the same cart in two regions at once.

**Red flags:**
- "Multi-region writes everywhere" with no conflict model.
- Multi-master for money.
- Assuming failover has zero data loss with async replication.

**Interviewer follow-up:** *The EU region fails mid-checkout. What happens to orders in flight?*

**Answer:** EU merchants' orders fail over to the US geo-replica. Because replication is async, the last few seconds of commits may not have arrived: RPO greater than zero. Clients retry with their idempotency keys; if the original commit was lost, the retry creates the order, and if it survived, the retry returns it. After the region returns, a reconciliation compares the old primary's tail with what the new primary has, and support contacts any customer whose order exists only in the lost tail. That's why the failover decision is a business call, made by a named person, with the RPO known in advance.

**Interviewer follow-up:** *Why not Strong consistency for carts with a single write region instead?*

**Answer:** You could: one write region with Strong for reads. The cost is that every US cart write travels to Europe and back, adding a transatlantic round trip to the most-clicked button on the site. For carts, I'd rather take Session consistency (a shopper always sees their own writes) with multi-region writes and per-line documents. For anything financial, the trade-off flips.

---

### Q56. Narendra wants the data-tier bill down 30%. Prakash wants checkout under 300 ms. Design ShopScale's read path with replicas and caches, and show the trade-off.

**Short answer:** Classify every read by **staleness tolerance** and **read-your-writes** need, then serve each from the cheapest store that meets both: CDN and caches for public data that can lag seconds, Cosmos DB integrated cache or Redis for hot point reads, named replicas for dashboards, the primary only for reads that must be current (stock at checkout). Pay for replicas and caches only where they reduce primary load or latency that customers feel, and measure **cost per order**.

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

**Where the 30% came from** (illustrative): two of the five named replicas served less than 3% of reads, so they were removed; the dashboards moved to one replica; the catalogue's repeated point reads moved to Redis, which let the `catalog` container's RU/s come down; an unused index set on the catalogue was dropped, cutting write RUs; and old order months moved to the lake. Checkout p99 **improved**, because the primary had less unrelated work.

**The traps:**
- **Replica lag** breaks read-your-writes. Route a user's reads to the primary for a few seconds after they write, or return the written data in the response. On PostgreSQL 19, `WAIT FOR LSN` lets a standby wait until it has replayed a given write (19 is preview-only on flexible server for now).
- **Cache stampede.** When a hot key expires, every request misses at once. Use request coalescing, early refresh with jitter, and serve-stale-while-refreshing.
- **Cache as truth.** Prices and stock shown from cache are re-checked at checkout against the primary.

FinOps practice (tagging, unit cost, commitments) is in [architecture-level cost design](#az-cost/h-architecture-level-cost-design); the caching layers are in [caching at every layer](#services-scale/h-caching-at-every-layer).

**What great candidates add:**
- They measure **hit ratio and primary load avoided**, not just cache latency. A cache with a 20% hit ratio is a cost, not a saving.
- They say which reads must never come from a cache or replica, and enforce it in code (separate connection strings, `ApplicationIntent=ReadOnly` only where allowed).
- They report the result as **cost per order** and p99 together, so finance and the CTO read the same chart.

**Red flags:**
- "Add Redis in front of everything."
- Reading stock from a replica at checkout.
- Adding replicas for "headroom" without knowing their utilisation.

**Interviewer follow-up:** *At 12:00 the cache key for the sale item expires and the database CPU spikes to 100% for 20 seconds. Why, and how do you stop it?*

**Answer:** A stampede: thousands of requests missed together and all went to the database. Fix with a single-flight lock per key (one request refreshes, the rest wait briefly or get the stale value), refresh ahead of expiry with jitter so keys don't expire in step, and a stale-while-revalidate window. For the sale item specifically, warm the cache before the sale starts.

**Interviewer follow-up:** *A customer pays, opens "my orders" and the order isn't there. Support tickets pile up.*

**Answer:** `orders-view` is updated from the outbox a second or two after commit. The fix isn't a faster feed; it's read-your-writes. The checkout response already contains the order, so the client shows it immediately and merges it with the view; or the API reads the newest order from the primary for that user for 10 seconds after a checkout. Then add a metric for view lag, with an alert if it exceeds the budget.

---

## Rapid-fire round

| Question | One-breath answer |
|---|---|
| What forces sharding: row count or write rate? | Write rate. Rows at rest are a storage problem. |
| Best shard key for ShopScale orders? | Merchant ID, with virtual shards and a hot-tenant escape hatch. |
| Cosmos DB logical partition limits? | 20 GB and about 10,000 RU/s. |
| Physical partition limits? | 50 GB and 10,000 RU/s. |
| Hierarchical partition key levels? | Up to 3, set when the container is created. |
| Maximum Hyperscale named replicas? | 30 per primary. |
| Deadlock victim rule? | `DEADLOCK_PRIORITY` first, then cheapest rollback. |
| Does optimized locking end deadlocks? | No. Writers in opposite order still deadlock, on transaction IDs. |
| Sleeping session with an open transaction? | Classic head blocker. |
| Lock escalation threshold? | About 5,000 locks on one object from one statement. |
| First move on a plan regression? | Query Store: force the last good plan, then find the cause. |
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

- "Which database incident in the last year cost the most, and what changed afterwards?"
- "Who can run DDL in production today, and how is it reviewed?"
- "Do you have a rollback rehearsal for your last big migration, and how long did it take?"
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
