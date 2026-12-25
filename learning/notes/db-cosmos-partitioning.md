---
title: Chapter 7 · Thinking in NoSQL: Cosmos DB partitioning and RU economics
track: Databases in Depth
date: 2026-12-02
summary: ShopScale modelled a Cosmos DB container set like twelve relational tables. It cost $25,000 a month and still returned 429s at 18% average usage. Learn what a Request Unit measures, how logical and physical partitions divide storage and throughput, how to choose, synthesise, nest and change a partition key, and how to find hot partitions with Normalized RU Consumption and KQL over diagnostic logs.
---

How can something that is almost empty be full? It sounds like a riddle for children. But one Friday evening, a database gave exactly this answer to ShopScale's shoppers.

After this chapter, you can solve the riddle. You can choose where Cosmos DB puts your data, and you can say what a request costs before the bill arrives.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a Request Unit is
- Explain logical and physical partitions
- Choose a partition key that spreads load well
- Find and fix hot partitions and fan-out queries
- Choose a throughput mode

## In short

Cosmos DB is not a relational database with JSON added to it. It is a **distributed hash table with a very good query engine on top**. A hash turns a value into a number, and that number decides where data lives.

Each design choice you make either works well with the hash or works badly with it.

The whole chapter rests on two ideas.

1. **You pay in Request Units (RUs), not in servers.** A Request Unit is one combined measure of the CPU, memory and IO (disk reads and writes) that an operation needs. A point read fetches one item directly. A point read of a 1 KB item by `id` and partition key costs about **1 RU**. This is Microsoft's documented baseline. Queries cost more. Writes cost more again. A query that must visit every partition costs even more. You buy **RU/s** (Request Units per second) as provisioned (manual), autoscale or serverless capacity. The bill follows the RUs that your requests use.
2. **The partition key decides everything.** The partition key is the property Cosmos DB uses to decide where an item goes. Cosmos DB hashes it to place each item in a **logical partition** (all items with one key value). Logical partitions are packed into **physical partitions** (the real servers). Each physical partition can serve at most **10,000 RU/s** and hold **50 GB**. One logical partition can hold at most **20 GB** and, in practice, use **10,000 RU/s**. If one key value gets most of the traffic, Cosmos DB throttles it (rejects extra requests) at 10,000 RU/s. It does not matter how much you bought for the container.

To fix this, you change the design. Buying more capacity does not fix it:

- Pick a key with **high cardinality** (many different values). It should spread **writes and storage evenly**. It should let your **most frequent queries use one partition**.
- Sometimes no real property does all three. Then build a **synthetic key** (a made-up key) or use **hierarchical partition keys** (up to 3 levels, set when the container is created).
- If you chose wrongly, **changing a partition key is now GA** (generally available), announced 2026-06-02. It is still a copy of the data, so plan it.
- Use **burst capacity**, **priority-based execution** and the right **throughput mode** to handle sudden traffic. These reduce the pain of a bad key. They never fix it.
- To find the problem, use the **Normalized RU Consumption** metric, split by partition key range. Also query the **diagnostic logs in KQL** (Azure's log query language), which show the busy key by name.

By the end of this chapter, you will understand ShopScale's problem. It paid **$25,000 a month** for a catalogue and cart store that was 18% busy on average. It still returned HTTP 429 ("too many requests") to shoppers. You will also see how the team turned twelve containers into three.

## Words you need

| Word | Simple meaning |
|---|---|
| Container | A group of items in Cosmos DB, a bit like a table |
| Item | One JSON document in a container |
| Request Unit (RU) | The unit Cosmos DB uses to charge for work |
| RU/s | Request Units per second: the speed you buy |
| Partition key | The property that decides where an item is stored |
| Logical partition | All items with the same partition key value |
| Physical partition | The real server group that holds logical partitions |
| Point read | Fetch one item using its `id` and partition key |
| Fan-out | A query that is sent to every physical partition |
| Hot partition | One partition that gets much more work than the others |
| Throttling | Rejecting requests because the RU/s budget is used up |
| 429 | The HTTP error code for "too many requests" |
| Cardinality | How many different values a key has |
| Autoscale | The RU/s goes up and down with the traffic |

> 🔗 **Deep dive:** the System Design track explains the general theory. It covers how to choose a shard key (partition key), hotspots (very busy shards) and the celebrity problem (one very popular key). See [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key), [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem) and [Azure Cosmos DB: logical and physical partitions](#sd-replication-sharding/h-azure-cosmos-db-logical-and-physical-partitions). For the design pattern, see [Pattern: Sharding](#dp-sharding-index-static/h-pattern-sharding). This chapter goes deeper into what Cosmos DB does with your key, and what it charges you.

## The production database crisis

Until 19:39, it's a very good evening.

### Month 6, Friday 19:40: the flash sale that half-worked

It is month 6. ShopScale's marketplace has grown faster than anyone planned. Its biggest seller is merchant **40017**, a chain of electronics shops. At 19:30, it starts a two-hour flash sale (short sale with big discounts) on headphones. It emailed four million customers and sent a banner to the app.

For nine minutes, everything works very well. The orders chart on the office TV goes up fast, and someone orders pizza for the team. At 19:39, the orders line stops rising. The traffic line keeps going up.

At 19:40, **Kiran**, the on-call SRE lead (she keeps the site running), gets an urgent alert. The cart service's error rate has jumped from 0.1% to 23%. All the errors are HTTP **429 Too Many Requests** from Cosmos DB.

She opens the overview page of the Cosmos DB account and frowns. The `carts` container has **60,000 RU/s** provisioned (bought in advance). The "Total Request Units" chart shows it is using about **11,000 RU/s**. That is only about **18%** of what ShopScale pays for.

"We're throttled at 18%?" she types in the incident channel. "Is the portal broken?"

The portal is not broken. The data model is.

### 19:55: the cart page that makes forty calls

**Vivek**, lead of the catalogue and cart team, joins the call. Vivek built the catalogue and cart model eight months earlier. ShopScale's architecture review had said "use Cosmos DB for the catalogue and carts, it scales".

He had used SQL Server for years. So he did what a good relational designer does. He normalised (split data into many tables with no copies).

His team's model has **twelve containers**, one per entity (kind of thing), exactly like twelve tables:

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

Every container uses `/merchantId` as its partition key, because "everything belongs to a merchant". Every container also has its own **manual (standard) provisioned throughput**, sized for its own busiest time.

Cosmos DB cannot join across items or containers. So the cart service joins the data itself, in application code (a client-side join). To show one cart, it:

1. queries `carts` for the shopper's open cart;
2. queries `cartLines` for that cart's lines;
3. for each line, queries `products`, `variants`, `prices` and `inventory`;
4. queries `promotions` for rules that might apply.

A cart with eight lines needs **about 35 to 40 Cosmos DB requests**. There is a worse problem. The service looks for a shopper's cart by `userId`, but the container is partitioned by `merchantId`.

One cart can hold items from many merchants. So the lookup cannot name a partition. Every one of those queries **fans out** (goes) **to every physical partition**.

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

*The month-6 cart page. Every arrow is a trip over the network. Most of them visit every physical partition of their container.*

### 20:10: the hot partition

**Rahul** is the senior DBA (database administrator). He is not a Cosmos DB specialist, but he knows what uneven load looks like. He opens **Insights → Throughput**. He splits **Normalized RU Consumption** (percent of the RU/s budget used) by `PartitionKeyRangeId` (which physical partition).

He sees six lines. Five of them are between 8% and 15%. One stays flat at **100%**.

"The container is not busy," Rahul says. "One partition is busy. Everything for merchant 40017 is under one partition key value. Every flash-sale cart uses it."

He is right. When a shopper buys from merchant 40017, each cart, cart line and session has `merchantId = 40017`. They all hash to the **same logical partition**.

A logical partition lives on exactly one physical partition. The `carts` container's 60,000 RU/s is split evenly across six physical partitions, so each gets **10,000 RU/s**. Merchant 40017's logical partition can never use more than those 10,000 RU/s.

In practice, it also shares them with every other merchant on the same physical partition. The other 50,000 RU/s are not used, while shoppers get 429s.

A second problem is coming. The diagnostic logs show that merchant 40017's logical partition in `sessions` holds **17 GB**. A logical partition can hold at most **20 GB**. When it is full, writes for that merchant will not just slow down. They will fail.

### 20:30: the bill nobody linked to the design

The sale ends at 21:30. About a third of the merchant's carts failed at least once. Two days later, **Vikram**, the CTO (technology head), calls a review meeting. He brings **Ashok**, the head of finance, who has one slide.

"Cosmos DB costs us **$25,000 a month**," Ashok says. "That is more than the Azure SQL checkout database and the PostgreSQL ledger together. At every incident, someone increases the RU/s and the number goes up. It never comes back down."

His slide shows where the money went, by the type of work that used the RUs. All the figures are illustrative (examples only), rebuilt from the account's diagnostic logs:

```mermaid
pie showData
  title Month-6 RU consumption by operation shape, illustrative
  "Cross-partition queries for lookups by id" : 41
  "Cross-partition cart and session queries" : 22
  "Writes with index-everything policy" : 19
  "Single-partition queries" : 11
  "Point reads" : 7
```

Only **7%** of the RUs were used by point reads, the cheapest operation in Cosmos DB. **63%** were used by queries that visited every partition of their container. Those queries looked for items whose `id` the service already knew.

Vikram turns to you. You are ShopScale's new principal (most senior) database architect. This is your first big Cosmos DB review.

"Vivek's model is not wrong for SQL Server," he says. "Tell me why it is wrong for Cosmos DB, and what it should look like. I want the 429s gone before the next sale, and the bill cut in half. And please, no more calls at 3 a.m."

> **Watch out!** Vivek did not make a careless mistake. He used good relational methods on a database where costs work the opposite way. The review said "use Cosmos DB", and nobody said "and design the data differently". The process allowed it. There was no design review for partition keys and no RU budget per page. The default indexing and throughput settings hid the cost until it was large.

### The timeline of the crisis

```mermaid
timeline
  title Month 6, the merchant 40017 flash sale
  19.30 : Sale opens, banner pushed to four million customers
  19.40 : Cart error rate hits 23 percent, all HTTP 429
  19.55 : Cart page found to make about 40 requests per view
  20.10 : One partition key range stuck at 100 percent normalised RU
  20.25 : Sessions partition for merchant 40017 found at 17 GB of 20 GB
  21.30 : Sale ends, a third of carts failed at least once
  Day 2 : Review shows 25000 dollars a month and 63 percent of RUs on fan-out
```

### What the review found

You spend a week with Vivek's team, Rahul and Kiran. Your findings fit on one page:

1. **The model was relational, but the database is not.** Twelve containers and client-side joins turned one page view into about forty requests. Data that is read together was not stored together.
2. **The partition key followed ownership, not access.** `/merchantId` is how the business thinks about catalogue data. It is not how shoppers find carts or sessions. It also puts the biggest merchant's traffic on one logical partition.
3. **Lookups did not use point reads.** The code ran `SELECT * FROM c WHERE c.id = @id` without a partition key. It should have called `ReadItemAsync(id, partitionKey)`. So each "lookup" became a query across all partitions.
4. **Each container had its own throughput, sized for a peak.** The peaks never happened at the same time. But twelve containers each held manual RU/s for their own worst hour, all day, every day.
5. **Default indexing on large documents.** Every property of every item was indexed. This included long marketing text that nobody searched. (Chapter 8 covers this in detail.)
6. **Nobody could see a hot partition.** Alerts watched total RU/s and the 429 count, not the usage of each partition.

Vivek reads the page twice. "So I can't just add a zero to the RU/s?"

"You can," you say. "Ashok pays for the zero, and merchant 40017 gets nothing from it."

The rest of this chapter explains why, finding by finding. Then it rebuilds the model.

## Storage engine and core mechanics

"We paid for 60,000 RU/s and got 11,000," Vivek says. "Where was the rest?" To answer him, you need to know what an RU is and where it lives.

> [!IMPORTANT]
> Throughput is shared across physical partitions. One hot partition can be throttled while the average looks low.

### The mental model: a warehouse of lockers

**In plain English:** Cosmos DB files every item by one label that you choose, the partition key. If you ask for something *by that label*, the work is small. If you do not, Cosmos DB must look everywhere, and you pay for every place it looks.

Imagine a huge warehouse full of numbered lockers. Each locker belongs to one **key**. You give the clerk a parcel with a label.

The clerk runs the label through a hash function, which gives a locker number, and puts the parcel there. Ask for "parcel X in the locker for key Y", and the clerk walks straight to it.

Ask for "every red parcel", and the clerk must open every locker.

- The **label** is the item's `id`.
- The **key** is the **partition key value**.
- A **locker** is a **logical partition**: all items with the same partition key value.
- A **row of lockers** served by one clerk is a **physical partition**. It owns one slice of the hash numbers. It has its own replica set (copies on several servers), storage and throughput budget.
- The **clerk's working time** is your RU/s. If you pay for six clerks, each can do 10,000 RU of work a second and no more. One clerk cannot use another clerk's time.

Everything in this chapter follows from this picture.

But real clerks can help a busy clerk. Physical partitions cannot lend throughput to each other. When a row of lockers is full, Cosmos DB moves whole lockers to a new row, never half a locker.

### What a Request Unit is

A **Request Unit** is how Cosmos DB counts work. You do not need to think about processors, memory and disk operations (IOPS) one by one. Cosmos DB measures how much of each one an operation uses, and gives you one number.

Microsoft's documented baseline is that a **point read of a 1 KB item costs about 1 RU**. All other operations are priced compared with that.

Think of a taxi meter. You do not pay separately for the engine, the fuel and the driver. The meter combines distance and time into one price. A short ride on an empty road is cheap. A long ride in traffic costs more. RUs are the meter for database work.

But a taxi meter keeps running, however long the trip is. The RU meter has a limit per second, per partition. When a partition has used its budget for this second, the next request is rejected with a 429. It is not simply charged more.

What changes the cost:

| Factor | Why it costs | Rough effect, illustrative |
|---|---|---|
| **Item size** | More bytes to read, write, copy and index | A 10 KB point read costs clearly more than a 1 KB one |
| **Operation type** | A write updates the item, every index entry and every copy | A 1 KB insert with default indexing costs several times a 1 KB point read |
| **Indexed properties** | Each indexed property adds index work on every write | Indexing fewer properties lowers write RUs |
| **Query shape** | Filters, `ORDER BY`, aggregates (totals and counts), `JOIN` inside an item, functions | A query costs at least a few RUs, even if it returns one item |
| **Partitions visited** | Each physical partition the query visits charges for its own work | A query sent to 6 partitions pays about 6 small minimum charges plus the real work |
| **Result size** | Bytes returned and documents loaded | `SELECT *` on large items costs more than returning 3 fields |
| **Consistency level** (how fresh reads must be) | Strong and Bounded staleness reads ask more copies | Microsoft documents that these reads cost about double. Check the current docs |
| **Scripts and triggers** | JavaScript on the server uses the RU budget | Stored procedures are charged like any other work |

RUs have two special features:

- **They are deterministic (predictable).** The same operation on the same item, with the same indexing policy, costs the same RUs every time. So you can measure costs in a test and plan a budget. For example, a cart read that costs 3 RU in the test also costs 3 RU during the sale. Every SDK response shows the charge in the `x-ms-request-charge` header. In the .NET SDK it is `response.RequestCharge`.
- **They are counted per second, per partition.** You do not buy "a million RUs a month". You buy **RU/s**, a rate. Cosmos DB applies it to each physical partition, every second. Sometimes the requests on one physical partition need more than its share in that second. Then the extra requests get **HTTP 429**, with a `x-ms-retry-after-ms` value that says how long to wait.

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

One multiplication turns RUs per request into RU/s on the bill. Here we use the cart page's approximate measured cost and an illustrative sale peak:

| | Before the redesign | After the redesign |
|---|---|---|
| RUs per cart page view | about 400 | about 15 |
| Cart page views per second at the sale's peak (illustrative) | 100 | 100 |
| RU/s needed for the cart page alone | 40,000 | 1,500 |
| Where those RUs go | Spread over seven containers, mostly fan-out | Two containers, mostly point reads |

The shoppers did exactly the same things in both columns. Only the design changed. So you must answer Ashok's question "what does it cost?" for each request, not for each month.

> **Boundary check:** (where this stops being true) an RU charge is predictable only for the same operation, on the same item, with the same indexing and consistency. Change any of these and the price changes. Also, RUs measure work, not delay. A 3 RU read from another region can still be slow.

**Edge cases and exceptions:**

- **A failed lookup still costs.** A point read that returns 404 (not found) is charged too, about the same as a small read. A query that finds nothing still pays its minimum on every partition it visits.
- **Each page of results is charged.** A large result comes in pages. Each "next page" call is a separate request with its own charge. Add up `RequestCharge` for all pages before you call a query cheap.
- **`OFFSET ... LIMIT` costs more the further you go.** The engine still reads the skipped items, so page 50 costs much more than page 1. For deep paging, use continuation tokens (a bookmark for the next page).

### Point reads, queries and writes: the price list you must memorise

These numbers are **illustrative and approximate**, for small items with a sensible indexing policy. They help you get a feeling for the costs. Measure your own with `RequestCharge`. They change with item size, indexing and consistency.

| Operation | How you call it | Typical cost, illustrative | Why |
|---|---|---|---|
| **Point read** | `ReadItemAsync(id, pk)` | about 1 RU per 1 KB | Goes straight to one logical partition and one item. No query engine. |
| **Read many** | `ReadManyItemsAsync(list of id and pk)` | close to the sum of the point reads | The SDK groups the pairs by partition and reads them in an efficient way |
| **Single-partition query** | Query with the partition key in `QueryRequestOptions` or the `WHERE` clause | a few RUs minimum, more with filters and sorts | The query engine runs, but only on one partition |
| **Cross-partition query** | Query without a partition key filter | a few RUs per physical partition visited, plus the work | Sent to every physical partition. Results are combined. |
| **Insert or replace, 1 KB** | `CreateItemAsync`, `ReplaceItemAsync`, `UpsertItemAsync` | several RUs, roughly 5 to 10 | Writes, indexes every included property, copies to the replica set |
| **Patch** (change part of an item) | `PatchItemAsync` | similar to a replace of the whole item | Saves network traffic and conflicts, not RUs. The whole item is written again. |
| **Delete** | `DeleteItemAsync` | about the same range as a write | Index entries must be removed too |

Now look at Vivek's cart page again with this price list. Eight "lookups by id" in each of four containers make 32 cross-partition queries. With six physical partitions each, every lookup costs perhaps 10 to 15 RUs instead of 1.

The cart page cost **about 400 RUs per view**. This is illustrative, but close to what ShopScale's diagnostic logs showed. The new design later in this chapter costs **about 15**.

> **Aha!** The cheapest operation in Cosmos DB is one where you already know the `id` *and* the partition key. Every design choice in this chapter tries to make the busiest requests a point read. If that is not possible, a single-partition query.

> **Interview tip:** you may be asked "how do you reduce RU cost?" Do not start with "lower the RU/s". Start with this: "Turn queries into point reads. Keep the busiest requests in one partition. Store together what is read together. Reduce the indexing policy." Changing capacity is the last step, not the first.

> **Boundary check:** a point read is cheap only if you have **both** the `id` and the partition key. The caller may only have a business value, such as "the shopper's email". Then a point read is not possible. The design question becomes: which key can the busiest requests always provide?

**Edge cases and exceptions:**

- **The wrong key returns 404, not a fan-out.** You may use a correct `id` with the wrong partition key value. Then the point read says the item does not exist. Such bugs look like lost data. Log both values for every unexpected 404.
- **Large items remove the advantage.** A point read of a 100 KB item costs many RUs. Keep busy items small. Move large, rarely read data (long descriptions, history) to another item.
- **Patch is not cheaper.** As the table says, a patch costs about the same as a replace. It gives you fewer conflicts and less network traffic, not fewer RUs.

> **Mini-challenge:** Amit's checkout service looks up a cart by `id` alone, "because the cart id is unique anyway". In a test container with one physical partition, it costs about 3 RU. The container then grows to 40 physical partitions. What happens to the cost, and is the result still correct?
>
> <details><summary>Answer</summary>
>
> The cost grows with the number of partitions. There are about 40 small minimum charges, so tens of RUs instead of 3, for the same single item. Also, `id` is unique only inside one logical partition. So the query can return two items from different shoppers. Pass the partition key and use `ReadItemAsync`: about 1 RU, and exactly one answer.
>
> </details>

### Logical partitions

A **logical partition** is all the items in a container that have the same partition key value. If the partition key is `/userId`, then all items with `userId = "u-81233"` are one logical partition.

**The everyday picture:** one family's drawer in a lawyer's file room. All papers for one family go in one drawer. So it is quick to find all of them, and you can change two of them together. But the drawer has a fixed size. It cannot be split between two cabinets.

Logical partitions matter because Cosmos DB keeps their data together and runs transactions (all-or-nothing changes) only inside them:

- **Storage limit: 20 GB per logical partition.** You cannot split one logical partition across physical partitions. When it reaches 20 GB, writes to that key value fail.
- **Throughput limit: in practice 10,000 RU/s per logical partition.** A logical partition lives on exactly one physical partition, and that partition serves at most 10,000 RU/s.
- **Transactions work only inside one logical partition.** Stored procedures, triggers and `TransactionalBatch` give ACID (safe, all-or-nothing) changes across items. But the items must have the same partition key value. For example, with `/userId` as the key, one shopper's cart and saved items can change together. Two shoppers' carts cannot.
- **Unique keys work only inside one logical partition.** A unique key rule on `/email` makes it unique *inside* one partition key value, not in the whole container.
- **`id` is unique only inside a logical partition.** Two items in different logical partitions can have the same `id`. The real identity of an item is the pair `(partition key, id)`.

**Vivek:** "But our `id` is unique. Why must I give the key as well?"

**You:** "Unique where? Only inside one logical partition. If you give only the `id`, Cosmos DB does not know which partition to visit. So it asks all of them."

**Vivek:** "And it may come back with two items."

**You:** "Yes. The pair is the primary key."

#### Worked example: how long until merchant 40017's sessions are full?

At 20:25, merchant 40017's `sessions` partition holds 17 GB. Kiran gets the daily growth from `PartitionKeyStatistics` (illustrative figures). It is about 0.4 GB a day normally, and about 1.5 GB a day in sale weeks.

| Scenario | Free space | Growth | Days to 20 GB |
|---|---|---|---|
| Normal weeks | 3 GB | 0.4 GB a day | about 7 |
| Another sale week | 3 GB | 1.5 GB a day | 2 |

That is two days. The emergency fix that night is a 24-hour `ttl` (time to live: delete after this time) on session items of shoppers who are not signed in. This stops new growth. Meanwhile, the team builds the real fix: sessions keyed by shopper, in the new `carts` container.

> **Boundary check:** the logical partition limit applies to **one key value**, not to the whole container. A container with millions of small partitions can grow almost without limit. A container where one value keeps growing cannot, however much you pay.

**Edge cases and exceptions:**

- **TTL frees space slowly.** Expired items disappear from reads at once. But the background delete uses only spare RUs. A busy partition near 20 GB may stay near it for a while after you add a `ttl`.
- **Unique key rules are fixed when the container is created.** You cannot add one later, and they apply only inside a logical partition. Decide them when you choose the key.
- **Items without the key property** all go to one special logical partition for "no value". If a bug forgets to set the key, that partition slowly grows and becomes hot.

### Physical partitions

A **physical partition** is the part that really runs. It is a replica set (a group of servers holding copies) with its own storage and its own share of throughput. Microsoft's docs say each physical partition is a replica set with several replicas in one region.

The documented design has four at the time of writing; check the current docs. You never create or name physical partitions. Cosmos DB manages them.

**In plain English:** physical partitions are the real servers behind a container. Cosmos DB decides how many there are. It puts groups of key values on each one. It gives each one an equal part of the RU/s you bought. For example, 60,000 RU/s on six partitions is 10,000 for each. The quiet ones get as much as the busy one.

The fixed limits from Microsoft's partitioning page:

| Unit | Storage limit | Throughput limit |
|---|---|---|
| **Logical partition** | 20 GB | in practice 10,000 RU/s |
| **Physical partition** | 50 GB | 10,000 RU/s |

These two limits give a useful rough rule for the number of physical partitions in a container:

- at least `provisioned RU/s ÷ 10,000`, rounded up;
- at least `total storage ÷ 50 GB`, rounded up;
- and Cosmos DB takes the larger number, plus any extra it decides to add. This is only an estimate. Cosmos DB decides the real number and does not promise a formula.

Two more behaviours follow from this:

1. **Provisioned throughput is divided evenly across physical partitions.** A container with 60,000 RU/s and six physical partitions gives each one 10,000 RU/s. If it has 12 physical partitions (because it holds 600 GB), each gets **5,000 RU/s**. So more data can *lower* the limit for any one key.
2. **Physical partitions split. Logical partitions never do.** A physical partition may grow past its storage limit. Or you may raise RU/s above what the current partitions can serve. Then Cosmos DB **splits** it. It moves some logical partitions to a new physical partition, while the system stays online. It never splits a logical partition. That is why the 20 GB and 10,000 RU/s limits on one key value are absolute.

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

*Merchant 40017's whole logical partition lives on physical partition 1. It can never use the unused 40,000 RU/s on partitions 3 to 6.*

#### Worked example: the hangover from raising RU/s

In an earlier incident, someone raised `carts` from 60,000 to 120,000 RU/s. Cosmos DB split the six physical partitions into twelve, so each could serve its new share. A week later, the RU/s went back to 60,000 to save money. The twelve partitions stayed.

| | Before the incident | During | After lowering |
|---|---|---|---|
| Provisioned RU/s | 60,000 | 120,000 | 60,000 |
| Physical partitions | 6 | 12 | still 12 |
| RU/s per partition, so the limit for merchant 40017 | 10,000 | 10,000 | **5,000** |

Lowering the RU/s cut the limit for every busy key in half. So raising RU/s to fix a hot partition can leave it hotter than before. (Check the current docs for partition merge, which may let you reduce the number of partitions. Also check the minimum RU/s allowed for a container with many partitions.)

> **Boundary check:** "add RU/s" makes the container bigger, never one key. If one value needs more than 10,000 RU/s, only a different key helps. Also, splits are not instant. Raising RU/s above what current partitions can serve starts a background split that can take hours (check the current docs). So raise it before a known sale, not during it.

**Edge cases and exceptions:**

- **Splits move the other keys, not the hot key.** In a split, the hot logical partition goes to one side and stays whole. The other keys get more room. The hot key gets none.
- **Uneven packing.** Hashing spreads key values evenly on average. With only a few large values, one physical partition can still hold more than its share of data and reach 50 GB first.

> **Mini-challenge:** before the next sale, an engineer means well and suggests this: "raise `carts` to 200,000 RU/s for the day, then lower it back to 60,000". Say the split gives 20 physical partitions. What is the limit for one key during the sale, and after it?
>
> <details><summary>Answer</summary>
>
> During the sale, it is still 10,000 RU/s, because no physical partition serves more. After the sale, it is 60,000 divided by 20 partitions. That is 3,000 RU/s for any one key, about a third of today's limit. The plan pays for a bigger day and leaves every busy key worse off. Fix the key instead.
>
> </details>

### How an item finds its partition

**In plain English:** Cosmos DB uses a hash to turn the partition key value into a number. Every physical partition owns a range of these numbers. The SDK keeps a map of the ranges, so it can go straight to the right server.

**The everyday picture:** a post sorting office. The postcode (the key) decides the sorting shelf, and the shelf decides the van. Nobody reads the letter. But postcodes follow geography, so neighbours stay together. A hash mixes keys on purpose: `40017` and `40018` can go anywhere.

When you write an item, Cosmos DB:

1. reads the partition key value from the item, for example `"40017"`;
2. hashes it with a consistent hash function into a very large range of numbers;
3. finds which **partition key range** owns that number (each physical partition owns one continuous block of the numbers);
4. sends the write to the primary (main) replica of that physical partition. The primary writes it and copies it to the other replicas before it confirms, following the account's consistency settings.

The SDK keeps a copy of the **partition key range map**. So in direct mode (SDK talks straight to the servers), a point read goes to the right replica with no extra step. When a partition splits, the SDK gets a "gone" signal.

It loads the map again and retries. In diagnostics, you see this as a short extra delay, not an error.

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

*Point read versus cross-partition query. The SDK knows where every key lives. It asks every partition only when you give it no key.*

> **Boundary check:** the hash spreads **key values**, not **traffic**. Even a perfect hash sends every write for one value to one partition. You must spread the traffic evenly yourself, through the key you choose.

**Edge cases and exceptions:**

- **Types matter.** The number `40017` and the string `"40017"` are different partition key values, with different hashes. One service may write numbers while another reads strings. Then items seem to be "missing". Fix the type in the model.
- **Upper and lower case matter.** `"Store-40017"` and `"store-40017"` are different keys. Use one case when you build the value.
- **Gateway mode adds a step.** In gateway mode, every request goes through a gateway server, which sends it on. Direct mode, with its saved map, avoids this step on the busiest requests.

### Partition key design: the three tests

A good partition key passes three tests. Write them on the whiteboard before every Cosmos DB design meeting.

**In plain English:** a good key has many different values. No single value gets a big share of the work or grows without limit. And your busiest requests already know the value.

1. **High cardinality.** There must be many different values: at least thousands, ideally millions. Few values means few logical partitions. Then you have a fixed limit of `values × 10,000 RU/s` and `values × 20 GB`, and uneven packing onto physical partitions. For example, `/country` with three countries stops at 30,000 RU/s, whatever you pay.
2. **Even spread of writes and storage.** No single value should get a large share of the writes in any one second. No single value should keep growing towards 20 GB. Many values are not enough. With a million users, the key is still uneven if one "user" is a bot doing 40% of the writes.
3. **The busiest queries include it.** Some requests run most often, or must be fast. They should include the partition key, so they become point reads or single-partition queries. Rare admin and report queries may go to all partitions. The checkout requests may not.

The tests work against each other. `/id` has perfect cardinality and perfect spread. But only point reads include it, so any query by user or cart goes to all partitions.

`/merchantId` matches how the catalogue team thinks. But it fails test 2 badly on a marketplace where one merchant can have a tenth of the traffic.

Think about filing post in a big office. If you file by **department** (few values), the Sales shelf gets too full. If you file by **envelope serial number** (perfect spread), nobody can find "all my post".

Filing by **person** is usually right. There are many people, nobody gets most of the post, and everyone asks for "my post".

But in an office, a very busy person gets a shelf as big as they need. In Cosmos DB, the busiest value has the same 20 GB and 10,000 RU/s limit as every other value.

#### Worked example: scoring two keys with one day of writes

Before choosing, Vivek's team ran the "Try this yourself" query below on a normal day and on the sale evening. These are illustrative shares of the writes to `carts`:

| Possible key | Different values | Top value's share, normal day | Top value's share, sale hour | Do busy requests include it? |
|---|---|---|---|---|
| `merchantId` | a few thousand | 9% (merchant 40017) | 61% (merchant 40017) | No: shoppers ask for "my cart" |
| `userId` | millions | under 0.01% | 0.3% (a load-test account left switched on) | Yes |
| `tenantId` then `userId` | millions of pairs | under 0.01% | 0.3% | Yes, with the storefront |

On a normal day, `merchantId` looked almost acceptable. In the sale hour, it was a disaster, and that is when it matters. So check test 2 against your **peak** (busiest time), not your average. The 0.3% account was a reminder: "even" also means watching for programs that act like a thousand users.

> **Boundary check:** the three tests judge a key for **one kind of work**. A key that is perfect for carts can be wrong for merchant reports that read the same data. No key suits both. When two busy kinds of request need different keys, keep two copies, each shaped for one. The change feed (a list of all changes) does the copying, as Chapter 8 shows.

**Edge cases and exceptions:**

- **Placeholder values.** Using "guest", "unknown" or an empty string for shoppers who are not signed in creates one giant logical partition. Create a random anonymous id for each browser session instead.
- **Keys from data that changes.** A key based on status, region or tier changes when the business changes. Changing an item's key means delete and create again. Choose properties that never change for an item.
- **Big customers change.** Run the share query again every month. Marketplaces get new merchants as big as 40017.

This is how ShopScale's possible keys scored for the `carts` work:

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

"Even spread" hides two more problems:

- **Time-based keys** such as `/orderDate` or `/hour` seem to have many values over a year. But *today's* value gets every write. So the hot partition just moves with time. If you need time in the key, combine it with something else.
- **Values that only grow.** Some logical partitions only get bigger. Examples are a user's full activity log or all of a merchant's orders. In time, they reach 20 GB for your biggest customers. Ask: "what will the biggest value of this key hold in three years?" You may not be able to answer "well under 20 GB". Then the key needs a bucket (a numbered sub-group) or a hierarchy (levels).

> **Try this yourself:** take the partition key column from one day of production (live system) writes, from logs or from the source system. Run a `GROUP BY key ORDER BY COUNT(*) DESC`. If the top value has more than a few per cent of the writes, your key will be hot under load. The same is true if the top 10 have more than a third. Do this before you create the container.

> **Mini-challenge:** the `reviews` items need a key. Shoppers write reviews, a few a second. The product page reads them ("all reviews for this product, newest first"). Possible keys: `/userId`, `/productId`, `/id`. Which one passes all three tests?
>
> <details><summary>Answer</summary>
>
> `/productId`. It has many values, writes are spread across products, and the busy read includes it. So the product page is a single-partition query. `/userId` makes the product page ask all partitions. `/id` makes every such read ask all partitions. The one risk is a very popular product with so many reviews that it heads for 20 GB. Watch this now that reviews live in `catalog` under the product's key.
>
> </details>

### Cross-partition fan-out in detail

**In plain English:** some queries do not say which partition key value they want. Cosmos DB sends such a query to every physical partition. Each partition charges for looking, even if it has nothing to return.

**The everyday picture:** looking for a lost child in a shopping centre by asking every shop. Most shops say "not here", but each one had to stop work to check.

A shopping centre does not grow every month. But your container does, so the same question costs more as your business grows.

ShopScale's busiest request was `SELECT * FROM c WHERE c.userId = @userId AND c.status = 'open'`. It failed test 3. With `/merchantId` as the key, it could not name a partition. **The cost of cross-partition queries grows with the container, not with the result.** As `carts` grows from 6 to 50 partitions, the same one-cart query gets slower and more expensive.

Fan-out is allowed. But it has a price. This is what happens when the SDK runs a cross-partition query:

1. The SDK asks the gateway for a **query plan**. It says which ranges to visit, and whether there is an `ORDER BY`, `TOP`, aggregates or `DISTINCT` to combine.
2. It sends the query to each partition key range, several at the same time, up to `MaxConcurrency`.
3. Each partition returns a page of results, its own RU charge and a continuation token (bookmark).
4. The SDK combines the pages. It sorts them together for `ORDER BY`, adds up totals for `COUNT`, and so on.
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

*Cross-partition fan-out for one cart, illustrative charges. Five of the six partitions are paid to say "nothing here".*

Fan-out is fine for:

- **Rare queries**: an admin page used ten times a day.
- **Small containers**: one or two physical partitions, where fan-out costs almost nothing extra. (They will grow, so check again later.)
- **Analytics** (large reports): even better, do not run these on the live database at all. Copy the data to a separate analytics store through the change feed or a mirror. The [Data Engineering track](#de-story) covers this.

It is not fine for anything on a page view, any request at checkout, or anything that runs once per item inside a loop. The loop is how Vivek's page turned 8 lookups into 32 fan-outs.

> **Boundary check:** fan-out cost grows with the number of physical partitions, not the size of the result. A query that is cheap today with 6 partitions can cost ten times more with 60, with no code change. So a fan-out in your busiest requests is a bill that grows as you succeed.

**Edge cases and exceptions:**

- **`ORDER BY` across partitions** must combine sorted pages from every range. The first page can take longer than the whole result would take on one partition. Name the key, or sort in your application for small results.
- **Aggregates go to all partitions too.** `SELECT VALUE COUNT(1) FROM c` on a big container visits every partition. Instead, keep a running count in a document that the change feed updates.
- **A filter on the key with `IN`** and a few values goes only to the partitions that own those values. This is a small, limited fan-out. It is how bucketed keys are read.

> **Mini-challenge:** a container has 30 physical partitions. A query with no partition key filter returns 2 items and costs 95 RU. About how much does it cost if you add the partition key, and both items have the same key?
>
> <details><summary>Answer</summary>
>
> About 3 to 5 RU. Most of the 95 RU is the minimum charge paid 30 times. With the key, only one partition runs the query. If you also know both `id` values, `ReadManyItemsAsync` would cost about 2 RU for two small items.
>
> </details>

### Synthetic partition keys

**The everyday picture:** a busy post office opens more counters and puts up signs: "Surnames A to F here, G to M there". The customers are the same, but the queue is split.

But if you want "everyone in the queue", you must now visit every counter. That is the read cost of a bucketed key.

Sometimes no single property passes all three tests. Then you **build** a key: a property that exists only to be the partition key. Cosmos DB does not care what it means. It hashes any string you give it. People usually call it `/pk` (or `/partitionKey`), so nobody thinks it is business data.

There are three common ways:

| Recipe | Example value | Use it when |
|---|---|---|
| **Join two values** | `"40017-2026-11-27"` (merchant plus day) | Queries always name both parts, and neither one alone spreads well |
| **Random or hashed suffix** (ending) | `"40017-07"` (merchant plus bucket 0 to 15) | One value gets many writes, and reads can accept asking N buckets |
| **Calculated suffix** | `"40017-" + hash(orderId) % 16` | Same as above, but you can work out the bucket again to do a point read |

The random-suffix method is the classic **write-sharding** (spreading writes) method. Merchant 40017's flash-sale writes spread over 16 logical partitions instead of one. These can land on up to 16 physical partitions.

The cost is on the read side. "All of merchant 40017's open carts" now needs 16 single-partition queries (or one query with `IN` over 16 keys). Use a **calculated** suffix where you can.

Then a reader who knows the item's own id can work out the bucket and do a point read.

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

*A calculated synthetic key spreads one merchant's writes across 16 logical partitions. A reader who knows the `cartId` works out the bucket again and does a point read.*

How many buckets? Take the busiest value's peak write rate and divide it by the number of buckets. The result should be well below one partition's share.

Say merchant 40017 peaks at 45,000 RU/s of writes. With 16 buckets, each gets near 2,800 RU/s. That is safe, even if a few buckets share a physical partition.

Too many buckets make the fan-out read expensive for no benefit. Changing the number later means a new key for the data, so leave some extra room.

#### Worked example: sizing the buckets from the peak

You calculate the bucket count. You do not guess it. These are illustrative numbers from the flash-sale event stream:

| Input | Value |
|---|---|
| Merchant 40017's peak write rate | 45,000 RU/s |
| Safe share per physical partition (leave room for the other keys) | about 3,000 RU/s |
| Minimum buckets: 45,000 divided by 3,000 | 15 |
| Chosen, with extra room and a power of two | 16 |
| Cost of "all open carts for merchant 40017" | 16 single-partition queries, a few RUs each |

With 32 buckets, each bucket would get half the writes, which nobody needed. It would also double the cost of every merchant-wide read, and the merchant dashboard runs one every minute.

> **Boundary check:** a synthetic key spreads **writes**. It does not make **reads** by the original value cheaper. It is a good choice when writes are busy, and reads by that value are rare or can accept N small queries. If both are busy, look at hierarchical keys.

**Edge cases and exceptions:**

- **The hash must always give the same result** across processes, programming languages and versions (see the `string.GetHashCode()` problem in script 5). Write the bucket function once, in a shared library. Add a test that checks known outputs.
- **Transactions stop at the bucket.** Two carts for one merchant in different buckets cannot be changed in one `TransactionalBatch`. Items that must change together should go in the same bucket. Do this by building the key from an id they share.

> **Watch out!** A synthetic key must **never change** for an item. You cannot change an item's partition key value directly. You must delete it and create it again, which is not one safe step across partitions. Never build a key from something that changes, such as a status, an assigned agent or a price band.

### Hierarchical partition keys

**Hierarchical partition keys** (sometimes called subpartitioning) let you give up to **three** key paths, for example `/tenantId`, then `/userId`, then `/sessionId`. They became GA on 2023-05-23. You **must choose them when you create the container**.

Cosmos DB hashes the **full key path** to place items. But it keeps items with the same beginning (prefix) close together. This gives you two things that a single key cannot:

1. **A large tenant (one customer organisation) is not limited to 20 GB or 10,000 RU/s.** The 20 GB limit applies to the full key (`tenantId` plus `userId`), not to the tenant. A big tenant's data can be spread over many physical partitions.
2. **Queries by prefix go only where needed.** A query that names only `tenantId` goes only to the physical partitions holding that tenant's data, not to every partition. A query that names `tenantId` and `userId` uses exactly one logical partition.

It is like a library that organises books by **floor, then aisle, then shelf**. "Everything on floor 3" sends you to one floor, not the whole building. "Floor 3, aisle 12" sends you to one aisle.

And floor 3 can be as big as it needs to be, because the limit is on a shelf, not a floor.

But in a library you can walk to "shelf 7 on every floor". A query with only the second level (`userId` without `tenantId`) cannot use the hierarchy. It goes to all partitions, like any query with no key.

ShopScale's new `carts` container uses `/tenantId` then `/userId`. At ShopScale, a **tenant** is a shop front. The main ShopScale marketplace is one tenant.

Each white-label store (a shop ShopScale runs under the merchant's own brand) is another. Merchant 40017 has its own branded store. The shopper's cart, session and saved-for-later items all share `tenantId` plus `userId`.

So the cart page is one single-partition query, or one point read.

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

*Hierarchical keys: the 20 GB limit applies to each `tenantId` plus `userId`. So merchant 40017's white-label store can use as many physical partitions as it needs.*

Know these things before you choose a hierarchy:

- **Put the levels from wide to narrow.** Your queries should often name the first level. A first level with only a few values is fine (often that is the aim), as long as the full path has many values.
- **Every item needs every level.** If an item has no real `userId`, it still needs a value. Choose a clear placeholder. If many items share it, expect it to become a hot logical partition.
- **Point reads need the full path.** In .NET, you build the key with `PartitionKeyBuilder`, adding each level in order.
- **Queries with only a lower level go to all partitions.** A query by `userId` alone, without `tenantId`, cannot use the hierarchy to find the right partitions.
- **Limits and support change.** Before you depend on it, check the current docs for which SDK versions, features and tools support hierarchical keys.

#### Worked example: three questions, three routes

This is the same `carts` container with key `/tenantId` then `/userId`. Say merchant 40017's store is spread over 8 of 30 physical partitions (illustrative):

| Request | What it names | Partitions visited |
|---|---|---|
| Shopper u-81233's cart in store-40017 | `tenantId` and `userId` | 1, a point read |
| All abandoned carts in store-40017 | `tenantId` only | 8, only that store's |
| Every cart for u-81233 in every store | `userId` only | All 30 |

A synthetic key cannot give you the middle row. The last row is why the support tool, which searches for a shopper in all stores, now uses an index filled by the change feed.

> **Boundary check:** hierarchical keys remove the limit for each **tenant**, not for each **pair**. One shopper's cart and session in one store still share 20 GB and one physical partition. Also, the levels are fixed when the container is created. A wrong order means a new container.

> **Aha!** Hierarchical keys solve a problem for multi-tenant (many customers) systems: "partition by tenant to keep data together, but one tenant is huge". Before them, the only answer was a synthetic key with buckets. Now you can send queries to one tenant's partitions without the 20 GB tenant limit.

### Changing a partition key

**In plain English:** you can now ask Cosmos DB to copy a container into a new one with a different key. But your code, your switch-over and your way back are still your job.

**The everyday picture:** re-organising a whole paper archive from "by department" to "by client" while the office stays open. A moving company can carry the boxes. But only you can update every form that says "ask Sales for the file".

But an archive can stop the post during the move. A container gets new writes all the time. That is why the copy needs a catch-up step.

For years, the only answer to "we chose the wrong partition key" was "create a new container and move the data yourself". **Changing partition keys is now GA** (announced 2026-06-02). This makes life much easier, but read what it really does.

Inside, changing the key is still a **data copy**. Cosmos DB copies the items into a new container with the new key. Then you move your application to the new container. Microsoft's tools run the copy for you. They cannot do these things:

- **Change your code.** Every point read, query and `TransactionalBatch` that names the old key must name the new one. Everything that writes must set the new key property on every item.
- **Make the switch-over free.** You need a plan for writes that arrive during the copy. You need a moment to move readers and writers, and a way back. Check the current docs for three things. These are how the feature handles writes during the copy, how long it takes for your size, and how many RUs the copy uses.
- **Fix a bad way of reading data.** With a new key but the same client-side joins, a page still needs forty requests.

A key change follows the same steps with or without the managed feature. First add the new, then remove the old (called expand and contract). You will see the same steps for schema changes in [Chapter 9](#db-schema-migrations):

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

*Changing a partition key is a migration (a planned data move), not a setting. The managed feature runs the copy. You are still responsible for the switch-over and the rollback (going back).*

ShopScale used this method for the `catalog` container. Its key changed from `/merchantId` to `/productId` (Chapter 8 explains why). For `carts`, the team needed a hierarchical key, which can only be set at creation, and a completely different item shape. So they built a new container and moved the data through the change feed.

> **Boundary check:** the managed feature changes where items live. It does not change their shape or how you read them. A key change is the right fix for "wrong key, right model". For "wrong model", like `carts`, you are redesigning and moving the data anyway.

**Edge cases and exceptions:**

- **Duplicate `id` under the new key.** `id` is unique only inside a logical partition. Two items with the same `id` under different old keys will clash if the new key puts them together. Before you copy, check for duplicate `(newKey, id)` pairs.
- **Items without the new key property** all go to the "no value" partition in the new container. First add the property to every item, at low priority.
- **The copy uses your RUs.** Run it as low-priority background work, and not in a sale week.

### Throughput modes: manual, autoscale and serverless

You can buy throughput in three ways. They differ in how you pay and in what happens during a sudden rise in traffic.

**The everyday picture:** office space and coffee. Manual is an office with fixed rent. Autoscale is a serviced office that bills for the most desks you used in each hour.

Serverless is a café table where you pay for each coffee. But no mode changes how many people fit at one desk. That is the limit per partition, and it is the same in every mode.

Look at the hour, too. For example, an autoscale container reaches its maximum for one minute, at 19:31. Then the whole hour is billed at that maximum.

| Mode | How it works | Good for | Watch out for |
|---|---|---|---|
| **Manual (standard) provisioned** | You set fixed RU/s on a database or container. You pay for it every hour, used or not. | Steady, predictable load near the level you bought | You pay for the peak all day. You get 429s as soon as you go above it. |
| **Autoscale provisioned** | You set a maximum RU/s. Cosmos DB moves between a floor (minimum) and that maximum, based on use. It bills the highest level reached in each hour. | Traffic that rises and falls, daily cycles, flash sales | The floor and billing rules. Check the current docs for the exact floor ratio and price per RU/s |
| **Serverless** | No RU/s bought in advance. You pay per RU used. | Development, test, low traffic or short bursts with long quiet times | Limits on throughput and storage per container and per account (check the current docs). **No burst capacity and no priority-based execution** |

Two extra options:

- **Dynamic scaling** (GA 2024-09-25) lets autoscale work **per region and per physical partition** separately. So one hot partition in one region no longer raises every partition in every region to its level. If your load is uneven for good reasons, this can cut the autoscale bill a lot.
- **Shared database throughput** lets several containers share one pool of RU/s. It suits many small, quiet containers. It suits badly when one container is busy, because the shared pool is still divided across physical partitions.

At ShopScale, twelve containers each held **manual** throughput sized for their own busiest hour. The busiest hour for `reviews` (Sunday evening) was never the same as for `carts` (flash sales). But ShopScale paid for both peaks all week. That is finding 4, and it is most of the $25,000.

#### Worked example: the cart container's day in RU/s-hours

Compare the modes in RU/s-hours, the unit the bill multiplies by the price. Take an illustrative sale day on `carts`: 40,000 RU/s needed for 2 hours, and about 8,000 RU/s for the other 22.

| Mode | How the day is billed | RU/s-hours |
|---|---|---|
| Manual, sized for the peak | 40,000 for all 24 hours | 960,000 |
| Autoscale, maximum 40,000 | 40,000 for 2 hours plus 8,000 for 22 hours | 256,000 |

Autoscale costs more per RU/s than manual (check the current price list), so the two rows are not equal money. But the difference here is nearly four to one, and no likely extra price removes it. Now take a container that stays at 35,000 all day: manual wins. The deciding number is the **average-to-peak** ratio.

> **Interview tip:** "autoscale is always cheaper" is wrong. If a container stays near its maximum all day, manual throughput can be cheaper (maybe with reserved capacity, a discount for long commitment). Autoscale wins when average use is well below peak. Measure the ratio before you choose.

> **Boundary check:** autoscale reacts within seconds, but only between its floor and your maximum. Above the maximum, you get 429s, just like manual. Raising the maximum above what the current partitions can serve starts a split, which is not instant.

**Edge cases and exceptions:**

- **The autoscale maximum sets the floor.** The floor is a fixed part of the maximum (check the current docs for the ratio). So a huge maximum "just in case" raises what you pay in every quiet hour.
- **Shared database throughput hides a noisy neighbour** (one container that uses too much). A busy container in a shared pool takes RU/s from the quiet ones. Give busy containers their own throughput.

> **Mini-challenge:** `orders-view` is rebuilt from the change feed after each deployment. The rebuild runs four hours at full speed. For the rest of the week there are only quiet reads. Manual, autoscale or serverless?
>
> <details><summary>Answer</summary>
>
> Autoscale, with the rebuild at low priority. The average is far below the peak, so manual is wrong. Shoppers read it all day with an SLO (speed and reliability target). That needs priority-based execution and burst capacity, which serverless does not offer.
>
> </details>

### Burst capacity

**Burst capacity** (GA 2023-05-23) helps a physical partition that has used less than its share. It saves some of the unused capacity and uses it later, for a short time, above its share. It is like a phone plan that keeps unused minutes, but only for a few minutes.

But a phone plan promises the saved minutes. Burst capacity depends on spare capacity on the servers, so it may not be there when you need it.

What the facts say:

- It works with **provisioned throughput only**, not serverless.
- There's **no charge** for it.
- It is **not guaranteed**. It depends on spare capacity, so you cannot plan around it.

Microsoft's docs say how much a partition can save and how fast it can use it. Check the current docs for those numbers, and do not design around them.

**Ashok:** "No charge? Then let's run the whole sale on it."

**You:** "It handles a five-second spike at the start of a flash sale. Our sale took two hours, on one logical partition. For that, it does nothing."

Burst capacity can never push one logical partition above what its physical partition can serve.

> **Boundary check:** burst capacity is for spikes of a few seconds, on partitions that were quiet just before. A partition that is busy all evening has nothing saved, so it gets no burst at all.

### Priority-based execution

**Priority-based execution** (GA, announced 2025-11-18) lets you mark each request as **high** or **low** priority. When a partition is short of RUs, Cosmos DB **rejects low-priority requests first**. So high-priority work keeps working. Serverless accounts do not support it.

Think of a hospital emergency desk. When the waiting room is full, a person with a small wrist injury waits, so the ambulance patient does not.

But the desk does not send the wrist patient home. Low-priority requests get 429s and must try again later. So a background job needs backoff (wait longer between retries) and a deadline. Without them, it may get nothing for the whole sale.

At ShopScale, the clear low-priority work is:

- the nightly price-update job that rewrites thousands of `catalog` items;
- the job that looks for abandoned carts;
- analytics exports and backfills (filling in old data);
- the copy traffic during a partition key change.

High-priority work is anything a shopper is waiting for: cart reads and writes, the product page and checkout. With priorities set, a price-update job that runs during a flash sale gets 429s and waits. It does not take RUs from shoppers.

**Vikram:** "Then mark everything as high. All our work is important."

**You:** "Then nobody waits for anybody, and we're back at the start. Priority **decides who goes first when RUs are short. It does not add capacity.**"

If high-priority traffic alone is above a partition's share, it still gets 429s.

#### Worked example: the re-pricing job meets the sale

On the next sale night, at 19:45, the nightly price-update job starts early by mistake. It patches `catalog` items at low priority. On the physical partition with the headphones' product items, shoppers' page reads need most of the partition's share:

| Minute | Shopper reads, high | Re-pricing patches, low | What happens |
|---|---|---|---|
| 19:45 | 7,500 RU/s | 4,000 RU/s asked | Patches throttled first; shoppers unaffected |
| 19:50 | 9,800 RU/s | 4,000 RU/s asked | Most patches get 429s and back off |
| 21:30 | 2,000 RU/s | 4,000 RU/s asked | The sale ends; the job catches up |

Without priority, both would have received 429s, and shoppers would have noticed. The job finished at 23:10 instead of 22:00, and nobody minded.

**Edge cases and exceptions:**

- **The default priority applies to unmarked requests.** If the account default is low, every service that forgot to set a level is now second class. ShopScale set the default to high and marked the jobs clearly.
- **Priority works only inside a partition.** A low-priority job on a quiet partition runs at full speed. Only requests competing for the **same** partition are ordered.

### Putting the burst levers in order

Start with the first question, not with the RU/s. On ShopScale's Friday, the answer was no: one key was hot.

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

*The order matters. Burst capacity, autoscale and priority can never fix one hot logical partition.*

> **Mini-challenge:** three alerts on three nights. (a) All 30 partition ranges at 95% for two hours during a TV advert. (b) One range at 100% for 40 minutes, while the other 29 are at 20%. (c) Five ranges jump to 100% for ten seconds at exactly 20:00, then drop to 30%. Which tool for each?
>
> <details><summary>Answer</summary>
>
> (a) You really need more throughput, spread evenly: set the autoscale maximum before the advert. (b) A hot key: fix the key (buckets, hierarchy or new key). More RU/s will not reach it. (c) A short spike, spread out, after quiet minutes: burst capacity and SDK retries handle it, with background jobs at low priority.
>
> </details>

### 429s are a signal, not a failure

**The everyday picture:** a busy restaurant says "two minutes for a table". That is a good restaurant that is full, not a failing one. It is a problem when every guest hears "two minutes" for an hour, or when guests start queueing twice.

A small, steady number of 429s on a busy container is normal, even healthy. It means you are using what you pay for. The SDK retries rejected requests automatically. It waits for the `x-ms-retry-after-ms` time, up to `MaxRetryAttemptsOnRateLimitedRequests` and `MaxRetryWaitTimeOnRateLimitedRequests`. The shopper sees a slightly slower response, not an error.

429s become a problem when:

- they are **mostly on one partition key range** (a hot partition);
- the SDK has **used all its retries**, so the application gets a `CosmosException` with status 429;
- **latency** (delay) goes above your SLO because every request waits for retries;
- a **retry storm** starts: application retries on top of SDK retries multiply the load.

So the right alert is not "any 429". It is "Normalized RU Consumption above 90% on any partition key range for 5 minutes", together with "429s that the client still sees after retries". You will build both in the scripts section.

> **Boundary check:** SDK retries hide throttling only up to their limits. Every retry adds delay. So a container that is "fine because the SDK retries" can still miss a 300 ms SLO. Watch p99 latency (the slowest 1 in 100 requests) as well as 429s that reach the client.

**Edge cases and exceptions:**

- **Retries multiply.** The SDK's 9 retries inside an application loop of 3 can give up to 30 attempts per page under pressure. Keep one layer of retries, as the [double-retry audit](#dp-resilience/h-double-retries-the-multiplication-audit) explains.
- **Writes after a timeout.** A write that timed out may have succeeded. Then retrying `CreateItemAsync` can fail with 409 Conflict. For writes you retry, use upserts (create or replace) or idempotency keys (ids that make a repeat safe).

> **Mini-challenge:** after the redesign, the cart page shows a steady 0.5% of requests rejected at peak. The SDK retries all of them successfully. p99 is 140 ms, and the target is 300 ms. Kiran asks whether to raise the autoscale maximum. What do you tell her?
>
> <details><summary>Answer</summary>
>
> Not yet. A small rate of retried 429s, with p99 well inside the SLO, means you are using what you pay for. Raise the maximum when the client sees 429s, or p99 gets close to the target. Also raise it if Normalized RU Consumption stays near 100% on many ranges for a long time.
>
> </details>

### The redesign: from twelve containers to three

Now you know how it works. Here is what you and Vivek's team designed. Chapter 8 goes deep on data modelling and consistency. This section looks at partitioning.

| Container | Partition key | What lives in it | Busiest request |
|---|---|---|---|
| `catalog` | `/productId` | Product, its variants, its current price and stock copy. All in one item, or a few items with the same key. | Product page: point read |
| `carts` | Hierarchical `/tenantId` then `/userId` | The shopper's cart (lines stored inside it), session and saved-for-later items. A `type` property tells them apart. | Cart page: point read or one single-partition query |
| `orders-view` | Synthetic `/pk` | Order history for shoppers and merchants, shaped for fast reading, built from order events (Chapter 8) | "My orders": single-partition query |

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

*Data that is read together is stored together. Categories, reviews and promotions moved into `catalog` as other item types, or came from a cache (fast temporary store). Chapter 8 covers the item shapes.*

The cart page after the redesign:

1. `ReadItemAsync("cart", new PartitionKeyBuilder().Add(tenantId).Add(userId).Build())`: about 2 to 4 RU for a typical cart with embedded lines, illustrative.
2. `ReadManyItemsAsync` for the 8 products in the cart from `catalog`, each with `productId` as both `id` and key: roughly 8 to 12 RU, illustrative.
3. Promotions come from a cache in memory, updated from the `catalog` change feed.

That is **about 15 RU per cart page instead of about 400**, two network trips instead of forty, and no fan-out at all.

The new bill estimate is illustrative. There are three containers on **autoscale** with dynamic scaling, sized for measured peaks, and background jobs marked low priority. Ashok's forecast drops from **$25,000** to about **$7,000 to $9,000 a month**, before reserved capacity.

The exact saving depends on the regions and the price list. The size of the saving came from fewer RUs per page, not from discounts.

> **Boundary check:** the new design is cheap because the busiest requests **include their keys**. One day a new feature may need "all carts containing product X". That query goes to every shopper's partition. Put that question in an index or a view built from the change feed, not in `carts`.

```mermaid
gantt
  title Fix phases from the review, days are illustrative
  dateFormat YYYY-MM-DD
  axisFormat Day %j
  section Urgent fixes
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

### Partition key values show up in logs

A partition key routes each request. The platform also writes key values into diagnostic logs, so that you can find a hot key. If the key is personal data, that data now sits in your logs too.

Suppose ShopScale uses the shopper's email as the key of a container. Logs such as `CDBPartitionKeyRUConsumption` then hold email addresses. Alert rules may copy the busiest key into mails, chat messages and tickets. Those places have other readers and keep data for other lengths of time. So a delete request from a shopper is no longer complete when you delete the item.

Choose a key that means nothing to an outsider, such as a random shopper ID. It still spreads well and serves the same queries. Keep the email as a property inside the item. Don't rely on a plain hash of the email, because anyone who guesses an address can compute the same hash.

If the damage is done, work from both ends. Limit who can read the log tables, set how long they're kept, and remove alert fields that carry keys. Then move the data to a new container with the new key, because you can't change the value of an existing item's key. Ask your data protection officer whether this must be reported.

To see that it works, send some requests for a test shopper. Then search the log workspace, the alert messages and the ticket system for the email. You should find nothing.

### Isolating one busy tenant at every shared layer

A **tenant** is one customer of a shared system. A **hot tenant** uses far more than the others. A good partition key spreads data, but it can't protect a tenant from a neighbour in every other shared part.

Think of a block of flats. A wall between kitchens doesn't help if everyone shares one small water pipe.

Follow one request and mark each thing it shares. Then give each shared thing a limit or a separate share.

This table shows the layers and one control for each.

| Layer | What goes wrong | Control |
|---|---|---|
| Entry | One tenant fills the request queue | A rate limit for each tenant |
| Compute | All threads serve one tenant | A separate pool for very large tenants |
| Database | One shard or partition is full | A key that spreads the tenant, or its own database |
| Cache | Its keys push out everyone else's | A separate cache or a size budget |
| Background work | Its jobs delay all other jobs | A queue for each tenant, taken in turns |
| Common services | Stock or identity slows down | A limit on calls from each tenant |

In Azure SQL Database, you can't divide one database's resources between tenants with your own Resource Governor rules. So the usual step is to move a heavy tenant to its own database or elastic pool. In Cosmos DB, a hierarchical partition key can spread one tenant over several physical partitions as it grows.

Don't give every tenant separate everything. It costs much more and takes more work. Share by default, and move only the tenants whose size you can show in the numbers.

Then test it. Send heavy load for one tenant and measure the others. If their delay rises, one shared part is still open.

### Checking how far one transaction can reach

A **transaction** is a group of changes that all happen or none happen. A ledger, a list of money or points movements, needs this. It also needs a unique key, so that a repeated request can't add the same movement twice.

Think of signing two forms at one desk. It is easy at one desk and hard when the desks are in two towns.

Before you choose a store, write down what must change together. Then ask where each database allows it.

The table shows the usual reach.

| Store | A transaction can cover |
|---|---|
| Azure SQL Database | Rows and tables in one database |
| PostgreSQL | Rows and tables in one database on one server |
| Sharded PostgreSQL | Easy on one shard; across shards, check the product's promises |
| Cosmos DB for NoSQL | Items in one logical partition of one container |

In Cosmos DB, a **transactional batch** holds up to 100 operations with the same partition key. It also has a 2 MB size limit and a 5 second time limit. A unique key is also checked only inside one logical partition. So the key must hold everything that changes together, such as a member's entry and balance.

Here is a small example, for illustration. A member spends 500 points. You add one entry and lower the balance. With the member ID as the partition key, both sit together. A transfer between two members does not. It needs a different design, such as two entries joined by your own repair process.

The mistake is to test only the happy path. Kill the process between two writes and look at what remains.

## Boundaries, trade-offs and anti-patterns

Some of these limits cannot be moved with money. So read them before you promise anything.

### When to use it

"So did we choose the wrong database?" Ashok asks.

"Not for carts," you say. "We only filed them under the wrong name."

Cosmos DB for NoSQL, with good partitioning, is an excellent choice when:

- **You read by key, at very large scale.** Carts, sessions, user profiles, device state, product pages. Most requests know the key and want one item or a few.
- **You need steady reads and writes in a few milliseconds around the world.** The platform handles copying to several regions.
- **The data for one request fits in one logical partition**: one user's cart, one product's details, one device's last hour.
- **Load comes in peaks but can be spread.** Flash sales, launches and daily cycles suit autoscale, if the peak spreads over many keys.
- **The structure differs between items.** Headphones and sofas have very different attributes. JSON with indexing that needs no fixed schema handles this well.
- **You want change events for free.** The change feed turns every write into a stream for copies, caches and search indexes (Chapter 8).

> **Why Cosmos DB for the carts, and not Azure SQL?** A cart is always read whole and by one shopper, without joins. In a flash sale, autoscale follows the peak, and the carts take no CPU from checkout. The price is the key: a wrong one costs a data move. Azure SQL can carry thousands of small requests a second too. **I'd change when** the team is new to Cosmos DB and the sale is close. [Duel in detail](#why-cosmos/h-cosmos-db-or-azure-sql)

### When NOT to use it

Use something else, or put Cosmos DB next to something else, when:

- **You need free-form relational queries and joins across entities.** Reports, finance and "look at the data any way" belong in Azure SQL, PostgreSQL or an analytics store. For this reason, ShopScale keeps orders and checkout in Azure SQL Database, and the ledger (money records) in PostgreSQL.
- **You need one ACID transaction across different partition keys.** Cosmos DB transactions stop at the logical partition. Moving money between two accounts with different keys needs a saga (a chain of steps with undo actions) or a different database.
- **Your busiest requests cannot name a key.** If the main query is "find items matching these five optional filters", every request goes to all partitions. For example: headphones, blue, in stock, four stars, with fast delivery. Use a search index, or change how you read the data.
- **One key value is naturally huge and naturally busy**, and you cannot split it into buckets or add a level. A single global counter is the classic example.
- **Data is small and traffic is low.** A few GB with little traffic is often simpler and cheaper in Azure SQL or PostgreSQL. The exception is when you need copies around the world.

### Hard boundaries and costs

You must design around these limits and costs:

| Limit | Value or behaviour | Result |
|---|---|---|
| Logical partition storage | 20 GB | Writes to that key fail when it is full. No automatic split. |
| Logical partition throughput | in practice 10,000 RU/s | One key can never go faster, however much you buy |
| Physical partition | 10,000 RU/s and 50 GB | Provisioned RU/s is divided evenly across them |
| Hierarchical keys | Up to 3 levels, set when the container is created | Choose at design time. Changing means a new container or a key change. |
| Changing a partition key | GA since 2026-06-02, but a data copy | Needs code changes, a switch-over plan and a rollback plan |
| Transactions | One logical partition | Consistency across keys needs sagas, or copies that are safe to update twice |
| `id` uniqueness | Per logical partition | The real primary key is the key plus `id` |
| Cross-partition queries | Cost grows with the number of partitions | A query that is fine with 3 partitions is painful with 60 |
| Burst capacity | Provisioned only, free, not guaranteed | Never size capacity around it |
| Priority-based execution | Not on serverless | Background-versus-shopper protection needs provisioned throughput |
| Item size | Limited (check the current docs for the maximum) | A list inside an item that grows forever will cause failure later |

These are the bad practices that cost ShopScale the most, and their fixes:

1. **One container per entity.** Fix: use one container for each group of related requests (Chapter 8). Add a `type` discriminator (a field that says what kind of item it is).
2. **Partition key by ownership** (`/merchantId`) **instead of by access** (`/userId`). Fix: apply the three tests to the busiest requests.
3. **Lookups by `id` without the key.** Fix: point reads with the key. Use `ReadManyItemsAsync` for groups.
4. **Raising RU/s to fix 429s.** Fix: look at the use of each partition first. If one range is at 100% and the others are quiet, more RU/s mostly buys capacity that stays unused.
5. **A first level with few values that is also the only level.** Fix: hierarchical keys.
6. **Logical partitions that grow without limit.** Fix: split by time or add a level, before the biggest value gets near 20 GB.
7. **Application retries on top of SDK retries.** Fix: let the SDK retry 429s. Add a circuit breaker (stops calls for a while after many failures) above it. Do not retry the whole page.

> **Mini-challenge:** Nisha asks whether the payments ledger should move from PostgreSQL to Cosmos DB "for scale". Each payment takes money from one account and adds it to another. Finance runs free-form reports every day. Use the lists above to answer.
>
> <details><summary>Answer</summary>
>
> No. Two points from "When NOT to use it" apply. First, the two accounts usually have different keys. So the transfer needs a transaction across logical partitions, which Cosmos DB does not offer. Second, free-form reports need joins. Keep the ledger relational, and build any very busy read views from it.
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

"Would SQL Server have had this problem too?" Vivek asks.

"A hot spot, yes," Rahul says. "But not a fixed limit for each partition."

Every database in ShopScale's systems splits data in some way. They differ in three things: who chooses the key, what a partition costs, and what happens when one gets busy.

**In plain English:** in SQL Server and PostgreSQL, you add partitioning to a working table to manage it better. In Cosmos DB, partitioning is how the database works. So you must design the key from the first day.

| Concern | Azure SQL Database and SQL Server | Azure Database for PostgreSQL flexible server | Azure Cosmos DB for NoSQL |
|---|---|---|---|
| **Unit of partitioning** | Table partitions on one server, split by a partition function (usually by range). Sharding across databases is your own work, or uses elastic database tools. | Declarative partitions (range, list, hash) on one server. Elastic clusters (managed Citus) spread tables across servers by a distribution column. | Logical partitions by partition key, placed on physical partitions automatically |
| **Main purpose of partitioning** | Easier management: switching and archiving data, skipping partitions that are not needed | Easier management and skipping partitions on one server. Growth across servers with elastic clusters. | Growing storage and throughput. It is how the database works. |
| **Who places data** | You, with the partition function | You, with partition bounds. Citus hashes the distribution column. | Cosmos DB hashes your key. You never see where it is stored. |
| **Limit per partition** | No limit of its own. The server's CPU, log write speed and disk speed are the limit. | No limit of its own on one server. A cluster has limits per server. | 20 GB and about 10,000 RU/s per logical partition. 50 GB and 10,000 RU/s per physical partition. |
| **Cost unit** | DTU or vCore (vCore recommended), plus storage | vCores and memory tier, plus storage | RU/s (manual or autoscale) or RUs consumed (serverless), plus storage |
| **Sign of a hot spot** | Many inserts fight over the last page (`PAGELATCH_EX` on a key that always increases). Log write limits. | Waiting on one busy row. One Citus server much busier than the others. | 429s on one partition key range while the container average looks low |
| **Hot-spot fixes** | A better clustering key, `OPTIMIZE_FOR_SEQUENTIAL_KEY`, hashed bucket keys (Chapter 1) | A better distribution column, keeping related data together, moving one tenant to its own server | Synthetic or hierarchical key, new key, priority, autoscale per partition |
| **Cross-partition query** | Normal. The optimiser (query planner) skips partitions if the filter allows. | Normal on one server. In Citus, the planner sends it to many servers. | Allowed, but you pay for each partition visited |
| **Transactions** | Full ACID across any tables in the database | Full ACID. Transactions across servers in Citus have some limits. | ACID inside one logical partition only |
| **Changing the key** | Rebuild the table on a new partition scheme. Online options differ. | Create the partitions again or move the data. Citus can rebalance shards while online. | Managed partition key change (GA), still a copy |

The main difference is in the basic idea. In Azure SQL and PostgreSQL, partitioning is an **extra improvement** on a table that already works. A bad partition plan makes some queries slower. For example, a report takes longer than it should.

In Cosmos DB, partitioning **is the design of the system**. A bad partition key limits your throughput and storage and multiplies your bill. For example, a third of one merchant's carts failed. No index can fix it.

To compare, here is "split the cart table by user" in each database. In Azure SQL, you would normally not partition a cart table at all. An index on `UserId` is enough for one server. If you did partition it, you would use hash buckets with a range scheme:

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

In PostgreSQL, the built-in syntax is simpler. An elastic cluster spreads the data across servers by one column:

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

In Cosmos DB, the partition key **is** the design. There is no `CREATE TABLE`. There are only the container's key paths and the item shape, shown in the next section. For more on PostgreSQL, see [Chapter 6](#db-postgres-scale). For how SQL Server uses pages and clustering keys, see [Chapter 1](#db-storage-internals) and [Chapter 2](#db-indexing).

> 🔗 **Deep dive:** for systems that use several databases together, see [Which Azure service for which model](#sd-storage-engines/h-which-azure-service-for-which-model). Also see the Services track's [Polyglot persistence: the right store for each job](#services-data/h-polyglot-persistence-the-right-store-for-each-job). The Services track also has a short page about the decision: [designing the Cosmos DB partition key](#services-data/h-designing-the-cosmos-db-partition-key-the-decision-you-can-t-easily-undo).

## Scripts and Azure tuning

These scripts create containers, read data cheaply and find the hot key.

> [!TIP]
> Read the request charge and measure before you design. Guesses about cost are often wrong.

### 1. Item shapes: before and after

Before, one cart was split into a header in `carts` and one item per line in `cartLines`, all keyed by merchant:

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

After, the cart is one item in `carts`. Its key is the shop front, then the shopper. The lines are stored inside it, with just enough product data copied in to show the page:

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

- `id` is always `"cart"`. A shopper has one open cart per shop front, and the key already identifies the shopper. The point read is `("cart", [tenantId, userId])`.
- `type` lets sessions and saved items live in the same logical partition (Chapter 8).
- `ttl` (in seconds, here 30 days) lets Cosmos DB delete abandoned carts for free, with no delete job. TTL needs `defaultTimeToLive` set on the container. Use `-1` to allow TTL per item with no default.
- The copied product data (`name`, `unitPrice`) is a planned duplicate (denormalisation). Chapter 8 shows how the change feed keeps it correct.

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

The Security track explains managed identity (the app signs in without a password) with keys turned off: [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings). The regions are illustrative.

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

The RU/s figures are illustrative. In production, create containers with Bicep or Terraform (infrastructure code tools), not from application code. Then the application's identity needs only data permissions.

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

The **RU budget per page** (25 RU here, illustrative) is the most useful safety rule that ShopScale added. "The bill went up" becomes "this request is over budget, and here are its diagnostics".

### 5. A calculated synthetic key for write-hot values

Before the hierarchical `carts` container existed, the team made an emergency fix for the flash-sale event stream. They used a bucketed key:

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

> **Watch out!** Do not use `string.GetHashCode()` for a partition key. In .NET, it gives different results in each process. So two instances would put the same cart in different buckets. Use a stable hash.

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

First turn on priority-based execution on the account, with a default priority level for requests that do not set one. Check the current docs for the exact property names in your SDK version.

### 7. Diagnostic logs: send them to resource-specific tables

Diagnostic settings decide what you can investigate later. Turn them on before an incident, not during it. Resource-specific mode writes each category to its own table. That is easier and cheaper to query than the old `AzureDiagnostics` table.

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

`DataPlaneRequests` can be very large on a busy account. Think about a cheaper table plan for it, and keep the partition key categories on the analytics plan. The [Observability and SRE track](#sre-story) covers the trade-offs.

### 8. KQL: name the hot key

Column names below only show the **shape. Check the current docs** for the tables in your workspace.

**Top partition keys by RU in the last hour.** Rahul wished he had had this query at 20:10:

```kusto
CDBPartitionKeyRUConsumption
| where TimeGenerated > ago(1h)
| where DatabaseName == "shop" and CollectionName == "carts"
| summarize TotalRU = sum(todouble(RequestCharge)) by PartitionKey, PartitionKeyRangeId
| top 10 by TotalRU desc
```

**Which operations and keys are rejected**, per minute:

```kusto
CDBDataPlaneRequests
| where TimeGenerated > ago(2h)
| where StatusCode == 429
| summarize Throttled = count(), RU = sum(RequestCharge) by bin(TimeGenerated, 1m), CollectionName, OperationName
| render timechart
```

**Logical partitions getting close to 20 GB**:

```kusto
CDBPartitionKeyStatistics
| where TimeGenerated > ago(1d)
| summarize SizeGB = max(todouble(SizeKb)) / 1024 / 1024 by CollectionName, PartitionKey
| where SizeGB > 10
| order by SizeGB desc
```

**The most expensive kinds of query**, joining run statistics to requests by activity id:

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

The query text is hidden by default. Check the current docs to see if and how you can show the full text. Be careful: query text can contain personal data.

### 9. Metrics: Normalized RU Consumption per partition

The **Normalized RU Consumption** metric would have shown the month 6 problem half an hour earlier, at the first 429. For each minute, it gives the highest percentage of provisioned RU/s used by any partition key range (or by the one you split on). 100% means at least one partition used its whole share in at least one second of that minute.

How to read it:

- **The container chart is near 100%. Split by `PartitionKeyRangeId`, one line is at 100% and the rest are low:** a hot partition. Fix the key.
- **All ranges are high together:** you really need more throughput. Autoscale or raise RU/s.
- **Short jumps to 100% with few 429s:** normal for a busy autoscale container. The SDK handles the few rejections.

**Kiran:** "So 100% isn't always bad?"

**You:** "Not for a second or two. But one line at 100% for 40 minutes, and the others at 20%? Then don't wait for the next shift."

An alert for ranges that stay hot. This only shows the shape; check the current docs for metric and dimension names:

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

Add a second alert on 429s that **the client still sees** after SDK retries (from Application Insights dependency data), because shoppers feel those.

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

Run it with items of real production size and the real indexing policy. Multiply each operation's RU by the number of times per second you expect at peak. Add the results. That is your RU/s budget. Do this for each page, and keep the budget next to the code.

### Production checklist

"Which line would have saved that Friday?" Kiran asks. The first one. Nobody had tested the key with real traffic.

- [ ] Every container's partition key passes the three tests for its **busiest** requests, proven with real traffic.
- [ ] The biggest value of every key is expected to stay well under **20 GB** for three years. If not, the key has a bucket or a second level.
- [ ] No single key value is expected to need more than a small part of **10,000 RU/s** at peak.
- [ ] Lookups by `id` use `ReadItemAsync` or `ReadManyItemsAsync` with the partition key. Code review rejects `WHERE c.id = @id` without a key.
- [ ] Each busy page or API has an **RU budget**, logged for each request, with diagnostics saved when it is exceeded.
- [ ] Containers are grouped by how data is read, not by entity. Data read together is stored together.
- [ ] The throughput mode is chosen from the measured peak-to-average ratio. Use autoscale with dynamic scaling where traffic has peaks.
- [ ] Background jobs use **low priority**. Priority-based execution is turned on for provisioned accounts.
- [ ] Burst capacity is turned on but **not counted** in capacity plans.
- [ ] Diagnostic settings send `PartitionKeyRUConsumption`, `PartitionKeyStatistics`, `DataPlaneRequests` and `QueryRuntimeStatistics` to Log Analytics in resource-specific mode.
- [ ] Alerts on **Normalized RU Consumption per partition range** and on client-visible 429s after retries.
- [ ] There is one SDK client (singleton). It uses direct mode and preferred regions, and it handles 429 retries. The application has no retry loop on top.
- [ ] There is a written plan for changing each container's key, even if you never use it.

## War stories

The first story is ShopScale's own. The other two happened elsewhere. Each one ends with a lesson you can reuse.

> **War story:** *The 18% that was 100%.* This is ShopScale's month 6, and it is the most common Cosmos DB incident. The container average said 18%. One partition key range said 100%. The team's first idea was to double RU/s. That would have doubled the bill and fixed nothing, because merchant 40017's logical partition was already at its physical partition's limit. **Lesson:** before you raise RU/s for 429s, split Normalized RU Consumption by partition key range. If one line is stuck high and the others are quiet, the problem is the key.

> **War story:** *The tenant that hit 20 GB on a Sunday.* A software company stored documents for many customers, partitioned on `/tenantId`. It worked for two years. Then the largest customer imported ten years of old files in one weekend. That tenant's logical partition reached 20 GB. Every write for that customer started to fail, while other customers were fine. The emergency fix was a new container with a hierarchical key (`/tenantId`, then `/documentYear`) and a backfill through the change feed. **Lesson:** forecast your biggest key value, not your average. Add a level before your biggest customer reaches the limit.

> **War story:** *The bucket count that was chosen by vibes.* A team chose the number by feeling, not by calculation. They split a busy device-data key into 1,000 synthetic buckets "to be safe". Writes spread very well. But the dashboard's query "last hour for this device type" now ran 1,000 single-partition queries at each refresh. The dashboard alone used more RUs than loading the data. They changed to 32 buckets, calculated from the measured peak write rate. **Lesson:** the bucket count balances write spread against read fan-out. Calculate it from your peak, with some extra room, and no more.

## Interview corner

Cover each answer and say your own aloud first.

"I'd like to hear one question back," Rahul says. "Somebody tells you 18% and 429s. If you ask 'which partition?', I'm already happy."

**Q1. A Cosmos DB container is provisioned at 60,000 RU/s and shows 18% average use, but the app gets 429s. What's happening and what do you do?**

Throughput is divided evenly across physical partitions, and a logical partition lives on one physical partition. So one busy key value can use up its partition's share (at most 10,000 RU/s) while the others are quiet.

I would confirm this with Normalized RU Consumption split by `PartitionKeyRangeId`. Then I would use `CDBPartitionKeyRUConsumption` in KQL to find the key. In the short term: point reads instead of fan-out queries, low priority for background jobs, and let the SDK retry.

In the long term: fix the key, with synthetic buckets, a hierarchical key or a managed key change. Raising RU/s is the last choice, because it mostly buys unused capacity on the quiet partitions. More in [Tier 2](#db-interview-tier2).

**Q2. What makes a good partition key?**

Many different values, an even spread of writes and storage at peak (not just on average), and the busiest queries include it. Then they become point reads or single-partition queries. There are two more checks: the biggest value stays well under 20 GB for years, and the key never changes for an item.

When no real property passes all of this, I build a synthetic key or use hierarchical keys. More in [Tier 1](#db-interview-tier1).

**Q3. Explain RU costs for a point read, a query and a write.**

A point read of a 1 KB item by `id` and partition key is the documented baseline of about 1 RU. A query costs at least a few RUs, even for one result, because the query engine runs.

A cross-partition query pays that minimum on every physical partition it visits. A write costs several times more than a read, because it updates the item, every indexed property and every copy. A smaller indexing policy lowers it.

I would measure exact numbers with `RequestCharge` on items of production size. More in [Tier 1](#db-interview-tier1).

**Q4. When would you use hierarchical partition keys instead of a synthetic key?**

I use them when queries often name the first level, but that level can be huge or busy. A tenant is the usual case. Hierarchical keys send prefix queries only to that tenant's partitions.

The 20 GB limit applies to the full path, so a big tenant can use many physical partitions. A synthetic bucket spreads writes in a similar way, but every read by tenant must ask all the buckets.

Hierarchical keys must be chosen when the container is created. So for an existing container, it is a migration. More in [Tier 2](#db-interview-tier2).

**Q5. Your partition key is wrong and the container holds 4 TB. Walk me through fixing it.**

Changing partition keys is GA, so I would use the managed copy, but I would treat it as a migration. First, design the new key and measure it on a sample. Then change every reader and writer to set and use the new key.

Run the copy at low priority. Catch up through the change feed. Check the counts and RU budgets.

Move the writers to the new container. Keep the old container read-only in case we must go back, then delete it. For how to move data with no downtime, see [Tier 3](#db-interview-tier3) and [Chapter 9](#db-schema-migrations).

## Check your understanding

1. A container has 80,000 RU/s and 8 physical partitions. What is the most that one partition key value can ever use?

<details><summary>Answer</summary>

10,000 RU/s. That is its physical partition's share, and also the maximum for any partition.

</details>

2. Why can raising RU/s and lowering it again make a hot key worse?

<details><summary>Answer</summary>

Raising it can split physical partitions. Lowering it does not join them again. The same RU/s is then divided across more partitions. So each partition's share, and the busy key's limit, goes down.

</details>

3. A point read for an item that exists returns 404. Name the two most likely causes.

<details><summary>Answer</summary>

A wrong partition key value (for example a number instead of a string, or different upper and lower case), or a wrong `id`. The item's identity is the pair.

</details>

4. Merchant 40017 peaks at 30,000 RU/s of writes and the merchant dashboard reads "all its carts" every minute. Synthetic bucket key or hierarchical key?

<details><summary>Answer</summary>

Hierarchical, if you can create a new container. The store's carts spread across partitions with no 20 GB tenant limit. The dashboard's prefix query goes only to that store's partitions. A bucket key would spread the writes too, but every dashboard refresh would ask all the buckets.

</details>

5. The SDK retries 429s, and the application also retries each page up to 3 times. What is the risk?

<details><summary>Answer</summary>

The attempts multiply under pressure. This adds load just when the partition is short of RUs. Keep the SDK's retries, remove the outer loop, and add a circuit breaker.

</details>

## Key takeaways

1. **A Request Unit is one combined unit of work.** About 1 RU for a 1 KB point read. Queries, writes and fan-out cost more. Measure with `RequestCharge`.
2. **RU/s is limited per physical partition per second.** The container average hides hot partitions.
3. **A logical partition is limited to 20 GB and about 10,000 RU/s.** Buying more cannot raise this.
4. **Choose the key by how data is read, not who owns it.** Many values, even writes and storage, and busy queries that include it.
5. **Synthetic keys and hierarchical keys** fix keys that fail one of the tests. Calculate bucket counts. Choose hierarchies when you create the container.
6. **Changing a partition key is GA, but it is still a migration.** Plan the code, the switch-over and the rollback.
7. **Burst capacity, priority-based execution and autoscale help with peaks.** They never fix a bad key.
8. **Find problems with Normalized RU Consumption per partition range and KQL over diagnostic logs.** Give every busy page an RU budget.

Next, [Chapter 8](#db-cosmos-modeling) takes the three new containers and goes deep on item modelling, the change feed, indexing policy and consistency levels. The words are in the [cheat sheet](#db-cheatsheet), and the whole story is on the [ShopScale story page](#db-story).

## Next steps

- [Chapter 8 · Advanced Cosmos DB modelling and consistency levels](#db-cosmos-modeling)
- [Interview bank · Tier 1, indexing, plans, isolation and NoSQL basics](#db-interview-tier1)
- [Database internals and latency cheat sheet](#db-cheatsheet)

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
- Microsoft Learn: [Transactional batch operations](https://learn.microsoft.com/azure/cosmos-db/transactional-batch)
