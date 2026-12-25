---
title: Chapter 5 · Sharding, index table and static content hosting
track: Design Patterns
date: 2026-12-02
summary: Split NexusCommerce's order data with a carefully chosen shard key. Answer supplier questions with an index table fed by the change feed, not with queries to every partition. Move product images and price-list PDFs off the app servers to Blob Storage behind Azure Front Door.
---

"Show me all my orders." A buyer asks for this, and the answer comes at once and costs almost nothing. A supplier asks for the same thing, in the same words, and the whole database has to work.

After this chapter, you can say why. You can also choose how to split data, when to keep a second small copy, and which files your servers should never touch.

## Learning objectives

After reading this page, you'll be able to:

- Choose a shard key and know what it makes expensive
- Use an index table to answer questions the key cannot
- Keep an index up to date and measure its lag
- Serve static files from the edge without showing old versions
- Protect private files from the shared cache

## In short

This chapter is about **where the data lives, and which questions it can answer cheaply**.

> **Related tracks:** [Databases in Depth: Ch 7 · Thinking in NoSQL: Cosmos DB partitioning and RU economics](#db-cosmos-partitioning). Also see [Databases in Depth: Ch 6 · PostgreSQL index types, partitioning and connection pooling](#db-postgres-scale).

- **Sharding** splits one big set of data across many partitions, so that writes and storage can grow. Every shard key makes some questions cheap and all others expensive.
- **Index Table** pays for those other questions ahead of time. It is a second copy of just enough data, with a different key, kept up to date from the change feed.
- **Static Content Hosting** stops your app servers from working as a very expensive file server. Images and PDFs go from storage, through a CDN edge (a server near the user), to the browser.

What links them: **decide which reads must be cheap, then pay for that decision on the write side, on purpose.**

## Words you need

| Word | Simple meaning |
|---|---|
| Shard | One part of a split set of data |
| Partition key / shard key | The field that decides which shard holds a row |
| Fan-out | One query that must ask every partition |
| RU | Request unit, the Cosmos DB price of one operation |
| Throttling (429) | Rejecting requests because you used your budget |
| Hot partition | One partition that gets far more work than the others |
| Whale | One customer who is much bigger than the rest |
| Point read | Reading one item by its ID and partition key |
| Index table | A second copy of data, keyed for a different question |
| Change feed | A Cosmos DB list of changes that you can read |
| Lag | How far a copy is behind the original |
| CDN | A network of servers near users that keeps copies of files |
| SAS | A short-lived signed link that gives access to a file |
| Purge | Remove a stored copy from the CDN |

## The architectural crisis

A database says no on the busiest Monday of the spring. While you read, look for the person who made the mistake. It's harder than you think.

### Monday, 08:52, year 2

It is the first Monday of the spring trade season. Hardware stores refill paint, garden tools and wood before the weekend rush. NexusCommerce has more orders than ever: about 31,000 a day, with a peak of about 30 a second between 9 and 10 a.m.

Since the end of year 1, orders have been stored in **Cosmos DB**. Amit's Orders team took the service out of the modular monolith and chose **`/buyerId`** as the partition key. It was a good choice for everything they knew then.

Checkout, order history and credit holds all start from a buyer. So each of those reads touched exactly one partition.

At **08:52**, Kiran's phone rings.

```text
ALERT  orders-db  Sev 2
Rate of 429 TooManyRequests above 5% for 3 minutes
Normalized RU consumption: 100% (46 of 46 partition key ranges)
```

A **429** is Cosmos DB saying "you have used your budget". Cosmos DB charges every operation in **request units (RU)**. A container has a budget in **RU per second**. If you go over it, requests are rejected. The SDK tries them again, so things still work, but slowly.

By **08:58**, checkout p99 latency (99 of 100 requests are faster) has gone from 320 ms to 4.1 seconds. Mary is the buying manager at the national hardware chain, NexusCommerce's biggest buyer. She is sending the weekly restock for 212 stores.

Her submit button spins, times out and says "Something went wrong". She tries twice more. The idempotency keys (from year 1) make repeats safe, so she is charged only once.

> 🔗 **Deep dive:** This is explained in detail in [Services · Ch 5 · Idempotency, retries and sagas — How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works).

Kiran opens the partition chart. Every bar is at 100%, not just one.

"That is not one hot partition," she says on the incident call. "Every partition is on fire at the same time."

She sorts the diagnostic logs by RU. One query shape is by far the biggest:

```sql
SELECT * FROM o
WHERE o.supplierId = @supplierId
  AND o.status IN ('Placed', 'Confirmed')
ORDER BY o.placedAt DESC
```

It costs **1,840 RU** per run. It runs **47 times a second**.

"Who ships that query?" asks Amit.

The answer arrives at 09:04. Friday's release added an **Incoming orders** board to the supplier portal. It refreshes every 30 seconds.

This morning, 1,400 suppliers opened it at the same time. 1,400 boards that refresh every 30 seconds make about 47 queries a second. At 1,840 RU each, that is about **86,000 RU/s**. The container's autoscale maximum is 60,000.

Rahul, the data engineer, says it simply:

"The container is partitioned by buyer. That query has no buyer in it. So Cosmos DB has to ask all 46 physical partitions, every time, for every supplier."

"So we split it by supplier instead?" Amit asks.

"Then Mary's order history has to ask every partition instead. And one order has lines from several suppliers. Which supplier's partition does it go in?"

At **09:20**, Kiran uses the kill switch. A feature flag changes the board's refresh from every 30 seconds to every 5 minutes. RU use falls to 55%. Checkout is healthy again by 09:31.

At **10:40**, Geeta calls support. She runs a small paint supplier, and a buyer is waiting for her to confirm a colour-match order. "My incoming orders board is five minutes behind. I run my whole morning from that screen."

### Monday, 10:05: the photocopier

The second problem starts while the first is not yet over.

At 10:05, Divya's team sends the "Spring colour range" offer to 6,000 retailers. Each email shows 40 product images. Each image URL points at the **Catalogue service**: `GET /catalogue/images/{sku}?w=320`.

That endpoint reads the original photo from Blob Storage, **resizes it on every request**, and sends it back through ASP.NET Core. In 20 minutes it gets 180,000 requests.

Catalogue grows to its limit of 30 replicas (copies) and they run at 90% CPU. Catalogue also gives **contract prices** to checkout. So price lookups slow down, and checkout's p95 rises again.

Also, the monthly **price-list PDFs** (8 MB each, stored as `varbinary(max)` columns in Azure SQL) are downloaded 600 times in an hour. Each download keeps a SQL connection open while the data moves slowly to a slow 4G phone.

Kiran, looking at the dashboards, says: "We are running the most expensive photocopier in the company."

### Monday, 14:00: the review

Seema, the CFO, starts the afternoon review with one number. "The Cosmos DB cost on this month's bill is 3.1 times last month's. What did we buy?"

"Mostly," says Rahul, "we bought the same answer 47 times a second."

Then he adds something nobody wanted to hear. While looking at the partition numbers, he found **a second problem that grows more slowly**. Mary's chain places about 18% of all orders.

All of them are in one **logical partition** (all items with the same key value: `buyerId = the chain's ID`). It is at 14 GB. At the time of writing, one Cosmos DB logical partition can hold at most 20 GB.

When it is full, writes for NexusCommerce's biggest customer start to fail.

Vikram, the CTO, asks his usual question. "No new platform. What is the smallest set of changes that fixes this properly?"

You go to the whiteboard.

```mermaid
flowchart LR
  SP["Supplier portal<br/>Incoming orders board<br/>every 30 s"] --> API["Orders API<br/>Container Apps"]
  BUY["Buyer checkout<br/>Mary's restock"] --> API
  API -->|"query without buyerId"| FAN["Cross-partition fan-out"]
  API -->|"write with buyerId"| HOT["One logical partition<br/>for the biggest buyer"]
  FAN --> P1["Physical partition 1"]
  FAN --> P2["Physical partition 2"]
  FAN --> PN["Physical partition 46"]
  HOT --> P2
  P1 --> DB["Cosmos DB orders container<br/>partition key buyerId<br/>429 throttling"]
  P2 --> DB
  PN --> DB
  MAIL["Promotion email<br/>180,000 image requests"] --> CAT["Catalogue service<br/>resizes every image"]
  CAT --> BLOB["Blob Storage<br/>original photos"]
```

| Symptom | Root cause | Pattern |
|---|---|---|
| Supplier board asks all 46 partitions | The shard key serves buyers. Suppliers have no cheap path | **Index Table** |
| Mary's chain is close to the logical partition limit | The key is too coarse for one very large buyer | **Sharding**, done on purpose (hierarchical key) |
| App servers resize and send images and PDFs | Fixed files pass through live code | **Static Content Hosting** |

"Three patterns," you say. "None of them is new. What is new is that we choose the trade-offs on purpose this time."

> **Aha!** Nobody made a bad decision here. `/buyerId` was the right key for the queries that existed in year 1. Shard keys do not go bad. **New questions** appear that the key was never built to answer. Your job is to see the new question before it reaches production.

## Pattern: Sharding

**Sharding** splits one large set of data into many parts. A **shard key** is the value that decides which part holds each item.

**Think of it like this:** a library splits books across rooms by author name. Searching by title then means visiting every room.

### The core mechanics

**Sharding** means splitting one set of data **horizontally** (by rows) across several stores. Each store is a **shard**. All shards have the same shape but hold different rows. A **shard key** (in Cosmos DB, the **partition key**) decides which shard each row belongs to. A **router** sends each request to the right shard.

**An everyday example.** A wholesaler's one warehouse is too small, so it opens four. Now every pallet needs a rule for where it goes:

- **Range:** customers with postcodes 1 to 25 go to warehouse A, 26 to 50 to warehouse B, and so on.
- **Hash:** mix up the customer number and use the result to pick a warehouse, so customers are spread evenly.
- **Lookup:** keep a list at head office of which warehouse serves which customer. The very large customer gets its own warehouse.

With any of these rules, two things are true. A delivery to **one customer** is a trip to one warehouse. A question like "everything we hold from supplier X" is a trip to **all four**.

Microsoft's Sharding pattern names exactly these three methods.

| Strategy | How routing works | NexusCommerce example | Great at | Breaks when |
|---|---|---|---|---|
| **Lookup** (directory) | A shard map: key to shard | "Buyer `chain-212` lives in the `orders-v2` container". Later, "this tenant lives in stamp 3" | Moving one tenant alone. Keeping very large ones apart | The map is slow, old or down. It is now critical infrastructure |
| **Range** | A continuous range of keys per shard | Closed orders by month into an archive store | Range scans ("all of March"). Moving old data to cheaper storage | The key only grows. Every new write goes to the newest range |
| **Hash** | `hash(key)` picks the shard | Cosmos DB hashes `buyerId` onto physical partitions | Spreading keys evenly | You need ranges on the key, or one key is much heavier than the rest |

Most live systems mix them. NexusCommerce ends up with **hash by default, plus a lookup exception for very large buyers** (whales), plus a **range** (the order month) inside each buyer.

> 🔗 **Deep dive:** This is explained in detail in [System Design · Ch 4 · Replication, partitioning and sharding — Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key). The details of hash rings and virtual nodes are in [Consistent hashing, step by step](#sd-replication-sharding/h-consistent-hashing-step-by-step) and [Rebalancing strategies](#sd-replication-sharding/h-rebalancing-strategies). This chapter assumes you know those and looks at the limits of the pattern.

**The steps in plain English for every request:**

1. **Find the shard key** in the request: the `buyerId` from the login token or the URL.
2. **Check the lookup exceptions.** Is this buyer placed somewhere special (its own container, a migration group, a stamp)?
3. **If not, hash.** Cosmos DB does this step for you inside the container.
4. **Send the operation to that one shard.**
5. **No shard key in the request?** It is a cross-shard question. Send it to an **index table**, a **read model**, or a planned fan-out with a cost limit. Never let it fan out by accident.
6. **A write that touches two shard keys?** Split it. One aggregate per shard per transaction. Anything bigger is a saga (a chain of steps with undo steps).

```mermaid
flowchart LR
  REQ["Incoming request"] --> KEY{"Has a<br/>shard key?"}
  KEY -->|"no"| XQ{"Cross-shard<br/>question"}
  XQ -->|"hot path"| IDX["Index table<br/>or read model"]
  XQ -->|"rare admin query"| FAN["Budgeted fan-out"]
  KEY -->|"yes"| LOOK{"Lookup override<br/>for this key?"}
  LOOK -->|"yes"| PIN["Pinned shard<br/>whale, cohort or stamp"]
  LOOK -->|"no"| HASH["Hash of the key<br/>picks the shard"]
  HASH --> ONE["One shard<br/>does the work"]
  PIN --> ONE
```

#### What the shard key quietly decides

Teams see the shard key as a speed setting. It is much more than that. Without saying so, it draws **five boundaries** at once.

| Boundary | What the shard key decides | NexusCommerce consequence |
|---|---|---|
| **Transaction** | What you can change all at once. In Cosmos DB, a transactional batch works only inside **one logical partition** | An order and its outbox record can be written together. An order and the supplier's stock record cannot |
| **Query** | Which questions need only one shard | "Mary's orders" is cheap. "Geeta's orders" asks all shards |
| **Uniqueness** | Where you can force values to be unique. Cosmos DB unique keys work **inside one logical partition**, not across the container | In a container split by buyer, a unique key on `orderNumber` does not stop two buyers getting the same number |
| **Scale unit** | How far one key can grow before it hits a limit per partition | Mary's chain is close to the storage limit of a logical partition |
| **Blast radius** (how far damage spreads) | What one busy or broken key takes down with it | One large buyer's promotion slows everyone who shares its physical partition |

The best shard keys match an **aggregate**: the group of objects that must change together under one set of rules. Amit's `Order` aggregate belongs to one buyer, so `buyerId` matches the transaction boundary. That is why the key was right, and still is.

> 🔗 **Deep dive:** Aggregates and consistency boundaries are covered in this track in [Chapter 2](#dp-modular-monolith-ddd). Think of the shard key as "the aggregate boundary, written into the storage layer".

Here is the order data, with the partition keys marked:

```mermaid
erDiagram
  BUYER ||--o{ ORDER : places
  ORDER ||--|{ ORDER_LINE : contains
  SUPPLIER ||--o{ ORDER_LINE : fulfils
  ORDER ||--o{ SUPPLIER_ORDER_ENTRY : "projected into"
  SUPPLIER ||--o{ SUPPLIER_ORDER_ENTRY : "reads"
  ORDER {
    string id PK "GUID v7, carries its creation time"
    string buyerId "partition key level 1"
    string orderMonth "partition key level 2"
    string status
    long version
  }
  ORDER_LINE {
    string sku
    string supplierId
    int quantity
    long unitPriceMinor
  }
  SUPPLIER_ORDER_ENTRY {
    string id PK "orderId and supplierId"
    string supplierId "index partition key level 1"
    string orderMonth "index partition key level 2"
    long sourceVersion
  }
```

`ORDER_LINE` is stored **inside** the order document. `SUPPLIER_ORDER_ENTRY` is the index table you will build in the next pattern. One order can create several entries, one for each supplier on it.

#### Resharding: the decision you'll revisit

In Cosmos DB there are two very different kinds of resharding (changing how data is split).

| Kind | What changes | Who does it | Cost to you |
|---|---|---|---|
| **Physical** | How logical partitions are packed onto physical partitions (real servers) | Cosmos DB, automatically, as data and speed needs grow | Nothing, except the RU/s you pay for |
| **Logical** | The partition key itself | You. You cannot change the partition key of a container | A new container, a copy, a switch and a way to go back |

NexusCommerce needs a **logical** reshard: from `/buyerId` to a **hierarchical partition key** (a key with levels) of `/buyerId` then `/orderMonth`. With it, Mary's chain is no longer one logical partition. It is one logical partition **per month**, and the months can spread across many physical partitions.

A query for "the chain's orders this month" still touches one partition. A query for "the chain's orders this year" touches only the partitions that hold that buyer's data.

Rahul's migration plan uses the change feed, not double writes:

1. Create `orders-v2` with the hierarchical key.
2. Start a change feed processor **from the beginning** of `orders`. In its default mode, the change feed holds the latest version of every item. So "from the beginning" means a full copy, followed by live changes.
3. The processor upserts (inserts or updates) each order into `orders-v2` with the same `id`, so repeats are harmless.
4. A **lookup table**, `buyerPlacement`, says which container each buyer reads and writes. Everyone starts on `orders`.
5. Move buyers in **groups**. For each group: pause that group's writes for a few seconds (orders wait in the API). Wait until the processor has no lag for those buyers. Change their placement rows to `orders-v2`. Release the waiting orders.
6. Keep `orders` for two weeks as the way back, then remove it.

> **Aha!** Step 4 is the quiet hero. A **lookup layer** is what lets you reshard slowly, even if you never use it for anything else. Without it, "move to the new container" is one big switch for every buyer at once.

> 🔗 **Deep dive:** The general methods (double writes, or a copy plus change capture) are compared in [System Design · Ch 4 — Resharding without downtime](#sd-replication-sharding/h-resharding-without-downtime). Here they are used on Cosmos DB with a lookup per buyer.

#### Cross-shard queries: the price list

A fan-out query in Cosmos DB is not free, and it is not slow in a simple way.

- **Cost grows with the number of partitions, not results.** Each physical partition visited has its own cost, even when it returns nothing. 46 partitions with zero matching rows still cost 46 small queries. For example, a supplier with one open order also pays for 45 empty answers.
- **The speed is that of the slowest partition.** Even with many queries in parallel, you wait for the last one.
- **Paging gets harder.** Continuation tokens (the "next page" markers) must remember a position in every partition.
- **It gets worse as you grow.** More data means more physical partitions. The same query costs more next year than this year, with no code change.

> **Boundary check:** Fan-out is a good tool for a nightly report or an admin search. It is no longer acceptable when it is on a busy path that grows with the number of users.

#### Hot partitions: the whale problem

Hashing spreads **keys** evenly. It cannot split **one heavy key**. Mary's chain is 18% of orders but has one key. So it lands on one physical partition and shares that partition's speed limit with everyone else there.

Your choices, in the order NexusCommerce prefers:

1. **Add a second key level** (hierarchical key). The large buyer's data spreads over partitions, and its common queries still go to few of them. Rahul chose this fix.
2. **A lookup exception** that puts the large buyer in its own container (or, in year 4, its own deployment stamp. See [Chapter 11](#dp-geode-stamps)).
3. **Salting** (adding a bucket number to the key). Use it only for counters with many writes.

> 🔗 **Deep dive:** Salting, split counters and separate shards are compared in [System Design · Ch 4 — Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem).

> **Mini-challenge:** Each supplier's SKU codes (product codes) must be unique **for that supplier**. Contract prices are in a container partitioned by `/buyerId`, because every price lookup at checkout starts from the buyer. Each price item has its SKU. A teammate suggests a Cosmos DB unique key on `/sku` in that container. Does it make SKUs unique? If not, where do you enforce it?

<details><summary>Answer</summary>

No. Cosmos DB unique keys work only **inside a logical partition**. So this key only stops one buyer's price list from holding the same SKU twice.

It cannot stop a supplier from using one SKU code for two different products, because those prices sit in many different buyers' partitions. Instead, add a small `supplierSkus` container partitioned by `/supplierId`, and use the SKU code as the item `id` (an `id` is unique inside its logical partition).

Create the SKU record first, then the catalogue item. This gives you a uniqueness check that is one cheap write to one partition.

</details>

### Pattern boundaries

**When to use it**

| Architectural trigger | Why sharding fits |
|---|---|
| Write speed or storage needs more than one server, **after** you have made it bigger | Writes can only grow by splitting where they go |
| One key appears in almost every busy query and write | Most operations touch only one shard |
| Tenants (customers) must be kept apart because of noise, data location or contracts | A lookup map puts a tenant exactly where you want |
| One set of data grows without limit (orders, events, telemetry) | Range or hierarchical keys keep each slice limited |

**When NOT to use it**

- **Reads are the problem.** Read replicas (copies), caching and CQRS read models are cheaper and much easier to undo. For example, if thousands of buyers read the same price list, a cache helps this week. See [Fix 1: read replicas](#sd-replication-sharding/h-fix-1-read-replicas-and-a-new-kind-of-bug) and [Chapter 4](#dp-cqrs-event-sourcing).
- **You have not made the server bigger yet.** A bigger Azure SQL tier, or Hyperscale, goes a very long way. Check the current limits before you decide one server is not enough.
- **Your work is table joins with no main key.** Reports across buyers, suppliers and products need an analytics store, not shards.
- **"We will need it one day."** Sharding too early gives you cross-shard queries, distributed transactions and reshard projects today, for growth you may never have.
- **No team will run it.** Shards you manage yourself need map tools, backups per shard, schema changes per shard and monitoring per shard, for ever.

> **Watch out!** Cosmos DB already shards for you. So on Cosmos DB, the question is not "should we shard?". The question is **"Which partition key, and which questions will it make expensive?"**

**Hard boundaries and trade-offs**

| Concern | Where it breaks | What it costs | Mitigation |
|---|---|---|---|
| Cross-shard queries | Any busy query without the shard key | RU and delay that grow with the number of partitions | Index table, read model, or search index |
| Cross-shard transactions | Any write across two keys | No ACID (all-or-nothing) guarantee. Partial failures | Saga ([Chapter 3](#dp-saga)). Or redesign so one operation touches one key |
| Hot keys | One key much heavier than the rest | One partition is throttled. Its neighbours suffer | Hierarchical key, lookup exception, salting |
| Per-partition limits | Storage limit per logical partition. Speed limit per physical partition | Failed writes for your biggest customer | Second key level. Watch the size per key |
| Global uniqueness | Unique rules across shards | Repeated values that you cannot stop locally | A partition keyed by the unique value. IDs built from the data |
| Resharding | Any change to the key | A migration project with a way back | A lookup layer from day one. Copies with the change feed |
| Operations | Many shards to back up, restore and watch | Harder on-call work | Let the service manage shards (Cosmos DB), not you |

- Sharding is **almost one-way**. You can always add shards. You can rarely change the key cheaply.
- Every shard key is a **bet on your queries**. Write the bet down, with the queries it makes expensive, in your architecture decision record (ADR). For example: "Cheap: everything about one buyer. Expensive: everything about one supplier."
- You must monitor each key. A healthy average for the container hides a failing partition. For example, the container looks calm while the one partition with Mary's chain is full.

> **Boundary check:** Sharding grows **writes and storage for one main access path**. When a second, separate access path becomes busy, sharding alone is not enough. You need an index table or a read model next to it.

### Monolith vs distributed

| | Inside one process and one database | Across network boundaries |
|---|---|---|
| **How** | Azure SQL table partitioning by `orderMonth`: one table, many partitions, one database engine | Cosmos DB physical partitions. Or many Azure SQL databases behind a shard map |
| **What you get** | Easier care: remove old months quickly, and date queries skip other partitions | Writes and storage can grow beyond one machine |
| **Transactions** | Still full ACID across partitions | Only inside one logical partition or shard |
| **Cross-partition queries** | The query optimiser handles it. The cost is mostly disk reads | A network fan-out with a cost per partition |
| **Changing the scheme** | `ALTER PARTITION FUNCTION`, inside one database | A data migration with a switch |

```mermaid
flowchart TB
  subgraph ONE["One Azure SQL Database"]
    T["Orders table"] --> M1["Partition<br/>month 1"]
    T --> M2["Partition<br/>month 2"]
    T --> M3["Partition<br/>month 3"]
  end
  subgraph MANY["Cosmos DB account"]
    C["orders-v2 container"] --> PP1["Physical partition A<br/>many buyer and month keys"]
    C --> PP2["Physical partition B"]
    C --> PP3["Physical partition C"]
  end
  ONE -.->|"same CPU, log and memory"| LIM["Scales up only"]
  MANY -.->|"each partition has its own budget"| OUT["Scales out"]
```

"Then we can shard without Cosmos DB," Rohan says. "We split the SQL table by month, and we have twelve shards."

"You have twelve drawers," says Kiran. "How many desks?"

"One."

"And on a Monday at nine, which drawer does every new order go into?"

Rohan thinks. "This month's. All of them."

> **Aha!** Table partitioning in one database is **not** sharding. It is housekeeping. All partitions still share one CPU, one transaction log and one memory budget. It helps you delete old data and search by date. It does nothing for write speed.

> 🔗 **Deep dive:** Managing SQL shards yourself with a shard map is covered in [System Design · Ch 4 — Azure SQL sharding: the shard map](#sd-replication-sharding/h-azure-sql-sharding-the-shard-map). The general limits of one data layer are in [Services · Ch 11 — Scaling the data tier](#services-scale/h-scaling-the-data-tier-where-the-real-limits-live).

### Azure and C# implementation

**The plan in plain English:**

1. Create `orders-v2` with a hierarchical partition key: `/buyerId`, then `/orderMonth`.
2. Make the order ID hold its own creation time. Then the full partition key can be worked out from `buyerId` plus `orderId`. Reads by key stay cheap.
3. Write every order and its outbox record (a message to send) in **one transactional batch**. This is allowed because they share a logical partition.
4. Find the container of each buyer with a small, cached **placement lookup**. Then groups can move during the migration (and stamps can use it later).
5. Watch RU use **per partition key**, not per container.

**Containers, as Bicep.** This shows the shape only. Check the API version and property names in the current docs before you deploy.

```bicep
// infra/orders-cosmos.bicep (shape only)
param accountName string = 'cosmos-nexus-orders'

resource account 'Microsoft.DocumentDB/databaseAccounts@2024-11-15' existing = {
  name: accountName
}

resource db 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases@2024-11-15' = {
  parent: account
  name: 'orders'
  properties: { resource: { id: 'orders' } }
}

// Source of truth: partitioned by buyer, then month (hierarchical key)
resource ordersV2 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-11-15' = {
  parent: db
  name: 'orders-v2'
  properties: {
    resource: {
      id: 'orders-v2'
      partitionKey: {
        paths: [ '/buyerId', '/orderMonth' ]
        kind: 'MultiHash'          // hierarchical partition key
        version: 2
      }
      defaultTtl: -1               // TTL enabled, but items only expire if they set ttl themselves
    }
    options: { autoscaleSettings: { maxThroughput: 60000 } }
  }
}

// Small lookup: which container (and later which stamp) each buyer lives in
resource placement 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-11-15' = {
  parent: db
  name: 'buyerPlacement'
  properties: {
    resource: {
      id: 'buyerPlacement'
      partitionKey: { paths: [ '/id' ], kind: 'Hash', version: 2 }
    }
    options: { autoscaleSettings: { maxThroughput: 1000 } }
  }
}
```

**Order IDs that hold their partition key.** .NET 9 added `Guid.CreateVersion7()`. A version 7 GUID starts with a Unix time in milliseconds. So you can read the order month straight from the ID.

```csharp
// Orders.Domain/OrderId.cs
using System.Globalization;

public readonly record struct OrderId(Guid Value)
{
    public static OrderId New() => new(Guid.CreateVersion7());

    // The first 48 bits of a version 7 GUID are Unix milliseconds (big-endian).
    public DateTimeOffset CreatedAt
    {
        get
        {
            Span<byte> b = stackalloc byte[16];
            Value.TryWriteBytes(b, bigEndian: true, out _);
            long ms = (long)b[0] << 40 | (long)b[1] << 32 | (long)b[2] << 24
                    | (long)b[3] << 16 | (long)b[4] << 8 | b[5];
            return DateTimeOffset.FromUnixTimeMilliseconds(ms);
        }
    }

    // Partition key level 2 is derived from the ID, never typed in separately.
    public string OrderMonth =>
        CreatedAt.UtcDateTime.ToString("yyyy-MM", CultureInfo.InvariantCulture);

    public override string ToString() => Value.ToString("N");
}
```

> **Aha!** Because `orderMonth` comes from the ID, a client that knows `buyerId` and `orderId` knows the **full** partition key. The URL `/buyers/{buyerId}/orders/{orderId}` becomes a point read of about 1 RU, with no lookup and no fan-out. Putting the shard key inside the ID is one of the cheapest methods in distributed data.

**Documents and keys.**

```csharp
// Orders.Infrastructure/OrderDocument.cs
using Microsoft.Azure.Cosmos;

public sealed record OrderDocument
{
    public required string Id { get; init; }
    public required string BuyerId { get; init; }        // partition key level 1
    public required string OrderMonth { get; init; }     // partition key level 2
    public required string Status { get; init; }         // Placed, Confirmed, Shipped, Cancelled
    public required DateTimeOffset PlacedAt { get; init; }
    public required string BuyerDisplayName { get; init; }
    public required IReadOnlyList<OrderLineDocument> Lines { get; init; }
    public IReadOnlyList<string> SupplierHistory { get; init; } = [];  // every supplier ever on this order
    public long Version { get; init; }
    public string Type { get; init; } = "order";
}

public sealed record OrderLineDocument(string Sku, string SupplierId, int Quantity, long UnitPriceMinor);

public static class OrderKeys
{
    public static PartitionKey For(string buyerId, string orderMonth) =>
        new PartitionKeyBuilder().Add(buyerId).Add(orderMonth).Build();

    public static PartitionKey For(string buyerId, OrderId id) => For(buyerId, id.OrderMonth);
}
```

**The shard key as a transaction boundary.** The order and its outbox record have the same `buyerId` and `orderMonth`, so they can be written all at once.

```csharp
// Orders.Infrastructure/OrderWriter.cs
public sealed class OrderWriter(BuyerPlacementResolver placements)
{
    public async Task PlaceAsync(OrderDocument order, OutboxDocument evt, CancellationToken ct)
    {
        Container orders = await placements.ResolveAsync(order.BuyerId, ct);
        PartitionKey pk = OrderKeys.For(order.BuyerId, order.OrderMonth);

        // Legal only because both items live in the same logical partition.
        using TransactionalBatchResponse result = await orders
            .CreateTransactionalBatch(pk)
            .CreateItem(order)
            .CreateItem(evt with { BuyerId = order.BuyerId, OrderMonth = order.OrderMonth })
            .ExecuteAsync(ct);

        if (!result.IsSuccessStatusCode)
            throw new OrderWriteFailedException(order.Id, result.StatusCode);
    }
}
```

> 🔗 **Deep dive:** You can write an event next to the data, and let the change feed send it. To see how, read [Messaging · Ch 3 — Variant A: Cosmos DB, where the change feed is the relay](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay).

**The lookup layer.** A tiny container, cached for a minute, tells the app where each buyer lives. During the migration it holds groups. In [Chapter 11](#dp-geode-stamps), the same idea sends tenants to stamps.

```csharp
// Orders.Infrastructure/BuyerPlacementResolver.cs
using System.Net;
using Microsoft.Extensions.Caching.Hybrid;

public sealed record PlacementTarget(string Database, string Container)
{
    public static readonly PlacementTarget Default = new("orders", "orders");
}

public sealed record BuyerPlacement(string Id, PlacementTarget Target);

public sealed class BuyerPlacementResolver(CosmosClient cosmos, HybridCache cache)
{
    private readonly Container _placements = cosmos.GetContainer("orders", "buyerPlacement");

    public async ValueTask<Container> ResolveAsync(string buyerId, CancellationToken ct)
    {
        PlacementTarget target = await cache.GetOrCreateAsync(
            $"placement:{buyerId}",
            async token =>
            {
                try
                {
                    var hit = await _placements.ReadItemAsync<BuyerPlacement>(
                        buyerId, new PartitionKey(buyerId), cancellationToken: token);
                    return hit.Resource.Target;
                }
                catch (CosmosException e) when (e.StatusCode == HttpStatusCode.NotFound)
                {
                    return PlacementTarget.Default;   // no override: the default container
                }
            },
            new HybridCacheEntryOptions { Expiration = TimeSpan.FromMinutes(1) },
            cancellationToken: ct);

        return cosmos.GetContainer(target.Database, target.Container);
    }
}
```

> **Watch out!** A cached lookup can be **old** until it expires. So the group move in the plan must pause the group's writes for longer than the cache time. Or it must remove the cache entries before releasing the waiting orders (HybridCache can remove by key and by tag). If you cannot clear a cached shard map, it will send writes to the wrong place.

**Which partition is hot?** Turn on Cosmos DB diagnostic settings in **resource-specific** mode. Send them to a Log Analytics workspace, and query RU by partition key. The table and column names are as documented at the time of writing. Check them for your workspace.

```text
// KQL · top partition keys by RU in the last hour (orders-v2)
CDBPartitionKeyRUConsumption
| where TimeGenerated > ago(1h)
| where CollectionName == "orders-v2"
| summarize TotalRU = sum(todouble(RequestCharge)) by PartitionKey
| top 10 by TotalRU desc
```

Alert on the **share** of RU used by the top key, not only on the container total. A key that takes more than, say, 15% of a container's RU is becoming a whale. Also alert on **storage per logical partition**. Rahul's 14 GB finding should have been an alert at 10 GB, months earlier.

> 🔗 **Deep dive:** To learn how to read the Normalized RU Consumption chart per partition key range, see [System Design · Ch 4 — Azure Cosmos DB: logical and physical partitions](#sd-replication-sharding/h-azure-cosmos-db-logical-and-physical-partitions). For general incident queries in KQL, see [Services · Ch 4 — Step 7: KQL queries for the war room](#services-observability/h-step-7-kql-queries-for-the-war-room).

**The exact Azure parts:**

- **Cosmos DB for NoSQL**, autoscale throughput on `orders-v2`, hierarchical partition key (`MultiHash`, up to three levels).
- **Session consistency** (the default), so a buyer sees their own writes in the same session.
- **Diagnostic settings** to Log Analytics in resource-specific mode. Also Azure Monitor alerts on Normalized RU Consumption by partition key range and on storage per key.
- **Azure App Configuration** feature flags to move groups of buyers. The placement container is the lasting record of where each buyer lives.

> **Try this yourself:** In the Cosmos DB Data Explorer, run the supplier query twice: once with only `supplierId` in the filter, then with `buyerId` added. Open **Query Stats** and compare the request charge and the number of partitions touched. That one screenshot will win more design arguments than any diagram.

## Pattern: Index Table

An **index table** is a second copy of some data, stored under a different key. It lets you find data without searching every part.

> [!IMPORTANT]
> Read from the index, but act on the source. The index can be a little behind.

### The core mechanics

An **index table** is a second store. Its key is the field you want to search by. It points back to (or copies part of) the records in the main store. In a sharded system, it lets you answer a question without the shard key, **without asking every shard**.

**An everyday example.** A phone book is sorted by surname. Finding Mrs Kamath's number is quick. Finding who owns the number 555-0142 means reading the whole book. So someone prints a second book, a **reverse directory**, sorted by number. It is very useful, but note three things:

- Somebody has to **print it** every time the main book changes (extra writes).
- It is always **a little out of date** (lag).
- It costs **paper** (stored twice).

This is the index table pattern, with all its trade-offs, in one picture.

Microsoft's Index Table pattern describes three shapes. Choosing between them is the first real design decision.

| Shape | What an index entry holds | Read cost | Write and storage cost | NexusCommerce verdict |
|---|---|---|---|---|
| **Key-only (pointer)** | `supplierId` plus the full key of the source: `buyerId`, `orderMonth`, `orderId` | One index query, then **one read by key for each result** | Small entries, cheap writes | Too many calls for a board of 50 rows |
| **Fully denormalised** | A full copy of every order, for each supplier | One query, everything is there | Every order copied 2 to 3 times, all fields | Wasteful, and shows other suppliers' lines |
| **Partially denormalised (covering)** | Exactly what the board shows, plus the pointer back | One query for the board. One read by key to open an order | Medium | **The choice** |

There is one detail that is easy to miss. One order has lines from **several suppliers**. The covering entry for Geeta holds **only Geeta's lines and Geeta's totals**.

"Why so careful?" Rohan asks. "Storage is cheap. Copy the whole order, and we never have to touch it again."

"Then Geeta opens her board and sees what Mary pays for wood," says Divya. "How do I explain that to the wood supplier?"

So the index entry is not only for speed. It is also a **privacy boundary**.

> **Aha!** An index entry is a **projection** (a selected view), not a copy. What goes in it is a product decision (what does the board show?), a security decision (who may see which fields?) and a speed decision.

**The steps in plain English.**

*Write path:*

1. The Orders service writes the order to `orders-v2`, split by buyer, as before. **The write path to the source of truth does not change.**
2. The Cosmos DB **change feed** shows the new version of the order. Changes are in order **inside each logical partition**, which here means for each order.
3. An **index maintainer** (an Azure Function on the change feed) gets a batch of changes.
4. For each order, it makes one entry for each supplier **now** on the order. It also makes a **tombstone** (a "removed" marker) for each supplier that was on it before but is not now (that is why `SupplierHistory` exists).
5. It writes each entry so that **repeats are safe**: the entry's `id` is `{orderId}:{supplierId}`. It replaces an entry only when the new `sourceVersion` is newer.
6. It records the **lag**: the time between the source write and the index write.

*Read path:*

1. The supplier portal asks for "Geeta's open orders".
2. The query router sees a `supplierId` and no `buyerId`. It sends the query to `ordersBySupplier`, which is split by supplier. It touches one part of the key and costs a few RU.
3. The board is drawn straight from the covering entries.
4. When Geeta opens or confirms an order, the app uses the pointer to do a **read by key on the source**, then acts on that.

```mermaid
sequenceDiagram
    participant Buyer as Buyer app
    participant Orders as Orders API
    participant Src as orders-v2 container
    participant CF as Change feed
    participant Fn as Index maintainer
    participant Idx as ordersBySupplier container
    participant Portal as Supplier portal
    Buyer->>Orders: place order with lines from 3 suppliers
    Orders->>Src: write order, version 1
    Orders-->>Buyer: 201 Created
    CF->>Fn: batch of changes for this buyer and month
    Fn->>Idx: upsert 3 entries, one per supplier, if newer
    Note over Src,Idx: typically a second or two of lag
    Portal->>Idx: open orders for Geeta, single partition prefix
    Idx-->>Portal: covering entries, only Geeta's lines
    Portal->>Src: point read by buyerId, orderMonth, orderId
    Src-->>Portal: the authoritative order and its ETag
```

**Read from the index, act on the source.** This one rule answers most consistency questions. The board can be a few seconds old. The **confirm** button cannot. So it reads the order from `orders-v2`, checks the status and the ETag (a version tag), and only then writes.

#### Five things the maintainer must get right

**1. Ordering and replays.** The change feed is in order inside a logical partition. The lease (a lock on a range) means only one maintainer copy handles a range at a time.

But you will still see **the same change twice** (after a crash, a new deploy, or a planned rebuild). The `sourceVersion` check makes repeats harmless: an older or equal version is ignored.

**2. Deletes.** In its default mode (**latest version**), the change feed shows creates and updates but **not deletes**. A fully deleted order would leave useless entries in the index for ever.

NexusCommerce never fully deletes orders. It sets `status = Cancelled`. The maintainer turns that into `removed = true` on the entries, with a TTL (time to live) so they expire later.

Cosmos DB also has an "all versions and deletes" change feed mode. Check its current status and limits on Microsoft Learn before you depend on it.

**3. Lines that move.** Suppose Mary edits an order and removes all of the wood supplier's lines. Then the wood supplier's entry must disappear.

The maintainer sees only the **new** version of the order. So it cannot know what changed unless the order **carries its own history**. That is why `OrderDocument` has `SupplierHistory`: every supplier that has ever been on the order.

The maintainer marks as removed those that are not on it any more.

> **Watch out!** This is the general lesson of point 3: **an index maintainer can only be as correct as the information in the change it gets.** Maybe the source document does not say enough to remove old entries. Then no clever code in the maintainer can fix it. Design the source document with the index in mind.

**4. Backfill and rebuild.** The latest-version change feed holds the current version of every item. So a **rebuild** is just a new processor (a new lease prefix) that reads **from the beginning** into a new container, `ordersBySupplier-v2`.

When it catches up, switch the router and delete the old one. You need this every time the entry shape changes, so practise it until it is boring.

**5. Lag is a feature, so show it.** Measure `now − source _ts` for every entry written, alert on the p95, and **show it to users**. "Updated 3 seconds ago" on Geeta's board turns lag from a bug report into a normal fact.

> 🔗 **Deep dive:** What does "a few seconds behind" mean? How do session tokens give read-your-writes? See [System Design · Ch 7 — Eventual consistency](#sd-consistency/h-eventual-consistency) and [Causal and session consistency](#sd-consistency/h-causal-and-session-consistency). This chapter needs only the rule: read from the index, act on the source.

#### Hierarchical partition keys: the alternative that sometimes works

Before you build an index, ask whether a **hierarchical partition key** already answers the question. It does when the second question is **inside** the first.

| Question | Nested in the shard key? | Hierarchical key `/buyerId`, `/orderMonth` answers it? |
|---|---|---|
| "Mary's orders this month" | Yes: full key | Yes, one partition |
| "Mary's orders this year" | Yes: first part of the key | Yes, only the partitions that hold that first part |
| "Orders for supplier Geeta" | **No**: each buyer uses many suppliers, and each supplier has many buyers | **No**. Supplier is not in the key at all |
| "Store 47's orders within Mary's chain" | Yes, if store were level 2 | Only if you design the key as `/buyerId`, `/storeId` |

Buyers and suppliers are **separate dimensions**. No order of key levels can put both first. This is the clearest sign that you need an index table (or a read model), not a better key.

Here are all the choices for "a question without the shard key":

```mermaid
flowchart TB
  Q["A hot query has no<br/>shard key in it"] --> N{"Is the field nested<br/>under the shard key?"}
  N -->|"yes"| H["Hierarchical partition key<br/>prefix query"]
  N -->|"no"| F{"How often, and<br/>how fresh?"}
  F -->|"rare, admin only"| FAN["Budgeted fan-out<br/>low priority"]
  F -->|"reporting, minutes old is fine"| AN["Analytics copy<br/>outside the operational store"]
  F -->|"frequent, seconds old is fine"| S{"One lookup field,<br/>or many filters and text?"}
  S -->|"one field"| IT["Index table<br/>from the change feed"]
  S -->|"a shaped screen from many sources"| RM["Read model<br/>Chapter 4"]
  S -->|"free text, facets"| AIS["Azure AI Search index"]
```

> **Aha!** Cosmos DB has a preview feature that keeps a second container, split in a different way, for you. It first appeared as "materialized views" and has since been called "global secondary indexes". If its status, limits and price suit you, it lets you **buy** this pattern instead of building it. Check Microsoft Learn for its current state before you plan around it. Everything in this section about lag, cost and limits still applies.

And here are the choices compared for the supplier board:

```mermaid
quadrantChart
  title Answering supplier queries on a buyer-partitioned store
  x-axis Low build and run effort --> High build and run effort
  y-axis Poor read efficiency --> Great read efficiency
  quadrant-1 Worth building
  quadrant-2 Cheap wins
  quadrant-3 Fine for rare queries
  quadrant-4 Costly detours
  Fan-out query: [0.12, 0.1]
  Managed secondary index: [0.28, 0.74]
  Index table from change feed: [0.5, 0.86]
  Read model: [0.68, 0.8]
  Search index: [0.78, 0.68]
  Repartition by supplier: [0.62, 0.3]
  Analytics copy: [0.4, 0.34]
```

### Pattern boundaries

**When to use it**

| Architectural trigger | Why an index table fits |
|---|---|
| A frequent query that must be fast filters on a field that is not the shard key | It turns a fan-out into a lookup in one partition |
| The lookup is on **one field** (or a small, fixed set of fields) | A simple key-to-entries map is all you need |
| The source is a partitioned store with a change feed or CDC (change data capture) | The index can be updated later, outside the write path |
| A few seconds of old data is fine for **reading**, as long as actions check the source | "Read from the index, act on the source" works |

**When NOT to use it**

- **The query is rare.** A nightly report or an admin search can fan out, ideally at low priority. Do not keep an index for a query that runs 10 times a day.
- **The reader must see new writes at once on that path.** A supplier does not need to see an order the moment the buyer places it. A payments check might. There, a later-updated index will let you down.
- **The query is really a whole screen.** If you join orders, shipments and invoices into one view, you are building a **read model**, not an index. Call it that and design it properly ([Chapter 4](#dp-cqrs-event-sourcing)).
- **It is really a search.** Free text, near matches, filters and ranking belong in Azure AI Search, not in a home-made index container.
- **The index key has few different values.** An index by `status` (five values) makes five huge partitions, and every new order goes into "Placed".

**Hard boundaries and trade-offs**

| Concern | Where it breaks | Mitigation |
|---|---|---|
| **Eventual consistency** | Readers see the index seconds behind. During incidents, minutes | Show how fresh it is. Act on the source. Alert on p95 lag |
| **Extra writes** | Every source write becomes 1 + N writes (N suppliers on the order) | Covering entries, not full copies. A small indexing policy on the index container. TTL on closed entries |
| **The index becomes the bottleneck** | Keys with few values. One very large supplier. One single maintainer | Keys with many values and levels. Scale the maintainer. One maintainer per index |
| **Parallel limit of the maintainer** | The change feed processor cannot use more copies than it has **leases** (about one per physical partition range) | Keep work per change small. Write in batches. Watch the estimated lag |
| **Drift** (copy and source slowly differ) | Bugs, missed deletes, bad documents | A nightly check that samples and repairs. A holding container for failures |
| **Format changes** | A change in entry shape needs every entry written again | Versioned index containers, rebuilt from the start of the change feed |
| **Too many indexes** | One index per screen, each adding write cost | Limit the number of indexes per source. Turn groups of them into a read model |

**The "index becomes the bottleneck" trap, with an example.** In the first design review, someone suggested a second index, `ordersByStatus`, for the operations dashboard. Think it through. Status has five values.

Every new order is written to the `Placed` partition. That one logical partition gets **100% of new-order index writes**, and it will grow towards the storage limit.

You would have built one hot partition on purpose, to avoid asking 46 quiet ones. The fix is not to do it. The dashboard reads a small **count** per status, calculated ahead (a read model), not a list.

`ordersBySupplier` has the same trap. A national paint brand that sells through NexusCommerce takes about 22% of orders. With a simple `/supplierId` key, its entries would form one logical partition that keeps growing. So the index container uses the same method as the source: a hierarchical key, `/supplierId` then `/orderMonth`.

**A rough calculation: what did the index cost?**

| | Before (fan-out) | After (index table) |
|---|---|---|
| Board queries | 47/s × 1,840 RU ≈ **86,500 RU/s** | 47/s × about 6 RU ≈ **280 RU/s** |
| Extra writes | none | 30 orders/s × 2.3 suppliers × (1 RU read + about 10 RU upsert) ≈ **760 RU/s** |
| Extra storage | none | about 1.5 KB × 2.3 entries × 31,000 orders/day ≈ **107 MB/day** |
| Freshness | live | about 1 to 2 seconds behind |

That is about **1,040 RU/s instead of 86,500**: about one eightieth of the throughput. Seema gets her answer: "We stopped paying for the same answer 47 times a second. Now we pay a small, steady amount every time an order is written."

> **Boundary check:** An index table is the right tool when **one** field (not the shard key) is queried **often**, and readers can accept **seconds** of lag. If any of those three words changes (many fields, rarely, instantly), use a different tool.

> **Mini-challenge:** Geeta clicks **Confirm** on an order. For the next 1.5 seconds her board still shows "Placed", so she clicks again. What stops a double confirm, and what should the screen do?

<details><summary>Answer</summary>

The confirm action never trusts the index. It reads the source order by key and checks that the status is still `Placed`. Then it replaces the order with an `IfMatchEtag` condition (only if unchanged).

The second click either finds `Confirmed` already (and returns success, safely), or loses the ETag race and gets a 412 error, which the API turns into "already confirmed". The screen should update the row and hide the button as soon as the first confirm succeeds.

It should not wait for the index to catch up.

</details>

### Monolith vs distributed

| | Inside one database | Across shards and services |
|---|---|---|
| **How** | `CREATE INDEX IX_OrderLines_SupplierId ON OrderLines (SupplierId)` | A separate container, updated from the change feed |
| **Who keeps it up to date** | The database engine | **You**: a maintainer service that you deploy, watch and fix |
| **Consistency** | Updated in the **same transaction** as the row | Updated **after** the row, later |
| **Ways it fails** | Slower writes, broken-up index pages | Lag, drift, useless entries, bad changes |
| **Cost** | Hidden inside write time and storage | Clear RU for every extra write, shown on the bill |
| **Changing it** | `ALTER INDEX`, online rebuilds | A versioned rebuild from the start of the change feed |

"In SQL, all of this was one line," says Amit. "`CREATE INDEX`, and then lunch."

"And who repaired that index after a crash?" Vikram asks.

"The database did."

"Who repairs this one?"

Amit looks at Kiran. She is already writing the alert.

> **Aha!** A secondary index in a relational database **is** an index table. The database just does the hard parts for you: all-at-once updates, crash recovery and rebuilds. When you split across machines, those hard parts become yours. That does not mean you should avoid the pattern. It means the maintainer is a real service that someone owns and watches.

### Azure and C# implementation

**The plan in plain English:**

1. Create `ordersBySupplier` with a hierarchical key (`/supplierId`, `/orderMonth`), a small indexing policy and TTL turned on.
2. Create a `leases` container for the change feed processor.
3. Deploy an **Azure Function** with a Cosmos DB trigger on `orders-v2`. It builds covering entries, with a version check, removed markers and a lag metric.
4. Route queries in the Orders API: buyer queries go to the source, supplier queries to the index. Everything else is refused or sent to reporting.
5. Run a nightly check that samples recent orders and repairs drift.

**The index containers.** This is the shape only. Check property names in the current docs.

```bicep
// infra/orders-index.bicep (shape only), same database as orders-v2
resource ordersBySupplier 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-11-15' = {
  parent: db
  name: 'ordersBySupplier'
  properties: {
    resource: {
      id: 'ordersBySupplier'
      partitionKey: {
        paths: [ '/supplierId', '/orderMonth' ]   // hierarchical: a giant supplier spans partitions
        kind: 'MultiHash'
        version: 2
      }
      defaultTtl: -1                               // entries set ttl when an order closes
      indexingPolicy: {
        indexingMode: 'consistent'
        includedPaths: [
          { path: '/status/?' }
          { path: '/placedAt/?' }
          { path: '/removed/?' }
        ]
        excludedPaths: [ { path: '/*' } ]          // lean: cheaper writes for a write-amplified container
        compositeIndexes: [
          [ { path: '/status', order: 'ascending' }, { path: '/placedAt', order: 'descending' } ]
        ]
      }
    }
    options: { autoscaleSettings: { maxThroughput: 10000 } }
  }
}

resource leases 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-11-15' = {
  parent: db
  name: 'leases'
  properties: {
    resource: { id: 'leases', partitionKey: { paths: [ '/id' ], kind: 'Hash', version: 2 } }
    options: { throughput: 400 }
  }
}
```

> **Watch out!** The default indexing policy indexes **every** property. This container's whole job is to take extra writes, so that wastes RU. Index only the fields the board filters and sorts on. Each excluded field makes all of those 760 RU/s a little cheaper.

**The index entry.**

```csharp
// Orders.IndexMaintainer/SupplierOrderEntry.cs
using Microsoft.Azure.Cosmos;

public sealed record SupplierOrderEntry
{
    public required string Id { get; init; }               // "{orderId}:{supplierId}"
    public required string SupplierId { get; init; }       // index key level 1
    public required string OrderMonth { get; init; }       // index key level 2
    public required string OrderId { get; init; }          // pointer back to the source...
    public required string BuyerId { get; init; }          // ...with the source's full partition key
    public required string BuyerDisplayName { get; init; }
    public required string Status { get; init; }
    public required DateTimeOffset PlacedAt { get; init; }
    public required IReadOnlyList<OrderLineDocument> Lines { get; init; }   // this supplier's lines only
    public required long TotalMinor { get; init; }
    public required long SourceVersion { get; init; }
    public bool Removed { get; init; }                     // always written, never left undefined
    public int? Ttl { get; init; }                         // set when the order closes

    public static PartitionKey KeyFor(string supplierId, string orderMonth) =>
        new PartitionKeyBuilder().Add(supplierId).Add(orderMonth).Build();

    private const int ClosedEntryTtlSeconds = 400 * 24 * 3600;

    public static IEnumerable<SupplierOrderEntry> ProjectFrom(OrderChange order)
    {
        var bySupplier = order.Lines.GroupBy(l => l.SupplierId).ToDictionary(g => g.Key, g => g.ToList());
        bool closed = order.Status is "Delivered" or "Cancelled";

        // One entry per supplier that ever touched the order: live ones, then tombstones.
        foreach (string supplierId in order.SupplierHistory.Union(bySupplier.Keys))
        {
            bool present = bySupplier.TryGetValue(supplierId, out var lines);
            yield return new SupplierOrderEntry
            {
                Id = $"{order.Id}:{supplierId}",
                SupplierId = supplierId,
                OrderMonth = order.OrderMonth,
                OrderId = order.Id,
                BuyerId = order.BuyerId,
                BuyerDisplayName = order.BuyerDisplayName,
                Status = order.Status,
                PlacedAt = order.PlacedAt,
                Lines = present ? lines! : [],
                TotalMinor = present ? lines!.Sum(l => l.UnitPriceMinor * l.Quantity) : 0,
                SourceVersion = order.Version,
                Removed = !present || order.Status == "Cancelled",
                Ttl = closed || !present ? ClosedEntryTtlSeconds : null
            };
        }
    }
}
```

`OrderChange` is the maintainer's **own** contract for reading the change feed. It lists only the fields it needs, plus the Cosmos DB `_ts` system property to measure lag. The maintainer does not use the Orders service's internal classes. So the Orders team can add fields without breaking it.

```csharp
// Orders.IndexMaintainer/OrderChange.cs
using System.Text.Json.Serialization;

public sealed record OrderChange(
    string Id, string BuyerId, string OrderMonth, string Status, DateTimeOffset PlacedAt,
    string BuyerDisplayName, IReadOnlyList<OrderLineDocument> Lines,
    IReadOnlyList<string> SupplierHistory, long Version, string Type,
    [property: JsonPropertyName("_ts")] long Ts);   // seconds since the Unix epoch
```

**The maintainer: an Azure Function on the change feed.** This uses the .NET isolated worker and the Cosmos DB extension. Attribute and property names are as documented at the time of writing. Check them for your extension version.

```csharp
// Orders.IndexMaintainer/OrdersBySupplierProjector.cs
using System.Diagnostics.Metrics;
using System.Net;
using Microsoft.Azure.Cosmos;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;

public sealed class OrdersBySupplierProjector(CosmosClient cosmos, IMeterFactory meters,
    ILogger<OrdersBySupplierProjector> log)
{
    private readonly Container _index = cosmos.GetContainer("orders", "ordersBySupplier");
    private readonly Histogram<double> _lag = meters.Create("NexusCommerce.Orders.Index")
        .CreateHistogram<double>("orders_by_supplier.lag", unit: "s");

    [Function(nameof(OrdersBySupplierProjector))]
    [ExponentialBackoffRetry(5, "00:00:02", "00:01:00")]   // without a retry policy, a failed batch is not redelivered
    public async Task Run(
        [CosmosDBTrigger(
            databaseName: "orders",
            containerName: "orders-v2",
            Connection = "CosmosOrders",                  // identity-based: CosmosOrders__accountEndpoint
            LeaseContainerName = "leases",
            LeaseContainerPrefix = "bySupplier-")]        // a new prefix = a new processor = a rebuild
        IReadOnlyList<OrderChange> changes,
        CancellationToken ct)
    {
        foreach (OrderChange order in changes)
        {
            if (order.Type != "order") continue;          // outbox records share the container

            foreach (SupplierOrderEntry entry in SupplierOrderEntry.ProjectFrom(order))
                await UpsertIfNewerAsync(entry, ct);

            _lag.Record(DateTimeOffset.UtcNow.ToUnixTimeSeconds() - order.Ts);
        }
    }

    private async Task UpsertIfNewerAsync(SupplierOrderEntry entry, CancellationToken ct)
    {
        PartitionKey pk = SupplierOrderEntry.KeyFor(entry.SupplierId, entry.OrderMonth);
        string? etag = null;
        try
        {
            ItemResponse<SupplierOrderEntry> current =
                await _index.ReadItemAsync<SupplierOrderEntry>(entry.Id, pk, cancellationToken: ct);
            if (current.Resource.SourceVersion >= entry.SourceVersion)
            {
                log.LogDebug("Skipping stale change {EntryId} v{Version}", entry.Id, entry.SourceVersion);
                return;                                   // a replay or an older change: harmless
            }
            etag = current.ETag;
        }
        catch (CosmosException e) when (e.StatusCode == HttpStatusCode.NotFound) { }

        await _index.UpsertItemAsync(entry, pk, new ItemRequestOptions
        {
            IfMatchEtag = etag,                           // lose a race? the retry re-reads and re-checks
            EnableContentResponseOnWrite = false          // don't pay to send the body back
        }, ct);
    }
}
```

> **Watch out!** With the Cosmos DB trigger, an unhandled error does not automatically run the batch again. The checkpoint (saved position) can move on, and the change is lost from the index without any message. So the function has a **retry policy**, and the nightly check exists. Check the current retry and checkpoint behaviour for your extension version. It is the most important detail in this code.

**Query routing in the Orders API.** The router makes the rule clear: a query must have a shard key or a field with an index. If not, it is refused.

```csharp
// Orders.Api/OrderQueryRouter.cs
using System.Runtime.CompilerServices;
using Microsoft.Azure.Cosmos;

public enum QueryRoute { PointRead, BuyerPartition, SupplierIndex }

public sealed record OrderQuery(string? BuyerId = null, string? SupplierId = null, OrderId? OrderId = null);

public sealed class UnroutableQueryException(string message) : Exception(message);

public sealed class OrderQueryRouter(BuyerPlacementResolver placements, CosmosClient cosmos)
{
    private readonly Container _bySupplier = cosmos.GetContainer("orders", "ordersBySupplier");

    public static QueryRoute Route(OrderQuery q) => q switch
    {
        { BuyerId: not null, OrderId: not null } => QueryRoute.PointRead,
        { BuyerId: not null }                     => QueryRoute.BuyerPartition,
        { SupplierId: not null }                  => QueryRoute.SupplierIndex,
        _ => throw new UnroutableQueryException(
                 "Order queries need a buyerId or a supplierId. Use the reporting store for anything else.")
    };

    // Supplier board: a prefix query on the index, never a fan-out on the source.
    public async IAsyncEnumerable<SupplierOrderEntry> OpenOrdersForSupplierAsync(
        string supplierId, DateTimeOffset since, [EnumeratorCancellation] CancellationToken ct)
    {
        var query = new QueryDefinition("""
            SELECT * FROM e
            WHERE e.supplierId = @supplierId
              AND e.status IN ('Placed', 'Confirmed')
              AND e.removed = false
              AND e.placedAt >= @since
            ORDER BY e.status ASC, e.placedAt DESC
            """)
            .WithParameter("@supplierId", supplierId)
            .WithParameter("@since", since.UtcDateTime);

        using FeedIterator<SupplierOrderEntry> page = _bySupplier.GetItemQueryIterator<SupplierOrderEntry>(
            query, requestOptions: new QueryRequestOptions { MaxItemCount = 50 });

        while (page.HasMoreResults)
            foreach (SupplierOrderEntry entry in await page.ReadNextAsync(ct))
                yield return entry;
    }

    // "Act on the source": the confirm button always starts here.
    public async Task<ItemResponse<OrderDocument>> ReadSourceAsync(string buyerId, OrderId id, CancellationToken ct)
    {
        Container orders = await placements.ResolveAsync(buyerId, ct);
        return await orders.ReadItemAsync<OrderDocument>(id.ToString(), OrderKeys.For(buyerId, id), cancellationToken: ct);
    }
}
```

A few details matter more than they seem:

- Write `e.removed = false`, not `NOT e.removed`. In Cosmos DB SQL, a missing property is **undefined**, and undefined in a filter drops the item. The projector always writes `Removed`, so the filter never meets an undefined value.
- The `ORDER BY` matches the composite index in the Bicep (`status` ascending, `placedAt` descending). Without it, the query fails or costs more.
- `placedAt` is compared in UTC. Store and compare times in one format, or comparing them as text will give wrong results.

**Nightly reconciliation** (checking two copies match). Drift happens, so make it visible and self-repairing. Once a night, a timer function reads a sample of orders changed in the last day.

This is a cross-partition query with a cost limit, run at low priority if your SDK supports priority-based execution (check its current status). The function works out what the index **should** hold, compares it with reads from the index, fixes differences and records a `drift` count.

```csharp
// Orders.IndexMaintainer/IndexReconciler.cs (the heart of it)
foreach (OrderChange order in sample)
foreach (SupplierOrderEntry expected in SupplierOrderEntry.ProjectFrom(order))
{
    SupplierOrderEntry? actual = await TryReadAsync(expected, ct);
    if (actual is null || actual.SourceVersion < expected.SourceVersion)
    {
        drift.Add(1, new KeyValuePair<string, object?>("supplierId", expected.SupplierId));
        await _index.UpsertItemAsync(expected, SupplierOrderEntry.KeyFor(expected.SupplierId, expected.OrderMonth),
            cancellationToken: ct);
    }
}
```

A drift count of zero most nights, with a rare one, is healthy. A drift count that grows means a bug in the maintainer, and you found it before Geeta did.

```mermaid
flowchart LR
  BUY["Buyer apps"] --> API["Orders API<br/>Container Apps"]
  API -->|"writes, buyer queries"| SRC["Cosmos DB orders-v2<br/>buyerId then orderMonth"]
  SRC -->|"change feed"| FN["Azure Functions<br/>index maintainer"]
  FN --> IDX["Cosmos DB ordersBySupplier<br/>supplierId then orderMonth"]
  FN --> LEASE["Cosmos DB leases"]
  PORTAL["Supplier portal"] --> API
  API -->|"supplier queries"| IDX
  FN -.->|"lag metric"| AI["Application Insights"]
  REC["Nightly reconciler<br/>Azure Functions timer"] -.->|"sample, compare, repair"| IDX
  REC -.->|"budgeted read"| SRC
  AI -.->|"lag p95 alert"| ONCALL["Kiran's on-call rota"]
```

**The exact Azure parts:**

- **Cosmos DB** containers `orders-v2` (source), `ordersBySupplier` (index, hierarchical key, small indexing policy, TTL) and `leases`.
- **Azure Functions** on the **.NET isolated worker** with the Cosmos DB trigger. It connects with an identity (`CosmosOrders__accountEndpoint`) and a managed identity that has a Cosmos DB data role, with no password. Choose a hosting plan whose maximum number of copies is at least the number of leases you expect.
- **Application Insights** through the Azure Monitor OpenTelemetry package. It gets the `orders_by_supplier.lag` histogram and the checker's `drift` counter. Alert when p95 lag is over 30 seconds for 5 minutes, and when drift is above zero three nights in a row.
- The supplier board shows how fresh each entry is ("updated 2 s ago"), from the index's own `_ts`.

> **Try this yourself:** Point a second function with a new `LeaseContainerPrefix` at `orders-v2`, and have it write into an empty `ordersBySupplier-v2`. Watch it fill from the beginning and then move on to live changes. That is your rebuild procedure. Run it once in a test environment before you ever need it for real.

## Pattern: Static Content Hosting

Files that rarely change, such as images and PDFs, go straight from storage through servers near the user. Your app servers don't have to send them.

> [!CAUTION]
> Private files must skip the edge cache. A cache that ignores the query string also ignores the access token in it.

### The core mechanics

**Static Content Hosting** means putting files that are the **same for every visitor** in a storage service. Examples are images, PDFs, fonts and JavaScript files. The storage service sends them directly over HTTP, usually behind a CDN. Your application stops handling those files. It only gives out **URLs**.

**An everyday example.** In a trade showroom, every visitor who wants a product leaflet must wait at the sales desk. The salesperson walks to the back office, copies the leaflet and hands it over. Meanwhile, the customer who wants to place a large order waits behind 40 leaflet collectors.

The fix is easy to see: put printed leaflets in a **rack by the door**, filled by the print shop. The salespeople go back to selling.

That is exactly what happened on Monday at 10:05. The Catalogue service, the part of the system that knows contract prices, was busy copying photos.

**What counts as "static" at NexusCommerce:**

| Content | Who may see it | How often it changes | Where it lives | How it's served | Cache-Control |
|---|---|---|---|---|---|
| Product image sizes | Everyone | When a supplier uploads a new photo | `media` container | Front Door, then Blob Storage | `public, max-age=31536000, immutable` |
| Public list-price PDFs | Everyone | Monthly | `media` container, `pricelists/public/` | Front Door, then Blob Storage | Versioned files: immutable. The `latest` link: a short-lived redirect |
| Supplier portal front end | Everyone | Every release | `$web` container (static website) | Front Door, then the static website address | Files with a hash in the name: immutable. `index.html`: `no-cache` |
| **Contract** price-list PDFs | **One buyer** | When a contract changes | Private `contracts` container | A **valet key** (short-lived link) straight to Blob Storage. Not stored at the edge | `private, no-store` |
| Raw supplier uploads | Nobody, until scanned | Once | Private `incoming` container | Never sent out | Not applicable |

> **Watch out!** `no-cache` does not mean "do not cache". It means "you may keep a copy, but **check with me** before you use it". That is just what you want for `index.html`: a cheap check every time, so a new release is picked up at once. "Do not store at all" is `no-store`.

> **Why Blob Storage for the PDFs, and not the database?** The price lists had 8 MB each, and 600 downloads an hour kept SQL connections open. A blob has its own URL, so the browser fetches it without your API. Large files in SQL also go through its log and its backups. The database has one advantage: file and row change in one transaction. **I'd change when** the files are few and small, and must change with their row. [Duel in detail](#why-storage/h-blob-storage-or-the-database)

**The steps in plain English.**

*Publish path (once per change):*

1. The supplier uploads the original photo **directly** to the private `incoming` container with a short-lived valet key. The API never sees the file.
2. Blob Storage sends a `BlobCreated` event through **Event Grid**.
3. After the malware scan passes, a function makes the image sizes (320, 640 and 1280 pixels wide). It calculates a **content hash** (a fingerprint of the file). It writes each size to `media` with a **versioned name** and an immutable (never changes) `Cache-Control` header.
4. Only **after** the files exist does it point the product record at the new images. File first, pointer second, never the other way round.
5. The old images are tagged `retired`, not deleted.

*Serve path (millions of times):*

1. The Catalogue API returns product JSON with image URLs on the CDN host name, for example `https://cdn.nexuscommerce.example/media/products/sup-geeta/PNT-0042/PNT-0042.a7f3c29e41d0.r2.w640.webp`.
2. The browser asks the nearest **Front Door** edge for that URL.
3. If the edge has it (a hit), it answers in milliseconds. If not (a miss), Front Door gets it from Blob Storage over **Private Link**, keeps a copy as long as `Cache-Control` allows, and answers.
4. Your app servers never see any image data.

```mermaid
sequenceDiagram
    participant B as Buyer browser
    participant API as Catalogue API
    participant FD as Front Door edge
    participant ST as Blob Storage media
    B->>API: GET product PNT-0042
    API-->>B: JSON with versioned image URLs, short cache
    B->>FD: GET image URL, width 640
    alt edge has a fresh copy
        FD-->>B: 200 from cache, a few ms
    else miss
        FD->>ST: GET blob over Private Link
        ST-->>FD: 200 with immutable Cache-Control
        FD-->>B: 200, and keep the copy
    end
    Note over B,FD: the next buyer near this edge gets a hit
```

#### Versioned names: the whole trick

The most important design decision: **the content at a URL never changes**. A new photo gets a **new URL**, because the URL contains a hash of the file. For example, Geeta uploads a better picture of her paint tin. The old picture keeps its old address, and the new one gets its own. This gives three good things:

- You can cache every file for a year with `immutable`. Browsers do not even check again.
- **You do not need to purge** anything when content changes. The old URL is just not used any more.
- Going back is free. Point the product record back at the old hash, and the old URLs are still there and still cached.

What does change is the small item that **points** at the files. It is cached only for a short time. Examples are the product JSON, the HTML page and the portal's `index.html`. Only these ever need purging or re-checking.

One case is awkward: people want a link that **stays the same**. Suppliers paste "my current price list" into emails, and that link must still work when next month's PDF replaces this month's. The answer is a tiny **alias** address, `/pricelists/public/{supplierId}/latest.pdf`.

It returns a short-lived `302` redirect to the current versioned URL. The alias is live and cheap. The 8 MB PDF behind it is fixed and cached.

> 🔗 **Deep dive:** To learn how edges build cache keys, check again with ETags and use origin shields, see [System Design · Ch 1 — CDNs and the edge](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer). For the Cache-Control words, see [Code: telling caches what to do](#sd-networking/h-code-telling-caches-what-to-do).
>
> To learn why clearing caches is hard in general, see [System Design · Ch 6 — Invalidation: the hard part](#sd-caching/h-5-invalidation-the-hard-part). This section only covers what is special to this pattern.

#### Public is easy; private is a different pattern

Contract price lists are **for one buyer each**. Mary's chain must never download what a rival chain pays. So they cannot use a public, cached address. Instead:

1. The buyer's app asks the Pricing API for "my contract price list".
2. The API checks who is asking. Then it creates a **user delegation SAS**: read-only, for one file, valid for a few minutes.
3. The browser downloads the PDF **straight from Blob Storage**. No app server sends it, and no edge keeps a copy.

This is the **Valet Key** pattern, and it has its own chapter.

> 🔗 **Deep dive:** The valet key is covered in this track in [Chapter 10](#dp-claim-check-async). The C# to create a user delegation SAS is in [System Design · Ch 10 — Issuing a user delegation SAS in C#](#sd-data-pipelines/h-issuing-a-user-delegation-sas-in-c). Why big files belong in Blob Storage, not your API, is in [Part A: big files belong in blob storage](#sd-data-pipelines/h-part-a-big-files-belong-in-blob-storage-not-in-your-api).

> **Watch out!** Never put SAS-protected files behind a Front Door route that caches and **ignores the query string** (the part of the URL after `?`). The SAS is in the query string. The first allowed request is stored under a key **without** the SAS. Then Front Door gives that stored private file to anyone who asks for the plain path, with no token. Private content must skip the edge cache, or use a route with caching off.

### Pattern boundaries

**When to use it**

| Architectural trigger | Why static hosting fits |
|---|---|
| App servers use CPU, memory or connections to send files | It moves the files to systems built for that job |
| Many users ask for the same files | One copy at the edge serves thousands |
| Users are far from your region | The edge is near them. Your server is not |
| A front end is a set of files (a single-page app) | Storage plus CDN is the natural host. No web server is needed |
| Traffic comes in spikes (offers, emails, launches) | The CDN takes the spike. Your storage sees only the misses |

**When NOT to use it**

- **The content is per user.** Personal documents need a permission check on every access: a valet key or a protected endpoint, not a public cached URL.
- **The content is calculated for each request.** A contract price calculation is live. If it is slow, that is an asynchronous request-reply problem ([Chapter 10](#dp-claim-check-async)), not a hosting one.
- **It is a small internal tool.** For 20 office users, `UseStaticFiles` in the app is fine. A storage account, CDN profile and pipeline is extra work you do not need.
- **Every access must be recorded per user.** A request answered by the edge never reaches your storage logs. If the rules require "who downloaded what, when", serve through a checked path and log it there.

**Hard boundaries and trade-offs**

| Concern | Where it breaks | Mitigation |
|---|---|---|
| **Invalidation** (clearing old copies) | You replace a file in place. The edge and every browser keep the old copy until the TTL ends. Purges are per path and take time to spread. **You cannot purge browsers at all** | Names that never change content, with versions. Purge only short-lived pointers (HTML, JSON, aliases) |
| **Broken links** | You delete old versions while cached pages, apps or **emails** still point at them | Retire, do not delete. Keep retired versions much longer than the longest-living link |
| **Private content at the edge** | SAS in the query string plus a cache that ignores query strings | Private content skips the edge cache |
| **Static website address** | Always open to everyone. One `$web` container per account. No custom response headers of its own | Use it only for public front ends. Add headers with Front Door rules |
| **User files on your domain** | An uploaded SVG or HTML file runs script under your domain (stored XSS, a script attack) | Serve user content from a separate host name with no cookies. Use `X-Content-Type-Options: nosniff`. Turn SVGs into plain pixel images |
| **Cost** | Charges for data sent out and for requests. Too many image copies (sizes × formats × products) | Watch the cache hit ratio. Keep a small, fixed set of sizes |
| **Correct file details** | Wrong `Content-Type` (PDFs download as `application/octet-stream`). Missing CORS for fonts | Set headers at upload. Test them in the pipeline |

> **Boundary check:** Static Content Hosting is for files that are **the same for everyone allowed to see them**. When the content depends on **who** is asking, you have left this pattern. You need a valet key or a protected endpoint.

### Monolith vs distributed

| | Served by the app (`wwwroot`, `UseStaticFiles`, or a controller streaming blobs) | Storage plus CDN |
|---|---|---|
| **Who does the work** | Your app's CPU, memory and connections | Blob Storage and the Front Door edge |
| **Scaling** | Scale the whole app to serve more files | Mostly separate from your app |
| **Shared failure** | A file spike slows the APIs on the same copies (Monday 10:05) | A file spike hardly reaches your storage |
| **Deployment** | Files ship inside the app image | Files are published separately, with versions |
| **Good enough when** | Small, internal or early apps | Public, worldwide, spiky or heavy content |

"Moving all the images takes weeks," says Vikram. "The next offer goes out on Friday. What can we do until then?"

"There is a middle step," says Kiran. "We put **Front Door in front of the app** and send immutable `Cache-Control` headers. The edge takes most requests, and the app sees only the misses."

"Is that the full pattern?"

"No. But on Monday it would have saved checkout."

> **Why Front Door for the images, and not Redis?** Redis stands behind the app servers. So all 180,000 image requests would still reach them. Front Door keeps copies near the buyers, and most requests never arrive at the app. But it knows only whole answers: it can't count, sort or lock, and Redis can. **I'd change when** the answer is made for the app itself, such as a calculated contract price. [Duel in detail](#why-redis/h-redis-or-a-cdn)

> 🔗 **Deep dive:** For Front Door caching rules for media and public pages, see [System Design · Ch 6 — Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages). For a full media delivery design, see [System Design · Case 5 — CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door). For hosting a single-page app, see [Deploying Angular to Azure](#ng-azure-deploy) or [Deploying React and Next.js to Azure](#react-azure-deploy).

### Azure and C# implementation

**The plan in plain English:**

1. Create a storage account for media with no public network access. Create a second account whose `$web` container hosts the supplier portal front end.
2. Put **Azure Front Door Premium** in front. It reaches the media account over **Private Link** (a private network path).
3. Add a route for `/media/*` with caching on and query strings ignored. Add a rule set that adds security headers and a backup TTL.
4. Publish files with a .NET pipeline that hashes, names, sets headers and refuses to replace a file.
5. Retire old versions with blob index tags. A lifecycle rule moves them to cheaper storage. A clean-up job deletes them much later.

**The storage layout.**

```text
stnexusmedia (no public network access; reached by Front Door over Private Link)
  incoming/{supplierId}/{uploadId}                       raw uploads, private, never served
  media/products/{supplierId}/{sku}/{sku}.{hash12}.r2.w320.webp
  media/products/{supplierId}/{sku}/{sku}.{hash12}.r2.w640.webp
  media/products/{supplierId}/{sku}/{sku}.{hash12}.r2.w1280.webp
  media/pricelists/public/{supplierId}/list.{hash12}.pdf
  contracts/{buyerId}/{contractId}/pricelist.{hash12}.pdf   private, valet key only

stnexusweb
  $web/index.html                                        no-cache
  $web/assets/main.{hash}.js                             immutable
```

The `r2` in the image names is a **rendition version** (which way the sizes were made). Increase it if you change how you make them (a new quality setting, a new format). If you do not, the new images would have the same names as the old ones. Then the "never replace" rule would keep the old files without telling you.

**Turn on the static website** for the portal front end. It is a data setting, so people usually do it with the command line, not as a property in Bicep:

```bash
az storage blob service-properties update \
  --account-name stnexusweb --auth-mode login \
  --static-website --index-document index.html --404-document index.html
```

(Using `index.html` as the "not found" page lets the single-page app's router handle links to inner pages.)

**Front Door: origin, route and rules.** This shows the shape only. Check the API version, property names and the Private Link approval step in the current docs.

```bicep
// infra/edge-media.bicep (shape only)
resource mediaOrigins 'Microsoft.Cdn/profiles/originGroups@2024-02-01' = {
  parent: fd
  name: 'media-storage'
  properties: {
    loadBalancingSettings: { sampleSize: 4, successfulSamplesRequired: 3, additionalLatencyInMilliseconds: 50 }
  }
}

resource mediaOrigin 'Microsoft.Cdn/profiles/originGroups/origins@2024-02-01' = {
  parent: mediaOrigins
  name: 'blob-media'
  properties: {
    hostName: '${mediaAccount.name}.blob.${environment().suffixes.storage}'
    originHostHeader: '${mediaAccount.name}.blob.${environment().suffixes.storage}'
    httpsPort: 443
    priority: 1
    weight: 1000
    sharedPrivateLinkResource: {                 // Premium: approve the connection on the storage account
      privateLink: { id: mediaAccount.id }
      groupId: 'blob'
      privateLinkLocation: mediaAccount.location
      requestMessage: 'Front Door to media storage'
    }
  }
}

resource mediaRules 'Microsoft.Cdn/profiles/ruleSets@2024-02-01' = {
  parent: fd
  name: 'mediaRules'
}

resource securityHeaders 'Microsoft.Cdn/profiles/ruleSets/rules@2024-02-01' = {
  parent: mediaRules
  name: 'securityHeaders'
  properties: {
    order: 1
    conditions: []
    actions: [
      {
        name: 'ModifyResponseHeader'
        parameters: {
          typeName: 'DeliveryRuleHeaderActionParameters'
          headerAction: 'Overwrite'
          headerName: 'X-Content-Type-Options'
          value: 'nosniff'
        }
      }
    ]
  }
}

resource fallbackTtl 'Microsoft.Cdn/profiles/ruleSets/rules@2024-02-01' = {
  parent: mediaRules
  name: 'fallbackTtl'
  properties: {
    order: 2
    conditions: []
    actions: [
      {
        name: 'RouteConfigurationOverride'
        parameters: {
          typeName: 'DeliveryRuleRouteConfigurationOverrideActionParameters'
          cacheConfiguration: {
            cacheBehavior: 'OverrideIfOriginMissing'   // honour the blob's Cache-Control when present
            cacheDuration: '1.00:00:00'                // otherwise one day
            queryStringCachingBehavior: 'IgnoreQueryString'
            isCompressionEnabled: 'Enabled'
          }
        }
      }
    ]
  }
}

resource mediaRoute 'Microsoft.Cdn/profiles/afdEndpoints/routes@2024-02-01' = {
  parent: endpoint
  name: 'media'
  dependsOn: [ mediaOrigin ]
  properties: {
    originGroup: { id: mediaOrigins.id }
    patternsToMatch: [ '/media/*' ]               // maps to the 'media' container on the origin
    ruleSets: [ { id: mediaRules.id } ]
    supportedProtocols: [ 'Https' ]
    httpsRedirect: 'Enabled'
    forwardingProtocol: 'HttpsOnly'
    linkToDefaultDomain: 'Enabled'
    cacheConfiguration: {
      queryStringCachingBehavior: 'IgnoreQueryString'
      compressionSettings: { isCompressionEnabled: true, contentTypesToCompress: [ 'image/svg+xml' ] }
    }
  }
}
// No route sends /contracts/* through Front Door. Private files go browser-to-storage with a valet key.
```

> **Aha!** Notice what is **not** in the Bicep: any route for the `contracts` container. The safest way to keep private content off the edge is to have no route for it.

**The upload pipeline: versioned, safe to repeat, never replacing.**

```csharp
// Catalogue.Media/VersionedAssetPublisher.cs
using System.Security.Cryptography;
using Azure;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Microsoft.Extensions.Options;

public sealed record PublishedImageSet(string Sku, string Hash, IReadOnlyDictionary<int, Uri> ByWidth);

public sealed class MediaOptions { public required Uri CdnBase { get; init; } }   // https://cdn.nexuscommerce.example/

public interface IImageResizer
{
    Task<Stream> ToWebpAsync(Stream original, int width, CancellationToken ct);
}

public sealed class VersionedAssetPublisher(BlobServiceClient blobs, IImageResizer resizer, IOptions<MediaOptions> options)
{
    private const int RenditionVersion = 2;
    private const string Immutable = "public, max-age=31536000, immutable";
    private static readonly int[] Widths = [320, 640, 1280];

    public async Task<PublishedImageSet> PublishProductImageAsync(
        string supplierId, string sku, Stream original, CancellationToken ct)
    {
        // 1. Hash the original. Same bytes, same names: re-running the pipeline is a no-op.
        using var buffer = new MemoryStream();
        await original.CopyToAsync(buffer, ct);
        string hash = Convert.ToHexStringLower(SHA256.HashData(buffer.ToArray()))[..12];

        BlobContainerClient media = blobs.GetBlobContainerClient("media");
        var urls = new Dictionary<int, Uri>();

        foreach (int width in Widths)
        {
            string path = $"products/{supplierId}/{sku}/{sku}.{hash}.r{RenditionVersion}.w{width}.webp";
            BlobClient blob = media.GetBlobClient(path);

            buffer.Position = 0;
            await using Stream rendition = await resizer.ToWebpAsync(buffer, width, ct);

            try
            {
                await blob.UploadAsync(rendition, new BlobUploadOptions
                {
                    HttpHeaders = new BlobHttpHeaders { ContentType = "image/webp", CacheControl = Immutable },
                    Conditions = new BlobRequestConditions { IfNoneMatch = ETag.All },   // never overwrite
                    Tags = new Dictionary<string, string> { ["state"] = "live", ["sku"] = sku }
                }, ct);
            }
            catch (RequestFailedException e) when (e.ErrorCode == BlobErrorCode.BlobAlreadyExists)
            {
                // Already published by an earlier attempt or a duplicate event. Same bytes; nothing to do.
            }

            urls[width] = new Uri(options.Value.CdnBase, $"media/{path}");
        }

        return new PublishedImageSet(sku, hash, urls);
    }
}
```

The function that runs it starts on the Event Grid `BlobCreated` event for `incoming/`, **after** the malware scan has passed (the quarantine pattern in [Chapter 12](#dp-ops-security)). It publishes the sizes. **Then** it updates the product record (which sends `ProductImageChanged` through the outbox). **Then** it retires the old set:

```csharp
// Catalogue.Media/RetireImageSet.cs (the order of operations is the point)
PublishedImageSet next = await publisher.PublishProductImageAsync(supplierId, sku, original, ct);   // 1. blobs exist
string? previousHash = await catalogue.SwapImageSetAsync(sku, next, ct);                         // 2. pointer moves

if (previousHash is not null)                                                                     // 3. retire, don't delete
{
    string today = DateTimeOffset.UtcNow.ToString("yyyy-MM-dd");
    await foreach (TaggedBlobItem old in media.FindBlobsByTagsAsync(
        $"\"sku\" = '{sku}' AND \"state\" = 'live'", ct))
    {
        if (!old.BlobName.Contains($".{previousHash}.")) continue;
        await media.GetBlobClient(old.BlobName).SetTagsAsync(
            new Dictionary<string, string> { ["state"] = "retired", ["sku"] = sku, ["retiredAt"] = today },
            cancellationToken: ct);
    }
}
```

**Retired files: cheap now, deleted much later.** A lifecycle rule moves retired images to the Cold tier. A weekly clean-up job deletes them a long time after they were retired.

```json
{
  "rules": [
    {
      "enabled": true,
      "name": "retired-media-to-cold",
      "type": "Lifecycle",
      "definition": {
        "filters": {
          "blobTypes": [ "blockBlob" ],
          "prefixMatch": [ "media/products/" ],
          "blobIndexMatch": [ { "name": "state", "op": "==", "value": "retired" } ]
        },
        "actions": {
          "baseBlob": { "tierToCold": { "daysAfterModificationGreaterThan": 30 } }
        }
      }
    }
  ]
}
```

```csharp
// Catalogue.Media/RetiredMediaSweeper.cs (weekly timer function)
string cutoff = DateTimeOffset.UtcNow.AddDays(-400).ToString("yyyy-MM-dd");   // ISO dates compare as strings
await foreach (TaggedBlobItem item in media.FindBlobsByTagsAsync(
    $"\"state\" = 'retired' AND \"retiredAt\" < '{cutoff}'", ct))
{
    await media.DeleteBlobIfExistsAsync(item.BlobName, cancellationToken: ct);
}
```

Why 400 days? Because of the **offer emails**. An email is like a cache that you cannot purge and that never expires.

Retailers open last spring's offer next spring to order again. Broken images in that email make the company look broken. Lifecycle conditions count from when the file was last **changed**, not from when you tagged it.

So the clean-up job does the long, exact deletion, and the lifecycle rule only does the cheap tier move.

> 🔗 **Deep dive:** The format of lifecycle rules and access tiers is in [System Design · Ch 10 — A lifecycle rule](#sd-data-pipelines/h-a-lifecycle-rule).

**The `latest` alias.**

```csharp
// Catalogue.Api/PriceListEndpoints.cs
app.MapGet("/pricelists/public/{supplierId}/latest.pdf",
    async (string supplierId, IPriceListCatalog lists, HttpContext http, CancellationToken ct) =>
    {
        PriceListVersion? latest = await lists.LatestPublicAsync(supplierId, ct);
        if (latest is null) return Results.NotFound();

        // Short-lived: browsers reuse it for a minute. The PDF behind it is immutable.
        http.Response.Headers.CacheControl = "public, max-age=60";
        return Results.Redirect(latest.CdnUrl.ToString(), permanent: false);
    });
```

**Headers for each kind of content, in one place:**

| Content | `Cache-Control` | Other headers |
|---|---|---|
| Versioned images and PDFs | `public, max-age=31536000, immutable` | `Content-Type` set at upload. `X-Content-Type-Options: nosniff` from Front Door |
| `latest` alias redirect | `public, max-age=60` | `Location` to the versioned URL |
| Portal `index.html` | `no-cache` | Security headers added by Front Door rules |
| Product JSON from the Catalogue API | `public, max-age=60, s-maxage=300` for the public catalogue. `private, no-store` for anything with contract prices | `ETag` |
| Contract PDFs through a valet key | `private, no-store` (set on the file) | `Content-Disposition: attachment` |

```mermaid
flowchart LR
  SUP["Geeta uploads<br/>a new photo"] -->|"valet key, direct"| IN["Blob Storage<br/>incoming, private"]
  IN --> EG["Event Grid<br/>BlobCreated"]
  EG --> SCAN["Defender for Storage<br/>malware scan verdict"]
  SCAN --> FN["Azure Functions<br/>renditions and hash"]
  FN -->|"1 · write, never overwrite"| MEDIA["Blob Storage<br/>media, versioned names"]
  FN -->|"2 · swap pointer"| CAT["Catalogue service<br/>Container Apps"]
  FN -.->|"3 · tag old set retired"| MEDIA
  MEDIA -->|"Private Link"| FD["Azure Front Door<br/>Premium edge cache"]
  FD --> BUY["Buyers and<br/>promotion emails"]
  CAT -->|"JSON with URLs"| BUY
```

```mermaid
stateDiagram-v2
  [*] --> Uploaded: valet key upload to incoming
  Uploaded --> Quarantined: scan finds malware
  Uploaded --> Published: scan clean, renditions written
  Published --> Live: product record points at this hash
  Live --> Retired: a newer image set replaces it
  Retired --> Live: rollback, pointer moved back
  Retired --> Cold: lifecycle rule after 30 days
  Cold --> Deleted: sweeper after 400 days
  Quarantined --> [*]
  Deleted --> [*]
```

**The exact Azure parts:**

- **Blob Storage** (StorageV2): `media` and `contracts` in an account with public network access off. A `$web` static website in a second account for the portal front end. Also blob index tags, a lifecycle policy, and soft delete as a safety net.
- **Azure Front Door Premium**: add a Private Link origin to the media account, and a `/media/*` route with caching and `IgnoreQueryString`. Add a rule set for security headers and a backup TTL, and a custom domain such as `cdn.nexuscommerce.example`. Remember that Front Door (classic) retires on 31 March 2027. Put new work on Standard or Premium.
- **Event Grid** for `BlobCreated`, and **Azure Functions** for image sizes and clean-up. Also **Defender for Storage** malware scanning before publishing (check the current docs for feature names and result tags).
- **Catalogue service** on Container Apps returns URLs, never files.

> **Try this yourself:** Ask for one image URL twice through Front Door with `curl -sI` and look at the response headers. You will see the `Cache-Control` you set at upload. On the second request, a header shows a cache hit (the exact header name is in the Front Door docs). Then ask for the same file straight from the storage account's public address. It should fail, because the account only accepts traffic over Private Link.

## How these patterns combine

Which reads must be cheap? All three patterns answer this one question. They are one design decision seen from three sides: **make the expensive questions cheap by paying on the write side, and keep files away from your app servers.**

- **Sharding creates the problem that Index Table solves.** Once you pick `buyerId`, supplier questions become fan-outs. The index table is the planned, paid-for answer.
- **The index table is also sharded.** It needs its own good key (`supplierId`, then `orderMonth`) and has the same hot-key rules. So patterns can repeat inside each other.
- **Index Table and Materialized View.** An index table answers "**which** records match this key?" with a small, covering entry. A materialized view (the read side of CQRS, [Chapter 4](#dp-cqrs-event-sourcing)) answers "**what** does this screen need?", often joining several sources. The supplier board started as an index. If it grows to show shipments and invoices too, turn it into a read model.
- **Change feed and outbox.** The same change feed that updates the index also sends `OrderPlaced` to Service Bus. One feed has several readers, each with its own lease prefix.
- **Sagas update the source, and the index follows.** When the checkout saga ([Chapter 3](#dp-saga)) moves an order from `Placed` to `Confirmed`, it writes only to `orders-v2`. The index catches up by itself, which keeps the saga simple.
- **Lookup sharding grows into deployment stamps.** Today `buyerPlacement` says "which container". In year 4 it says "which stamp", and Mary's chain gets its own stamp ([Chapter 11](#dp-geode-stamps)).
- **Static hosting passes private files to the valet key.** Public files go through Front Door. Files for one buyer go through a SAS ([Chapter 10](#dp-claim-check-async)). The edge in front of both is also where gateway routing starts ([Chapter 7](#dp-gateway-bff)).
- **Throttling meets resilience.** The SDK retries 429 errors from Cosmos DB. [Chapter 9](#dp-resilience) shows what stops a storm of retries when RU runs short.

```mermaid
flowchart TB
  EDGE["Azure Front Door"] -->|"/media/*"| BLOB["Blob Storage<br/>static content"]
  EDGE -->|"/api/*"| GW["Azure API Management<br/>Chapter 7"]
  GW --> ORD["Orders API<br/>Container Apps"]
  ORD -->|"placement lookup"| MAP["buyerPlacement<br/>lookup shard map"]
  ORD --> SRC["Cosmos DB orders-v2<br/>sharded by buyer and month"]
  SRC -->|"change feed"| IDX["Index maintainer<br/>Azure Functions"]
  IDX --> BYS["Cosmos DB ordersBySupplier<br/>index table"]
  SRC -->|"change feed"| RELAY["Event relay<br/>to Service Bus"]
  RELAY --> RM["Read models<br/>Chapter 4"]
  SAGA["Checkout saga<br/>Chapter 3"] --> SRC
  PRICE["Pricing API"] -.->|"valet key, Chapter 10"| PRIV["Blob Storage<br/>contracts, private"]
  MAP -.->|"year 4"| STAMP["Deployment stamps<br/>Chapter 11"]
```

And here is Geeta's Monday morning, before and after:

```mermaid
journey
  title Geeta's Monday morning, before and after
  section Before
    Opens the incoming orders board: 2: Geeta
    Waits five minutes for a refresh: 1: Geeta
    Buyer waits on a colour-match confirmation: 1: Geeta, Mary
  section After
    Board shows new orders within seconds: 5: Geeta
    Confirms the order against the source of truth: 5: Geeta
    Promotion images load instantly for buyers: 4: Geeta, Mary
```

The rollout took most of spring and summer in year 2:

```mermaid
timeline
  title Year 2 data and edge changes at NexusCommerce
  section Week 1
    Monday incident : Kill switch slows the supplier board
    Review : Three patterns agreed on the whiteboard
  section Weeks 2 to 4
    Index table : ordersBySupplier built behind a flag
    Static content : Media pipeline and Front Door route
  section Weeks 5 to 8
    Board cut-over : Suppliers move to the index in cohorts
    Image cut-over : Catalogue stops serving bytes
  section Months 3 to 5
    Resharding : orders-v2 with a hierarchical key, buyer cohorts migrate
    Clean-up : Old orders container retired
```

## Production guardrails

One line in this list caused a discussion. "We show the lag to the suppliers?" Divya asks. "Then everybody sees that we're late."

"They notice it anyway," says Kiran. "Three seconds don't make Geeta angry. A board that is old and doesn't say so makes her angry."

Check the whole list before your data layout goes live.

- [ ] Every container has a written **shard key decision**: the queries it makes cheap and the queries it makes expensive.
- [ ] Alerts on RU share **per partition key** and storage **per logical partition**, not only container totals.
- [ ] Queries on busy paths **must** include the shard key or use an index. The query router refuses all others.
- [ ] Fan-out queries are allowed only off the busy path, with a page size, a time limit and low priority (where supported).
- [ ] A **lookup layer** (placement map) exists before you need to move a tenant or reshard.
- [ ] Index entries are **covering but as small as possible**, and never hold fields the reader may not see.
- [ ] The index maintainer is **safe to repeat** (IDs built from the data, version check), has a **retry policy**, and sets bad changes aside.
- [ ] Source documents keep enough history (`SupplierHistory`, soft deletes) for the maintainer to remove old entries.
- [ ] Index **lag** is measured, alerted on and **shown to users**. Actions always read the source again.
- [ ] A **nightly check** samples, compares, repairs and reports drift.
- [ ] Index containers use a **small indexing policy** and TTL on closed entries.
- [ ] A practised **rebuild** procedure: new lease prefix, new container, start from the beginning, switch, delete.
- [ ] Static files use names with a **content hash** that never change. Nothing published is ever replaced.
- [ ] Only pointers (HTML, JSON, aliases) are cached for a short time or purged.
- [ ] Retired files live longer than the longest-living link, **including links in emails**.
- [ ] **No** private or SAS-protected content behind a caching route. Storage has no public network access.
- [ ] Files that users upload are scanned before publishing and served from a separate host name with `nosniff`.

## War stories

An index, a logo and a price list. In each story, people trusted a copy and didn't ask how old it was, or who could see it.

> **Production war story:** **The index that fell 40 minutes behind.** In autumn of year 2, NexusCommerce added a regional chain. It loaded two years of the chain's old orders: three million documents in one hour. All of them went through the change feed. The maintainer's plan allowed at most 10 copies, so it could not use all its leases. Lag grew to 40 minutes.
>
> In those 40 minutes, supplier boards showed no new orders. Three suppliers called support, sure their accounts were broken.
>
> **Fix:** bulk loads now write with `"type": "import"` at a limited speed. The maintainer skips them on the live path, and a separate one-time job indexes them. The board's freshness label turns amber after 60 seconds.
>
> **Lesson:** size the index maintainer for your **biggest burst of writes**, not your normal day. Lag that users can see is much better than lag they find out by themselves.

> **Production war story:** **The logo that would not die.** This was before the versioned pipeline. A supplier changed its brand. Someone uploaded the new logo over `logo.png`, which was served with `max-age=31536000`.
>
> Front Door was purged in minutes. Browsers were not, because **you cannot purge a browser**. For weeks, returning buyers saw the old logo.
>
> **Fix:** use names with a content hash for everything with a long TTL. Add a CI check that rejects uploads to an existing path. **Lesson:** "immutable" is a promise. If you break it once, the caches you do not control will keep you to it.

> **Production war story:** **The contract price list on the public edge.** During the year-3 security audit ([Chapter 12](#dp-ops-security)), a tester found something. A contract PDF downloaded once with a valid SAS could be downloaded again **without** one, from the CDN host name. A helpful engineer had added `/contracts/*` to the media route "for speed", and the route ignored query strings. The edge stored the first allowed copy under the plain path. Nothing had yet leaked to a real outsider. **Fix:** the route was deleted, the edge purged, and a policy check now fails any Front Door route whose origin path includes a private container. **Lesson:** a cache key that ignores the query string also ignores the SAS in it.

## Interview corner

Practise these interview questions before you read the answers.

**Q: What's the difference between sharding, table partitioning and read replicas?**
A: Read replicas **copy** all the data to grow **reads**. Table partitioning splits a table **inside one database** to make it easier to manage. It adds no write capacity. Sharding splits rows **across machines**, so it grows writes and storage. The price is cross-shard queries and transactions. Try replicas and a bigger server first. There is more at [Interview bank · Junior and mid-level](#dp-interview-junior).

**Q: Your Cosmos DB orders container is partitioned by buyer. Suppliers now need "my open orders" with low latency. What are your options?**
A: A fan-out query is fine only if it is rare. For a busy path, build an **index table**. It is a container split by supplier (with a second key level for big suppliers), updated from the change feed. It holds covering entries with only that supplier's lines and a pointer back. First check whether a managed secondary-index feature fits. Splitting by supplier instead just moves the fan-out to buyers, because buyers and suppliers are separate dimensions. There is more at [Interview bank · Senior](#dp-interview-senior).

**Q: How do you keep an index table correct?**
A: Use IDs built from the data and a source version check, so repeats are harmless. Soft deletes and supplier history in the source let the maintainer mark old entries as removed. A retry policy and a holding container deal with bad changes. Measure lag and show it to users. Actions always read the source again. A nightly check samples and repairs drift. Rebuilds use a new lease prefix from the start of the change feed.

**Q: How would you change the partition key of a live Cosmos DB container with zero downtime?**
A: You cannot change it in place. Create a new container with the new key. Copy with a change feed processor started from the beginning (upserts that are safe to repeat). Put a **placement lookup** in front, so you can move tenants in groups. For each group, pause its writes for a short time and wait for the lag to reach zero. Then change its placement and continue. Keep the old container as a way back for a while. There is more at [Interview bank · Principal and architect](#dp-interview-principal).

**Q: A product photo changed but buyers still see the old one. Why, and how do you design so it can't happen?**
A: The file was replaced in place under a long `max-age`, so the edge and browsers kept their copies. Purging fixes the edge but not browsers. Design with names that hold a **content hash** and never change. A new photo is a new URL. The product record points at the new URL. Only that short-cached pointer ever changes.

> 🔗 **Deep dive:** For the general interview versions, see [System Design · Tier 2 — How do you choose a good shard key?](#sd-interview-tier2/h-q21-how-do-you-choose-a-good-shard-partition-key) and [How do you reshard a live database without downtime?](#sd-interview-tier2/h-q22-how-do-you-reshard-a-live-database-without-downtime). Also see [System Design · Tier 1 — What does a CDN do?](#sd-interview-tier1/h-q3-what-does-a-cdn-do-and-how-do-cache-control-headers-decide-what-it-caches).

## Key takeaways

- **A shard key draws five boundaries at once**: transactions, queries, uniqueness, scale and how far damage spreads. Choose it as an aggregate boundary, and write down which questions it makes expensive.
- **Shard keys do not go bad. New questions appear.** Watch for busy queries without the key before they reach production.
- **Put the shard key inside the ID** (a version 7 GUID holds its month), and reads by key stay cheap for ever.
- **A lookup layer lets you change things slowly**: moving in groups, placing very large buyers, and later, deployment stamps.
- **Index Table turns a fan-out into a lookup**, for a small, steady write cost. Covering entries are selected views, and can also protect privacy.
- **Read from the index, act on the source.** Lag is a feature: measure it, alert on it, show it.
- **The index can become the bottleneck.** Use index keys with many values and levels. Never index by a status with five values.
- **Static content belongs at the edge, under names that never change content.** Purge pointers, not files. Keep old versions longer than your longest-living link.
- **Private files skip the edge cache.** A cache that ignores the query string also ignores the SAS in it.

## Check your knowledge

**1. What happens to a query that doesn't include the shard key?**

<details><summary>Show answer</summary>

It has to fan out, which means asking many partitions. That makes it expensive. An index table can turn it into a lookup.

</details>

**2. You read an item from an index table and want to change it. What do you do?**

<details><summary>Show answer</summary>

Act on the source data, not the index copy. The index may lag behind.

</details>

**3. How do you stop users seeing an old product photo?**

<details><summary>Show answer</summary>

Give each version a new file name, so a name never changes content. Purge pointers, not files.

</details>

## Next steps

- [Claim check, asynchronous request-reply and valet key](#dp-claim-check-async)
- [CQRS and event sourcing](#dp-cqrs-event-sourcing)
- [Geode, deployment stamps and multi-region active-active](#dp-geode-stamps)

## Sources

- Microsoft Azure Architecture Center, Cloud Design Patterns: [Sharding pattern](https://learn.microsoft.com/azure/architecture/patterns/sharding), [Index Table pattern](https://learn.microsoft.com/azure/architecture/patterns/index-table), [Static Content Hosting pattern](https://learn.microsoft.com/azure/architecture/patterns/static-content-hosting), [Valet Key pattern](https://learn.microsoft.com/azure/architecture/patterns/valet-key) and the [catalogue](https://learn.microsoft.com/azure/architecture/patterns/).
- Microsoft Learn: [Partitioning and horizontal scaling in Azure Cosmos DB](https://learn.microsoft.com/azure/cosmos-db/partitioning-overview), [Hierarchical partition keys](https://learn.microsoft.com/azure/cosmos-db/hierarchical-partition-keys), [Change feed processor](https://learn.microsoft.com/azure/cosmos-db/nosql/change-feed-processor), [Azure Cosmos DB trigger for Azure Functions](https://learn.microsoft.com/azure/azure-functions/functions-bindings-cosmosdb-v2-trigger), [Transactional batch operations](https://learn.microsoft.com/azure/cosmos-db/nosql/transactional-batch).
- Microsoft Learn: [Static website hosting in Azure Storage](https://learn.microsoft.com/azure/storage/blobs/storage-blob-static-website), [Caching with Azure Front Door](https://learn.microsoft.com/azure/frontdoor/front-door-caching), [Azure Front Door rule sets](https://learn.microsoft.com/azure/frontdoor/front-door-rules-engine), [Blob index tags](https://learn.microsoft.com/azure/storage/blobs/storage-manage-find-blobs), [Lifecycle management](https://learn.microsoft.com/azure/storage/blobs/lifecycle-management-overview), [User delegation SAS](https://learn.microsoft.com/rest/api/storageservices/create-user-delegation-sas).
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly), the chapter on partitioning: secondary indexes by document and by term.
- Eric Evans, *Domain-Driven Design* (Addison-Wesley), on aggregates as consistency boundaries.
- [.NET `Guid.CreateVersion7`](https://learn.microsoft.com/dotnet/api/system.guid.createversion7) and [HybridCache in ASP.NET Core](https://learn.microsoft.com/aspnet/core/performance/caching/hybrid) on Microsoft Learn.
