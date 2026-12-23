---
title: Module 14 answers · NoSQL and Globally Distributed Databases (Q651–Q700)
track: Solution Architect Interview Encyclopedia
date: 2026-12-11
summary: Full architecture answers to the Module 14 scenarios on Azure Cosmos DB, Azure DocumentDB and Azure Table Storage. Topics are partition keys and hierarchical keys, RU/s and capacity models, data modelling, indexing and query cost, consistency, multi-region writes and conflict handling, and change feed, TTL, backup and data protection. Each answer gives the root cause, the production fix, the trade-offs and a follow-up from a strict senior interviewer.
---

This page answers 50 interview cases about NoSQL databases spread across regions, mostly Azure Cosmos DB. Your key, capacity and consistency choices decide both the speed and the bill.

## Learning objectives

After reading this page, you'll be able to:

- Choose a partition key that spreads both writes and reads
- Explain how throughput is divided, and choose a capacity model
- Shape documents and indexes to lower the cost of queries
- Pick a consistency level and handle conflicts between regions
- Use the change feed, TTL and backups without losing or keeping too much

## In short

This page has the full answers to Module 14 of the [Solution Architect Interview Encyclopedia](#sa-index-3). The questions ask you to design a NoSQL store (a database without fixed tables). You design it around how data is read and written, and around its speed limits.

The topics are:

- partition keys (the field that decides where data lives), hot partitions (one overloaded slice) and hierarchical keys (keys with several levels);
- RU/s budgets (RU is the Cosmos DB unit of work), and the serverless, autoscale and provisioned models;
- data modelling, indexing and query cost;
- consistency levels (how fresh reads are), multi-region writes and conflict handling;
- change feed (the list of changes), TTL (auto-delete time), backup and data protection;
- Azure DocumentDB and Azure Table Storage.

**All 50 answers are here: Q651–Q700.** The next module continues in [Module 15 answers](#sa-m15). The titles are also listed in [Index Part 3](#sa-index-3/h-module-14-nosql-globally-distributed-databases-q651-q700).

Earlier modules:

- [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid).
- [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming).
- [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI), [Module 9 answers](#sa-m09) (.NET runtime and concurrency).
- [Module 10 answers](#sa-m10) (.NET web APIs and data access), [Module 11 answers](#sa-m11) (caching and distributed state).

  [Module 12 answers](#sa-m12) (Azure SQL and SQL Server) and [Module 13 answers](#sa-m13) (PostgreSQL at scale).

We checked product behaviour, tiers, limits, versions and support dates against Microsoft Learn in December 2026. The pages we used are listed under Sources.

- Where a scenario assumes something the documents do not confirm, the answer says so.
- Anything we could not confirm is marked "check the current docs".
- C#, JSON or query snippets marked "shape only" show the idea. They are not tested scripts.
- All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, and the hidden limit or link between parts. How to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the harm, then the lasting fix, then a safety rule. It gives the exact Azure settings, and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs, and when you would choose differently. |
| **Follow-up** | The next question from a strict senior interviewer, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it. Spend two minutes on the fix, in order. Spend 30 seconds on trade-offs. Interviewers notice when you buy a bigger size before you name the real limit.

## Partition keys, hot partitions and hierarchical keys (Q651–Q659)

A **partition key** decides where each item is stored. These cases show what happens when too much data or traffic lands on one key.

### Q651. Date partition key caps ingestion at one partition

> **Scenario.** A smart meter platform writes 60,000 readings a second to Azure Cosmos DB, with `/readingDate` as the partition key. It pays for 300,000 RU/s, but 40% of writes get 429 errors and one physical partition is at 100% RU use. What is the root cause, and which key do you choose instead?

> **The idea:** All items with the same key value share one partition and its limit. If everything written today shares a value, one partition takes all the writes.

#### Architectural answer

**1. Root cause / core challenge**

The total is right, but the shape is wrong. Three documented facts work together:

- Each physical partition (a real server slice) serves at most 10,000 RU/s. Also, "provisioned throughput for a container divides evenly among physical partitions".
- All items in one logical partition (one key value) live on one physical partition. So a logical partition is limited to 10,000 RU/s too.
- Every reading written today has the same `readingDate`. So today is one logical partition.

The maths:

- 300,000 RU/s needs at least 30 physical partitions.
- Each one gets about 10,000 RU/s.
- All of today's 60,000 writes a second land on only one of them.
- At 5 RU a write (illustrative), demand is 300,000 RU/s.
- The limit for that one partition is 10,000 RU/s.

The other 29 partitions hold data from yesterday and earlier. They do nothing. Learn's page on fixing 429 errors uses this exact case, IoT data split by date. It is the first example there of a hot partition.

The 40% figure hides how bad it is. The SDK retries 429s itself (usually up to nine times). So writers get stuck and data loading falls behind.

A second limit is coming. A logical partition holds at most 20 GB. At 1 KB a reading (illustrative), one day is about 5 TB. So today's partition will fill up and reject writes.

```mermaid
flowchart LR
  W["60,000 readings a second,<br/>all with today's date"] --> L["One logical partition:<br/>today's readingDate"]
  L --> H["One physical partition<br/>at its 10,000 RU/s cap"]
  O["29 other physical partitions<br/>holding older dates, idle"] --> C["300,000 RU/s split evenly,<br/>about 10,000 each"]
  H --> C
  H --> T["429s, SDK retries,<br/>ingestion lag"]
```

How to prove it:

- In Insights, open **Normalized RU Consumption (%) By PartitionKeyRangeID**. One range is at 100%, and the rest are near zero.
- In `CDBPartitionKeyRUConsumption`, add up by `PartitionKey` for each second. One date value takes almost all the RU.

**2. Production architectural fix**

1. **Don't buy more RU/s.** It adds partitions, but today's partition is still limited to 10,000 RU/s. Throughput redistribution (preview, moving RU/s between partitions) stops at that limit too. A split cannot divide one hot key.
2. **Quick fix in hours, with no data move.** Keep the path but change the *value*. Write `2026-12-11#0417`.
   - The ending number is a stable hash of `meterId` modulo 1,000 (illustrative).
   - Learn calls this the "precalculated suffix" pattern.
   - One day then spreads over 1,000 logical partitions, across all 30 physical ones. Each stays far below 20 GB.
   - Keep the real date in another property. "Meter X on day D" can still work out its key.
3. **The long-term key is `/meterId`.**
   - It has millions of values and spreads writes evenly.
   - It matches the main read. "This meter's readings over a time range" becomes a query on one partition.
   - Each meter stays small. At one reading every 15 minutes, it adds about 35 MB a year (illustrative). That is far below 20 GB.
   - If very frequent meters could pass 20 GB, use hierarchical keys: `/meterId`, then `/readingMonth`.
   - "All meters for a date" is a reporting question. Send the data from the change feed into the data lake, and answer it there, not from this container.
4. **Move the data.** You cannot change a partition key in place.
   - Create `readings-v2`. Then switch writes to it at a cut-over time T.
   - Readings never change, so the old container is now frozen.
   - Copy the history with an **offline container copy job** (no continuous backup needed), or with a latest-version change feed copy.
   - Until the copy ends, reads for times before T query both containers.
5. **Safety rules.** Alert when one PartitionKeyRangeId is at 100% while the average is low. Alert when a logical partition gets close to 20 GB. Load-test any new key with traffic shaped like the real peak.

```csharp
// Shape only — check the current docs.
static string BucketedDay(string meterId, DateOnly day) =>
    $"{day:yyyy-MM-dd}#{StableHash(meterId) % 1000:D4}"; // stable hash, never string.GetHashCode()

var props = new ContainerProperties("readings-v2", "/meterId")
{
    DefaultTimeToLive = 60 * 60 * 24 * 400,            // illustrative raw retention
    IndexingPolicy = new IndexingPolicy
    {
        IncludedPaths = { new IncludedPath { Path = "/readingAt/?" } },
        ExcludedPaths = { new ExcludedPath { Path = "/*" } }   // lean index for a write feed
    }
};
await database.CreateContainerIfNotExistsAsync(props,
    ThroughputProperties.CreateAutoscaleThroughput(300_000));
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Bucketed date value | Ships today, no data move | Reading a whole day queries 1,000 values |
| `/meterId` | Even writes, cheap reads for one meter's range | Queries by date cross partitions, so move them to reporting |
| Hierarchical: meter then month | No 20 GB risk for busy meters | Point reads (read one item by ID and key) need both values. Needs a supported SDK |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the date key and switch to autoscale that scales each partition?
>
> **Quick answer:** Dynamic autoscale scales each physical partition on its own. But it stays within that partition's share of the maximum, and never goes above 10,000 RU/s. It saves money on idle partitions, but it cannot help the one partition that gets today's readings.

> 🔗 **Go deeper:** [Synthetic partition keys](#db-cosmos-partitioning/h-synthetic-partition-keys) · [KQL: name the hot key](#db-cosmos-partitioning/h-8-kql-name-the-hot-key) · [Changing a partition key](#db-cosmos-partitioning/h-changing-a-partition-key)

### Q652. Event partition throttles while the container idles

> **Scenario.** A global ticket site splits seat stock by `/eventId`. When a stadium tour goes on sale, that event's partition is limited within seconds while the whole container is at 12%. Burst capacity and per-partition autoscale do not save it. Why does spare capacity elsewhere not help, and how do you redesign seat holds?

> **The idea:** Throughput is divided between partitions, not pooled. Spare capacity elsewhere can't help one hot key.

#### Architectural answer

**1. Root cause / core challenge**

Throughput in Cosmos DB is not one shared pool that moves to where it is needed. It is cut into physical partitions. One event is one logical partition, so it lives on one physical partition.

Learn sets the limit for both at 10,000 RU/s. The spare 88% sits on partitions that the event can never use.

Each rescue tool stops below that limit:

- **Burst capacity** (saved-up idle capacity) helps only physical partitions set below 3,000 RU/s.
  - It saves at most five minutes of idle capacity.
  - It spends it at no more than 3,000 RU/s.
  - Learn says it is "not guaranteed".
  - A stadium ticket sale means hours of demand, not a 10-second spike.
- **Dynamic (per-partition) autoscale** scales each partition on its own, but only up to its share of the autoscale maximum. In Learn's example, 1,000 RU/s across two partitions lets each one scale to 500. It cuts cost. It does not raise a limit.
- **Throughput redistribution** (preview) can give the hot physical partition up to 10,000 RU/s. Learn notes that splitting a partition with one hot key "doesn't improve performance".

Two smaller effects make it worse:

- Seat holds written with a transactional batch or stored procedures run one at a time for each logical partition key. Learn calls the resulting 429 `TXN_WAIT_FOR_TRANSACTION_END`.
- Retries after a 412 (the item changed since you read it) still cost RU.

How to prove it:

- **Normalized RU Consumption By PartitionKeyRangeID** shows one range at 100%.
- `CDBPartitionKeyRUConsumption` names the `eventId`.
- `CDBDataPlaneRequests` shows which operations get the 429s. Usually most of them are seat map reads.

**2. Production architectural fix**

1. **Reduce load at the door (for this sale).**
   - Let buyers in through a waiting room, at a rate the seat database can handle. See the [Q205 hold design](#sa-m05/h-q205-abandoned-seat-holds-during-an-on-sale-spike).
   - Show the seat map from a saved copy in Redis or at the edge (servers near users). Refresh it from the change feed every second or two. Browsing must never read the hot partition.
2. **Split holds by section, with a synthetic key (a key you build yourself).**
   - Use `holdKey = eventId|sectionId`.
   - For example, a 60,000-seat stadium with 150 sections becomes 150 logical partitions (illustrative). Hashing spreads them across every physical partition.
   - The event's limit is now the container's limit, not 10,000 RU/s.
   - Prefer this to hierarchical keys `/eventId/sectionId`. Learn says documents with the same first-level key stay on one physical partition. This lasts until it passes 50 GB and splits.
   - A stadium's seat data is only megabytes. So it would stay on one partition, with the old limit.
3. **Make a hold one cheap conditional write.**
   - Patch (change only some fields of) the seat with a filter predicate (a condition). The condition is: status is free, or the old hold has expired. Learn supports conditional patch, which fails if the condition is not met.
   - A hold for several seats stays inside one section and uses a transactional batch there. Offer baskets across sections as separate holds or a saga (a chain of steps with undo steps).
4. **Let holds expire lazily.** The condition treats an expired hold as free. So no clean-up job has to win a race. A background job tidies up later.
5. **Do not create new hot items.** Keep "seats left" for each section, and add them up in the read model (a copy built for reading). One counter document for the whole event would create the hot spot again.
6. **Scale up the day before.** Raising RU/s above the current partition count times 10,000 starts partition splits in the background. Learn says these can take up to 5–6 hours.

```csharp
// Shape only — check the current docs.
var pk = new PartitionKey($"{eventId}|{sectionId}");
long now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
var options = new PatchItemRequestOptions
{
    FilterPredicate = $"FROM s WHERE s.status = 'free' OR s.holdExpiresAt < {now}"
};
try
{
    await seats.PatchItemAsync<Seat>(seatId, pk, new[]
    {
        PatchOperation.Set("/status", "held"),
        PatchOperation.Set("/holdId", holdId),
        PatchOperation.Set("/holdExpiresAt", now + 600)
    }, options);
}
catch (CosmosException e) when (e.StatusCode == HttpStatusCode.PreconditionFailed)
{
    // Seat already taken: offer the next free seat in the same section.
}
```

**3. Key trade-offs**

- **Section partitions:** they remove the limit. But a query for "all seats in the event" now spans partitions. Answer it from the read model.
- **Synthetic key instead of hierarchical keys:** you lose event queries that are sent only to matching partitions (by key prefix). You gain an immediate spread. That is the right choice for small data with many writes.
- **Waiting room:** it adds waiting time and engineering work. But it is the only tool that limits demand, not capacity.
- **Lazy expiry:** it is simple and has no race. But the seat map can show a seat as held for a few seconds after its hold ended.

#### Follow-up question and quick answer

> **Follow-up:** One section holds the front-row seats and gets 30 times more traffic than the others. Now what?
>
> **Quick answer:** Split hot sections into smaller parts, by row or block of 50 seats, with the same synthetic pattern. Set up the lottery or queue so admitted buyers spread across blocks. Partition size should follow demand, not the stadium map.

> 🔗 **Go deeper:** [Putting the burst levers in order](#db-cosmos-partitioning/h-putting-the-burst-levers-in-order) · [The inventory gate and the slot claim](#sd-case-flash-sale/h-deep-dive-3-the-inventory-gate-and-the-slot-claim) · [Q514: one hot inventory key](#sa-m11/h-q514-one-hot-inventory-key-pins-one-shard)

### Q653. Whale tenant outgrows a tenant ID partition key

> **Scenario.** A B2B expense software splits data by `/tenantId`. At month end, its largest customer now hits the speed limit of one logical partition. It is also close to the 20 GB limit, while small customers are fine. Do you use hierarchical partition keys, a combined key or a separate container? How do you move a live container?

> **The idea:** A tenant ID key puts one customer in one **logical partition**, with fixed size and speed limits. A large customer needs a second level in the key.

#### Architectural answer

**1. Root cause / core challenge**

A tenant is one customer company. `/tenantId` makes each tenant one logical partition, with two hard limits: 20 GB of storage and 10,000 RU/s. A logical partition never spans physical partitions.

Many small tenants hide the problem until one customer grows. At 20 GB, Learn says writes for that key stop. That is a full outage for your biggest customer, during their month end.

How to prove it:

- An Azure Monitor alert on logical partition key storage size shows the large tenant's (the "whale's") key near 20 GB.
- `CDBPartitionKeyRUConsumption` shows that key at about 10,000 RU/s at month end. Only that key gets 429s.

**2. Production architectural fix**

1. **Buy time now.** Learn offers a support request for a *temporary* increase of the logical partition size. Learn also says the SLA promises do not apply while it is in place. So use it only to gain time for the move. It is not a fix.
2. **Choose hierarchical partition keys: `/tenantId`, then `/userId`.** Here is how each option looks:
   - **Hierarchical:** the logical partition becomes the full path. So the 20 GB limit applies to each tenant-and-user pair. Queries for one tenant (approver screens, month-end exports) still go only to that tenant's physical partitions. Learn's FAQ adds that a tenant's total RU/s can pass 10,000 once its data is on several physical partitions.
   - **Synthetic `tenantId-userId`:** it fixes both limits. But every query for a whole tenant goes to all physical partitions (fan-out).
   - **Dedicated container:** Learn's 429 guide suggests one for the largest tenant, partitioned by `UserId`. It gives separation. But the app must choose the container by tenant, and an account is limited to 500 databases and containers. Keep it as the next step for a whale whose contract demands separation, not as the default.
3. **Watch for the same-partition trap.**
   - Learn says documents with the same first-level key stay on one physical partition until it splits at 50 GB. A 20 GB whale may sit on one physical partition and still hit 10,000 RU/s at month end.
   - After the copy, check which PartitionKeyRangeIds hold the whale.
   - If it is only one, use throughput redistribution (preview). Set that partition above 10,000 RU/s, which splits it. That helps here because the whale has thousands of user keys.
   - Do this before month end.
4. **Check the side effects.**
   - The .NET SDK must be at least 3.33.0. Some connectors, including Data Factory, have limits.
   - Resource-token permissions cannot target a tenant prefix. So keep tenants apart with Entra data-plane RBAC (role rules on the data) plus a tenant filter in the app.
   - A transactional batch covers one full key path (one tenant and one user).
   - Card feed imports written under one "system" user would create a new hot key. Use the cardholder as the key.
5. **Move the live container.**
   - Create `expenses-v2` with the new key definition.
   - Use the portal's **change partition key**, or start an **online container copy job** yourself.
   - Online copy needs continuous backup, the "all versions and deletes" change feed and the `EnableOnlineContainerCopy` setting. Learn says to wait 30 minutes after you turn that setting on.
   - Learn's limits for the portal method: under 1,000,000 RU/s and 4 TB, and no partition merge on the account.
   - While copying, replaces and deletes on the source cost 50–100% more RU.
   - To switch over: pause writes with a feature flag (an on/off switch), let the job finish, select **Complete**, then point the app at the new container. The pause lasts seconds to minutes.
   - You can also do it yourself with the change feed processor. But latest-version mode misses deletes. All versions and deletes mode cannot start from the beginning. So you would need both modes, or soft deletes (mark as deleted).

```json
"partitionKey": {
  "paths": [ "/tenantId", "/userId" ],
  "kind": "MultiHash",
  "version": 2
}
```

**3. Key trade-offs**

| Choice | Wins | Costs |
|---|---|---|
| Hierarchical keys | One container. Tenant queries go only to matching partitions. No 20 GB tenant limit | Whale may need a forced split. Limits in SDK, connectors and permissions |
| Synthetic key | Works with any SDK or connector | Every tenant query goes to all partitions |
| Dedicated container | Separation. Own throughput and restore for the tenant | Routing code, 500-resource limit, more operations work |

#### Follow-up question and quick answer

> **Follow-up:** Would you add `/id` as a third level to be safe?
>
> **Quick answer:** Only if one user could get near 20 GB, which expense data rarely does. A third level on `id` makes each item its own logical partition. You lose transactional batches across a report and its lines, and "this user's expenses" is still a prefix query anyway.

> 🔗 **Go deeper:** [Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys) · [Changing a partition key](#db-cosmos-partitioning/h-changing-a-partition-key) · [Q649: whale tenant on Elastic clusters](#sa-m13/h-q649-whale-tenant-pins-one-node-despite-rebalancing)

### Q654. Course report fans out under hierarchical keys

> **Scenario.** A learning platform moved to hierarchical partition keys (several levels) of `/tenantId`, `/userId` and `/sessionId`. Now its "all sessions for this course" report costs 40 times more RU and times out for big customers. Which queries go to one partition, which go to many, and what do you change?

> **The idea:** With **hierarchical keys**, a query is routed by the first levels of the key. A filter that skips them must ask every partition.

#### Architectural answer

**1. Root cause / core challenge**

Hierarchical keys send queries by *prefix* (the first levels of the key). The course is not in the key. This is Learn's routing table:

| Filter in the WHERE clause | Routing |
|---|---|
| tenant, user and session | One logical and one physical partition |
| tenant and user, or tenant alone | Targeted: only the physical partitions that hold that prefix |
| user alone or session alone (the "middle" of the path) | Fan-out: every physical partition |

```mermaid
flowchart TD
  Q["Report query"] --> D{"Which key levels are<br/>in the WHERE clause?"}
  D -->|"tenant, user, session"| S["One logical partition"]
  D -->|"tenant only"| T["Only the tenant's<br/>physical partitions"]
  D -->|"course only"| F["Every physical partition"]
  T --> X["Course filter still reads<br/>across the whole tenant"]
```

"All sessions for this course" can be in one of two states:

- **No tenant in the WHERE clause:** the query goes to every partition. Learn warns that giving the prefix only through `PartitionKeyBuilder` "doesn't by itself guarantee efficient routing".
- **Tenant present:** better, but the course filter still runs on every physical partition the tenant uses. The whole point of the change was to let big tenants use *more* partitions. So the report got worse for exactly those tenants.

Each extra partition costs about 2–3 RU extra, plus index work and extra round trips for next pages. An `ORDER BY` with no matching composite index (an index on several fields) makes the read a scan.

So does leaving `courseId` out of a small indexing policy. Pages then hit the 5-second limit for one page, and that is the timeout.

How to prove it:

- Run the report's query with `PopulateIndexMetrics = true` and read `RequestCharge` for each page.
- In the SDK diagnostics, count the physical partitions each page used.
- Compare the query with and without `c.tenantId = @t` in the text.

**2. Production architectural fix**

1. **Today: fix the query.**
   - Put `c.tenantId = @t` in the WHERE clause.
   - Index `courseId`. Add a composite index such as (`courseId` ASC, `startedAt` DESC) for the report's sort.
   - Return only the columns the report shows.
   - Read page by page with continuation tokens, instead of loading everything at once.
2. **Lasting fix for a report that shows rows: a global secondary index (GSI).**
   - GSIs became generally available (GA) in June 2026. A GSI is a read-only container with its own partition key. The service keeps it up to date from the change feed.
   - Use the key `/tenantId`, `/courseId`, `/id`. Learn recommends hierarchical keys ending in `id` for GSIs. Then a huge course never hits the 20 GB limit.
   - "Sessions for course C in tenant T" then becomes a prefix query on a few partitions.
   - Costs, according to Learn:
     - Continuous backup is required.
     - The GSI container must use autoscale.
     - The definition cannot have a WHERE clause and cannot be changed later.
     - It is eventually consistent (it catches up a little later).
     - Replaces and deletes on the source cost 50–100% more RU. Sessions are updated as learners make progress, so include that cost.
   - Alert on **Global Secondary Index Propagation Latency in Seconds**.
3. **Lasting fix if the report is really totals** (completions, minutes and scores for each course per day). A change feed projector (code that builds summaries from changes) keeps one summary document for each tenant, course and day. Then a 12-month report reads 365 small documents (illustrative). That is far cheaper than a GSI that copies every session.
4. **Safety rule.** Add a query review step. Every query on a hierarchical container must say which prefix it uses. A CI test (automatic build check) confirms its RU cost on big-tenant test data stays within budget.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Query and index fixes | Free, same day | Still limited by how many partitions the tenant uses |
| GSI by tenant and course | The row report becomes targeted. No projector code | Storage, autoscale RU, extra write cost, sync delay |
| Summary projector | Cheapest reads, tiny documents | Code you must own: repeat safety, replays, filling old data |
| Different primary key | Could send course queries to one place | Breaks the user-session access that the key was chosen for |

#### Follow-up question and quick answer

> **Follow-up:** Why not just make `courseId` the second level of the key?
>
> **Quick answer:** Then a learner's "my sessions" becomes a middle-of-path query that goes to all partitions. The primary key should serve the busiest path that users wait on. Other paths belong in a GSI or a built copy, not in a key that tries to please everyone.

> 🔗 **Go deeper:** [Cross-partition fan-out in detail](#db-cosmos-partitioning/h-cross-partition-fan-out-in-detail) · [Materialised views with the change feed](#db-cosmos-modeling/h-materialised-views-with-the-change-feed) · [Prove a query uses the index](#db-cosmos-modeling/h-9-prove-a-query-uses-the-index)

### Q655. Choosing keys for account, shipment and depot lookups

> **Scenario.** A delivery company is designing a shipment tracking container for 800 sender accounts, a few of them huge. Data is looked up by account, by shipment and by depot. Compare an account then shipment key, a combined key, and `/shipmentId` with a lookup container. Which do you choose, and what does each cost?

> **The idea:** Only one field can be the partition key. Choose it for the busiest work, then decide how the other lookups will pay.

#### Architectural answer

**1. Root cause / core challenge**

There are three ways to look up data. Only one of them can be the partition key. The design question is: which lookup pays for the other two? Start from the workload:

- **Shipment:** the public tracking page, by tracking number. This has the most traffic. There is no login, so no account is known.
- **Account:** sender portals and billing, for one account.
- **Depot:** staff dashboards, "what is at depot D now".
- **Writes:** scan events. They are only added, and there are many at peak times.

Two documented facts decide it:

- A point read of a 1 KB item costs 1 RU. Any lookup that cannot give the full partition key becomes a query.
- With hierarchical keys, Learn says documents with the same first-level key stay on one physical partition until it passes 50 GB. For heavy writes, Learn recommends "at least thousands" of different values at the first level. Here, 800 accounts of very uneven size are not enough. A huge account's scans would start on one physical partition, at 10,000 RU/s.

How to prove it before choosing: replay a day of realistic traffic against each design. Compare RU per operation and normalised RU per partition.

**2. Production architectural fix**

Compare the three designs.

1. **Hierarchical `/accountId`, `/shipmentId`.**
   - Account queries go only to matching partitions.
   - A tracking lookup needs the account. So the public page queries all partitions, unless the tracking number contains the account.
   - Depot queries go to all partitions.
   - At peak, a huge account's writes all hit one place until splits catch up. Learn says splits can take 4–6 hours.
2. **Synthetic `accountId-shipmentId`.**
   - Writes spread as well as with `/shipmentId`.
   - Point reads need both values.
   - Every account query goes to all partitions, because you cannot list the key values in advance.
   - It is better than hierarchical keys only where the SDK or connector does not support them.
3. **`/shipmentId` with lookup containers.**
   - Every shipment is its own logical partition. Writes spread perfectly. A shipment's scans can be saved together in a transactional batch.
   - Tracking is a point read that costs about 1 RU.
   - Account and depot lookups use **global secondary indexes** (GA since June 2026), which the service keeps in sync.

**Choose option 3.** The busiest path gets the cheapest operation. The uneven accounts cannot create hot partitions. Depot needs a second lookup path in every option anyway.

- **GSI `shipments-by-account`:** key `/accountId`, `/id`. Learn recommends ending GSI keys with `id`. This lets a huge account grow past 20 GB. Portal queries go only to matching partitions.
- **GSI `shipments-by-depot`:** key `/depotId`, `/id`. Keep only status, ETA (expected arrival time) and depot. Each scan updates `currentDepotId`, and the GSI moves the item.

Learn's list of costs:

- Continuous backup is required.
- GSIs must use autoscale.
- The definition cannot be changed and allows no WHERE clause.
- GSIs are eventually consistent, so alert on the copy delay.
- Replaces and deletes on the source cost 50–100% more RU, but new items do not. So save each scan as a *new* event document, and update the shipment summary only a few times.

```json
{
  "properties": {
    "resource": {
      "id": "shipments-by-depot",
      "partitionKey": { "paths": [ "/depotId", "/id" ], "kind": "MultiHash", "version": 2 },
      "materializedViewDefinition": {
        "sourceCollectionId": "shipments",
        "definition": "SELECT c.shipmentId, c.depotId, c.status, c.eta FROM c"
      }
    },
    "options": { "autoscaleSettings": { "maxThroughput": 4000 } }
  }
}
```

Shape only: using hierarchical keys with this definition is our own reading of Learn's GSI guidance, so check the current docs.

The safety rule: a depot dashboard that needs data within a second reads the source for the few shipments it acts on. It uses the GSI for the list.

**3. Key trade-offs**

| Design | Shipment lookup | Account lookup | Depot lookup | Main cost |
|---|---|---|---|---|
| Hierarchical: account then shipment | Point read only if the account is known, else all partitions | Matching partitions only | All partitions | Few first-level values. Whale stays on one partition |
| Synthetic | Needs both values | All partitions | All partitions | Worst of both, but works with more SDKs |
| `/shipmentId` plus GSIs | Point read of about 1 RU | GSI, matching partitions only | GSI | Two copies, autoscale RU, extra update cost, sync delay |

#### Follow-up question and quick answer

> **Follow-up:** Billing must count every shipment for an account exactly, at month end. Is a GSI that catches up later acceptable?
>
> **Quick answer:** Use the GSI for browsing, not for billing. Run billing from a ledger (a record list) built from the change feed, or from the reporting copy after a cut-off time. Check the counts against the source with a limited query, run at a quiet time.

> 🔗 **Go deeper:** [Partition key design: the three tests](#db-cosmos-partitioning/h-partition-key-design-the-three-tests) · [Materialised views with the change feed](#db-cosmos-modeling/h-materialised-views-with-the-change-feed) · [Azure Cosmos DB: logical and physical partitions](#sd-replication-sharding/h-azure-cosmos-db-logical-and-physical-partitions)

### Q656. Orders keyed by ID fan out for every customer

> **Scenario.** An online grocer split orders by `/id` to make single reads cheap. Now "my recent orders" costs 900 RU and 1.4 s, asking every physical partition, and gets worse with each split. What is the design mistake? Do you use the now-GA change partition key feature or your own change feed migration?

> **The idea:** A key that spreads writes well may not help reads. A query without the key must visit every physical partition.

#### Architectural answer

**1. Root cause / core challenge**

`/id` passes the write test perfectly. Every order gets its own logical partition, so writes spread evenly. A point read by ID and key costs about 1 RU. But it fails the read test. The busiest page asks "orders WHERE customerId = X", and customerId is not the key.

Learn says clearly what happens next:

- Each physical partition has its own index, and "there's no default global index".
- A query with no partition key filter runs once on every physical partition.
- You pay at least about 2.5 RU for each partition's index you check, even where nothing matches.

So the cost grows with the number of partitions, not with the number of the customer's orders. With, say, 300 physical partitions (illustrative), the minimum alone is about 750 RU before one order is read.

Each split (from more data or more throughput) adds partitions. So it adds RU to every page view. Running the queries in parallel hides only part of the delay.

How to prove it:

- The SDK diagnostics show one request for each partition key range.
- **Insights > Throughput** counts the different PartitionKeyRangeIds.

**2. Production architectural fix**

1. **Choose the key from how data is read.** "My orders" is the main lookup, and no grocery customer gets near 20 GB. So use `/customerId`. Use hierarchical `/customerId` then `/id` only for huge business accounts.
2. **Normal path: the change partition key feature (GA).** Microsoft announced it as generally available in June 2026. This is a simple new key with no data changes, so it fits.
   - You use Data Explorer, **Scale & Settings > Partition Keys > Change**. It creates or selects a target container and runs a container copy job.
   - **Online mode** needs continuous backup and the "all versions and deletes" change feed on the source account. Learn adds a 50–100% extra RU cost on replace and delete while that is on. New items are not affected.
   - The copy uses provisioned RU/s. Learn suggests the target throughput be at least twice the source's.
   - **Switch over:** when the processed count is near the total, stop writes for a short time. Select **Complete**, then point the app at the new container. Switch the read path blue/green (old and new side by side).
   - **Limits:** under 1,000,000 RU/s and under 4 TB (larger needs support). Only listed regions. Not on accounts with partition merge turned on.
3. **Choose your own change feed migration** when you need something the tool does not do:
   - changing documents, such as filling in a missing customerId;
   - a way back through dual reads (reading both places);
   - more than 4 TB, an unsupported region, or merge turned on.

   Latest version mode does not send deletes. So use soft deletes with TTL, or the all versions and deletes mode. Make the copy code idempotent (safe to repeat) by upserting (insert or update) on `id`. Track the delay with the estimator.
4. **No switch over at all?** Use a global secondary index (GA since June 2026, earlier called materialized views).
   - It keeps `/id` on the source and keeps a read-only copy partitioned by `/customerId`. This replaces a change feed view you would build yourself.
   - It needs continuous backup and an index container with autoscale. It has the same extra cost on replace and delete.
   - Its definition allows no WHERE clause and cannot be changed later.
   - It catches up a little later. So show a just-placed order from the session.
5. **Keep lookups by ID only working.** Put customerId in the order reference. Or keep a small order-to-customer lookup for callbacks that carry only an order ID.

```csharp
// After re-keying: one partition, one index lookup (shape only — check the current docs)
var q = new QueryDefinition(
    "SELECT TOP 20 c.id, c.orderDate, c.total FROM c " +
    "WHERE c.customerId = @cid ORDER BY c.orderDate DESC")
    .WithParameter("@cid", customerId);

using FeedIterator<OrderSummary> it = orders.GetItemQueryIterator<OrderSummary>(q,
    requestOptions: new QueryRequestOptions { PartitionKey = new PartitionKey(customerId) });
```

6. **Safety rule:** a design review rejects any container whose top three queries do not use the partition key.

**3. Key trade-offs**

| Route | Gain | Cost |
|---|---|---|
| Change partition key (online) | Managed by Azure, little code, almost no downtime | Short write stop at Complete. Extra cost on replace and delete during the copy. Size and region limits |
| Own change feed migration | Change data, dual read and way back | You build and run it. Deletes need care |
| Global secondary index | No switch over. Keeps point reads by ID | A second copy's storage and RU. Catches up later |

#### Follow-up question and quick answer

> **Follow-up:** Why not add `customerId IN (...)` filters or a bigger `MaxConcurrency` and keep `/id`?
>
> **Quick answer:** Neither changes the basic limits. Without the partition key in the filter, every partition's index is still checked at the minimum cost each. More parallel work only makes it faster for the same RU.

> 🔗 **Go deeper:** [Changing a partition key](#db-cosmos-partitioning/h-changing-a-partition-key) · [Cross-partition fan-out in detail](#db-cosmos-partitioning/h-cross-partition-fan-out-in-detail) · [Q213. Cosmos DB outbox that never sees deletes](#sa-m05/h-q213-cosmos-db-outbox-that-never-sees-deletes)

### Q657. Black Friday scale-up fragments throughput

> **Scenario.** A clothing shop raised a container from 40,000 to 400,000 RU/s for Black Friday, then returned to 40,000 in December. Since then, normal weekday traffic is limited on several partitions, though total use looks the same. What did scaling up change for good, and how do you recover?

> **The idea:** Scaling far up splits partitions, and scaling down doesn't join them again. The same budget is then spread more thinly.

#### Architectural answer

**1. Root cause / core challenge**

RU/s are not one shared pool. Cosmos DB divides provisioned throughput **evenly across physical partitions**. Each physical partition serves at most 10,000 RU/s.

1. **Scaling up split the partitions.** Going above `partitions × 10,000` starts a scale-up in the background. Learn says it usually takes 4–6 hours. The service splits partitions until there are `ROUNDUP(400,000 / 10,000) = 40` of them.
2. **Scaling down did not join them again.** Learn says a scale-down is instant, and that "RUs per physical partition are reduced". The 40 partitions stay.
3. **Each partition now gets only a small part.** Before Black Friday, the container had at least 4 partitions, say 4 × 10,000 RU/s (illustrative). Now it has 40 × 1,000 RU/s.

Weekday traffic was never perfectly even. Take a partition whose key range needs 2,500 RU/s at lunch time. It used to sit at 25% of its share. Now it sits at 250% and gets limited. But the total for the container looks the same as in November.

```mermaid
flowchart LR
  A["November<br/>4 partitions x 10,000 RU/s"] --> B["Black Friday<br/>400,000 RU/s"]
  B --> C["Background split<br/>to 40 partitions"]
  C --> D["December<br/>40,000 RU/s"]
  D --> E["40 x 1,000 RU/s<br/>per partition"]
  E --> F["Busy key ranges need<br/>more than 1,000, so 429s"]
```

How to prove it:

- **Metrics > Physical Partition Throughput**, split by PhysicalPartitionId, shows 1,000 RU/s each.
- **Normalized RU Consumption** by PartitionKeyRangeId shows a few ranges at 100% and the rest low.
- The Activity Log shows the scale actions.
- `CDBPartitionKeyRUConsumption` confirms the load is spread over many keys, not on one hot key.

**2. Production architectural fix**

1. **Today: instant extra room.** Any value up to `40 × 10,000 = 400,000` RU/s is now an instant scale-up, because no split is needed. Raising to 80,000 gives 2,000 RU/s per partition at once. Use `instantMaximumThroughput` to confirm. It costs money, so use it only for a short time.
2. **Cheaper short-term options:**
   - **Burst capacity.** Partitions now have under 3,000 RU/s, so they qualify. Each can save up to 5 minutes of idle capacity and spend it at up to 3,000 RU/s. Learn says it is not guaranteed, and suggests you look at merge first.
   - **Redistribute throughput across partitions (preview).** Give the hot ranges more and the cold ranges less, for the same total. The throughput policy then becomes "Custom". You cannot change container throughput until you set it back to "Equal". Use it only when you can predict the hot ranges.
3. **Lasting fix: partition merge (preview).**
   - The container passes Learn's first test: 1,000 RU/s per partition is at most 5,000. Check the second test: average storage per partition under 20 GB.
   - Set RU/s to the normal level first. Run `Invoke-AzCosmosDBSqlContainerMerge -WhatIf`, then merge. Allow 5–6 hours. Do not change settings while it runs.
   - **Things that stop you using it:** point-in-time restore (continuous backup), customer-managed keys, multi-region writes, per-partition automatic failover and vector indexing.
   - **Client rules:** once merge is on, only supported SDKs (.NET at least 3.27.0) are accepted. So ADF (Data Factory) and the Functions extension 3.x and earlier are blocked.
   - **After the merge,** change feed reads from a start time no longer work.
4. **If you cannot use merge** (a shop usually keeps point-in-time restore), rebuild the layout.
   - Use a container copy or the change partition key job.
   - Copy into a new container created at 40,000 RU/s, then switch over.
   - The copy needs merge off, which it already is.
5. **Safety rules:**
   - Any scale above `instantMaximumThroughput` needs approval, because you cannot undo it.
   - Before scaling for an event, check whether the 429s come from a hot logical key. More RU/s never fixes that.
   - Alert on throughput per partition, not only on the total.

```bash
# Shape only — check the current docs (preview commands)
az cosmosdb sql container retrieve-partition-throughput -g rg -a acct -d shop -n catalog --all-partitions
az cosmosdb sql container merge -g rg -a acct -d shop -n catalog
```

**3. Key trade-offs**

- **Temporary scale-up:** instant and safe, but you pay for capacity you only need on a few partitions.
- **Redistribution:** free, but manual and in preview. It locks the throughput policy, and it gets out of date as traffic moves.
- **Merge:** permanent and cheap, but in preview. It has an SDK rule for the whole account, and a backup rule that many production accounts fail.
- **Copy to a new container:** works everywhere, but costs a data move and a switch over.

#### Follow-up question and quick answer

> **Follow-up:** Would autoscale with a 400,000 maximum have stopped this?
>
> **Quick answer:** No. Raising the autoscale maximum past the current layout splits partitions in the same way. Lowering it later leaves the 40 partitions in place. Autoscale also raises the lowest maximum you can set later (the highest maximum ever divided by 10, so 40,000 here). Set the peak by need, not by fear.

> 🔗 **Go deeper:** [Physical partitions](#db-cosmos-partitioning/h-physical-partitions) · [Burst capacity](#db-cosmos-partitioning/h-burst-capacity) · [Throughput operations with az](#db-cosmos-partitioning/h-10-throughput-operations-with-az)

### Q658. One votes document throttles a live quiz

> **Scenario.** A live TV quiz app keeps one "votes" document per question and adds to it from 3,000 clients a second. The team sees 429 errors on one partition and more 412 errors (the item changed since you read it). Why does adding RU/s not help, and how do you count votes at this rate?

> **The idea:** One document lives on one partition and can change only so fast. Split a busy counter into several items.

#### Architectural answer

**1. Root cause / core challenge**

There are two limits, and both are on one document.

1. **The throughput limit.** A document lives in one logical partition, which lives on one physical partition. Learn limits a partition, logical or physical, to 10,000 RU/s.
   - Say each counter write costs 10 RU (illustrative).
   - Then 3,000 writes a second need 30,000 RU/s on one key.
   - That is three times what any single partition can ever serve.
   - Extra container RU/s go to *other* partitions. A split does not help either, because one logical key never splits.
2. **The clash limit.** Each client reads the document, adds 1 locally and replaces it with If-Match on the ETag (a version tag). At 3,000 writers a second, almost every replace races with another and gets a 412. Each loser reads and replaces again.
   - Learn notes that failed requests such as 412s still use RUs.
   - So the retries use up the partition's budget. That causes more 429s. The race window gets longer, so there are more 412s. The problem feeds itself.

How to prove it:

- **Normalized RU Consumption** by PartitionKeyRangeId shows one range at 100%.
- `CDBPartitionKeyRUConsumption` puts nearly all of its RU on one key: the question.
- **Total Requests**, split by StatusCode, shows 412 and 429 rising together.

**2. Production architectural fix**

1. **Stop the harm.** Change the add to Patch with the `incr` (add a number) operation and no If-Match condition. The server does the add, so clients no longer lose read-change-write races. The flood of 412s ends. The 10,000 RU/s limit stays. Learn's Patch FAQ says not to expect a big RU saving, and every add still rewrites that one item.
2. **Split the counter across logical partitions.**
   - Keep N counter documents for each question, with a synthetic key such as `q42-07`.
   - Parts that share one logical key share its 10,000 RU/s. So they must have separate keys.
   - With 64 parts, each takes about 47 writes a second (3,000 / 64). The container's RU/s then spread over enough physical partitions.
   - To read, use `ReadManyItemsAsync` on the 64 IDs and add them up. Cache the total for a second. Do not let 3,000 clients read it.

```csharp
// Shape only — check the current docs
const int Shards = 64;
string pk = $"{questionId}-{Random.Shared.Next(Shards):D2}";
string option = Allowed.Contains(choice) ? choice : throw new ArgumentException();

await votes.PatchItemAsync<VoteShard>(
    id: pk,
    partitionKey: new PartitionKey(pk),
    patchOperations: new[] { PatchOperation.Increment($"/counts/{option}", 1) },
    requestOptions: new PatchItemRequestOptions { EnableContentResponseOnWrite = false });
```

3. **For TV-size audiences, do not count in the database at all.**
   - Clients send votes to Event Hubs, which splits them by question and takes the spike.
   - A Functions or Stream Analytics job counts in memory and writes one total document per question each second. That is 1 write a second instead of 3,000.
   - Results come from a cache or edge endpoint, so the reads never reach Cosmos DB.
4. **One vote per viewer.** If the rules need it, store each vote as its own item. Use `id = viewerId` under a split key, for example `q42-` plus hash(viewerId) mod 64. A second create returns 409 (already exists). The change feed or the stream job does the counting. The raw votes then also help with audit and disputes.
5. **Safety rules:**
   - Load-test the first ten seconds of a question.
   - Alert on Normalized RU per partition and on 412s.
   - Ban read-change-write on any document that more than a few writers touch.

**3. Key trade-offs**

| Option | Throughput limit | Read cost | Complexity |
|---|---|---|---|
| Patch `incr`, one document | 10,000 RU/s total | 1 point read | Lowest. Still limited |
| 64 split counters | About 64 × that, if partitions allow | ReadMany of 64 | Number of parts is fixed for each question |
| Event Hubs plus counting job | Hub throughput units, not RU | Cached total | New pipeline. Totals up to about 1 s old |
| One item per vote plus change feed | Spreads like any well-keyed write | Built copy | Most storage. Best for removing repeats and audit |

#### Follow-up question and quick answer

> **Follow-up:** Why not a stored procedure, which runs as a transaction inside the partition?
>
> **Quick answer:** It is still tied to one logical partition, so it shares the same 10,000 RU/s. Learn also documents a 429 (`TXN_WAIT_FOR_TRANSACTION_END`) when transactions on the same key run together, because only one runs at a time. It puts the problem in a queue instead of removing it.

> 🔗 **Go deeper:** [A calculated synthetic key for write-hot values](#db-cosmos-partitioning/h-5-a-calculated-synthetic-key-for-write-hot-values) · [ETag replace and conditional patch](#db-concurrency/h-10-cosmos-db-etag-replace-and-conditional-patch) · [Q510. Shared-key flush wipes every leaderboard](#sa-m11/h-q510-shared-key-flush-wipes-every-leaderboard)

### Q659. Email partition keys leak into Log Analytics

> **Scenario.** A UK insurer used customers' email addresses as its Azure Cosmos DB partition key. A privacy review finds those addresses copied into Log Analytics by partition key logs and quoted in limit alerts. What is exposed? How do you change the key and clean up without breaking the policy lookup API?

> **The idea:** Partition key values appear in logs, metrics and alerts. Don't use personal data as a key.

#### Architectural answer

**1. Root cause / core challenge**

A partition key does more than send requests to the right place. The platform treats it as an operations ID and writes it to logs.

- **CDBPartitionKeyRUConsumption** logs the `PartitionKey` value for operations that use RU, for each region and physical partition.
- **CDBPartitionKeyStatistics** logs the unusually large keys by storage, as `PartitionKey` and `SizeKb`.
- **Alert rules** that put the hot key into the alert message copied it further: into emails, chat channels and tickets.
- But `CDBQueryRuntimeStatistics` hides query text and parameters by default.

**What is exposed.** Personal data that directly names people now sits in a store with a different purpose. Different people can see it (operators and SREs, perhaps a SIEM security log tool). It is kept for a different time, and may be copied into a Sentinel data lake.

Under UK GDPR, this raises questions about purpose limit, data minimisation and storage limit. The DPO (data protection officer) decides whether it is a breach you must report, not this design.

How to prove how far it went:

```kusto
union CDBPartitionKeyRUConsumption, CDBPartitionKeyStatistics
| where TimeGenerated > ago(730d)
| where PartitionKey has "@"
| summarize rows = count(), first = min(TimeGenerated), last = max(TimeGenerated)
    by Type, CollectionName
```

Also list the alert rules, action groups and ticket systems that received the alert text.

**2. Production architectural fix**

1. **Contain it (day 0).**
   - Add a workspace data collection transformation (a filter as logs arrive) on both tables. Learn lists DCR (data collection rule) transformation support for each. Use `source | project-away PartitionKey` until the new key is in place.
   - Rewrite the alert queries to report `PartitionKeyRangeId` and counts, never key values.
   - Limit who can read the two tables, and keep their data for a shorter time.
2. **Change to a made-up key.**
   - Give every customer a random `customerId` (a GUID, not a hash of the email). Partition policies by `/customerId`.
   - Hashing the email only hides the name a little (pseudonymisation). It does not make it anonymous. Plain email hashes can be reversed by guessing from word lists.
3. **Keep the API the same.** The policy lookup API still accepts an email. It finds the customerId through a small lookup container. The key there is an HMAC (a keyed hash) of the cleaned-up email. The secret for the hash (the "pepper") is in Key Vault. That item holds the customerId. The email is a normal property, never a key, so it never reaches partition key logs.

```csharp
// Shape only — check the current docs
static string EmailKey(string email, byte[] pepper) =>
    Convert.ToHexString(HMACSHA256.HashData(pepper,
        Encoding.UTF8.GetBytes(email.Trim().ToLowerInvariant())));

var map = await lookup.ReadItemAsync<EmailMap>(EmailKey(email, pepper),
                                               new PartitionKey(EmailKey(email, pepper)));
var policies = policiesV2.GetItemQueryIterator<Policy>(
    new QueryDefinition("SELECT * FROM c WHERE c.customerId = @c")
        .WithParameter("@c", map.Resource.CustomerId),
    requestOptions: new QueryRequestOptions { PartitionKey = new PartitionKey(map.Resource.CustomerId) });
```

4. **Move the data.**
   - The tool copies items as they are. So first add `customerId` to every source item, with low-priority bulk patches.
   - Then run the change partition key or container copy job in online mode. It needs continuous backup and the all versions and deletes mode. Expect 50–100% extra cost on replace and delete during the copy.
   - Use your own change feed migration instead if you would rather change data while it moves.
   - Read from both behind a feature flag, switch over, then delete the old container. Its continuous backup history disappears when the retention time ends.
5. **Clean up the logs.**
   - Use Log Analytics' Delete Data API, or the Purge API for removal under GDPR.
   - Purge is limited to 50 requests an hour, so group the identities with `in`. It promises completion within 30 days and needs the Data Purger role.
   - Neither works on Basic or Auxiliary tables. Purging does not remove copies sent to a Sentinel data lake.
   - Then find the alert copies in email, chat and tickets.
6. **Safety rules:**
   - A design rule says no personal data in partition keys, IDs or resource names.
   - A scheduled query pages someone if `PartitionKey has "@"` ever appears again.

**3. Key trade-offs**

- **Dropping `PartitionKey` as logs arrive:** it stops the leak at once. But you cannot find hot keys until the keys are made-up IDs.
- **Made-up keys plus a lookup:** this adds a point read (about 1 RU) and a pepper to change sometimes. It removes personal data from every log that holds keys.
- **Purge:** it is complete but slow and rate limited. The Delete Data API is faster but is not meant as the GDPR path.
- **Not legal advice:** the DPO and lawyers decide on notifying people and updating the DPIA (privacy impact review).

#### Follow-up question and quick answer

> **Follow-up:** Why not keep email as the key and just encrypt it with Always Encrypted for Cosmos DB?
>
> **Quick answer:** Even if your SDK version can encrypt the key path, the same input then always gives the same output. So the logged value is still a stable fake name for one person. Changing encryption keys then means changing partition keys again. You would also have a key that changes when a customer updates their email. A random made-up key solves both problems.

> 🔗 **Go deeper:** [Diagnostic logs to resource-specific tables](#db-cosmos-partitioning/h-7-diagnostic-logs-send-them-to-resource-specific-tables) · [Personal data in telemetry](#sre-interview-tier3/h-q42-eu-and-uk-regulators-and-your-own-dpo-care-about-personal-data-in-telemetry-design-for-data-residency-and-privacy-in-pulsepay-s-observability) · [Q450. Resumable and provable GDPR erasure across stores](#sa-m09/h-q450-resumable-and-provable-gdpr-erasure-across-stores)

## Throughput, RU/s and capacity models (Q660–Q667)

Capacity is paid for in **request units** per second (RU/s). These cases show how that capacity is divided and where its limits are.

### Q660. Metadata throttling after every AKS deployment

> **Scenario.** A payment gateway on AKS gets bursts of 429 errors from Azure Cosmos DB though RU use never passes 30%. The errors come right after each deployment and pod scale-out. Which limit is it hitting, if not RU/s? What in the start-up code causes it, and how do you prove it?

> **The idea:** Listing or reading databases and containers has its own limit, separate from your data capacity. Start-up code can use it up.

#### Architectural answer

**1. Root cause / core challenge**

It is the **metadata (management) limit**, not the data RU budget. Learn lists a separate 429 for "a high rate of metadata requests". Those are reads, creates and lists of databases and containers, and offer (throughput setting) queries.

- These requests use a budget that the system keeps on the account's primary partition. Learn's limits table sets it at 240 RU/s per account, and that budget **can't be increased**.
- There are also request limits per account over 5-minute windows: 500 Get or List database and container calls, 500 creates and 500 List or Get Keys.
- So Normalized RU stays at 30% while metadata calls fail.

The start-up code multiplies metadata calls by the number of pods. Common causes:

- `CosmosClient` registered as scoped or transient, or created for each handler. Every new client fetches account, database, container and partition metadata. Learn's 429 guide names this problem directly.
- `CreateDatabaseIfNotExistsAsync` or `CreateContainerIfNotExistsAsync` at every start.
- Readiness probes (health checks) that call `ReadContainerAsync`.
- Pods that get account keys through ARM (Azure management) `listKeys` at start.

For example (illustrative), 60 pods with a probe every 10 seconds make 1,800 container reads per 5 minutes. That is already over the 500 limit before any request is served.

```mermaid
sequenceDiagram
    participant P as 60 new pods
    participant A as ARM control plane
    participant M as Cosmos DB metadata partition
    participant D as Data partitions
    P->>A: listKeys at boot, 60 calls
    P->>M: account, database and container reads per client
    P->>M: CreateIfNotExists and probe reads every 10 s
    M-->>P: 429 high rate of metadata requests
    P->>D: payments traffic, normalised RU 30 percent
```

How to prove it:

- **Insights > System > Metadata Requests By Status Code** shows 429s at the same times as rollouts. The **Metadata Requests** metric, split by StatusCode in 5-minute steps, shows the same and can drive an alert.
- The error message says metadata requests, not "Request rate is large". The CosmosDiagnostics text shows database or collection reads, not item operations.
- **Total Requests** for data operations shows no matching 429s.
- The Activity Log shows bursts of listKeys actions during deployments.
- Count `CosmosClient` creations with a log line in the factory. Then scale a staging deployment from 10 to 60 pods and watch the metadata 429s happen again.

**2. Production architectural fix**

1. **One client per process.** Create it once with `CreateAndInitializeAsync`. It prepares caches and connections for the named containers before the first request. So each pod pays the metadata cost exactly once.
2. **Create the database structure in the pipeline.** Databases, containers and indexing policy go in Bicep. Remove every `CreateIfNotExists` and `Read*Async` from start-up and from request paths. Learn says these "should be performed infrequently". Take the names from configuration.
3. **Use cheap probes.** Mark the pod ready once set-up has finished. Liveness should not touch Cosmos DB at all. If you must check the dependency, use a point read of a known item, which is a data call.
4. **Remove keys.** Use workload identity with data-plane RBAC (a `TokenCredential`), then set `disableLocalAuth`. There are no `listKeys` calls to limit and no keys to leak.
5. **Make rollouts smoother.** A small `maxSurge` and HPA (auto pod scaling) scale-up rules stop 60 pods starting in the same second. Wrap any metadata call you cannot avoid in retry with random waits.
6. **Safety rules:**
   - Alert on Metadata Requests with StatusCode 429.
   - Add an architecture test that fails the build if `CosmosClient` is not registered as a singleton.

```csharp
// Program.cs — shape only, check the current docs
var cosmos = await CosmosClient.CreateAndInitializeAsync(
    builder.Configuration["Cosmos:Endpoint"],
    new DefaultAzureCredential(),               // AKS workload identity, data-plane RBAC
    new List<(string, string)> { ("payments", "transactions"), ("payments", "ledger") },
    new CosmosClientOptions { ApplicationPreferredRegions = new[] { "UK South", "UK West" } });

builder.Services.AddSingleton(cosmos);          // never AddScoped/AddTransient
// No CreateContainerIfNotExistsAsync here: Bicep owns schema.
```

**3. Key trade-offs**

- **Preparing at start:** pods take a little longer to become ready. But the first payment no longer pays the empty-cache delay.
- **Structure as infrastructure code:** new containers need a pipeline run, not self-creating code. You lose a little speed of change, and get predictable starts.
- **Entra-only access:** it removes `listKeys` and key changes. But you must manage role assignments, and every tool and connector must support Entra ID.
- **Slower rollouts:** a careful surge makes deployments longer, which is fine for a payments path.

#### Follow-up question and quick answer

> **Follow-up:** Would raising the container's RU/s or turning on burst capacity have hidden this?
>
> **Quick answer:** No. Learn says the metadata budget is kept by the system, and raising provisioned RU/s "has no effect". Burst capacity also applies only to data partition throughput. Only fewer metadata calls fix it.

> 🔗 **Go deeper:** [The client: one per process, direct mode, preferred regions](#db-cosmos-partitioning/h-2-the-client-one-per-process-direct-mode-preferred-regions) · [Q465. HttpClient per call exhausts sockets on AKS](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks)

### Q661. Serverless, autoscale or standard for a permits service

> **Scenario.** A government permit service handles 2,000 requests an hour on weekdays and almost none at night. It has a known 20 times spike on two deadline days a year. Do you choose serverless, autoscale or fixed (provisioned) capacity for Azure Cosmos DB? What are the cost and limit risks of each?

> **The idea:** Each capacity model charges differently when you're idle and limits you differently at peak. Size the normal day and the spike first.

#### Architectural answer

**1. Root cause / core challenge**

This is a small workload with spikes. The real question is what each model charges for when nobody uses it. First work out the size, at 10 RU per request (illustrative; measure it from the `x-ms-request-charge` header):

- **Normal weekday:**
  - 2,000 ÷ 3,600 ≈ 0.6 requests a second.
  - That is about 6 RU/s on average.
  - Allow a peak 10 times higher inside the hour. That is about 60 RU/s.
- **Deadline day:**
  - 20 × 2,000 = 40,000 requests an hour.
  - That is about 11 requests a second.
  - That is 110 RU/s on average, and about 1,100 RU/s at peak.
- **Monthly use:**
  - Assume ten busy hours on each of 22 weekdays.
  - That is 2,000 × 220 × 10 RU ≈ 4.4 million RU a month.

Now the three models:

- **Serverless.** Learn says it suits uneven traffic whose average is under 10% of its peak. You pay only for the RUs you use. Each physical partition serves up to 5,000 RU/s, far above 1,100. But it runs in **one region only** and can never add another. Write time has an SLO (a target) rather than an SLA (a promise with penalties). Learn gives "no assurances of predictable throughput or latency".
- **Autoscale.** Throughput scales between 0.1 × Tmax and Tmax (your chosen maximum). Each hour is billed at the highest value reached, at 1.5 times the manual rate per RU/s, with a minimum of 0.1 × Tmax. The smallest Tmax is 1,000, which scales between 100 and 1,000 RU/s.
- **Standard (manual).** The minimum is 400 RU/s, billed every hour, used or not. Anything above the set figure gets a 429.

How to decide: Learn's own example finds serverless cheaper than 500 RU/s of fixed throughput at 20 million RU a month. This workload uses about a quarter of that.

**2. Production architectural fix**

1. **Agree the requirements before the cost.**
   - Public sector contracts often need a DR (disaster recovery) region, or a throughput and latency SLA.
   - If this service needs one, serverless is not possible. The account cannot add a second region. Changing to provisioned later cannot be undone.
2. **If one region and an SLO are enough: choose serverless.**
   - Alert on **Request Units consumed**. Then a runaway query or a scraping bot shows as a cost event at once, not on next month's bill.
   - Point-read by `id` and partition key to keep RU per request low.
3. **If you need an SLA or a second region: choose autoscale, not standard.**
   - Tmax 1,000 for normal days: a 100 RU/s minimum per region, and 60 RU/s peaks are never limited.
   - For deadlines, keep Tmax at 2,000 all year, or raise it only for that period (below).
   - Keep dynamic scaling on (the default for accounts created after 25 September 2024), so an idle DR region scales down.
4. **Why not standard?** 400 RU/s covers a normal day. But a deadline peak of about 1,100 RU/s is limited unless someone scales in time. Learn's rule: manual is cheaper only when you use the full figure in at least 66% of hours. This workload does nothing all night.
5. **Script the deadline change.** The client SDK can change Tmax on an existing autoscale container. Raising it within partitions × 10,000 RU/s is instant. The lowest value you can go back to is `MAX(1,000, highest Tmax ever / 10, storage in GB × 10)`. After a 2,000 peak that is still 1,000, so you can safely undo the change.

```csharp
// Timer job: raise Tmax the day before a deadline, restore it after (shape only, check current docs)
public static async Task SetDeadlineModeAsync(Container container, bool deadline)
{
    int tmax = deadline ? 2_000 : 1_000;   // illustrative sizing from the arithmetic above
    ThroughputProperties target = ThroughputProperties.CreateAutoscaleThroughput(tmax);
    ThroughputResponse result = await container.ReplaceThroughputAsync(target);
    // Log result.Resource.AutoscaleMaxThroughput for the change record
}
```

**3. Key trade-offs**

| Model | Cost in an idle hour | Limit risk | Choose when |
|---|---|---|---|
| Serverless | Only used RUs | Limit of 5,000 RU/s per partition. No throughput SLA | One region, and an SLO is enough |
| Autoscale | 0.1 × Tmax every hour, at 1.5× the rate | Only above Tmax or on a hot partition | SLA or DR needed, uneven traffic |
| Standard | Full RU/s every hour | Any minute above the set figure | Steady use above 66% |

#### Follow-up question and quick answer

> **Follow-up:** Finance asks for a fixed yearly figure. Does that rule out serverless?
>
> **Quick answer:** Not by itself. Serverless gives a changing bill, so limit the risk instead. Use a usage alert, an RU budget per request in CI, and a clear plan to move to provisioned throughput if monthly use passes the break-even point. If a contract needs a fixed figure, choose autoscale. Its worst case is Tmax every hour, which you know in advance.

> 🔗 **Go deeper:** [Throughput modes: manual, autoscale and serverless](#db-cosmos-partitioning/h-throughput-modes-manual-autoscale-and-serverless) · [Throughput operations with az](#db-cosmos-partitioning/h-10-throughput-operations-with-az)

### Q662. Leaving serverless after a viral weekend

> **Scenario.** A game start-up launched on serverless Azure Cosmos DB to keep costs near zero. A viral weekend raised traffic 50 times, and the leaderboard API was limited for hours, with no burst capacity or priority-based execution to help. What did serverless give up, and how do you move off it safely?

> **The idea:** **Serverless** capacity depends on how many partitions you have, which depends on data size. A small busy container can hit a ceiling.

#### Architectural answer

**1. Root cause / core challenge**

Serverless gives up a fixed bill and takes a limit you cannot raise.

- **The limit comes from data size, not demand.**
  - A serverless container starts at 5,000 RU/s.
  - Each physical partition serves up to 5,000 RU/s.
  - More capacity comes only from more partitions, and partitions grow only with data.
  - A leaderboard container holds little data. So it almost certainly has one partition, and a fixed limit of 5,000 RU/s, however much traffic comes.
- **The usual backup options do not exist.** Learn lists each of these as not supported on serverless:
  - burst capacity;
  - priority-based execution;
  - throughput buckets;
  - throughput redistribution;
  - partition merge.
- **There is no throughput or latency promise, and only one region.**

The traffic surge made it worse. A "top 100" leaderboard is usually an ORDER BY query. It costs far more than a point read, and it runs again on every player refresh.

How to prove it:

- **Normalized RU Consumption**, split by PartitionKeyRangeId, stays at 100% on one range.
- The 429 message is "Request rate is large", not the metadata version. So this is the RU/s budget, not a client start-up problem.
- **Total Request Units** stays flat near 5,000 a second while the request count rises.

**2. Production architectural fix**

1. **Now: take the leaderboard off the database.**
   - Serve it from Azure Managed Redis (a sorted set) or an in-memory cache with a 5–10 second TTL, with single-flight refresh (only one request rebuilds it). One query per refresh period replaces thousands.
   - When Cosmos DB limits you, return the last cached board, never an error.
2. **Rebuild the read model.** Use the change feed to keep a ready-made leaderboard document, or a Redis sorted set, up to date as scores arrive. Then the busy path is a point read (about 1 RU for a 1 KB item), not a query.
3. **Convert the account in place.** Changing serverless to provisioned throughput became generally available in May 2025. In the portal, choose **Change capacity mode to provisioned throughput**. Know the rules first:
   - It **cannot be undone**.
   - There is no promise on how long it takes. No management actions can run while it is in progress.
   - The Cosmos DB team's GA post says there is no downtime.
   - Each container becomes **manual** throughput at partitions × 5,000. So a one-partition leaderboard container lands at 5,000 RU/s, exactly where it was limited. The change alone gains nothing.
4. **Then set the size.**
   - Switch each container to autoscale (portal, CLI or PowerShell; not the client SDK).
   - Raise Tmax. Up to partitions × 10,000 RU/s is instant. Above that, the service splits partitions in the background, which usually takes 4–6 hours. So scale up before the next marketing campaign, not during it.
5. **Turn on the tools you did not have.**
   - Burst capacity helps only partitions below 3,000 RU/s.
   - Priority-based execution: mark background score writes as low priority.
   - Dynamic scaling, so idle partitions are not billed at the hot partition's level.
6. **Do it in a quiet hour.** First try the change on a non-production copy, as the GA post advises. A converted account that is deleted is restored as provisioned, whatever the date of the backup.

```bash
# After the capacity-mode change (portal) completes - shape only, check current docs
az cosmosdb sql container throughput migrate -g rg-game -a cosmos-game \
  -d game -n leaderboard -t autoscale
az cosmosdb sql container throughput update -g rg-game -a cosmos-game \
  -d game -n leaderboard --max-throughput 10000   # 1 partition x 10,000 = instant
az cosmosdb update -g rg-game -n cosmos-game --enable-priority-based-execution true
```

**3. Key trade-offs**

- **Minimum cost:** provisioned throughput bills at least 0.1 × Tmax every hour. Serverless bills zero on an idle day. The start-up gives that up.
- **Cannot go back:** after the change you cannot return to serverless. So the "near zero" option is gone for that account. A new serverless account for development and test keeps it there.
- **Old cached data:** a leaderboard 5–10 seconds old is fine for a game, but not for paying a prize. Settle payments from the database.
- **Another option:** stay on serverless and rely only on the cache. That works only if every busy path stays far below 5,000 RU/s per partition. It is a bet against the next viral weekend.

#### Follow-up question and quick answer

> **Follow-up:** Why not just write lots of filler data into the serverless container to force more partitions?
>
> **Quick answer:** It would add partitions in time, because capacity is partitions × 5,000 RU/s. But you pay for the storage, splits happen on the service's timetable, and one hot logical key still stops at 10,000 RU/s on one partition. It is a trick that gives a limit you cannot predict. Converting to provisioned throughput gives a known limit.

> 🔗 **Go deeper:** [Burst capacity](#db-cosmos-partitioning/h-burst-capacity) · [Putting the burst levers in order](#db-cosmos-partitioning/h-putting-the-burst-levers-in-order) · [Homepage stampede on a 1.8-second rebuild](#sa-m11/h-q517-homepage-stampede-on-a-1-8-second-rebuild)

### Q663. Dynamic autoscale per region and partition

> **Scenario.** A travel search company runs an autoscale container in three regions. When one search partition in one region gets busy, every partition in every region scales to maximum, and the monthly bill triples. What does dynamic scaling per region and partition change, and what new risks come with it?

> **The idea:** Classic autoscale bills every partition and region at the level of the busiest one. Dynamic scaling lets each follow its own load.

#### Architectural answer

**1. Root cause / core challenge**

This is how classic autoscale is documented to work. It scales "based on the most active region and partition". Learn's autoscale page says: "Without dynamic scaling, the system scales all partitions uniformly based on the hottest partition". The setting applies in every region.

Example (illustrative): Tmax is 60,000 RU/s over 6 physical partitions, so each partition can reach 10,000.

- One hot search partition hits 100% in one region.
- There are 6 × 3 = 18 partition-regions (one partition in one region). All of them are billed at 10,000.
- That is 180,000 RU/s for that hour.

With scaling per partition:

- The hot one is billed at 10,000.
- The other 17, at about 20% use, are billed at about 2,000 each.
- That totals about 44,000.

Billing uses the highest value reached in each hour. So one hot minute an hour is enough to triple the bill.

How to prove it:

- `az cosmosdb show` reports `enablePerRegionPerPartitionAutoscale: false`. Dynamic scaling is on by default only for accounts created after 25 September 2024, and this account is older.
- **Provisioned Throughput** follows the hot partition's **Normalized RU Consumption** hour by hour, in all three regions.

```mermaid
flowchart LR
    hot["Hot search partition<br/>region A at 100%"] --> mode{"Dynamic scaling on?"}
    mode -->|"No"| uni["All 18 partition-regions<br/>scale to 10,000 RU/s"]
    uni --> billA["Hour billed at 180,000 RU/s"]
    mode -->|"Yes"| ind["Hot partition scales to 10,000<br/>others follow own usage"]
    ind --> billB["Hour billed near 44,000 RU/s"]
    ind --> cap["Hot partition still capped<br/>at Tmax / partitions"]
```

**2. Production architectural fix**

1. **Turn on dynamic scaling.** It is a setting for the whole account, with no downtime. It applies to every autoscale container and autoscale shared-throughput database in the account. Manual containers are not affected.

   ```bash
   # Azure CLI 2.71.0 or later
   az cosmosdb update -g rg-travel -n cosmos-search --enable-prpp-autoscale true
   az cosmosdb show -g rg-travel -n cosmos-search --query enablePerRegionPerPartitionAutoscale
   ```

2. **Watch the right metric.**
   - **Autoscaled RU**, split by PhysicalPartitionId, shows each partition-region scaling on its own.
   - **Provisioned Throughput** now means the hourly sum of the highest value each partition reached in each region. Update cost (FinOps) dashboards and any scaling scripts.
   - Learn warns against making scaling decisions from `ReadThroughputAsync()` or Provisioned Throughput. Use Normalized RU Consumption.
3. **Fix the hot spot, not just the bill.** Find the hot key with `CDBPartitionKeyRUConsumption`. A search partition keyed by destination, at holiday peaks, is a key design problem. Cache the most popular searches, or spread the key, for example with a hierarchical key or a synthetic ending.
4. **Check the write set-up.** For accounts with multi-region writes, the autoscale rate per RU/s equals the manual rate, so autoscale is always the right choice. For accounts with one write region, autoscale costs 1.5 times the manual rate. So dynamic scaling is what makes the read regions affordable.

**3. Key trade-offs and new risks**

- **No extra room.** Each partition still stops at Tmax ÷ partitions in every region. So a hot partition is limited exactly as before. Dynamic scaling cuts cost. It does not add capacity.
- **Harder cost forecasts.** The bill becomes a sum over 18 partition-regions that each move on their own. Set the budget alerts again.
- **Failover (switching to another region).** A DR region that has scaled down rises again automatically and at once, up to its share. Learn notes that its Normalized RU Consumption includes copied writes, so a quiet region is never at zero. Still load-test a failover.
- **Hidden problem.** Cheaper hot partitions remove the cost pressure that used to force a key redesign. Keep a target (SLO) for the 429 rate on each partition.
- **Reach.** It covers the whole account, with no way to turn it off for one container. So check what it does to the other containers' bills too.

#### Follow-up question and quick answer

> **Follow-up:** Could you get the same saving by lowering Tmax instead?
>
> **Quick answer:** Only by limiting requests. Lowering Tmax lowers every partition's limit, including the hot one's. So the search partition would return 429s sooner. You also cannot go below `MAX(1,000, highest Tmax / 10, storage GB × 10)`. Dynamic scaling keeps the limit and stops the other partitions scaling up with the hot one.

> 🔗 **Go deeper:** [Metrics: Normalized RU Consumption per partition](#db-cosmos-partitioning/h-9-metrics-normalized-ru-consumption-per-partition) · [Cosmos DB: multi-region writes and conflict resolution](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution)

### Q664. Per-partition autoscale cannot borrow RU/s

> **Scenario.** A utility billing company turned on per-partition autoscale on a container with a 60,000 RU/s maximum over 12 physical partitions. It expected the busy month end partition to borrow from idle ones. It still hits limits at about 5,000 RU/s. Why, and what are the real options?

> **The idea:** Per-partition autoscale changes what you pay, not the limit. Each partition still only gets its own share of the maximum.

#### Architectural answer

**1. Root cause / core challenge**

Per-partition (dynamic) autoscale changes **billing and scaling down**. It does not change any partition's limit.

- Learn says a container's Tmax "is divided evenly across all physical partitions". The most one partition can scale to is Tmax ÷ partitions, so 60,000 ÷ 12 = **5,000 RU/s**.
- Dynamic scaling lets each partition scale on its own up to 5,000, and probably down towards 10% of that share (500). Idle partitions are billed near their minimum instead of following the hot one up. No partition can borrow another's unused share.

Three other tools do not help either:

- **Burst capacity** is only for partitions set below 3,000 RU/s, and these have 5,000.
- **A split** gives each new half part of the key range. It does not create extra RU/s for one key.
- **One hot logical key** is limited to 10,000 RU/s whatever you do.

Why 12 partitions for 60,000 RU/s, when 6 would be enough? Either storage is above about 300 GB (50 GB per partition), or someone once scaled higher. Check which, because it decides whether a merge is possible.

How to prove it:

- **PhysicalPartitionThroughput**, split by PhysicalPartitionId, shows 5,000 on each partition.
- One PartitionKeyRangeId is at 100% Normalized RU Consumption at month end.
- `CDBPartitionKeyRUConsumption` shows whether one key, such as the current billing cycle or a large industrial account, takes most of that range.

**2. Production architectural fix**

1. **Now: slow down the month end job.** Run it at **low priority** and limit its share with a **throughput bucket** (for example 60% of the container). Then customer reads still work. Spread the run over more hours if the deadline allows.
2. **Cheapest real fix: raise Tmax.**
   - Setting Tmax to 120,000 gives every partition 10,000. That is instant, because 12 × 10,000 already fits the current layout.
   - With dynamic scaling, idle partitions are still billed near their own minimum (probably 10% of their new 10,000 share). Most of the extra cost is the hot partition's month end hours, plus that higher minimum.
   - Side effect: the lowest Tmax you can later go back to rises to 12,000.
3. **Targeted fix: redistribute throughput (preview).** Give the hot partition 10,000. Give the other 11 partitions about (60,000 − 10,000) ÷ 11 ≈ 4,545 each, so the total stays the same.
   - This needs the `cosmosdb-preview` CLI extension.
   - The policy then becomes **Custom**. You cannot change container throughput until you reset it with `--evenly-distribute`.
   - The hot range changes when the key changes, so script it for each cycle.
   - Learn does not say how it works with dynamic autoscale, so test that first.
4. **If storage is small: merge (preview).** Six partitions would give 10,000 each at the same Tmax. But merge does not allow accounts with point-in-time restore, CMK (your own encryption keys) or multi-region writes. It also blocks SDKs older than the supported versions. Billing data usually has continuous backup, so merge is often not possible.
5. **Lasting fix: the key.** If one logical key needs more than 10,000 RU/s, nothing above helps. Spread month end writes with a hierarchical key (account, then billing period) or a synthetic ending (`cycle-2026-11-07`). Then reads must query all the endings.

```bash
# Targeted redistribution (preview) - partition IDs from PhysicalPartitionThroughput
az extension add --name cosmosdb-preview
az cosmosdb sql container redistribute-partition-throughput -g rg-bill -a cosmos-bill \
  -d billing -n invoices --target-partition-info "0=4545 1=4545 ... 7=10000 ... 11=4545"
# After month-end
az cosmosdb sql container redistribute-partition-throughput -g rg-bill -a cosmos-bill \
  -d billing -n invoices --evenly-distribute
```

Pass the full map. Learn notes that if the new values per partition do not add up to the current total, the container total changes to match. The partition IDs here are illustrative. This is shape only, so check the current docs.

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Raise Tmax to 120,000 | Instant, GA, simple | Higher minimum cost and minimum Tmax |
| Redistribute | No extra cost | Preview. Custom policy blocks normal scaling |
| Merge | More RU/s per partition | Preview. Does not work with point-in-time restore (PITR) or CMK |
| New key | Removes the limit | Work to move data. Reads must query several keys |

#### Follow-up question and quick answer

> **Follow-up:** If you move 20,000 RU/s to the hot partition, what happens?
>
> **Quick answer:** It first gets 10,000. The service then splits it and spreads the 20,000 across the two new partitions, and the container total rises. If the hot spot is one logical key, the split does not help, because that key stays on one new partition at 10,000.

> 🔗 **Go deeper:** [Physical partitions](#db-cosmos-partitioning/h-physical-partitions) · [Synthetic partition keys](#db-cosmos-partitioning/h-synthetic-partition-keys) · [Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys)

### Q665. Priority-based execution for batch and balance reads

> **Scenario.** A retail bank's nightly interest batch and its mobile app's balance reads share one Azure Cosmos DB container. When the batch ran into the 7 am rush, customers saw 429 errors and empty balances. How would priority-based execution have changed this? How do you mark requests, and what does it not promise?

> **The idea:** **Priority-based execution** says which requests are slowed first when capacity runs out. It doesn't add any capacity.

#### Architectural answer

**1. Root cause / core challenge**

The batch job and the app shared one RU/s budget, with no rules about who goes first.

- Each interest write is cheap, but there are very many. Together they push each physical partition to 100% Normalized RU Consumption.
- From 7 am, balance point reads wait for the same per-second budget. They get 429s and use up their retries. The app then shows a blank balance instead of an older one.

Priority-based execution became generally available in November 2025. When requests go over the set RU/s, it limits **low priority** requests first. Here, the batch writes would have taken most of the 429s, while balance reads got through.

The batch would then have finished even later. That is the right choice for a bank's customers, but it moves the problem to the batch's deadline.

How to prove it:

- **Total Requests**, split by StatusCode, shows 429s.
- The same metric, split by OperationType, shows reads failing while bulk upserts run.
- The batch's own logs show it starting later each night.

```mermaid
sequenceDiagram
    participant B as Accrual batch, low
    participant C as Cosmos DB container
    participant M as Mobile app, high
    B->>C: bulk upserts fill the partition budget
    M->>C: balance point read at 07:05
    C-->>B: 429 to low priority first
    C->>M: read served
    B->>C: SDK retries after the advised delay
    Note over B,C: batch slows, so its deadline is now the risk
```

**2. Production architectural fix**

1. **Turn it on for the account.** Use the Features page or `az cosmosdb update --enable-priority-based-execution true` (CLI 2.81.0 or later). It is free, and it reserves no RU/s.
2. **Set the priority clearly on each request or client.** Requests with no setting default to **High**. So you must mark the batch Low. Use .NET SDK 3.38.0 or later.

   ```csharp
   // Batch writer: everything it sends is low priority
   var low = new ItemRequestOptions { PriorityLevel = PriorityLevel.Low };
   await container.UpsertItemAsync(accrual, new PartitionKey(accrual.AccountId), low);

   // Mobile API: explicit high, so a future default change can't demote it
   var high = new ItemRequestOptions { PriorityLevel = PriorityLevel.High };
   var balance = await container.ReadItemAsync<Balance>(id, new PartitionKey(id), high);
   ```

   Put the setting in one shared data access layer, chosen by workload, not at many places in the code.
3. **Add a hard limit as well as a priority.**
   - A **throughput bucket** limits the batch to, for example, 50% of the container. Set it in Data Explorer. Then use `ItemRequestOptions.ThroughputBucket` or `WithThroughputBucket` on the batch's client (SDK 3.63.0 or later).
   - Buckets reserve nothing. But they stop the batch taking the whole budget, even before anyone competes for it.
4. **Protect the deadline.**
   - Start the batch earlier.
   - Raise autoscale Tmax during the batch period.
   - Let the batch save its progress and continue later. Then it can pause at 06:45 instead of competing with the peak (a bulkhead, or wall, in time).
5. **Show something, never blank.** On a 429 or a timeout, the app shows the last known balance from a cache, with an "as at" time.

**3. Key trade-offs: what it does not guarantee**

- **Best effort only.** Learn says it "doesn't guarantee always throttling low priority requests", and there is no SLA.
- **No extra capacity.** If balance reads alone go over a partition's RU/s, they still get 429s.
- **Consistency warning.** Under **Strong** or **Bounded Staleness**, priority for reads may not work, and low priority writes can run anyway. A bank that chose Strong for balances must test this, or serve balances at Session consistency.
- **Other limits.** Its results can vary on shared-throughput databases, and it is not supported on serverless.
- **Retries still cost.** The SDK retries low priority 429s under its normal retry rules. A fast retry loop adds load, so set the batch's retry options on purpose.

#### Follow-up question and quick answer

> **Follow-up:** Why not move the batch to its own container instead?
>
> **Quick answer:** The batch writes the same balance items that the app reads. So a separate container breaks the single source of truth, unless you add a step that joins them. Separate by budget (bucket plus priority) and by time (time window and saved progress). Use separate containers only when the workloads touch different data.

> 🔗 **Go deeper:** [Priority-based execution](#db-cosmos-partitioning/h-priority-based-execution) · [Priority: shoppers high, jobs low](#db-cosmos-partitioning/h-6-priority-shoppers-high-jobs-low) · [Bulkheads between PDF exports and dashboards](#sa-m05/h-q241-bulkheads-between-pdf-exports-and-dashboards)

### Q666. Low default priority throttles checkout first

> **Scenario.** A platform team made low priority the default in a shared data library. Now an online marketplace's checkout writes are limited first during every catalogue import, because the import team set high priority. How did a sensible default backfire, and how do you control who may use which priority?

> **The idea:** A default priority applies to everyone who doesn't choose one. Make important requests explicit, and control who can ask for high.

#### Architectural answer

**1. Root cause / core challenge**

Priority-based execution (generally available since November 2025) has two levels, High and Low. When a container uses more than its provisioned RU/s, Cosmos DB limits Low requests first. The service default is High.

Learn says requests with no priority "are executed with **high** priority". You can change that default for the whole account with the CLI (`--default-priority-level low`).

The platform team changed it in their shared library instead, probably through `CosmosClientOptions.PriorityLevel`. Three facts turned that into an outage.

1. **The request beats the client.** In the .NET SDK, a priority set on `RequestOptions` replaces the client value. Checkout had never set one, so it got Low. The import team wrote `PriorityLevel.High`, so they overrode the library.
2. **Bulk follows the client.** With `AllowBulkExecution`, the SDK docs say the client's priority is used. So a bulk importer uses whatever its client says, for every write.
3. **Anyone can claim a priority.** It is a request header that the caller sets. No RBAC role, policy or quota checks whether that caller should get High. Any code with data access can claim it.

So the two workloads swapped places. Priority also reserves nothing ("no reservation of RU/s", says the FAQ). It is best effort, with no SLA.

How to prove it:

- **Total Requests** and **Throttled Request Percentage** both have a `PriorityLevel` field. Split by `PriorityLevel` and `StatusCode`. You will see 429s on Low writes during the import, and almost none on High.
- `CDBDataPlaneRequests` in the diagnostic logs shows that the limited operations are checkout's creates and upserts.

```mermaid
sequenceDiagram
    participant C as Checkout API
    participant L as Shared library
    participant I as Catalogue import
    participant DB as Cosmos DB container
    L->>C: client default Low
    I->>DB: bulk upserts marked High
    C->>DB: order writes inherit Low
    Note over DB: consumption above provisioned RU/s
    DB-->>C: 429, low priority throttled first
    DB-->>I: served
```

**2. Production architectural fix**

1. **Now: swap the labels.** Quickly change checkout to set `PriorityLevel.High` on its order writes and reads. Deploy the importer again with a Low client. Until then, run imports at quiet times.
2. **Make priority a named workload type, not a silent default.** The library's factory asks for a type when you create a client. `Interactive` (a user is waiting) means High and `Background` means Low. Nothing gets Low because someone forgot to choose.

```csharp
// Shape only — check the current docs. PriorityLevel needs SDK 3.38.0+.
public enum WorkloadClass { Interactive, Background }

public static CosmosClient Create(string endpoint, TokenCredential cred, WorkloadClass cls) =>
    new(endpoint, cred, new CosmosClientOptions
    {
        PriorityLevel = cls == WorkloadClass.Interactive ? PriorityLevel.High : PriorityLevel.Low,
        AllowBulkExecution = cls == WorkloadClass.Background   // bulk uses the client's priority
    });
```

3. **Choose the account default on purpose.**
   - Either keep the service default of High and mark all batch work Low.
   - Or set the account default to Low, so unknown callers (scripts, notebooks) start low.
   - Choose the second only after every user-facing path sets High clearly.
4. **Control who can use High.**
   - A build check fails any `PriorityLevel.High` that is not on an approved list of user-facing services. A Roslyn analyser (code checker) or an architecture test both work.
   - Changes to that list need the platform team's review.
5. **Enforce it with something the caller cannot just claim.**
   - Throughput buckets limit a workload's share of a container's RU/s, up to five buckets per container. You can set a default bucket for the container, so unmarked callers are limited too.
   - Buckets are still chosen in client code. So they limit harm but do not prove intent. They need .NET SDK 3.63.0 or later.
   - For full separation, give imports their own container or their own throughput. Then move the data across with the change feed at a controlled speed.
6. **Alert on changes.**
   - Page someone when Low priority writes get 429s on a user-facing container.
   - Also page when the High share of `TotalRequestUnits` on that container rises during a known batch period. That means someone has claimed High.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Service default High, batch marked Low | Callers that forget stay safe | A forgotten batch job competes as High |
| Account default Low | Unknown callers start low | Any unmarked user-facing path gets worse |
| Throughput buckets | A hard limit per workload | Still chosen by the client. Not for shared-throughput databases or serverless |
| Separate container | Real separation | Extra RU/s and a pipeline to move data |

#### Follow-up question and quick answer

> **Follow-up:** Why not just let checkout retry more when it is limited?
>
> **Quick answer:** The SDK already retries 429s, usually up to nine times. More retries only make checkout slower, while the importer keeps taking the RU/s. Priority, buckets and separation change who gets the capacity. Retries only change who waits.

> 🔗 **Go deeper:** [Priority-based execution](#db-cosmos-partitioning/h-priority-based-execution) · [Priority: shoppers high, jobs low](#db-cosmos-partitioning/h-6-priority-shoppers-high-jobs-low) · [Bulkheads between PDF exports and dashboards](#sa-m05/h-q241-bulkheads-between-pdf-exports-and-dashboards)

### Q667. Five-minute load test that measured burst capacity

> **Scenario.** A media streaming service's load test pushed 30% more than the paid 20,000 RU/s for five minutes and passed. In production, the same load for 20 minutes was heavily limited after the first few minutes. What did the test really measure, and how should burst capacity count in capacity planning?

> **The idea:** **Burst capacity** is saved from idle time and soon runs out. A short test may measure savings, not your steady capacity.

#### Architectural answer

**1. Root cause / core challenge**

The test measured saved-up capacity, not the normal capacity. It is like spending savings, not income.

**How burst capacity works.** Learn says each physical partition can save up to 5 minutes of idle capacity (300 s × its own RU/s). It can spend that at up to 3,000 RU/s. Three rules matter here:

- Burst applies only to partitions set below 3,000 RU/s.
- It is "not guaranteed": the service may also use it for background upkeep.
- When the savings are empty, anything above provisioned RU/s gets 429s again.

**The maths (illustrative layout).** Suppose the container holds about 400 GB.

- At 50 GB per partition, that makes 8 physical partitions, each with 2,500 RU/s.
- The test sent 26,000 RU/s, so each partition was about 750 RU/s over its share.
- Full savings are 2,500 × 300 = 750,000 RU.
- They last 750,000 / 750 = 1,000 s, about 17 minutes.
- So a five-minute test passes easily.

**Why production failed sooner.**

1. **Savings were not full.** The test started after an idle period. Production rose from steady traffic that had already used most of the provisioned RU/s, so little was saved.
2. **Uneven load.** Test keys spread load evenly. Real film titles do not. A partition 60% over its share empties full savings in 300 / 0.6 = 500 s, about 8 minutes. Partly full savings empty sooner.
3. **Retries hid the problem.** The SDK retries 429s, usually up to nine times. A test that counts only final success can pass while 429s pile up in Azure Monitor.

If the partitions are at or above 3,000 RU/s, burst does not apply at all. Then the test passed because retries absorbed the limiting.

How to prove it:

- Split **Total Request Units** by `CapacityType` over the test period. Requests served from savings show `BurstCapacity`.
- **PhysicalPartitionThroughput**, split by `PhysicalPartitionId`, gives each partition's RU/s.
- Compare the 429 counts in **Total Requests** with what the load tool reported.

**2. Production architectural fix**

1. **Now.** Raise RU/s to the steady peak with some spare room. Up to partition count × 10,000 RU/s, the change is instant. Or switch to autoscale with a maximum that covers the peak. Autoscale uses its maximum before it uses burst.
2. **Size for steady load per partition, not per container.**
   - Required RU/s ≈ peak RU/s × hottest partition's share × partition count.
   - Take the hottest share from **Normalized RU Consumption** by `PartitionKeyRangeId` in production.
3. **Fix the load test.**
   - Run at least as long as the real peak, and well past the time the savings run out: 60 minutes here, not 5.
   - First warm up the container at normal load, so the savings start at a realistic level.
   - Use the same spread of keys as production.
   - Turn off SDK retries, or log every retry. Fail the run if 429s pass about 1–5% of requests, or if p99 latency (the slowest 1% boundary) breaks its target. Learn calls that 429 range healthy for evenly spread partitions.
   - Run once with burst turned off for the account, or subtract the `BurstCapacity` RUs. Learn says turning burst on takes 15–20 minutes to work, so allow time when you change it either way.
4. **In the capacity plan, treat burst as a cushion.** It covers spikes of seconds to a few minutes, such as the first seconds of a premiere. It never counts as capacity.

```bash
# Shape only — check the current docs. RUs served from burst, minute by minute.
az monitor metrics list --resource "$COSMOS_ID" \
  --metric TotalRequestUnits --interval PT1M --aggregation Total \
  --filter "CollectionName eq 'playback' and CapacityType eq 'BurstCapacity'"
```

5. **Safety rule.** Alert when `BurstCapacity` RUs continue for more than a few minutes. Long burst means the provisioned RU/s are already too low.

**3. Key trade-offs**

- **Pay for the steady peak.** Limits are predictable, but you pay for idle RU/s at quiet times.
- **Autoscale.** It covers 20-minute peaks without manual scaling. But each RU/s costs more than manual (check current pricing).
- **Rely on burst.** It is free, but gives no promise. It has a 3,000 RU/s limit and stops for partitions of 3,000 RU/s or more. Use it only for short spikes.
- **Long load tests.** They cost more test time and RU/s. But only they show what happens when the savings run out.

#### Follow-up question and quick answer

> **Follow-up:** If we raise RU/s so each partition passes 3,000 RU/s, do we lose burst capacity?
>
> **Quick answer:** Yes. Learn says partitions at 3,000 RU/s or more cannot use burst. That is fine, because the higher base now covers the steady load. You give up a free cushion with no promise, and get capacity that is promised.

> 🔗 **Go deeper:** [Burst capacity](#db-cosmos-partitioning/h-burst-capacity) · [Putting the burst levers in order](#db-cosmos-partitioning/h-putting-the-burst-levers-in-order) · [429s are a signal, not a failure](#db-cosmos-partitioning/h-429s-are-a-signal-not-a-failure)

## Data modelling, indexing and query cost (Q668–Q674)

These cases show how the shape of a document and its indexes changes the cost of every read and write.

### Q668. Index-everything policy on 300-property products

> **Scenario.** An online shop's product list writes 2,000 updates a second, each a 300-field document. With the default index-everything rule, each write costs about 45 RU. How do you redesign the index rules? Which queries break when you leave out paths, and how do you roll out the change safely?

> **The idea:** Every indexed field adds cost to every write. Index only what your queries filter or sort on.

#### Architectural answer

**1. Root cause / core challenge**

The default policy indexes every property and puts range indexes on every string and number. So each write updates index entries for all 300 properties, including nested ones.

The cost is 2,000 × 45 = 90,000 RU/s for writes alone. Learn says that indexing fewer paths can "substantially reduce the latency and RU charge of write operations". It also says the index can grow larger than the data itself when everything is indexed.

Most of those 300 properties are only for display: long descriptions, marketing text, image details and text for each language. No query ever filters or sorts on them.

How to prove it:

- Replay a sample of real updates against a copy, and read each response's `RequestCharge`.
- Turn on `PopulateIndexMetrics` for each real query type. `UtilizedSingleIndexes` lists the paths that queries really use. Everything else costs money and gives nothing.
- Diagnostic logs (`CDBDataPlaneRequests`) show that writes use most of the RU.

**2. Production architectural fix**

1. **List the query types.** Collect them from code, the query diagnostic logs, and the search or feed exports. Typical queries filter on category, brand, status, price and stock, and sort by `updatedAt`.
2. **Design an opt-in policy (only chosen paths are indexed).**
   - Exclude the root `/*` and include only the paths that queries use.
   - Include the partition key path clearly. Learn says it is not indexed under the exclude strategy, and filters on it would then scan everything.
   - Add composite indexes for sorts on several properties.

```json
{
  "indexingMode": "consistent",
  "excludedPaths": [ { "path": "/*" } ],
  "includedPaths": [
    { "path": "/categoryId/?" }, { "path": "/brand/?" }, { "path": "/status/?" },
    { "path": "/price/?" }, { "path": "/stock/available/?" }, { "path": "/updatedAt/?" }
  ],
  "compositeIndexes": [[
    { "path": "/categoryId", "order": "ascending" },
    { "path": "/price", "order": "ascending" }
  ]]
}
```

   The other choice is opt-out: keep `/*` and exclude the heavy branches such as `/attributes/*`, `/descriptions/*` and `/media/*`. Learn recommends opt-out in general, because new properties are then indexed automatically. With 300 properties and a write-heavy load, opt-in is a deliberate exception.

3. **Know what breaks.**
   - A filter on a path that is no longer indexed becomes a **full scan**. Its RU cost then grows with data size. It still returns results, so the cost problem is silent.
   - An `ORDER BY` on one property with no index **fails**. Learn says it "always needs a range index".
   - An `ORDER BY` on several properties fails without its composite index.
   - A new property that a team adds later is not indexed until someone changes the policy.
   - `id` and `_ts` are always indexed.
4. **Roll it out safely.**
   - Measure write RU per update on a copy, before and after. Run every query type against the new policy with index metrics, and fix gaps before production.
   - Make the change in **one** policy update. Learn says removals in one update keep query results consistent and complete. Removals spread over several updates do not.
   - Removing an index takes effect at once. Any query you missed scans everything right away, so release query changes first.
   - Apply it at a quiet time. An index rebuild uses RU at a lower priority than your traffic.
   - Follow progress with `PopulateQuotaInfo` and the `x-ms-documentdb-collection-index-transformation-progress` header.
   - To roll back you add the paths again, which needs a full rebuild. Be sure before you remove.
5. **Safety rule.**
   - A CI test replays the list of queries with `PopulateIndexMetrics` against a test container that has the saved policy. It fails if any query shows a filter with no index, or a scan.
   - The indexing policy lives in Bicep next to the code.

**3. Key trade-offs**

- **Write RU and storage.** Both fall a lot. You must measure how much. Never promise a number before the replay.
- **Risk of opt-in.** Every new query needs a policy change. One forgotten path means a full scan or an `ORDER BY` error.
- **Opt-out, excluding big branches.** It is safer when the data shape changes, but saves less.
- **Large catalogues with rich search.** Move filter-style search to Azure AI Search, fed from the change feed. Then Cosmos DB indexes only the paths needed to run the business.

#### Follow-up question and quick answer

> **Follow-up:** Could you set indexing mode to None during a large reload and switch back afterwards?
>
> **Quick answer:** Yes. Learn suggests exactly that for bulk work: switch back to Consistent and watch the rebuild progress until it finishes. Queries cannot use the index until then, and None is not allowed while TTL is on. So it suits an offline reload, not a live catalogue with 2,000 updates a second.

> 🔗 **Go deeper:** [Indexing: how it works and what it costs](#db-cosmos-modeling/h-indexing-how-it-works-and-what-it-costs) · [Indexing policies](#db-cosmos-modeling/h-8-indexing-policies) · [Indexes: the price of fast reads](#sd-storage-engines/h-10-indexes-the-price-of-fast-reads)

### Q669. Composite index for clinic, start time and urgency

> **Scenario.** A clinic booking platform's appointment query filters on clinic and sorts by start time, then urgency. In one form it fails; in another it costs 3,000 RU. What is missing from the index rules, and how do you prove the fix with query and index measures?

> **The idea:** Sorting on several fields needs a **composite index** that matches the order. Without it, the query fails or costs far more.

#### Architectural answer

**1. Root cause / core challenge**

The policy has range indexes on every path, but no composite index (an index over several fields together). Two documented rules explain the two failures.

1. **The query that fails** is `WHERE c.clinicId = @clinic ORDER BY c.startTime, c.urgency DESC`. Learn says queries that sort on two or more properties "require a composite index". The index paths must match the sort in order and direction, or be its exact reverse. Without that, the query errors.
2. **The 3,000 RU query** is the workaround someone released: `ORDER BY c.startTime` alone, with urgency sorted in the API.
   - Learn says a filter on one property with a sort on another "will still succeed" without a composite index. But it costs more, "particularly if the property in the ORDER BY clause has a high cardinality" (many different values).
   - Start times are almost all different. The engine must join the clinic filter with a sort on this almost unique property. So it usually loads far more documents than it returns.
   - If the container is not partitioned by clinic, each query also goes to every physical partition.

How to prove it:

- Read query metrics with `FeedResponse.Diagnostics.GetQueryMetrics()` (.NET SDK 3.36.0 or later). In `ServerSideCumulativeMetrics`, **Retrieved Document Count** is far higher than **Output Document Count**.
- `PopulateIndexMetrics` lists a `PotentialCompositeIndexes` entry with a High impact score.

**2. Production architectural fix**

1. **Add composite indexes that match the sort exactly.** Learn's rules:
   - Properties filtered with equals come first, in both the index and the `ORDER BY`.
   - Order and direction must match, or be exactly reversed.
   - Each composite index can serve at most one range filter, and that property goes last.

```json
"compositeIndexes": [
  [ { "path": "/clinicId", "order": "ascending" },
    { "path": "/startTime", "order": "ascending" },
    { "path": "/urgency", "order": "descending" } ]
]
```

2. **Rewrite the query to use it.** Add the filter property to the sort: `ORDER BY c.clinicId ASC, c.startTime ASC, c.urgency DESC`. The clinic is fixed, so the result order stays the same. The engine can then serve both the filter and the sort from one index.
3. **Watch the range filter.** "Today onwards" adds `c.startTime >= @from`. Learn allows one range filter per composite index, placed last. So check with index metrics that this index serves it. If not, add a second composite index on (clinicId, startTime) and let the engine combine them.
4. **Add before you switch.** The composite index works only after its rebuild finishes. Learn notes that until then, the query keeps using range indexes. Keep the old query until progress reaches 100, then switch.
5. **Fix routing too.** Pass the partition key in `QueryRequestOptions` if the key contains the clinic. If it does not, the query still crosses partitions, and the data model should be reviewed.
6. **Prove it on the real query.**

```csharp
// Shape only — check the current docs. GetQueryMetrics needs .NET SDK 3.36.0+.
var it = container.GetItemQueryIterator<Appt>(q, requestOptions: new QueryRequestOptions
{
    PartitionKey = new PartitionKey(clinicId),
    PopulateIndexMetrics = true            // troubleshooting only, not in steady state
});
var page = await it.ReadNextAsync();
var m = page.Diagnostics.GetQueryMetrics().CumulativeMetrics;
log.LogInformation("RU {ru} retrieved {r} output {o} index {ix}",
    page.RequestCharge, m.RetrievedDocumentCount, m.OutputDocumentCount, page.IndexMetrics);
```

   Success looks like this:
   - `UtilizedCompositeIndexes` shows the new index.
   - Retrieved is about equal to output.
   - RU falls from 3,000 to a small part of that. Write down the measured figure.
7. **Safety rule.** Add a test that runs every sorted query against the test environment. It fails on a `PotentialCompositeIndexes` entry with a High score, and records RU per query as a budget.

**3. Key trade-offs**

- **Each composite index adds write cost and storage.** Add one for each real sort type, not every combination.
- **Direction matters.** To support both "most urgent first" and "least urgent first" within a time slot, you need a second composite index. The exception is when the whole sort can be reversed.
- **Sorting in the app.** Fine for small pages, but it cannot page correctly with continuation tokens.
- **Index metrics.** Use them only for finding problems and in CI. Learn advises against leaving them on in production.

#### Follow-up question and quick answer

> **Follow-up:** Why did the composite index show no improvement for the first two hours after you deployed it?
>
> **Quick answer:** Adding an index starts a rebuild in the background, and queries use the new index only when it finishes. Watch the transformation progress header with `PopulateQuotaInfo`. Change the query, and judge the fix, only after it shows 100.

> 🔗 **Go deeper:** [Prove a query uses the index](#db-cosmos-modeling/h-9-prove-a-query-uses-the-index) · [Indexing: how it works and what it costs](#db-cosmos-modeling/h-indexing-how-it-works-and-what-it-costs)

### Q670. Midday index transformation and a mid-way rollback

> **Scenario.** An education publisher changed the index rules on a 6 TB container at midday. For six hours, the queries it should speed up stayed expensive, and an engineer reversed it halfway. What happens while indexes rebuild, what did reversing cost, and how do you plan such changes?

> **The idea:** Indexes are rebuilt in the background with spare capacity. New queries benefit only when the rebuild finishes.

#### Architectural answer

**1. Root cause / core challenge**

**What a rebuild does.** Learn describes it as online, in place and in the background. How long it takes depends on provisioned throughput, item count and item size. It uses your provisioned RU, but "at a lower priority than your CRUD operations or queries".

At midday on a 6 TB container, there was little spare RU, so the work moved very slowly.

**Why the queries stayed slow.** That is how it is designed. "Queries will only utilize new indexed paths once an index transformation is complete." Until then, queries run exactly as before.

**What the reversal cost.** It was not an undo. It was a second policy update, which starts another rebuild. The costs:

- **Wasted work.** The RU spent on hours of partial indexing were thrown away. Learn does not say whether partial progress survives a later change, so plan as if it starts again.
- **The hidden cost, if the change also removed paths.** For example, the engineer may have replaced a range index with a composite index.
  - Removals take effect at once: "the query engine will immediately stop using it, and will do a full scan instead".
  - Reversing then *adds* those paths again.
  - An added path cannot be used until another rebuild over 6 TB finishes.
  - Queries that needed the old index scanned everything, from the first change until the second rebuild finished.

```mermaid
flowchart LR
  A["12:00 policy change<br/>adds composite,<br/>drops range path"] --> B["Dropped path:<br/>full scans at once"]
  A --> C["Transformation runs<br/>on leftover RU"]
  C --> D["New paths unused<br/>until 100 percent"]
  D --> E["Rollback mid-way:<br/>second policy change"]
  E --> F["Partial work wasted"]
  E --> G["Re-added path needs<br/>another 6 TB pass"]
```

How to prove it:

- The progress header `x-ms-documentdb-collection-index-transformation-progress` (read with `PopulateQuotaInfo`) and the portal's progress view.
- `SqlContainerUpdate` events in metrics and the activity log give the times of the changes.
- Query metrics show a jump in Retrieved Document Count for the affected queries.

**2. Production architectural fix**

1. **Now.** Let the current (reversal) rebuild finish. Do not change the policy again, because each change starts over. Watch progress. For now, move heavy queries away from the affected paths, or cache their results.
2. **Treat every policy change as a release.**
   - **Add first, remove later.** Learn's rule for replacing an index: add the new one, wait for the rebuild to finish, and only then remove the old one. This is "expand and contract" for indexes.
   - **Group changes.** Put all additions in one update, and all removals in a later update.
   - **Choose the time.** Run large rebuilds at quiet times. They use leftover RU, so a quiet night is better than a busy noon.
   - **Practise on a copy.** Use a point-in-time restore or a container copy of the 6 TB. Measure how long it takes at realistic RU/s, and check the new indexes with index metrics.
   - **Consider extra RU/s.** Learn links duration to provisioned throughput, so a temporary increase may help. Measure it in the practice run. Stay below partition count × 10,000 RU/s, or partitions split for good.
3. **Let the code wait for completion.**

```csharp
// Shape only — check the current docs.
var resp = await container.ReadContainerAsync(new ContainerRequestOptions { PopulateQuotaInfo = true });
var progress = long.Parse(resp.Headers["x-ms-documentdb-collection-index-transformation-progress"]);
if (progress < 100) { /* keep the old query path; feature flag stays off */ }
```

4. **Safety rules.**
   - The indexing policy lives in Bicep and changes only through a pipeline. The pipeline blocks a new policy while a rebuild is under 100%, and posts progress to the change ticket.
   - Set `disableKeyBasedMetadataWriteAccess` on the account (Azure Policy has a built-in rule for it). Then clients with keys cannot change container settings, and changes go through management calls approved by Entra. Check the current docs for exactly which actions it blocks.
   - The runbook says: never reverse during a rebuild. Finish, measure, then decide.

**3. Key trade-offs**

- **Waiting for a quiet time.** It delays the benefit by a day. But it does not compete with users, and there are no surprise full scans.
- **Temporary RU/s.** It costs money and risks a partition split. Keep it within the current partition count.
- **Practising on a 6 TB copy.** It costs storage and time, but it is the only reliable time estimate.
- **Two steps: add, then remove.** You keep both indexes for a while, and pay extra write RU and storage. In return, there is no period of full scans.

#### Follow-up question and quick answer

> **Follow-up:** Is there any change that is safe to reverse at once?
>
> **Quick answer:** Removing a path you just *added* is effectively instant for queries, because they were not using it yet. Anything that adds a path again costs a full rebuild. So "add back" is always the expensive direction. That is why you remove last, and only after measuring.

> 🔗 **Go deeper:** [Indexing policies](#db-cosmos-modeling/h-8-indexing-policies) · [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases) · [Indexing: how it works and what it costs](#db-cosmos-modeling/h-indexing-how-it-works-and-what-it-costs)

### Q671. Unbounded embedding in candidate documents

> **Scenario.** A hiring platform puts every application, note and interview comment inside each candidate document. Busy candidates are near the maximum item size, a one-line note costs 80 RU to save, and some writes fail. Where should embedding (storing inside) stop, and how do you restructure step by step?

> **The idea:** Storing related items inside a document works only while the list stays small. Lists that grow forever need their own items.

#### Architectural answer

**1. Root cause / core challenge**

The candidate document holds three arrays (lists) with **no size limit**. Learn's modelling guide says to embed (store inside) only when there are few child items, they change rarely, and the data "does not grow without bound". Notes and comments break all three rules.

Three effects follow.

1. **Fixed limit.** An item can be at most 2 MB (the UTF-8 length of its JSON). Above that, the write returns **413 Entity too large**. Those are the failing writes.
2. **Write cost grows with item size.** Learn lists item size, property count and indexed properties as things that drive RU. Saving one line replaces the whole large document, and re-indexes every embedded property. So it costs 80 RU, not the few RU a small item would cost.
3. **Patch does not save it.** Partial document update saves network traffic. But the patch FAQ says users "shouldn't expect a significant reduction in RU". The item is still rewritten, and still grows.

Reads suffer too. Every profile view loads a document of about a megabyte to show a name and three notes.

**How to prove it:**

- For each write, log `RequestCharge` next to the size of the item as JSON.
- Draw one against the other.
- Then count 413 errors by candidate. The expensive candidates and the failing candidates will be the same few very large ones.

**2. Production architectural fix**

The rule: **embed what has a size limit and is read together, and link to what grows.**

1. **Choose where the child items live.**
   - If the container's partition key is `/candidateId`, put applications, notes and comments in the same container as separate items, with a `type` field. They share the candidate's logical partition. So one query returns the history, and a transactional batch can change parent and child together.
   - If the key is `/id`, create a `candidateActivity` container keyed by `/candidateId` instead. You then lose all-or-nothing changes with the parent.
   - A busy candidate is nowhere near the 20 GB limit of a logical partition, so you do not need a hierarchical key here.
2. **Expand: new writes go to child items now.** Behind a feature flag, every new note becomes its own item. The read path joins the old embedded array with the new child items, and removes repeats by entry ID. The growth stops on day one.
3. **Keep a small summary on the parent.** The candidate keeps `latestNotes` (the last five, an illustrative number), counts and the current application stage. Write the child item and patch the summary in one transactional batch.

```csharp
// Shape only — check the current docs. Same logical partition: /candidateId
var pk = new PartitionKey(candidateId);
TransactionalBatchResponse r = await container.CreateTransactionalBatch(pk)
    .CreateItem(new NoteItem(noteId, candidateId, "note", text, authorId, utcNow))
    .PatchItem(candidateId, new[]
    {
        PatchOperation.Increment("/noteCount", 1),
        PatchOperation.Set("/latestNoteAt", utcNow)
    })
    .ExecuteAsync();
if (!r.IsSuccessStatusCode) { /* nothing committed: retry or surface */ }
```

4. **Move the biggest ones first, then the rest.** A background job goes through the candidates, largest first. It uses a change feed read from the start, or a page by page scan. For each one:
   - It writes child items with **fixed, repeatable IDs** made from the embedded entry IDs. So a retry is a harmless upsert.
   - A batch is limited to 100 operations and a 2 MB request. So a document near 2 MB needs several batches.
   - It ends by replacing the trimmed parent, protected by `IfMatchEtag`. If a user edited the candidate meanwhile, the job reads again and retries.
   - Run it at low priority (priority-based execution), so recruiters go first.
5. **Contract (remove the old part).** When no document has the old array left, delete the join code and the flag.
6. **Safety rules.**
   - A size budget in the data access code alerts on any item over, say, 256 KB (illustrative).
   - Leave long free-text paths such as `/text` out of the indexing policy unless something queries them.
   - Design review: every array needs a stated maximum size.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Child items in the same partition | Small writes. All-or-nothing batch with the parent | History needs a query, not one point read |
| Separate container | Works when the key is `/id` | No transactions across items. Two reads |
| Small summary on the parent | Profile page stays one point read | Summary must stay in step, best in the same batch |
| Patch only, keep embedding | No code change | RU barely falls, and the 2 MB limit still comes |

#### Follow-up question and quick answer

> **Follow-up:** Recruiters still want a profile screen with one request. Doesn't splitting the document undo that?
>
> **Quick answer:** No. The parent keeps everything the first screen shows, so it is still one point read. "Show all notes" becomes a query on `candidateId` in one partition, with a continuation token. That is cheap because it never leaves one logical partition.

> 🔗 **Go deeper:** [Embedding vs referencing](#db-cosmos-modeling/h-embedding-vs-referencing) · [Atomic changes inside one partition](#db-cosmos-modeling/h-3-atomic-changes-inside-one-shopper-s-partition) · [ETag replace and conditional patch](#db-concurrency/h-10-cosmos-db-etag-replace-and-conditional-patch)

### Q672. Denormalising a 60-read recipe page

> **Scenario.** A meal box company stores recipes, ingredients and suppliers as separate linked items in Azure Cosmos DB. So one recipe page makes 60 reads and takes 700 ms. Do you copy data into the recipe (denormalise)? How do you keep copies correct when a supplier changes an allergy notice?

> **The idea:** Copying data into one document makes reads cheap but updates harder. Decide what must stay current, and how it gets updated.

#### Architectural answer

**1. Root cause / core challenge**

This is a relational (table and join) design used in a document database. Learn notes that normalised models (each fact stored once) "can require more round trips". Each point read of a 1 KB item costs about 1 RU. So 60 reads cost about 60 RU, which is cheap. The real cost is delay.

- 700 ms over 60 reads is about 12 ms each.
- So the page almost certainly sends them **one after another**: recipe, then ingredients, then suppliers.

The page is read thousands of times for each recipe edit, and allergy notices change rarely. That is the classic case for a **copy made for reading**. The hard part is the second question.

A wrong allergy copy is a safety problem, not a small display bug. So the design must limit the time the copy can be old, and show it.

**How to prove it:** SDK diagnostics on the page request show 60 operations in a row. Their total time matches the 700 ms.

**2. Production architectural fix**

1. **This week: stop going one by one.** After reading the recipe, collect the IDs and fetch the ingredients in one `ReadManyItemsAsync` call. Learn says it performs better than a query with IN. Then fetch the suppliers the same way. Three round trips replace 60. Expect well under 100 ms (illustrative), with no data model change.
2. **Build a `recipePage` read model.** Use one item per recipe, partition key `/recipeId`. Inside it, store each ingredient's name, quantity, `supplierId`, allergen list and an `allergenRev` (version number). The page becomes one point read. Recipes and ingredients stay the source of truth.
3. **Keep it correct with change feed projectors** (code that builds copies from changes).
   - **Reverse index.** An `ingredientUsage` container, keyed by `/ingredientId`, lists the recipes that use each ingredient. Projector 1 keeps it up to date from recipe changes.
   - **Spreading allergy changes.** A supplier's notice updates the affected ingredient items, and their `allergenRev` goes up. Projector 2 reads the ingredient change feed. It finds the recipes through `ingredientUsage`, and rewrites each `recipePage` entry with an ETag check.
   - **Safe to repeat and in order.** The change feed processor can deliver a change more than once. So apply an entry only if its new `allergenRev` is higher than the stored one. Then replays and late deliveries do nothing.

```csharp
// Shape only — check the current docs. Projector 2 delegate, per changed ingredient
foreach (Ingredient ing in changes)
{
    await foreach (string recipeId in usage.RecipesFor(ing.Id))
    {
        var page = await pages.ReadItemAsync<RecipePage>(recipeId, new PartitionKey(recipeId));
        var line = page.Resource.Lines.Single(l => l.IngredientId == ing.Id);
        if (line.AllergenRev >= ing.AllergenRev) continue;          // replay or older event
        line.Allergens = ing.Allergens; line.AllergenRev = ing.AllergenRev;
        await pages.ReplaceItemAsync(page.Resource, recipeId, new PartitionKey(recipeId),
            new ItemRequestOptions { IfMatchEtag = page.ETag });   // 412 means re-read and retry
    }
}
```

4. **Limit and show the delay.**
   - Alert with the **change feed estimator** when projector delay passes, say, 60 seconds (illustrative).
   - Never let the copy make the final safety decision. Order confirmation and label printing read allergens again from the ingredient items. That costs a few RU at the moment it matters.
   - A nightly check job compares each `recipePage` with the sources, repairs differences and counts them. The count should be zero.
5. **You can rebuild it.** The view comes from other data. So a bad projector release is fixed by replaying the change feed from the start into a new container.

**3. Key trade-offs**

| Option | Read path | Risk of wrong data | Cost |
|---|---|---|---|
| ReadMany only | 3 round trips | None: always reads the source | About 60 RU a page, more delay |
| Embedded `recipePage` | 1 point read | Catches up later: seconds behind, limited by alerts | Projector compute, write RU, a second copy |
| Fully embedded recipes, no source | 1 read | High: every edit must be copied by hand to many places | Cheapest to start, worst to run |

Choose ReadMany alone if page traffic is small. Choose the view when reads far outnumber writes, as here.

#### Follow-up question and quick answer

> **Follow-up:** The supplier's notice arrives while a customer is in checkout, with the old allergen list on screen. What happens?
>
> **Quick answer:** Checkout checks again against the ingredient items, which are the source of truth, not the page copy. If the allergen list changed since the page's `allergenRev`, the customer must accept the new notice before paying. The view makes reads fast. It never makes safety decisions.

> 🔗 **Go deeper:** [Materialised views with the change feed](#db-cosmos-modeling/h-materialised-views-with-the-change-feed) · [The change feed processor, with an estimator](#db-cosmos-modeling/h-6-projector-2-the-change-feed-processor-with-an-estimator) · [Out-of-order change feed updates (Q529)](#sa-m11/h-q529-out-of-order-change-feed-updates-leave-availability-stale)

### Q673. Rebrand fan-out across 4 million posts

> **Scenario.** A creator platform copies each author's name and picture into every post. A top creator with 4 million posts changes brand. The change feed update job then uses all RU/s for six hours and slows the live feed. How do you redesign what is copied, and how do you control the update speed?

> **The idea:** One copied value can mean millions of updates when it changes. Copy what rarely fans out, and control the speed of updates.

#### Architectural answer

**1. Root cause / core challenge**

Learn warns against embedding data that "is used often across items and changes frequently". A display name changes rarely for one author. But the **fan-out** (number of copies to update) has no limit. One profile edit became 4 million writes. Three things made it an outage.

1. **Volume.** At 10 RU per small patch (illustrative), 4 million posts is about 40 million RU of work, started by one click.
2. **All in one place.** If posts are keyed by `/authorId`, all 4 million live in one logical partition. A logical partition can never go over 10,000 RU/s. So the job hit one physical partition hard.
   - Other authors' posts on that partition (the live feed) were limited too, while the container average looked fine.
   - With no speed control, the 429s and retries spread the work over six hours.
3. **No control.** The job ran at the same priority as user traffic, with no limit on parallel work. Every patch also sent a change feed event to every downstream reader: search, notifications, the analytics copy. So the load multiplied.

**How to prove it:**

- Normalized RU Consumption, split by PartitionKeyRangeId, keeps one range at 100%.
- In the diagnostic logs, requests from the job's client make up most of that range.

**2. Production architectural fix**

1. **Now.** Stop the processor. Its lease checkpoints (saved progress) keep its position. Let the hot partition recover, then continue with the speed control in step 4.
2. **Embed only data that never changes.**
   - Posts carry `authorId` and, if you wish, an `authorProfileVersion`.
   - The feed API looks up names and pictures when reading. It uses a memory cache, then Redis, then a `ReadManyItemsAsync` on a `profiles` container keyed by `/authorId`.
   - A feed page of 20 posts has at most 20 authors, and most are already cached. A rebrand becomes **one** profile write plus clearing the cache.
3. **Keep the picture URL stable.** Store `/avatars/{authorId}/{version}` in the profile and serve it through the CDN (servers near users). Posts never hold the URL.
4. **Control the speed of any copy you must keep.** Some readers really need the name stored inside, such as the search index or exports. Update them on purpose:
   - **Throughput bucket.** Run the job on a client in a bucket limited to, say, 10% of the container's RU/s (illustrative). Learn says requests over a bucket's limit are limited even when the container has spare capacity. It needs .NET SDK 3.63.0 or later, and is not available on serverless or shared-throughput databases.
   - **Low priority.** Mark every write `PriorityLevel.Low`, so that when capacity is short, the service drops the job first. Learn calls this best effort, with no SLA.
   - **Limit in the client.** A token bucket (a simple rate limiter) holds the job's own `RequestCharge` to a target rate. It can continue from a saved point, and is safe to repeat because it compares versions.

```csharp
// Shape only — check the current docs.
var opts = new PatchItemRequestOptions { PriorityLevel = PriorityLevel.Low, ThroughputBucket = 3 };
foreach (var post in postsOfAuthor)                      // paged, checkpointed query
{
    if (post.AuthorProfileVersion >= newVersion) continue;   // already applied
    await budget.WaitAsync(estimatedRu: 10);                // client-side RU/s limiter
    var r = await posts.PatchItemAsync<Post>(post.Id, new PartitionKey(post.AuthorId),
        new[] { PatchOperation.Set("/authorName", newName),
                PatchOperation.Set("/authorProfileVersion", newVersion) }, opts);
    budget.Report(r.RequestCharge);
}
```

5. **Safety rules.**
   - Add a modelling rule: *number of copies × how often it changes* must fit a stated RU budget before a field may be embedded.
   - Control profile edits for accounts above a set number of posts. Accept the edit at once, spread it at the controlled speed, and show an "updating" status.

**3. Key trade-offs**

- **Looking up names at read time** adds a cache lookup to every feed request, and depends on Redis. If Redis fails over and many cache misses follow, fall back to ReadMany with a circuit breaker (stop calling a failing part for a while).
- **Slow, controlled updates** mean search shows the old name for hours. That is usually fine for a rebrand. It is not fine for a legal order to remove a name. That needs a fast path with a larger, temporary bucket.
- **Throughput buckets** limit, but do not reserve. User traffic still competes with itself.

#### Follow-up question and quick answer

> **Follow-up:** Why not just partition posts by `postId` so the updates spread evenly?
>
> **Quick answer:** It spreads the load, but the 40 million RU of work remains. You also lose the cheap one-partition "posts by this author" query. Fix the data model first, so a rebrand is not 4 million writes. Choose the key for the real read paths, not for the copy job.

> 🔗 **Go deeper:** [Priority-based execution](#db-cosmos-partitioning/h-priority-based-execution) · [Fan-out on write vs fan-out on read](#sd-case-news-feed/h-deep-dive-1-fan-out-on-write-vs-fan-out-on-read-vs-hybrid) · [Bulk repricing floods invalidation (Q530)](#sa-m11/h-q530-bulk-repricing-floods-invalidation-and-the-database)

### Q674. Analytics GROUP BY starving check-in

> **Scenario.** An airline's revenue team runs hourly GROUP BY queries over the whole bookings container, using 40% of RU/s and slowing online check-in. Do you add a read region, stream the change feed into a data lake (lakehouse) or use Fabric mirroring? What does each cost in freshness and daily work?

> **The idea:** Reports share the same capacity as your app. Heavy totals belong on a separate copy, at the price of some freshness.

#### Architectural answer

**1. Root cause / core challenge**

A GROUP BY with no partition key filter goes to every physical partition and scans the data it adds up. The bookings container is keyed for check-in (by booking or passenger), so reports always go to all partitions. Their RU cost grows with the data, not with the size of the answer.

Reports and check-in use the **same RU/s, in the same region, on the same partitions**. RU/s are divided evenly across physical partitions. So "40% overall" means some partitions hit 100% during the hourly run. Check-in requests on those partitions get 429s.

**How to prove it:**

- Normalized RU Consumption per PartitionKeyRangeId jumps on the hour.
- CDBDataPlaneRequests and CDBQueryRuntimeStatistics, split by client or user agent, show the revenue job's queries using most of the RU on the hour.

```mermaid
flowchart LR
  A["Check-in API"] --> C["Azure Cosmos DB<br/>bookings, write region"]
  B["Revenue GROUP BY,<br/>hourly"] -.->|"today: same RU"| C
  C --> D["Read region<br/>same RU/s again"]
  C --> E["Change feed to<br/>Spark, Delta lake"]
  C --> F["Fabric mirroring<br/>to OneLake"]
  F --> G["SQL analytics endpoint<br/>for revenue team"]
```

**2. Production architectural fix**

1. **Today.**
   - Mark the revenue queries `PriorityLevel.Low`. Priority-based execution is best effort and does not apply to serverless.
   - Even better, give the revenue client a **throughput bucket** limited to, say, 15% (illustrative). Check-in then has the rest of the RU/s, and the reports run more slowly.
2. **Compare the three lasting options.**
   - **Read region.** Learn says R RU/s are provisioned in *each* region. So the total is R × N, and you cannot size regions differently. Point the revenue client at the read region with `ApplicationPreferredRegions`. Check-in in the write region is then separate.
     - Freshness: copied in the background, usually seconds behind.
     - Cost: you pay for the whole container's RU/s and storage again, and every report still pays RU to scan.
     - Worth it only if you want the region for disaster recovery anyway.
   - **Change feed to a lakehouse (a data lake with tables).** A Spark job or change feed processor writes Delta tables. They go into ADLS (Azure Data Lake Storage) or a Fabric Lakehouse.
     - RU cost: reading the change feed uses RU, but only for changes. That is far less than hourly full scans.
     - Freshness: minutes.
     - Operations: you own the pipeline, changes in data shape, filling old data and replays.
     - Latest-version mode does not capture deletes. So cancelled bookings need soft deletes, or the all-versions-and-deletes mode, which needs continuous backup.
   - **Fabric mirroring.** It is generally available. Learn says it copies into OneLake as Delta in near real time, usually minutes, without using the container's Request Units.
     - Needs: continuous backup (Learn recommends the 7-day tier, which is free) and the API for NoSQL.
     - Limits: it does not support accounts with multi-region writes, and nested data appears as JSON text.
     - Cost: the copying compute is free, and OneLake storage is free up to an amount based on your capacity. The revenue team's queries run on Fabric capacity.
   - **Not Synapse Link.** Learn now says Synapse Link for Cosmos DB "is no longer supported for new projects" and points to mirroring.
3. **Recommendation: Fabric mirroring.** It removes reports from the RU budget completely. A freshness of minutes suits an hourly report, and you write no pipeline code.
   - Rebuild the GROUP BYs as T-SQL views on the SQL analytics endpoint.
   - Apply Fabric row-level and column-level security and masking, because passenger PII (personal data) now lives in a second place.
   - Remove the bucket once the old queries are turned off.
4. **Safety rule.** No cross-partition total query runs on the live container without the platform team's approval. Enforce this by giving analysts no data role on the account, only Fabric access.

**3. Key trade-offs**

| Option | Freshness | RU effect | Operations | Extra spend |
|---|---|---|---|---|
| Read region | Seconds | Same scans, in another region | Low | A full second copy of RU/s and storage |
| Change feed to lakehouse | Minutes | Small, change reads only | High: your own pipeline | Spark compute and storage |
| Fabric mirroring | Minutes | None | Low | Fabric capacity for queries. Continuous backup |

Choose the change feed pipeline when you need data changes that mirroring cannot do, or when the account uses multi-region writes.

#### Follow-up question and quick answer

> **Follow-up:** Revenue now wants alerts every minute about filled seats during sales. Is mirroring still right?
>
> **Quick answer:** Not for alerts. A delay of minutes is too slow and too variable for that. Run a change feed processor that keeps small counters for each flight (or sends to Event Hubs for stream processing). Keep mirroring for the hourly and historical analysis.

> 🔗 **Go deeper:** [Fabric mirroring: zero-ETL replication](#de-oltp-ingestion/h-fabric-mirroring-zero-etl-replication) · [What mirroring replaces, and what it doesn't](#de-oltp-ingestion/h-12-fabric-what-mirroring-replaces-and-what-it-doesn-t) · [Cross-partition fan-out in detail](#db-cosmos-partitioning/h-cross-partition-fan-out-in-detail)

## Consistency, multi-region writes and conflict resolution (Q675–Q683)

**Consistency** is how fresh a read is guaranteed to be. These cases cover that choice and what happens when two regions change the same data.

### Q675. Stale address reads across 12 instances

> **Scenario.** A food delivery app uses Session consistency. After a customer edits a delivery address, the next screen shows the old one about 3% of the time. The API runs on 12 stateless instances behind a load balancer. What is the root cause, and how do you let users see their own writes without Strong?

> **The idea:** **Session consistency** lets you read your own writes only if you carry the session token. Different instances don't share it automatically.

#### Architectural answer

**1. Root cause / core challenge**

Session consistency promises that you read your own writes **within one client session**. Learn says it "assumes a single 'writer' session or sharing the session token for multiple writers". A session token is a small marker of how far your writes have got.

Each of the 12 instances has its own `CosmosClient` with its own token cache.

1. Instance A writes the address and gets a new session token.
2. The next request goes to instance B. With round-robin (taking turns), this happens about 11 times in 12.
3. Instance B has no token for that partition, or an older one. Learn says reads without a token "behave as reads with Eventual Consistency".
4. A Session or Eventual read goes to **one replica** (copy). Writes are saved on a local majority, three of the four replicas. If B's read hits the one replica that has not applied the write yet, the customer sees the old address. The window is only milliseconds, so only a few reads fall in it: here, 3%.

Learn's own example is this exact case. Web servers each have their own CosmosClient. They sit behind a load balancer with no affinity (no fixed link between user and server).

```mermaid
sequenceDiagram
    participant U as Customer app
    participant A as API instance A
    participant B as API instance B
    participant C as Cosmos DB replicas
    U->>A: PUT address
    A->>C: write, commits on 3 of 4 replicas
    C-->>A: OK plus session token
    U->>B: GET address, no token
    B->>C: single-replica read
    C-->>B: lagging replica returns old address
```

**How to prove it:**

- Log the instance ID and `Headers.Session` on every write and read.
- Stale reads should always have the write and the read on different instances, with no token on the read.
- Also check that `CosmosClient` is a singleton. A client created for each request has an empty cache every time, and would fail far more often.

**2. Production architectural fix**

1. **Return what was written.** The PUT returns the updated customer document, and the next screen draws from it. This fixes what the user sees, with no extra read.
2. **Pass the session token along.** Learn's documented fix is to send the token to the client "using a cookie or some other mechanism". The client then passes it back on reads.
   - Tokens belong to one partition. The customer's data is in one logical partition (`/customerId`), so one token per customer is enough.
   - Do not look inside it or change it. Learn says not to modify it.

```csharp
// API names checked on Learn; the header name is ours.
ItemResponse<Customer> w = await container.PatchItemAsync<Customer>(
    customerId, new PartitionKey(customerId),
    new[] { PatchOperation.Set("/deliveryAddress", address) });
Response.Headers["x-db-session"] = w.Headers.Session;     // to the app

// Any instance, next request
var opts = new ItemRequestOptions
{
    SessionToken = Request.Headers["x-db-session"].FirstOrDefault()
};
ItemResponse<Customer> r = await container.ReadItemAsync<Customer>(
    customerId, new PartitionKey(customerId), opts);
```

   If the mobile app cannot change quickly, keep the latest token in Redis, keyed by `customerId`, with a short TTL such as five minutes (illustrative). It costs one cache call per read.

3. **Not sticky sessions** (always the same server). That breaks on every scale-out, restart and deployment, and ties you to the load balancer. Use it only for a short time.
4. **Not Strong, and not Bounded staleness for the whole account.** Both read from two replicas. So every read in the account costs about double the RU, to fix one screen.
   - The newer per-request setting `ReadConsistencyStrategy.LatestCommitted` (.NET 3.46+) gives a majority read for just this call.
   - It is in **preview** and works only in direct mode. So treat it as an option to test, not the fix.
5. **Safety rule.** Add an integration test that writes through one instance and reads through another, chosen by a header. Add a metric that counts reads where `_etag` is older than the version the client says it last wrote.

**3. Key trade-offs**

- **Return the written document:** free, but it only covers the screen right after the write.
- **Token carried by the client:** exact and cheap. It needs app and API changes, and tokens can grow.
- **Token held in Redis:** no app change, but it adds a dependency and a call. If Redis is down, fall back to eventual reads instead of failing.
- **Stronger consistency for the account:** one setting to change. But every read costs double RU, and Strong makes writes slower across regions.

#### Follow-up question and quick answer

> **Follow-up:** The account adds a second region, and instances use different preferred regions. Does the token still work?
>
> **Quick answer:** Yes. Learn says that if local replicas lack the data for the token, the SDK tries other replicas. If needed, it tries other regions, until it finds one that has it. Expect slightly slower reads now and then right after a write. That is the price of reading your own writes across regions without Strong.

> 🔗 **Go deeper:** [Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers) · [Carrying the session token](#db-cosmos-modeling/h-4-carrying-the-session-token) · [Read-your-own-writes for seller price edits (Q219)](#sa-m05/h-q219-read-your-own-writes-for-seller-price-edits)

### Q676. Strong override ignored on an Eventual account

> **Scenario.** A stock broker set its account default to Eventual for cheap reads, then asked the SDK for Strong on the order status endpoint. Traders still sometimes see a completed order as open. Why did the per-request setting not help? How do you design for mixed consistency needs on one account?

> **The idea:** A request can ask for weaker consistency than the account default, not stronger. Set the account for your strictest need.

#### Architectural answer

**1. Root cause / core challenge**

The usual `ConsistencyLevel` setting on a request works in one direction only. Learn says consistency "can only be relaxed" (made weaker) for one SDK client or one request. To make it stronger, you must change the account default.

So asking for Strong on an Eventual account never gives you more. Depending on SDK version and connection mode, the request is either rejected or the stronger level is just ignored. Test which one your system does. In neither case do you get a stronger read.

What the endpoint really got was an Eventual read. Learn says the client reads "any one of the four replicas" in the region, and that replica "could be lagging" (behind). The trading engine saved the completed order (the "fill") only a few milliseconds earlier.

So a lagging replica still says "open". If the API reads from a second region, the copy delay between regions adds to that.

Session would not have saved it either. The writer is the trading engine, not the trader's API instance. Learn says that if a client has not written to a physical partition, its reads there "behave as reads with Eventual Consistency".

How to prove it:

- On the status read, log the request diagnostics: the region contacted and the consistency level sent.
- Compare the `_etag` (version tag) the trader saw with the one the fill wrote.
- Use the Probabilistically Bounded Staleness (PBS) metric to show how often Eventual reads have been old.

**2. Production architectural fix**

1. **Today: stop asking an old replica again and again.** When the trading engine raises an "order filled" event, push the result to the trader's screen. Then the screen does not wait for a read to catch up. Keep the read only as a backup.
2. **Turn the default around.** Set the account default to the *strongest* level any path needs. Then make it weaker on each request where cheap reads are fine.
   - For an account with one write region, that is usually Bounded staleness. Its reads use two replicas and return "the newest data available in that region". So in the write region, a status read sees the saved fill.
   - Set the order status client's preferred regions to the write region.
   - Roll out in this order. First, release clear `Eventual` or `ConsistentPrefix` settings on every cheap path. Then raise the default. Learn says to restart applications after a default change, so SDK clients are created again.
3. **Or, per read: `ReadConsistencyStrategy`.**
   - In .NET SDK 3.46 or later, `LatestCommitted` reads the latest saved version from a majority in the local region, even above the account default.
   - It is in **preview** and works only in direct mode.
   - `GlobalStrong` is allowed only on accounts whose default is Strong.
   - Try it, but do not put a broker's critical path on a preview feature.
4. **Add a safety rule.** Add a code analyser or unit test that fails the build when code asks for a level stronger than the account default. Put the account default in the same Bicep module as what the code expects. Then a change to one is reviewed against the other.

```csharp
// Shape only — check the current docs. Account default: BoundedStaleness.
var status = new CosmosClient(endpoint, credential, new CosmosClientOptions
{
    ApplicationPreferredRegions = new[] { Regions.UKSouth } // the write region
});
// Order status: no override, so a two-replica read in the write region
Order o = await status.GetContainer("trading", "orders")
    .ReadItemAsync<Order>(orderId, new PartitionKey(accountId));

// Cheap paths relax explicitly: single-replica reads at half the RU
var cheap = new QueryRequestOptions { ConsistencyLevel = ConsistencyLevel.Eventual };
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Push fills to the screen | No old-data window in the common case | Event plumbing. Reads still need fixing |
| Strong-like default, weaker per request | Supported, GA, clear | Reads you do not weaken cost double RU. One default change affects every app |
| `ReadConsistencyStrategy` | Stronger per read | Preview, direct mode only |
| Separate accounts per consistency need | Clean separation | Two accounts to run, and data must be copied |

Learn says Strong and Bounded staleness reads cost twice the RU of one-replica reads. So weaken every read that can accept old data.

#### Follow-up question and quick answer

> **Follow-up:** Why not make Session the default and pass the fill's session token to the trader's API?
>
> **Quick answer:** It works, but it breaks easily. Session tokens belong to one partition. They must travel unchanged from the trading engine, through the event, to the API's read. Miss one step and the read is silently Eventual again. A push update plus a two-replica read in the write region gives the same promise with fewer parts.

> 🔗 **Go deeper:** [Cosmos DB's five consistency levels](#sd-consistency/h-cosmos-db-s-five-consistency-levels) · [Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers) · [Tunable consistency](#sd-consistency/h-tunable-consistency)

### Q677. Transatlantic Strong consistency for a remittance ledger

> **Scenario.** A cross-border money firm wants Strong consistency (every read sees the latest write) for its ledger across UK South and East US. Write time jumps from 8 ms to 90 ms. Explain why, then choose between Strong, Bounded staleness and one write region with Session reads.

> **The idea:** **Strong** consistency waits for other regions before confirming a write. Distance between regions becomes write time.

#### Architectural answer

**1. Root cause / core challenge**

Every level below Strong saves a write on a local majority (three of four replicas), then copies to other regions in the background. That is the 8 ms. Strong waits for a **global majority**.

Learn says an operation completes "only after ensuring the operation is committed to all regions in the account". Its stated limit at p99 is 2 × the round-trip time between the two farthest regions, plus 10 ms.

The maths:

- Azure's published middle (median) round-trip time from UK South to East US is 78 ms (the July 2026 data).
- One round trip plus the local save gives about the 90 ms you see.
- The p99 limit is 2 × 78 + 10 = 166 ms.

The two regions are only about 6,000 km apart. That is inside the 8,000 km limit, above which Strong is blocked by default. So this is not a set-up mistake. It is the speed of the network, paid on every write.

There are two more costs:

- Strong and Bounded staleness reads use two replicas, so they cost **twice the RU** of other reads.
- With **only two regions**, Learn says that if you lose the read region, you lose write availability. That lasts until you take that region offline (or per-partition automatic failover acts). Dynamic quorum (changing how many copies must agree) needs three or more regions.

To prove the cause, compare server delay with total delay in the request diagnostics. Also check copy delay under the Consistency metrics.

**2. Production architectural fix**

Compare the three options with what the ledger really needs: no double charge, no lost entry, and a stated RPO (how much recent data you can lose).

| | Strong, two regions | Bounded staleness | One write region, Session reads |
|---|---|---|---|
| Write delay | \~90 ms median, 166 ms p99 limit | Local, \~8 ms | Local, \~8 ms |
| RPO if a region fails (Learn) | 0 | Up to K and T. The minimum with several regions is 100,000 writes or 300 s | Under 15 minutes |
| Read cost | 2× RU | 2× RU | 1× RU |
| Main risk | Writes stop if a region is lost | Writes are limited when the delay passes the limit | Old data read in East US |

My choice is **one write region in UK South, zone-redundant (spread over data centres), with Session reads**. The ledger rules are enforced in that region:

1. **Make each posting one all-or-nothing, repeatable-safe write.** Use `id = transferId`. Write the entry and the balance document in one transactional batch on the wallet's partition, protected by an ETag. A retry gets a 409 conflict, not a second charge.
2. **Approve money in the write region.** Balance checks use a client fixed to UK South. East US serves only history and status screens, with Session tokens passed through the API.
3. **Close the RPO gap outside the database.** Every payment instruction also goes through an outbox (a table of messages to send) to the payment networks. A daily check against partner statements finds entries lost in a regional disaster.
4. **If the regulator demands RPO 0,** put the ledger in its *own* account (consistency is set per account), with Strong across nearby regions. UK South to UK West has a published middle round-trip time of 7 ms. Add a third nearby region for dynamic quorum, and check the delay table for the farthest pair. Keep East US for the customer account.

```csharp
// Shape only — check the current docs.
var pk = new PartitionKey(walletId);
ItemResponse<Balance> bal = await ledger.ReadItemAsync<Balance>("balance", pk);
if (bal.Resource.Amount < amount) return Declined();
using TransactionalBatchResponse res = await ledger.CreateTransactionalBatch(pk)
    .CreateItem(new LedgerEntry(transferId, walletId, -amount))  // id = transferId
    .ReplaceItem("balance", bal.Resource with { Amount = bal.Resource.Amount - amount },
        new TransactionalBatchItemRequestOptions { IfMatchEtag = bal.ETag })
    .ExecuteAsync();
// 409: already posted (idempotent). 412: balance moved, so re-read and retry.
```

**3. Key trade-offs**

- **Strong across the Atlantic** gives RPO 0, at about 10 times the write delay, with double-cost reads and weak availability with two regions.
- **Bounded staleness** does not suit a ledger. Its minimum of 100,000 writes or 300 s means losing up to five minutes of data. Writes are also limited when copying falls behind.
- **One write region** is fast and cheap, but needs checks against statements to cover the under-15-minute RPO. East US users pay a trip across regions for anything that moves money.

#### Follow-up question and quick answer

> **Follow-up:** Could you turn on multi-region writes so East US customers write locally, and keep Strong?
>
> **Quick answer:** No. Learn says accounts with multi-region writes cannot use Strong. Even in theory it would not help, because the write would still have to be saved in every region. Multi-region writes also bring conflicts, and a ledger must never solve them with "last writer wins".

> 🔗 **Go deeper:** [PACELC: the trade-off you pay every single day](#sd-consistency/h-pacelc-the-trade-off-you-pay-every-single-day) · [RPO and RTO](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything) · [Strong global inventory versus 50 ms writes](#sa-m05/h-q250-strong-global-inventory-versus-50-ms-writes)

### Q678. Out-of-order live blog posts and the cheapest fix

> **Scenario.** A sports news live blog on Eventual consistency shows "goal disallowed" before "goal", and replies before the posts they answer. A senior engineer proposes Strong. Which of the five consistency levels fixes this at the lowest cost, and what does each stronger level add?

> **The idea:** Eventual consistency promises no order. A level that keeps writes in order can cost less than the strongest one.

#### Architectural answer

**1. Root cause / core challenge**

Eventual gives no promise about order. Learn says a client "might read values older than those values it read in the past". Each poll (repeat request) reads one of four replicas at random.

Poll 1 can hit an up-to-date replica and poll 2 a slow one. The page adds new items with "give me everything since my last time stamp", so it mixes views from different moments.

There is a second cause, about the data model. Learn says read consistency "applies to a single read operation within a logical partition". If posts are partitioned by post ID and replies by reply ID, a reply and its post are in different partitions. **No level except Strong** keeps writes in order across partitions.

To prove it, log the partition key range and the replica that served each poll (the request diagnostics). Then compare one reader's responses with the order of writes.

**2. Production architectural fix**

1. **Fix the data model first.** Partition the live blog by `/blogId`. Then every post, correction and reply for one match is in one logical partition. All consistency promises apply within that scope. One match's write rate fits easily under a logical partition's throughput limit.
2. **Choose Consistent prefix** (reads see writes in order, with no gaps in the middle).
   - It is the cheapest level aimed at order. It has the same one-replica reads, RU cost and write path as Eventual.
   - Read Learn's current wording carefully. Learn defines the promise around transactional batches ("never see out of order writes for a transactional batch"). It says single-document writes "see eventual consistency".
   - So do not treat it as a full answer on its own.
3. **Put the order in the data, so it is right whichever replica answers.**
   - One writer per blog gives each post a `seq` number with no gaps.
   - Replies carry `parentSeq`.
   - The page shows only an unbroken run from the start. It holds back post n + 1 until post n arrives, and never goes back to an older `maxSeq`.
   - A correction is a new post that refers to the goal's `seq`, not an edit of the old one.
4. **Push instead of poll.** Feed a SignalR (live push) hub from the change feed. Learn promises change feed order for each partition key. So with `/blogId` as the key, updates arrive in write order. Put a short edge cache in front of the page for the millions of people who only read.
5. **Change the account default, not a request setting.** A request can only make consistency weaker. So moving from Eventual to Consistent prefix is a change for the account. Then restart the apps.

What each stronger level adds, from cheapest to most expensive:

| Level | Reads | What it adds | Helps this blog? |
|---|---|---|---|
| Consistent prefix | 1 replica, 1× RU | Batches are never seen out of order | Yes, with one partition per blog |
| Session | 1 replica, 1× RU | Read your own writes and never go back in time, per session token | Not for anonymous readers: with no token, reads act like Eventual |
| Bounded staleness | 2 replicas, 2× RU | Newest data in the region. Delay between regions limited by K and T | Yes, at double the read cost |
| Strong | 2 replicas, 2× RU | Always the latest write. With several regions, every write waits for all of them | Yes, plus write delay across regions |

**3. Key trade-offs**

- **Consistent prefix plus number order** costs nothing in RU. But it needs one writer per blog and a little code in the page.
- **Bounded staleness or Strong** doubles the read RU on the busiest read path. The reply problem across partitions remains unless you also fix the data model.
- **Push from the change feed** adds a SignalR layer but removes most repeat reads.

#### Follow-up question and quick answer

> **Follow-up:** Readers of one page see posts disappear and come back between refreshes. Does Consistent prefix stop that?
>
> **Quick answer:** No. It is about order, not about never going backwards. A later poll can reach a slower replica and show a shorter run of posts. Fix it with a rule in the page (never go below the highest `seq` seen), or with Session and a token kept for each reader's connection.

> 🔗 **Go deeper:** [The consistency spectrum](#sd-consistency/h-the-consistency-spectrum) · [Out-of-order change feed updates](#sa-m11/h-q529-out-of-order-change-feed-updates-leave-availability-stale) · [Two-second live scores at 200,000 RPS](#sa-m11/h-q550-two-second-live-scores-at-200-000-rps)

### Q679. Last-writer-wins loses concurrent stock decrements

> **Scenario.** A sportswear brand turns on multi-region writes so shops on three continents reduce stock locally. In a flash sale, 1,100 units are oversold, because updates in different regions overwrite each other (last writer wins). Why were writes lost, and how do you model stock when all regions write (active-active)?

> **The idea:** With writes in several regions, two can change the same value at once. "Last writer wins" silently drops one change.

#### Architectural answer

**1. Root cause / core challenge**

In an account with multi-region writes, each region saves a write on its own local majority and confirms it to the caller at once. It sends the write to the hub (main) region later, and only there is the write "confirmed" for good.

Two shops each read `available: 40` and replace it with 39. Both succeed locally. Their ETag checks pass too, because each checks its *own* region's version.

At the hub, this is a replace conflict (two changes to one item). The default rule is "last writer wins" on `_ts` (the time stamp). The highest value wins the *whole document*, and the other region's reduction disappears.

That customer had already paid. Each lost reduction is one unit sold twice. So 1,100 oversold units means 1,100 reductions overwritten during the sale.

A partial update would not have saved it. Patch joins changes made at the same time only on *different* fields. Learn says: "In case the same property of a document is being concurrently patched across multiple regions, the regular conflict resolution policies apply." Two `incr -1` operations on `/available` still conflict.

```mermaid
sequenceDiagram
    participant EU as Store in Europe
    participant US as Store in America
    participant H as Hub region
    EU->>EU: read 40, replace with 39, local commit
    US->>US: read 40, replace with 39, local commit
    EU->>H: tentative write, ts 1001
    US->>H: tentative write, ts 1002
    H->>H: replace conflict, highest ts wins
    Note over EU,H: Two units sold, stock fell by one
```

How to prove it:

- Conflicts solved by "last writer wins" never reach the conflicts feed. So compare order lines for each product code (SKU) with stock movement.
- If continuous backup is on, the "all versions and deletes" change feed shows every version, including the ones that lost.

**2. Production architectural fix**

1. **Limit the damage.**
   - Send every stock write to one region, the hub, using the stock service's client region list. Stock writes then pay one trip across regions, and conflicts stop.
   - Fix the 1,100 orders: back-order or cancel them, and tell the customers.
2. **Give each region its own stock.** Split each product's sale stock into a share for each region. Use one document per region with `id = sku|region`, written **only** by the region that owns it. No two regions ever write the same item, so no conflict can happen.
3. **Reduce with a conditional patch.** The condition refuses to go below zero. The reduction happens as one step inside the region.
4. **Balance by moving stock, not by sharing it.**
   - A region running low asks a region with spare stock.
   - The giving region takes it off first. The receiving region adds it with a `transferId` that makes repeats safe.
   - Rule that must always hold: sold + remaining + on the way = starting stock.
   - See the escrow (held share) design in Q250.
5. **Plan failover clearly.** If a region goes down, its share is frozen, not taken over. Otherwise two regions would write one document after recovery. A person, or an automatic transfer, moves the stuck share.
6. **Add safety rules.**
   - A job checks the rule every minute and alerts on any difference.
   - A test before the sale sends reductions to one product from two regions at the same time.
   - A design rule: no read-change-write counter on an account with multi-region writes.

```csharp
// Shape only — check the current docs.
string id = $"{sku}|{localRegion}";
try
{
    await stock.PatchItemAsync<RegionStock>(id, new PartitionKey(id),
        new[] { PatchOperation.Increment("/available", -qty) },
        new PatchItemRequestOptions { FilterPredicate = $"FROM c WHERE c.available >= {qty}" });
}
catch (CosmosException e) when (e.StatusCode == HttpStatusCode.PreconditionFailed)
{
    // this region's quota is exhausted: request a transfer or show "sold out here"
}
```

**3. Key trade-offs**

- **One write region for stock** is the simplest and is correct. But far shops pay the delay between regions on each reduction.
- **Shares per region** keep reductions local. But stock can be stuck in one region while another sells out. Moving stock, and a final move to one region, fix that.
- **A separate field per region in one document** would be joined field by field. It keeps everything in one document. But Learn warns against fast repeated updates to one document with multi-region writes. Separate documents are easier to understand.
- **Only adding reservation records** never conflicts. But on its own it cannot enforce a limit without a share behind it.

#### Follow-up question and quick answer

> **Follow-up:** Would a custom conflict procedure that adds up the reductions fix it without a new data model?
>
> **Quick answer:** Only partly. The procedure sees the two conflicting *results* (39 and 39), not the actions. So it cannot know that two units left, unless every write also records its change. And when the hub merges them, both regions have already confirmed the sales. Conflict handling repairs the record. It cannot stop the oversell.

> 🔗 **Go deeper:** [Cosmos DB: multi-region writes and conflict resolution](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution) · [A G-Counter in C#](#sd-multi-region/h-a-g-counter-in-c) · [Strong global inventory versus 50 ms writes](#sa-m05/h-q250-strong-global-inventory-versus-50-ms-writes)

### Q680. Broken merge procedure and an unread conflicts feed

> **Scenario.** A taxi firm uses its own conflict solving stored procedure, but a release broke it. For three weeks, conflicting trip updates went silently to the conflicts feed, which nothing read, and fares used the wrong version. What happened to the data, and how do you find and fix it?

> **The idea:** Custom conflict code can fail after users were told the write worked. Those conflicts wait in a feed that someone must read.

#### Architectural answer

**1. Root cause / core challenge**

If the merge procedure throws an error while running, the documented behaviour is this. The conflicts "are written to the conflicts feed", and "your application then needs to manually resolve" them. The writer is told nothing.

Each region had already confirmed its write locally, and conflict handling happens later in the hub region. So the driver app, the rider app and the office system all saw success.

What happened to the data:

- **Nothing is lost.** The container holds one saved version of each trip. Every other conflicting version waits in the conflicts feed.
- **Your business rule did not choose the saved version.** Learn does not say which version stays saved when the procedure fails. Treat it as random, and check each one with `ReadCurrentAsync`.
- **Billing read the container,** so it priced whichever version stayed. That might be the state before surge pricing or before a cancellation.

The change feed may hide this too. Learn says that on accounts with multi-region writes, latest-version mode can drop a change when a newer change came from another region. Only "all versions and deletes" mode captures every change.

```mermaid
flowchart LR
    A["Driver app write<br/>region A"] --> H["Hub region<br/>conflict detected"]
    B["Back-office write<br/>region B"] --> H
    H --> P{"Merge procedure<br/>succeeds?"}
    P -->|"yes"| C["Container holds<br/>merged trip"]
    P -->|"no, throws"| F["Conflicts feed<br/>unread for 3 weeks"]
    P -->|"no, throws"| X["Container holds one version<br/>not chosen by the rule"]
    X --> Bill["Billing prices<br/>the wrong version"]
```

To prove it, run a query over the feed with `GetConflictQueryIterator` and group the conflicts by date. They should start at the release. The procedure's code should differ from the previous release's.

**2. Production architectural fix**

1. **Fix the procedure first.** Replace it with a corrected version, tested against real captured conflicts. A fixed procedure does not process the old backlog.
2. **Clear the backlog, safe to repeat.** For each conflict, read both versions and apply the *same* merge rule in C#. For example, the trip state with the higher rank wins, and fare fields come from the finished version. Write the result with an ETag check. Record the case in an audit container, and only then delete the conflict.
3. **Price again and settle.** Compare each billed fare with the repaired fare. Send refunds and extra charges through finance approval and customer messages. Do not adjust them automatically.
4. **Do not treat restore as the fix.** Point-in-time restore sets a custom-policy container back to "last writer wins" on time stamp, and does not restore stored procedures. A restored copy (30-day or 35-day tier for three weeks of history) is useful only for investigation.
5. **Add safety rules.**
   - A timer-triggered function counts conflicts in the feed every few minutes. It publishes a custom metric, and pages someone on any count above zero.
   - Tests for the procedure run in a two-region test account that forces conflicts before each release.
   - Each trip's writes go to its home region, so conflicts become rare.
   - Billing prices only closed trips with no open conflict.

```csharp
// Shape only — check the current docs.
FeedIterator<ConflictProperties> it = trips.Conflicts.GetConflictQueryIterator<ConflictProperties>();
while (it.HasMoreResults)
    foreach (ConflictProperties c in await it.ReadNextAsync())
    {
        Trip theirs = trips.Conflicts.ReadConflictContent<Trip>(c);
        var pk = new PartitionKey(theirs.TripId);
        ItemResponse<Trip> ours = await trips.Conflicts.ReadCurrentAsync<Trip>(c, pk);
        Trip winner = TripMerge.Resolve(ours.Resource, theirs); // same rule as the procedure
        await audit.UpsertItemAsync(new ConflictCase(c.Id, ours.Resource, theirs, winner));
        await trips.ReplaceItemAsync(winner, winner.Id, pk,
            new ItemRequestOptions { IfMatchEtag = ours.ETag });
        await trips.Conflicts.DeleteAsync(c, pk);
    }
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Keep the custom procedure | Merges that know the business rules | Code that can fail silently. Needs monitoring and tests |
| Last writer wins on a custom field such as `tripVersion` | No code to break. Conflicts never queue | Loses field-by-field merging. Learn says the custom policy is set only when the container is created, so changing means a new container and a data move |
| Send trip writes to a home region | Very few conflicts | Delay across regions for drivers writing away from home |

#### Follow-up question and quick answer

> **Follow-up:** Is the conflicts feed a reliable audit record you can leave until month end?
>
> **Quick answer:** No. It is a list of work to solve by hand. I could not find documented retention time or alerts for it on Learn, so treat its safety as unproven. Empty it all the time into your own audit store, and alert on its size, like a dead-letter queue (queue of failed messages).

> 🔗 **Go deeper:** [Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree) · [Cosmos DB: multi-region writes and conflict resolution](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution)

### Q681. Delete beats re-add in a shared shopping list

> **Scenario.** A family shopping list app with multi-region writes keeps losing items. One person adds milk again on a laptop in one region while another deletes it on a phone in another. Why does the delete win, and how do you model list actions so the user's intent survives a conflict?

> **The idea:** When one region deletes an item and another replaces it, a rule must pick a winner. Store actions separately to keep what users meant.

#### Architectural answer

**1. Root cause / core challenge**

Each list entry is one item with a predictable `id` such as "milk". So adding it again is an upsert of the same item. Each region saves writes locally, then sends them later to the hub region to solve conflicts.

The phone deletes milk in region B. Region A has not seen the delete yet, so the laptop's upsert counts as a replace. The hub gets a delete and a replace for one `id`: a **delete conflict**.

Learn's "last writer wins" (LWW) rule says the deleted version "always wins" over an insert or replace, whatever the conflict field holds. A later clock time or a custom field cannot help.

Three details make this hard to see:

- **It is silent.** Conflicts solved by LWW do not appear in the conflicts feed.
- **The id design adds conflicts.** Learn warns that often creating the same document ID again after a delete hurts copying between regions.
- **Routing starts it.** Front Door (a global entry point) sends each device to its nearest API. A phone on mobile data or a VPN can land in the other region.

```mermaid
sequenceDiagram
    participant P as Phone via region B
    participant H as Hub region resolver
    participant L as Laptop via region A
    P->>H: delete milk, committed in B, sent on
    L->>H: upsert milk, committed in A as a replace
    Note over H: Delete conflict on the same id
    H-->>L: delete wins, milk gone everywhere
```

**How to prove it:**

- On every write, log the region contacted (from `CosmosDiagnostics`), the item `id` and the action.
- Look for a delete and an upsert of the same `id` from different regions a few seconds apart.
- An "all versions and deletes" reader also shows both actions, because Learn says that mode captures every change in accounts with multi-region writes.

**2. Production architectural fix**

1. **Now: give each list a home region.** Store `homeRegion` on the list, keep one `CosmosClient` per region, and write each list through its home region's client. Two regions never write the same items at once, so the conflicts stop. A relative abroad pays a round trip across regions, which is fine for a shopping list.
2. **Long term: store actions, not the current state.** Use an add-wins observed-remove set (OR-Set). This is a simple CRDT (a data type that merges itself without conflicts).
   - Every add inserts a new item that never changes, with a new GUID: a "tag".
   - A remove inserts a marker that names only the tags that device had seen.
   - Milk is on the list while any of its tags has no marker. An add at the same time makes a tag the phone never saw, so it survives.
   - Nothing on the busy path is replaced or deleted, and ids are unique, so no conflicts happen. Two devices removing the same tag both write `rm-{tag}`, and either copy means the same thing.
   - With `/listId` as the partition key, one query on one partition reads the whole list.
3. **Edits.** A change of quantity or "bought" is a new tag plus a removal of the old one.
4. **Clean-up (compaction).** Set the container's `DefaultTimeToLive` to -1, so only items given a `ttl` expire. When you remove a tag, give it a `ttl` far longer than the copy delay (illustrative: 30 days), and give its marker a longer one. The marker must live longer than the tag, or the item comes back.
5. **Safety rule.** A property test (many random cases) replays random orders of adds and removes across two clients. It checks that an add the other side never saw survives.

```csharp
// Shape only — check the current docs. Partition key /listId, DefaultTimeToLive = -1
public record AddTag(string id, string listId, string name, string type = "add");
public record RemoveMark(string id, string listId, string tagId, int ttl, string type = "remove");

Task AddAsync(string listId, string name) =>
    container.CreateItemAsync(new AddTag(Guid.NewGuid().ToString(), listId, name),
                              new PartitionKey(listId));      // fresh id: no conflict

async Task RemoveAsync(string listId, IEnumerable<string> seenTagIds)
{
    var batch = container.CreateTransactionalBatch(new PartitionKey(listId));
    foreach (var tag in seenTagIds)                           // only tags this device saw
        batch.UpsertItem(new RemoveMark($"rm-{tag}", listId, tag, ttl: 40 * 86400));
    using TransactionalBatchResponse result = await batch.ExecuteAsync();
}
```

**3. Key trade-offs**

- **Home region per list:** quick, with no data model change. A far writer pays delay, and the list must move if its home region fails.
- **OR-Set:** the user's intent survives any order of events. The app joins tags when reading, and storage grows until clean-up runs.
- **Add-wins is a choice you make.** "Clear the list" must name the tags it saw, or it keeps items added at the same time.
- **One write region:** for a family app, this removes conflicts completely. Multi-region writes are worth it only if writing during a region outage matters more.

#### Follow-up question and quick answer

> **Follow-up:** Why not write a custom conflict stored procedure that lets the re-add win?
>
> **Quick answer:** A custom policy can be set only when the container is created, so it means a new container and a data move. If the procedure throws an error, conflicts go silently to the conflicts feed. And Learn's own sample procedure still lets a tombstone (delete marker) win. Intent stored in the data can move anywhere and can be tested.

> 🔗 **Go deeper:** [Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree) · [Cosmos DB multi-region writes and conflict resolution](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution)

### Q682. Multi-region writes or failover for an EU CRM

> **Scenario.** A customer system software company wants multi-region writes "for resilience" across two EU regions, though 95% of users are in one country. Compare it with one write region plus automatic failover on data loss, recovery time, cost, conflicts and app changes. Which do you choose, and why?

> **The idea:** Writing in many regions mainly improves time without writes, not data loss. It also adds conflicts your app must handle.

#### Architectural answer

**1. Root cause / core challenge**

"Resilience" mixes two different numbers, and multi-region writes improve only one of them.

- **RPO (the data you lose) does not change.** Learn's durability table gives an RPO under 15 minutes for Session, Consistent prefix and Eventual in a multi-region account. That is true with one write region *or* with several. Only Strong gives an RPO of 0, and Strong is not allowed with several write regions.
- **RTO (the time without writes) does change.**
  - With several write regions, Learn expects no downtime if the SDK is set up with `ApplicationRegion` or `ApplicationPreferredRegions`.
  - With one write region and no per-partition failover, writes stop until a failover finishes. That is either a forced failover (Learn calls this "offline region") or a service-managed failover.
  - Learn warns that service-managed failover "might take one hour or more". Reads continue from the other region the whole time.

So the real question is this. Must writes keep working within minutes when a whole region fails, and will the business accept conflicts to get that?

Two Learn options close part of the gap:

- **Forced failover:** the on-call person starts it, and Learn recommends it for getting back quickly.
- **Per-partition automatic failover (PPAF):** for accounts with one write region, it moves only the affected partitions, automatically. It needs .NET SDK 3.62.0 or later, and is billed in the Business Critical tier, like multi-region writes.

To prove where you stand, measure the time without writes in a forced failover practice.

**2. Production architectural fix**

| | One write region and service-managed failover | Multi-region writes |
|---|---|---|
| RPO if a region is lost | Under 15 min (Session) | Under 15 min (Session) |
| RTO for writes | Maybe an hour or more. Minutes with your own forced failover. Per partition with PPAF | About zero if the SDK is set up |
| Throughput bill | RU/s reserved in both regions (T × N) | T × N, at the multi-region write rate (Learn: the cost "can vary") |
| Conflicts | None | Last writer wins (LWW) by default. A delete always wins |
| App changes | Preferred regions, and retries during failover | Routing to the local region, repeatable-safe writes, new handling of uniqueness and counters |

My choice is **one write region, in the EU region nearest the main country**, with the second region for reads and failover.

1. **Zone redundancy in both regions.** A zone (data centre) failure is far more likely than a region failure, and needs no failover at all.
2. **PPAF**, if the SDK upgrade is possible. Otherwise turn on service-managed failover as a safety net, plus a **forced failover runbook** with a target such as 15 minutes (illustrative). The old region comes back as a read region, so plan the "change write region" step to go back.
3. **Session consistency**, with both regions in `ApplicationPreferredRegions`, so the SDK follows the write region with no new deployment.
4. **Capacity for the remaining region.** Learn says to plan for the lost region's load: use autoscale, or provision more than you need.
5. **Practice every three months** and measure write downtime and data at risk.

Choose multi-region writes only if a contract demands almost zero write RTO. Even then, send all writes to the main region with Front Door priority routing, so conflicts happen only during a failover. CRM risks remain:

- Two sales people edit one sales opportunity in different regions. With LWW, one edit is lost silently.
- A unique key, such as a contact's email, is checked only locally. So both regions can accept a duplicate.
- Retries after a region change can apply a patch twice, if it is not safe to repeat.

```csharp
// Shape only — check the current docs. The SDK follows the account's current write region
var client = new CosmosClient(accountEndpoint, new DefaultAzureCredential(), new CosmosClientOptions
{
    ApplicationPreferredRegions = new List<string> { Regions.WestEurope, Regions.NorthEurope }, // illustrative
});
```

**3. Key trade-offs**

- **Same RPO, better RTO.** Multi-region writes buy the ability to write, not data safety.
- **Conflicts are a product decision.** Every container needs a conflict rule, and a custom rule can be set only when the container is created.
- **Cost.** Two regions already pay for RU/s twice. The extra cost is the higher rate for multi-region writes, or for PPAF, which is also in the Business Critical tier.
- **Choose differently** if your users really are spread across regions, or if a few minutes without writes costs more than a rare lost edit.

#### Follow-up question and quick answer

> **Follow-up:** The regulator then demands an RPO of zero. What changes?
>
> **Quick answer:** Learn says only Strong consistency with one write region gives an RPO of 0. At p99, write delay becomes about two round trips between the regions plus 10 ms, which nearby EU regions can accept. But with only two regions, Learn says writes stop when the read region fails, until you take that region offline. Add a third region if you also need writes to stay up.

> 🔗 **Go deeper:** [RPO and RTO](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything) · [Choosing a multi-region data shape](#sd-multi-region/h-choosing-a-multi-region-data-shape) · [Customer-managed failover for a 15-minute RTO](#sa-m12/h-q595-customer-managed-failover-for-a-15-minute-rto)

### Q683. A portal region add moves patient notes to Asia

> **Scenario.** An engineer at a European online doctor service wants to speed up Asian patients. They add a Southeast Asia region to the Azure Cosmos DB account with consultation notes. It takes five minutes in the portal. Which legal duties did that break, and which safety rules stop it happening again?

> **The idea:** Adding a region copies all the data and its backups there. It's a legal decision, not just a performance setting.

#### Architectural answer

**1. Root cause / core challenge**

Adding a region copies the whole account. Learn says all data must be fully copied and saved in the new region before the region is shown as available. That means every database and container. So every European patient's notes are copied, not only the Asian patients'.

Continuous backups are also taken in every region the account has. So backup copies now exist in Southeast Asia too.

The engineer needed only management write rights, which Contributor or DocumentDB Account Contributor give. No data access was needed.

A general "Allowed locations" policy probably would not have stopped it. It checks the resource's own `location` field, which does not change when you add a copy region. Test that in a sandbox (test) subscription.

It may not even have made things faster. Writes still go to the European write region. Reads get faster only if an app layer in Asia lists Southeast Asia first in its preferred regions.

**Duties probably broken (confirm with the DPO, the data protection officer, and lawyers; this is not legal advice):**

- **Moving data abroad.** Under UK and EU GDPR Chapter V, storing health data in Singapore, where Southeast Asia is hosted, is a transfer to a third country. It needs an adequacy decision (an official approval of that country) or suitable protections, such as SCCs or the IDTA (standard transfer contracts). It also needs a transfer risk review.
- **Sensitive data.** Consultation notes are health data under Article 9. A new storage place for high-risk processing needs an updated DPIA (privacy impact review). The processing records and privacy notice must list the transfer.
- **Contracts.** Client contracts, data processing agreements and bid promises often say UK or EU hosting. This change breaks them.
- **Patient privacy and change control.** An unchecked change to where medical records live breaks the company's own information rules and ISO 27001-style controls. The DPO decides whether it is also a personal data breach that must be reported.

**How to prove it:** the Activity Log shows who did it, when, and the account write. Portal metrics show the date the region came online.

**2. Production architectural fix**

1. **Contain (hours).**
   - Remove the Southeast Asia region. With one write region, a read region can be removed directly.
   - Ask Microsoft support to confirm in writing what stays there, especially the continuous backups taken in that region.
   - Record the timeline for the DPO's review.
2. **Prevent with policy.** Assign the built-in **Azure Cosmos DB allowed locations** policy with Deny at the management group, allowing only UK and EU regions. Learn says it limits the locations used when deploying Cosmos DB resources, for legal location rules. Exceptions go through a reviewed request, not a portal click.
3. **Prevent with access rules.**
   - No permanent Contributor rights on live data accounts. Use PIM (short-time access with approval) for emergency work.
   - Change region, failover and backup settings only through Bicep in a pipeline. There, a `what-if` preview showing changes to the list of locations needs a second approver.
4. **Detect.** Alert on every successful write to the account. Send a weekly list of changes to the data protection owner. Tag accounts with `dataResidency=uk-eu`, so the policy and alerts can target them.

```kusto
// Any control-plane change to Cosmos DB accounts, for an alert rule
AzureActivity
| where OperationNameValue =~ "MICROSOFT.DOCUMENTDB/DATABASEACCOUNTS/WRITE"
| where ActivityStatusValue =~ "Success"
| project TimeGenerated, Caller, ResourceGroup, _ResourceId, Properties
```

5. **Solve the real speed problem.**
   - **Measure first.** APIs that make many round trips to Europe usually cost more time than database distance.
   - **Cache only non-personal content near users:** static files and reference data, through Front Door.
   - **A separate deployment if needed.** If Asian patients need hosting in their region, the legal team approves a country. You then deploy a separate copy of the system (a stamp) with its own account. Each patient's data lives in their home country area, never in one global account.

**3. Key trade-offs**

- **Deny policies slow down real disaster recovery work.** Approve the paired EU regions in advance, so a failover design never needs an exception at 3 a.m.
- **One account per legal area** doubles the operations: separate backups, keys and deployments, and reports across regions from data with names removed.
- **Edge caching** helps only with non-personal content. Health data stays at the main server.
- **Pipeline-only changes** remove the five-minute fix during an incident. So keep a PIM emergency path that is recorded.

#### Follow-up question and quick answer

> **Follow-up:** Legal approves Singapore with SCCs. Is the read region acceptable now?
>
> **Quick answer:** Approval is needed but is not enough. The copy still holds every European patient's notes. So you need a legal reason for all of them, not just the Asian patients. Data location should follow the person: a separate account for patients registered in Asia, with routing by home country. That also gives the Asian deployment local writes, which a read copy never would.

> 🔗 **Go deeper:** [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [EU residency across Global, Data Zone and regional](#sa-m07/h-q309-eu-residency-across-global-data-zone-and-regional)

## Change feed, TTL, backup and data protection (Q684–Q692)

The **change feed** is a list of changes to your items. These cases cover reading it, expiring data, restoring it and controlling access.

### Q684. Four leases cap twenty change feed instances

> **Scenario.** A manufacturer's equipment event processor, built on the change feed processor, falls three hours behind at shift change. It runs 20 instances, but only 4 ever hold leases (work claims), and the estimator shows lag still growing. Why do more instances not help, and how do you scale reading the change feed?

> **The idea:** The change feed gives each partition's work to one reader at a time. Extra instances beyond that have nothing to do.

#### Architectural answer

**1. Root cause / core challenge**

The change feed processor (a library that reads changes) creates one lease (work claim) for each feed range, which means one for each physical partition. Learn says a lease "is owned by one instance at any time, so the number of instances shouldn't be greater than the number of leases".

Four leases means four physical partitions. So 16 of the 20 instances do nothing. Each still checks the lease container: Learn's default is a lease query every 17 seconds. More instances cost the lease container more RUs.

Why four? Each physical partition serves at most 10,000 RU/s and 50 GB. So this container is at most 40,000 RU/s and under 200 GB.

Inside one lease, work is strictly one after another: read a batch, run your code (the delegate), save progress (checkpoint), read again. If your code makes one write to another system for each event, one at a time, each lease's speed is limited by that write's delay.

Maths (illustrative):

- 2 ms per event gives 500 events a second per lease, so 2,000 a second in total.
- At shift change, every machine reports at once, say 8,000 events a second.
- The waiting work grows by 6,000 events a second. More pods cannot change that.

**How to prove it:**

- Use `GetChangeFeedEstimator`. Each lease shows its `EstimatedLag` (changes still waiting; it is a count, not a time) and its owner `InstanceName`. You will see 4 owners.
- Is the lag the same on all leases (so your code is slow), or uneven (so one equipment line is hot)?
- Check how long your code takes per batch.
- Check for 429s on the target and lease containers. Learn says limiting there delays processing.

**2. Production architectural fix**

1. **Now: make each lease faster.**
   - Learn promises order only for each partition key. So process a batch in parallel lanes, one lane per equipment ID, keeping order inside each lane.
   - Wait for every lane before returning. Learn warns that the processor may save progress before unfinished async work is done, and then events can be lost.
   - Turn on `AllowBulkExecution` for the target writes.
   - Raise `WithMaxItems` so each read returns a bigger batch.
   - Make every write an upsert that is safe to repeat, because a change can arrive more than once.
2. **Choose the right number of instances.** Set the maximum at the lease count, plus one spare. Scale by the estimator's lag, not by CPU.
3. **Fix the slow part downstream.** If the target container returns 429s, raise its RU/s or redesign the hot document. Faster reading only moves the queue.
4. **Raise the limit: more physical partitions.** Learn says the processor adds leases automatically when the container splits.
   - Raising RU/s above 4 × 10,000 splits partitions to ROUNDUP(RU/s ÷ 10,000). For 16 partitions, set 160,000 RU/s.
   - That scale-up runs in the background, usually 4–6 hours. So it is not a fix during an incident.
   - Then lower the RU/s again. Lowering does not join the partitions back.
   - Learn's lowest RU/s after that becomes about the highest ever set ÷ 100, here 1,600.
5. **Or separate reading from processing.** Four small readers send raw events to Event Hubs, keyed by equipment ID. Then the workers can grow up to the hub's partition count, a limit you choose at the start.

```csharp
// Shape only — check the current docs
static async Task HandleChangesAsync(ChangeFeedProcessorContext ctx,
    IReadOnlyCollection<EquipmentEvent> changes, CancellationToken ct)
{
    // GroupBy keeps feed order inside each group: one lane per machine
    var lanes = changes.GroupBy(e => e.EquipmentId);
    await Parallel.ForEachAsync(lanes,
        new ParallelOptions { MaxDegreeOfParallelism = 32, CancellationToken = ct },
        async (lane, token) =>
        {
            foreach (var evt in lane)
                await projector.UpsertAsync(evt, token);   // idempotent
        });
    // Returning only now lets the lease checkpoint after every lane finished
}
// Builder: .WithMaxItems(1000).WithInstanceName(podName).WithLeaseContainer(leases)
```

**3. Key trade-offs**

- **Parallel lanes:** the cheapest fix, usually 10–30× faster per lease (illustrative). It is limited by how many different machines are in a batch, and by the target's RU/s.
- **Forcing splits:** this spreads RU/s more thinly per partition for good. So hot keys are limited sooner after you scale back down. It also raises the lowest RU/s you can set.
- **Sending through Event Hubs:** a second system to run, more delay, and order that now depends on the Event Hubs partition key.
- **Fewer instances:** fewer lease container RUs. But a crashed pod's leases wait until they expire (Learn's default: 60 seconds).

#### Follow-up question and quick answer

> **Follow-up:** Why not give five groups of instances different processor names, so all 20 pods read?
>
> **Quick answer:** Each processor name is a separate deployment with its own leases, and each one gets every change. Five groups would process every event five times. You could let each group handle only some equipment IDs, by hash. But each group still reads the whole feed, and pays RUs for it. Split the work after the read instead.

> 🔗 **Go deeper:** [Projector 2: the change feed processor, with an estimator](#db-cosmos-modeling/h-6-projector-2-the-change-feed-processor-with-an-estimator) · [Physical partitions](#db-cosmos-partitioning/h-physical-partitions) · [Event Hubs consumers capped by 32 partitions](#sa-m02/h-q67-event-hubs-consumers-capped-by-32-partitions)

### Q685. Audit gap beyond the continuous backup window

> **Scenario.** A court records service copies the "all versions and deletes" change feed into an audit store. After its reader was down for 10 days, it cannot read back far enough to fill the gap. What was lost and why? How should the audit pipeline be designed around the continuous backup window?

> **The idea:** The full change feed reaches back only as far as the backup window. A reader that stops for longer has a gap.

#### Architectural answer

**1. Root cause / core challenge**

The "all versions and deletes" (AVAD) feed is built from continuous backup. It goes back only as far as the backup window. Learn says you can read only changes within the continuous backup retention time.

Reading older changes "results in an error". The account is on the 7-day tier. Learn now lists three tiers: 7, 30 and 35 days.

The bigger problem is where you can start. AVAD can start only from "now", or from a saved lease or continuation token (a bookmark). It cannot start from the beginning or from a past time. The processor's lease points to day 0, which is outside the window, so reading from it fails.

Days 4 to 10 are still inside the window. But nothing can reach them, because no saved position is there. So the whole 10-day gap cannot be read through the feed, not just the oldest 3 days.

**Lost from the feed:**

- every in-between version;
- every delete (including TTL expiry);
- records created and deleted within the gap.

The current state survives. A latest-version reader can read every remaining item again, but only its latest version.

Point-in-time restore (PITR) helps a little. It restores to a new account at any time in the window. So days 4 to 10 can be sampled as snapshots, not as versions. Days 0 to 3 are beyond any restore.

**How to prove it:** compare the lease's last saved progress time with the account's backup tier. Match the reader's error to Learn's "outside the window" error.

**2. Production architectural fix**

1. **Now: every hour, more of the gap is lost.**
   - Start a new AVAD reader from "now", so nothing more is lost.
   - Restore to new accounts at the earliest possible time, then at steps such as every 6 hours (illustrative).
   - Turn TTL off in each restore. Learn warns that a restore brings back the TTL settings.
   - Compare each snapshot with the next to work out creates, updates and deletes. Load them marked "reconstructed, intermediate versions unavailable".
   - Tell the records officer about days 0–3. For court records, this may have to be disclosed.
2. **Long term: separate reading from audit logic.**
   - A very small reader copies raw AVAD pages to Event Hubs, and Capture saves them in storage.
   - Before you rely on a write-once (WORM) copy, check that Capture works with immutability (no-change) policies.
   - The audit projector reads from there. So it can be down for weeks without touching the Cosmos DB window.
3. **Keep a series of saved positions.** Learn says an AVAD continuation token stays valid while its changes are inside the window. Save one every hour, so a reader can restart anywhere in the window.
4. **Buy more time.** Move to the 30- or 35-day tier, which adds a backup storage charge. Do not assume that changing tier brings back changes already lost.
5. **Alert against the window.** Take the age of the oldest unread change as a share of the retention time. Page someone on it, for example 3 days on a 30-day tier (illustrative). Check counts every day.
6. **Strongest design.** Write an audit item that is only ever added, in the same transactional batch as each change. Then history lives in the container, and the feed only moves it.

```mermaid
flowchart LR
  A["Azure Cosmos DB<br/>court records"] --> B["Raw tap reader<br/>all versions and deletes"]
  B --> T["Hourly saved<br/>continuation tokens"]
  B --> C["Event Hubs"]
  C --> D["Capture to<br/>Storage Account"]
  C --> E["Audit projector"]
  D -.->|"replay after outage"| E
  E --> F["Audit store"]
```

```csharp
// Shape only — check the current docs (.NET SDK 3.60.0 or later for this mode)
var start = saved is null ? ChangeFeedStartFrom.Now() : ChangeFeedStartFrom.ContinuationToken(saved);
FeedIterator<ChangeFeedItem<CourtRecord>> it = container
    .GetChangeFeedIterator<ChangeFeedItem<CourtRecord>>(start, ChangeFeedMode.AllVersionsAndDeletes);
while (it.HasMoreResults)
{
    FeedResponse<ChangeFeedItem<CourtRecord>> page = await it.ReadNextAsync(ct);
    if (page.StatusCode == HttpStatusCode.NotModified) { await Task.Delay(1000, ct); continue; }
    await producer.SendAsync(page.Select(ToEventData), ct);   // raw copy first
    await tokens.SaveAsync(page.ContinuationToken, ct);       // the hourly ladder samples these
}
```

**Warnings:** Learn says AVAD does not support accounts that have ever merged a partition, and its requests always use Gateway mode. When checked, the processor page still marked AVAD in the .NET processor as preview.

**3. Key trade-offs**

- **Longer tier:** more time, and it costs backup storage. It is still a limit you can pass.
- **Small reader plus Event Hubs:** a second system with its own retention and Capture costs. But an audit store outage no longer affects the source.
- **Audit items in the transaction:** the most reliable option. It costs extra write RUs and storage on every change, and needs code in every writer.
- **Rebuilding from PITR:** rough, and charged per restore. It is evidence, not an audit record.

#### Follow-up question and quick answer

> **Follow-up:** Why not use latest version mode as the audit source? It has no time limit.
>
> **Quick answer:** It records no deletes and drops the in-between versions, which are exactly what an audit needs. It is the right tool to rebuild the current state after a gap. It is not a history.

> 🔗 **Go deeper:** [All versions and deletes on catalog](#db-cosmos-modeling/h-7-all-versions-and-deletes-on-catalog-price-history-and-search-removal) · [Event sourcing or CRUD for a 7-year audit trail](#sa-m05/h-q225-event-sourcing-or-crud-for-a-7-year-audit-trail) · [Cosmos DB outbox that never sees deletes](#sa-m05/h-q213-cosmos-db-outbox-that-never-sees-deletes)

### Q686. All versions mode doubles points and misreads TTL deletes

> **Scenario.** A coffee chain's rewards service switches its processor to "all versions and deletes" mode to catch deletions. Then point balances double for busy members, and expired (TTL) vouchers look like customer cancellations. What changed in the stream the reader sees, and how must the reader be rewritten?

> **The idea:** The two change feed modes send different things. Code that expects only the latest state will misread deletes and in-between versions.

#### Architectural answer

**1. Root cause / core challenge**

The two modes send different streams, and the projector was written for the old one.

- **Latest version mode** gives you the current state of each changed item. Learn says if an item is created and then updated before you read the feed, "only the updated version appears". Deletes are not captured at all.
- **All versions and deletes mode** gives you every create, replace and delete in order, including the versions in between your reads. Deletes from TTL expiry are included too.

The shape of the data changed too. Each change is a `ChangeFeedItem<T>` with `Current` and `Metadata`. Deletes have no `Current`, only details such as `Id`, `PartitionKey`, `Lsn` and `IsTimeToLiveExpired`. Learn says there is no previous copy of the item for replaces or deletes.

So two hidden bugs appeared.

1. **Doubling.** An earn transaction is created as pending, then replaced as confirmed seconds later. The projector added `points` on every change. In latest version mode, the two writes usually became one version, which hid the bug. Now both arrive. Busy members see it first.
2. **Wrong label for expiry.** The projector treats every delete as a cancellation. TTL clean-ups now arrive as deletes with `IsTimeToLiveExpired` true. Learn says they arrive when the item is removed, not when it expired.

```mermaid
sequenceDiagram
    participant W as Rewards API
    participant F as Change feed
    participant P as Old projector
    W->>F: create earn tx, pending, 50 points
    W->>F: replace earn tx, confirmed, 50 points
    F->>P: two versions in all versions mode
    P->>P: adds 50 twice, balance doubles
    F->>P: voucher delete, TTL expired true
    P->>P: logs customer cancellation
```

How to prove it:

- For one busy member, compare the calculated balance with `SELECT VALUE SUM(c.points) FROM c WHERE c.memberId = @m AND c.status = 'confirmed'`.
- In the projector logs, count change events per transaction ID. Two per transaction confirms it.
- Check that the old latest-version deployment is stopped. Two processor names each get every change.

**2. Production architectural fix**

1. **Contain.** Stop the processor. Its leases keep their position. Limit point spending to a freshly calculated balance.
2. **Repair from the source, not the feed.** All versions mode starts only from "now" or a saved lease or token, never from the beginning. Rebuild balances from a query over confirmed transactions, or from a latest-version replay.
3. **Rewrite the projector so it works from state and is safe to repeat.**
   - Keep an "applied" marker for each transaction, partitioned by member ID.
   - Apply only the difference between what the transaction should count now and what was already applied.
   - Write the marker and the balance in one transactional batch with an ETag check.
   - A replayed or in-between version then adds zero, in either feed mode.
   - Choose by operation type: a TTL delete means "expired", and a direct delete means "cancelled". Deletes have no body, so keep each voucher's value in your own copy.
4. **Check the SDK and connection.** You need .NET SDK 3.60.0 or later, and Learn says this mode always uses Gateway mode. The processor page still marks processor support as preview, so check before production.
5. **Safety rules.** Contract tests replay a recorded stream with creates, replaces, both kinds of delete and a repeated batch. A nightly check alerts on any difference between the built copy and the source.

```csharp
// Shape only — check the current docs. Needs Microsoft.Azure.Cosmos 3.60.0 or later.
static async Task HandleAsync(ChangeFeedProcessorContext ctx,
    IReadOnlyCollection<ChangeFeedItem<RewardDoc>> changes, CancellationToken ct)
{
    foreach (ChangeFeedItem<RewardDoc> c in changes)
    {
        ChangeFeedMetadata m = c.Metadata;
        if (m.OperationType == ChangeFeedOperationType.Delete)
        {
            string reason = m.IsTimeToLiveExpired ? "Expired" : "Cancelled";
            await projection.CloseVoucherAsync(m.Id, reason, ct);   // no previous image
            continue;
        }
        RewardDoc d = c.Current;                                    // create or replace
        if (d.Type == "earn")
        {
            int target = d.Status == "confirmed" ? d.Points : 0;
            await projection.ApplyDeltaAsync(d.MemberId, d.Id, target, ct); // target minus applied
        }
    }
}
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Projector that applies only the difference | Correct with replays, in-between versions and either mode | One extra marker document and write per transaction |
| Stay in latest version mode with soft deletes | Replay from the beginning. No continuous backup needed | Every writer must soft-delete. Queries filter out deleted markers |
| All versions and deletes mode | Sees hard deletes and expiries | History limited to the backup window. No previous copy |

#### Follow-up question and quick answer

> **Follow-up:** Why not just remove repeats using the change's `Lsn`?
>
> **Quick answer:** Learn calls `Lsn` a batch ID, so unrelated items share it. Even an (item ID, `Lsn`) key stops only exact repeats. It does not stop the create and the confirming replace, which really are different versions. The projector must think about what state each transaction adds, not count events.

> 🔗 **Go deeper:** [Projector 1: events to userOrder, idempotently](#db-cosmos-modeling/h-5-projector-1-events-to-userorder-idempotently) · [All versions and deletes on catalog](#db-cosmos-modeling/h-7-all-versions-and-deletes-on-catalog-price-history-and-search-removal) · [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless)

### Q687. Prerequisites for an all versions deletion audit

> **Scenario.** A broadcaster wants a deletion record for its rights management container and proposes "all versions and deletes" mode. The account uses periodic backup and its services use an old .NET SDK. What must change first, what does it cost, and when is a soft delete flag with TTL better?

> **The idea:** Recording every change depends on continuous backup, which is a one-way account setting. A soft delete flag may be enough.

#### Architectural answer

**1. Root cause / core challenge**

This mode is not a setting on one container. It is built on the account's continuous backup. Three things block the plan today.

1. **Backup mode.** You must have continuous backup before you turn the feature on. Learn says moving from periodic to continuous is "one-way and isn't reversible".
2. **Which accounts are allowed.** Learn excludes accounts that have ever merged a partition, or have partition merge turned on. The move to continuous also fails if Azure Synapse Link was ever turned off on a container.
3. **The SDK.** The .NET pull model and processor need SDK 3.60.0 or later. A Functions trigger needs the isolated worker extension 4.16.1 or later. Only the reader needs this. Writers on the old fixed SDK can stay, because the server produces the feed.

There is also a design gap. A delete event gives the item's ID, partition key, times and whether TTL caused it. It gives no previous copy and no caller. An auditor asks "what was deleted, by whom, and why?". This mode answers only "which ID, and when".

To check whether the account qualifies, use `az cosmosdb show` (`backupPolicy.type`). Also check the history of partition merge and Synapse Link, and list the SDK versions of possible readers.

**2. Production architectural fix**

1. **Change the backup policy.**
   - Choose the tier on purpose. If you do not, the CLI picks `continuous30days`.
   - The feed keeps data for the same time as the backup window. On the 7-day tier, if the reader is down for more than seven days, audit events are lost for good.
2. **Turn the feature on** from the Features page, or with the account property `enableAllVersionsAndDeletesChangeFeed` (preview API version 2024-12-01-preview or later). It takes up to 30 minutes, blocks other account changes meanwhile, and cannot be set when the account is created.
3. **Upgrade only the audit reader.** It starts from "now", because this mode cannot read history. First copy the current items into the audit store. Then each later delete matches the last version you captured.
4. **The "who did it" gap remains.** `CDBDataPlaneRequests` logs `OperationName`, `AadPrincipalId` (the signed-in identity) and `ClientIpAddress` for each request, but no item ID. You can name who deleted in a time window, not which identity deleted which item.

```bicep
// Shape only — check the current docs. Two deployments; other properties omitted.
// Step 1: one-way move to continuous backup.
resource acct 'Microsoft.DocumentDB/databaseAccounts@2024-12-01-preview' = {
  name: accountName
  location: location
  properties: {
    backupPolicy: { type: 'Continuous', continuousModeProperties: { tier: 'Continuous30Days' } }
    // Step 2, after the migration reports Continuous:
    // enableAllVersionsAndDeletesChangeFeed: true
  }
}
```

**What it costs** (in terms of capacity; see the pricing page for prices):

- The 30-day and 35-day tiers charge backup storage per GB of data, times the number of regions. The 7-day tier has no backup storage charge.
- Every restore is charged by data size.
- RU/s for reading the feed and for the lease container.
- Storage for the audit store and compute for the reader.

**When a soft-delete flag with TTL is better.** Learn itself suggests it for latest version mode. The app does not delete the item. It replaces it with `deleted: true`, `deletedBy`, `deletedAt`, `reason` and a `ttl`, such as 30 days.

The latest-version feed captures that update, with the full item and the caller. Later the item removes itself. Choose this when:

- the audit must record who, why and the full rights record;
- you need to replay from the start, or keep history for more than 35 days;
- the account does not qualify, or you cannot make a one-way backup change now.

Its weak point is that it can be skipped: any client can still hard-delete.

- Give apps a custom data role without the `items/delete` action.
- Set `disableLocalAuth`, so keys cannot get around it.
- If the account has continuous backup anyway, run all versions and deletes mode as an alarm. Alert on any delete where `IsTimeToLiveExpired` is false.

**3. Key trade-offs**

| Design | Strength | Weakness |
|---|---|---|
| All versions and deletes | Catches every hard delete and expiry, with no app changes | No previous copy or caller. History limited to the backup window. One-way backup change |
| Soft delete plus TTL | Who, why and the full record. Replay with latest version | Every writer and query must follow the rule. Deleted markers use storage until TTL |
| Both | Business audit plus an alarm for skipping | Two pipelines to run |

#### Follow-up question and quick answer

> **Follow-up:** Can you start on the 30-day tier and drop to 7 days later to save money?
>
> **Quick answer:** Yes. Learn says you can switch tiers. But moving to a shorter window at once loses the ability to restore beyond it. In this design it also shortens how long the audit reader can be down without losing deletes. Treat the tier as part of the audit pipeline's recovery target, not only as a backup setting.

> 🔗 **Go deeper:** [The change feed: a container's own event log](#db-cosmos-modeling/h-the-change-feed-a-container-s-own-event-log) · [All versions and deletes on catalog](#db-cosmos-modeling/h-7-all-versions-and-deletes-on-catalog-price-history-and-search-removal) · [Diagnostic logs to resource-specific tables](#db-cosmos-partitioning/h-7-diagnostic-logs-send-them-to-resource-specific-tables)

### Q688. Per-item TTL ignored without a container default

> **Scenario.** A smart home company stores one-time pairing codes and device tokens with a per-item `ttl` of 300 seconds (auto-delete time). Yet a security test reads tokens that are a year old. What is wrong with the container's TTL setting, and how do you prove expiry works everywhere?

> **The idea:** A per-item **TTL**, or expiry time, only works if TTL is switched on for the container.

#### Architectural answer

**1. Root cause / core challenge**

In Azure Cosmos DB, an item's `ttl` changes the container setting. It does not turn TTL on. Learn says the item property "is applicable only if `DefaultTimeToLive` is present and it isn't set to null". With TTL off on the container, an item with `ttl = 2000` "never expires".

The production container was almost certainly created without `defaultTtl`. Usual causes are an infrastructure code (IaC) template that left it out, or a portal switch set to **Off**. Development containers had **On (no default)**, so tests passed there.

Learn's three container states:

| Container `DefaultTimeToLive` | Item `ttl` = 300 |
|---|---|
| Missing or null (Off) | Ignored; never expires |
| -1 (On, no default) | Expires 300 s after last change |
| n | Expires 300 s after last change (the item replaces n) |

The bigger weakness is about security. The service used TTL, a clean-up feature, as its only expiry check. Even when TTL works:

- Deletion is a background task using leftover RU/s. It is delayed when there is none.
- Learn says expired items disappear from query results at once. But a sign-in decision should not depend on a storage feature.
- Plain-text codes can be read by anyone with data access.

How to prove it:

- `az cosmosdb sql container show ... --query resource.defaultTtl` returns null in production.
- Tokens with `_ts` older than 300 seconds go back a year.

**2. Production architectural fix**

1. **Contain first.**
   - Treat every stored token as exposed. Cancel them, and make devices pair again or get new tokens.
   - Check whether a live device still depends on an old token. Because nothing ever expired, some device software may never renew. Look in sign-in logs for tokens older than 300 seconds that were used recently. Then the fix does not break devices without warning.
   - Make the token check reject any token whose `expiresAt` has passed. That works whatever the database does.
2. **Turn TTL on: `az cosmosdb sql container update ... --ttl -1`.** With -1, nothing expires by default, and per-item values now apply.
   - The year-old items expire at once. They leave query results, and are removed in the background as RU/s allow.
   - Plan for a burst of removal work.
   - If all versions and deletes mode is on, expect a flood of TTL delete events in the change feed.
3. **Protect the data.**
   - Store a hash (one-way fingerprint) of each code or token, never the value itself.
   - Keep `expiresAt` in the item for the check, and `ttl` for clean-up.
   - Limit data access with Entra RBAC, and turn off key sign-in. Then reading data, as in the security test, needs a role, not a leaked key.
4. **Put the setting in code.** Set `defaultTtl: -1` on the container in Bicep for every environment. Add a pipeline check that fails when `defaultTtl` is null on any container marked for expiring data.
5. **Keep proving expiry.** A small scheduled test (canary) runs in each environment and pages someone on failure.

```csharp
// Shape only — check the current docs. Canary run per environment, e.g. every hour.
ContainerProperties props = await container.ReadContainerAsync();
if (props.DefaultTimeToLive is null)
    throw new InvalidOperationException("Container TTL is off: item ttl is ignored.");

var probe = new { id = $"ttl-probe-{Guid.NewGuid()}", deviceId = "ttl-probe", ttl = 60 };
await container.CreateItemAsync(probe, new PartitionKey(probe.deviceId));
await Task.Delay(TimeSpan.FromSeconds(180));

var q = new QueryDefinition("SELECT VALUE COUNT(1) FROM c WHERE c.id = @id")
    .WithParameter("@id", probe.id);
using FeedIterator<int> it = container.GetItemQueryIterator<int>(q,
    requestOptions: new QueryRequestOptions { PartitionKey = new PartitionKey(probe.deviceId) });
int visible = (await it.ReadNextAsync()).Resource.Single();
if (visible != 0)
    throw new InvalidOperationException("Expired probe still visible: TTL not enforced.");
```

**3. Key trade-offs**

- **TTL -1 or a container default.** -1 keeps item types that must not expire safe in the same container. A default such as 300 keeps you safe if someone forgets `ttl`. But it would also expire any long-life item that lacks `ttl: -1`.
- **Checking expiry in code.** It costs one comparison per check, and you no longer depend on when the database removes items. Always do it for security tokens.
- **Removing many items at once.** Turning on TTL with a large backlog uses spare RU/s for a while. On serverless, Learn says expiry deletes are charged like delete operations.
- **A separate container for secrets.** It separates access rules and TTL rules, at the cost of one more resource to manage.

#### Follow-up question and quick answer

> **Follow-up:** Once TTL is on, can you say the year-old tokens are gone?
>
> **Quick answer:** Queries no longer return them, but they are physically removed only as spare RU/s allow. With continuous backup, they can also be restored for the whole backup window. Cancelling tokens, not deleting them, closes the risk. So replace the tokens and say so in the reply to the security test.

> 🔗 **Go deeper:** [Revocation: the hard truth about self-contained tokens](#sec-tokens/h-revocation-the-hard-truth-about-self-contained-tokens) · [Zero Trust architecture](#sec-zero-trust)

### Q689. Nightly updates reset TTL on call records

> **Scenario.** A telecom uses Azure Cosmos DB TTL for its 13-month keeping rule for call records. An audit finds 3-year-old records still stored, because a nightly job updates every record. Why do they never expire, and how do you keep records only from their creation date?

> **The idea:** TTL counts from the last change, not from creation. Every update starts the clock again.

#### Architectural answer

**1. Root cause / core challenge**

Azure Cosmos DB TTL is not "time since creation". Learn defines it as time "from the time that an item was last modified", that is, from `_ts` (the last-change time stamp). It adds that a write or update "sets the `_ts` to the current time, and the TTL for the item to expire begins again".

The container default is about 13 months. Using 395 days (illustrative), that is 395 × 86,400 = 34,128,000 seconds. The nightly job adds details, such as a fraud score or a price code, to every record.

Each change moves `_ts` to last night. So in TTL terms, every record is always less than a day old. A record from 2023 has been "changed" about 1,000 times and will never expire.

A partial patch is still a write, so switching the job to patch does not help.

The audit finding is the real failure. A rule based on the creation date was built on a clock based on the change date. Any later writer (a correction, a GDPR flag, a new price) silently keeps the record longer.

How to prove it:

- Records with `createdAt` (or the call start time) older than 13 months all have a `_ts` from the last 24 hours.
- The job's write count each night is about equal to the container's item count.
- The data logs (`CDBDataPlaneRequests`) show the job's identity doing the replaces.

**2. Production architectural fix**

1. **Stop the extension.** Pause the job's writes to the record container until the fix is released.
2. **Make TTL follow the creation date.** Every write must set the item's `ttl` to the time left until `createdAt` plus 13 months, worked out again on each write. Item `ttl` must be -1 or a positive whole number. So an overdue record gets `ttl = 1`.

```csharp
// Shape only — check the current docs.
static int RetentionTtl(DateTimeOffset createdAt, DateTimeOffset now)
{
    DateTimeOffset expiresAt = createdAt.AddMonths(13);          // rule is from creation
    double remaining = Math.Ceiling((expiresAt - now).TotalSeconds);
    return remaining < 1 ? 1 : (int)remaining;                    // ttl must be -1 or positive
}

// Enrichment writes the new fields AND re-pins ttl in the same patch.
await container.PatchItemAsync<CallRecord>(rec.Id, new PartitionKey(rec.Msisdn),
    new[] {
        PatchOperation.Set("/fraudScore", score),
        PatchOperation.Set("/ttl", RetentionTtl(rec.CreatedAt, DateTimeOffset.UtcNow))
    });
```

3. **Even better, stop changing the record.** Make call records never change. Write the added details to a separate container keyed by call ID, with its own TTL. Then TTL counts from creation naturally, and no later writer can extend it.
4. **Clean up the overdue records.** Run a one-off job that sets `ttl = 1` on everything older than 13 months.
   - Expired items leave query results at once. The physical removal uses leftover RU/s, so it takes time on a large container.
   - First set aside legal holds, such as disputes or police requests, with `ttl: -1`, a reason and an owner.
5. **Cover the copies.** With continuous backup, deleted records can be restored for 7, 30 or 35 days. Reporting copies, mirrors and lake exports need their own rule based on creation date, or the rule is still broken.
6. **Proof for the auditor.**
   - A daily job counts records with `createdAt` older than 13 months plus one spare day, without holds. It alerts on any result above zero.
   - Keep the job's output as proof.
   - Add a code review rule and a test: any writer to this container must call `RetentionTtl`.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Set `ttl` again on every write | Small change. Keeps one document | Every writer must follow the rule. One missed path opens the gap again |
| Records never change, details stored elsewhere | Keeping time is built into the design | Reads join two containers. Details need their own keeping rule |
| Scheduled delete job by `createdAt` | Does not depend on `_ts` | Costs RU for queries and deletes. Another job to run and watch |

Choose the never-change design for regulated records. Use the scheduled job as a backup, not as the main control.

#### Follow-up question and quick answer

> **Follow-up:** Why not just lower the container default so records expire before the next nightly job?
>
> **Quick answer:** Any write still resets the clock. So the only value that "works" is shorter than the time between job runs. That would delete records long before 13 months, which breaks the keeping duty in the other direction. Work out keeping time from the business date, not from `_ts`.

> 🔗 **Go deeper:** [Data retention: keep what the law needs, and no more](#fin-compliance/h-data-retention-keep-what-the-law-needs-and-no-more) · [Embedding vs referencing](#db-cosmos-modeling/h-embedding-vs-referencing)

### Q690. Point-in-time restore after 2 million deletes

> **Scenario.** A clean-up script deletes 2 million live member records from a pension company's container at 14:05, and continuous backup is on. Explain the recovery. What does a point-in-time restore give you, how do you pick the time, and how do you merge data back while new writes keep arriving?

> **The idea:** A point-in-time restore makes a separate copy rather than rewinding the live data. You still have to merge the missing items back.

#### Architectural answer

**1. Root cause / core challenge**

The restore does not turn back the live system. For a live container, it always creates a new account. Learn says restoring into the same account works only for deleted databases or containers. This container still exists, just with 2 million items missing. So recovery has two parts:

1. Restore a consistent copy from just before the damage.
2. Merge the missing members back into the live container, which has kept taking writes since 14:05.

What the restored account brings, and what it does not:

- **Brings:** the data and index settings, consistent to the second you choose.
- **Does not bring:** firewall, virtual network or private endpoint settings; RBAC role assignments; stored procedures, triggers and UDFs (user-written functions); every region; possibly the throughput setting.
- **Watch out:** it is open to the public internet unless you pass `--public-network-access Disabled`. It keeps the source's TTL unless you pass `--disable-ttl True`, so expired data could be deleted.

**Choosing the time:**

- Restore points are in UTC, to the second. Convert 14:05 carefully. For a UK administrator in December, GMT and UTC are the same, but in summer they are not.
- Find the script's first delete in `CDBDataPlaneRequests`: `OperationName` is Delete, filtered by its `AadPrincipalId`, `UserAgent` or `ClientIpAddress`. Choose the second before that.
- Check the container's latest restorable time. Learn says changes are backed up in the background, within 100 seconds in normal running. The portal's event list shows container events, not item deletes.

```mermaid
flowchart LR
  A["Stop script,<br/>turn off its identity"] --> B["Find first delete<br/>in data-plane logs"]
  B --> C["Restore container<br/>to new account,<br/>TTL off, private"]
  C --> D["Diff: restored IDs<br/>missing in production"]
  D --> E{"Deleted by<br/>the script?"}
  E -->|"Yes"| F["Create in production,<br/>skip on conflict"]
  E -->|"No, real delete"| G["Leave deleted"]
  F --> H["Reconcile counts<br/>and notify downstream"]
```

**2. Production architectural fix**

1. **Contain (minutes).** Stop the script and turn off its identity or key. For members who are missing, show a friendly "limited service" screen. Freeze jobs that act on "member not found", such as closing accounts or sending letters.
2. **Restore (hours).** Run `az cosmosdb restore` for this container only, with `--databases-to-restore`, `--disable-ttl True` and `--public-network-access Disabled`. The time depends on data size, and Learn gives no figure, so be honest about the RTO. Add a private endpoint and a data role for the merge job's managed identity.
3. **Find the script's time window** from the logs. Leave out real deletes made inside it, such as transfers out recorded in the app's audit log. Otherwise you bring back members who left.
4. **Merge safely.** Create each restored item that is missing from the live data.
   - Use create, not upsert. A 409 conflict means the member was created again after 14:05. So the newer live data wins, and you log it for review.
   - Use bulk mode with a speed limit, so live traffic keeps its RU/s.
   - At about 10 RU per 1 KB create (illustrative), 2 million items is 20 million RU. That is about 17 minutes at 20,000 spare RU/s.
5. **Close the gap.** Items changed between the restore time and their deletion come back as the older version. Replay their last replace from the all versions feed if it was on, or compare with the system of record (the trusted source).
6. **Systems downstream.** They saw the deletes and will now see the items created again. Built copies must handle both, and must not send "you have left" letters.
7. **Safety rules.** Deleting scripts run under a role without delete rights in production, with a practice count first, a limit and a second approver. A restore practice every three months measures the real RTO.

```csharp
// Shape only — check the current docs. prod's client has AllowBulkExecution = true.
// missing = restored IDs minus production IDs (cheap id-only queries), minus genuine leavers.
var tasks = missing.Select(async k =>
{
    Member m = (await restored.ReadItemAsync<Member>(k.Id, new PartitionKey(k.SchemeId))).Resource;
    try { await prod.CreateItemAsync(m, new PartitionKey(m.SchemeId)); }
    catch (CosmosException e) when (e.StatusCode == HttpStatusCode.Conflict)
    {
        conflicts.Add(m.Id);   // re-created since 14:05: newer production data wins
    }
});
await Task.WhenAll(tasks);     // in practice, process the 2 million keys in chunks
```

**3. Key trade-offs**

- **Create only if missing, or upsert.** Create protects writes made after the incident. Upsert overwrites them with 14:04 data.
- **Earlier or later restore time.** Earlier is safer from part damage, but you then have more real changes to compare and fix.
- **Pointing the app at the restored account.** It looks faster. But it loses every write since 14:05, and needs network, RBAC and regions rebuilt. Choose it only for wide damage with few writes since.
- **Restore cost.** Each restore is charged by data size, so restore one container, not the whole account.

#### Follow-up question and quick answer

> **Follow-up:** Could the all versions and deletes change feed replace the restore completely?
>
> **Quick answer:** It gives the deleted IDs, partition keys and times, but no previous copy. So you still need the restore for the item contents. It does make the comparison exact: you know which IDs were deleted in the script's window.

> 🔗 **Go deeper:** [RPO and RTO: two numbers that design everything](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything) · [Diagnostic logs to resource-specific tables](#db-cosmos-partitioning/h-7-diagnostic-logs-send-them-to-resource-specific-tables)

### Q691. Evidencing erasure across backups and a lakehouse copy

> **Scenario.** An EU online pharmacy deletes a customer's records after a deletion request. But continuous backup and a data lake copy from the change feed still hold them. The regulator asks how you prove deletion. How do you design deletion across the live store, its backups and every copy?

> **The idea:** Deleting a live item doesn't remove it from backups or other copies. List every copy and when each one forgets.

#### Architectural answer

**1. Root cause / core challenge**

A delete in Azure Cosmos DB removes one copy. Three other copies forget on their own timetables.

1. **Continuous backup.** Learn says every change is backed up within about 100 seconds and kept for the tier's window: 7, 30 or 35 days. You cannot edit a backup or remove one item from it. Until the window passes, a point-in-time restore brings the customer back.
2. **The change feed.** In latest version mode, Learn is clear: "Deletes aren't captured as changes." A projector in that mode never tells the data lake about the delete. So the copy keeps the customer for ever.
3. **The lakehouse.** A Delta `DELETE` only marks data as deleted. Older files stay for "time travel" (reading old versions) until `VACUUM` passes `delta.deletedFileRetentionDuration`, which is 7 days by default. On tables with deletion vectors (delete marks), the rows stay inside the data files until `REORG TABLE ... APPLY (PURGE)` rewrites them.

This is sensitive health data, so the regulator wants a system, not a promise. The UK ICO's guidance, often used as a reference, says to respond within one month and to put backups "beyond use" until they are overwritten. Your EU regulator and lawyers set the exact test.

How to prove the gap: query the lakehouse `VERSION AS OF` an earlier version for the customer ID, and check which change feed mode the projector reads.

```mermaid
flowchart LR
  R["Erasure request<br/>with case ID"] --> O["Erasure orchestrator"]
  O --> C["Azure Cosmos DB<br/>delete the customer partition"]
  C --> F["Change feed<br/>delete events"]
  F --> L["Lakehouse bronze, silver, gold<br/>delete, purge, vacuum"]
  O --> K["Key Vault<br/>destroy the customer key"]
  C -.-> B["Continuous backup<br/>expires in 7 to 35 days"]
  O --> E["Evidence log<br/>append-only"]
  L --> E
  B --> E
```

**2. Production architectural fix**

1. **Make a data map, then a coordinator.** List every store that holds customer data: container, lakehouse layers, search indexes, caches and exports. A workflow (Durable Functions or a Service Bus saga) sends each case to every store. It records proof for each step: store, time, rows removed and the result of a check query.
2. **Delete in the live store.** Partition by customer ID, so erasing touches one logical partition. Confirm with a count query that returns zero.
3. **Make deletes visible to other systems.** Choose one way.
   - **"All versions and deletes" mode:** needs continuous backup and the API for NoSQL, starts from "now" or a saved point, and needs .NET SDK 3.60.0 or later.
   - **A tombstone (delete marker):** a `{ "deleted": true }` item with no personal data and a short `ttl`, sent as an update ([same trap as the outbox](#sa-m05/h-q213-cosmos-db-outbox-that-never-sees-deletes)).
4. **Erase in the lakehouse.**
   - Add the customer ID to a table of deletion requests.
   - A scheduled `MERGE ... WHEN MATCHED THEN DELETE` runs on bronze (raw data) first, then silver (cleaned) and gold (ready to use).
   - Then run `REORG TABLE ... APPLY (PURGE)` and `VACUUM`.
   - The proof is the Delta history showing the DELETE and VACUUM steps, plus a time travel check that no longer finds the record.
5. **Backups: out of use, then gone.** Pick the shortest tier that meets your recovery target. The proof states when the last backup holding the customer expires: deletion time plus the window. Limit who can restore. The restore runbook replays the deletion list on any restored account before anyone uses it.
6. **Crypto-shredding (destroying the key) for copies you cannot reach.** Learn says customer-managed keys work only for the whole account. So the app encrypts personal fields with a key for each customer in Key Vault. To erase, destroy the key. Then backups and Parquet files hold only unreadable text.

```csharp
// Shape only — check the current docs (SDK 3.60.0 or later).
var processor = container
  .GetChangeFeedProcessorBuilderWithAllVersionsAndDeletes<Customer>("lake-sync",
    async (ctx, changes, ct) => {
      foreach (var c in changes)
        if (c.Metadata.OperationType == ChangeFeedOperationType.Delete)
          await lake.EnqueueDeleteAsync(c.Metadata.Id, ct);   // id and partition key only
        else
          await lake.UpsertAsync(c.Current, ct);
    })
  .WithInstanceName(Environment.MachineName)
  .WithLeaseContainer(leases)
  .Build();
```

7. **Safety rules.** Run a practice deletion every month with a fake customer, and alert when a case passes its deadline. Legal advice decides which records are exempt, such as prescription records that the law says you must keep.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| "All versions and deletes" mode | Real delete events, with TTL expiry marked | Needs continuous backup. No replay of the time before it was on |
| Tombstone and TTL | Works in any mode | A data rule that every writer must follow |
| Crypto-shredding per customer | Reaches backups and files | Key management, and encrypted fields cannot be indexed |

#### Follow-up question and quick answer

> **Follow-up:** A support engineer restores last week's backup to look into an incident. Is the erased customer back?
>
> **Quick answer:** Yes, until you replay the deletion list on it. Make the replay a required runbook step, give the restored account a short life, and log the replay as proof.

> 🔗 **Go deeper:** [Audit snapshots, history and erasure](#de-delta-streaming/h-7-audit-snapshots-history-and-erasure) · [GDPR in an append-only world](#messaging-kafka/h-gdpr-in-an-append-only-world) · [The change feed](#db-cosmos-modeling/h-the-change-feed-a-container-s-own-event-log)

### Q692. Contributors reading cardholder data through account keys

> **Scenario.** An audit at a card company finds 60 engineers with Contributor on the resource group can read every cardholder document in Azure Cosmos DB. None has a data access role. How is that possible? How do you close it without breaking releases and services that still use keys?

> **The idea:** Account keys give full data access. Anyone allowed to read the keys can get around data permissions.

#### Architectural answer

**1. Root cause / core challenge**

Azure Cosmos DB has two layers of permission, and keys join them.

- The **control plane** is for managing resources.
- The **data plane** is for reading and writing data.

1. **Management roles can read keys.** Learn lists "Read and regenerate account keys and connection strings" as control-plane access. Contributor allows every action except role management, including `Microsoft.DocumentDB/databaseAccounts/listKeys/action`. A primary key allows every data action on the account. The built-in data role rules (data-plane RBAC) never see the request.
2. **Even "readers" can read data.** The built-in Cosmos DB Account Reader Role includes `readonlykeys/action`. A read-only key still reads every document.
3. **Contributor can give itself access.** Even with keys turned off, Contributor has `sqlRoleAssignments/write` and can create a data role assignment. It can also change the account and turn key sign-in back on.

How to prove it:

- In the Activity Log, find each engineer's "list keys" actions.
- In `CDBDataPlaneRequests`, Learn's columns show the two paths separately. `KeyType` or `AuthTokenType` show calls made with keys. `AadPrincipalId` and `AadAppliedRoleAssignmentId` show Entra calls.

```kusto
// Shape only — check the current docs.
CDBDataPlaneRequests
| where TimeGenerated > ago(14d)
| extend Auth = iff(isnotempty(AadPrincipalId), "Entra", "Key")
| summarize Requests = count() by Auth, KeyType, ClientIpAddress, UserAgent
| order by Requests desc
```

**2. Production architectural fix**

1. **Treat the keys as exposed.** Change (rotate) them in the documented way. Move services to the secondary key, create a new primary, then move back. If services read keys through Key Vault references, a rotation needs only a refresh, not a new deployment.
2. **Remove permanent Contributor.** Engineers get **Cosmos DB Operator**.
   - Learn's definition leaves out `listKeys`, `readonlyKeys`, `regenerateKey`, `listConnectionStrings`, and changes to SQL role definitions and assignments. It can still manage accounts, databases and containers.
   - Where engineers need wider rights on the resource group, give them a custom role with the same NotActions (actions taken away).
   - NotActions only take away inside that role. An Owner or Contributor assignment higher up gives the action back. So review assignments at every level.
   - Extra rights go through PIM with approval, as in the [Entra-only access answer](#sa-m12/h-q559-shared-sql-admin-to-entra-only-and-just-in-time-access).
3. **Keep deployments working.** The pipeline identity keeps a write role but loses `listKeys`. Search Bicep for `listKeys()` calls that put connection strings into app settings. Replace them with the account address plus managed identity.
4. **Move the services that use keys.** Use the KQL above to list every service still using keys, by user agent and IP. Give each one a managed identity with **Cosmos DB Built-in Data Contributor** (`00000000-0000-0000-0000-000000000002`), or a custom role limited to its container. In the SDK, replace the key with a `TokenCredential`.
5. **Turn keys off.** When the count of key calls reaches zero, set `disableLocalAuth` to true. Assign the built-in Azure Policy "Cosmos DB database accounts should have local authentication methods disabled" with Deny, so nobody can turn keys back on.
6. **Engineer data access becomes a recorded event.**
   - Data role assignments are Cosmos DB's own resources, not Azure RBAC assignments. So PIM cannot give them a time limit directly.
   - Use a just-in-time flow. It creates a limited Data Reader assignment with a ticket, and removes it later.
   - Even better, replace the card number (PAN) with a token, so documents hold no card numbers at all.
7. **Safety rules.**
   - Alert on any list keys, new keys or SQL role assignment change.
   - Send data logs to Log Analytics.
   - Review access every three months.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Change keys at once | Stops copied keys | Must be planned with every user of the key |
| Cosmos DB Operator for engineers | No path to keys or data | Quick data debugging needs the just-in-time flow |
| Turn off key sign-in | Entra identity on every request | Old tools and scripts that use keys break. Move them first |
| Policy Deny | Setting cannot change by accident | Exceptions need a process |

#### Follow-up question and quick answer

> **Follow-up:** After `disableLocalAuth`, an engineer with Cosmos DB Operator says they still need to read one document for an incident. What do you give them?
>
> **Quick answer:** A data role for a short time, with a ticket: Built-in Data Reader limited to the one container. The just-in-time flow creates it and removes it after the period. Their reads are then logged with their `AadPrincipalId`. That is the audit record the card company was missing.

> 🔗 **Go deeper:** [Entra auth to data services](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings) · [RBAC in one page](#az-governance-policy/h-rbac-in-one-page) · [Role assignment matrix](#sec-managed-identity/h-template-2-role-assignment-matrix-data-plane-per-service-per-environment)

## Azure DocumentDB (MongoDB vCore) and Azure Table Storage (Q693–Q700)

These cases cover two other stores, Azure DocumentDB and Azure Table Storage. They show when each fits and where its limits are.

### Q693. Points ledger store for a 30-million-member loyalty platform

> **Scenario.** A hotel group builds a loyalty platform for 30 million members. It needs a points ledger that never credits twice, member profiles with flexible fields, and a mobile team that knows MongoDB well. Do you choose Azure Cosmos DB for NoSQL, Azure DocumentDB (formerly Cosmos DB for MongoDB vCore) or Azure SQL Database, and why?

> **The idea:** A points ledger needs unique keys and all-or-nothing changes. Check how far each database's transactions can reach.

#### Architectural answer

**1. Root cause / core challenge**

"Never credit twice" is a clear requirement. A repeated "stay completed" event must be rejected by a rule that the key is unique. The ledger entry and the balance change must be saved together or not at all. All three database engines can do that, but with different limits.

ACID means a transaction is all-or-nothing and safe.

- **Azure Cosmos DB for NoSQL.** Learn gives ACID with snapshot isolation only inside one logical partition. A transactional batch holds up to 100 operations and 2 MB, and runs for at most 5 seconds. A logical partition holds up to 20 GB and 10,000 RU/s, which is plenty for one member's ledger.
- **Azure DocumentDB.** Learn confirms ACID transactions across several documents, across logical and physical shards, lasting at most 30 seconds. It supports MongoDB wire protocol versions 5.0 to 8.0, so the team's drivers and skills still work. It is priced by vCore (virtual processor) and scales up, with up to 10 physical shards before you need a support ticket.
- **Azure SQL Database.** It has unique constraints, full transactions, JSON columns for flexible fields, and [ledger tables](#sa-m12/h-q599-ledger-tables-for-prize-payout-integrity) that show if data was changed. Nobody on the team knows it.

The hidden trap is multi-region writes. If two regions accept the same repeated credit, conflict handling keeps one ledger entry. The balance document, updated in both regions, conflicts too. "Last writer wins" can then keep a balance that does not match the ledger. Whatever you choose, the ledger writes in one region.

**2. Production architectural fix**

My choice is **Azure DocumentDB** for both workloads, with strict ledger rules.

1. **Data model.**
   - `members`: one document per member with flexible fields.
   - `ledger`: one document per credit or debit, with `_id` set to the idempotency key (a key that makes repeats harmless), for example `stay:{stayId}`.
   - `balances`: one per member.

   30 million members fit in one cluster. Learn says you need no shard key until a database reaches several terabytes. When you shard, use hashed `memberId` on ledger and balances, so a member's transaction stays on one shard.
2. **Repeat-safe credit in one transaction.** Insert the ledger entry and `$inc` (add to) the balance in one session transaction. A repeated `_id` cancels it. The handler treats that duplicate key error as "already applied".
3. **Order and replays.** Events come through Service Bus, with one session per member. The reader is safe to repeat by design, so receiving an event more than once is safe. This is the [idempotency-key pattern](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit) at the database.
4. **Checking.** A nightly job checks that each balance equals the total of its ledger entries, and pages someone on any difference.
5. **Platform.**
   - Turn on high availability (HA) in the region and a copy in another region for disaster recovery.
   - Use Entra ID sign-in and private endpoints (private network addresses).
   - Keep transactions well inside the 30-second limit.

```csharp
// Shape only — check the current docs (MongoDB .NET driver).
using var session = await client.StartSessionAsync(cancellationToken: ct);
try {
  await session.WithTransactionAsync(async (s, t) => {
    await ledger.InsertOneAsync(s, new LedgerEntry(
        Id: $"stay:{stayId}", MemberId: memberId, Points: points), cancellationToken: t);
    await balances.UpdateOneAsync(s, b => b.MemberId == memberId,
        Builders<Balance>.Update.Inc(b => b.Points, points), cancellationToken: t);
    return true;
  }, cancellationToken: ct);
}
catch (MongoWriteException e) when (e.WriteError?.Category == ServerErrorCategory.DuplicateKey) {
  // Already credited: acknowledge the event, credit nothing.
}
```

**When I would choose differently:**

- **Cosmos DB for NoSQL** when the platform needs instant scaling, a 99.999% SLA across regions and serverless-style spikes.
  - The same pattern is a transactional batch in the member's partition.
  - Create the entry with `id` set to the idempotency key, which returns 409 on a repeat.
  - Then patch the balance with an ETag condition.
- **Azure SQL Database** for the ledger alone when finance wants table-based checking, ledger-table proof against changes, or many transfers between members.

**3. Key trade-offs**

| Option | Strength | Weakness |
|---|---|---|
| Azure DocumentDB | Team skills, transactions across shards, rich grouping queries | 99.995% SLA, one secondary region, scaling by bigger machines |
| Cosmos DB for NoSQL | Flexible scale, 99.999% multi-region | Transactions only inside one partition. New SDK to learn |
| Azure SQL Database | Strongest ledger promises | Team does not know it. Flexible profiles fit less well |
| Split: SQL ledger plus DocumentDB profiles | Best of each | Two engines to run and protect |

#### Follow-up question and quick answer

> **Follow-up:** Members can give points to each other. How do you keep that all-or-nothing?
>
> **Quick answer:** In Azure DocumentDB, one transaction covers several documents. It takes points from one member, adds them to the other and writes both entries, even across shards. In Cosmos DB for NoSQL, the two members are in different partitions. So you need a saga: a pending transfer, a debit, a credit and an undo path, each safe to repeat.

> 🔗 **Go deeper:** [Atomic changes inside one partition](#db-cosmos-modeling/h-3-atomic-changes-inside-one-shopper-s-partition) · [Optimistic concurrency with ETags](#sd-coordination/h-optimistic-concurrency-with-cosmos-db-etags)

### Q694. Aggregations throttling RU-based MongoDB before a vCore move

> **Scenario.** A classified ads marketplace runs Azure Cosmos DB for MongoDB on RU-based capacity, and its heavy aggregation pipelines slow the site. The team plans to move to Azure DocumentDB, but its step-by-step guide still uses the retired Azure Data Studio. Is vCore the right fix, and how do you plan the move and switch?

> **The idea:** Heavy aggregation is costly when every operation spends request units. A different engine may fit better, but plan the move fully.

#### Architectural answer

**1. Root cause / core challenge**

In the RU model, every operation costs request units from the same provisioned RU/s. That budget is divided across physical partitions. A pipeline (a chain of query steps) that groups or joins thousands of listings costs as much as thousands of point reads.

It uses up the budget, and the site's reads are limited. Learn compares them directly: RU-based Cosmos DB is "optimized for point reads and simple queries". Azure DocumentDB is meant for "advanced aggregation pipelines and complex joins".

How to prove it:

- Run each top pipeline, then `db.runCommand({getLastRequestStatistics: 1})` to read its `RequestCharge`.
- In the diagnostic logs, match the limit spikes with the pipeline timetables.

So vCore suits this workload, but moving alone does not separate the two loads. On Azure DocumentDB, grouping queries use the same cluster's CPU as the site. You still need to separate the two kinds of work.

The guide is also out of date. Azure Data Studio was retired on 28 February 2026. For its MongoDB migration extension, Learn lists the replacement as "pending announcement". For an RU source, the documented way is the **Migrate to DocumentDB** job built into the source account.

**2. Production architectural fix**

1. **Help the site now.**
   - Move heavy pipelines to quiet times.
   - Work out the most common ones in advance, such as listing counts per category and region, and store them in summary documents.
   - Raise RU/s for a while if the budget allows.
2. **Test and size.**
   - Run an offline trial job for typical collections into a test cluster.
   - Replay the top 20 pipelines and measure CPU and delay.
   - Choose the compute tier and shard count. Learn advises scaling up during the move and down afterwards.
3. **Prepare the target.**
   - Learn says the job "doesn't transfer the indexes". So create them first with Microsoft's schema script.
   - The job cannot change the shard key. Move without sharding, then shard on the target if needed.
   - Use Entra ID sign-in and private networking. With public access off, Learn's network bypass mode lets the job connect.
4. **Prepare the source.** Online mode needs continuous backup on the RU account. Learn lists limits of continuous backup for this API, such as unique index rules. So check them before you switch.
5. **Remove TTL indexes during the move.** Learn's DocumentDB migration guide says to write down TTL index definitions and remove them before moving. TTL deletes can prevent the no-change period that the switch needs, and can make check counts wrong. Create them again after checking.
6. **Run online, then switch.** Learn warns there is "no rollback" (no way back), so practise first.
   1. Stop writes.
   2. Select **Cutover** once source and target match.
   3. Check document counts and sample hashes.
   4. Change the connection string through configuration.
   5. Keep the RU account read-only for a fallback period.
7. **Separate the reports.** Point the heavy pipelines at a replica (copy) cluster, or at results worked out in advance, not at the main cluster. Check how your driver sends reads to the replica.

```javascript
// Measure before and after: the RU charge of one pipeline on the source
db.listings.aggregate([
  { $match: { status: "active" } },
  { $group: { _id: { cat: "$category", city: "$city" }, n: { $sum: 1 } } }
]);
db.runCommand({ getLastRequestStatistics: 1 });   // read RequestCharge
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Stay on RU, work out results in advance | No move | Still pays RU for every one-off pipeline |
| Move to Azure DocumentDB | Grouping queries priced by compute, full pipeline support | 99.995% SLA, scaling by bigger machines, risk at switch time |
| Replica cluster for reports | Site kept apart from reports | Extra cluster cost, replica delay |
| Online migration | Minutes of downtime | Continuous backup on the source, a TTL plan, practice time |

Stay on Cosmos DB, or move to Cosmos DB for NoSQL, if the real need is flexible global scale. The grouping queries must also be able to move to a reporting store.

#### Follow-up question and quick answer

> **Follow-up:** Can you go back to the RU account after a bad switch?
>
> **Quick answer:** Not with the job. After the switch, the copying stops, and there is no copying back. Practise the switch, keep the source read-only and unchanged, and have a plan to fix forward. If the business demands a way back, the app should write to both for the fallback period.

> 🔗 **Go deeper:** [Migration tooling status](#db-cheatsheet/h-migration-tooling-status) · [Re-planning after DMS classic](#sa-m12/h-q558-re-planning-a-migration-factory-after-dms-classic) · [Indexing what you query](#db-indexing/h-cosmos-db-index-everything-then-take-it-back)

### Q695. Country code shard key pins one DocumentDB shard

> **Scenario.** A connected car company splits (shards) its trip data in Azure DocumentDB by `countryCode`. Two thirds of trips are from one country. So one shard runs at 95% CPU while others sit idle, and per-vehicle queries go to every shard. What is wrong with the shard key, and how do you change it live?

> **The idea:** A **shard key** needs many different values and must match your queries. A few values put most data on one shard.

#### Architectural answer

**1. Root cause / core challenge**

The key fails both tests: it has too few different values, and it does not match the queries. A shard is one slice of the data.

1. **One value, one logical shard.** Learn says Azure DocumentDB hashes the shard key value. "All documents containing the same value for the shard key belong to the same logical shard." Logical shards "are never split across physical shards". The main country is one logical shard with two-thirds of the writes and storage, so it lives on one node.
2. **More machines cannot help.** You can add physical shards (one at a time, up to 10 before a support ticket) and run the rebalancer. That moves whole logical shards. The big one stays whole.
3. **No shard key in the query.** Per-vehicle queries filter on `vehicleId`. So every query goes to every shard and joins the results. Learn also limits the data one query pulls across nodes to 1 GB.

```mermaid
flowchart LR
  W["Trip writes"] --> H["hash of countryCode"]
  H --> L["One logical shard<br/>two-thirds of trips"]
  L --> N1["Physical shard 1<br/>95 percent CPU"]
  H --> S["Other countries"]
  S --> N2["Physical shards 2 to 4<br/>mostly idle"]
  Q["Per-vehicle query"] -.-> N1
  Q -.-> N2
```

How to prove it:

- CPU per shard in Azure Monitor.
- A `$group` count by `countryCode`.
- The `config.chunks` query from Learn, to see where data lives.
- `explain()` on a per-vehicle query, which shows that every shard is queried.

**2. Production architectural fix**

1. **Get spare room now.** Scale the compute tier up. Learn says this happens "without interruption", and it moves no data. It only treats the sign, not the cause.
2. **Choose the new key: hashed `vehicleId`.**
   - It has many different values.
   - It matches the main query, which then uses one shard.
   - Each vehicle's trips stay together.
   - Learn's guide keeps a logical shard under 4 TB, and one vehicle's trips are far below that.

   Country reports now go to all shards. Serve them from a summary collection or the reporting store.
3. **Practise the change.**
   - Learn documents `reshardCollection` for changing the key. It does not say how long it runs or whether it slows writes.
   - Restore a point-in-time copy to a new cluster at production size.
   - Run the command there, and measure the time, CPU and client delay.
4. **Path A: in place.** If the practice run is acceptable, scale up, run `reshardCollection` at a quiet time, and watch CPU per shard even out.
5. **Path B: copy and switch.** Use this if the practice run shows too much impact.
   1. Create `trips_v2`, sharded on hashed `vehicleId`.
   2. Write to both from the data intake service, with upserts by `_id`.
   3. Copy the history in batches, oldest first.
   4. Check counts per vehicle, then move reads with a feature flag and remove the old collection.

   Change streams could replace writing to both. But multishard change streams are in preview, and cannot be turned on while the multishard rebalancer is on. So writing to both is the safer path.
6. **Safety rules.**
   - A shard key review at design approval: number of values, evenness, and match with queries.
   - An alert when one shard's CPU stays far above the others.
   - A weekly check of how data is spread.

```javascript
// Shape only — check the current docs.
db.trips.aggregate([{ $group: { _id: "$countryCode", n: { $sum: 1 } } },
                    { $sort: { n: -1 } }, { $limit: 5 }]);     // prove the skew
db.trips.createIndex({ vehicleId: 1 });                         // index the new key first
db.adminCommand({ reshardCollection: "telemetry.trips",
                  key: { vehicleId: "hashed" } });               // run on the rehearsal copy first
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Scale up only | Minutes, no risk | Uneven load remains, and the limit is the biggest tier |
| `reshardCollection` | One command, no app change | Time and impact not documented, so a practice run is required |
| New collection and writing to both | Fully controlled, can be undone | App changes, a copy job, double writes for weeks |
| Hashed `vehicleId` | Even load, one-shard vehicle queries | Country reports go to all shards |

This is the same lesson as the [whale tenant answer](#sa-m13/h-q649-whale-tenant-pins-one-node-despite-rebalancing): rebalancing moves whole units. It never splits one.

#### Follow-up question and quick answer

> **Follow-up:** One fleet company's vehicles send far more trips than the rest. Could `vehicleId` become hot too?
>
> **Quick answer:** Only for a single vehicle, and one vehicle sends very little compared with a country. Hashing spreads that company's thousands of vehicles across all shards. Watch logical shard size for vehicles used for many years, and move old trips to the lakehouse as the collection grows.

> 🔗 **Go deeper:** [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) · [Resharding without downtime](#sd-replication-sharding/h-resharding-without-downtime) · [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem)

### Q696. Public DocumentDB cluster open to every Azure tenant

> **Scenario.** A university opens its Azure DocumentDB cluster on a public address with the firewall option that lets in all Azure services. The student website connects as one built-in admin user. A scan shows VMs in any Azure tenant can reach it. What is the risk? How do you redesign network access and identity?

> **The idea:** "Allow Azure services" lets in other customers too. Use private access and give each service its own identity.

#### Architectural answer

**1. Root cause / core challenge**

The scan is right, and Learn says so clearly. The box **Allow Azure services and resources to access this cluster** "allows connections from any Azure service, including from services and hosts in other customer subscriptions".

So anyone who can rent a VM in Azure is inside the network boundary. It is the same trap as the PostgreSQL rule in [Q625](#sa-m13/h-q625-allow-azure-services-rule-to-private-access).

The identity set-up makes it worse:

- **One password protects everything.** The built-in admin account has full rights, including managing users. It could leak from the site's configuration, a log or a developer's laptop. Then an attacker can read every student record from any Azure VM.
- **The attack can stay.** That account can create users. So an attacker can add their own, and keep access after you change the admin password.
- **You cannot tell who did what.** Every website request runs as the same admin user. So the logs cannot tell the website from a person.

Learn's advice: private access or narrow IP rules, and separate users for apps.

**How to prove it:**

- The cluster's **Networking** page shows the box ticked.
- A test VM in a separate subscription you own can reach port 10260, the default port.
- `usersInfo` lists the users that exist and their roles.
- On tiers above M30, diagnostic logs in `VCoreMongoRequests` show request volume by user agent. Learn says these logs are not available on M30 or lower, or on the free tier.

**2. Production architectural fix**

Order matters. Changing the admin password first would take the site down. So move the callers before you lock anything.

1. **Contain (day 0).**
   - Create a separate native (database) user for the website, then switch the website to it.
   - Next, reset the admin password and store it in Key Vault for emergencies only.
   - Run `usersInfo` and remove any user that nobody can explain.
2. **Private access.**
   - Add a private endpoint with sub-resource `MongoCluster` and the DNS zone `privatelink.mongocluster.cosmos.azure.com`, linked to the website's VNet (private network).
   - Give the website (App Service or Container Apps) VNet integration.
   - Keep the `mongodb+srv` connection string. From the website's VNet, check that the SRV and node DNS records give private IPs.
   - Allow outbound port 10260 in the NSGs (network rules).
3. **Close the public door.** Clear the box and remove every firewall rule. Learn says that turns off public access. Staff reach the cluster over VPN or a jump host (a secured middle server) through the private endpoint.
4. **Entra ID sign-in.** Learn documents Microsoft Entra ID (OIDC) next to native sign-in. Turning it on does not interrupt service and needs no restart.
   - Register the database admins' Entra identities as administrators through ARM.
   - Add the website's managed identity as a *non-admin* user with `createUser`. The built-in non-admin roles cover the whole cluster: `readAnyDatabase`, or `readWriteAnyDatabase` with `clusterAdmin`. Custom roles limited to a database or collection exist for native users, but are in preview. So check their status before relying on them.
   - When logs show no native sign-ins except emergencies, remove `NativeAuth` from `allowedModes`. Learn says you can turn off native sign-in after set-up.
5. **Safety rules.**
   - Use a policy or a pipeline check that fails any cluster with a firewall rule or the Azure services option. Add a diagnostic setting that sends logs to Log Analytics.
   - Replica clusters manage sign-in separately, so repeat the work there.

```json
// Shape only: check the current docs. The portal's appsettings, no password stored.
{
  "DocumentDb": {
    "ConnectionString": "mongodb+srv://<portal-mi-client-id>@uni-docdb.global.mongocluster.cosmos.azure.com/?tls=true&authMechanism=MONGODB-OIDC&retrywrites=false&maxIdleTimeMS=120000&authMechanismProperties=ENVIRONMENT:azure,TOKEN_RESOURCE:https://ossrdbms-aad.database.windows.net"
  }
}
```

```bash
# Enable Entra alongside native auth (Learn's command); later remove NativeAuth
az resource patch -g rg-uni -n uni-docdb \
  --resource-type "Microsoft.DocumentDB/mongoClusters" \
  --properties '{"authConfig":{"allowedModes":["MicrosoftEntraID","NativeAuth"]}}' \
  --latest-include-preview
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Private endpoint only | Other tenants cannot reach it | VNet integration for every caller. Staff need VPN or a jump host |
| Entra managed identity | No password to leak. Audit per identity | Learn says a token stays valid until it expires, usually up to 90 minutes after it is issued, even if the identity is removed |
| Built-in cluster-wide roles | GA and simple | Wider than one database. Limited custom roles are still preview |
| Keep a native emergency account | Recovery if Entra fails | One secret in the vault to protect |

#### Follow-up question and quick answer

> **Follow-up:** A contractor's Entra account is turned off during an incident. Is their access to the cluster gone?
>
> **Quick answer:** Not at once. An existing access token keeps working until it expires. Delete the identity's `users` resource on the cluster and remove its roles, as Learn advises. Also run the incident playbook to cancel sessions in Entra.

> 🔗 **Go deeper:** [Anatomy of a private endpoint](#az-private-endpoints-dns/h-anatomy-of-a-private-endpoint) · [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings) · [Shared SQL admin to Entra-only](#sa-m12/h-q559-shared-sql-admin-to-entra-only-and-just-in-time-access)

### Q697. Minute partition key throttles impression writes

> **Scenario.** An ad company logs ad views to Azure Table Storage, with the current minute as the PartitionKey. At 15,000 writes a second, it gets 503 Server Busy errors, though the storage account is far below its published limits. What is the root cause, and how do you redesign the keys?

> **The idea:** Table Storage limits each partition as well as the account. A time-based key sends all current writes to one partition.

#### Architectural answer

**1. Root cause / core challenge**

Table Storage has two speed limits, and the team checked the wrong one.

- **Account limit.** Learn gives up to 20,000 entities (rows) a second per account, assuming 1 KiB entities.
- **Partition limit.** One partition gets up to 2,000 entities a second, counted the same way.

With the current minute as PartitionKey, every insert in that minute goes to **one partition**. So 15,000 writes a second hit a limit of 2,000: 7.5 times over. Learn says that past a partition's limit, the service returns 503 (Server Busy) or 500 (Operation Timeout).

Two things stop the platform from saving you:

- **A partition cannot be split.** Learn explains that a partition cannot be load-balanced, because it is the unit for an all-or-nothing batch.
- **Load balancing works on key ranges.** A server handles *ranges* of partitions, and the service splits a hot range across servers. Learn calls this the **append-only** bad pattern. Keys that follow the clock put all inserts in the last partition of the range. Even an hour or date key would fail the same way.

The account is also not "far below" its limit. 15,000 writes a second is 75% of the account limit. Every read and scanned entity counts against it too.

**How to prove it:**

- In the **Transactions** metric, split by `ResponseType`, you see `ServerBusyError`. You do not see `ClientAccountRequestThrottlingError`, which is the response type for limits on the whole account.
- On the client, log the PartitionKey of every 503 (for inserts it is in the body, not the URL). All of them have the current minute.

```mermaid
flowchart LR
  A["15,000 impressions<br/>per second"] --> B{"PartitionKey"}
  B -->|"Current minute"| C["One partition<br/>target 2,000 per second"]
  C --> D["503 Server Busy"]
  B -->|"Bucket first, then minute"| E["32 partitions<br/>about 470 per second each"]
  E --> F["Ranges split<br/>across nodes"]
```

**2. Production architectural fix**

1. **Stop the flood of retries.** Keep the SDK's growing wait between retries, and limit how many writers run in parallel. Put Event Hubs in front of the writers if it is not there already. Then a 503 means a short delay, not lost ad views.
2. **Change the key, with the bucket first.** Use PartitionKey `{bucket:00}_{yyyyMMddHHmm}`, where bucket = hash(impressionId) mod 32.
   - 15,000 / 32 ≈ 470 writes a second per partition, about a quarter of the limit. That spare room is illustrative. Size it from your load test.
   - The bucket must be first in the key. `202612111504_07` would keep all the hot keys next to each other in one range.
   - RowKey = event time ticks plus impressionId, so the key is unique and safe to retry.
3. **Batch per partition.** Group each write batch by PartitionKey into entity group transactions of up to 100 entities (under 4 MiB). One batch is one billed transaction and one round trip. Learn still counts all 100 entities against the speed limits.
4. **Plan for the account limit.** Assign the buckets to two storage accounts now (buckets 0–15 and 16–31). Then growth adds accounts, not another redesign.
5. **Reads query many partitions.** "Ad views for minute M" becomes 32 partition queries in parallel. That is fine for dashboards, but measure it.
6. **Safety rule.** Alert on any `ServerBusyError`, and load-test new key designs at 2× peak before launch.

```csharp
// Shape only: check the current docs. Bucket-first key plus per-partition batches.
static string PartitionKeyFor(Guid impressionId, DateTime utc) =>
    $"{(uint)impressionId.GetHashCode() % 32:00}_{utc:yyyyMMddHHmm}";
// GetHashCode is illustrative: use a stable hash such as XxHash32 in production.

foreach (var group in buffer.GroupBy(e => e.PartitionKey))
foreach (var chunk in group.Chunk(100))
{
    var actions = chunk.Select(e =>
        new TableTransactionAction(TableTransactionActionType.UpsertReplace, e));
    await tableClient.SubmitTransactionAsync(actions, ct);
}
```

**3. Key trade-offs**

- **More buckets** spread writes, but each read must query more partitions. Choose the smallest number that keeps peak load under about half the partition limit.
- **Hashing by campaign instead of impressionId** keeps campaign reads cheap. But a viral campaign creates the hot partition again. Use a campaign-plus-bucket key only if reads need it.
- **Using Table Storage at all.** Learn suggests blobs (files) for data that is written in batches and read in ranges. If ad views are only ever added up, Event Hubs Capture to Blob, or a time-series database, may suit them better than Table Storage.

#### Follow-up question and quick answer

> **Follow-up:** Why not use a random GUID as PartitionKey and be done with it?
>
> **Quick answer:** Writes spread perfectly, but every query by time becomes a full table scan. Learn counts scanned entities against the same speed limits. A fixed number of buckets keeps both sides predictable: N partition queries in parallel per minute.

> 🔗 **Go deeper:** [Hot-key fixes](#sd-replication-sharding/h-hot-key-fixes) · [Synthetic partition keys](#db-cosmos-partitioning/h-synthetic-partition-keys) · [Azure Table Storage](#azs-storage/h-azure-table-storage)

### Q698. Barcode search scans two billion audit events

> **Scenario.** A parcel locker network stores 2 billion audit events in Azure Table Storage. Support staff search by parcel barcode, which is not a key field. Searches now take minutes, return a few rows per page and sometimes time out. Why? Do you add index tables or move the workload?

> **The idea:** Only the partition key and row key are indexed. Searching any other field means scanning the table.

#### Architectural answer

**1. Root cause / core challenge**

Learn says Table Storage "does not create any secondary indexes". Only PartitionKey and RowKey are indexed. So a filter on `Barcode` is a **table query**, the slowest kind. It scans every entity in every partition.

The paging behaviour comes from the documented query limits:

- **Per request:** a response returns at most 1,000 entities and runs for at most five seconds.
- **Continuation tokens** (next page markers): a token comes back when the query hits either limit, or crosses from one partition to another. Learn says a response can have **no results but still return a token**.
- **A whole request** gets 30 seconds, including waiting time, so slow pages hit client time limits.

That is why support sees a few rows per page: most pages are spent scanning partitions that hold nothing.

The maths shows that tuning cannot fix this. Learn counts *scanned* entities, not returned ones, against the account limit of up to 20,000 entities a second.

- One full search of 2 billion entities needs at least 2,000,000,000 / 20,000 = 100,000 seconds.
- That is about 28 hours, using the whole account's budget.

Meanwhile it competes with locker writes. So a support search can slow down the live system.

**How to prove it:**

- `StorageTableLogs` shows each search as a long chain of Query Entities calls, many with almost empty responses.
- Limiting rises in the **Transactions** metric while support is busy.

**2. Production architectural fix**

1. **Now.** Turn off the free barcode search, or limit it to one locker's partition and a date range, so it cannot scan the table.
2. **Add an index table: the right answer if support searches only by exact barcode.**
   - Use Learn's "inter-partition secondary index" pattern (a second table organised for this search). Create a `ParcelEvents` table with PartitionKey = barcode and RowKey = inverted ticks (reversed time) plus eventId, so the newest events come first.
   - Store a **copy** of the event fields that support needs, not just a pointer. Learn notes that one query on copied data is better than an index lookup followed by a second read.
   - A search becomes one partition query that scans only a few entities.
3. **Write path.** An entity group transaction cannot cover the two partitions.
   - Write both rows from the intake pipeline as repeat-safe upserts with predictable keys.
   - Or use Learn's "eventually consistent transactions" pattern: a queue and a worker that retries until both rows exist.
   - Support can accept a few seconds of delay.
4. **Fill in the 2 billion old events.**
   - Run a speed-limited job over the main table's partition ranges, or replay from an archive if events also go to Blob.
   - Plan it against the account limit.
   - At 5,000 entities a second (illustrative), it takes about 4.6 days, so run it at quiet times.
5. **Move the workload if the questions are wider.** Part barcodes, "failed opens at locker 17 last week" or free text need a real query engine.
   - Send events through Event Hubs into a store built for search: Azure AI Search for text and filter counts, or Azure Data Explorer for time-based audit queries.
   - Keep Table Storage as the cheap system of record.
6. **Safety rule.** In code review, reject any production query that does not give an exact PartitionKey.

```csharp
// Shape only: check the current docs. Write the event and its barcode index row.
var evt   = new TableEntity(lockerPk, eventRk) { ["Barcode"] = code, ["Kind"] = kind };
var index = new TableEntity(code, $"{DateTime.MaxValue.Ticks - utc.Ticks:D19}_{eventId}")
            { ["LockerId"] = lockerId, ["Kind"] = kind, ["At"] = utc };
await events.UpsertEntityAsync(evt, TableUpdateMode.Replace, ct);   // retries are safe
await parcelIndex.UpsertEntityAsync(index, TableUpdateMode.Replace, ct);

// Search: one partition, newest first
await foreach (var e in parcelIndex.QueryAsync<TableEntity>(x => x.PartitionKey == code, maxPerPage: 100, cancellationToken: ct))
    results.Add(e);
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Index table | Cheapest. Same service. Exact lookups in milliseconds | A second write per event, catches up later, a fill job of several days |
| Azure AI Search or Data Explorer | Rich queries, part matches, totals | A new service, an intake pipeline and ongoing cost |
| Cosmos DB for Table | All properties indexed by default. Same SDK | Provisioned capacity for 2 billion entities, and a data move |

Use an index table for one exact-match question. Move the workload when there are many kinds of question.

#### Follow-up question and quick answer

> **Follow-up:** One barcode gets thousands of events from a broken locker that keeps retrying. Does the index table get a hot partition?
>
> **Quick answer:** Its write rate is limited to one parcel's events, far below the partition limit of 2,000 a second, so writes are fine. Reads also stay in one partition. Limit the page size with `maxPerPage`, and remove the repeated retries at intake so support does not page through noise.

> 🔗 **Go deeper:** [Indexes: the price of fast reads](#sd-storage-engines/h-10-indexes-the-price-of-fast-reads) · [Querying across services: three patterns](#services-data/h-querying-across-services-three-patterns)

### Q699. Leaked two-year SAS on 3,000 field devices

> **Scenario.** A water company's field app gives technicians' phones account key SAS tokens (access links) for Azure Table Storage, valid two years. One leaks in a support ticket. How do you contain it without breaking 3,000 devices? How do you redesign access so the next leak is small?

> **The idea:** A **SAS token** is a signed link that works until it expires or is cancelled. Keep them short-lived and narrow.

#### Architectural answer

**1. Root cause / core challenge**

A SAS (shared access signature) is a signed access link. Learn says a SAS "is not tracked by Azure Storage in any way". The service only checks the signature, so there is no list to remove one token from. An account-key SAS can be cancelled in only two ways:

- **Stored access policy** (a saved rule on the table). If it is a service SAS tied to a policy (its query string has `si=`), delete or rename that policy on the table. Learn says this affects at once every SAS tied to it. A table holds at most five policies, and an account SAS cannot use one.
- **Key rotation.** Otherwise, create a new account key in place of the one that signed it. Learn says this cancels every account and service SAS signed with that key.

The design mistake: one key, two-year tokens and no identity per device. So stopping the leaked token stops 3,000 phones.

Check before you act:

- Read the leaked token's `sp` (permissions), `tn`, `spk`/`epk` range and `se` (expiry). Read-only access to one region is a very different emergency from write and delete on every table.
- For a SAS, the authentication hash in `StorageTableLogs` names the signing key (key1 or key2) plus a SHA-256 hash of the signature. Hash the leaked signature and search for it by `CallerIpAddress`, to see whether anyone else has used it.

**2. Production architectural fix**

1. **Decide how fast to act.**
   - If the logs show use from unknown addresses, or the token can write or delete, create a new signing key now and accept the outage. Protecting the data matters more than staying online.
   - Otherwise do steps 2–4 within days, and watch the logs every hour.
2. **Release a token broker first** (a small service that gives out short tokens).
   - Technicians sign in with Microsoft Entra ID. The app asks a broker API for a SAS that lasts about an hour (illustrative), limited to the technician's partition range and role.
   - The broker signs with the *other* account key, read from Key Vault through managed identity.
   - Force the app update through MDM (mobile device management).
3. **Move server programs off keys first.** Back-end services that use the key you will change move to Entra ID with Storage Table Data roles. Otherwise the key change breaks them.
4. **Change the key.** Wait until the logs show that only a few devices still use the old key. Then create a new one. The leaked token stops working, and the remaining devices get a forced update message.
5. **Redesign so the next leak is small.**
   - **User delegation SAS** (a SAS signed with a sign-in identity).
     - Learn now documents it for Table Storage from service version 2025-07-05.
     - It is signed with Entra credentials, and cancelled by cancelling user delegation keys. The key lives at most seven days.
     - From the same version it can be tied to one user's object ID, who must then show their own Entra token. Test that for tables first.
   - The .NET `TableSasBuilder` (Azure.Data.Tables 12.13) still signs only with a shared key, so check SDK support.
   - Even better for writes: the phone calls the broker or BFF (a back end made for the app), which writes with its managed identity.
6. **Safety rules.**
   - A SAS expiry policy and a key expiry policy on the account.
   - Find remaining callers that use account keys with Learn's "Prevent Shared Key" guide, then set `AllowSharedKeyAccess` to false. That guide lists user delegation SAS as allowed for Blob only, so test tables first.
   - Alerts on `Authentication = SAS` traffic from unexpected networks.

```mermaid
sequenceDiagram
    participant P as Technician phone
    participant E as Microsoft Entra ID
    participant B as Token broker API
    participant K as Key Vault
    participant T as Table Storage
    P->>E: sign in, MFA
    E-->>P: access token
    P->>B: request table access
    B->>K: read signing key with managed identity
    B-->>P: SAS, 1 hour, own partition range only
    P->>T: query or upsert with the SAS
```

```csharp
// Shape only: check the current docs. Interim broker: short, scoped, shared-key-signed.
var sas = new TableSasBuilder("workorders", TableSasPermissions.Read | TableSasPermissions.Update,
                              DateTimeOffset.UtcNow.AddHours(1))
{
    PartitionKeyStart = $"{tech.RegionId}_",
    PartitionKeyEnd   = $"{tech.RegionId}_~",
    Protocol = TableSasProtocol.Https
};
string token = sas.Sign(new TableSharedKeyCredential(account, keyFromVault));
```

**3. Key trade-offs**

- **Change the key now:** the leak is surely stopped, but all devices are offline until the update arrives. **Step by step:** no outage, but days of risk. That is acceptable only for a narrow, read-only, unused token.
- **Short SAS** adds a dependency on the broker. Cache tokens and renew well before expiry, as Learn advises.
- **Writes through a BFF** give checking and audit, but you must pay for that server capacity.

#### Follow-up question and quick answer

> **Follow-up:** Why not just create a stored access policy now and cancel through it next time?
>
> **Quick answer:** It helps only for tokens issued from now on that refer to it. Existing one-off tokens cannot be attached. With five policies per table, you can only put devices into groups. So one cancellation still hits a fifth of the devices. Short-lived tokens tied to a user limit the harm far more.

> 🔗 **Go deeper:** [Pattern: Valet Key](#dp-claim-check-async/h-pattern-valet-key) · [Leaked root SAS key shared by 40 apps](#sa-m06/h-q266-leaked-root-sas-key-shared-by-40-apps) · [One leaked certificate for 25,000 thermostats](#sa-m06/h-q275-one-leaked-certificate-for-25-000-thermostats)

### Q700. Device registry outgrows Table Storage

> **Scenario.** A software device register on Azure Table Storage now needs one atomic update of a device and its certificates, which have different PartitionKeys. It also needs extra indexes and a second region. Do you stay with workarounds, move to Azure Cosmos DB for Table or redesign on Azure Cosmos DB for NoSQL? Why?

> **The idea:** List the features you now need against each store's limits. Workarounds that pile up are a sign to move.

#### Architectural answer

**1. Root cause / core challenge**

Each requirement hits a documented limit.

- **All-or-nothing changes.** Entity group transactions are Table Storage's "only built-in mechanism" for them. They work only inside one PartitionKey, with up to 100 entities and less than 4 MiB. A device and its certificates under different PartitionKeys cannot change together.
- **Extra indexes.** There are none. Only PartitionKey and RowKey are indexed.
- **Second region.** GRS or GZRS (copy to another region) copies data *in the background* to the paired region. You can read the second copy only with RA-GRS or RA-GZRS, and it is **read-only** until a failover that you start, which can lose recent writes. Learn's 15-minute RPO promise (geo priority replication) is for block blobs, not tables.

Cosmos DB fixes the second and third problems, not the first: its transactions are also limited to one logical partition key. The **key design** is the real fix, whichever store you pick.

**2. Production architectural fix**

1. **Choose keys around what changes together.**
   - PartitionKey = deviceId, with the device as one row and each certificate as `cert_<thumbprint>` (its fingerprint) in the same partition.
   - That alone gives all-or-nothing updates of device and certificate, even on Table Storage.
2. **Compare the three options.**
   - **Stay on Table Storage.** Use new keys, add index entities (they catch up later) and use RA-GZRS for a read-only disaster copy. This works only if the second region never needs to take writes.
   - **Cosmos DB for Table.** Same SDK, all properties indexed by default, global distribution and five consistency levels. Learn lists real gaps:
     - no change feed in the SDKs;
     - no stored access policies;
     - results not sorted by key;
     - RowKey limited to 255 bytes and batches to 2 MB;
     - provisioned capacity paid from the moment you create it.

     Its own overview sends high-scale workloads to the NoSQL API.
   - **Cosmos DB for NoSQL: my recommendation.**
     - One container partitioned by `/deviceId`, holding the device document and its certificate documents.
     - A transactional batch gives ACID with snapshot isolation inside the partition: up to 100 operations, 2 MB and 5 seconds.
     - Queries by tenant, model or firmware use the default indexing. Leave the PEM (certificate text) bodies out of the index to save RUs.
3. **The thumbprint lookup.** Device sign-in asks "which device owns this thumbprint" on its busiest path. That should be a point read, not a query across partitions.
   - Keep a read-only copy partitioned by `/thumbprint`. Learn's global secondary indexes do this, synced through the change feed. They catch up later, and replaces and deletes cost 50–100% more RU. The Cosmos DB team announced them as generally available in June 2026. A change feed processor writing a `certIndex` container does the same job.
   - Learn says unique keys work only inside one logical partition. So they cannot force a thumbprint to be unique across devices.
   - Reserve it instead: first create a document with id = thumbprint in a container partitioned by `/id`. A 409 means the thumbprint is already taken.
4. **Regions.** Add a second read region, with service-managed failover and one write region. Turn on multi-region writes only if devices must register locally, because then registry updates need a conflict rule.
5. **Move the data.** Table Storage has no change feed. So write to both with repeat-safe upserts, copy old data one partition at a time, and compare by `Timestamp` ranges before switching reads.

```csharp
// Shape only: check the current docs. Rotate a certificate atomically.
var batch = container.CreateTransactionalBatch(new PartitionKey(deviceId))
    .ReplaceItem(device.id, device with { ActiveThumbprint = newCert.Thumbprint },
        new TransactionalBatchItemRequestOptions { IfMatchEtag = deviceEtag })
    .CreateItem(newCert)
    .PatchItem(oldCert.id, new[] { PatchOperation.Set("/status", "revoked") });

using var result = await batch.ExecuteAsync(ct);
if (!result.IsSuccessStatusCode)   // 412: someone else changed the device; re-read and retry
    throw new ConcurrencyException(result.StatusCode);
```

**3. Key trade-offs**

| Option | Device and certificates change together | Extra lookups | Second region | Main cost |
|---|---|---|---|---|
| Table Storage, new keys | Yes, inside the partition | Index entities, catch up later | Read-only, copied in the background | Index code |
| Cosmos DB for Table | Yes, inside the partition | Automatic | Multi-region | No change feed. Provisioned spend |
| Cosmos DB for NoSQL | Yes, transactional batch | Indexes plus change feed views | Multi-region, adjustable consistency | SDK rewrite. RU planning |

Choose Cosmos DB for Table only for a simple move with no new event-based needs. Choose NoSQL when the registry is becoming a platform.

#### Follow-up question and quick answer

> **Follow-up:** One customer's gateway owns 400,000 sensors registered as child devices. Does `/deviceId` still work?
>
> **Quick answer:** Yes, if each sensor is its own device document. The gateway partition then holds only the gateway and its certificates. Do not put the children in the gateway's partition: it would get close to the 20 GB logical partition limit and put all RU/s in one place. Store the gateway-to-child link as a property, and query it through the index.

> 🔗 **Go deeper:** [Atomic changes inside one partition](#db-cosmos-modeling/h-3-atomic-changes-inside-one-shopper-s-partition) · [Materialised views with the change feed](#db-cosmos-modeling/h-materialised-views-with-the-change-feed) · [Multi-region and disaster recovery](#sd-multi-region)


> **Module 14 is complete.** The answers continue in [Module 15 answers · Cloud Data Warehouses, Snowflake and Analytics](#sa-m15).

## Summary

- Pick the partition key from real writes and reads, because it's hard to change later.
- Capacity is split across partitions, so watch the busiest one, not the average.
- Document shape and index rules set the cost of every request.
- Stronger consistency and multi-region writes each have a price in delay or conflicts.
- Backups, change feeds and copies keep data longer than you expect.

## Next steps

- [Module 15 answers](#sa-m15)
- [Module 13 answers](#sa-m13)

## Sources

- [Cosmos DB partitioning and horizontal scaling](https://learn.microsoft.com/en-us/azure/cosmos-db/partitioning-overview)
- [Cosmos DB service quotas and limits](https://learn.microsoft.com/en-us/azure/cosmos-db/concepts-limits)
- [Hierarchical partition keys](https://learn.microsoft.com/en-us/azure/cosmos-db/hierarchical-partition-keys)
- [Hierarchical partition keys FAQ](https://learn.microsoft.com/en-us/azure/cosmos-db/hierarchical-partition-keys-faq)
- [Synthetic partition keys](https://learn.microsoft.com/en-us/azure/cosmos-db/synthetic-partition-keys)
- [Troubleshoot 429 request rate too large](https://learn.microsoft.com/en-us/azure/cosmos-db/troubleshoot-request-rate-too-large)
- [Burst capacity](https://learn.microsoft.com/en-us/azure/cosmos-db/burst-capacity)
- [Autoscale and dynamic scaling](https://learn.microsoft.com/en-us/azure/cosmos-db/provision-throughput-autoscale)
- [Redistribute throughput across partitions (preview)](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-redistribute-throughput-across-partitions)
- [Change partition key](https://learn.microsoft.com/en-us/azure/cosmos-db/change-partition-key)
- [Container copy jobs](https://learn.microsoft.com/en-us/azure/cosmos-db/container-copy)
- [Change feed modes](https://learn.microsoft.com/en-us/azure/cosmos-db/change-feed-modes)
- [Global secondary indexes](https://learn.microsoft.com/en-us/azure/cosmos-db/global-secondary-indexes)
- [Configure global secondary indexes](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-configure-global-secondary-indexes)
- [GSI general availability announcement](https://devblogs.microsoft.com/cosmosdb/announcing-general-availability-of-azure-cosmos-db-global-secondary-indexes/)
- [Partial document update](https://learn.microsoft.com/en-us/azure/cosmos-db/partial-document-update)
- [Partial document update: get started](https://learn.microsoft.com/en-us/azure/cosmos-db/partial-document-update-getting-started)
- [Request units](https://learn.microsoft.com/en-us/azure/cosmos-db/request-units)
- [Change partition key GA announcement, June 2026](https://devblogs.microsoft.com/cosmosdb/change-partition-keys-in-azure-cosmos-db-is-now-generally-available/)
- [Query a container: in-partition and cross-partition](https://learn.microsoft.com/azure/cosmos-db/how-to-query-container)
- [Best practices for scaling provisioned throughput](https://learn.microsoft.com/azure/cosmos-db/scaling-provisioned-throughput-best-practices)
- [Merge partitions (preview)](https://learn.microsoft.com/azure/cosmos-db/merge)
- [Partial document update FAQ](https://learn.microsoft.com/azure/cosmos-db/partial-document-update-faq)
- [HTTP status codes for Azure Cosmos DB](https://learn.microsoft.com/rest/api/cosmos-db/http-status-codes-for-cosmosdb)
- [Monitor data using diagnostic settings](https://learn.microsoft.com/azure/cosmos-db/monitor-resource-logs)
- [Cosmos DB monitoring data reference](https://learn.microsoft.com/azure/cosmos-db/monitor-reference)
- [CDBPartitionKeyStatistics table](https://learn.microsoft.com/azure/azure-monitor/reference/tables/cdbpartitionkeystatistics)
- [CDBPartitionKeyRUConsumption table](https://learn.microsoft.com/azure/azure-monitor/reference/tables/cdbpartitionkeyruconsumption)
- [Manage personal data in Azure Monitor Logs](https://learn.microsoft.com/azure/azure-monitor/logs/personal-data-mgmt)
- [Monitor and debug with insights (control plane requests)](https://learn.microsoft.com/azure/cosmos-db/use-metrics)
- [Best practices for .NET SDK v3](https://learn.microsoft.com/azure/cosmos-db/best-practice-dotnet)
- [CosmosClient.CreateAndInitializeAsync](https://learn.microsoft.com/dotnet/api/microsoft.azure.cosmos.cosmosclient.createandinitializeasync)
- [Connect with RBAC and Entra ID (disableLocalAuth)](https://learn.microsoft.com/azure/cosmos-db/how-to-connect-role-based-access-control)
- [Compare provisioned throughput and serverless](https://learn.microsoft.com/en-us/azure/cosmos-db/throughput-serverless)
- [Serverless account type](https://learn.microsoft.com/en-us/azure/cosmos-db/serverless)
- [Serverless performance](https://learn.microsoft.com/en-us/azure/cosmos-db/serverless-performance)
- [Change from serverless to provisioned throughput](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-change-capacity-mode)
- [GA: serverless to provisioned migration (Cosmos DB blog)](https://devblogs.microsoft.com/cosmosdb/generally-available-seamless-migration-from-serverless-to-provisioned-throughput-in-azure-cosmos-db/)
- [Autoscale FAQ](https://learn.microsoft.com/en-us/azure/cosmos-db/autoscale-faq)
- [Choose between manual and autoscale](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-choose-offer)
- [Priority-based execution](https://learn.microsoft.com/en-us/azure/cosmos-db/priority-based-execution)
- [Priority-based execution FAQ](https://learn.microsoft.com/en-us/azure/cosmos-db/priority-based-execution-faq)
- [GA: priority-based execution (Cosmos DB blog)](https://devblogs.microsoft.com/cosmosdb/general-availability-priority-based-execution-in-azure-cosmos-db/)
- [Throughput buckets](https://learn.microsoft.com/en-us/azure/cosmos-db/throughput-buckets)
- [CosmosClientOptions.PriorityLevel (.NET API)](https://learn.microsoft.com/en-us/dotnet/api/microsoft.azure.cosmos.cosmosclientoptions.prioritylevel?view=azure-dotnet)
- [Burst capacity FAQ](https://learn.microsoft.com/en-us/azure/cosmos-db/burst-capacity-faq)
- [Supported metrics for Cosmos DB accounts](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/supported-metrics/microsoft-documentdb-databaseaccounts-metrics)
- [Partitioning and horizontal scaling](https://learn.microsoft.com/en-us/azure/cosmos-db/partitioning)
- [Indexing policies](https://learn.microsoft.com/en-us/azure/cosmos-db/index-policy)
- [Manage indexing policies](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-manage-indexing-policy)
- [Indexing overview](https://learn.microsoft.com/en-us/azure/cosmos-db/index-overview)
- [Indexing metrics](https://learn.microsoft.com/en-us/azure/cosmos-db/index-metrics)
- [Query metrics with the .NET SDK](https://learn.microsoft.com/en-us/azure/cosmos-db/query-metrics-performance)
- [Troubleshoot query performance](https://learn.microsoft.com/en-us/azure/cosmos-db/troubleshoot-query-performance)
- [Azure Policy built-ins for Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/policy-reference)
- [Cosmos DB data modelling: embed vs reference](https://learn.microsoft.com/en-us/azure/cosmos-db/modeling-data)
- [Read an item with .NET (ReadManyItemsAsync)](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-dotnet-read-item)
- [Change feed processor](https://learn.microsoft.com/en-us/azure/cosmos-db/change-feed-processor)
- [Fabric mirroring for Azure Cosmos DB](https://learn.microsoft.com/en-us/fabric/mirroring/azure-cosmos-db)
- [Analytical store (Synapse Link status notice)](https://learn.microsoft.com/en-us/azure/cosmos-db/analytical-store-introduction)
- [Consistency levels](https://learn.microsoft.com/en-us/azure/cosmos-db/consistency-levels)
- [Manage consistency and session tokens](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-manage-consistency)
- [ReadConsistencyStrategy enum (.NET SDK)](https://learn.microsoft.com/en-us/dotnet/api/microsoft.azure.cosmos.readconsistencystrategy?view=azure-dotnet-preview)
- [Azure network round-trip latency statistics](https://learn.microsoft.com/en-us/azure/networking/azure-network-latency)
- [Reliability in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/reliability/reliability-cosmos-db)
- [Multi-region writes: hub region, timestamps and best practices](https://learn.microsoft.com/en-us/azure/cosmos-db/multi-region-writes)
- [Conflict types and resolution policies](https://learn.microsoft.com/en-us/azure/cosmos-db/conflict-resolution-policies)
- [Manage conflicts and read the conflicts feed](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-manage-conflicts)
- [Change feed: ordering and multi-region behaviour](https://learn.microsoft.com/en-us/azure/cosmos-db/change-feed)
- [Continuous backup and point-in-time restore](https://learn.microsoft.com/en-us/azure/cosmos-db/continuous-backup-restore-introduction)
- [Configure multi-region writes in applications](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-multi-master)
- [Reliability in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/reliability/reliability-cosmos-db-nosql)
- [Optimise cost for multi-region deployments](https://learn.microsoft.com/en-us/azure/cosmos-db/optimize-cost-regions)
- [Configure per-partition automatic failover](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-configure-per-partition-automatic-failover)
- [Manage a Cosmos DB account: regions and forced failover](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-manage-database-account)
- [Change feed estimator](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-use-change-feed-estimator)
- [ChangeFeedProcessorBuilder API](https://learn.microsoft.com/en-us/dotnet/api/microsoft.azure.cosmos.changefeedprocessorbuilder?view=azure-dotnet)
- [Change feed pull model](https://learn.microsoft.com/en-us/azure/cosmos-db/change-feed-pull-model)
- [ChangeFeedMetadata class (.NET)](https://learn.microsoft.com/en-us/dotnet/api/microsoft.azure.cosmos.changefeedmetadata)
- [Time to live in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/time-to-live)
- [Configure and manage time to live](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-time-to-live)
- [az cosmosdb sql container (CLI reference)](https://learn.microsoft.com/en-us/cli/azure/cosmosdb/sql/container?view=azure-cli-latest)
- [SQL container resource (Bicep and ARM reference)](https://learn.microsoft.com/en-us/azure/templates/microsoft.documentdb/databaseaccounts/sqldatabases/containers?pivots=deployment-language-bicep)
- [Migrate from periodic to continuous backup](https://learn.microsoft.com/en-us/azure/cosmos-db/migrate-continuous-backup)
- [Restore an account that uses continuous backup](https://learn.microsoft.com/en-us/azure/cosmos-db/restore-account-continuous-backup)
- [Same-account (in-account) restore](https://learn.microsoft.com/en-us/azure/cosmos-db/restore-in-account-continuous-backup-introduction)
- [CDBDataPlaneRequests table reference](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/cdbdataplanerequests)
- [Customer-managed keys for Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-setup-customer-managed-keys)
- [Delete records from Delta Lake tables (Azure Databricks)](https://learn.microsoft.com/en-us/azure/databricks/ldp/gdpr)
- [VACUUM (Azure Databricks)](https://learn.microsoft.com/en-us/azure/databricks/sql/language-manual/delta-vacuum)
- [ICO: right to erasure](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-erasure/)
- [Data plane security reference (Cosmos DB)](https://learn.microsoft.com/en-us/azure/cosmos-db/reference-data-plane-security)
- [Secure your Azure Cosmos DB account](https://learn.microsoft.com/en-us/azure/cosmos-db/security)
- [Azure built-in roles for Databases](https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles/databases)
- [Transactional batch operations (Cosmos DB)](https://learn.microsoft.com/en-us/azure/cosmos-db/transactional-batch)
- [Azure DocumentDB at a glance](https://learn.microsoft.com/en-us/azure/documentdb/at-a-glance)
- [Azure DocumentDB service limits](https://learn.microsoft.com/en-us/azure/documentdb/limitations)
- [Transactions in Azure DocumentDB](https://learn.microsoft.com/en-us/azure/documentdb/how-to-transactions)
- [Azure DocumentDB compared with Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/documentdb/compare-cosmos-db)
- [Migrate from Cosmos DB for MongoDB (RU) to Azure DocumentDB](https://learn.microsoft.com/en-us/azure/cosmos-db/mongodb/how-to-migrate-documentdb)
- [Azure DocumentDB migration options](https://learn.microsoft.com/en-us/azure/documentdb/migration-options)
- [Find the RU charge for Cosmos DB for MongoDB operations](https://learn.microsoft.com/en-us/azure/cosmos-db/mongodb/find-request-unit-charge)
- [What's happening with Azure Data Studio](https://learn.microsoft.com/en-us/sql/tools/whats-happening-azure-data-studio)
- [Sharding in Azure DocumentDB](https://learn.microsoft.com/en-us/azure/documentdb/partitioning)
- [Scale an Azure DocumentDB cluster](https://learn.microsoft.com/en-us/azure/documentdb/how-to-scale-cluster)
- [Change streams in Azure DocumentDB](https://learn.microsoft.com/en-us/azure/documentdb/change-streams)
- [Azure DocumentDB: secure your cluster](https://learn.microsoft.com/azure/documentdb/security)
- [Azure DocumentDB: enable and manage public access](https://learn.microsoft.com/azure/documentdb/how-to-public-access)
- [Azure DocumentDB: Private Link](https://learn.microsoft.com/azure/documentdb/how-to-private-link)
- [Azure DocumentDB: Microsoft Entra ID and RBAC](https://learn.microsoft.com/azure/documentdb/how-to-connect-role-based-access-control)
- [Azure DocumentDB: secondary native users and roles](https://learn.microsoft.com/azure/documentdb/secondary-users)
- [Azure DocumentDB: diagnostic logs](https://learn.microsoft.com/azure/documentdb/how-to-monitor-diagnostics-logs)
- [Table storage scalability and performance targets](https://learn.microsoft.com/azure/storage/tables/scalability-targets)
- [Table storage performance and scalability checklist](https://learn.microsoft.com/azure/storage/tables/storage-performance-checklist)
- [Design scalable and performant tables](https://learn.microsoft.com/azure/storage/tables/table-storage-design)
- [Table design patterns](https://learn.microsoft.com/azure/storage/tables/table-storage-design-patterns)
- [Query timeout and pagination (Table REST API)](https://learn.microsoft.com/rest/api/storageservices/query-timeout-and-pagination)
- [Monitoring data reference for Table Storage](https://learn.microsoft.com/azure/storage/tables/monitor-table-storage-reference)
- [SAS overview](https://learn.microsoft.com/azure/storage/common/storage-sas-overview)
- [Create a user delegation SAS](https://learn.microsoft.com/rest/api/storageservices/create-user-delegation-sas)
- [Define a stored access policy](https://learn.microsoft.com/rest/api/storageservices/define-stored-access-policy)
- [Manage storage account access keys](https://learn.microsoft.com/azure/storage/common/storage-account-keys-manage)
- [Prevent Shared Key authorization](https://learn.microsoft.com/azure/storage/common/shared-key-authorization-prevent)
- [Authorize access to tables with Microsoft Entra ID](https://learn.microsoft.com/azure/storage/tables/authorize-access-azure-active-directory)
- [TableSasBuilder class (.NET)](https://learn.microsoft.com/dotnet/api/azure.data.tables.sas.tablesasbuilder)
- [TableClient.SubmitTransactionAsync (.NET)](https://learn.microsoft.com/dotnet/api/azure.data.tables.tableclient.submittransactionasync)
- [Azure Storage data redundancy](https://learn.microsoft.com/azure/storage/common/storage-redundancy)
- [Azure Cosmos DB for Table overview](https://learn.microsoft.com/azure/cosmos-db/table/introduction)
- [Azure Cosmos DB for Table FAQ](https://learn.microsoft.com/azure/cosmos-db/table/faq)
- [Cosmos DB unique keys](https://learn.microsoft.com/azure/cosmos-db/unique-keys)
