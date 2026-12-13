---
title: Chapter 7 · Thinking in NoSQL: Cosmos DB partitioning and RU economics
track: Databases in Depth
date: 2026-12-02
summary: Why a Cosmos DB container modelled like twelve relational tables cost ShopScale $25,000 a month and still threw 429s at 18% average usage, what a Request Unit really measures, how logical and physical partitions divide storage and throughput, how to choose, synthesise, nest and change a partition key, and how to diagnose hot partitions with Normalized RU Consumption and KQL over diagnostic logs.
---

## In short

Cosmos DB is not a relational database with JSON bolted on. It is a **distributed hash table with a very good query engine on top**. Every design decision you make either works with the hash or fights it.

Two ideas carry the whole chapter.

1. **You pay in Request Units (RUs), not in servers.** A Request Unit is a normalised blend of the CPU, memory and IO that one operation needs. A point read of a 1 KB item by `id` and partition key is Microsoft's documented baseline of about **1 RU**. Queries cost more, writes cost more again, and a query that has to visit every partition costs more again. You buy **RU/s** (Request Units per second) as provisioned (manual), autoscale or serverless capacity, and the bill follows the RUs your access patterns burn.
2. **The partition key decides everything.** Cosmos DB hashes the partition key to place each item in a **logical partition**. Logical partitions are packed into **physical partitions**, and each physical partition can serve at most **10,000 RU/s** and hold **50 GB**. One logical partition is capped at **20 GB** and, effectively, **10,000 RU/s**. If one key value gets most of the traffic, it gets throttled at 10,000 RU/s no matter how much you provisioned for the container.

The fixes are design fixes, not capacity fixes:

- Pick a key with **high cardinality** that spreads **writes and storage evenly** and lets your **hottest queries hit a single partition**.
- When no natural property does all three, build a **synthetic key** or use **hierarchical partition keys** (up to 3 levels, set when the container is created).
- If you got it wrong, **changing a partition key is now GA** (announced 2026-06-02), but it is still a data copy, so plan it.
- Use **burst capacity**, **priority-based execution** and the right **throughput mode** to absorb spikes. These soften a bad key; they never fix one.
- Diagnose with the **Normalized RU Consumption** metric split by partition key range, and with **diagnostic logs queried in KQL**, which name the hot key outright.

By the end of this chapter you'll understand why ShopScale paid **$25,000 a month** for a catalogue and cart store that was 18% busy on average and still returned HTTP 429 to shoppers. You'll also see how the team turned the twelve containers into three.

> 🔗 **Deep dive:** the general theory of choosing a shard key, hotspots and the celebrity problem lives in the System Design track: [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key), [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem) and [Azure Cosmos DB: logical and physical partitions](#sd-replication-sharding/h-azure-cosmos-db-logical-and-physical-partitions). The pattern view is in [Pattern: Sharding](#dp-sharding-index-static/h-pattern-sharding). This chapter goes deeper on what Cosmos DB does with your key, and what it charges you for it.

## The production database crisis

### Month 6, Friday 19:40: the flash sale that half-worked

It's month 6. ShopScale's marketplace has grown faster than anyone planned. Its biggest seller, merchant **40017**, a consumer electronics chain, launches a two-hour flash sale on headphones at 19:30. They emailed four million customers and pushed a banner to the app.

For nine minutes it goes beautifully. The orders chart on the office TV climbs like a lift, and someone orders pizza for the team. At 19:39 the orders line goes flat while the traffic line keeps climbing.

At 19:40, **Rukmini Oak**, the on-call SRE lead, gets paged. The cart service's error rate has jumped from 0.1% to 23%. The errors are all HTTP **429 Too Many Requests** from Cosmos DB.

She opens the Cosmos DB account's overview blade and frowns. The `carts` container is provisioned at **60,000 RU/s**. The "Total Request Units" chart shows the container is consuming about **11,000 RU/s**: roughly **18%** of what ShopScale pays for.

"We're throttled at 18%?" she types into the incident channel. "Is the portal broken?"

The portal isn't broken. The data model is.

### 19:55: the cart page that makes forty calls

**Jyoti Mahajan**, the catalogue and cart team lead, joins the bridge. Jyoti built the catalogue and cart model eight months earlier, when ShopScale's architecture review said "use Cosmos DB for the catalogue and carts, it scales". She came from years of SQL Server, and she did what any good relational modeller would do. She normalised.

Her team's model has **twelve containers**, one per entity, exactly like twelve tables:

| Container | What it holds | Partition key |
|---|---|---|
| `merchants` | Merchant profile | `/merchantId` |
| `products` | Product header | `/merchantId` |
| `variants` | Size, colour, SKU | `/merchantId` |
| `prices` | Current price per variant | `/merchantId` |
| `inventory` | Stock snapshot per variant | `/merchantId` |
| `categories` | Category tree | `/merchantId` |
| `reviews` | Product reviews | `/merchantId` |
| `promotions` | Discount rules | `/merchantId` |
| `carts` | Cart header | `/merchantId` |
| `cartLines` | One item per line in a cart | `/merchantId` |
| `wishlists` | Saved items | `/merchantId` |
| `sessions` | Shopper session state | `/merchantId` |

Every container is partitioned on `/merchantId`, because "everything belongs to a merchant", and every container has its own **manual (standard) provisioned throughput**, sized for its own peak.

There are no joins in Cosmos DB across items or containers, so the cart page joins on the client. To render one cart, the cart service:

1. queries `carts` for the shopper's open cart;
2. queries `cartLines` for that cart's lines;
3. for each line, queries `products`, `variants`, `prices` and `inventory`;
4. queries `promotions` for rules that might apply.

A cart with eight lines takes **about 35 to 40 Cosmos DB requests**. Worse, the shopper's cart is looked up by `userId`, but the container is partitioned by `merchantId`. A shopper's cart can hold items from many merchants. So the lookup can't name a partition, and every one of those queries **fans out to every physical partition**.

```mermaid
flowchart LR
  subgraph app["Cart service: one page view"]
    CP["Render cart page"]
  end
  subgraph cosmos["Azure Cosmos DB account: 12 containers"]
    C1["carts<br/>query by userId"]
    C2["cartLines<br/>query by cartId"]
    C3["products"]
    C4["variants"]
    C5["prices"]
    C6["inventory"]
    C7["promotions"]
  end
  CP -->|"1 cross-partition query"| C1
  CP -->|"1 cross-partition query"| C2
  CP -->|"8 lookups by id, no partition key"| C3
  CP -->|"8 lookups"| C4
  CP -->|"8 lookups"| C5
  CP -->|"8 lookups"| C6
  CP -->|"1 query"| C7
```

*The month-6 cart page. Every arrow is a network round trip, and most of them visit every physical partition of their container.*

### 20:10: the hot partition

**Gangadhar Shenoy**, the senior DBA, isn't a Cosmos DB specialist, but he knows what a skewed workload looks like. He opens **Insights → Throughput** and splits **Normalized RU Consumption** by `PartitionKeyRangeId`.

Six lines. Five of them sit between 8% and 15%. One of them is pinned flat at **100%**.

"That's not the container being busy," Gangadhar says. "That's one partition being busy. Everything for merchant 40017 lives on one partition key value, and every flash-sale cart touches it."

He's right. Every cart, cart line and session created by a shopper buying from merchant 40017 has `merchantId = 40017`. They all hash to the **same logical partition**, and a logical partition lives on exactly one physical partition. The `carts` container's 60,000 RU/s is split evenly across its six physical partitions, so each gets **10,000 RU/s**. Merchant 40017's single logical partition can never use more than its physical partition's 10,000 RU/s, and in practice it competes with every other merchant that hashed to the same partition. The other 50,000 RU/s sit idle while shoppers get 429s.

There's a second problem coming. The diagnostic logs show merchant 40017's logical partition in `sessions` is at **17 GB**. A logical partition can hold at most **20 GB**. When it fills, writes for that merchant will fail outright, not just slow down.

### 20:30: the bill nobody linked to the design

The sale ends at 21:30. Roughly a third of the merchant's carts failed at least once. Two days later, **Prakash Bhandari**, the CTO, calls a review. He brings **Narendra Bhide**, the head of finance, who brings a single slide.

"Cosmos DB costs us **$25,000 a month**," Narendra says. "That's more than the Azure SQL checkout database and the PostgreSQL ledger combined. Every time there's an incident, someone raises the RU/s and the number goes up. It never comes back down."

Narendra's slide breaks the spend down by what the RUs were used for. All the figures are illustrative, rebuilt from the account's diagnostic logs:

```mermaid
pie showData
  title Month-6 RU consumption by operation shape, illustrative
  "Cross-partition queries for lookups by id" : 41
  "Cross-partition cart and session queries" : 22
  "Writes with index-everything policy" : 19
  "Single-partition queries" : 11
  "Point reads" : 7
```

Only **7%** of the RUs went on point reads, the cheapest operation Cosmos DB has. **63%** went on queries that visited every partition of their container to find items whose `id` the service already knew.

Prakash turns to you. You're ShopScale's new principal database architect, and this is your first big Cosmos DB review.

"Jyoti's model isn't wrong for SQL Server," he says. "Tell me what's wrong with it for Cosmos DB, and what it should look like. I want the 429s gone before the next sale and the bill halved. And please, no more 3 a.m. calls."

> **Watch out!** Jyoti didn't make a careless mistake. She applied good relational practice to an engine with the opposite economics. The architecture review said "use Cosmos DB" and nobody said "and model it differently". The system allowed it: there was no design review for partition keys, no RU budget per page, and the default indexing and throughput settings hid the cost until it was large.

### The timeline of the crisis

```mermaid
timeline
  title Month 6, the merchant 40017 flash sale
  19.30 : Sale opens, banner pushed to four million customers
  19.40 : Cart error rate hits 23 percent, all HTTP 429
  19.55 : Cart page found to make about 40 requests per view
  20.10 : One partition key range pinned at 100 percent normalised RU
  20.25 : Sessions partition for merchant 40017 found at 17 GB of 20 GB
  21.30 : Sale ends, a third of carts failed at least once
  Day 2 : Review shows 25000 dollars a month and 63 percent of RUs on fan-out
```

### What the review found

You spend a week with Jyoti's team, Gangadhar and Rukmini. Your findings fit on one page:

1. **The model was relational, the engine isn't.** Twelve containers and client-side joins turned one page view into about forty requests. Data that's read together wasn't stored together.
2. **The partition key followed ownership, not access.** `/merchantId` is how the business thinks about catalogue data. It isn't how shoppers access carts or sessions, and it concentrates the biggest merchant's traffic onto one logical partition.
3. **Lookups didn't use point reads.** The code queried `SELECT * FROM c WHERE c.id = @id` without a partition key instead of calling `ReadItemAsync(id, partitionKey)`. Each "lookup" became a cross-partition query.
4. **Throughput was sized per container for a peak that never coincided.** Twelve containers each held manual RU/s for their own worst hour, all day, every day.
5. **Default indexing on large documents.** Every property of every item was indexed, including long marketing descriptions nobody filtered on. (Chapter 8 tackles this in depth.)
6. **Nobody could see a hot partition.** Alerts watched total RU/s and 429 count, not per-partition normalised consumption.

The rest of this chapter teaches the mechanics behind each finding, then rebuilds the model.

## Storage engine and core mechanics

### The mental model: a warehouse of lockers

**In plain English:** Cosmos DB files every item by one label you choose, the partition key. Anything you ask for *by that label* is a short walk. Anything else means opening every drawer, and you pay for each one.

Picture a huge warehouse full of numbered lockers. Each locker belongs to one **key**. When you hand the clerk a parcel with a label, the clerk runs the label through a hash function that turns it into a locker number, and puts the parcel in that locker. Ask for "the parcel with label X in locker for key Y" and the clerk walks straight to it. Ask for "every parcel that's red" and the clerk has to open every locker.

- The **label** is the item's `id`.
- The **key** is the **partition key value**.
- A **locker** is a **logical partition**: every item with the same partition key value.
- A **row of lockers** served by one clerk is a **physical partition**: a slice of the hash space backed by its own replica set, storage and throughput budget.
- The **clerk's working hours** are your RU/s. If you pay for six clerks, each clerk can work 10,000 RU-units a second and no more, and one clerk can't borrow another's hours.

Everything in this chapter is a consequence of this picture.

Where the analogy breaks: real clerks can help each other when one is swamped. Physical partitions can't lend each other throughput, and when a row of lockers fills, Cosmos DB moves whole lockers to a new row, never half a locker.

### What a Request Unit is

A **Request Unit** is Cosmos DB's currency for work. Rather than make you think about vCPUs, memory and IOPS separately, Cosmos DB measures how much of each one operation consumes and expresses it as one number. Microsoft's documented baseline is that a **point read of a 1 KB item costs about 1 RU**. Every other operation is priced relative to that.

The analogy is a taxi meter. You don't pay for the engine, the fuel and the driver separately. The meter blends distance and time into one fare. A short ride on a clear road is cheap. A long ride through traffic costs more. RUs are the meter for database work.

Where the analogy breaks: a taxi meter keeps running however long the journey takes. The RU "meter" has a speed limit per second, per partition, and once a partition's budget for this second is spent, the next passenger is turned away with a 429 rather than charged more.

What moves the meter:

| Factor | Why it costs | Rough direction, illustrative |
|---|---|---|
| **Item size** | More bytes to read, write, replicate and index | A 10 KB point read costs noticeably more than a 1 KB one |
| **Operation type** | Writes update the item, every index term and every replica | A 1 KB insert with default indexing costs several times a 1 KB point read |
| **Indexed properties** | Each indexed path adds index maintenance on write | Indexing fewer paths cuts write RUs |
| **Query shape** | Filters, `ORDER BY`, aggregates, `JOIN` within an item, functions | A query costs at least a few RUs even when it returns one item |
| **Partitions visited** | Each physical partition a query touches charges its own work | A query that fans out to 6 partitions pays roughly 6 small minimums plus the real work |
| **Result size** | Bytes returned and documents loaded | `SELECT *` on large items costs more than projecting 3 fields |
| **Consistency level** | Strong and Bounded staleness reads consult more replicas | Microsoft documents these reads costing about double; check the current docs |
| **Scripts and triggers** | Server-side JavaScript runs inside the RU budget | Stored procedures are metered like any other work |

Two properties make RUs special:

- **They're deterministic.** The same operation on the same item with the same indexing policy costs the same RUs every time. That means you can measure costs in a test and budget them. Every SDK response carries the charge in the `x-ms-request-charge` header, which the .NET SDK exposes as `response.RequestCharge`.
- **They're per second, per partition.** You don't buy "a million RUs a month". You buy **RU/s**: a rate. Cosmos DB enforces it per physical partition, per second. If the requests landing on one physical partition in one second need more RUs than that partition's share, the extra requests get **HTTP 429** with a `x-ms-retry-after-ms` hint.

```mermaid
flowchart LR
  R["Request:<br/>read, query, write"] --> M["Work done:<br/>CPU, memory, IO,<br/>index updates, replicas"]
  M --> RU["Charged in RUs<br/>x-ms-request-charge"]
  RU --> B{"Partition budget<br/>left this second?"}
  B -->|"yes"| OK["200 or 201,<br/>RUs deducted"]
  B -->|"no"| T["429 Too Many Requests<br/>x-ms-retry-after-ms"]
  T --> RETRY["SDK waits and retries,<br/>up to its limits"]
  RETRY --> B
```

*The RU meter. Throttling happens per physical partition per second, not per container per month.*

#### Worked example: from RUs per page to RU/s on the bill

RUs per request turn into RU/s on the bill through one multiplication. Using the cart page's measured order of magnitude and an illustrative sale peak:

| | Before the redesign | After the redesign |
|---|---|---|
| RUs per cart page view | about 400 | about 15 |
| Cart page views per second at the sale's peak (illustrative) | 100 | 100 |
| RU/s needed for the cart page alone | 40,000 | 1,500 |
| Where those RUs land | Spread over seven containers, mostly fan-out | Two containers, mostly point reads |

Nothing about the shoppers changed between the two columns. The design did. That is why Narendra's question "what does it cost?" has to be answered per request, not per month.

> **Boundary check:** an RU charge is deterministic only for the same operation on the same item with the same indexing and consistency. Change any of those and the price changes. And RUs measure work, not latency: a 3 RU cross-region read can still be slow.

**Edge cases and exceptions:**

- **A miss still costs.** A point read that returns 404 is charged too, though only about the same as a small read. A query that finds nothing still pays its minimum on every partition it visits.
- **Paged queries are charged per page.** Each continuation is a separate request with its own charge. Sum `RequestCharge` across pages before you judge a query cheap.
- **`OFFSET ... LIMIT` gets dearer with depth.** The engine still reads the skipped items, so page 50 costs far more than page 1. Use continuation tokens for deep paging.

### Point reads, queries and writes: the price list you must memorise

These numbers are **illustrative orders of magnitude** for small items with a sensible indexing policy, to build intuition. Measure your own with `RequestCharge`; they move with item size, indexing and consistency.

| Operation | How you call it | Typical cost, illustrative | Why |
|---|---|---|---|
| **Point read** | `ReadItemAsync(id, pk)` | about 1 RU per 1 KB | Goes straight to one logical partition and one item. No query engine. |
| **Read many** | `ReadManyItemsAsync(list of id and pk)` | close to the sum of the point reads | The SDK groups the pairs by partition and reads them efficiently |
| **Single-partition query** | Query with the partition key in `QueryRequestOptions` or the `WHERE` clause | a few RUs minimum, more with filters and sorts | The query engine runs, but only on one partition |
| **Cross-partition query** | Query without a partition key filter | a few RUs per physical partition visited, plus the work | Fan-out to every physical partition, results merged |
| **Insert or replace, 1 KB** | `CreateItemAsync`, `ReplaceItemAsync`, `UpsertItemAsync` | several RUs, roughly 5 to 10 | Write, index every included path, replicate to the replica set |
| **Patch** | `PatchItemAsync` | similar to a replace of the whole item | Saves bandwidth and conflicts, not RUs: the item is rewritten |
| **Delete** | `DeleteItemAsync` | similar order to a write | Index entries must be removed too |

Now look at Jyoti's cart page again with this price list. Eight "lookups by id" across four containers is 32 cross-partition queries. With six physical partitions each, every lookup costs perhaps 10 to 15 RUs instead of 1. The cart page cost **about 400 RUs per view** (illustrative, but measured to the right order on ShopScale's diagnostic logs). The redesigned page later in this chapter costs **about 15**.

> **Aha!** The cheapest operation in Cosmos DB is the one where you already know the `id` *and* the partition key. Every design choice in this chapter is about making the hot path a point read, or failing that a single-partition query.

> **Interview tip:** when asked "how do you reduce RU cost?", don't start with "lower the RU/s". Start with "turn queries into point reads, keep the hot path in one partition, store together what's read together, and trim the indexing policy". Capacity is the last lever, not the first.

> **Boundary check:** a point read is only cheap if you have **both** the `id` and the partition key at hand. If the caller only has a business attribute ("the shopper's email"), no point read is possible, and the design question becomes which key the hot path can always supply.

**Edge cases and exceptions:**

- **The wrong key returns 404, not a fan-out.** A point read with a correct `id` but the wrong partition key value says the item doesn't exist. Bugs like that look like data loss; log both values on every unexpected 404.
- **Large items erase the advantage.** A point read of a 100 KB item costs many RUs. Keep hot items small and move rarely read bulk (long descriptions, history) to another item.
- **Patch isn't a discount.** As the table says, a patch costs about what a replace does. Its value is fewer conflicts and less network, not fewer RUs.

> **Mini-challenge:** Vasant's checkout service looks up a cart by `id` alone "because the cart id is unique anyway". In a test container with one physical partition it costs about 3 RU. What happens to that cost, and to correctness, when the container grows to 40 physical partitions?
>
> <details><summary>Answer</summary>
>
> The cost scales with the partitions: roughly 40 small per-partition minimums, so tens of RUs instead of 3, for the same one item. And `id` is only unique within a logical partition, so the query can return two items from different shoppers. Pass the partition key and use `ReadItemAsync`: about 1 RU, and exactly one answer.
>
> </details>

### Logical partitions

A **logical partition** is the set of all items in a container that share a partition key value. If the container is partitioned on `/userId`, then every item with `userId = "u-81233"` forms one logical partition.

**The everyday analogy:** one family's drawer in a solicitor's filing room. Everything for one household goes in one drawer, so finding "all their papers" is quick, and a change to two of their papers can be done together. But the drawer has a fixed size, and it can't be split between two cabinets.

Logical partitions matter because they are Cosmos DB's **unit of locality and transaction**:

- **Storage limit: 20 GB per logical partition.** You can't split one logical partition across physical partitions. When a logical partition reaches 20 GB, writes to that key value fail.
- **Throughput ceiling: effectively 10,000 RU/s per logical partition**, because a logical partition lives on exactly one physical partition and that partition serves at most 10,000 RU/s.
- **Transactions are scoped to one logical partition.** Stored procedures, triggers and `TransactionalBatch` give you ACID semantics across items, but only items that share the same partition key value.
- **Unique keys are scoped to one logical partition.** A unique key policy on `/email` guarantees uniqueness *within* a partition key value, not across the container.
- **`id` is unique only within a logical partition.** Two items in different logical partitions can have the same `id`. The true identity of an item is the pair `(partition key, id)`.

> **Watch out!** That last point surprises relational developers. If you look an item up by `id` alone, Cosmos DB can't know which partition to visit, so it fans out. And it might find more than one item. The pair is the primary key.

#### Worked example: how long until merchant 40017's sessions are full?

At 20:25 the `sessions` partition for merchant 40017 holds 17 GB. Rukmini pulls the daily growth from `PartitionKeyStatistics` (illustrative figures): about 0.4 GB a day normally, about 1.5 GB a day in sale weeks.

| Scenario | Headroom | Growth | Days to 20 GB |
|---|---|---|---|
| Normal weeks | 3 GB | 0.4 GB a day | about 7 |
| Another sale week | 3 GB | 1.5 GB a day | 2 |

Two days. The emergency fix that night is a 24-hour `ttl` on anonymous session items, which stops new growth, while the real fix (sessions keyed by shopper, in the new `carts` container) is built.

> **Boundary check:** a logical partition is a ceiling on **one key value**, not on the container. A container of millions of small partitions can grow without practical limit; a container where one value keeps growing can't, however much you pay.

**Edge cases and exceptions:**

- **TTL frees space lazily.** Expired items vanish from reads at once, but the background delete uses spare RUs. A partition near 20 GB on a busy container may stay near it for a while after you add a `ttl`.
- **Unique key policies are fixed at creation.** You can't add one to an existing container, and they only apply within a logical partition. Decide them with the key.
- **Items without the key property** all share one special logical partition for "no value". A bug that forgets to set the key quietly builds a hot, growing partition.

### Physical partitions

A **physical partition** is what actually runs: a replica set of servers, with its own storage and its own share of throughput. Microsoft's docs describe each physical partition as a replica set, with several replicas within a region (four, in the documented design at the time of writing; check the current docs). You never create or name physical partitions. Cosmos DB manages them.

**In plain English:** physical partitions are the actual servers behind a container. Cosmos DB decides how many there are, puts groups of key values on each, and gives each one an equal slice of the RU/s you bought.

The hard numbers from Microsoft's partitioning page:

| Unit | Storage limit | Throughput limit |
|---|---|---|
| **Logical partition** | 20 GB | effectively 10,000 RU/s |
| **Physical partition** | 50 GB | 10,000 RU/s |

From those two limits comes a useful rule of thumb for how many physical partitions a container will have:

- at least `provisioned RU/s ÷ 10,000`, rounded up;
- at least `total storage ÷ 50 GB`, rounded up;
- and Cosmos DB picks the larger, plus whatever it decides on top. Treat this as an estimate. Cosmos DB decides the real number and doesn't promise a formula.

Two more behaviours follow:

1. **Provisioned throughput is divided evenly across physical partitions.** A container at 60,000 RU/s with six physical partitions gives each one 10,000 RU/s. A container at 60,000 RU/s with 12 physical partitions (because it holds 600 GB) gives each **5,000 RU/s**. Data growth can *lower* the ceiling for any one key.
2. **Physical partitions split; logical partitions never do.** When a physical partition grows past its storage limit, or you raise RU/s past what the current partitions can serve, Cosmos DB **splits** it: it moves some logical partitions to a new physical partition, online. It never splits a logical partition. That is why the 20 GB and 10,000 RU/s ceilings on a single key value are absolute.

```mermaid
flowchart TB
  subgraph container["carts container, 60,000 RU/s, partitioned on /merchantId"]
    subgraph p1["Physical partition 1: 10,000 RU/s, up to 50 GB"]
      L1["merchant 10022"]
      L2["merchant 40017<br/>17 GB, most of the sale traffic"]
      L3["merchant 51800"]
    end
    subgraph p2["Physical partition 2: 10,000 RU/s"]
      L4["merchant 20311"]
      L5["merchant 33410"]
    end
    subgraph p3["Physical partitions 3 to 6: 40,000 RU/s"]
      L6["thousands of other merchants,<br/>mostly idle at 19.40"]
    end
  end
  HOT["Flash sale traffic"] --> L2
```

*Merchant 40017's whole logical partition lives on physical partition 1. It can never use the idle 40,000 RU/s on partitions 3 to 6.*

#### Worked example: the hangover from raising RU/s

During a previous incident someone raised `carts` from 60,000 to 120,000 RU/s. Cosmos DB split the six physical partitions into twelve so that each could serve its new share. A week later the RU/s went back down to 60,000 to save money. The twelve partitions stayed.

| | Before the incident | During | After lowering |
|---|---|---|---|
| Provisioned RU/s | 60,000 | 120,000 | 60,000 |
| Physical partitions | 6 | 12 | still 12 |
| RU/s per partition, so the ceiling for merchant 40017 | 10,000 | 10,000 | **5,000** |

Lowering the RU/s halved the ceiling for every hot key. Raising RU/s to fix a hot partition can leave it hotter than before. (Check the current docs for partition merge, which may let you reduce the count, and for the minimum RU/s a container with many partitions allows.)

> **Boundary check:** "add RU/s" scales the container, never one key. Past 10,000 RU/s for a single value, only a different key helps. And splits aren't instant: raising RU/s beyond what the current partitions can serve starts an asynchronous split that can take hours (check the current docs), so raise ahead of a known sale, not during it.

**Edge cases and exceptions:**

- **Splits move neighbours, not the hot key.** When a split happens, the hot logical partition lands on one side and stays whole. Its neighbours get more room; it gets none.
- **Uneven packing.** Hashing spreads key values evenly on average. With few large values, one physical partition can still hold more than its share of data and hit 50 GB first.

> **Mini-challenge:** before the next sale, a well-meaning engineer proposes "raise `carts` to 200,000 RU/s for the day, then lower it back to 60,000". Assuming the split brings it to 20 physical partitions, what is the ceiling for one key during the sale, and afterwards?
>
> <details><summary>Answer</summary>
>
> During the sale: still 10,000 RU/s, because that's the most any physical partition serves. Afterwards: 60,000 divided by 20 partitions, so 3,000 RU/s for any one key, and a third of today's ceiling. The plan pays for a bigger day and leaves every hot key worse off. Fix the key instead.
>
> </details>

### How an item finds its partition

**In plain English:** Cosmos DB turns the partition key value into a number with a hash, and every physical partition owns a range of those numbers. The SDK keeps a map of the ranges, so it can go straight to the right server.

**The everyday analogy:** a postal sorting office. The postcode (the key) decides the sorting frame, and the frame decides the van. Nobody reads the letter. Where the analogy breaks: postcodes are designed to be geographic, so neighbours go together. A hash deliberately scatters: `40017` and `40018` land wherever they land.

When you write an item, Cosmos DB:

1. reads the partition key value from the item, for example `"40017"`;
2. hashes it with a consistent hash function into a large hash space;
3. looks up which **partition key range** owns that hash (each physical partition owns a contiguous range of the hash space);
4. sends the write to that physical partition's primary replica, which writes it and replicates it to the other replicas in the set before acknowledging, according to the account's consistency settings.

The SDK caches the **partition key range map**, so in direct mode a point read goes straight to the right replica with no extra hop. When a partition splits, the SDK gets a "gone" signal, refreshes the map and retries; you'll see this in diagnostics as a brief extra latency, not an error.

```mermaid
sequenceDiagram
  participant App as Cart service with SDK v3
  participant Map as SDK partition map cache
  participant P1 as Physical partition 1, range 00 to 3F
  participant P4 as Physical partition 4, range C0 to FF
  App->>Map: ReadItemAsync id cart-9, pk u-81233
  Map->>Map: hash u-81233 lands in range C0 to FF
  Map->>P4: point read, direct mode
  P4-->>App: 200 OK, RequestCharge 1.0
  Note over App,P4: No other partition is touched
  App->>Map: Query where c.color equals red, no pk
  Map->>P1: query part 1
  Map->>P4: query part 4, and every range in between
  P1-->>App: page of results with its own RU charge
  P4-->>App: page of results with its own RU charge
  Note over App,P4: Cross-partition query, every range pays
```

*Point read versus cross-partition query. The SDK knows where every key lives; it only fans out when you give it no key.*

> **Boundary check:** the hash spreads **key values**, not **traffic**. A perfect hash still sends every write for one value to one partition. Even spread of traffic is your job, through the key you choose.

**Edge cases and exceptions:**

- **Types matter.** The number `40017` and the string `"40017"` are different partition key values and hash differently. A service that writes numbers and another that reads strings will see "missing" items. Fix the type in the model.
- **Case matters.** `"Store-40017"` and `"store-40017"` are different keys. Normalise case when you build the value.
- **Gateway mode adds a hop.** In gateway mode every request goes through the gateway, which routes it for you. Direct mode, with its cached map, saves that hop on the hot path.

### Partition key design: the three tests

A good partition key passes three tests. Write them on the whiteboard before every Cosmos DB design session.

**In plain English:** a good key has lots of different values, no value that gets a big share of the work or grows without limit, and it's the thing your busiest requests already know.

1. **High cardinality.** There must be many distinct values: thousands at least, ideally millions. Few values means few logical partitions, which means a hard ceiling of `values × 10,000 RU/s` and `values × 20 GB`, and lumpy packing onto physical partitions.
2. **Even spread of writes and storage.** No single value should get a large share of the writes in any one second, and no single value should grow without bound towards 20 GB. Cardinality alone isn't enough: a million users where one "user" is a bot doing 40% of the writes is a skewed key.
3. **The hottest queries name it.** The requests that run most often, or that sit on the latency-critical path, should carry the partition key, so they're point reads or single-partition queries. Rare admin and reporting queries may fan out; the checkout path may not.

The tests pull against each other. `/id` has perfect cardinality and perfect spread, but only point reads name it; any query by user or cart fans out. `/merchantId` matches how the catalogue team thinks, but it fails test 2 badly on a marketplace where one merchant can be a tenth of the traffic.

Think of it like choosing how to file post in a big office. Filing by **department** (low cardinality) makes the post room for Sales overflow. Filing by **envelope serial number** (perfect spread) means nobody can find "all my post". Filing by **person** is usually right: lots of people, nobody gets most of the post, and everyone asks for "my post".

Where the analogy breaks: in an office, one very busy person still gets their own pigeonhole, sized to fit. In Cosmos DB the busiest value gets the same 20 GB and 10,000 RU/s ceiling as everyone else.

#### Worked example: scoring two keys with one day of writes

Before choosing, Jyoti's team ran the "try this yourself" query below over a normal day and over the sale evening (illustrative shares of writes to `carts`):

| Key candidate | Distinct values | Top value's share, normal day | Top value's share, sale hour | Hot request names it? |
|---|---|---|---|---|
| `merchantId` | a few thousand | 9% (merchant 40017) | 61% (merchant 40017) | No: shoppers ask for "my cart" |
| `userId` | millions | under 0.01% | 0.3% (a load-test account left switched on) | Yes |
| `tenantId` then `userId` | millions of pairs | under 0.01% | 0.3% | Yes, with the storefront |

`merchantId` looked borderline on a normal day and catastrophic in the sale hour, which is exactly when it matters. Test 2 must be run against your **peak**, not your average. The 0.3% account was a reminder that "even" also means watching for machines that behave like a thousand users.

> **Boundary check:** the three tests judge a key for **one workload**. A key that's perfect for carts can be wrong for the merchant reporting that reads the same data, and no key serves both. When two hot access patterns disagree, keep two copies shaped for each (the change feed in Chapter 8 does the copying).

**Edge cases and exceptions:**

- **Placeholder values.** "guest", "unknown" or an empty string for shoppers who haven't signed in becomes one giant logical partition. Use a generated anonymous id per browser session instead.
- **Keys from mutable data.** A key derived from status, region or tier changes when the business does, and changing an item's key means delete and re-create. Choose properties that never change for an item.
- **Today's big customer isn't tomorrow's.** Re-run the share query monthly; marketplaces grow new merchant 40017s.

Here is how ShopScale's candidates scored for the `carts` workload:

```mermaid
quadrantChart
  title Partition key candidates for carts, cardinality vs write spread
  x-axis Low cardinality --> High cardinality
  y-axis Skewed writes --> Even writes
  quadrant-1 Strong candidates
  quadrant-2 Even but too few values
  quadrant-3 Avoid
  quadrant-4 Many values but hot spots
  merchantId: [0.35, 0.12]
  categoryId: [0.15, 0.30]
  orderDate: [0.20, 0.08]
  tenantId: [0.08, 0.40]
  userId: [0.88, 0.82]
  cartId: [0.92, 0.88]
  id: [0.98, 0.95]
  tenantId then userId: [0.90, 0.85]
```

*`/id` scores best on both axes, but fails test 3: shoppers ask for "my cart", not "item 9f3a". `userId` and the hierarchical `tenantId` then `userId` pass all three tests.*

Two more traps hide in "even spread":

- **Time-based keys** such as `/orderDate` or `/hour` look high-cardinality over a year, but *today's* value gets every write. That's a rolling hot partition. If you need time, combine it with something else.
- **Monotonic growth.** A key whose logical partitions only ever grow (a user's lifetime activity log, a merchant's every order) will eventually hit 20 GB for your biggest customers. Ask "what's the biggest value of this key going to hold in three years?" If you can't answer "well under 20 GB", the key needs a bucket or a hierarchy.

> **Try this yourself:** export the partition key column from a day of production writes (from logs, or from the source system) and run a `GROUP BY key ORDER BY COUNT(*) DESC`. If the top value has more than a few per cent of the writes, or the top 10 have more than a third, your key will be hot under load. Do it before you create the container.

> **Mini-challenge:** the `reviews` items need a key. Reviews are written by shoppers, a few a second, and read on the product page ("all reviews for this product, newest first"). Candidates: `/userId`, `/productId`, `/id`. Which passes all three tests?
>
> <details><summary>Answer</summary>
>
> `/productId`. It has high cardinality, writes are spread across products, and the hot read names it, so the product page is a single-partition query. `/userId` makes the product page fan out; `/id` makes every read a fan-out. The one risk is a viral product with huge review volume heading for 20 GB, and that's the thing to watch now that reviews live in `catalog` under the product's key.
>
> </details>

### Cross-partition fan-out in detail

**In plain English:** a query that doesn't say which partition key value it wants is sent to every physical partition, and each one charges for looking, even if it has nothing to return.

**The everyday analogy:** looking for a lost child in a shopping centre by asking every shop, one assistant each. Most shops say "not here", and every one of them stopped work to check. Where the analogy breaks: the shopping centre doesn't grow every month. Your container does, so the same question gets dearer as you succeed.

ShopScale's hot request, `SELECT * FROM c WHERE c.userId = @userId AND c.status = 'open'`, failed test 3: with `/merchantId` as the key, it couldn't name a partition. **Cross-partition queries scale with the container, not with the result**: as `carts` grows from 6 to 50 partitions, the same one-cart query gets slower and dearer.

Fan-out isn't forbidden. It's priced. Here's what happens when the SDK runs a cross-partition query:

1. The SDK asks the gateway for a **query plan**: which ranges to visit, whether there's an `ORDER BY`, `TOP`, aggregates or `DISTINCT` to merge.
2. It sends the query to each partition key range, in parallel up to `MaxConcurrency`.
3. Each partition returns a page of results, its own RU charge and a continuation token.
4. The SDK merges pages: a merge-sort for `ORDER BY`, a running total for `COUNT`, and so on.
5. You see one combined `RequestCharge` per page, which is the sum of every partition's charge.

```mermaid
sequenceDiagram
  participant S as Cart service
  participant G as Cosmos DB gateway
  participant P1 as Range 1
  participant P2 as Range 2
  participant P6 as Range 6
  S->>G: get query plan for userId equals u-81233, no pk
  G-->>S: plan says visit all 6 ranges, no ORDER BY
  par fan-out
    S->>P1: run query on range 1
    S->>P2: run query on range 2
    S->>P6: run query on range 6
  end
  P1-->>S: 0 items, 2.8 RU
  P2-->>S: 1 item, 3.1 RU
  P6-->>S: 0 items, 2.8 RU
  Note over S: Total about 17 RU for 1 item. A point read would be about 1 RU.
```

*Cross-partition fan-out for a single cart, illustrative charges. Five of the six partitions are paid to say "nothing here".*

When fan-out is fine:

- **Rare queries**: an admin page used ten times a day.
- **Small containers**: one or two physical partitions, where fan-out costs almost nothing extra. (They'll grow, so revisit.)
- **Analytics**: better still, don't run it on the transactional store at all; push it to an analytical copy through the change feed or a mirror, covered in the [Data Engineering track](#de-story).

When it isn't: anything on a page view, any request at checkout, and anything that runs per item inside a loop. That last one is how Jyoti's page turned 8 lookups into 32 fan-outs.

> **Boundary check:** fan-out cost grows with the number of physical partitions, not the size of the result. A query that's cheap today at 6 partitions can cost ten times more at 60 with no code change, so a fan-out on a hot path is a bill that rises with your success.

**Edge cases and exceptions:**

- **`ORDER BY` across partitions** has to merge-sort pages from every range, and the first page can take longer than the whole result would on one partition. Name the key, or sort on the client for small results.
- **Aggregates fan out too.** `SELECT VALUE COUNT(1) FROM c` on a big container visits every partition. Keep live counters in a document updated by the change feed instead.
- **A filter on the key with `IN`** over a few values is routed only to the partitions that own those values: a small, bounded fan-out, which is how bucketed keys are read.

> **Mini-challenge:** a container has 30 physical partitions. A query with no partition key filter returns 2 items and charges 95 RU. Roughly what does it cost if you add the partition key to the query, assuming both items share it?
>
> <details><summary>Answer</summary>
>
> Something like 3 to 5 RU. Most of the 95 RU is the per-partition minimum paid 30 times. With the key, only one partition runs the query. If you also know both `id` values, `ReadManyItemsAsync` would cost about 2 RU for two small items.
>
> </details>

### Synthetic partition keys

**The everyday analogy:** a busy post office opens extra counters and puts up signs: "Surnames A to F here, G to M there". The customers are the same; the queue is split. Where the analogy breaks: anyone wanting "everyone in the queue" now has to visit every counter, which is the read cost of a bucketed key.

Sometimes no single property passes all three tests. Then you **build** a key: a property whose only job is to be the partition key. Cosmos DB doesn't care what the property means; it hashes whatever string you give it. By convention it's called `/pk` (or `/partitionKey`) so nobody mistakes it for business data.

Three common recipes:

| Recipe | Example value | Use it when |
|---|---|---|
| **Concatenation** | `"40017-2026-11-27"` (merchant plus day) | Queries always name both parts, and neither alone spreads well |
| **Random or hashed suffix** | `"40017-07"` (merchant plus bucket 0 to 15) | A single value is write-hot and reads can tolerate fanning out to N buckets |
| **Calculated suffix** | `"40017-" + hash(orderId) % 16` | As above, but you can recompute the bucket to do a point read |

The random-suffix recipe is the classic **write-sharding** trick. Merchant 40017's flash-sale writes spread over 16 logical partitions instead of one, which can land on up to 16 physical partitions. The cost is on the read side: "all of merchant 40017's open carts" now needs 16 single-partition queries (or one query with `IN` over 16 keys). Use a **calculated** suffix where you can, so that a read that knows the item's natural id can compute the bucket and do a point read.

```mermaid
flowchart LR
  W["Flash sale writes<br/>for merchant 40017"] --> H{"bucket =<br/>hash of cartId mod 16"}
  H -->|"0"| B0["pk 40017-00"]
  H -->|"1"| B1["pk 40017-01"]
  H -->|"..."| BM["pk 40017-02 to 40017-14"]
  H -->|"15"| B15["pk 40017-15"]
  B0 --> PA["Physical partition A"]
  B1 --> PB["Physical partition B"]
  BM --> PC["Physical partitions C to F"]
  B15 --> PD["Physical partition D"]
```

*A calculated synthetic key spreads one merchant's writes across 16 logical partitions. A reader that knows the `cartId` recomputes the bucket and does a point read.*

How many buckets? Enough that the hottest value's peak write rate divided by the bucket count sits comfortably below one partition's share. If merchant 40017 peaks at 45,000 RU/s of writes, 16 buckets puts each near 2,800 RU/s, which is safe even if a few buckets share a physical partition. Too many buckets makes the fan-out read expensive for no gain. Changing the bucket count later is a re-key, so choose with headroom.

#### Worked example: sizing the buckets from the peak

The bucket count is arithmetic, not taste. With illustrative numbers from the flash-sale event stream:

| Input | Value |
|---|---|
| Merchant 40017's peak write rate | 45,000 RU/s |
| Safe share per physical partition (leave room for neighbours) | about 3,000 RU/s |
| Minimum buckets: 45,000 divided by 3,000 | 15 |
| Chosen, with headroom and a power of two | 16 |
| Cost of "all open carts for merchant 40017" | 16 single-partition queries, a few RUs each |

Doubling to 32 buckets would halve each bucket's write rate, which nothing needed, and double every merchant-wide read, which the merchant dashboard runs every minute.

> **Boundary check:** a synthetic key spreads **writes**; it doesn't make **reads** by the original value cheaper. It's the right trade when writes are hot and reads by that value are rare or can tolerate N small queries. If both are hot, look at hierarchical keys.

**Edge cases and exceptions:**

- **The hash must be stable** across processes, languages and versions (the `string.GetHashCode()` trap in script 5). Write the bucket function once, in a shared library, with a test that pins known outputs.
- **Transactions stop at the bucket.** Two carts for one merchant in different buckets can't be changed in one `TransactionalBatch`. Group items that must change together into the same bucket by building the key from their shared id.

> **Watch out!** A synthetic key must be **immutable** for an item. You can't change an item's partition key value in place; you must delete and re-create it, which isn't atomic across partitions. Never build a key from something that changes, such as a status, an assigned agent or a price band.

### Hierarchical partition keys

**Hierarchical partition keys** (sometimes called subpartitioning) let you declare up to **three** key paths, for example `/tenantId`, then `/userId`, then `/sessionId`. They went GA on 2023-05-23 and **must be chosen when the container is created**.

Cosmos DB hashes the **full key path** to place items, but it keeps items with the same prefix close together in the hash space. That gives you two things a single key can't:

1. **A large tenant isn't capped at 20 GB or 10,000 RU/s.** The 20 GB logical partition limit applies to the full key (`tenantId` plus `userId`), not to the tenant. A big tenant's data can span many physical partitions.
2. **Queries by prefix are targeted, not fanned out.** A query that names only `tenantId` is routed to just the physical partitions holding that tenant's data, not to every partition in the container. A query naming `tenantId` and `userId` hits exactly one logical partition.

It's like a library that shelves by **floor, then aisle, then shelf**. Asking for "everything on floor 3" sends you to one floor, not the whole building. Asking for "floor 3, aisle 12" sends you to one aisle. And floor 3 can be as big as it needs to be, because the limit is on a shelf, not a floor.

Where the analogy breaks: in a library you can wander to "every shelf 7 on every floor". A query naming only the second level, `userId` without `tenantId`, can't use the hierarchy, and fans out like any keyless query.

ShopScale's redesigned `carts` container uses `/tenantId` then `/userId`. In ShopScale's terms, a **tenant** is a storefront: the main ShopScale marketplace is one tenant, and each white-label store ShopScale runs for a large merchant (merchant 40017 has its own branded store) is another. The shopper's cart, session and saved-for-later items all share `tenantId` plus `userId`, so the cart page is one single-partition query, or one point read.

```mermaid
flowchart TB
  C["carts container<br/>keys: /tenantId then /userId"]
  C --> T1["tenantId: market<br/>main marketplace"]
  C --> T2["tenantId: store-40017<br/>white-label store"]
  T1 --> U1["userId: u-81233<br/>cart, session, saved items"]
  T1 --> U2["userId: u-90410"]
  T2 --> U3["userId: u-81233<br/>separate cart in this store"]
  T2 --> U4["millions of other shoppers"]
  U1 --> LP1["one logical partition:<br/>market plus u-81233, up to 20 GB"]
  U4 --> PP["spread over many<br/>physical partitions"]
```

*Hierarchical keys: the 20 GB limit applies per `tenantId` plus `userId`, so the white-label store for merchant 40017 can span as many physical partitions as it needs.*

Things to know before you choose a hierarchy:

- **Order the levels from broad to narrow**, and make the first level something your queries commonly name. A first level with only a handful of values is fine (that's often the point), as long as the full path has high cardinality.
- **Every item needs every level.** If an item has no meaningful `userId`, it still needs a value. Pick a deliberate placeholder, and expect that placeholder to become a hot logical partition if lots of items share it.
- **Point reads need the full path.** In .NET you build the key with `PartitionKeyBuilder`, adding each level in order.
- **Queries naming only a lower level fan out.** A query by `userId` alone, without `tenantId`, can't use the hierarchy's routing.
- **Limits and feature support move.** Check the current docs for which SDK versions, features and tools support hierarchical keys before you depend on one.

#### Worked example: three questions, three routes

The same `carts` container, keyed `/tenantId` then `/userId`, with merchant 40017's store spread over, say, 8 of 30 physical partitions (illustrative):

| Request | What it names | Partitions visited |
|---|---|---|
| Shopper u-81233's cart in store-40017 | `tenantId` and `userId` | 1, a point read |
| All abandoned carts in store-40017 | `tenantId` only | 8, only that store's |
| Every cart for u-81233 in every store | `userId` only | All 30 |

The middle row is the one a synthetic key can't give you. The last row is why the support tool that searches a shopper across stores was moved to an index fed by the change feed.

> **Boundary check:** hierarchical keys lift the per-**tenant** ceiling, not the per-**pair** one: one shopper's cart and session in one store still share 20 GB and one physical partition. And the levels are fixed at creation, so a wrong order means a new container.

> **Aha!** Hierarchical keys are the multi-tenant answer to the dilemma "partition by tenant for locality, but one tenant is huge". Before they existed, the only answer was a synthetic key with a bucket. Now the hierarchy gives you tenant-level routing without the 20 GB tenant ceiling.

### Changing a partition key

**In plain English:** you can now ask Cosmos DB to copy a container into a new one with a different key, but your code, your cutover and your way back are still your job.

**The everyday analogy:** re-filing a whole archive from "by department" to "by client" while the office stays open. A removals firm can carry the boxes, but only you can update every form that says "ask Sales for the file". Where the analogy breaks: an archive has no new letters arriving during the move. A container does, which is why the copy needs a catch-up phase.

For years, the honest answer to "we picked the wrong partition key" was "create a new container and migrate the data yourself". **Changing partition keys is now GA** (announced 2026-06-02). That's a big quality-of-life change, but read what it actually does.

Under the hood, changing the key is still a **data copy**: Cosmos DB copies the items into a new container with the new key, and you move your application to the new container. Microsoft's tooling runs the copy for you. What it can't do for you:

- **Change your code.** Every point read, query and `TransactionalBatch` that names the old key must name the new one, and every writer must populate the new key property on every item.
- **Make the cutover free.** You need a plan for writes that arrive during the copy, a moment to switch readers and writers, and a way back. Check the current docs for how the feature handles writes during the copy, how long it takes for your size, and what RUs the copy consumes from your throughput.
- **Fix a bad access pattern.** A new key with the same client-side joins is still forty requests a page.

The general shape of a key change, with or without the managed feature, is the same expand-and-contract dance you'll see for schema changes in [Chapter 9](#db-schema-migrations):

```mermaid
stateDiagram-v2
  [*] --> Planned
  Planned --> Copying: start copy to new container with new key
  Copying --> CatchingUp: bulk copy done, apply changes from change feed
  CatchingUp --> DualRead: lag near zero, readers try new then old
  DualRead --> CutOver: writers switch to new container
  CutOver --> Verified: counts, checksums and RU per page match budget
  Verified --> Retired: old container kept read-only, then deleted
  CutOver --> RolledBack: errors or RU budget blown
  RolledBack --> CatchingUp: fix and retry
  Retired --> [*]
```

*Changing a partition key is a migration, not a setting. The managed feature runs the copy; you still own the cutover and the rollback.*

ShopScale used this path for the `catalog` container, whose key moved from `/merchantId` to `/productId` (Chapter 8 explains why). For `carts`, the team needed a hierarchical key, which can only be set at creation, and a completely different item shape, so they built a new container and migrated through the change feed.

> **Boundary check:** the managed feature changes where items live; it doesn't change their shape or your access patterns. A key change is the right fix for "wrong key, right model". For "wrong model", as with `carts`, you're doing a redesign and migration anyway.

**Edge cases and exceptions:**

- **`id` collisions under the new key.** `id` is unique only within a logical partition. Two items that shared an `id` under different old keys collide if the new key puts them together. Check for duplicate `(newKey, id)` pairs before you copy.
- **Items missing the new key property** all land in the "no value" partition in the new container. Backfill the property on every item first, at low priority.
- **The copy spends your RUs.** Run it with background traffic at low priority, and not in a sale week.

### Throughput modes: manual, autoscale and serverless

You buy throughput in one of three ways. They differ in how you pay and in what happens at a spike.

**The everyday analogy:** a fixed-rent office (manual), a serviced office that bills each month for the most desks you used that hour (autoscale), and a café table you pay for by the coffee (serverless). Where the analogy breaks: none of the three changes how many people fit at one desk. That's the per-partition ceiling, and it's the same in every mode.

| Mode | How it works | Good for | Watch out for |
|---|---|---|---|
| **Manual (standard) provisioned** | You set fixed RU/s on a database or container; you pay for it every hour whether used or not | Steady, predictable load near the provisioned level | Paying for the peak all day; 429s the moment you exceed it |
| **Autoscale provisioned** | You set a maximum RU/s; Cosmos DB scales between a floor and that maximum based on use, and bills on the highest level reached in each hour | Spiky or daily-cycle traffic, flash sales | The floor and billing rules; check the current docs for the exact floor ratio and price per RU/s |
| **Serverless** | No provisioned RU/s; you pay per RU consumed | Dev, test, low or bursty traffic with long idle periods | Per-container and per-account limits on throughput and storage (check the current docs); **no burst capacity and no priority-based execution** |

Two refinements:

- **Dynamic scaling** (GA 2024-09-25) lets autoscale scale **per region and per physical partition** independently, so one hot partition in one region no longer drags every partition in every region up to its level. For a skewed but legitimate workload, this can cut an autoscale bill sharply.
- **Shared database throughput** lets several containers share one pool of RU/s. It suits many small, quiet containers. It's a poor fit when one container is hot, because the shared pool is still divided across physical partitions.

At ShopScale, twelve containers each held **manual** throughput sized for their own worst hour. The busiest hour for `reviews` (Sunday evening) never coincided with the busiest hour for `carts` (flash sales), but ShopScale paid for both peaks all week. That's finding 4, and it's most of the $25,000.

#### Worked example: the cart container's day in RU/s-hours

Compare the modes in RU/s-hours, the unit the bill multiplies, for an illustrative sale day on `carts`: 40,000 RU/s needed for 2 hours, about 8,000 RU/s for the other 22.

| Mode | How the day is billed | RU/s-hours |
|---|---|---|
| Manual, sized for the peak | 40,000 for all 24 hours | 960,000 |
| Autoscale, maximum 40,000 | 40,000 for 2 hours plus 8,000 for 22 hours | 256,000 |

Autoscale's rate per RU/s is higher than manual's (check the current price sheet), so the two rows aren't the same money. But the gap here is nearly four to one, and no plausible premium closes it. Run the same sum for a container that sits at 35,000 all day and manual wins. The deciding number is the **average-to-peak** ratio.

> **Interview tip:** "autoscale is always cheaper" is wrong. If a container runs flat near its maximum all day, manual throughput (possibly with reserved capacity) can be cheaper. Autoscale wins when average use is well below peak. Measure the ratio before you choose.

> **Boundary check:** autoscale reacts within seconds, but only between its floor and the maximum you set. Above the maximum you get 429s exactly as with manual throughput, and raising the maximum past what the current partitions can serve starts a split that isn't instant.

**Edge cases and exceptions:**

- **Autoscale's maximum sets its floor.** The floor is a fixed fraction of the maximum (check the current docs for the ratio), so a huge maximum "just in case" raises what you pay in every quiet hour.
- **Shared database throughput hides a noisy neighbour.** One hot container in a shared pool takes RU/s from the quiet ones. Give hot containers dedicated throughput.

> **Mini-challenge:** `orders-view` is rebuilt from the change feed after each deploy: four hours at full speed, then quiet reads for the rest of the week. Manual, autoscale or serverless?
>
> <details><summary>Answer</summary>
>
> Autoscale, with the rebuild at low priority. Its average is far below its peak, which rules out manual; and shoppers read it all day with an SLO, which needs priority-based execution and burst capacity that serverless doesn't offer.
>
> </details>

### Burst capacity

**Burst capacity** (GA 2023-05-23) lets a physical partition that has been running below its share save up some of the unused capacity and spend it later in a short burst above its share. It's like a mobile plan that rolls over unused minutes, but only for a few minutes.

Where the analogy breaks: a phone contract guarantees the rolled-over minutes. Burst capacity depends on spare capacity on the underlying servers, so it may not be there when you need it.

What the fact base says:

- It works with **provisioned throughput only**, not serverless.
- There's **no charge** for it.
- It's **not guaranteed**: it depends on spare capacity being available, so you can't plan capacity around it.

Microsoft's docs describe how much a partition can accumulate and how fast it can spend it; check the current docs for those numbers rather than designing to them. Burst capacity smooths a five-second spike at the start of a flash sale. It does nothing for a two-hour sale on one logical partition, and it can never lift a single logical partition past what its physical partition can serve.

> **Boundary check:** burst capacity is for seconds-long spikes on partitions that were quiet just before. A partition that's busy all evening has nothing saved up, so it gets no burst at all.

### Priority-based execution

**Priority-based execution** (GA, announced 2025-11-18) lets you tag each request as **high** or **low** priority. When a partition is short of RUs, Cosmos DB **throttles low-priority requests first**, so high-priority work keeps succeeding. It isn't supported on serverless accounts.

The analogy is a hospital triage desk. When the waiting room is full, the walk-in with a sprained wrist waits so the ambulance doesn't.

Where the analogy breaks: triage doesn't send the sprained wrist home. Low-priority requests get 429s and must retry later, so a background job needs backoff and a deadline, or it can be starved for the whole sale.

At ShopScale, the obvious low-priority work is:

- the nightly re-pricing job that rewrites thousands of `catalog` items;
- the cart-abandonment scanner;
- analytics exports and backfills;
- the copy traffic during a partition key change.

The high-priority work is anything a shopper is waiting for: cart reads and writes, the product page and checkout. With priorities set, a re-pricing job that collides with a flash sale gets 429s and backs off, instead of stealing RUs from shoppers.

Priority is a **tie-breaker under pressure, not extra capacity**. If high-priority traffic alone exceeds a partition's share, it still gets 429s.

#### Worked example: the re-pricing job meets the sale

At 19:45 on the next sale night, the nightly re-pricing job starts early by mistake and begins patching `catalog` items at low priority. On the physical partition holding the headphones' product items, shoppers' product-page reads need most of the partition's share:

| Minute | Shopper reads, high | Re-pricing patches, low | What happens |
|---|---|---|---|
| 19:45 | 7,500 RU/s | 4,000 RU/s asked | Patches throttled first; shoppers unaffected |
| 19:50 | 9,800 RU/s | 4,000 RU/s asked | Most patches get 429s and back off |
| 21:30 | 2,000 RU/s | 4,000 RU/s asked | The sale ends; the job catches up |

Without priority, the same collision would have spread 429s across both, and shoppers would have felt it. The job finished at 23:10 instead of 22:00, and nobody minded.

**Edge cases and exceptions:**

- **The default priority decides untagged traffic.** If the account default is low, every service that forgot to set a level is now second-class. ShopScale set the default to high and tagged jobs explicitly.
- **Priority doesn't cross partitions.** A low-priority job on a cold partition runs at full speed; only requests competing for the **same** partition are ordered.

### Putting the burst levers in order

```mermaid
flowchart TD
  S["Spike arrives"] --> K{"Is the load spread<br/>across many partitions?"}
  K -->|"no, one key is hot"| FIX["Fix the key: synthetic,<br/>hierarchical or re-key"]
  K -->|"yes"| A{"Does it last<br/>seconds or hours?"}
  A -->|"seconds"| BC["Burst capacity absorbs it,<br/>not guaranteed"]
  A -->|"hours"| AS["Autoscale with dynamic scaling,<br/>or raise RU/s ahead of a known sale"]
  BC --> P["Priority-based execution:<br/>background jobs low, shoppers high"]
  AS --> P
  FIX --> P
  P --> R["SDK retries the remaining 429s<br/>with backoff"]
```

*The order matters. No amount of burst, autoscale or priority fixes a single hot logical partition.*

> **Mini-challenge:** three alerts on three nights. (a) All 30 partition ranges at 95% for two hours during a television advert. (b) One range at 100% for 40 minutes while the other 29 sit at 20%. (c) Five ranges spike to 100% for ten seconds at 20:00 sharp, then drop to 30%. Which lever for each?
>
> <details><summary>Answer</summary>
>
> (a) Genuinely short of throughput, spread evenly: autoscale's maximum, set ahead of the advert. (b) A hot key: fix the key (bucket, hierarchy or re-key); more RU/s won't reach it. (c) A short, spread spike after quiet minutes: burst capacity and SDK retries absorb it, with background jobs at low priority.
>
> </details>

### 429s are a signal, not a failure

**The everyday analogy:** a busy restaurant saying "two minutes for a table". That's a well-run restaurant at capacity, not a failing one. It becomes a problem when every guest is told "two minutes" for an hour, or when guests start queueing at the door twice.

A small, steady rate of 429s on a busy container is normal, even healthy: it means you're using what you pay for. The SDK retries throttled requests automatically, honouring `x-ms-retry-after-ms`, up to `MaxRetryAttemptsOnRateLimitedRequests` and `MaxRetryWaitTimeOnRateLimitedRequests`. The shopper sees a slightly slower response, not an error.

429s become a problem when:

- they're **concentrated on one partition key range** (a hot partition);
- the SDK's retries are **exhausted**, so the application sees `CosmosException` with status 429;
- **latency** climbs past your SLO because every request waits for retries;
- a **retry storm** forms: application-level retries on top of SDK retries multiply the load.

That's why the right alert isn't "any 429". It's "Normalized RU Consumption above 90% on any partition key range for 5 minutes" together with "client-visible 429s after retries". You'll build both in the scripts section.

> **Boundary check:** SDK retries hide throttling only up to their limits. Every retry adds latency, so a container that's "fine because the SDK retries" can still break a 300 ms SLO. Watch p99 latency alongside client-visible 429s.

**Edge cases and exceptions:**

- **Retries multiply.** The SDK's 9 retries inside an application loop of 3 is up to 30 attempts per page under pressure. Keep one retry layer, as the [double-retry audit](#dp-resilience/h-double-retries-the-multiplication-audit) explains.
- **Writes after a timeout.** A write that timed out may have succeeded. Retrying a `CreateItemAsync` can then fail with 409 Conflict; use upserts or idempotency keys for writes you retry.

> **Mini-challenge:** after the redesign, the cart page shows a steady 0.5% of requests throttled at peak, all retried successfully by the SDK, p99 at 140 ms against a 300 ms target. Rukmini asks whether to raise the autoscale maximum. What do you tell her?
>
> <details><summary>Answer</summary>
>
> Not yet. A small rate of retried 429s with p99 well inside the SLO means you're using what you pay for. Raise the maximum when client-visible 429s appear, p99 approaches the target, or Normalized RU Consumption sits near 100% across many ranges for long stretches.
>
> </details>

### The redesign: from twelve containers to three

With the mechanics in hand, here's what you and Jyoti's team designed. Chapter 8 goes deep on modelling and consistency; this is the partitioning view.

| Container | Partition key | What lives in it | Hot path |
|---|---|---|---|
| `catalog` | `/productId` | Product, its variants, its current price and stock snapshot, all as one item or a few items sharing the key | Product page: point read |
| `carts` | Hierarchical `/tenantId` then `/userId` | The shopper's cart (lines embedded), session and saved-for-later items, distinguished by a `type` property | Cart page: point read or one single-partition query |
| `orders-view` | Synthetic `/pk` | Read-optimised order history for shoppers and merchants, built from order events (Chapter 8) | "My orders": single-partition query |

```mermaid
flowchart LR
  subgraph before["Before: 12 containers, /merchantId everywhere"]
    B1["merchants, products, variants,<br/>prices, inventory, categories"]
    B2["reviews, promotions"]
    B3["carts, cartLines,<br/>wishlists, sessions"]
  end
  subgraph after["After: 3 containers in Azure Cosmos DB"]
    A1["catalog<br/>/productId"]
    A2["carts<br/>/tenantId then /userId"]
    A3["orders-view<br/>synthetic /pk"]
  end
  B1 --> A1
  B2 --> A1
  B3 --> A2
  OE["Order events from<br/>Azure SQL Database"] --> A3
```

*Data read together is stored together. Categories, reviews and promotions moved into `catalog` as other item types or were served from a cache; Chapter 8 covers the item shapes.*

The cart page after the redesign:

1. `ReadItemAsync("cart", new PartitionKeyBuilder().Add(tenantId).Add(userId).Build())`: about 2 to 4 RU for a typical cart with embedded lines, illustrative.
2. `ReadManyItemsAsync` for the 8 products in the cart from `catalog`, each with `productId` as both `id` and key: roughly 8 to 12 RU, illustrative.
3. Promotions come from an in-memory cache refreshed by the `catalog` change feed.

That's **about 15 RU per cart page instead of about 400**, two round trips instead of forty, and no fan-out at all.

The new estimate for the bill, illustrative: three containers on **autoscale** with dynamic scaling, sized for measured peaks, and background jobs marked low priority. Narendra's forecast drops from **$25,000** to roughly **$7,000 to $9,000 a month**, before reserved capacity. The exact saving depends on the regions and the price sheet; the order of magnitude came from the RUs per page, not from discounts.

> **Boundary check:** the new design is cheap because the hot paths **name their keys**. The day a new feature needs "all carts containing product X", it fans out across every shopper's partition; that question belongs in an index or a change-feed projection, not in `carts`.

```mermaid
gantt
  title Remediation waves from the review, days are illustrative
  dateFormat YYYY-MM-DD
  axisFormat Day %j
  section Stop the bleeding
  Point reads instead of id queries        :a1, 2026-01-01, 5d
  Per-partition alerts and KQL workbook    :a2, 2026-01-01, 4d
  Background jobs set to low priority      :a3, after a2, 3d
  section Redesign
  Model carts with hierarchical key        :b1, 2026-01-08, 10d
  Migrate carts through change feed        :b2, after b1, 7d
  Re-key catalog to productId              :b3, 2026-01-15, 10d
  section Right-size
  Move to autoscale with dynamic scaling   :c1, after b2, 4d
  Drop the 9 retired containers            :c2, after c1, 3d
```

## Boundaries, trade-offs and anti-patterns

### When to use it

Cosmos DB for NoSQL, partitioned well, is an excellent fit when:

- **Access is by key, at very high scale.** Carts, sessions, user profiles, device state, product pages. Most requests know the key and want one item or a handful.
- **You need predictable single-digit-millisecond reads and writes worldwide**, with replication to several regions handled by the platform.
- **The data for one request fits in one logical partition**: one user's cart, one product's details, one device's last hour.
- **Load is spiky but spreadable.** Flash sales, launches and daily cycles suit autoscale, as long as the spike spreads over many keys.
- **The schema varies by item.** Product attributes differ wildly between headphones and sofas; JSON with schema-agnostic indexing handles that naturally.
- **You want change events for free.** The change feed turns every write into a stream for projections, caches and search indexes (Chapter 8).

### When NOT to use it

Pick something else, or put Cosmos DB beside something else, when:

- **You need ad-hoc relational queries and joins across entities.** Reporting, finance and "slice the data any way" belong in Azure SQL, PostgreSQL or an analytical store. ShopScale keeps orders and checkout in Azure SQL Database and the ledger in PostgreSQL for exactly this reason.
- **You need multi-entity ACID transactions that cross partition keys.** Cosmos DB transactions stop at the logical partition boundary. Moving money between two accounts with different keys needs a saga or a different engine.
- **Your hot path can't name a key.** If the main query is "find items matching these five optional filters", you'll fan out on every request. Use a search index, or rethink the access pattern.
- **One key value is inherently huge and inherently hot**, and you can't bucket it or add a level. A single global counter is the classic example.
- **Data is small and traffic is low.** A few GB with modest traffic is often simpler and cheaper in Azure SQL or PostgreSQL, unless you need global distribution.

### Hard boundaries and costs

These are the limits and prices you design around:

| Boundary | Value or behaviour | Consequence |
|---|---|---|
| Logical partition storage | 20 GB | Writes to that key fail when full; no automatic split |
| Logical partition throughput | effectively 10,000 RU/s | One key can never go faster, whatever you provision |
| Physical partition | 10,000 RU/s and 50 GB | Provisioned RU/s is divided evenly across them |
| Hierarchical keys | Up to 3 levels, set at container creation | Choose at design time; changing means a new container or a key change |
| Changing a partition key | GA since 2026-06-02, but a data copy | Needs code changes, a cutover and a rollback plan |
| Transactions | One logical partition | Cross-key consistency needs sagas or idempotent projections |
| `id` uniqueness | Per logical partition | The real primary key is the key plus `id` |
| Cross-partition queries | Cost grows with partition count | A query that's fine at 3 partitions hurts at 60 |
| Burst capacity | Provisioned only, free, not guaranteed | Never size capacity around it |
| Priority-based execution | Not on serverless | Background-versus-shopper protection needs provisioned throughput |
| Item size | Capped (check the current docs for the maximum) | Unbounded arrays inside an item are a time bomb |

The anti-patterns that cost ShopScale the most, and their fixes:

1. **One container per entity.** Fix: one container per access pattern family, with a `type` discriminator (Chapter 8).
2. **Partition key by ownership** (`/merchantId`) **instead of by access** (`/userId`). Fix: apply the three tests to the hottest requests.
3. **Lookups by `id` without the key.** Fix: point reads with the key; `ReadManyItemsAsync` for batches.
4. **Raising RU/s to fix 429s.** Fix: look at per-partition consumption first. If one range is at 100% and the rest are idle, more RU/s mostly buys idle capacity.
5. **A low-cardinality first level that's also the only level.** Fix: hierarchical keys.
6. **Unbounded logical partitions.** Fix: bucket by time or add a level, before the biggest value nears 20 GB.
7. **Application retries on top of SDK retries.** Fix: let the SDK retry 429s, add a circuit breaker above it, and don't retry the whole page.

> **Mini-challenge:** Kamala asks whether the payments ledger should move from PostgreSQL to Cosmos DB "for scale". Each payment debits one account and credits another, and finance runs ad-hoc reports daily. Use the lists above to answer.
>
> <details><summary>Answer</summary>
>
> No. Both "when NOT to use it" points apply: the debit and credit usually have different account keys, so the transfer needs a transaction across logical partitions, which Cosmos DB doesn't offer; and ad-hoc reporting wants joins. Keep the ledger relational, and feed any high-scale read views from it.
>
> </details>

```mermaid
quadrantChart
  title Fixes for a hot partition, effort vs lasting impact
  x-axis Low effort --> High effort
  y-axis Short-term relief --> Lasting fix
  quadrant-1 Plan these
  quadrant-2 Do these first
  quadrant-3 Stopgaps only
  quadrant-4 Avoid as a first move
  Point reads instead of id queries: [0.20, 0.70]
  Low priority for background jobs: [0.15, 0.45]
  Burst capacity: [0.05, 0.12]
  Raise RU per second: [0.10, 0.20]
  Synthetic bucket key: [0.60, 0.80]
  Hierarchical key in new container: [0.75, 0.92]
  Managed partition key change: [0.55, 0.85]
  Autoscale with dynamic scaling: [0.25, 0.50]
```

## Cross-engine comparison

Every engine in ShopScale's estate partitions data somehow. What differs is who chooses the key, what a partition costs, and what happens when one gets hot.

**In plain English:** in SQL Server and PostgreSQL, partitioning is something you add to a working table to manage it. In Cosmos DB, it's how the database works at all, so the key is a design decision from day one.

| Concern | Azure SQL Database and SQL Server | Azure Database for PostgreSQL flexible server | Azure Cosmos DB for NoSQL |
|---|---|---|---|
| **Unit of partitioning** | Table partitions on one server, by a partition function (usually range); sharding across databases is DIY or via elastic database tools | Declarative partitions (range, list, hash) on one server; elastic clusters (managed Citus) distribute tables by a distribution column across nodes | Logical partitions by partition key, packed onto physical partitions automatically |
| **Main purpose of partitioning** | Manageability: switching, archiving, partition elimination | Manageability and pruning on one node; scale-out with elastic clusters | Scale-out of storage and throughput; it's how the engine works at all |
| **Who places data** | You, via the partition function | You, via partition bounds; Citus hashes the distribution column | Cosmos DB hashes your key; you never see physical placement |
| **Per-partition ceiling** | None of its own; the server's CPU, log rate and IO are the ceiling | None of its own on one node; per-node limits in a cluster | 20 GB and about 10,000 RU/s per logical partition; 50 GB and 10,000 RU/s per physical partition |
| **Cost unit** | DTU or vCore (vCore recommended), plus storage | vCores and memory tier, plus storage | RU/s (manual or autoscale) or RUs consumed (serverless), plus storage |
| **Hot-spot symptom** | Last-page insert contention (`PAGELATCH_EX` on an ever-increasing key), log write limits | Lock contention on a hot row, one Citus worker much busier than the rest | 429s on one partition key range while the container average looks low |
| **Hot-spot fixes** | Better clustering key, `OPTIMIZE_FOR_SEQUENTIAL_KEY`, hash-bucketed keys (Chapter 1) | Better distribution column, co-location, tenant isolation to its own node | Synthetic or hierarchical key, re-key, priority, autoscale per partition |
| **Cross-partition query** | Normal; the optimiser eliminates partitions if the predicate allows | Normal on one node; distributed planner fans out in Citus | Allowed but priced per partition visited |
| **Transactions** | Full ACID across any tables in the database | Full ACID; distributed transactions in Citus with caveats | ACID within one logical partition only |
| **Changing the key** | Rebuild the table on a new partition scheme, online options vary | Re-create partitions or redistribute; Citus can rebalance shards online | Managed partition key change (GA), still a copy |

The deep difference is philosophical. In Azure SQL and PostgreSQL, partitioning is an **optimisation you add** to a table that already works. A bad partition scheme makes some queries slower. In Cosmos DB, partitioning is **the architecture**. A bad partition key caps your throughput, caps your storage and multiplies your bill, and no index fixes it.

For comparison, here's what "partition the cart table by user" looks like in each engine. In Azure SQL you'd normally not partition a cart table at all; an index on `UserId` is enough for one server. If you did, it would be a hash-bucketed range scheme:

```sql
-- Azure SQL Database: hash-bucket UserId into 16 partitions (illustrative)
CREATE PARTITION FUNCTION pfCartBucket (tinyint)
    AS RANGE LEFT FOR VALUES (0,1,2,3,4,5,6,7,8,9,10,11,12,13,14);
CREATE PARTITION SCHEME psCartBucket
    AS PARTITION pfCartBucket ALL TO ([PRIMARY]);

CREATE TABLE dbo.Carts
(
    CartId     uniqueidentifier NOT NULL,
    UserId     bigint           NOT NULL,
    Bucket     AS CAST(ABS(UserId % 16) AS tinyint) PERSISTED NOT NULL,
    UpdatedAt  datetime2(3)     NOT NULL,
    CONSTRAINT PK_Carts PRIMARY KEY CLUSTERED (Bucket, UserId, CartId)
) ON psCartBucket (Bucket);
```

In PostgreSQL, the native syntax is simpler, and an elastic cluster distributes by a column across nodes:

```sql
-- PostgreSQL: hash partitioning on one server
CREATE TABLE carts (
    cart_id    uuid        NOT NULL DEFAULT uuidv7(),
    user_id    bigint      NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    lines      jsonb       NOT NULL,
    PRIMARY KEY (user_id, cart_id)
) PARTITION BY HASH (user_id);

CREATE TABLE carts_p0 PARTITION OF carts FOR VALUES WITH (MODULUS 4, REMAINDER 0);
-- ... carts_p1 to carts_p3

-- Elastic cluster (managed Citus): distribute across worker nodes instead
-- SELECT create_distributed_table('carts', 'user_id');
```

In Cosmos DB, the partition key **is** the design. There's no `CREATE TABLE`, only the container's key paths and the item shape, shown in the next section. For the PostgreSQL side in depth, see [Chapter 6](#db-postgres-scale); for SQL Server's page and clustering-key mechanics, see [Chapter 1](#db-storage-internals) and [Chapter 2](#db-indexing).

> 🔗 **Deep dive:** where each engine fits in a polyglot estate is covered in [Which Azure service for which model](#sd-storage-engines/h-which-azure-service-for-which-model) and in the Services track's [Polyglot persistence: the right store for each job](#services-data/h-polyglot-persistence-the-right-store-for-each-job). The Services track also has a short, decision-level view of [designing the Cosmos DB partition key](#services-data/h-designing-the-cosmos-db-partition-key-the-decision-you-can-t-easily-undo).

## Scripts and Azure tuning

### 1. Item shapes: before and after

Before, one cart was spread over a header in `carts` and one item per line in `cartLines`, all keyed by merchant:

```json
{
  "id": "c-5f2a9",
  "merchantId": "40017",
  "userId": "u-81233",
  "status": "open",
  "createdAt": "2026-06-05T19:31:07Z"
}
```

```json
{
  "id": "cl-77c10",
  "merchantId": "40017",
  "cartId": "c-5f2a9",
  "variantId": "v-hp900-blk",
  "qty": 1
}
```

After, the cart is one item in `carts`, keyed hierarchically by storefront and shopper, with the lines embedded and just enough product data copied in to render the page:

```json
{
  "id": "cart",
  "type": "cart",
  "tenantId": "store-40017",
  "userId": "u-81233",
  "status": "open",
  "lines": [
    {
      "productId": "p-hp900",
      "variantId": "v-hp900-blk",
      "name": "HP900 wireless headphones, black",
      "unitPrice": 129.00,
      "currency": "USD",
      "qty": 1
    }
  ],
  "lineCount": 1,
  "updatedAt": "2026-06-05T19:31:07Z",
  "ttl": 2592000
}
```

Notes on the shape:

- `id` is the constant `"cart"`, because a shopper has one open cart per storefront and the key already identifies the shopper. The point read is `("cart", [tenantId, userId])`.
- `type` lets sessions and saved items live in the same logical partition (Chapter 8).
- `ttl` (in seconds, here 30 days) lets Cosmos DB expire abandoned carts for free, without a delete job. Time-to-live needs `defaultTimeToLive` set on the container (use `-1` to enable per-item TTL with no default).
- Copied product data (`name`, `unitPrice`) is a deliberate denormalisation; Chapter 8 covers how the change feed keeps it honest.

### 2. The client: one per process, direct mode, preferred regions

```csharp
using Azure.Identity;
using Microsoft.Azure.Cosmos;

// One CosmosClient per process, as a singleton. Never per request.
var credential = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(builder.Configuration["Identity:ClientId"]));

var cosmos = new CosmosClient(
    accountEndpoint: builder.Configuration["Cosmos:Endpoint"],
    tokenCredential: credential,
    new CosmosClientOptions
    {
        ApplicationName = "shopscale-carts",
        ConnectionMode = ConnectionMode.Direct,
        ApplicationPreferredRegions = new List<string> { "Central India", "Southeast Asia" },
        // Let the SDK own 429 retries. Tune, don't disable.
        MaxRetryAttemptsOnRateLimitedRequests = 9,
        MaxRetryWaitTimeOnRateLimitedRequests = TimeSpan.FromSeconds(20),
        SerializerOptions = new CosmosSerializationOptions
        {
            PropertyNamingPolicy = CosmosPropertyNamingPolicy.CamelCase
        }
    });

builder.Services.AddSingleton(cosmos);
```

Managed identity with keys turned off is covered in the Security track's [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings). The regions are illustrative.

### 3. Create the containers: hierarchical, synthetic and autoscale

```csharp
Database db = await cosmos.CreateDatabaseIfNotExistsAsync("shop");

// carts: hierarchical key, set at creation and never changeable in place.
var cartsProps = new ContainerProperties(
    id: "carts",
    partitionKeyPaths: new List<string> { "/tenantId", "/userId" })
{
    DefaultTimeToLive = -1   // per-item ttl enabled, no default
};
await db.CreateContainerIfNotExistsAsync(
    cartsProps,
    ThroughputProperties.CreateAutoscaleThroughput(autoscaleMaxThroughput: 40000));

// catalog: one product per logical partition.
await db.CreateContainerIfNotExistsAsync(
    new ContainerProperties("catalog", partitionKeyPath: "/productId"),
    ThroughputProperties.CreateAutoscaleThroughput(20000));

// orders-view: synthetic key, built by the projector (Chapter 8).
await db.CreateContainerIfNotExistsAsync(
    new ContainerProperties("orders-view", partitionKeyPath: "/pk"),
    ThroughputProperties.CreateAutoscaleThroughput(10000));
```

The RU/s figures are illustrative. In production, create containers with Bicep or Terraform rather than from application code, so that the application's identity needs only data-plane roles.

### 4. The hot path: point reads and ReadMany

```csharp
public sealed class CartReader(CosmosClient cosmos, ILogger<CartReader> log)
{
    private readonly Container _carts = cosmos.GetContainer("shop", "carts");
    private readonly Container _catalog = cosmos.GetContainer("shop", "catalog");

    public async Task<CartPage> GetCartPageAsync(string tenantId, string userId, CancellationToken ct)
    {
        PartitionKey pk = new PartitionKeyBuilder().Add(tenantId).Add(userId).Build();

        ItemResponse<Cart> cart;
        try
        {
            cart = await _carts.ReadItemAsync<Cart>("cart", pk, cancellationToken: ct);
        }
        catch (CosmosException ex) when (ex.StatusCode == System.Net.HttpStatusCode.NotFound)
        {
            return CartPage.Empty;   // a 404 point read is cheap: no fan-out
        }

        // One ReadMany for every product in the cart. id and key are both productId.
        var keys = cart.Resource.Lines
            .Select(l => (l.ProductId, new PartitionKey(l.ProductId)))
            .Distinct()
            .ToList();

        FeedResponse<Product> products = await _catalog.ReadManyItemsAsync<Product>(keys, cancellationToken: ct);

        double charge = cart.RequestCharge + products.RequestCharge;
        log.LogInformation("Cart page RU {Charge} for {Lines} lines", charge, cart.Resource.Lines.Count);
        if (charge > 25) log.LogWarning("Cart page over RU budget: {Diagnostics}", cart.Diagnostics);

        return CartPage.From(cart.Resource, products.Resource);
    }
}
```

The **RU budget per page** (25 RU here, illustrative) is the single most useful guardrail ShopScale added. It turns "the bill went up" into "this request is over budget, and here are its diagnostics".

### 5. A calculated synthetic key for write-hot values

Before the hierarchical `carts` container existed, the team's emergency fix for the flash-sale event stream was a bucketed key:

```csharp
public static class SyntheticKey
{
    private const int Buckets = 16;

    // Deterministic: the same cartId always lands in the same bucket,
    // so a reader that knows cartId can do a point read.
    public static string For(string merchantId, string cartId)
    {
        uint h = 2166136261;                     // FNV-1a, stable across processes
        foreach (char c in cartId) { h ^= c; h *= 16777619; }
        return $"{merchantId}-{h % Buckets:D2}";
    }

    public static IEnumerable<string> AllFor(string merchantId) =>
        Enumerable.Range(0, Buckets).Select(b => $"{merchantId}-{b:D2}");
}
```

> **Watch out!** Don't use `string.GetHashCode()` for a partition key. In .NET it's randomised per process, so two instances would put the same cart in different buckets. Use a stable hash.

### 6. Priority: shoppers high, jobs low

```csharp
// Nightly re-pricing job: give way to shoppers when partitions are busy.
await _catalog.PatchItemAsync<Product>(
    id: productId,
    partitionKey: new PartitionKey(productId),
    patchOperations: new[] { PatchOperation.Set("/price/amount", newPrice) },
    requestOptions: new PatchItemRequestOptions { PriorityLevel = PriorityLevel.Low },
    cancellationToken: ct);
```

Priority-based execution must be enabled on the account first, with a default priority level for requests that don't set one. Check the current docs for the exact property names in your SDK version.

### 7. Diagnostic logs: send them to resource-specific tables

Diagnostic settings decide what you can investigate later. Turn them on before the incident, not during it. Resource-specific mode writes each category to its own table, which is easier and cheaper to query than the legacy `AzureDiagnostics` table.

```bash
ACCOUNT_ID=$(az cosmosdb show -g rg-shop-data -n cosmos-shopscale --query id -o tsv)
WS_ID=$(az monitor log-analytics workspace show -g rg-shop-ops -n log-shopscale --query id -o tsv)

# Shape only: check the current docs for category names in your account.
az monitor diagnostic-settings create \
  --name cosmos-to-law \
  --resource "$ACCOUNT_ID" \
  --workspace "$WS_ID" \
  --export-to-resource-specific true \
  --logs '[
    {"category":"DataPlaneRequests","enabled":true},
    {"category":"PartitionKeyRUConsumption","enabled":true},
    {"category":"PartitionKeyStatistics","enabled":true},
    {"category":"QueryRuntimeStatistics","enabled":true}
  ]'
```

`DataPlaneRequests` can be large on a busy account. Consider a cheaper table plan for it and keep the partition key categories on the analytics plan; the trade-offs are covered in the [Observability and SRE track](#sre-story).

### 8. KQL: name the hot key

Column names below are **shape only; check the current docs** for the tables in your workspace.

**Top partition keys by RU in the last hour**, which is the query Gangadhar wished he'd had at 20:10:

```kusto
CDBPartitionKeyRUConsumption
| where TimeGenerated > ago(1h)
| where DatabaseName == "shop" and CollectionName == "carts"
| summarize TotalRU = sum(todouble(RequestCharge)) by PartitionKey, PartitionKeyRangeId
| top 10 by TotalRU desc
```

**Which operations and keys get throttled**, per minute:

```kusto
CDBDataPlaneRequests
| where TimeGenerated > ago(2h)
| where StatusCode == 429
| summarize Throttled = count(), RU = sum(RequestCharge) by bin(TimeGenerated, 1m), CollectionName, OperationName
| render timechart
```

**Logical partitions heading for 20 GB**:

```kusto
CDBPartitionKeyStatistics
| where TimeGenerated > ago(1d)
| summarize SizeGB = max(todouble(SizeKb)) / 1024 / 1024 by CollectionName, PartitionKey
| where SizeGB > 10
| order by SizeGB desc
```

**The most expensive query shapes**, joining runtime statistics to requests by activity id:

```kusto
CDBQueryRuntimeStatistics
| where TimeGenerated > ago(1d)
| join kind=inner (
    CDBDataPlaneRequests
    | where TimeGenerated > ago(1d)
    | project ActivityId, RequestCharge, DurationMs, CollectionName
  ) on ActivityId
| summarize Calls = count(), AvgRU = avg(RequestCharge), P95ms = percentile(DurationMs, 95)
    by CollectionName, QueryText
| extend TotalRU = Calls * AvgRU
| order by TotalRU desc
| take 20
```

Query text is obfuscated by default; check the current docs for whether and how to enable full text, and be careful: query text can contain personal data.

### 9. Metrics: Normalized RU Consumption per partition

**Normalized RU Consumption** is the metric that would have caught month 6 an hour earlier. It reports, per minute, the highest percentage of provisioned RU/s used by any partition key range (or by the one you split on). 100% means at least one partition used its whole share in at least one second of that minute.

How to read it:

- **Container chart near 100%, split by `PartitionKeyRangeId` shows one line at 100% and the rest low:** a hot partition. Fix the key.
- **All ranges high together:** you're genuinely short of throughput. Autoscale or raise RU/s.
- **Spiky 100% with few 429s:** normal for a busy autoscale container; the SDK absorbs the occasional throttle.

An alert that fires on sustained hot ranges (shape only; check the current docs for metric and dimension names):

```bash
az monitor metrics alert create \
  --name cosmos-carts-hot-partition \
  --resource-group rg-shop-ops \
  --scopes "$ACCOUNT_ID" \
  --condition "max NormalizedRUConsumption > 90 where CollectionName includes carts" \
  --window-size 5m \
  --evaluation-frequency 1m \
  --severity 2 \
  --description "A carts partition key range used over 90 percent of its RU share for 5 minutes"
```

Pair it with a second alert on **client-visible** 429s (from Application Insights dependency telemetry, after SDK retries), because that's what shoppers feel.

### 10. Throughput operations with az

```bash
# Switch an existing container from manual to autoscale.
az cosmosdb sql container throughput migrate \
  -g rg-shop-data -a cosmos-shopscale -d shop -n carts -t autoscale

# Set the autoscale maximum ahead of a known sale, then lower it after.
az cosmosdb sql container throughput update \
  -g rg-shop-data -a cosmos-shopscale -d shop -n carts --max-throughput 60000

# Shape only: account-level features. Check the current docs for flag names.
az cosmosdb update -g rg-shop-data -n cosmos-shopscale --enable-burst-capacity true
az cosmosdb update -g rg-shop-data -n cosmos-shopscale \
  --enable-priority-based-execution true --default-priority-level high
```

### 11. Measure before you design: an RU test harness

```csharp
// Run representative operations against a test container and print RU per operation.
async Task<double> Measure(Func<Task<double>> op, int runs = 20)
{
    var charges = new List<double>();
    for (int i = 0; i < runs; i++) charges.Add(await op());
    return charges.Average();
}

Console.WriteLine($"Point read cart: {await Measure(async () =>
    (await carts.ReadItemAsync<Cart>("cart", pk)).RequestCharge):F1} RU");

Console.WriteLine($"Query cart by userId, no key: {await Measure(async () =>
{
    double ru = 0;
    using var it = carts.GetItemQueryIterator<Cart>(
        new QueryDefinition("SELECT * FROM c WHERE c.userId = @u").WithParameter("@u", userId));
    while (it.HasMoreResults) ru += (await it.ReadNextAsync()).RequestCharge;
    return ru;
}):F1} RU");

Console.WriteLine($"Upsert cart: {await Measure(async () =>
    (await carts.UpsertItemAsync(cartDoc, pk)).RequestCharge):F1} RU");
```

Run it with production-sized items and the production indexing policy. Multiply each operation's RU by its expected rate per second at peak, add them up, and that's your RU/s budget. Do it per page, and store the budget next to the code.

### Production checklist

- [ ] Every container's partition key passes the three tests for its **hottest** requests, with evidence from real traffic.
- [ ] The biggest value of every key is forecast to stay well under **20 GB** for three years, or the key has a bucket or a second level.
- [ ] No single key value is forecast to need more than a fraction of **10,000 RU/s** at peak.
- [ ] Lookups by `id` use `ReadItemAsync` or `ReadManyItemsAsync` with the partition key; code review rejects `WHERE c.id = @id` without a key.
- [ ] Each hot page or API has an **RU budget**, logged per request, with diagnostics captured when it's exceeded.
- [ ] Containers are grouped by access pattern, not by entity; data read together is stored together.
- [ ] Throughput mode chosen from measured peak-to-average ratio; autoscale with dynamic scaling where traffic is spiky.
- [ ] Background jobs use **low priority**; priority-based execution is enabled on provisioned accounts.
- [ ] Burst capacity is enabled but **not counted** in capacity plans.
- [ ] Diagnostic settings send `PartitionKeyRUConsumption`, `PartitionKeyStatistics`, `DataPlaneRequests` and `QueryRuntimeStatistics` to Log Analytics in resource-specific mode.
- [ ] Alerts on **Normalized RU Consumption per partition range** and on client-visible 429s after retries.
- [ ] The SDK client is a singleton, uses direct mode and preferred regions, and owns 429 retries; no application-level retry loop on top.
- [ ] A written plan exists for changing each container's key, even if you never use it.

## War stories

> **War story:** *The 18% that was 100%.* That's ShopScale's month 6, and it's the most common Cosmos DB incident there is. The container average said 18%; one partition key range said 100%. The fix that the incident team reached for first, doubling RU/s, would have doubled the bill and fixed nothing, because merchant 40017's logical partition was already at its physical partition's ceiling. **Lesson:** never raise RU/s for 429s until you've split Normalized RU Consumption by partition key range. If one line is pinned and the rest are idle, it's a key problem.

> **War story:** *The tenant that hit 20 GB on a Sunday.* A software company partitioned a multi-tenant document store on `/tenantId`. It worked for two years. Then their largest customer imported a decade of archives over a weekend, the tenant's logical partition reached 20 GB, and every write for that customer started failing, while every other customer was fine. The emergency fix was a new container with a hierarchical key (`/tenantId`, then `/documentYear`) and a backfill through the change feed. **Lesson:** forecast your biggest key value, not your average, and add a level before the biggest customer finds the ceiling for you.

> **War story:** *The bucket count that was chosen by vibes.* A team bucketed a hot device-telemetry key into 1,000 synthetic buckets "to be safe". Writes were beautifully spread. But the dashboard's "last hour for this device type" query now did 1,000 single-partition queries per refresh, and the dashboard alone burned more RUs than the ingestion. They re-keyed to 32 buckets, calculated from the measured peak write rate. **Lesson:** the bucket count is a trade between write spread and read fan-out. Calculate it from your peak, with headroom, and no more.

## Interview corner

**Q1. A Cosmos DB container is provisioned at 60,000 RU/s and shows 18% average use, but the app gets 429s. What's happening and what do you do?**

Throughput is divided evenly across physical partitions, and a logical partition lives on one physical partition, so one hot key value can exhaust its partition's share (at most 10,000 RU/s) while the others sit idle. I'd confirm with Normalized RU Consumption split by `PartitionKeyRangeId`, then use `CDBPartitionKeyRUConsumption` in KQL to name the key. Short term: point reads instead of fan-out queries, low priority for background jobs, and let the SDK retry. Long term: fix the key, with a synthetic bucket, a hierarchical key or a managed key change. Raising RU/s is the last resort, because it mostly buys idle capacity on the cold partitions. More in [Tier 2](#db-interview-tier2).

**Q2. What makes a good partition key?**

High cardinality, an even spread of writes and storage at peak (not just on average), and the hottest queries naming it so they become point reads or single-partition queries. Plus two practical checks: the biggest value stays well under 20 GB for years, and the key is immutable for an item. When no natural property passes all of that, I build a synthetic key or use hierarchical keys. More in [Tier 1](#db-interview-tier1).

**Q3. Explain RU costs for a point read, a query and a write.**

A point read of a 1 KB item by `id` and partition key is the documented baseline of about 1 RU. A query costs a few RUs minimum even for one result, because the query engine runs, and a cross-partition query pays that minimum on every physical partition it visits. A write costs several times a read, because it updates the item, every indexed path and every replica; trimming the indexing policy cuts it. I'd measure exact numbers with `RequestCharge` on production-sized items. More in [Tier 1](#db-interview-tier1).

**Q4. When would you use hierarchical partition keys instead of a synthetic key?**

When the natural first-level key is something queries name often but that can be huge or hot, typically a tenant. Hierarchical keys route prefix queries to only that tenant's partitions and apply the 20 GB limit to the full path, so a big tenant can span many physical partitions. A synthetic bucket gets similar write spread, but every read by tenant must fan out over all buckets. Hierarchical keys must be chosen at container creation, so for an existing container it's a migration. More in [Tier 2](#db-interview-tier2).

**Q5. Your partition key is wrong and the container holds 4 TB. Walk me through fixing it.**

Changing partition keys is GA, so I'd use the managed copy, but I'd treat it as a migration: model and measure the new key on a sample first, change every reader and writer to populate and use the new key, run the copy with its traffic at low priority, catch up through the change feed, verify counts and RU budgets, switch writers, keep the old container read-only for rollback, then retire it. Zero-downtime migration mechanics are in [Tier 3](#db-interview-tier3) and [Chapter 9](#db-schema-migrations).

## Check your understanding

1. A container has 80,000 RU/s and 8 physical partitions. What's the most one partition key value can ever use?

<details><summary>Answer</summary>

10,000 RU/s: its physical partition's share, and the per-partition maximum anyway.

</details>

2. Why can raising RU/s and lowering it again make a hot key worse?

<details><summary>Answer</summary>

Raising it can split physical partitions; lowering it doesn't merge them back. The same RU/s is then divided across more partitions, so each partition's share, and the hot key's ceiling, drops.

</details>

3. A point read for an existing item returns 404. Name the two most likely causes.

<details><summary>Answer</summary>

The wrong partition key value (including a number instead of a string, or a different case), or the wrong `id`. The item's identity is the pair.

</details>

4. Merchant 40017 peaks at 30,000 RU/s of writes and the merchant dashboard reads "all its carts" every minute. Synthetic bucket key or hierarchical key?

<details><summary>Answer</summary>

Hierarchical, if you can create a new container: the store's carts spread across partitions without a 20 GB tenant cap, and the dashboard's prefix query goes only to that store's partitions. A bucket key would spread the writes too, but every dashboard refresh would fan out over all buckets.

</details>

5. The SDK is retrying 429s and the application wraps each page in a 3-attempt retry loop. What's the risk?

<details><summary>Answer</summary>

Multiplied attempts under pressure, which adds load exactly when the partition is short of RUs. Keep the SDK's retries, remove the outer loop, and add a circuit breaker.

</details>

## Key takeaways

1. **A Request Unit is a normalised unit of work.** About 1 RU for a 1 KB point read; queries, writes and fan-out cost more. Measure with `RequestCharge`.
2. **RU/s is enforced per physical partition per second.** The container average hides hot partitions.
3. **A logical partition is capped at 20 GB and about 10,000 RU/s.** No amount of provisioning lifts that.
4. **Choose the key by access, not ownership.** High cardinality, even writes and storage, and hot queries that name it.
5. **Synthetic keys and hierarchical keys** fix keys that fail one of the tests. Calculate bucket counts; choose hierarchies at creation.
6. **Changing a partition key is GA, but it's still a migration.** Plan the code, the cutover and the rollback.
7. **Burst capacity, priority-based execution and autoscale soften spikes.** They never fix a bad key.
8. **Diagnose with Normalized RU Consumption per partition range and KQL over diagnostic logs**, and give every hot page an RU budget.

Next, [Chapter 8](#db-cosmos-modeling) takes the three new containers and goes deep on item modelling, the change feed, indexing policy and consistency levels. The vocabulary is in the [cheat sheet](#db-cheatsheet), and the whole story is on the [ShopScale story page](#db-story).

## Sources

- Microsoft Learn: [Partitioning and horizontal scaling in Azure Cosmos DB](https://learn.microsoft.com/azure/cosmos-db/partitioning-overview) (logical and physical partition limits)
- Microsoft Learn: [Request Units in Azure Cosmos DB](https://learn.microsoft.com/azure/cosmos-db/request-units)
- Microsoft Learn: [Hierarchical partition keys](https://learn.microsoft.com/azure/cosmos-db/hierarchical-partition-keys) and Azure Updates: [Hierarchical partition keys GA](https://azure.microsoft.com/updates/generally-available-azure-cosmos-db-hierarchical-partition-keys/)
- Microsoft Learn: [Create a synthetic partition key](https://learn.microsoft.com/azure/cosmos-db/nosql/synthetic-partition-keys)
- Azure Cosmos DB blog: [Change partition keys in Azure Cosmos DB is now generally available](https://devblogs.microsoft.com/cosmosdb/change-partition-keys-in-azure-cosmos-db-is-now-generally-available/)
- Azure Updates: [Burst capacity GA](https://azure.microsoft.com/updates/generally-available-azure-cosmos-db-burst-capacity/) and Microsoft Learn: [Burst capacity](https://learn.microsoft.com/azure/cosmos-db/burst-capacity)
- Azure Cosmos DB blog: [Priority-based execution GA](https://devblogs.microsoft.com/cosmosdb/general-availability-priority-based-execution-in-azure-cosmos-db/)
- Azure Cosmos DB blog: [Dynamic scaling, per region and per partition autoscale, GA](https://devblogs.microsoft.com/cosmosdb/announcing-the-ga-of-dynamic-scaling-per-region-and-per-partition-autoscale/)
- Microsoft Learn: [Provisioned throughput](https://learn.microsoft.com/azure/cosmos-db/set-throughput), [Autoscale throughput](https://learn.microsoft.com/azure/cosmos-db/provision-throughput-autoscale) and [Serverless](https://learn.microsoft.com/azure/cosmos-db/serverless)
- Microsoft Learn: [Monitor normalized RU/s](https://learn.microsoft.com/azure/cosmos-db/monitor-normalized-request-units) and [Diagnose and troubleshoot request rate too large (429)](https://learn.microsoft.com/azure/cosmos-db/nosql/troubleshoot-request-rate-too-large)
- Microsoft Learn: [Monitor Azure Cosmos DB data by using diagnostic settings](https://learn.microsoft.com/azure/cosmos-db/monitor-resource-logs) and [Troubleshoot issues with diagnostics queries](https://learn.microsoft.com/azure/cosmos-db/nosql/diagnostic-queries)
- Microsoft Learn: [Performance tips for the .NET SDK v3](https://learn.microsoft.com/azure/cosmos-db/nosql/performance-tips-dotnet-sdk-v3) and [Best practices for the .NET SDK](https://learn.microsoft.com/azure/cosmos-db/nosql/best-practice-dotnet)
- Microsoft Learn: [Global data distribution under the hood](https://learn.microsoft.com/azure/cosmos-db/global-dist-under-the-hood)
- Shukla et al., "Schema-Agnostic Indexing with Azure DocumentDB", *Proceedings of the VLDB Endowment*, 2015 (the original design of Cosmos DB's indexing; the current engine may differ)
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly), chapter 6 on partitioning
- Alex Petrov, *Database Internals* (O'Reilly), part II on distributed systems
