---
title: Ch 10 · Cosmos DB
track: Why This Service?
date: 2026-12-25
summary: When Cosmos DB is right and when it isn't. Partition keys, request units calculated by hand, consistency, regions, transactions and hot partitions, with a fair comparison with Azure SQL, PostgreSQL, Table storage, MongoDB and DynamoDB.
---

"I'd use Cosmos DB, because it scales." Interviewers hear this sentence every week, and then they ask: "At what number does your SQL database stop?" After this page, you can answer with numbers. You'll also know the one decision that you can't easily take back: the partition key.

## Learning objectives

After reading this page, you'll be able to:

- Say when Cosmos DB fits, and when a SQL database is the better answer
- Calculate request units and physical partitions by hand
- Test a partition key with three questions before you use it
- Choose a consistency level and explain its price
- Find and repair a hot partition and an expensive query
- Plan a move from SQL Server to Cosmos DB

## In short

**The choice:** take Cosmos DB when you read and write small documents **by a known key**, very often, with sharp peaks or in several regions.

**Not when:** you need joins, new questions every week, or transactions over many different things. Then Azure SQL or PostgreSQL is simpler and usually cheaper.

You pay for **request units** (RU), one currency for CPU, memory and disk work. Reading a 1 KB document by its key costs 1 RU.

The **partition key** decides how the data is spread over servers. One key value can hold at most 20 GB and serve at most 10,000 RU a second. A good key makes nearly every request go to one partition. A bad key makes one server hot while the others sleep, and more money doesn't repair it.

## The story

"Festival sale in five weeks," says Divya. "Last year the shop was slow for 20 minutes. This year, please not."

Rohan is ready. The laptop is already open. "I have a plan. We move the orders to Cosmos DB. It scales without limits."

"420,000 orders on that day," says Arjun. "How many is that in a second?"

Rohan types. "Five. No, that can't be right."

"It's right, as an average. Let's say 50 a second in the worst minutes."

"Fifty isn't much," says Rohan, a bit more quietly.

"For Azure SQL it's nothing special. So what was slow last year?"

Suresh knows, because Suresh was on call. "The carts. Everybody opens the cart, changes one thing, opens it again. The cart table and the order table share one database. The carts took all the CPU, and the orders waited."

"How many cart requests?"

"2,800 a second at the top. In a normal hour, a twentieth of that."

Arjun draws two boxes: orders and carts. "So one of these may be a case for Cosmos DB. Which one? And be careful. Azure SQL can do 2,800 small requests a second too." Arjun puts the pen down. "So why not simply a bigger SQL database?"

(Story numbers.)

## What it is

**Azure Cosmos DB** is a managed NoSQL database. It stores JSON documents, spreads them over many servers for you, and can copy them to other regions. Microsoft promises single-digit milliseconds: reads and writes under 10 milliseconds for 99 of 100 requests, inside one region.

The parts have simple names:

- An **account** has one web address, and you choose its regions there.
- A **database** groups containers.
- A **container** is like a table, but each document can have different fields.
- An **item** is one JSON document, at most 2 MB.

Think of a post office with a wall of boxes. If you know your box number, you walk to it and open it, and it doesn't matter if there are 1,000 boxes or a million. The box number is the partition key. The comparison stops fitting in one place: a real box stays where it is. Cosmos DB moves the boxes to new walls when one wall is full, and you don't notice.

The picture shows how one cart finds its place.

```mermaid
flowchart TB
  A["Cart of customer 88<br/>partition key customerId = 88"] --> H["Hash of the key"]
  H --> P1["Physical partition 1<br/>up to 50 GB and 10,000 RU/s"]
  H -.-> P2["Physical partition 2<br/>up to 50 GB and 10,000 RU/s"]
  P1 --> L1["Logical partition 88<br/>all items of customer 88"]
  P1 --> L2["Logical partition 512"]
  P2 --> L3["Logical partition 91"]
```

- A **logical partition** is all items with the same key value. It never gets split.
- A **physical partition** is the real server group behind it, with four copies of the data. Cosmos DB creates and splits these on its own.

**Which API?** Cosmos DB speaks several languages: NoSQL (its own, with SQL-like queries), MongoDB, Cassandra, Gremlin for graphs, and Table. For a new app, take the **API for NoSQL**. It gets new features first. The others help when you move an existing app.

Two names cause trouble in interviews. "Cosmos DB for MongoDB vCore" is now a separate service, **Azure DocumentDB**. And "Cosmos DB for PostgreSQL" is on its way out. Microsoft sends new projects to Azure Database for PostgreSQL with elastic clusters.

## Words you need

Most of the interview uses only these words.

| Word | Simple meaning |
|---|---|
| Partition key | The field that decides where an item lives |
| Logical partition | All items with one key value. At most 20 GB |
| Physical partition | The server group behind many logical partitions |
| RU | Request unit: the price of one operation |
| RU/s | How many RUs you may use in each second |
| Point read | Reading one item by its id and partition key. The cheapest read |
| Cross-partition query | A query without the key. It asks every physical partition |
| 429 | "Too many requests": you used more RU than you have in this second |
| Hot partition | One partition gets most of the traffic |
| Synthetic key | A key that you build from two fields |
| Hierarchical key | A key with up to three levels, such as city, then rider |
| Session token | A small mark that lets you see your own writes |
| ETag | A version mark on each item, against lost updates |
| Change feed | The list of changes in a container, which other code can read |

## The parts and settings

You decide some of these only once, so they come first.

| Setting | What it does | What I'd choose for the carts and why |
|---|---|---|
| API | The language of the account | NoSQL. Fixed for this account |
| Partition key | Spreads data and traffic | `/customerId`. Every request knows the customer. Fixed for this container |
| Capacity mode | Provisioned, autoscale or serverless | Autoscale, because the peak is 20 times the normal hour |
| Maximum RU/s | The ceiling of autoscale | 20,000. The sum is below |
| Consistency | How fresh a read must be | Session, the default level that people use most |
| Regions | Where copies live | One write region and one read region |
| Zone redundancy | Copies in several datacentres | On, set for each region |
| Indexing policy | Which fields get an index | Only what we filter on. By default every field has one, and each write pays for it |
| Time to live | Deletes old items for you | 30 days for a cart that nobody touched |
| Backup | Continuous or periodic | Continuous, to go back to a minute |
| Access | Keys or Entra ID | Managed identity with a data role, keys off |

The three capacity modes differ in what you pay for:

| Mode | You pay for | Limits | Take it when |
|---|---|---|---|
| Provisioned, manual | RU/s that you reserve, each hour | From 400 RU/s | Traffic is flat all day |
| Autoscale | The highest RU/s of each hour, between 10% and 100% of your maximum | Maximum from 1,000 RU/s | Traffic goes up and down |
| Serverless | RUs that you used | One region, 5,000 RU/s for each physical partition, no promise on speed | Test systems, small or rare traffic |

Microsoft's rule for autoscale: it saves money if you need the full maximum for 66% of the hours or less.

## The screens you should know

Look at the Data Explorer with its request charge, the scale settings, the consistency page and the insights per partition.

<!-- shots:start -->

**Cosmos DB.** Basics tab of the Create Azure Cosmos DB Account form.

<img src="shots/cosmos-create.webp" width="1400" height="782" loading="lazy" alt="Cosmos DB: Basics tab of the Create Azure Cosmos DB Account form.">

- **Capacity mode**: Serverless suits rare traffic, Provisioned suits steady load.
- **Global Distribution**: tab where extra regions are added.
- **Backup Policy**: tab that sets how data can be restored.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/05fe0634c8df2a78d3380856e00c51082219d034/articles/cosmos-db/nosql/media/create-account-portal/new-cosmos-account-page.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Cosmos DB.** New Container panel with partition key and manual throughput.

<img src="shots/cosmos-partition-key.webp" width="1200" height="1142" loading="lazy" alt="Cosmos DB: New Container panel with partition key and manual throughput.">

- **Partition key**: spreads data, a bad key gives hot partitions.
- **Container throughput (400 - unlimited RU/s)**: capacity reserved for this container.
- **Share throughput across containers**: containers in the database share RUs.
- **Unique keys**: stops two items with the same value.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/05fe0634c8df2a78d3380856e00c51082219d034/articles/cosmos-db/media/how-to-provision-container-throughput/provision-container-throughput-portal-sql-api.png">source</a>, 2021, made smaller. The portal changes over time.</p>

**Cosmos DB.** Default consistency page with the five levels.

<img src="shots/cosmos-consistency.webp" width="1206" height="527" loading="lazy" alt="Cosmos DB: Default consistency page with the five levels.">

- **STRONG**: always the newest data, higher latency.
- **SESSION**: a user reads their own writes, the usual choice.
- **EVENTUAL**: fastest and cheapest, data may be old.
- **BOUNDED STALENESS**: reads lag by at most a set amount.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/05fe0634c8df2a78d3380856e00c51082219d034/articles/cosmos-db/nosql/media/how-to-manage-consistency/consistency-settings.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Cosmos DB.** New Container panel with autoscale throughput on the database.

<img src="shots/cosmos-autoscale.webp" width="1200" height="1155" loading="lazy" alt="Cosmos DB: New Container panel with autoscale throughput on the database.">

- **Autoscale**: RUs follow traffic instead of a fixed number.
- **Database Max RU/s**: ceiling, it scales down to 10 percent.
- **Partition key**: choose it now, it cannot be edited later.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/05fe0634c8df2a78d3380856e00c51082219d034/articles/cosmos-db/nosql/media/how-to-provision-autoscale-throughput/create-new-autoscale-container.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Cosmos DB.** Replicate data globally page with write and read regions.

<img src="shots/cosmos-global-regions.webp" width="1400" height="359" loading="lazy" alt="Cosmos DB: Replicate data globally page with write and read regions.">

- **Multi-region writes**: users can write in the nearest region.
- **Availability Zone**: copies inside one region survive a zone loss.
- **Service-Managed Failover**: Azure moves writes if the region fails.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/05fe0634c8df2a78d3380856e00c51082219d034/articles/cosmos-db/media/how-to-manage-database-account/replicate-data-globally.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Cosmos DB.** Insights chart showing one hot partition.

<img src="shots/cosmos-hot-partition.webp" width="1400" height="379" loading="lazy" alt="Cosmos DB: Insights chart showing one hot partition.">

- **Normalized RU Consumption (%) By PartitionKeyRangeID**: shows uneven load between partitions.
- **Insights (preview)**: ready charts for throughput and latency.
- **Alerts**: get told before requests are throttled.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/05fe0634c8df2a78d3380856e00c51082219d034/articles/cosmos-db/nosql/media/troubleshoot-request-rate-too-large/split-norm-utilization-by-pkrange-hot-partition.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Amazon DynamoDB.** This form makes a key-value table that grows without servers to manage.

<img src="shots/aws-dynamodb-create.svg" width="760" height="874" loading="lazy" alt="Amazon DynamoDB: This form makes a key-value table that grows without servers to manage.">

- **Partition key**: spreads data, so choose many different values.
- **Sort key**: orders items inside one partition for range queries.
- **Read/write capacity settings**: on-demand for unknown load, provisioned for steady.
- **Deletion protection**: stops an accidental table delete.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/rbac-create-table.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

<!-- shots:end -->

## Request units by hand

This is the sum that interviewers like. You need three prices, and you can remember them.

| Operation | Price | Source of the number |
|---|---|---|
| Read 1 item of 1 KB by key | 1 RU | Microsoft |
| Read 1 item of 100 KB by key | 10 RU | Microsoft |
| Insert 1 item of 1 KB without indexes | about 5.5 RU | Microsoft |
| Replace an item | twice the insert | Microsoft |
| Ask one more physical partition in a query | 2 to 3 RU | Microsoft |

So a write costs much more than a read, and each index makes it more expensive. Always check the real price: every answer has a **request charge** in it.

**The carts in the festival peak.** One cart is 3 KB. The team measured 2 RU for a read and 20 RU for a write (story numbers).

1. Reads: 2,000 a second × 2 RU = 4,000 RU/s.
2. Writes: 800 a second × 20 RU = 16,000 RU/s.
3. Together: **20,000 RU/s**.
4. Partitions for the traffic: 20,000 ÷ 10,000 = 2.
5. Partitions for the size: 2 million carts × 3 KB = 6 GB, and 6 ÷ 50 is less than 1.
6. Take the larger number: **about 2 physical partitions**.

"The writes are 80% of the bill," says Seema. "Do we need all of them?" That is the right question. If the app saves the cart two seconds after the last click, many writes disappear.

**What the normal hour costs:** a twentieth is 1,000 RU/s, but autoscale never goes below 10% of the maximum. So you pay for 2,000. After the festival, you lower the maximum.

**What a second region costs:** the RU/s exist in every region. At the peak, 20,000 RU/s in two regions can be 40,000 on the bill. In accounts created after September 2024, autoscale follows each region and partition alone, so a quiet second region costs less.

> **Mini-challenge:** a container holds 180 GB and has 24,000 RU/s. How many physical partitions will it have at least, and how much can each one serve?

<details><summary>Answer</summary>

By size: 180 ÷ 50 = 3.6, so 4. By traffic: 24,000 ÷ 10,000 = 2.4, so 3. The larger one counts: 4 partitions. The RU/s are divided evenly, so each one gets 6,000 RU/s. If one customer needs 8,000, that customer gets 429 errors, although the container as a whole is half empty.

</details>

## Choosing the partition key

The key can't be changed in place. So test it with three questions first:

1. **Many values?** Two million customers are good. Eleven cities are not.
2. **Even traffic and even size?** No value may come near 20 GB or 10,000 RU/s.
3. **Do most requests know it?** If not, each request asks all partitions.

### A key that fails: the rider's trail

9,000 riders send their place every 5 seconds, 1,800 events a second. Support wants to see the last 24 hours when a customer says "nobody came". Assume 1 KB and 7 RU for each write (story numbers).

- Traffic: 1,800 × 7 = 12,600 RU/s.
- Size: 155 million items a day, about 156 GB.
- Partitions: 156 ÷ 50 gives 4, and each one gets 12,600 ÷ 4 = **3,150 RU/s**.

Now two candidates for the key. Assume that 30% of the riders work in Mumbai.

| Question | Key `/city` | Key `/riderId` |
|---|---|---|
| Values | 11 | 9,000 |
| Biggest value, traffic | 540 writes × 7 = 3,780 RU/s, more than the share of 3,150 | 1.4 RU/s |
| Biggest value, size in a day | 47 GB. The limit of 20 GB is reached after about 10 hours | 17 MB |
| "Show rider 88 since 17:00" | Reads through a whole city's partition | One partition |

With `/city`, everything works in the test. About ten hours after the launch, writing stops for Mumbai. That's why a partition key needs a sum, and not a feeling.

But is Cosmos DB right for the trail at all? If nobody opens it while the order is running, [Event Hubs](#why-events) with files in a data lake is cheaper. Cosmos DB is right when support must open one rider's trail in a moment. The current place of each rider is a third case. That's one small value, always overwritten, and it belongs in [Redis](#why-redis).

### When no single field is good

- **Synthetic key:** build one from two fields, for example `riderId-date`. Or add a number: `mumbai-07`. This spreads writes, but a question about all of Mumbai must now ask every number.
- **Hierarchical key:** up to three levels, for example `/city`, then `/riderId`. One city can grow over 20 GB. A query by city goes only to the partitions that hold this city.
- **Global secondary index:** a second, read-only copy of the container with another key. Cosmos DB keeps it up to date, a little later. It costs its own storage and RUs.

**A bad favourite is the date.** Every write of today goes to one partition, and yesterday's partitions sleep.

> **Mini-challenge:** sellers look at their own orders of today. Mango Basket has 4,000 sellers, and one of them makes 35% of all orders. Is `/sellerId` a good key for a container of seller orders?

<details><summary>Answer</summary>

It passes questions one and three: many values, and every request knows the seller. Question two is the problem, because one seller is much bigger. So do the sum for this seller, in RU/s and in GB. If the seller stays far below 10,000 RU/s and 20 GB, the key is fine. If not, take a hierarchical key: `/sellerId`, then `/orderId`. The other 3,999 sellers lose nothing.

</details>

More on this in [Cosmos DB partitioning and RU economics](#db-cosmos-partitioning).

## Why this one, and not that one

First ask about the **questions** that your app puts to the data. If you can write down the five most common ones and each one knows a key, NoSQL works. If people invent new questions, SQL works.

The table compares the usual rivals, as of December 2026. Limits change, so check them before you design close to one.

| | Cosmos DB for NoSQL | Azure SQL Database | PostgreSQL flexible server | Table Storage | Azure DocumentDB |
|---|---|---|---|---|---|
| Data | JSON documents | Tables | Tables, and JSON columns | Key and simple fields | JSON documents, MongoDB style |
| Joins | Only inside one document | Yes | Yes | No | Yes, in pipelines |
| Transaction over | One partition key value, 100 operations, 2 MB. Several keys: a preview | The whole database | The whole database | One partition, 100 entities | Several documents |
| How it grows | More partitions, by itself | A bigger server, more read copies, or your own sharding | The same, or elastic clusters | More partitions, by itself | First a bigger server, then shards |
| Largest row or item | 2 MB | A value up to 2 GB | Depends on the type | 1 MiB | 16 MB |
| Largest database | No limit | 128 TB with Hyperscale | 64 TiB with Premium SSD v2 | 500 TiB per table | 32 TB per node, then shards |
| Writing in several regions | Yes | No, one place writes | No, one place writes | No | No |
| Promise for uptime | 99.999% with several regions | Less, depends on tier and zones | Less, depends on zones | At least 99.9% | 99.995% |
| Who patches | Microsoft | Microsoft | Microsoft | Microsoft | Microsoft |
| You pay for | RU/s or RUs, storage, each region | Cores per hour, storage | Cores per hour, disk | Storage and requests | Cores per hour, storage |

### Cosmos DB or Azure SQL?

**The choice:** orders and payments stay in Azure SQL. The carts go to Cosmos DB.

**The facts that decide:**

- A cart is read and written whole, always by customer. No join, no report.
- The peak is 20 times the normal hour. Autoscale follows at once and without a person. A SQL database needs a bigger size, planned before the sale, or serverless compute within a range.
- Carts can no longer take CPU from the orders. For Mango Basket, this is the strongest reason.
- An order touches stock, payment and invoice rows together. In SQL, one transaction covers them all. In Cosmos DB, a normal transaction ends at one key value.

**What you pay:** a second kind of database for 14 developers. And the risk of a wrong key, which costs a data move.

Be fair here, because the interviewer will be: 2,800 small requests a second are not too much for Azure SQL. A **separate** SQL database for carts would also protect the orders.

**I'd change my mind when** the team has never run Cosmos DB and the sale is five weeks away. Then I'd take a separate Azure SQL database for the carts now, and look again after the festival. I'd also stay with SQL if the business wants reports over the carts every day.

### Cosmos DB or PostgreSQL?

**The choice:** Cosmos DB for the carts, PostgreSQL if we wanted documents **and** joins in one place.

**The facts that decide:** PostgreSQL has a `jsonb` column type with indexes, so flexible fields alone are no reason for Cosmos DB. One server takes all the writes. When it isn't enough, elastic clusters split tables over several nodes, but you choose the key and plan the nodes. Cosmos DB does the splitting alone.

**What you pay:** for PostgreSQL, cores by the hour, also in a quiet night. For Cosmos DB, at least 10% of the maximum. PostgreSQL also runs on every cloud. Your Cosmos DB code doesn't.

**I'd change my mind when** we must be able to leave Azure, or when the data has many relations and stays under some terabytes. That is the normal case for most apps.

### Cosmos DB or Table Storage?

**The choice:** Table Storage for simple lookups, such as a voucher code with its status.

**The facts that decide:** Table Storage has one index, on partition key and row key. A partition gives about 2,000 entities a second, and nobody promises a latency. Cosmos DB indexes every field and promises under 10 milliseconds. You can move later, because Cosmos DB has a Table API.

**What you pay:** Table Storage has no hourly charge for capacity, only storage and requests.

**I'd change my mind when** every checkout waits for this lookup and needs a promised latency. Also when we must search by a second field.

### Cosmos DB or MongoDB?

**The choice:** for a new Azure app without MongoDB code, Cosmos DB for NoSQL. For an app that already speaks MongoDB, **Azure DocumentDB**.

**The facts that decide:** DocumentDB uses servers with cores, like the MongoDB that your team knows. Its strong side is long aggregation pipelines and transactions over several documents. Cosmos DB's strong side is growth without a plan, and several regions that write. There is also Cosmos DB for MongoDB with RUs. Take it if you want RUs and need the MongoDB drivers. MongoDB Atlas is the product from MongoDB itself, and it runs on all big clouds.

**I'd change my mind when** the app has 200 aggregation queries and works well. Then I don't rewrite it for a nicer scaling story.

### Cosmos DB or a cache?

Some teams use Cosmos DB for user sessions. It works: time to live deletes old sessions, and they survive a restart. Redis answers faster, but it can lose data. If you already have one of them, use it. Don't add a new service only for sessions. More in [Redis and caching](#why-redis).

## Consistency: how fresh must a read be?

Cosmos DB has several copies of each item. The **consistency level** says how old a read may be. There are five, from strict to relaxed.

| Level | What a reader sees | Price | Example at Mango Basket |
|---|---|---|---|
| Strong | Always the last written value, in every region | Reads cost double. Writes wait for the other regions | A voucher that may be used once |
| Bounded staleness | Old by at most a set time or number of versions | Reads cost double | A stock display in a second region |
| Session | You always see your own writes. Others may see them later | Normal | Carts |
| Consistent prefix | Maybe old, but a transaction is never seen in half | Normal | Order status for the call centre |
| Eventual | Maybe old, no promise about order | Normal | Count of likes on a recipe |

- **Session** is the usual answer. The SDK keeps a session token and sends it with each read. If you create a new client for every request, you lose the token, and customers miss their own changes.
- With strong consistency in several regions, a write takes two round trips between the two farthest regions, plus 10 milliseconds. With 40 milliseconds between regions, that's about 90.
- Strong consistency can't be combined with several write regions.
- **Causal consistency** is a level that other databases name: an answer is never seen before its question. Session gives you this inside one session.

**What about a bank?** Interviewers expect "strong", and that is only half of the answer. Fresh reads don't stop two people from spending the same money. For that you need a transaction or an ETag check. I'd keep the ledger in a SQL database. In Cosmos DB, I'd put the account and its bookings under one key, use strong consistency, and write with a batch and an ETag.

## Transactions and lost updates

A **transactional batch** writes up to 100 operations, all or nothing. All of them must have the same partition key value. The batch may be 2 MB and take 5 seconds.

This code moves a cart into a saved list, in one step, and only if nobody changed the cart since we read it.

```csharp
var key = new PartitionKey(customerId);
var cart = await container.ReadItemAsync<Cart>(cartId, key);   // point read

var batch = container.CreateTransactionalBatch(key)
    .CreateItem(SavedList.From(cart.Resource))
    .DeleteItem(cartId, new TransactionalBatchItemRequestOptions { IfMatchEtag = cart.ETag });

using var result = await batch.ExecuteAsync();
if (result.StatusCode == HttpStatusCode.PreconditionFailed)
    return Results.Conflict("The cart has changed. Load it again.");
if (!result.IsSuccessStatusCode)
    throw new InvalidOperationException($"Batch failed: {result.StatusCode}");

logger.LogInformation("Cart saved, {Charge} RU", result.RequestCharge);
```

If a step needs two different keys, a batch can't do it. Since June 2026 there are **distributed transactions** over several keys and containers, but only as a preview: one write region, up to 100 operations, no SLA.

So in production you still use a saga or the change feed, with steps that can be repeated safely. See [design questions](#why-architecture).

## Regions: staying up and being near

You can add a region with one setting. What you get depends on who writes.

```mermaid
stateDiagram-v2
  [*] --> Normal
  Normal: One region writes, both read
  Lost: Write region is down
  Moved: Second region writes
  Repair: First region comes back as a reader
  Normal --> Lost: outage
  Lost --> Moved: forced failover, or automatic
  Moved --> Repair: Microsoft brings it back
  Repair --> Normal: planned change of the write region
```

- **Reads** go on at once, if the SDK has a list of preferred regions.
- **Writes** need a failover. A forced failover, started by you, usually takes seconds. The service-managed one can take an hour or more, because Microsoft must first declare the outage. **Per-partition automatic failover** is the newer way: only the broken partitions move. It belongs to the Business Critical tier.
- **Data loss:** with session, consistent prefix or eventual, up to 15 minutes in the documents, usually far less. With strong, zero.
- **Multi-region write** lets every region write. An account like this is in the Business Critical tier. Users in each place get fast writes, and no failover is needed. But two regions can change the same item at the same time. By default the **last write wins**, and the other change is gone. You can write your own merge rule, only when you create the container.

Mango Basket sells in one country. One write region and one read region are enough. For a shop on three continents, I'd choose multi-region write and a design where each customer's data is written near home, so conflicts are rare.

## The same job on AWS

The twin is DynamoDB. The way of thinking is the same: questions first, key second.

| Topic | Cosmos DB | DynamoDB | What it means |
|---|---|---|---|
| Key | Partition key and id | Partition key and sort key | The sort key gives you ranges, such as "orders since May" |
| Item size | 2 MB | 400 KB | Large carts or logs may not fit |
| Limit of one partition | 10,000 RU/s | 3,000 read units and 1,000 write units | Both can get hot |
| Index | Every field, unless you say no | None, until you create one | Cosmos DB: easy queries, dearer writes |
| Transaction | One partition key value. Several keys are a preview | Up to 100 items, also in different tables | A real advantage of DynamoDB today |
| Consistency | Five levels | Eventual or strong for each read | Fewer choices, easier to explain |
| Several regions | Multi-region write, but never with strong consistency | Global tables, also with strong consistency over three regions | Both can write everywhere |
| Pay by use | Serverless, one region only | On-demand, also with global tables | DynamoDB is freer here |

The surprise for Azure people is the transaction. In DynamoDB, an order and a stock item with different keys can change together. In Cosmos DB, this is still a preview. The surprise for AWS people is the index: in Cosmos DB, a query on any field works on the first day, and the write bill shows the price later.

## When it breaks

| Situation | First look | First action | Lasting repair |
|---|---|---|---|
| Many 429 errors, but the container is only 40% used | Normalized RU consumption **per partition** | Raise the RU/s for the moment. Let the SDK wait and retry | Better key: synthetic or hierarchical |
| 429 errors on all partitions | Total RU/s, and which operation grew | Raise the autoscale maximum | Cheaper queries, fewer writes, a cache |
| One query costs 800 RU | Query metrics: documents retrieved against documents returned | Add the partition key to the query, add the missing index | A model that fits the question |
| "Partition key reached maximum size" | Size per logical partition | Ask support for a temporary higher limit, delete old items | Hierarchical key and time to live |
| Customers don't see their own change | Is there one `CosmosClient` for the whole app? Does the load balancer change the server? | One client per app, pass the session token on | The same, as a test |
| After a big import, single partitions are slow | Number of physical partitions | Merge partitions (still a preview), if your account supports it | Don't raise RU/s ten times for one import |
| The write region is down | Azure status, SDK logs | Forced failover | A plan that you practise |

**Why an import can make you slower.** For the import you raise a container to 100,000 RU/s. It now has 10 physical partitions. Then you go back to 10,000 RU/s. The partitions stay, and each one gets only 1,000 RU/s. The import also sets a lower limit for the future: a hundredth of the highest manual value, or a tenth for an autoscale maximum.

## Questions they really ask

### Basics

**Container, item, partition: explain them to a SQL developer.**

<details><summary>Answer</summary>

A container is like a table without fixed columns. An item is one JSON document, like a row that can also hold its child rows. The partition key is the column that decides on which server the row lives. In SQL you'd call it a shard key. The pair of partition key and id is unique, like a primary key.

</details>

**What is a container in Cosmos DB?**
<details><summary>Answer</summary>

A container holds the items of Cosmos DB, like a table holds rows. It has a partition key, which decides where each item is stored.

The items don't need the same fields, so an order and its invoice can sit side by side. Most settings belong to the container: the indexes, the time to live and usually the request units per second.

I don't make one container for each type of data, as I'd do with tables. Things that are read together by the same key go into one container. The limit: the partition key can't be changed in place. A new key means a new container and a copy of the data.

</details>

**What is an item in Cosmos DB?**
<details><summary>Answer</summary>

An item is one JSON document in a container, for example one order with its lines. It has an `id` and a partition key value, and both together make it unique.

In a SQL table, the order would be one row and its lines would be more rows. Here they can live in one item, so one read brings everything. If I know the id and the key, that read is the cheapest one.

The limit is 2 MB for each item. So I don't put a list inside that grows forever, such as all reviews of a product. And even a small change costs about as much as writing the whole item.

*Also asked as: "What is an item?"*

</details>

**What's a point read, and why does everybody talk about it?**

<details><summary>Answer</summary>

It reads one item by id and partition key, with `ReadItemAsync`. No query engine runs, so 1 KB costs 1 RU. The same item through a query costs about three times as much. At 2,000 reads a second that's a big difference. So I design the busiest requests as point reads.

</details>

**Can Cosmos DB do transactions?**
<details><summary>Answer</summary>

Yes, but only inside one partition key value. A transactional batch writes up to 100 operations, all or nothing, for example an order and its lines with the same order ID. A stored procedure has the same border.

Over two partition keys there's no common transaction. Then I choose the key so that things which change together lie together. If that isn't possible, I use small steps with a correction for each one, a saga. If nearly every write needs several things at once, Azure SQL is the better choice.

*Also asked as: "Does Cosmos DB support transactions?"*

</details>

**What's more expensive, a read or a write?**

<details><summary>Answer</summary>

A write. A point read of 1 KB is 1 RU. An insert of 1 KB is about 5.5 RU without indexes, and more with them. A replace costs double the insert. But a bad query beats both: it can cost hundreds of RUs. So first I look at queries without a partition key, then at writes with too many indexes.

</details>

**What's a cross-partition query? Is it always bad?**

<details><summary>Answer</summary>

It has no partition key in the filter, so every physical partition gets the question. "All orders over 10,000 rupees" with the key `customerId` is an example. Each extra partition adds 2 to 3 RU. For two partitions or a rare admin page, that's fine. For a page that opens 500 times a second on 40 partitions, it's a design mistake.

</details>

**What consistency levels does Cosmos DB provide?**
<details><summary>Answer</summary>

Five, from strict to relaxed: strong, bounded staleness, session, consistent prefix and eventual. The stricter the level, the fresher the data, but reads cost more or writes take longer.

Strong always shows the last written value. Bounded staleness may be old, but only up to a limit that I set. With session, users see their own writes at once. Consistent prefix never shows a transaction in half. Eventual promises only that all copies agree at some time.

I start with session, because it's right for most apps and reads cost the normal price. Reads with strong or bounded staleness cost double. And strong can't be combined with several write regions.

</details>

**Which consistency level of Cosmos DB fits a banking application?**
<details><summary>Answer</summary>

Strong consistency for balances and payments, with one write region. Everybody then reads the last written value, and an old balance can't approve a payment.

The price is time and money. Reads cost double, and with several regions each write waits for the others. So the list of old bookings or the branch finder can use session.

But strong alone isn't enough. Two payments can read the same fresh balance at the same moment. So the account and its bookings get one partition key. I write them in one batch with an ETag check. If a booking must cover many accounts, I'd keep the ledger in a SQL database.

*Also asked as: "Which Cosmos DB consistency level do you use for a bank?"*

</details>

### Design

**Design an online shop with Cosmos DB.**

<details><summary>Answer</summary>

I start with the questions. "My cart" and "my orders": one container with key `customerId`, items of type cart and order. An order holds its lines inside, because they're always read together. "One product page": a products container with key `productId`. Search goes to Azure AI Search, not to the database.

For "all orders of a seller today", I use the change feed to fill a second container with key `sellerId`. Payments stay in SQL. Then I calculate RUs for the peak and choose autoscale.

*Also asked as: "How do you design a Cosmos DB database for an e-commerce application?"*

</details>

**How do you decide between embedding and referencing?**

<details><summary>Answer</summary>

Embed what is read together, belongs to one parent and has a natural limit: the lines of an order. Reference what changes alone, is shared or grows forever: the reviews of a product. The rule behind it: a document must stay small, because each change writes the whole document again and pays for it.

</details>

**An app for users on three continents. How do you set it up?**

<details><summary>Answer</summary>

Regions near the users, zone redundancy where it exists, and the SDK's list of preferred regions. Then the main question: must users write fast everywhere? If no, one write region with automatic failover is simpler. If yes, multi-region write with session consistency, which belongs to the Business Critical tier.

Then I design against conflicts: each user is written in one home region, and shared counters become separate items per region. RU/s are paid in every region, so I tell the customer the price of the third one.

*Also asked as: "How do you design Cosmos DB for an application that is globally distributed?"*

</details>

**How does Cosmos DB provide high availability?**
<details><summary>Answer</summary>

It keeps four copies of the data in each region, and it can copy everything to more regions. If a server, a zone or a whole region fails, another copy goes on.

A broken server needs no action from me. For a lost zone, I switch on zone redundancy, so the copies stand in different zones. For a lost region, I add a second one. Reads go on there at once, if the SDK knows the preferred regions. Writes need a failover, or several write regions.

With several regions, Microsoft promises 99.999% availability. The limit: copies don't help against a wrong delete. For that I need the continuous backup.

</details>

**What is multi-region write in Cosmos DB?**
<details><summary>Answer</summary>

Every region of the account accepts writes, not only one. Users write to the region near them, so writes are fast, and a lost region doesn't stop the others.

Cosmos DB copies each write to the other regions a moment later. That's why two regions can change the same item at the same time. By default the last write wins, and the other change is gone. I can set my own merge rule, but only when I create the container.

I avoid most conflicts with one home region for each user. The limit: strong consistency isn't possible with this. It also needs the Business Critical tier. If users in one place write and the others mostly read, one write region is simpler.

*Also asked as: "What is multi-region write?"*

</details>

**What is automatic failover in Cosmos DB?**
<details><summary>Answer</summary>

When the write region is lost, Cosmos DB makes another region the write region, and nobody has to press a button. I must switch this on before and set the order of the regions.

Microsoft calls this service-managed failover. It isn't quick: Microsoft must first declare the outage, and that can take an hour or more. If I can't wait, I start a forced failover myself. The newer way is per-partition automatic failover, which moves only the broken partitions. It belongs to the Business Critical tier.

One point decides the data loss. With session consistency, the last writes may not have reached the second region yet. With strong consistency, nothing is lost. If all regions write, no failover is needed.

*Also asked as: "What is automatic failover?"*

</details>

**Tenants of a software product: one container or many?**

<details><summary>Answer</summary>

For many small tenants, one container with the tenant in the partition key, best as the first level of a hierarchical key. For a few large tenants with their own rules, regions or keys: one account per tenant. Microsoft advises against a container per tenant. It hits the limit of 500 databases and containers in one account.

</details>

### Trouble

**A query uses far too many RUs. What do you check, in order?**

<details><summary>Answer</summary>

One: is the partition key in the filter? Two: could it be a point read? Three: the query metrics. If it retrieves 60,000 documents and returns 10, an index is missing or a function in the filter can't use it. Four: composite index for an `ORDER BY` on two fields.

Five: size. Select only the fields I need, page the result, and move big text to blobs. Six: how often does it run? A cache may help. I measure the request charge before and after each step.

*Also asked as: "A query in Cosmos DB is consuming too many RUs. What do you check?"*

</details>

**How do you lower RU costs in general?**

<details><summary>Answer</summary>

Point reads in place of queries. The key in every query. An indexing policy with only the fields that we filter on. That alone makes writes cheaper. One trap: if you exclude everything and then include some paths, include the partition key path too, or queries on it get expensive.

After that: smaller documents, session and not strong, time to live for old data, a cache for hot items. Lowering the RU/s comes last.

</details>

**You have a hot partition in production. What do you do today, and what next month?**

<details><summary>Answer</summary>

Today: find the hot key in the metrics and logs. Raise the RU/s, if that key is still under 10,000. Mark background jobs as low priority, and cache the hot item. Next month: a new key. For writes, a suffix spreads one value over, say, 16. For one big tenant, a hierarchical key. For reading by a second field, a global secondary index. Then I move the data to the new container.

*Also asked as: "Cosmos DB has a hot partition. How do you fix it?"*

</details>

**Can you change the partition key later?**

<details><summary>Answer</summary>

Not in the same container. The portal has a "change partition key" function, but behind it, Cosmos DB copies everything into a new container. It works offline or online, and for containers under 4 TB and 1 million RU/s. Then the app switches to the new one. Also, one item can't change its key value. You create a new item and delete the old one, and these two steps aren't one transaction.

</details>

### Moving and deciding

**Move a SQL Server database to Cosmos DB. How?**

<details><summary>Answer</summary>

First I ask why, because table by table copying gives the worst of both. Then:

1. List the most common requests with their numbers.
2. Design documents: order plus lines in one item, for example with `FOR JSON` in the export query.
3. Choose the key, calculate RUs, test with real volume.
4. Copy the history with Azure Data Factory or Spark.
5. Send new changes too, with change data capture or an outbox.
6. Read from both and compare. Then switch reading, then writing.
7. Keep the old database for a way back.

What needs joins or reports stays in SQL, or goes to an analytics copy.

</details>

**Why would you choose Cosmos DB and not SQL Server?**
<details><summary>Answer</summary>

When the app always reads and writes small documents by a known key, in very large numbers. Cosmos DB spreads them over many servers by itself, and it can write near the users in several regions.

Three more reasons: the fields can differ from item to item. Autoscale follows sharp peaks. And reads by key stay under 10 milliseconds for 99 of 100 requests. In SQL Server, one server takes all the writes, or I build the sharding myself.

The limit is new questions. Joins over many tables, free reports and wide transactions stay in SQL Server. If I can't name the partition key and the five most common reads, I don't choose Cosmos DB.

*Also asked as: "When is Cosmos DB the better choice over SQL Server?"*

</details>

**When would you clearly not use Cosmos DB?**

<details><summary>Answer</summary>

Reports with many joins. A ledger with rules over many accounts. A small internal app with 50 users, where any SQL database is easier. A team that can't name its questions yet. And large files: they belong in Blob Storage, with only a link in the item.

</details>

**How do you run reports on data in Cosmos DB?**

<details><summary>Answer</summary>

Not on the live container, because each report takes RUs from customers. I mirror the data to Microsoft Fabric and run the report there. Synapse Link was the earlier way. Microsoft no longer supports it for new projects. For one fixed number, such as orders per hour, a small summary item that the change feed updates is enough.

</details>

## Say it in an interview

**1. "Why Cosmos DB for the cart, and not Azure SQL?"**

> "The need is simple: read and write one cart by customer, 2,800 times a second in the festival, and a twentieth of that on a normal evening. There are no joins and no reports. Cosmos DB fits because every request knows the key, and autoscale follows the peak without a person. Also, the carts can't slow down the orders any more. SQL could do this load too, and I'd say that openly. The reason is the sharp peak and the separation, not a magic limit. I'd stay with a separate SQL database if the team has no time to learn. Also if the business wants new reports on the carts every week."

**2. "How do you choose a partition key?"**

> "I ask three things. Does it have many values? Is the traffic and the size even, with no value near 20 gigabytes or 10,000 request units a second? And do most requests know it? Then I do a sum for the biggest value. For rider positions, the city looks natural. But 30% of the riders are in one city. That value needs more than its partition can give, and it passes 20 gigabytes after about ten hours. The rider's ID has 9,000 values and tiny traffic each, and the support page always knows the rider. If the biggest customer is too big for one value, I use a hierarchical key."

**3. "Which consistency level would you take?"**

> "Session, unless I hear a reason. Customers see their own changes at once, others see them a moment later, and reads cost the normal price. Strong consistency doubles the price of reads, and with several regions every write waits for the other side. So I ask who gets hurt by an old value. For a cart, nobody. For a voucher that can be used once, somebody does. But there I also need a conditional write with an ETag, because a fresh read alone doesn't stop two people at the same moment. For money I'd rather keep the ledger in a relational database."

## Check your understanding

**1. A sensor platform: 50,000 devices, each sends 1 KB every 10 seconds. The app shows one device's last day. Cosmos DB or Azure SQL, and which key?**

<details><summary>Answer</summary>

5,000 writes a second, simple documents, always one device: Cosmos DB fits. Key: `deviceId`. It has many values, even traffic and every request knows it. Add time to live. One day of a device is 8,640 KB, so 20 GB is far away. If nobody reads the live data, files in a data lake are cheaper.

</details>

**2. An HR app for 300 employees with 40 tables and many reports. The architect wants Cosmos DB "for the future".**

<details><summary>Answer</summary>

Azure SQL Database or PostgreSQL. Many relations, new questions, little traffic. Nothing here needs partitions. "The future" isn't a number. Ask at what load the SQL database would stop, and you'll see that it's far away.

</details>

**3. A container has the key `/orderDate`. During the sale there are 429 errors, but the total use is 25% over 4 partitions. Why?**

<details><summary>Answer</summary>

All orders of today have the same key value, so they go to one partition. It's full, and the other three sleep. 25% of four is exactly one. More RU/s help only until this one partition has 10,000. The repair is a new container with a key such as `customerId` or `orderId`.

</details>

**4. The product manager wants strong consistency "to be safe", in two regions far apart. What do you say?**

<details><summary>Answer</summary>

Every write waits for the far region, reads cost double, and the price comes for all data, not only the critical part. I'd offer session for the shop. For the few steps that must not go wrong, I'd use a conditional write with the ETag. If zero data loss in a region outage is a real demand, then strong is the right tool, and we accept slower writes.

</details>

**5. You need the voucher lookup by code, 200 times a second, one small record, no other question. Which store?**

<details><summary>Answer</summary>

Table Storage is enough: one key, a small record, far below 2,000 a second in a partition, and no hourly charge. If the orders database has room, a table with a unique index there is even simpler. And "use the voucher once" can then be in the same transaction as the order. Cosmos DB works too, but nothing here needs it.

</details>

## Key takeaways

- Cosmos DB is for **known questions by a known key**, sharp peaks and several regions.
- 1 RU reads 1 KB by key. Writes cost much more. Read the request charge.
- Partitions = the larger of **size ÷ 50 GB** and **RU/s ÷ 10,000**. The RU/s are divided evenly.
- One key value: at most **20 GB and 10,000 RU/s**. Do the sum for your biggest value.
- Session consistency is the usual choice. Money needs a transaction, not only a fresh read.
- "Azure SQL could do it too" is an honest sentence. Say what makes the difference.

## What next?

- The other side of this duel: [SQL or NoSQL, and how to grow a database](#why-sql).
- Practise models and keys in [modelling data for Cosmos DB](#db-cosmos-modeling) and [partitioning](#db-cosmos-partitioning).
- For the theory behind the five levels, see [consistency](#sd-consistency).
- For values that may disappear, see [Redis and caching](#why-redis).

## Sources

Checked in December 2026:

- Microsoft Learn, [Service quotas and default limits](https://learn.microsoft.com/en-us/azure/cosmos-db/concepts-limits): 20 GB, 10,000 RU/s, 2 MB, 400 and 1,000 RU/s minimum, 500 containers
- Microsoft Learn, [Request units](https://learn.microsoft.com/en-us/azure/cosmos-db/request-units): 1 RU for 1 KB, cost in several regions
- Microsoft Learn, [Optimise the cost of reads and writes](https://learn.microsoft.com/en-us/azure/cosmos-db/optimize-cost-reads-writes): 10 RU for 100 KB, 5.5 RU for an insert, replace costs double
- Microsoft Learn, [Partitioning and horizontal scaling](https://learn.microsoft.com/en-us/azure/cosmos-db/partitioning-overview): 50 GB, four replicas, 2 to 3 RU per extra partition, bad keys
- Microsoft Learn, [Hierarchical partition keys](https://learn.microsoft.com/en-us/azure/cosmos-db/hierarchical-partition-keys) and [global secondary indexes](https://learn.microsoft.com/en-us/azure/cosmos-db/global-secondary-indexes): ways out of a bad key
- Microsoft Learn, [Change the partition key](https://learn.microsoft.com/en-us/azure/cosmos-db/change-partition-key): copy to a new container, 4 TB limit
- Microsoft Learn, [Consistency levels](https://learn.microsoft.com/en-us/azure/cosmos-db/consistency-levels): five levels, double read cost, write latency
- Microsoft Learn, [Reliability in Cosmos DB](https://learn.microsoft.com/en-us/azure/reliability/reliability-cosmos-db-nosql): kinds of failover, data loss for each level
- Microsoft Learn, [Conflict resolution](https://learn.microsoft.com/en-us/azure/cosmos-db/conflict-resolution-policies): last write wins, custom merge
- Microsoft Learn, [Autoscale](https://learn.microsoft.com/en-us/azure/cosmos-db/provision-throughput-autoscale) and [serverless](https://learn.microsoft.com/en-us/azure/cosmos-db/serverless): 10% to 100%, 66% rule, scaling for each region and partition, one region, 5,000 RU/s
- Microsoft Learn, [Transactional batch](https://learn.microsoft.com/en-us/azure/cosmos-db/transactional-batch) and [distributed transactions](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-configure-and-use-distributed-transactions): 100 operations, 2 MB, 5 seconds, preview limits
- Microsoft Learn, [Indexing policy](https://learn.microsoft.com/en-us/azure/cosmos-db/index-policy) and [troubleshoot query performance](https://learn.microsoft.com/en-us/azure/cosmos-db/troubleshoot-query-performance): default index, partition key path, retrieved against returned
- Microsoft Learn, [Cosmos DB introduction](https://learn.microsoft.com/en-us/azure/cosmos-db/introduction), [Azure DocumentDB](https://learn.microsoft.com/en-us/azure/documentdb/overview), its [limits](https://learn.microsoft.com/en-us/azure/documentdb/limitations) and [Cosmos DB for PostgreSQL](https://learn.microsoft.com/en-us/azure/cosmos-db/postgresql/introduction): 99.999%, 99.995%, 16 MB, 32 TB per node, names and retirement
- Microsoft Learn, [Migrate relational data](https://learn.microsoft.com/en-us/azure/cosmos-db/migrate-relational-data) and [analytical store](https://learn.microsoft.com/en-us/azure/cosmos-db/analytical-store-introduction): documents from tables, mirroring in place of Synapse Link
- Microsoft Learn, [Table storage targets](https://learn.microsoft.com/en-us/azure/storage/tables/scalability-targets) and [Hyperscale tier](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tier-hyperscale?view=azuresql): numbers of the rivals
- AWS, [DynamoDB constraints](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Constraints.html), [adaptive capacity](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/burst-adaptive-capacity.html) and [global tables](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GlobalTables.html): 400 KB, 3,000 and 1,000 units, 100 items in a transaction, consistency over many regions
