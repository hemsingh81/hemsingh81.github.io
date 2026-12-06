---
title: Chapter 5 · Sharding, index table and static content hosting
track: Design Patterns
date: 2026-12-02
summary: Split NexusCommerce's order data along a deliberate shard key, answer supplier questions with a change-feed index table instead of fan-out queries, and move product images and price-list PDFs off the app servers onto Blob Storage behind Azure Front Door.
---

## In short

This chapter is about **where the bytes live, and which questions they can answer cheaply**.

> **Related tracks:** [Databases in Depth: Ch 7 · Thinking in NoSQL: Cosmos DB partitioning and RU economics](#db-cosmos-partitioning); [Databases in Depth: Ch 6 · PostgreSQL index types, partitioning and connection pooling](#db-postgres-scale).

- **Sharding** splits one big dataset across many partitions so writes and storage can scale out. Every shard key makes some questions cheap and every other question expensive.
- **Index Table** pays for those other questions in advance: a second, differently keyed copy of just enough data, kept up to date from the change feed.
- **Static Content Hosting** stops your app servers acting as a very expensive file server. Images and PDFs go straight from storage, through a CDN edge, to the browser.

The thread that ties them together: **decide which reads must be cheap, then pay for that decision on the write side, on purpose.**

## The architectural crisis

### Monday, 08:52, year 2

It's the first Monday of the spring trade season. Hardware stores restock paint, garden tools and timber before the weekend rush, and NexusCommerce is carrying more orders than ever: about 31,000 a day, peaking at roughly 30 a second between 9 and 10 a.m.

Since the end of year 1, orders have lived in **Cosmos DB**. Darshan Rane's Orders team extracted the service from the modular monolith and chose **`/buyerId`** as the partition key. It was a good choice for everything they knew about at the time. Checkout, order history and credit holds all start from a buyer, so every one of those reads hit exactly one partition.

At **08:52**, Charu Bedi's phone buzzes.

```text
ALERT  orders-db  Sev 2
Rate of 429 TooManyRequests above 5% for 3 minutes
Normalized RU consumption: 100% (46 of 46 partition key ranges)
```

A **429** is Cosmos DB saying "you've spent your budget". Cosmos DB charges every operation in **request units (RU)**, and a container has a throughput budget in **RU per second**. Go over it and requests are rejected. The SDK retries them, which keeps things working but slow.

By **08:58**, checkout p99 latency has climbed from 320 ms to 4.1 seconds. Trisha, procurement manager at the national hardware chain and NexusCommerce's biggest buyer, is submitting the weekly restock for 212 stores. Her submit button spins, times out and says "Something went wrong". She tries twice more. The idempotency keys from year 1 mean she's only charged once.

> 🔗 **Deep dive:** Already covered in detail in [Services · Ch 5 · Idempotency, retries and sagas — How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works).

Charu pulls up the partition chart. Every bar is at 100%, not just one.

"That's not a hot partition," she says on the bridge call. "That's every partition on fire at the same time."

She sorts the diagnostic logs by RU. One query shape dominates:

```sql
SELECT * FROM o
WHERE o.supplierId = @supplierId
  AND o.status IN ('Placed', 'Confirmed')
ORDER BY o.placedAt DESC
```

It costs **1,840 RU** per run. It runs **47 times a second**.

"Who ships that query?" asks Darshan.

The answer arrives at 09:04. Friday's release added an **Incoming orders** board to the supplier portal. It refreshes every 30 seconds. This morning, 1,400 suppliers opened it at the same time. 1,400 boards refreshing every 30 seconds is about 47 queries a second. At 1,840 RU each, that's roughly **86,000 RU/s**, on a container whose autoscale maximum is 60,000.

Nakul Sood, the data engineer, puts it plainly:

"The container is partitioned by buyer. That query has no buyer in it. So Cosmos DB has to ask all 46 physical partitions, every time, for every supplier."

"So we repartition by supplier?" Darshan asks.

"Then Trisha's order history fans out across every partition instead. And an order holds lines from several suppliers. Whose partition does it live in?"

At **09:20**, Charu uses the kill switch: a feature flag stretches the board's refresh from 30 seconds to 5 minutes. RU consumption falls to 55%. Checkout recovers by 09:31.

At **10:40**, Prerna calls support. She runs a small paint supplier and a buyer is waiting for her to confirm a colour-match order. "My incoming orders board is five minutes behind. My whole morning runs on that screen."

### Monday, 10:05: the photocopier

The second fire starts while the first is still smoking.

At 10:05, Lavanya Kamath's team sends the "Spring colour range" promotion to 6,000 retailers. Each email shows 40 product images. Each image URL points at the **Catalogue service**: `GET /catalogue/images/{sku}?w=320`.

That endpoint reads the original photo from Blob Storage, **resizes it on every request**, and streams it back through ASP.NET Core. In 20 minutes it receives 180,000 requests.

Catalogue's replicas scale to their maximum of 30 and sit at 90% CPU. Catalogue also serves **contract prices** to checkout. Price lookups slow down, and checkout's p95 climbs again. Meanwhile, the monthly **price-list PDFs** (8 MB each, stored as `varbinary(max)` columns in Azure SQL) are downloaded 600 times in an hour. Every download holds a SQL connection open while the bytes trickle out to a slow 4G phone.

Charu, looking at the dashboards: "We're running the most expensive photocopier in the company."

### Monday, 14:00: the review

Himani Ranade, the CFO, opens the afternoon review with one number. "The Cosmos DB line on this month's bill is running at 3.1 times last month's. What did we buy?"

"Mostly," says Nakul, "we bought the same answer 47 times a second."

Then he adds something nobody wanted to hear. While digging through the partition statistics he found **a second bomb with a slower fuse**. Trisha's chain places about 18% of all orders, and every one of them lives in a single **logical partition** (`buyerId = the chain's ID`). It's at 14 GB. At the time of writing, a Cosmos DB logical partition is capped at 20 GB. When it fills, writes for NexusCommerce's biggest customer start failing.

Vaibhav Kulshreshtha, the CTO, asks the question he always asks. "No re-platforming. What's the smallest set of changes that fixes this properly?"

You go to the whiteboard.

```mermaid
flowchart LR
  SP["Supplier portal<br/>Incoming orders board<br/>every 30 s"] --> API["Orders API<br/>Container Apps"]
  BUY["Buyer checkout<br/>Trisha's restock"] --> API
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
| Supplier board fans out to 46 partitions | The shard key serves buyers; suppliers have no cheap path | **Index Table** |
| Trisha's chain heading for the logical partition cap | The shard key's boundary is too coarse for one giant buyer | **Sharding**, done deliberately (hierarchical key) |
| App servers resize and stream images and PDFs | Static bytes flow through dynamic compute | **Static Content Hosting** |

"Three patterns," you say. "None of them is new. What's new is that we choose the trade-offs on purpose this time."

> **Aha!** Nobody made a bad decision here. `/buyerId` was the right key for the queries that existed in year 1. Shard keys don't go bad; **new questions** arrive that the key was never asked to answer. Your job is to notice the new question before it reaches production.

## Pattern: Sharding

### The core mechanics

**Sharding** means splitting one dataset **horizontally** (by rows) across several stores. Each store is a **shard**. Every shard has the same shape but holds different rows. A **shard key** (in Cosmos DB, the **partition key**) decides which shard each row belongs to, and a **router** sends each request to the right shard.

**The everyday analogy.** A wholesale distributor outgrows its one warehouse and opens four. Now every pallet needs an address rule:

- **Range:** customers with postcodes 1 to 25 go to warehouse A, 26 to 50 to warehouse B, and so on.
- **Hash:** scramble the customer number and use the result to pick a warehouse, so customers spread evenly.
- **Lookup:** keep a clipboard at head office listing which warehouse serves which customer. The giant customer gets a warehouse of its own.

Whichever rule they choose, two things become true. A delivery to **one customer** is a trip to one warehouse. A question like "everything we hold from supplier X" is a trip to **all four**.

Microsoft's Sharding pattern names exactly these three strategies.

| Strategy | How routing works | NexusCommerce example | Great at | Breaks when |
|---|---|---|---|---|
| **Lookup** (directory) | A shard map: key to shard | "Buyer `chain-212` lives in the `orders-v2` container"; later, "this tenant lives in stamp 3" | Moving one tenant on its own; isolating giants | The map is slow, stale or down. It's now critical infrastructure |
| **Range** | Contiguous key ranges per shard | Closed orders by month into an archive store | Range scans ("all of March"); tiering old data | The key always grows. Every new write lands in the newest range |
| **Hash** | `hash(key)` picks the shard | Cosmos DB hashes `buyerId` onto physical partitions | Even spread of keys | You need ranges on the key, or one key is far heavier than the rest |

Most production systems combine them. NexusCommerce ends up with **hash by default, plus a lookup override for whales**, plus a **range** dimension (the order month) inside each buyer.

> 🔗 **Deep dive:** Already covered in detail in [System Design · Ch 4 · Replication, partitioning and sharding — Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key), with the mechanics of rings and virtual nodes in [Consistent hashing, step by step](#sd-replication-sharding/h-consistent-hashing-step-by-step) and [Rebalancing strategies](#sd-replication-sharding/h-rebalancing-strategies). This chapter assumes those and focuses on the pattern's boundaries.

**The plain-English algorithm for every request:**

1. **Find the shard key** in the request: the `buyerId` from the token or the route.
2. **Check the lookup overrides.** Is this buyer pinned somewhere special (a dedicated container, a migration cohort, a stamp)?
3. **Otherwise hash.** Cosmos DB does this step for you inside the container.
4. **Send the operation to that one shard.**
5. **No shard key in the request?** It's a cross-shard question. Send it to an **index table**, a **read model**, or an explicit fan-out with a budget. Never let it fan out by accident.
6. **A write that touches two shard keys?** Split it. One aggregate per shard per transaction; anything bigger is a saga.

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

Teams treat the shard key as a performance setting. It's much more than that. It silently draws **five boundaries** at once.

| Boundary | What the shard key decides | NexusCommerce consequence |
|---|---|---|
| **Transaction** | What you can change atomically. In Cosmos DB, a transactional batch works only inside **one logical partition** | An order and its outbox record can be written together; an order and the supplier's stock record can't |
| **Query** | Which questions are one-shard questions | "Trisha's orders" is cheap; "Prerna's orders" fans out |
| **Uniqueness** | Where uniqueness can be enforced. Cosmos DB unique keys apply **within a logical partition**, not across the container | A unique key on `orderNumber` in a buyer-partitioned container doesn't stop two buyers getting the same number |
| **Scale unit** | How far one key can grow before it hits a per-partition ceiling | Trisha's chain heading for the logical partition storage cap |
| **Blast radius** | What one hot or broken key takes down with it | One whale's promotion throttling everyone who shares its physical partition |

The best shard keys line up with an **aggregate**: the cluster of objects that must change together under one set of rules. Darshan's `Order` aggregate belongs to one buyer, so `buyerId` lines up with the transaction boundary. That's why the key was right, and still is.

> 🔗 **Deep dive:** Aggregates and consistency boundaries are this track's own topic in [Chapter 2](#dp-modular-monolith-ddd). Read the shard key as "the aggregate boundary, written into the storage layer".

Here's the order data, with the partition keys marked:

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

`ORDER_LINE` lives **inside** the order document. `SUPPLIER_ORDER_ENTRY` is the index table you'll build in the next pattern. Notice that an order can produce several entries, one for each supplier on it.

#### Resharding: the decision you'll revisit

In Cosmos DB there are two very different kinds of resharding.

| Kind | What changes | Who does it | Cost to you |
|---|---|---|---|
| **Physical** | How logical partitions are packed onto physical partitions | Cosmos DB, automatically, as data and throughput grow | Nothing, beyond the RU/s you pay for |
| **Logical** | The partition key itself | You. A container's partition key can't be changed in place | A new container, a copy, a cut-over and a rollback plan |

NexusCommerce needs a **logical** reshard: from `/buyerId` to a **hierarchical partition key** of `/buyerId` then `/orderMonth`. With a hierarchical key, Trisha's chain is no longer one logical partition. It's one logical partition **per month**, and those months can spread across many physical partitions. A query for "the chain's orders this month" still hits one partition. A query for "the chain's orders this year" targets only the partitions that hold that buyer's prefix.

Nakul's migration plan uses the change feed rather than double writes:

1. Create `orders-v2` with the hierarchical key.
2. Start a change feed processor **from the beginning** of `orders`. In its default mode the change feed holds the latest version of every item, so "from the beginning" is a full snapshot followed by live changes.
3. The processor upserts each order into `orders-v2` with the same `id`, so replays are harmless.
4. A **lookup table**, `buyerPlacement`, says which container each buyer reads and writes. Everyone starts on `orders`.
5. Move buyers in **cohorts**. For each cohort: pause that cohort's writes for a few seconds (orders queue in the API), wait until the processor's lag for those buyers is zero, flip their placement rows to `orders-v2`, release the queue.
6. Keep `orders` for a fortnight as the rollback path, then retire it.

> **Aha!** Step 4 is the quiet hero. A **lookup layer** is what makes a reshard gradual, even if you never use it for anything else. Without it, "move to the new container" is one big switch for every buyer at once.

> 🔗 **Deep dive:** The general recipes (double writes versus snapshot plus change capture) are compared in [System Design · Ch 4 — Resharding without downtime](#sd-replication-sharding/h-resharding-without-downtime). Here they're applied to Cosmos DB with a per-buyer lookup.

#### Cross-shard queries: the price list

A fan-out query isn't free in Cosmos DB, and it isn't slow in a simple way either.

- **Cost grows with partitions, not results.** Each physical partition visited charges its own overhead, even when it returns nothing. Forty-six partitions with zero matching rows still cost 46 small queries.
- **Latency follows the slowest partition.** With high parallelism the query waits for the last partition to reply.
- **Paging gets heavier.** Continuation tokens have to remember a position in every partition.
- **It gets worse as you grow.** More data means more physical partitions. The same query costs more next year than this year, with no code change.

> **Boundary check:** Fan-out is a perfectly good tool for a nightly report or an admin search. It stops being acceptable the moment it sits on a hot path that scales with the number of users.

#### Hot partitions: the whale problem

Hashing spreads **keys** evenly. It can't split **one heavy key**. Trisha's chain is 18% of orders but a single key, so it lands on one physical partition and shares that partition's throughput ceiling with everyone else who hashes there.

Your options, in order of preference for NexusCommerce:

1. **Add a second key level** (hierarchical key) so the whale's data spans partitions while its common queries stay targeted. This is the fix Nakul chose.
2. **A lookup override** that places the whale in a dedicated container (or, in year 4, a dedicated deployment stamp; see [Chapter 11](#dp-geode-stamps)).
3. **Salting** the key with a bucket number, for write-heavy counters only.

> 🔗 **Deep dive:** Salting, sharded counters and dedicated shards are compared in [System Design · Ch 4 — Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem).

> **Mini-challenge:** Every supplier's SKU codes must be unique **within that supplier**. Contract prices live in a container partitioned by `/buyerId`, because every price lookup at checkout starts from the buyer, and each price item carries its SKU. A teammate proposes a Cosmos DB unique key on `/sku` in that container. Does it enforce SKU uniqueness? If not, where do you enforce it?

<details><summary>Answer</summary>

No. Cosmos DB unique keys only apply **within a logical partition**, so the key only stops one buyer's price list holding the same SKU twice. It can't stop a supplier registering one SKU code for two different products, because those products' prices sit in many different buyers' partitions. Put a small `supplierSkus` container partitioned by `/supplierId` and use the SKU code as the item `id` (an `id` is unique within its logical partition). Creating the SKU record first, then the catalogue item, gives you a uniqueness check that's a single, cheap, single-partition write.

</details>

### Pattern boundaries

**When to use it**

| Architectural trigger | Why sharding fits |
|---|---|
| Write throughput or storage exceeds one node, **after** you've scaled up | Writes can only scale out by splitting where they land |
| A dominant key appears in almost every hot query and write | Most operations become single-shard operations |
| Tenants must be isolated for noise, residency or contract reasons | A lookup shard map places a tenant exactly where you want it |
| One dataset is growing without bound (orders, events, telemetry) | Range or hierarchical keys keep each slice bounded |

**When NOT to use it**

- **Reads are the bottleneck.** Read replicas, caching and CQRS read models are cheaper and far less permanent. See [Fix 1: read replicas](#sd-replication-sharding/h-fix-1-read-replicas-and-a-new-kind-of-bug) and [Chapter 4](#dp-cqrs-event-sourcing).
- **You haven't scaled up yet.** A bigger Azure SQL tier, or Hyperscale, goes a very long way. Check the current limits before you decide you've outgrown one node.
- **Your workload is relational joins with no dominant key.** Reporting across buyers, suppliers and products wants an analytics store, not shards.
- **"We'll need it eventually."** Premature sharding buys you cross-shard queries, distributed transactions and resharding projects today, for scale you might never see.
- **There's no team to run it.** Self-managed shards need shard-map tooling, per-shard backups, per-shard schema migrations and per-shard monitoring, forever.

> **Watch out!** Cosmos DB already shards for you. On Cosmos DB, "should we shard?" isn't the question. **"Which partition key, and which questions will it make expensive?"** is the question.

**Hard boundaries and trade-offs**

| Concern | Where it breaks | What it costs | Mitigation |
|---|---|---|---|
| Cross-shard queries | Any hot query without the shard key | RU and latency that grow with partition count | Index table, read model, or search index |
| Cross-shard transactions | Any write spanning two keys | No ACID; partial failures | Saga ([Chapter 3](#dp-saga)); redesign so one operation touches one key |
| Hot keys | One key far heavier than the rest | One partition throttled; neighbours suffer | Hierarchical key, lookup override, salting |
| Per-partition limits | Logical partition storage cap; per-physical-partition throughput | Failed writes for your biggest customer | Second key level; monitor size per key |
| Global uniqueness | Unique constraints across shards | Duplicates you can't prevent locally | A partition keyed by the unique value; deterministic IDs |
| Resharding | Any change to the key | A migration project with a rollback plan | A lookup layer from day one; change-feed copies |
| Operations | Many shards to back up, restore, observe | On-call complexity | Managed sharding (Cosmos DB) over self-managed |

- Sharding is **one-way-ish**. You can always add shards; you rarely get to change the key cheaply.
- Every shard key is a **bet on your queries**. Write the bet down, with the queries it makes expensive, in your architecture decision record.
- Per-key monitoring isn't optional. A healthy container average hides a dying partition.

> **Boundary check:** Sharding scales **writes and storage for one dominant access path**. The moment a second, independent access path becomes hot, sharding alone stops being the answer and you need an index table or a read model next to it.

### Monolith vs distributed

| | Inside one process and one database | Across network boundaries |
|---|---|---|
| **Mechanism** | Azure SQL table partitioning by `orderMonth`: one table, many partitions, one engine | Cosmos DB physical partitions; or many Azure SQL databases behind a shard map |
| **What it buys you** | Manageability: switch out old months, partition elimination for date queries | Write and storage scale-out beyond one machine |
| **Transactions** | Still full ACID across partitions | Only within one logical partition or shard |
| **Cross-partition queries** | The query optimiser handles it; cost is mostly I/O | A network fan-out with per-partition overhead |
| **Changing the scheme** | `ALTER PARTITION FUNCTION`, inside one database | A data migration with a cut-over |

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

> **Aha!** Table partitioning in one database is **not** sharding. It's housekeeping. All the partitions still share one CPU, one transaction log and one memory budget. It helps you delete old data and scan by date; it does nothing for write throughput.

> 🔗 **Deep dive:** Self-managed SQL sharding with a shard map is covered in [System Design · Ch 4 — Azure SQL sharding: the shard map](#sd-replication-sharding/h-azure-sql-sharding-the-shard-map), and the general limits of a single data tier in [Services · Ch 11 — Scaling the data tier](#services-scale/h-scaling-the-data-tier-where-the-real-limits-live).

### Azure and C# implementation

**The plan in plain English:**

1. Create `orders-v2` with a hierarchical partition key: `/buyerId`, then `/orderMonth`.
2. Make the order ID carry its own creation time, so the full partition key can be worked out from `buyerId` plus `orderId`. Point reads stay cheap.
3. Write every order and its outbox record in **one transactional batch**, which is legal because they share a logical partition.
4. Resolve which container a buyer lives in through a small, cached **placement lookup**, so cohorts can move during the migration (and stamps can use it later).
5. Watch RU consumption **per partition key**, not per container.

**Containers, as Bicep.** Shape only: check the API version and property names against the current docs before you deploy.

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

**Order IDs that carry their partition key.** .NET 9 added `Guid.CreateVersion7()`. A version 7 GUID starts with a Unix timestamp in milliseconds, so the order month can be read straight back out of the ID.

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

> **Aha!** Because `orderMonth` comes from the ID, a client that knows `buyerId` and `orderId` knows the **full** partition key. The route `/buyers/{buyerId}/orders/{orderId}` becomes a 1-RU-class point read, with no lookup and no fan-out. Putting the shard key inside the identifier is one of the cheapest tricks in distributed data.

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

**The shard key as a transaction boundary.** The order and its outbox record share `buyerId` and `orderMonth`, so they can be written atomically.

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

> 🔗 **Deep dive:** Writing an event next to the data and letting the change feed relay it is covered in [Messaging · Ch 3 — Variant A: Cosmos DB, where the change feed is the relay](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay).

**The lookup layer.** A tiny container, cached for a minute, tells the app where each buyer lives. During the migration it holds cohorts; in [Chapter 11](#dp-geode-stamps) the same idea routes tenants to stamps.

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

> **Watch out!** A cached lookup is a **stale** lookup for up to its expiry. That's why the cohort move in the migration plan pauses the cohort's writes for longer than the cache lifetime, or evicts the cache entries (HybridCache supports removal by key and by tag) before releasing the queue. A shard map you can't invalidate is a shard map that writes to the wrong place.

**Which partition is hot?** Turn on Cosmos DB diagnostic settings in **resource-specific** mode, send them to a Log Analytics workspace, and query RU by partition key. Table and column names are as documented at the time of writing; check them for your workspace.

```text
// KQL · top partition keys by RU in the last hour (orders-v2)
CDBPartitionKeyRUConsumption
| where TimeGenerated > ago(1h)
| where CollectionName == "orders-v2"
| summarize TotalRU = sum(todouble(RequestCharge)) by PartitionKey
| top 10 by TotalRU desc
```

Alert on the **share** of RU used by the top key, not just on the container's total. A key that takes more than, say, 15% of a container's RU is a whale in the making. And alert on **storage per logical partition**: Nakul's 14 GB discovery should have been an alert at 10 GB, months earlier.

> 🔗 **Deep dive:** Reading the Normalized RU Consumption chart per partition key range is shown in [System Design · Ch 4 — Azure Cosmos DB: logical and physical partitions](#sd-replication-sharding/h-azure-cosmos-db-logical-and-physical-partitions). For general war-room KQL, see [Services · Ch 4 — Step 7: KQL queries for the war room](#services-observability/h-step-7-kql-queries-for-the-war-room).

**The exact Azure pieces:**

- **Cosmos DB for NoSQL**, autoscale throughput on `orders-v2`, hierarchical partition key (`MultiHash`, up to three levels).
- **Session consistency** (the default), so a buyer reads their own writes within a session.
- **Diagnostic settings** to Log Analytics in resource-specific mode, plus Azure Monitor alerts on Normalized RU Consumption by partition key range and on per-key storage.
- **Azure App Configuration** feature flags to move buyer cohorts, with the placement container as the durable record of where each buyer lives.

> **Try this yourself:** In the Cosmos DB Data Explorer, run the supplier query twice: once with only `supplierId` in the filter, and once adding `buyerId`. Open **Query Stats** and compare the request charge and the number of partitions touched. That one screenshot will win more architecture arguments than any diagram.

## Pattern: Index Table

### The core mechanics

An **index table** is a second store, keyed by the field you want to search on, that points back to (or copies part of) the records in the main store. In a sharded system it lets you answer a question that doesn't contain the shard key **without asking every shard**.

**The everyday analogy.** A phone book is sorted by surname. Finding Mrs Kamath's number is quick. Finding out who owns the number 555-0142 means reading the whole book. So someone prints a second book, a **reverse directory**, sorted by number. It's wonderful, but notice three things:

- Somebody has to **print it** every time the main book changes (extra writes).
- It's always **a little out of date** (lag).
- It costs **paper** (duplicated storage).

That's the index table pattern, with all of its trade-offs, in one picture.

Microsoft's Index Table pattern describes three shapes. The choice between them is the first real design decision.

| Shape | What an index entry holds | Read cost | Write and storage cost | NexusCommerce verdict |
|---|---|---|---|---|
| **Key-only (pointer)** | `supplierId` plus the source's full key: `buyerId`, `orderMonth`, `orderId` | One index query, then **one point read per result** | Small entries, cheap writes | Too chatty for a 50-row board |
| **Fully denormalised** | A complete copy of every order, per supplier | One query, everything in hand | Every order copied 2 to 3 times, all fields | Wasteful, and leaks other suppliers' lines |
| **Partially denormalised (covering)** | Exactly what the board shows, plus the pointer back | One query for the board; one point read to open an order | Moderate | **The choice** |

There's a twist that's easy to miss. An order holds lines from **several suppliers**. The covering entry for Prerna contains **only Prerna's lines and Prerna's totals**. So the index entry isn't just a performance structure; it's also a **privacy boundary**. Prerna must never see what the hardware chain pays the timber supplier on the same order.

> **Aha!** An index entry is a **projection**, not a copy. Choosing what goes in it is a product decision (what does the board show?) and a security decision (who may see which fields?), as well as a performance one.

**The plain-English algorithm.**

*Write path:*

1. The Orders service writes the order to `orders-v2`, partitioned by buyer, exactly as before. **The write path to the source of truth doesn't change.**
2. The Cosmos DB **change feed** exposes the new version of the order. Changes are in order **per logical partition**, which means per order here.
3. An **index maintainer** (an Azure Function on the change feed) receives a batch of changes.
4. For each order, it computes one entry per supplier **currently** on the order, plus a **tombstone** for every supplier that used to be on it but no longer is (that's what `SupplierHistory` is for).
5. It writes each entry **idempotently**: the entry's `id` is `{orderId}:{supplierId}`, and it only overwrites an entry when the incoming `sourceVersion` is newer.
6. It records the **lag**: the time between the source write and the index write.

*Read path:*

1. The supplier portal asks for "Prerna's open orders".
2. The query router sees a `supplierId` and no `buyerId`, and sends the query to `ordersBySupplier`, which is partitioned by supplier. One partition prefix, a few RU.
3. The board renders straight from the covering entries.
4. When Prerna opens or confirms an order, the app uses the pointer to do a **point read on the source**, then acts on that.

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
    Portal->>Idx: open orders for Prerna, single partition prefix
    Idx-->>Portal: covering entries, only Prerna's lines
    Portal->>Src: point read by buyerId, orderMonth, orderId
    Src-->>Portal: the authoritative order and its ETag
```

**Read from the index, act on the source.** That one rule handles most of the consistency questions. The board can be a couple of seconds stale. The **confirm** button can't, so it reads the order from `orders-v2`, checks the status and the ETag, and only then writes.

#### Five things the maintainer must get right

**1. Ordering and replays.** The change feed is ordered within a logical partition, and the lease makes sure only one maintainer instance processes a given range at a time. But you'll still see **the same change twice** (after a crash, a redeploy, or a deliberate rebuild). The `sourceVersion` guard makes replays harmless: an older or equal version is ignored.

**2. Deletes.** In its default mode (**latest version**), the change feed shows creates and updates but **not deletes**. A hard-deleted order would leave orphan entries in the index forever. NexusCommerce never hard-deletes orders; it sets `status = Cancelled`, and the maintainer turns that into `removed = true` on the entries, with a TTL so they expire later. Cosmos DB also has an "all versions and deletes" change feed mode; check its current status and limits on Microsoft Learn before relying on it.

**3. Lines that move.** If Trisha edits an order and removes all of the timber supplier's lines, the timber supplier's entry must disappear. The maintainer only sees the **new** version of the order, so it can't tell what changed unless the order **carries its own history**. That's why `OrderDocument` has `SupplierHistory`: every supplier that has ever been on the order. The maintainer tombstones the ones that aren't on it any more.

> **Watch out!** This is the general lesson behind point 3: **an index maintainer can only be as correct as the information in the change it receives.** If the source document doesn't say enough to remove stale entries, no amount of clever code in the maintainer will fix it. Design the source document with the index in mind.

**4. Backfill and rebuild.** Because the latest-version change feed holds the current version of every item, a **rebuild** is just a new processor (a new lease prefix) reading **from the beginning** into a new container, `ordersBySupplier-v2`. When it catches up, switch the router and delete the old one. You'll need this every time the entry shape changes, so make it a rehearsed, boring operation.

**5. Lag is a feature, so show it.** Measure `now − source _ts` for every entry written, alert on the p95, and **show it to users**. "Updated 3 seconds ago" on Prerna's board turns lag from a bug report into a fact of life.

> 🔗 **Deep dive:** What "a few seconds behind" means, and how session tokens give read-your-writes, is covered in [System Design · Ch 7 — Eventual consistency](#sd-consistency/h-eventual-consistency) and [Causal and session consistency](#sd-consistency/h-causal-and-session-consistency). This chapter only needs the rule: read from the index, act on the source.

#### Hierarchical partition keys: the alternative that sometimes works

Before building an index, ask whether a **hierarchical partition key** already answers the question. It does when the second question is **nested inside** the first.

| Question | Nested in the shard key? | Hierarchical key `/buyerId`, `/orderMonth` answers it? |
|---|---|---|
| "Trisha's orders this month" | Yes: full key | Yes, one partition |
| "Trisha's orders this year" | Yes: prefix | Yes, only the partitions that hold that prefix |
| "Orders for supplier Prerna" | **No**: buyers and suppliers are many-to-many | **No**. Supplier isn't on the key path at all |
| "Store 47's orders within Trisha's chain" | Yes, if store were level 2 | Only if you design the key as `/buyerId`, `/storeId` |

Buyers and suppliers are **independent dimensions**. No ordering of key levels puts both first. That's the clearest sign you need an index table (or a read model) rather than a better key.

Here's the full menu for "a question without the shard key":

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

> **Aha!** Cosmos DB has a preview feature that maintains a second, differently partitioned container for you. It first appeared as "materialized views" and has since been presented as "global secondary indexes". If its status, limits and pricing fit, it's the **buy** option for exactly this pattern. Check Microsoft Learn for its current state before you plan around it; everything in this section about lag, cost and boundaries still applies.

And the options plotted against each other for the supplier board:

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
| A frequent, latency-sensitive query filters on a field that isn't the shard key | It turns a fan-out into a single-partition lookup |
| The lookup is on **one field** (or a small, fixed combination) | A simple key-to-entries mapping is all you need |
| The data source is a partitioned store with a change feed or CDC | Maintenance can be asynchronous and outside the write path |
| Seconds of staleness are acceptable for **reading**, as long as actions check the source | "Read from the index, act on the source" holds |

**When NOT to use it**

- **The query is rare.** A nightly report or an admin search can fan out, ideally at low priority. Don't maintain an index for a query that runs 10 times a day.
- **The reader needs read-after-write guarantees on that path.** If the supplier must see an order the instant the buyer places it (they don't, but a payments reconciliation might), an async index will betray you.
- **The query is really a screen.** If you're joining orders, shipments and invoices into one view, you're building a **read model**, not an index. Call it that and design it properly ([Chapter 4](#dp-cqrs-event-sourcing)).
- **The query is search.** Free text, fuzzy matching, facets and ranking belong in Azure AI Search, not in a hand-rolled index container.
- **The index key has low cardinality.** Indexing by `status` (five values) creates five giant partitions, and every new order lands in "Placed".

**Hard boundaries and trade-offs**

| Concern | Where it breaks | Mitigation |
|---|---|---|
| **Eventual consistency** | Readers see the index seconds behind; during incidents, minutes | Show freshness; act on the source; alert on lag p95 |
| **Write amplification** | Every source write becomes 1 + N writes (N suppliers on the order) | Covering, not full copies; lean indexing policy on the index container; TTL on closed entries |
| **The index becomes the bottleneck** | Low-cardinality keys; one giant supplier; a single maintainer | High-cardinality, hierarchical index keys; scale the maintainer; one maintainer per index |
| **Maintainer parallelism** | The change feed processor can't use more instances than it has **leases** (roughly one per physical partition range) | Keep per-change work small; batch writes; watch the estimated lag |
| **Drift** | Bugs, missed deletes, poison documents | Nightly reconciliation that samples and repairs; a parking container for failures |
| **Schema evolution** | Entry shape changes need every entry rewritten | Versioned index containers rebuilt from the beginning of the change feed |
| **Index sprawl** | One index per screen, each multiplying write cost | Cap the number of indexes per source; promote clusters of them to a read model |

**The "index table becomes the bottleneck" trap, concretely.** In the first design review, someone suggested a second index, `ordersByStatus`, for the operations dashboard. Work it through. Status has five values. Every new order is written to the `Placed` partition. That one logical partition receives **100% of new-order index writes**, and it will march towards the logical partition storage cap. You'd have built a single hot partition on purpose, to avoid a fan-out across 46 cool ones. The fix is to not do that: the dashboard reads a small, pre-aggregated **count** per status (a read model), not a list.

The same trap hides in `ordersBySupplier`. A national paint brand that sells through NexusCommerce takes about 22% of orders. With a plain `/supplierId` key, its entries would form one ever-growing logical partition. That's why the index container uses the same trick as the source: a hierarchical key, `/supplierId` then `/orderMonth`.

**Back-of-the-envelope: what did the index cost?**

| | Before (fan-out) | After (index table) |
|---|---|---|
| Board queries | 47/s × 1,840 RU ≈ **86,500 RU/s** | 47/s × about 6 RU ≈ **280 RU/s** |
| Extra writes | none | 30 orders/s × 2.3 suppliers × (1 RU read + about 10 RU upsert) ≈ **760 RU/s** |
| Extra storage | none | about 1.5 KB × 2.3 entries × 31,000 orders/day ≈ **107 MB/day** |
| Freshness | live | about 1 to 2 seconds behind |

Roughly **1,040 RU/s instead of 86,500**: about one eightieth of the throughput. Himani gets her answer: "We stopped paying for the same answer 47 times a second, and started paying a small, predictable amount every time an order is written."

> **Boundary check:** An index table is the right tool when **one** non-shard-key field is queried **often** and readers can tolerate **seconds** of lag. When any of those three words changes (many fields, rarely, instantly), reach for a different tool.

> **Mini-challenge:** Prerna clicks **Confirm** on an order. For the next 1.5 seconds her board still shows it as "Placed", so she clicks again. What stops a double confirmation, and what should the UI do?

<details><summary>Answer</summary>

The confirm action never trusts the index. It point-reads the source order, checks that its status is still `Placed`, and replaces it with an `IfMatchEtag` condition. The second click either finds `Confirmed` already (and returns success, idempotently) or loses the ETag race and gets a 412 that the API maps to "already confirmed". The UI should update the row **optimistically** the moment the first confirm succeeds and stop showing the button, rather than waiting for the index to catch up.

</details>

### Monolith vs distributed

| | Inside one database | Across shards and services |
|---|---|---|
| **Mechanism** | `CREATE INDEX IX_OrderLines_SupplierId ON OrderLines (SupplierId)` | A separate container, maintained from the change feed |
| **Who maintains it** | The database engine | **You**: a maintainer service you deploy, monitor and fix |
| **Consistency** | Updated in the **same transaction** as the row | Updated **after** the row, asynchronously |
| **Failure modes** | Slower writes, index fragmentation | Lag, drift, orphan entries, poison changes |
| **Cost model** | Hidden inside write latency and storage | Explicit RU for every extra write, visible on the bill |
| **Changing it** | `ALTER INDEX`, online rebuilds | A versioned rebuild from the beginning of the change feed |

> **Aha!** A secondary index in a relational database **is** an index table. The database just does the hard parts for you: atomic maintenance, crash recovery and rebuilds. The moment you shard across machines, you inherit those hard parts. That's not a reason to avoid the pattern; it's a reason to treat the maintainer as a real, owned, monitored service.

### Azure and C# implementation

**The plan in plain English:**

1. Create `ordersBySupplier` with a hierarchical key (`/supplierId`, `/orderMonth`), a lean indexing policy and TTL enabled.
2. Create a `leases` container for the change feed processor.
3. Deploy an **Azure Function** with a Cosmos DB trigger on `orders-v2` that projects covering entries, with a version guard, tombstones and a lag metric.
4. Route queries in the Orders API: buyer queries to the source, supplier queries to the index, everything else rejected or sent to reporting.
5. Run a nightly reconciliation that samples recent orders and repairs drift.

**The index containers.** Shape only; check property names against the current docs.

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

> **Watch out!** The default indexing policy indexes **every** property. On a container whose whole job is to absorb extra writes, that's RU thrown away. Index only the paths the board filters and sorts on. Every excluded path makes every one of those 760 RU/s a little cheaper.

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

`OrderChange` is the maintainer's **own** contract for reading the change feed. It declares only the fields the projection needs, plus Cosmos DB's `_ts` system property for measuring lag. The maintainer doesn't reference the Orders service's internal classes, so the Orders team can add fields without breaking it.

```csharp
// Orders.IndexMaintainer/OrderChange.cs
using System.Text.Json.Serialization;

public sealed record OrderChange(
    string Id, string BuyerId, string OrderMonth, string Status, DateTimeOffset PlacedAt,
    string BuyerDisplayName, IReadOnlyList<OrderLineDocument> Lines,
    IReadOnlyList<string> SupplierHistory, long Version, string Type,
    [property: JsonPropertyName("_ts")] long Ts);   // seconds since the Unix epoch
```

**The maintainer: an Azure Function on the change feed.** This uses the .NET isolated worker and the Cosmos DB extension. Attribute and property names are as documented at the time of writing; check them for your extension version.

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

> **Watch out!** With the Cosmos DB trigger, an unhandled exception doesn't automatically replay the batch: the checkpoint can move on, and the change is silently lost from the index. That's why the function has a **retry policy**, and why the nightly reconciliation exists. Check the current retry and checkpoint behaviour for your extension version; it's the single most important detail in this code.

**Query routing in the Orders API.** The router makes the rule explicit: a query either carries a shard key or a field with an index, or it's refused.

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

A few details that matter more than they look:

- `e.removed = false` rather than `NOT e.removed`. In Cosmos DB SQL, a missing property is **undefined**, and undefined in a filter excludes the item. The projector always writes `Removed` so the filter never meets an undefined value.
- The `ORDER BY` matches the composite index in the Bicep (`status` ascending, `placedAt` descending). Without it, the query either fails or costs more.
- `placedAt` is compared in UTC. Store and compare timestamps in one format, or string comparison will betray you.

**Nightly reconciliation.** Drift happens, so make it visible and self-healing. Once a night, a timer-triggered function reads a sample of orders changed in the last day (a budgeted cross-partition query, run at low priority where your SDK supports priority-based execution; check its current status), projects what the index **should** contain, compares it with point reads on the index, repairs differences and records a `drift` count.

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

A drift count of zero most nights, with an occasional one, is healthy. A drift count that grows is a maintainer bug, and you found it before Prerna did.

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
  AI -.->|"lag p95 alert"| ONCALL["Charu's on-call rota"]
```

**The exact Azure pieces:**

- **Cosmos DB** containers `orders-v2` (source), `ordersBySupplier` (index, hierarchical key, lean indexing, TTL) and `leases`.
- **Azure Functions** on the **.NET isolated worker** with the Cosmos DB trigger, identity-based connection (`CosmosOrders__accountEndpoint`) and a managed identity holding a Cosmos DB data-plane role. Choose a hosting plan whose maximum scale-out is at least the number of leases you expect.
- **Application Insights** through the Azure Monitor OpenTelemetry distro, receiving the `orders_by_supplier.lag` histogram and the reconciler's `drift` counter. Alert when lag p95 exceeds 30 seconds for 5 minutes, and when drift is above zero for three nights running.
- The supplier board shows the entry's freshness ("updated 2 s ago"), computed from the index's own `_ts`.

> **Try this yourself:** Point a second function with a new `LeaseContainerPrefix` at `orders-v2` and have it write into an empty `ordersBySupplier-v2`. Watch it backfill from the beginning and then settle into live changes. That's your rebuild procedure; run it once in a test environment before you ever need it in anger.

## Pattern: Static Content Hosting

### The core mechanics

**Static Content Hosting** means putting files that are the **same for every visitor** (images, PDFs, fonts, JavaScript bundles) in a storage service that can serve them directly over HTTP, usually behind a CDN. Your application stops handling those bytes. It only hands out **URLs**.

**The everyday analogy.** Picture a trade showroom where every visitor who wants a product brochure has to queue at the sales desk. The salesperson walks to the back office, photocopies the brochure, and hands it over. Meanwhile, the customer who wants to place a large order waits behind 40 brochure collectors. The fix is obvious once you see it: put printed brochures in a **rack by the door**, restocked from the print shop. The salespeople go back to selling.

That's exactly what happened on Monday at 10:05. The Catalogue service, the part of the system that knows contract prices, was busy photocopying photos.

**What counts as "static" at NexusCommerce:**

| Content | Who may see it | How often it changes | Where it lives | How it's served | Cache-Control |
|---|---|---|---|---|---|
| Product image renditions | Everyone | When a supplier uploads a new photo | `media` container | Front Door, then Blob Storage | `public, max-age=31536000, immutable` |
| Public list-price PDFs | Everyone | Monthly | `media` container, `pricelists/public/` | Front Door, then Blob Storage | Versioned files: immutable. The `latest` alias: a short-lived redirect |
| Supplier portal front end | Everyone | Every release | `$web` container (static website) | Front Door, then the static website endpoint | Hashed bundles: immutable. `index.html`: `no-cache` |
| **Contract** price-list PDFs | **One buyer** | When a contract changes | Private `contracts` container | A **valet key** straight to Blob Storage; not cached at the edge | `private, no-store` |
| Raw supplier uploads | Nobody, until scanned | Once | Private `incoming` container | Never served | Not applicable |

> **Watch out!** `no-cache` doesn't mean "don't cache". It means "you may keep a copy, but **check with me** before using it". That's exactly what you want for `index.html`: a cheap revalidation every time, so a new release is picked up immediately. "Don't store at all" is `no-store`.

**The plain-English algorithm.**

*Publish path (once per change):*

1. The supplier uploads the original photo **directly** to the private `incoming` container using a short-lived valet key. The API never sees the bytes.
2. Blob Storage raises a `BlobCreated` event through **Event Grid**.
3. After the malware scan's verdict, a function makes the renditions (320, 640 and 1280 pixels wide), computes a **content hash**, and writes each one to `media` under a **versioned name** with an immutable `Cache-Control` header.
4. Only **after** the blobs exist does it update the product record to point at the new image set. Blob first, pointer second, never the other way round.
5. The previous image set is tagged `retired`, not deleted.

*Serve path (millions of times):*

1. The Catalogue API returns product JSON containing image URLs on the CDN host name, for example `https://cdn.nexuscommerce.example/media/products/sup-prerna/PNT-0042/PNT-0042.a7f3c29e41d0.r2.w640.webp`.
2. The browser asks the nearest **Front Door** edge for that URL.
3. On a hit, the edge answers in milliseconds. On a miss, Front Door fetches from Blob Storage over **Private Link**, stores the copy for as long as `Cache-Control` allows, and answers.
4. Your app servers never see an image byte.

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

The single most important design decision is that **a URL's content never changes**. A new photo gets a **new URL**, because the URL contains a hash of the bytes. Three good things follow:

- You can cache every asset for a year with `immutable`. Browsers don't even revalidate.
- **There's nothing to purge** when content changes. The old URL simply stops being referenced.
- Rollback is free. Point the product record back at the old hash, and the old URLs are still there, still cached.

What does change is the small, **short-cached** thing that **points** at assets: the product JSON, the HTML page, the `index.html` of the portal. Purge and revalidation are only ever needed for those.

There's one awkward case: people want a **stable** link. Suppliers paste "my current price list" into emails, and that link must keep working when next month's PDF replaces this month's. The answer is a tiny **alias** endpoint, `/pricelists/public/{supplierId}/latest.pdf`, that returns a short-lived `302` redirect to the current versioned URL. The alias is dynamic and cheap; the 8 MB PDF behind it is static and cached.

> 🔗 **Deep dive:** How edges build cache keys, revalidate with ETags and use origin shields is covered in [System Design · Ch 1 — CDNs and the edge](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer), and the Cache-Control vocabulary in [Code: telling caches what to do](#sd-networking/h-code-telling-caches-what-to-do). Why invalidation is hard in general is in [System Design · Ch 6 — Invalidation: the hard part](#sd-caching/h-5-invalidation-the-hard-part). This section only covers what's specific to the pattern.

#### Public is easy; private is a different pattern

Contract price lists are **per buyer**. Trisha's chain must never download what a rival chain pays. They can't sit behind a public, cached route. Instead:

1. The buyer's app asks the Pricing API for "my contract price list".
2. The API checks who's asking, then issues a **user delegation SAS**: read-only, for one blob, valid for a few minutes.
3. The browser downloads the PDF **directly from Blob Storage**. No app server streams it, and no edge caches it.

That's the **Valet Key** pattern, and it has its own chapter.

> 🔗 **Deep dive:** The valet key is this track's own topic in [Chapter 10](#dp-claim-check-async). The C# for issuing a user delegation SAS is in [System Design · Ch 10 — Issuing a user delegation SAS in C#](#sd-data-pipelines/h-issuing-a-user-delegation-sas-in-c), and why big files belong in Blob Storage rather than your API in [Part A: big files belong in blob storage](#sd-data-pipelines/h-part-a-big-files-belong-in-blob-storage-not-in-your-api).

> **Watch out!** Never put SAS-protected blobs behind a Front Door route that caches and **ignores the query string**. The SAS lives in the query string. The first authorised request is cached under a key **without** the SAS, and Front Door then serves that cached private file to anyone who requests the bare path, no token required. Private content either bypasses the edge cache, or uses a route with caching switched off.

### Pattern boundaries

**When to use it**

| Architectural trigger | Why static hosting fits |
|---|---|
| App servers spend CPU, memory or connections streaming files | Moves the bytes to infrastructure built for exactly that |
| The same bytes are requested by many users | One copy at the edge serves thousands |
| Users are far from your region | The edge is near them; your origin isn't |
| A front end is a bundle of files (a single-page app) | Storage plus CDN is the natural host; no web server needed |
| Traffic is spiky (promotions, emails, launches) | The CDN absorbs the spike; the origin sees only misses |

**When NOT to use it**

- **The content is per user.** Personal documents need authorisation on every access: a valet key or an authorised endpoint, not a public cached URL.
- **The content is computed per request.** A contract price calculation is dynamic. If it's slow, that's an asynchronous request-reply problem ([Chapter 10](#dp-claim-check-async)), not a hosting one.
- **It's a small internal tool.** For 20 back-office users, `UseStaticFiles` in the app is fine. A storage account, CDN profile and pipeline is overhead you don't need.
- **Every access must be audited per user.** An edge hit never reaches your storage logs. If compliance needs "who downloaded what, when", serve through an authorised path and log it there.

**Hard boundaries and trade-offs**

| Concern | Where it breaks | Mitigation |
|---|---|---|
| **Invalidation** | Overwriting a file in place: the edge and every browser keep the old copy until their TTL ends. Purges are per path and take time to spread; **browsers can't be purged at all** | Immutable, versioned names. Purge only short-lived pointers (HTML, JSON, aliases) |
| **Dangling references** | Deleting old versions while cached pages, apps or **emails** still point at them | Retire, don't delete. Keep retired versions far longer than the longest-lived reference |
| **Private content at the edge** | SAS in the query string plus a cache that ignores query strings | Private content bypasses the edge cache |
| **Static website endpoint** | Always anonymous; one `$web` container per account; no custom response headers of its own | Use it only for public front ends; add headers with Front Door rules |
| **User-generated files on your domain** | An uploaded SVG or HTML file executing script under your domain (stored XSS) | Serve user content from a separate, cookieless host name; `X-Content-Type-Options: nosniff`; convert SVGs to raster |
| **Cost** | Egress and request charges; rendition explosion (sizes × formats × products) | Watch the cache hit ratio; a small, fixed set of renditions |
| **Correct metadata** | Wrong `Content-Type` (PDFs downloaded as `application/octet-stream`); missing CORS for fonts | Set headers at upload; test them in the pipeline |

> **Boundary check:** Static Content Hosting is for bytes that are **identical for everyone who may see them**. The moment content depends on **who** is asking, you've left this pattern and need a valet key or an authorised endpoint.

### Monolith vs distributed

| | Served by the app (`wwwroot`, `UseStaticFiles`, or a controller streaming blobs) | Storage plus CDN |
|---|---|---|
| **Who does the work** | Your app's CPU, memory and connection pool | Blob Storage and the Front Door edge |
| **Scaling** | Scale the whole app to serve more files | Effectively independent of your app |
| **Failure coupling** | A file spike slows the APIs on the same replicas (Monday 10:05) | A file spike barely reaches the origin |
| **Deployment** | Assets ship inside the app image | Assets publish separately, versioned |
| **Good enough when** | Small, internal or early-stage apps | Public, global, spiky or heavy content |

There's a useful middle step. If moving files to storage is hard today, put **Front Door in front of the app** and send immutable `Cache-Control` headers from it. The edge then absorbs most requests, and the app only sees misses. It's not the full pattern, but on Monday it would have saved checkout.

> 🔗 **Deep dive:** Front Door caching rules for media and public pages are covered in [System Design · Ch 6 — Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages), and a full media-delivery design in [System Design · Case 5 — CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door). For hosting a single-page app, see [Deploying Angular to Azure](#ng-azure-deploy) or [Deploying React and Next.js to Azure](#react-azure-deploy).

### Azure and C# implementation

**The plan in plain English:**

1. Create a storage account for media with no public network access, plus a separate account whose `$web` container hosts the supplier portal front end.
2. Put **Azure Front Door Premium** in front, reaching the media account over **Private Link**.
3. Add a route for `/media/*` with caching on and query strings ignored, and a rule set that adds security headers and a fallback TTL.
4. Publish assets through a .NET pipeline that hashes, names, sets headers and refuses to overwrite.
5. Retire old versions with blob index tags; tier them down with a lifecycle rule; delete them much later with a sweeper.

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

The `r2` in the image names is a **rendition version**. If you ever change how renditions are produced (a new quality setting, a new format), bump it. Otherwise the new renditions would share names with the old ones and the "never overwrite" rule would silently keep the old bytes.

**Turn on the static website** for the portal's front end. It's a data-plane setting, so it's usually done with the CLI rather than as a property in Bicep:

```bash
az storage blob service-properties update \
  --account-name stnexusweb --auth-mode login \
  --static-website --index-document index.html --404-document index.html
```

(Using `index.html` as the 404 document lets the single-page app's router handle deep links.)

**Front Door: origin, route and rules.** Shape only: check the API version, property names and the Private Link approval step against the current docs.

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

> **Aha!** Notice what's **not** in the Bicep: any route for the `contracts` container. The safest private-content configuration at the edge is the one that doesn't exist.

**The upload pipeline: versioned, idempotent, never overwriting.**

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

The function that drives it runs on the Event Grid `BlobCreated` event for `incoming/`, **after** the malware scan has passed (the quarantine pattern in [Chapter 12](#dp-ops-security)). It publishes the renditions, **then** updates the product record (which publishes `ProductImageChanged` through the outbox), **then** retires the previous set:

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

**Retired assets: cheap now, gone much later.** A lifecycle rule moves retired renditions to the Cold tier; a weekly sweeper deletes them a long time after retirement.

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

Why 400 days? Because of the **promotion emails**. An email is a cache you can't purge and that never expires. Retailers open last spring's promotion next spring to reorder, and broken images in that email look like a broken company. Lifecycle conditions count from when the blob was last **modified**, not from when you tagged it, which is why the long, precise deletion lives in the sweeper and the lifecycle rule only handles the cheap tier move.

> 🔗 **Deep dive:** Lifecycle rule syntax and access tiers are covered in [System Design · Ch 10 — A lifecycle rule](#sd-data-pipelines/h-a-lifecycle-rule).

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

**Headers by content class, in one place:**

| Content | `Cache-Control` | Other headers |
|---|---|---|
| Versioned images and PDFs | `public, max-age=31536000, immutable` | `Content-Type` set at upload; `X-Content-Type-Options: nosniff` from Front Door |
| `latest` alias redirect | `public, max-age=60` | `Location` to the versioned URL |
| Portal `index.html` | `no-cache` | Security headers added by Front Door rules |
| Product JSON from the Catalogue API | `public, max-age=60, s-maxage=300` for public catalogue; `private, no-store` for anything with contract prices | `ETag` |
| Contract PDFs via valet key | `private, no-store` (set on the blob) | `Content-Disposition: attachment` |

```mermaid
flowchart LR
  SUP["Prerna uploads<br/>a new photo"] -->|"valet key, direct"| IN["Blob Storage<br/>incoming, private"]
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

**The exact Azure pieces:**

- **Blob Storage** (StorageV2): `media` and `contracts` in an account with public network access disabled; `$web` static website in a second account for the portal front end; blob index tags; a lifecycle policy; soft delete as a safety net.
- **Azure Front Door Premium**: a Private Link origin to the media account, a `/media/*` route with caching and `IgnoreQueryString`, a rule set for security headers and fallback TTL, a custom domain such as `cdn.nexuscommerce.example`. Remember that Front Door (classic) retires on 31 March 2027; new work belongs on Standard or Premium.
- **Event Grid** for `BlobCreated`, **Azure Functions** for renditions and the sweeper, **Defender for Storage** malware scanning in front of publication (feature names and verdict tags: check the current docs).
- **Catalogue service** on Container Apps returns URLs, never bytes.

> **Try this yourself:** Request one image URL twice through Front Door with `curl -sI` and look at the response headers. You'll see the `Cache-Control` you set at upload, and on the second request a header showing a cache hit (the exact header name is in the Front Door docs). Then request the same blob straight from the storage account's public endpoint: it should fail, because the account only accepts traffic over Private Link.

## How these patterns combine

The three patterns in this chapter aren't independent fixes. They're one design decision viewed from three angles: **make the expensive questions cheap by paying on the write side, and keep bytes away from compute.**

- **Sharding creates the problem that Index Table solves.** The moment you pick `buyerId`, supplier questions become fan-outs. The index table is the deliberate, paid-for answer.
- **The index table is itself sharded.** It needs its own good key (`supplierId`, then `orderMonth`) and suffers the same hot-key rules. Patterns compose recursively.
- **Index Table versus Materialized View.** An index table answers "**which** records match this key?" with a thin, covering entry. A materialized view (the read side of CQRS, [Chapter 4](#dp-cqrs-event-sourcing)) answers "**what** does this screen need?", often joining several sources. The supplier board started as an index; if it grows to show shipments and invoices too, promote it to a read model.
- **Change feed and outbox.** The same change feed that maintains the index also relays `OrderPlaced` to Service Bus. One feed, several consumers, each with its own lease prefix.
- **Sagas update the source; the index follows.** When the checkout saga ([Chapter 3](#dp-saga)) moves an order from `Placed` to `Confirmed`, it writes only to `orders-v2`. The index catches up on its own, which keeps the saga simple.
- **Lookup sharding grows into deployment stamps.** `buyerPlacement` today says "which container". In year 4 it says "which stamp", and Trisha's chain gets a stamp of its own ([Chapter 11](#dp-geode-stamps)).
- **Static hosting hands private files to the valet key.** Public bytes go through Front Door; per-buyer bytes go through a SAS ([Chapter 10](#dp-claim-check-async)). The edge in front of both is also where gateway routing starts ([Chapter 7](#dp-gateway-bff)).
- **Throttling meets resilience.** 429s from Cosmos DB are retried by the SDK; what stops a retry storm during an RU crunch is [Chapter 9](#dp-resilience).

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

And Prerna's Monday morning, before and after:

```mermaid
journey
  title Prerna's Monday morning, before and after
  section Before
    Opens the incoming orders board: 2: Prerna
    Waits five minutes for a refresh: 1: Prerna
    Buyer waits on a colour-match confirmation: 1: Prerna, Trisha
  section After
    Board shows new orders within seconds: 5: Prerna
    Confirms the order against the source of truth: 5: Prerna
    Promotion images load instantly for buyers: 4: Prerna, Trisha
```

The rollout took most of year 2's spring and summer:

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

- [ ] Every container has a written **shard key decision**: the queries it makes cheap and the ones it makes expensive.
- [ ] Alerts on **per-partition-key** RU share and **per-logical-partition** storage, not just container totals.
- [ ] Hot-path queries **must** include the shard key or hit an index; the query router refuses everything else.
- [ ] Fan-out queries are allowed only off the hot path, with a page size, a timeout and (where supported) low priority.
- [ ] A **lookup layer** (placement map) exists before you need to move a tenant or reshard.
- [ ] Index entries are **covering but minimal**, and never contain fields the reader may not see.
- [ ] The index maintainer is **idempotent** (deterministic IDs, version guard), has a **retry policy**, and parks poison changes.
- [ ] Source documents carry enough history (`SupplierHistory`, soft deletes) for the maintainer to remove stale entries.
- [ ] Index **lag** is measured, alerted on and **shown to users**; actions always re-read the source.
- [ ] A **nightly reconciliation** samples, compares, repairs and reports drift.
- [ ] Index containers use a **lean indexing policy** and TTL on closed entries.
- [ ] A rehearsed **rebuild** procedure: new lease prefix, new container, start from the beginning, switch, delete.
- [ ] Static assets use **content-hashed, immutable** names; nothing published is ever overwritten.
- [ ] Only pointers (HTML, JSON, aliases) are short-cached or purged.
- [ ] Retired assets live longer than the longest-lived reference, **including emails**.
- [ ] **No** private or SAS-protected content behind a caching route; storage has no public network access.
- [ ] User-uploaded files are scanned before publication and served from a separate host name with `nosniff`.

## War stories

> **Production war story:** **The index that fell 40 minutes behind.** In year 2's autumn, NexusCommerce onboarded a regional chain and imported two years of its historical orders: three million documents in one hour. Every one of them went through the change feed. The index maintainer's plan was capped at 10 instances, so it couldn't use all of its leases, and lag climbed to 40 minutes. For those 40 minutes, suppliers' boards showed no new orders at all, and three suppliers rang support convinced their accounts were broken. **Fix:** bulk imports now write with `"type": "import"` at a throttled rate, the maintainer skips them on the live path, and a separate one-off job indexes them. The board's freshness label turns amber after 60 seconds. **Lesson:** an index maintainer's capacity must be sized for your **biggest write burst**, not your average day, and lag users can see is far better than lag they discover.

> **Production war story:** **The logo that wouldn't die.** Before the versioned pipeline existed, a supplier rebranded and someone uploaded the new logo over `logo.png`, which was served with `max-age=31536000`. Front Door was purged within minutes. Browsers weren't, because **you can't purge a browser**. For weeks, returning buyers saw the old logo. **Fix:** content-hashed names for everything with a long TTL, and a CI check that rejects uploads to an existing path. **Lesson:** "immutable" is a promise. Break it once, and the caches you don't control will hold you to it.

> **Production war story:** **The contract price list on the public edge.** During the year-3 security audit ([Chapter 12](#dp-ops-security)), a tester found that a contract PDF downloaded once with a valid SAS could be downloaded again **without** one, from the CDN host name. A well-meaning engineer had added `/contracts/*` to the media route "for speed", and the route ignored query strings. The edge cached the first authorised copy under the bare path. Nothing had leaked to a real outsider yet. **Fix:** the route was deleted, the edge purged, and a policy check now fails any Front Door route whose origin path includes a private container. **Lesson:** a cache key that ignores the query string also ignores the SAS in it.

## Interview corner

**Q: What's the difference between sharding, table partitioning and read replicas?**
A: Read replicas **copy** the whole dataset to scale **reads**. Table partitioning splits a table **inside one database** for manageability; it doesn't add write capacity. Sharding splits rows **across machines**, so it scales writes and storage, at the price of cross-shard queries and transactions. Try replicas and scaling up first. More at [Interview bank · Junior and mid-level](#dp-interview-junior).

**Q: Your Cosmos DB orders container is partitioned by buyer. Suppliers now need "my open orders" with low latency. What are your options?**
A: A fan-out query is fine only if it's rare. For a hot path, build an **index table**: a container partitioned by supplier (with a second key level for big suppliers), maintained from the change feed, holding covering entries with just that supplier's lines and a pointer back. Check first whether a managed secondary-index feature fits. Repartitioning by supplier just moves the fan-out to buyers, because buyers and suppliers are independent dimensions. More at [Interview bank · Senior](#dp-interview-senior).

**Q: How do you keep an index table correct?**
A: Deterministic entry IDs and a source version guard make replays harmless. Soft deletes and supplier history in the source let the maintainer tombstone stale entries. A retry policy plus a parking container handles poison changes. Lag is measured and shown to users. Actions always re-read the source. A nightly reconciliation samples and repairs drift, and rebuilds use a new lease prefix from the beginning of the change feed.

**Q: How would you change the partition key of a live Cosmos DB container with zero downtime?**
A: You can't change it in place. Create a new container with the new key, copy with a change feed processor started from the beginning (idempotent upserts), and put a **placement lookup** in front so you can move tenants in cohorts: pause a cohort's writes briefly, drain the lag, flip its placement, resume. Keep the old container as a rollback path for a while. More at [Interview bank · Principal and architect](#dp-interview-principal).

**Q: A product photo changed but buyers still see the old one. Why, and how do you design so it can't happen?**
A: The file was overwritten in place under a long `max-age`, so the edge and browsers kept their copies. Purging fixes the edge but not browsers. Design with **content-hashed, immutable** file names: a new photo is a new URL, the product record points at the new URL, and only that short-cached pointer ever changes.

> 🔗 **Deep dive:** The general interview versions live in [System Design · Tier 2 — How do you choose a good shard key?](#sd-interview-tier2/h-q21-how-do-you-choose-a-good-shard-partition-key), [How do you reshard a live database without downtime?](#sd-interview-tier2/h-q22-how-do-you-reshard-a-live-database-without-downtime) and [System Design · Tier 1 — What does a CDN do?](#sd-interview-tier1/h-q3-what-does-a-cdn-do-and-how-do-cache-control-headers-decide-what-it-caches).

## Key takeaways

- **A shard key draws five boundaries at once**: transactions, queries, uniqueness, scale and blast radius. Choose it as an aggregate boundary, and write down which questions it makes expensive.
- **Shard keys don't go bad; new questions arrive.** Watch for hot queries without the key before they reach production.
- **Put the shard key inside the identifier** (a version 7 GUID carries its month) and point reads stay cheap forever.
- **A lookup layer makes everything gradual**: cohort migrations, whale placement, and later, deployment stamps.
- **Index Table turns a fan-out into a lookup** by paying a small, predictable write cost. Covering entries are projections, and can be privacy boundaries too.
- **Read from the index, act on the source.** Lag is a feature: measure it, alert on it, show it.
- **The index can become the bottleneck.** High-cardinality, hierarchical index keys; never index by a five-value status.
- **Static content belongs at the edge, under names that never change.** Purge pointers, not assets, and retire old versions longer than your longest-lived reference.
- **Private files skip the edge cache.** A cache that ignores the query string also ignores the SAS in it.

## Sources

- Microsoft Azure Architecture Center, Cloud Design Patterns: [Sharding pattern](https://learn.microsoft.com/azure/architecture/patterns/sharding), [Index Table pattern](https://learn.microsoft.com/azure/architecture/patterns/index-table), [Static Content Hosting pattern](https://learn.microsoft.com/azure/architecture/patterns/static-content-hosting), [Valet Key pattern](https://learn.microsoft.com/azure/architecture/patterns/valet-key) and the [catalogue](https://learn.microsoft.com/azure/architecture/patterns/).
- Microsoft Learn: [Partitioning and horizontal scaling in Azure Cosmos DB](https://learn.microsoft.com/azure/cosmos-db/partitioning-overview), [Hierarchical partition keys](https://learn.microsoft.com/azure/cosmos-db/hierarchical-partition-keys), [Change feed processor](https://learn.microsoft.com/azure/cosmos-db/nosql/change-feed-processor), [Azure Cosmos DB trigger for Azure Functions](https://learn.microsoft.com/azure/azure-functions/functions-bindings-cosmosdb-v2-trigger), [Transactional batch operations](https://learn.microsoft.com/azure/cosmos-db/nosql/transactional-batch).
- Microsoft Learn: [Static website hosting in Azure Storage](https://learn.microsoft.com/azure/storage/blobs/storage-blob-static-website), [Caching with Azure Front Door](https://learn.microsoft.com/azure/frontdoor/front-door-caching), [Azure Front Door rule sets](https://learn.microsoft.com/azure/frontdoor/front-door-rules-engine), [Blob index tags](https://learn.microsoft.com/azure/storage/blobs/storage-manage-find-blobs), [Lifecycle management](https://learn.microsoft.com/azure/storage/blobs/lifecycle-management-overview), [User delegation SAS](https://learn.microsoft.com/rest/api/storageservices/create-user-delegation-sas).
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly), the chapter on partitioning: secondary indexes by document and by term.
- Eric Evans, *Domain-Driven Design* (Addison-Wesley), on aggregates as consistency boundaries.
- [.NET `Guid.CreateVersion7`](https://learn.microsoft.com/dotnet/api/system.guid.createversion7) and [HybridCache in ASP.NET Core](https://learn.microsoft.com/aspnet/core/performance/caching/hybrid) on Microsoft Learn.
