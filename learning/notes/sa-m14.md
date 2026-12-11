---
title: Module 14 answers · NoSQL and Globally Distributed Databases (Q651–Q700)
track: Solution Architect Interview Encyclopedia
date: 2026-12-11
summary: Full architectural answers to the Module 14 scenarios on Azure Cosmos DB, Azure DocumentDB and Azure Table Storage: partition keys and hierarchical keys, RU/s and capacity models, data modelling, indexing and query cost, consistency, multi-region writes and conflict resolution, and change feed, TTL, backup and data protection, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 14 of the [Solution Architect Interview Encyclopedia](#sa-index-3). The questions ask you to design a NoSQL store around its access patterns and its throughput physics: partition keys, hot partitions and hierarchical keys; RU/s budgets and the serverless, autoscale and provisioned models; data modelling, indexing and query cost; consistency levels, multi-region writes and conflict resolution; change feed, TTL, backup and data protection; and Azure DocumentDB and Azure Table Storage.

**All 50 answers are here: Q651–Q700.** The titles are also listed in [Index Part 3](#sa-index-3/h-module-14-nosql-globally-distributed-databases-q651-q700). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid), [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming), [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI), [Module 9 answers](#sa-m09) (.NET runtime and concurrency), [Module 10 answers](#sa-m10) (.NET web APIs and data access), [Module 11 answers](#sa-m11) (caching and distributed state), [Module 12 answers](#sa-m12) (Azure SQL and SQL Server) and [Module 13 answers](#sa-m13) (PostgreSQL at scale).

Product behaviour, tiers, limits, versions and support dates were checked against Microsoft Learn in December 2026, and the pages relied on are listed under Sources. Where a scenario assumes something the documentation does not confirm, the answer says so. Anything that could not be confirmed is marked "check the current docs", and C#, JSON or query snippets marked "shape only" show the idea rather than a tested script. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## Partition keys, hot partitions and hierarchical keys (Q651–Q659)

### Q651. Date partition key caps ingestion at one partition

> **Scenario.** A smart-meter platform writes 60,000 readings a second to Azure Cosmos DB with `/readingDate` as the partition key. It provisions 300,000 RU/s, yet 40% of writes return 429s and one physical partition sits at 100% normalised RU consumption. What is the root cause, and which key do you choose instead?

#### Architectural answer

**1. Root cause / core challenge**

Right total, wrong shape. Three documented facts combine:

- Each physical partition serves at most 10,000 RU/s, and "provisioned throughput for a container divides evenly among physical partitions".
- All items in one logical partition live on one physical partition, so a logical partition is capped at 10,000 RU/s too.
- Every reading written today carries the same `readingDate`, so today is one logical partition.

The arithmetic: 300,000 RU/s needs at least 30 physical partitions, each with about 10,000 RU/s. All of today's 60,000 writes a second land on one of them. At an illustrative 5 RU a write, demand is 300,000 RU/s against a 10,000 RU/s ceiling. The other 29 partitions hold yesterday and earlier, and sit idle. Learn's 429 troubleshooting page uses this exact case, IoT data partitioned by date, as its first example of a hot partition.

The 40% understates the damage: the SDK retries 429s itself (typically up to nine times), so writers stall and ingestion lags.

A second wall is coming: a logical partition holds at most 20 GB, and at an illustrative 1 KB a reading one day is about 5 TB. Today's partition will fill and reject writes.

```mermaid
flowchart LR
  W["60,000 readings a second,<br/>all with today's date"] --> L["One logical partition:<br/>today's readingDate"]
  L --> H["One physical partition<br/>at its 10,000 RU/s cap"]
  O["29 other physical partitions<br/>holding older dates, idle"] --> C["300,000 RU/s split evenly,<br/>about 10,000 each"]
  H --> C
  H --> T["429s, SDK retries,<br/>ingestion lag"]
```

How to prove it:

- Insights, **Normalized RU Consumption (%) By PartitionKeyRangeID**: one range at 100%, the rest near zero.
- In `CDBPartitionKeyRUConsumption`, summed by `PartitionKey` per second, one date value takes almost all the RU.

**2. Production architectural fix**

1. **Don't buy more RU/s.** It adds partitions; today's stays capped at 10,000 RU/s. Throughput redistribution (preview) stops there too, and a split can't divide one hot key.
2. **Hotfix in hours, with no migration.** Keep the path but change the *value*. Write `2026-12-11#0417`, where the suffix is a stable hash of `meterId` modulo 1,000 (illustrative). This is Learn's "precalculated suffix" pattern. One day then spreads over 1,000 logical partitions across all 30 physical ones, and each stays far below 20 GB. Keep the real date in another property; "meter X on day D" can still compute its key.
3. **The durable key is `/meterId`.**
   - It has millions of values and spreads writes evenly.
   - It matches the main read: "this meter's readings over a range" becomes a single-partition query.
   - Each meter stays small: at one reading every 15 minutes it adds roughly 35 MB a year (illustrative), far below 20 GB.
   - If high-frequency meters could pass 20 GB, use hierarchical keys `/meterId` then `/readingMonth`.
   - "All meters for a date" is an analytical question. Serve it from the change feed into the lake, not from this container.
4. **Migrate.** A partition key can't be changed in place.
   - Create `readings-v2`, then flip writes to it at a cut-over time T.
   - Readings are immutable, so the old container is now frozen. An **offline container copy job** (no continuous backup needed) or a latest-version change feed copy backfills history safely.
   - Until the backfill ends, reads before T query both.
5. **Guardrails.** Alert on one PartitionKeyRangeId at 100% while the average is low, and on logical partition storage nearing 20 GB. Load-test any new key at peak shape.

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
| Bucketed date value | Ships today, no migration | Whole-day reads fan out over 1,000 values |
| `/meterId` | Even writes, cheap meter-range reads | Date-wide queries cross partitions, so move them to analytics |
| Hierarchical meter then month | No 20 GB risk for chatty meters | Point reads need both values; requires a supported SDK |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the date key and switch to autoscale with per-partition scaling?
>
> **Quick answer:** Dynamic autoscale scales each physical partition independently, but only within that partition's share of the maximum, and never above 10,000 RU/s. It saves money on idle partitions. It can't lift the one partition that today's readings land on.

> 🔗 **Go deeper:** [Synthetic partition keys](#db-cosmos-partitioning/h-synthetic-partition-keys) · [KQL: name the hot key](#db-cosmos-partitioning/h-8-kql-name-the-hot-key) · [Changing a partition key](#db-cosmos-partitioning/h-changing-a-partition-key)

### Q652. Event partition throttles while the container idles

> **Scenario.** A global ticketing marketplace partitions seat inventory by `/eventId`. When a stadium tour goes on sale, that event's partition throttles within seconds while the container runs at 12% overall, and neither burst capacity nor per-partition autoscale saves it. Why does spare throughput elsewhere not help, and how do you redesign seat holds?

#### Architectural answer

**1. Root cause / core challenge**

Throughput in Cosmos DB is not a shared pool that flows to demand. It is cut into physical partitions, and one event is one logical partition, so it lives on one physical partition. Learn sets the ceiling for both at 10,000 RU/s. The 88% headroom sits on partitions the event can never reach.

Each rescue lever stops below that wall:

- **Burst capacity** helps only physical partitions provisioned below 3,000 RU/s. It stores at most five minutes of idle capacity, spends it at no more than 3,000 RU/s, and Learn says it is "not guaranteed". A stadium on-sale is hours of demand, not a 10-second blip.
- **Dynamic (per-partition) autoscale** scales each partition independently, but only up to its share of the autoscale maximum. In Learn's example, 1,000 RU/s across two partitions lets each scale to 500. It cuts cost; it doesn't raise a ceiling.
- **Throughput redistribution** (preview) can give the hot physical partition up to 10,000 RU/s. Learn notes that splitting a partition with a single hot key "doesn't improve performance".

Two smaller effects make it worse:

- Holds written with transactional batch or stored procedures run one transaction at a time per logical partition key. Learn calls the resulting 429 `TXN_WAIT_FOR_TRANSACTION_END`.
- Optimistic-concurrency retries (412s) still cost RU.

How to prove it: **Normalized RU Consumption By PartitionKeyRangeID** shows one range at 100%. `CDBPartitionKeyRUConsumption` names the `eventId`. `CDBDataPlaneRequests` shows which operations carry the 429s, and the seat-map reads are usually the bulk of them.

**2. Production architectural fix**

1. **Shed load at the door (this on-sale).**
   - Admit buyers through a waiting room at a rate the inventory tier can absorb. See the [Q205 hold design](#sa-m05/h-q205-abandoned-seat-holds-during-an-on-sale-spike).
   - Serve the seat map from a snapshot in Redis or at the edge, refreshed from the change feed every second or two. Browsing must never read the hot partition.
2. **Partition holds by section, with a synthetic key.**
   - Use `holdKey = eventId|sectionId`. An illustrative 60,000-seat stadium with 150 sections becomes 150 logical partitions, hashed across every physical partition. The event's ceiling is now the container's, not 10,000 RU/s.
   - Prefer this to hierarchical keys `/eventId/sectionId`. Learn says hierarchical keys keep documents with the same first-level key on the same physical partition until it passes 50 GB and splits. A stadium's inventory is megabytes, so it would stay on one partition at the old cap.
3. **Make a hold one cheap conditional write.**
   - Patch the seat with a filter predicate (status free, or the previous hold expired). Learn supports conditional patch, which fails if the predicate isn't met.
   - Multi-seat holds stay inside one section and use a transactional batch there. Offer cross-section baskets as separate holds or a saga.
4. **Expire holds lazily.** The predicate treats an expired hold as free, so no sweeper has to win a race. A background job tidies up later.
5. **Avoid new hot items.** Keep "seats left" per section and sum them in the read model. A single event-wide counter document recreates the hot spot.
6. **Pre-scale the day before.** Raising RU/s beyond the current partition count times 10,000 triggers asynchronous splits, which Learn says can take up to 5–6 hours.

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

- **Section partitions:** they remove the ceiling, but an "all seats for the event" query now spans partitions. Serve it from the read model.
- **Synthetic key over hierarchical keys:** you lose prefix-routed event queries and gain immediate spread. That's the right trade for small, write-hot data.
- **Waiting room:** it adds queueing latency and engineering, but it is the only lever that caps demand rather than capacity.
- **Lazy expiry:** it is simple and race-free, but the seat map can show a seat as held for a few seconds after its hold lapsed.

#### Follow-up question and quick answer

> **Follow-up:** One section holds the front-row seats and gets 30 times the traffic of others. Now what?
>
> **Quick answer:** Split hot sections finer, by row or block of 50 seats, using the same synthetic pattern. Route the lottery or queue so that admitted buyers spread across blocks. Partition granularity should follow demand, not the venue map.

> 🔗 **Go deeper:** [Putting the burst levers in order](#db-cosmos-partitioning/h-putting-the-burst-levers-in-order) · [The inventory gate and the slot claim](#sd-case-flash-sale/h-deep-dive-3-the-inventory-gate-and-the-slot-claim) · [Q514: one hot inventory key](#sa-m11/h-q514-one-hot-inventory-key-pins-one-shard)

### Q653. Whale tenant outgrows a tenant ID partition key

> **Scenario.** A B2B expense-management SaaS partitions by `/tenantId`. Its largest customer now hits the per-logical-partition throughput ceiling at month-end and is nearing the 20 GB logical-partition limit, while small tenants are fine. Do you adopt hierarchical partition keys, a synthetic key or a dedicated container, and how do you move a live container?

#### Architectural answer

**1. Root cause / core challenge**

`/tenantId` makes each tenant one logical partition, with two hard ceilings: 20 GB of storage and 10,000 RU/s, because a logical partition never spans physical partitions. A long tail of small tenants hides the problem until one customer grows. At 20 GB, Learn says ingestion for that key stops. That is a full outage for your biggest customer, during their month-end.

How to prove it:

- An Azure Monitor alert on logical partition key storage size shows the whale's key near 20 GB.
- `CDBPartitionKeyRUConsumption` shows that key at about 10,000 RU/s at month-end, with 429s confined to it.

**2. Production architectural fix**

1. **Buy time now.** Learn offers a support request for a *temporary* increase to the logical partition size. Learn also states that SLA guarantees aren't honoured while it applies, so treat it as runway for the migration, not a fix.
2. **Choose hierarchical partition keys: `/tenantId`, then `/userId`.** Each option looks like this:
   - **Hierarchical:** the logical partition becomes the full path, so the 20 GB limit applies per tenant-and-user. Tenant-scoped queries such as approver dashboards and month-end exports are still routed only to the tenant's physical partitions. Learn's FAQ adds that a tenant's total RU/s can exceed 10,000 once its data spans several physical partitions.
   - **Synthetic `tenantId-userId`:** it fixes both ceilings, but every tenant-wide query fans out to all physical partitions.
   - **Dedicated container:** Learn's 429 guide suggests one for the largest tenant, partitioned by `UserId`. It gives isolation, but the app must route by tenant, and an account is limited to 500 databases and containers. Keep it as the escalation for a contractually isolated whale, not the default.
3. **Watch the co-location catch.**
   - Learn says documents sharing a first-level key are kept on one physical partition until it splits at 50 GB. A 20 GB whale may land on a single physical partition and still hit 10,000 RU/s at month-end.
   - After the copy, check which PartitionKeyRangeIds hold the whale. If it's only one, throughput redistribution (preview) can set that partition above 10,000 RU/s, which splits it. That helps here because the whale has thousands of user keys. Do this before month-end.
4. **Check the side-effects.**
   - The .NET SDK must be at least 3.33.0. Some connectors, including Data Factory, have limitations.
   - Resource-token permissions can't target a tenant prefix, so enforce tenant isolation with Entra data-plane RBAC plus an app-side tenant filter.
   - A transactional batch spans one full key path (one tenant-user).
   - Card-feed imports written under one "system" user would create a new hot key. Key them by the cardholder.
5. **Move the live container.**
   - Create `expenses-v2` with the new key definition.
   - Use the portal's **change partition key**, or an **online container copy job** directly. Online copy needs continuous backup, the all versions and deletes change feed and the `EnableOnlineContainerCopy` capability. Learn says to wait 30 minutes after enabling that capability.
   - Learn's limits for the portal flow: under 1,000,000 RU/s and 4 TB, and no partition merge on the account. Replaces and deletes on the source cost 50–100% more RU while copying.
   - Cut over: pause writes behind a feature flag, let the job drain, select **Complete**, then repoint the app. The pause is seconds to minutes.
   - Doing it yourself with the change feed processor is possible. But latest-version mode misses deletes, and all versions and deletes mode can't start from the beginning, so you would need both modes or soft deletes.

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
| Hierarchical keys | One container; prefix-routed tenant queries; no 20 GB tenant cap | Whale may need a forced split; SDK, connector and permission limits |
| Synthetic key | Works with any SDK or connector | Every tenant query fans out |
| Dedicated container | Isolation; per-tenant throughput and restore | Routing code, 500-resource ceiling, more operations |

#### Follow-up question and quick answer

> **Follow-up:** Would you add `/id` as a third level to be safe?
>
> **Quick answer:** Only if a single user could approach 20 GB, which expense data rarely does. A third level on `id` makes each item its own logical partition. You lose transactional batches across a report and its lines, and "this user's expenses" stays a prefix query anyway.

> 🔗 **Go deeper:** [Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys) · [Changing a partition key](#db-cosmos-partitioning/h-changing-a-partition-key) · [Q649: whale tenant on Elastic clusters](#sa-m13/h-q649-whale-tenant-pins-one-node-despite-rebalancing)

### Q654. Course report fans out under hierarchical keys

> **Scenario.** After moving to hierarchical partition keys of `/tenantId`, `/userId` and `/sessionId`, a learning platform's "all sessions for this course" report costs 40 times more RU and times out for big tenants. Which queries does a hierarchical key route to one partition, which does it fan out, and what do you change?

#### Architectural answer

**1. Root cause / core challenge**

Hierarchical keys route by *prefix*, and the course isn't in the key. Learn's routing table:

| Filter in the WHERE clause | Routing |
|---|---|
| tenant, user and session | One logical and physical partition |
| tenant and user, or tenant alone | Targeted: only the physical partitions holding that prefix |
| user alone or session alone (the "middle" of the path) | Fan-out to every physical partition |

```mermaid
flowchart TD
  Q["Report query"] --> D{"Which key levels are<br/>in the WHERE clause?"}
  D -->|"tenant, user, session"| S["One logical partition"]
  D -->|"tenant only"| T["Only the tenant's<br/>physical partitions"]
  D -->|"course only"| F["Every physical partition"]
  T --> X["Course filter still reads<br/>across the whole tenant"]
```

"All sessions for this course" can be in one of two states:

- **Tenant missing from the WHERE clause:** a full fan-out. Learn warns that supplying the prefix only through `PartitionKeyBuilder` "doesn't by itself guarantee efficient routing".
- **Tenant present:** better, but the course filter still runs on every physical partition the tenant occupies. The migration's whole point was to let big tenants span *more* partitions, so the report got worse exactly for them.

Each extra partition costs about 2–3 RU of overhead, plus index work and continuation round-trips. An `ORDER BY` without a matching composite index, or `courseId` excluded from a lean indexing policy, turns the read into a scan. Pages then hit the 5-second per-page execution limit, which is the timeout.

How to prove it:

- Run the report's query with `PopulateIndexMetrics = true` and read `RequestCharge` per page.
- Count the physical partitions each page touched in the SDK diagnostics.
- Compare the query with and without `c.tenantId = @t` in the text.

**2. Production architectural fix**

1. **Today: fix the query.**
   - Put `c.tenantId = @t` in the WHERE clause.
   - Index `courseId`, and add a composite index such as (`courseId` ASC, `startedAt` DESC) for the report's sort.
   - Project only the columns the report shows.
   - Page with continuation tokens instead of loading everything at once.
2. **Durable fix for a row-level report: a global secondary index (GSI).**
   - GSIs went GA in June 2026. A GSI is a read-only container that the service keeps in sync from the change feed, with its own partition key.
   - Key it `/tenantId`, `/courseId`, `/id`. Learn recommends hierarchical keys ending in `id` for GSIs, so a huge course never meets the 20 GB cap.
   - "Sessions for course C in tenant T" then becomes a prefix query on a few partitions.
   - Costs, per Learn:
     - Continuous backup is required.
     - The GSI container must use autoscale.
     - The definition can't have a WHERE clause and can't be changed later.
     - It is eventually consistent.
     - Replaces and deletes on the source cost 50–100% more RU. Sessions are updated as learners progress, so price that in.
   - Alert on **Global Secondary Index Propagation Latency in Seconds**.
3. **Durable fix if the report is really aggregates** (completions, minutes and scores per course per day): a change feed projector that maintains one summary document per tenant, course and day. Then a 12-month report reads 365 small documents (illustrative). That is far cheaper than a GSI that copies every session.
4. **Guardrail.** Add a query-review gate. Every query on a hierarchical container must state which prefix it routes on, and a CI test asserts its RU charge on a big-tenant fixture stays within budget.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Query and index fixes | Free, same day | Still bounded by the tenant's partition count |
| GSI by tenant and course | Row-level report becomes targeted; no projector code | Storage, autoscale RU, write surcharge, sync lag |
| Summary projector | Cheapest reads, tiny documents | Code to own: idempotency, replays, backfill |
| Different primary key | Could route course queries | Breaks the user-session access that justified the key |

#### Follow-up question and quick answer

> **Follow-up:** Why not just make `courseId` the second level of the key?
>
> **Quick answer:** Then "my sessions" for a learner becomes the middle-of-path query that fans out. The primary key should serve the hottest interactive path. Secondary paths belong in a GSI or projection, not in a key that tries to satisfy everyone.

> 🔗 **Go deeper:** [Cross-partition fan-out in detail](#db-cosmos-partitioning/h-cross-partition-fan-out-in-detail) · [Materialised views with the change feed](#db-cosmos-modeling/h-materialised-views-with-the-change-feed) · [Prove a query uses the index](#db-cosmos-modeling/h-9-prove-a-query-uses-the-index)

### Q655. Choosing keys for account, shipment and depot lookups

> **Scenario.** A logistics carrier is designing a shipment-tracking container for 800 shipper accounts, a few of them huge, looked up by account, by shipment and by depot. Compare a hierarchical key of account then shipment, a synthetic key, and `/shipmentId` with a lookup container. Which do you choose, and what does each cost?

#### Architectural answer

**1. Root cause / core challenge**

There are three access paths, and only one of them can be the partition key. The design question is which path pays for the other two. Start from the workload:

- **Shipment:** the public tracking page, by tracking number. This is the highest volume and has no login, so no account is known.
- **Account:** shipper portals and invoicing, scoped to one account.
- **Depot:** operations dashboards, "what is at depot D now".
- **Writes:** scan events, append-only and heavy at peak.

Two documented facts drive the decision:

- A point read of a 1 KB item costs 1 RU. Anything that can't supply the full partition key becomes a query.
- With hierarchical keys, Learn says documents sharing a first-level key are kept on one physical partition until it passes 50 GB. It recommends that the first level have "at least thousands" of distinct values for write-heavy work. Here 800 skewed accounts misses that bar. A huge account's scans would start on one physical partition, at 10,000 RU/s.

How to prove it before choosing: replay a day of production-shaped traffic against each candidate design and compare RU per operation and per-partition normalised RU.

**2. Production architectural fix**

Compare the three designs.

1. **Hierarchical `/accountId`, `/shipmentId`.**
   - Account queries are prefix-routed.
   - A tracking lookup needs the account, so the public page fans out unless the tracking number encodes it.
   - Depot queries fan out.
   - Peak ingestion for a huge account concentrates until splits catch up. Learn says splits can take 4–6 hours.
2. **Synthetic `accountId-shipmentId`.**
   - Write spread is as good as `/shipmentId`.
   - Point reads need both values.
   - Every account query fans out, because you can't list the key values in advance.
   - It beats hierarchical keys only where the SDK or connector lacks hierarchical support.
3. **`/shipmentId` with lookup containers.**
   - Every shipment is its own logical partition. Writes spread perfectly, and a shipment's scans can commit together in a transactional batch.
   - Tracking is a 1 RU-class point read.
   - Account and depot use **global secondary indexes** (GA since June 2026), synced by the service.

**Choose option 3.** The hottest path gets the cheapest operation, the skewed accounts can't create hot partitions, and depot needs a secondary path under every option anyway.

- **GSI `shipments-by-account`:** key `/accountId`, `/id`. The final `id` level, as Learn recommends for GSIs, lets a huge account exceed 20 GB. Portal queries are prefix-routed.
- **GSI `shipments-by-depot`:** key `/depotId`, `/id`. Project only status, ETA and depot. Each scan updates `currentDepotId`, and the GSI moves the item.

Learn's cost list:

- Continuous backup is required.
- GSIs must use autoscale.
- The definition is immutable and allows no WHERE clause.
- GSIs are eventually consistent; alert on propagation latency.
- Replaces and deletes on the source cost 50–100% more RU, while creates don't. So model scans as *new* event documents, and keep the shipment summary's updates few.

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

Shape only: combining hierarchical keys with this definition is inferred from Learn's GSI guidance, so check the current docs.

The guardrail: a depot dashboard that needs second-fresh data reads the source for the few shipments it acts on, and the GSI for the list.

**3. Key trade-offs**

| Design | Shipment lookup | Account lookup | Depot lookup | Main cost |
|---|---|---|---|---|
| Hierarchical account then shipment | Point read only if account known, else fan-out | Prefix-routed | Fan-out | Low first-level cardinality; whale co-location |
| Synthetic | Needs both values | Fan-out | Fan-out | Worst of both, except SDK reach |
| `/shipmentId` plus GSIs | 1 RU-class point read | GSI, prefix-routed | GSI | Two copies, autoscale RU, update surcharge, sync lag |

#### Follow-up question and quick answer

> **Follow-up:** Invoicing must count every shipment for an account exactly, at month-end. Is an eventually consistent GSI acceptable?
>
> **Quick answer:** Use the GSI for browsing, not for billing. Run invoicing from a change-feed-built ledger or the analytical copy after a cut-off. Reconcile counts against the source with a bounded query run off-peak.

> 🔗 **Go deeper:** [Partition key design: the three tests](#db-cosmos-partitioning/h-partition-key-design-the-three-tests) · [Materialised views with the change feed](#db-cosmos-modeling/h-materialised-views-with-the-change-feed) · [Azure Cosmos DB: logical and physical partitions](#sd-replication-sharding/h-azure-cosmos-db-logical-and-physical-partitions)

### Q656. Orders keyed by ID fan out for every customer

> **Scenario.** An online grocer partitioned orders by `/id` for cheap point reads. Now "my recent orders" costs 900 RU and 1.4 s, fanning out to every physical partition, and worsens with each split. What is the design flaw, and do you fix it with the now-GA change partition key feature or your own change-feed migration?

#### Architectural answer

**1. Root cause / core challenge**

`/id` passes the write test perfectly: every order gets its own logical partition, so writes spread evenly and a point read by ID and key costs about 1 RU. It fails the read test. The hottest page asks "orders WHERE customerId = X", and customerId is not the key.

Learn is explicit about what happens next. Each physical partition has its own index, and "there's no default global index". A query without a partition key filter runs once per physical partition, and you pay a minimum of about 2.5 RU for each partition's index you check, even where nothing matches. The cost therefore grows with the partition count, not with the customer's order count. With, say, 300 physical partitions (illustrative), the floor alone is about 750 RU before a single order is read. Each split, from data growth or a throughput increase, adds partitions and so adds RU to every page view. Parallel fan-out hides only part of the latency.

How to prove it:

- The SDK diagnostics show one request per partition key range.
- **Insights > Throughput** counts the distinct PartitionKeyRangeIds.

**2. Production architectural fix**

1. **Choose the key from the access patterns.** "My orders" dominates and no grocery customer nears 20 GB, so use `/customerId`. Use hierarchical `/customerId` then `/id` only for huge business accounts.
2. **Default route: the GA change partition key feature.** Microsoft announced it GA in June 2026. It is a straight re-key with no data transformation, so it fits.
   - It works through Data Explorer, **Scale & Settings > Partition Keys > Change**, which creates or selects a destination container and runs a container copy job.
   - **Online mode** needs continuous backup and the "all versions and deletes" change feed on the source account. Learn adds a 50–100% RU surcharge on replace and delete while that is on. Creates are not affected.
   - The copy runs on provisioned RU/s. Learn suggests destination throughput of at least twice the source's.
   - **Cutover:** when the processed count nears the total, stop writes briefly, select **Complete**, then point the app at the new container. Blue/green the read path.
   - **Limits:** under 1,000,000 RU/s and under 4 TB (larger needs support), listed regions only, and not on accounts with partition merge enabled.
3. **Choose your own change-feed migration** when you need what the tool doesn't do:
   - transforming documents, such as backfilling a missing customerId;
   - a rollback path through dual reads;
   - more than 4 TB, an unsupported region, or merge enabled.
   Latest version mode does not deliver deletes, so use soft deletes with TTL, or the all versions and deletes mode. Make the projector idempotent by upserting on `id`, and track lag with the estimator.
4. **No cutover at all?** A global secondary index (GA since June 2026, formerly materialized views) keeps `/id` on the source and maintains a read-only copy partitioned by `/customerId`, replacing a hand-built change-feed view. It needs continuous backup and an autoscale index container, and carries the same replace and delete surcharge. Its definition allows no WHERE clause and can't be changed later, and it is eventually consistent, so show a just-placed order from the session.
5. **Keep ID-only lookups working.** Put customerId in the order reference, or keep a small order-to-customer lookup for callbacks that carry only an order ID.

```csharp
// After re-keying: one partition, one index lookup (shape only — check the current docs)
var q = new QueryDefinition(
    "SELECT TOP 20 c.id, c.orderDate, c.total FROM c " +
    "WHERE c.customerId = @cid ORDER BY c.orderDate DESC")
    .WithParameter("@cid", customerId);

using FeedIterator<OrderSummary> it = orders.GetItemQueryIterator<OrderSummary>(q,
    requestOptions: new QueryRequestOptions { PartitionKey = new PartitionKey(customerId) });
```

6. **Guardrail:** a design review rejects any container whose top three queries lack the partition key.

**3. Key trade-offs**

| Route | Gain | Cost |
|---|---|---|
| Change partition key (online) | Managed, minimal code, near-zero downtime | Brief write stop at Complete; replace and delete surcharge while the copy runs; size and region limits |
| Own change-feed migration | Transform, dual-read and rollback | You build and operate it; deletes need care |
| Global secondary index | No cutover; keeps ID point reads | Second copy's storage and RU; eventual consistency |

#### Follow-up question and quick answer

> **Follow-up:** Why not add `customerId IN (...)` filters or a bigger `MaxConcurrency` and keep `/id`?
>
> **Quick answer:** Neither changes the physics. Without the partition key in the filter, every partition's index is still checked at the per-partition floor, and more concurrency only buys latency with the same RU.

> 🔗 **Go deeper:** [Changing a partition key](#db-cosmos-partitioning/h-changing-a-partition-key) · [Cross-partition fan-out in detail](#db-cosmos-partitioning/h-cross-partition-fan-out-in-detail) · [Q213. Cosmos DB outbox that never sees deletes](#sa-m05/h-q213-cosmos-db-outbox-that-never-sees-deletes)

### Q657. Black Friday scale-up fragments throughput

> **Scenario.** A fashion retailer raised a container from 40,000 to 400,000 RU/s for Black Friday, then scaled it back to 40,000 in December. Since then, ordinary weekday traffic throttles on several partitions although total consumption looks unchanged. What did the scale-up permanently change, and how do you recover?

#### Architectural answer

**1. Root cause / core challenge**

RU/s are not a pool. Cosmos DB divides provisioned throughput **evenly across physical partitions**, and each physical partition serves at most 10,000 RU/s.

1. **Scaling up split the partitions.** Going beyond `partitions × 10,000` triggers an asynchronous scale-up, which Learn says typically takes 4–6 hours. The service splits partitions until there are `ROUNDUP(400,000 / 10,000) = 40` of them.
2. **Scaling down did not merge them.** Learn says a scale-down is instant and that "RUs per physical partition are reduced". The 40 partitions stay.
3. **Each partition now gets a sliver.** Before Black Friday the container had at least 4 partitions, say 4 × 10,000 RU/s (illustrative). Now it has 40 × 1,000 RU/s.

Weekday traffic was never perfectly even. A partition whose key range carries 2,500 RU/s at lunchtime used to sit at 25% of its share. Now it sits at 250% and throttles, while the container-level total looks the same as in November.

```mermaid
flowchart LR
  A["November<br/>4 partitions x 10,000 RU/s"] --> B["Black Friday<br/>400,000 RU/s"]
  B --> C["Async split<br/>to 40 partitions"]
  C --> D["December<br/>40,000 RU/s"]
  D --> E["40 x 1,000 RU/s<br/>per partition"]
  E --> F["Busy key ranges<br/>exceed 1,000, so 429s"]
```

How to prove it:

- **Metrics > Physical Partition Throughput**, split by PhysicalPartitionId, shows 1,000 RU/s each.
- **Normalized RU Consumption** by PartitionKeyRangeId shows a few ranges at 100% and the rest low.
- The Activity Log shows the scale operations.
- `CDBPartitionKeyRUConsumption` confirms that the load is spread over many keys, not one hot key.

**2. Production architectural fix**

1. **Today: instant headroom.** Any value up to `40 × 10,000 = 400,000` RU/s is now an instant scale-up, because no split is needed. Raising to 80,000 gives 2,000 RU/s per partition at once. Use `instantMaximumThroughput` to confirm. It costs money, so treat it as a bridge.
2. **Cheaper bridges:**
   - **Burst capacity.** Partitions now hold under 3,000 RU/s, so they qualify: each can bank up to 5 minutes of idle capacity and spend it at up to 3,000 RU/s. Learn says it is not guaranteed and recommends evaluating merge first.
   - **Redistribute throughput across partitions (preview).** Give the hot ranges more and the cold ranges less for the same total. The throughput policy then becomes "Custom", and container-level throughput changes are blocked until you reset it to "Equal". Use it only when the hot ranges are predictable.
3. **Durable fix: partition merge (preview).**
   - The container meets Learn's first test: 1,000 RU/s per partition is at most 5,000. Check the second: average storage per partition under 20 GB.
   - Set RU/s to the steady state first, run `Invoke-AzCosmosDBSqlContainerMerge -WhatIf`, then merge. Allow 5–6 hours. Don't change settings while it runs.
   - **Eligibility blockers:** point-in-time restore (continuous backup), customer-managed keys, multi-region writes, per-partition automatic failover and vector indexing.
   - **Client requirements:** once merge is enabled, only supported SDKs (.NET at least 3.27.0) are accepted, so ADF and the Functions extension 3.x and earlier are blocked.
   - **After the merge,** change feed reads from a start time no longer work.
4. **If merge is ineligible** (a retailer usually keeps PITR), rebuild the layout. Use a container copy or the change partition key job into a fresh container created at 40,000 RU/s, then cut over. The copy needs merge off, which it already is.
5. **Guardrails:**
   - Any scale beyond `instantMaximumThroughput` needs sign-off as a one-way door.
   - Before scaling for an event, check whether the 429s come from a hot logical key. More RU/s never fixes that.
   - Alert on per-partition throughput, not only on the total.

```bash
# Shape only — check the current docs (preview commands)
az cosmosdb sql container retrieve-partition-throughput -g rg -a acct -d shop -n catalog --all-partitions
az cosmosdb sql container merge -g rg -a acct -d shop -n catalog
```

**3. Key trade-offs**

- **Temporary scale-up:** instant and safe, but you pay for capacity you only need on a few partitions.
- **Redistribution:** free, but a manual, preview, policy-locking tool that goes stale as traffic shifts.
- **Merge:** permanent and cheap, but preview, with an account-wide SDK gate and a backup constraint that many production accounts fail.
- **Copy to a fresh container:** works everywhere, but costs a migration and a cutover.

#### Follow-up question and quick answer

> **Follow-up:** Would autoscale with a 400,000 maximum have avoided this?
>
> **Quick answer:** No. Raising the autoscale maximum past the current layout splits partitions just the same, and lowering it later leaves the 40 partitions in place. Autoscale also raises the minimum maximum you can set later (highest maximum ever divided by 10, so 40,000 here). Size the peak to need, not to fear.

> 🔗 **Go deeper:** [Physical partitions](#db-cosmos-partitioning/h-physical-partitions) · [Burst capacity](#db-cosmos-partitioning/h-burst-capacity) · [Throughput operations with az](#db-cosmos-partitioning/h-10-throughput-operations-with-az)

### Q658. One votes document throttles a live quiz

> **Scenario.** A live TV quiz app keeps one "votes" document per question and increments it from 3,000 clients a second. The team sees 429s on one partition and a climbing rate of 412 precondition failures from optimistic concurrency. Why does adding RU/s not help, and how do you count votes at this rate?

#### Architectural answer

**1. Root cause / core challenge**

There are two ceilings, and both sit on one document.

1. **The throughput ceiling.** A document lives in one logical partition, which lives on one physical partition. Learn caps a partition, logical or physical, at 10,000 RU/s. Say each counter write costs 10 RU (illustrative). Then 3,000 writes a second need 30,000 RU/s on one key, three times what any single partition can ever serve. Extra container RU/s go to *other* partitions. Splitting doesn't help either, because one logical key never splits.
2. **The contention ceiling.** Each client reads the document, increments locally and replaces it with If-Match on the ETag. At 3,000 writers a second, almost every replace races against another and gets a 412. Every loser reads and replaces again.
   - Learn notes that failed requests such as 412s still consume RUs.
   - So the retries burn the partition's budget, which causes more 429s, which lengthen the race window, which causes more 412s. That is a feedback loop.

How to prove it:

- **Normalized RU Consumption** by PartitionKeyRangeId shows one range at 100%.
- `CDBPartitionKeyRUConsumption` puts nearly all of its RU on one key: the question.
- **Total Requests** split by StatusCode shows 412 and 429 rising together.

**2. Production architectural fix**

1. **Stop the bleeding.** Switch the increment to Patch with the `incr` operation and no If-Match condition. The increment is applied server-side, so clients no longer lose read-modify-write races and the 412 storm ends. That leaves the 10,000 RU/s ceiling. Learn's Patch FAQ says not to expect a significant RU reduction, and every increment still rewrites that one item.
2. **Shard the counter across logical partitions.**
   - Keep N counter documents per question, with a synthetic key such as `q42-07`.
   - Shards that share one logical key share its 10,000 RU/s, so they must be separate keys.
   - With 64 shards, each takes about 47 writes a second (3,000 / 64). The container's RU/s then spread over enough physical partitions.
   - To read, use `ReadManyItemsAsync` over the 64 IDs and sum them. Cache the total for a second rather than letting 3,000 clients read it.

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

3. **At broadcast scale, don't count in the database at all.**
   - Clients send votes to Event Hubs, which partitions them by question and absorbs the spike.
   - A Functions or Stream Analytics aggregator counts in memory and writes one tally document per question each second. That is 1 write a second instead of 3,000.
   - Results come from a cache or edge endpoint, so the read fan-out never touches Cosmos DB.
4. **One vote per viewer.** If the rules require it, store each vote as its own item with `id = viewerId` under a sharded key, for example `q42-` plus hash(viewerId) mod 64. A duplicate create returns 409, and the change feed or the stream job does the counting. Raw votes then also serve audit and dispute.
5. **Guardrails:**
   - Load-test the opening ten seconds of a question.
   - Alert on per-partition Normalized RU and on 412s.
   - Ban read-modify-write on any document that more than a few writers touch.

**3. Key trade-offs**

| Option | Throughput ceiling | Read cost | Complexity |
|---|---|---|---|
| Patch `incr`, one document | 10,000 RU/s total | 1 point read | Lowest; still capped |
| 64 sharded counters | About 64 × that, if partitions allow | ReadMany of 64 | Shard count fixed per question |
| Event Hubs plus aggregator | Hub throughput units, not RU | Cached tally | New pipeline; totals up to about 1 s stale |
| Vote-per-item plus change feed | Spreads like any well-keyed write | Projection | Most storage; best for dedupe and audit |

#### Follow-up question and quick answer

> **Follow-up:** Why not a stored procedure, which runs transactionally inside the partition?
>
> **Quick answer:** It is still bound to one logical partition, so it shares the same 10,000 RU/s. Learn also documents a 429 (`TXN_WAIT_FOR_TRANSACTION_END`) when concurrent transactions hit the same key, because only one runs at a time. It serialises the problem instead of removing it.

> 🔗 **Go deeper:** [A calculated synthetic key for write-hot values](#db-cosmos-partitioning/h-5-a-calculated-synthetic-key-for-write-hot-values) · [ETag replace and conditional patch](#db-concurrency/h-10-cosmos-db-etag-replace-and-conditional-patch) · [Q510. Shared-key flush wipes every leaderboard](#sa-m11/h-q510-shared-key-flush-wipes-every-leaderboard)

### Q659. Email partition keys leak into Log Analytics

> **Scenario.** A UK insurer used customers' email addresses as its Azure Cosmos DB partition key. A privacy review finds those addresses copied into Log Analytics by partition-key diagnostics and quoted in throttling alerts. What is the exposure, and how do you re-key and clean up without breaking the policy-lookup API?

#### Architectural answer

**1. Root cause / core challenge**

A partition key is not just a routing hint. The platform treats it as an operational identifier and logs it.

- **CDBPartitionKeyRUConsumption** logs the `PartitionKey` value for RU-consuming operations, per region and physical partition.
- **CDBPartitionKeyStatistics** logs the outlier keys by storage, as `PartitionKey` and `SizeKb`.
- **Alert rules** that project the hot key into the alert payload copied it onward: into emails, chat channels and tickets.
- By contrast, `CDBQueryRuntimeStatistics` obfuscates query text and parameters by default.

**The exposure.** Directly identifying personal data now sits in a store with a different purpose, a different audience (operators and SREs, perhaps a SIEM), a different retention period, and possibly mirroring into a Sentinel data lake. Under UK GDPR that raises purpose-limitation, minimisation and storage-limitation questions. Whether it is a reportable breach is a decision for the DPO, not this design.

How to prove the scope:

```kusto
union CDBPartitionKeyRUConsumption, CDBPartitionKeyStatistics
| where TimeGenerated > ago(730d)
| where PartitionKey has "@"
| summarize rows = count(), first = min(TimeGenerated), last = max(TimeGenerated)
    by Type, CollectionName
```

Also inventory the alert rules, action groups and ticket systems that received the alert text.

**2. Production architectural fix**

1. **Contain (day 0).**
   - Add a workspace data collection transformation on both tables. Learn lists DCR transformation support for each. Use `source | project-away PartitionKey` until the re-key lands.
   - Rewrite the alert queries to report `PartitionKeyRangeId` and counts, never key values.
   - Restrict table-level read access to the two tables, and shorten their retention.
2. **Re-key to a surrogate.**
   - Give every customer a random `customerId` (a GUID, not a hash of the email). Partition policies by `/customerId`.
   - Hashing the email is pseudonymisation, not anonymisation, and plain hashes of emails can be reversed by dictionary attack.
3. **Keep the API contract.** The policy-lookup API still accepts an email. It resolves the email through a small lookup container keyed by an HMAC of the normalised email, with the pepper held in Key Vault. That item holds the customerId. The email itself is a property, never a key, so it never reaches partition-key logs.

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

4. **Migrate.**
   - The tool copies items as they are, so first backfill `customerId` into every source item with low-priority bulk patches.
   - Then run the change partition key or container copy job in online mode. It needs continuous backup and the all versions and deletes mode. Expect a 50–100% surcharge on replace and delete during the copy.
   - Use your own change-feed migration instead if you would rather transform in flight.
   - Dual-read behind a feature flag, cut over, then delete the old container. Its continuous-backup history ages out with the retention window.
5. **Clean up the logs.**
   - Use Log Analytics' Delete Data API, or the Purge API for GDPR-driven removal. Purge is limited to 50 requests an hour (batch the identities with `in`), has a 30-day completion SLA and needs the Data Purger role. Neither works on Basic or Auxiliary tables, and purging does not remove copies mirrored to a Sentinel data lake.
   - Then chase the alert copies in email, chat and ticketing.
6. **Guardrails:**
   - A design rule says no personal data in partition keys, IDs or resource names.
   - A scheduled query pages if `PartitionKey has "@"` ever reappears.

**3. Key trade-offs**

- **Dropping `PartitionKey` at ingestion:** it ends the leak instantly, but blinds hot-key diagnosis until the keys are surrogates.
- **Surrogate keys plus a lookup:** this adds a point read (about 1 RU) and a pepper to rotate, but removes personal data from every key-shaped log.
- **Purge:** it is thorough but slow and rate-limited. The Delete Data API is faster but not intended as the GDPR path.
- **Not legal advice:** the DPO and counsel decide on notification and DPIA updates.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep email as the key and just encrypt it with Always Encrypted for Cosmos DB?
>
> **Quick answer:** Even if your SDK version supports encrypting the key path, deterministic encryption makes the logged value a stable pseudonym. Rotating keys then becomes a re-key project. You would also lose a key that changes whenever a customer updates their email. A random surrogate solves both problems.

> 🔗 **Go deeper:** [Diagnostic logs to resource-specific tables](#db-cosmos-partitioning/h-7-diagnostic-logs-send-them-to-resource-specific-tables) · [Personal data in telemetry](#sre-interview-tier3/h-q42-eu-and-uk-regulators-and-your-own-dpo-care-about-personal-data-in-telemetry-design-for-data-residency-and-privacy-in-pulsepay-s-observability) · [Q450. Resumable and provable GDPR erasure across stores](#sa-m09/h-q450-resumable-and-provable-gdpr-erasure-across-stores)

## Throughput, RU/s and capacity models (Q660–Q667)

### Q660. Metadata throttling after every AKS deployment

> **Scenario.** A payments gateway on AKS gets bursts of 429s from Azure Cosmos DB while normalised RU consumption never exceeds 30%, and the errors cluster right after each deployment and pod scale-out. Which throttle is it hitting if not RU/s, what in the start-up code causes it, and how do you prove it?

#### Architectural answer

**1. Root cause / core challenge**

It is the **metadata (control-plane) throttle**, not the data-plane RU budget. Learn lists a separate 429 for "a high rate of metadata requests", meaning reads, creates and lists of databases and containers, and offer queries.

- These requests consume a system-reserved budget on the account's primary partition. Learn's limits table puts it at 240 RU/s per account, and that budget **can't be increased**.
- There are also per-account request limits over 5-minute windows: 500 Get or List database and container calls, 500 creates and 500 List or Get Keys.
- So Normalized RU stays at 30% while metadata calls fail.

The start-up code multiplies metadata calls by the number of pods. Typical culprits:

- `CosmosClient` registered as scoped or transient, or created per handler. Every new client fetches account, database, container and partition metadata. Learn's 429 guide calls this out by name.
- `CreateDatabaseIfNotExistsAsync` or `CreateContainerIfNotExistsAsync` at every start.
- Readiness probes that call `ReadContainerAsync`.
- Pods fetching account keys through ARM `listKeys` at boot.

For example (illustrative), 60 pods with a probe every 10 seconds make 1,800 container reads per 5 minutes, already over the 500 limit before any request is served.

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

- **Insights > System > Metadata Requests By Status Code** shows 429s that line up with rollout times. The **Metadata Requests** metric, split by StatusCode at 5-minute grain, gives the same view and can drive an alert.
- The exception message says metadata requests, not "Request rate is large". The CosmosDiagnostics string shows database or collection reads, not item operations.
- **Total Requests** for data operations shows no matching 429s.
- The Activity Log shows bursts of listKeys actions during deployments.
- Count `CosmosClient` constructions with a log line in the factory. Then scale a staging deployment from 10 to 60 pods and watch the metadata 429s reproduce.

**2. Production architectural fix**

1. **One client per process**, created once with `CreateAndInitializeAsync`. It warms caches and connections for the named containers before the first request, so each pod pays the metadata cost exactly once.
2. **Provision schema in the pipeline.** Databases, containers and indexing policy go in Bicep. Remove every `CreateIfNotExists` and `Read*Async` from start-up and from request paths. Learn says these "should be performed infrequently". Cache names from configuration.
3. **Use cheap probes.** Make readiness true once initialisation has finished. Liveness should not touch Cosmos DB at all. If a dependency check is required, use a point read of a known item, which is a data-plane call.
4. **Drop keys.** Use workload identity with data-plane RBAC (a `TokenCredential`), then set `disableLocalAuth`. There are no `listKeys` calls to throttle and no keys to leak.
5. **Smooth the rollout.** A modest `maxSurge`, plus HPA scale-up policies, stop 60 pods starting in the same second. Wrap any unavoidable metadata call in jittered backoff.
6. **Guardrails:**
   - Alert on Metadata Requests with StatusCode 429.
   - Add an architecture test that fails the build if `CosmosClient` is registered other than as a singleton.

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

- **Warm-up at start:** pods take a little longer to become ready, but the first payment no longer pays cold-cache latency.
- **Schema in infrastructure as code:** new containers need a pipeline run rather than self-provisioning code, which is a small loss of agility for predictable starts.
- **Entra-only access:** removes `listKeys` and key rotation, but adds role-assignment management and needs every tool and connector to support Entra ID.
- **Slower rollouts:** a conservative surge lengthens deployments, and that is acceptable for a payments path.

#### Follow-up question and quick answer

> **Follow-up:** Would raising the container's RU/s or enabling burst capacity have masked this?
>
> **Quick answer:** No. Learn says the metadata budget is system-reserved, and raising provisioned RU/s "has no effect". Burst capacity also applies only to data-partition throughput. Only fewer metadata calls fix it.

> 🔗 **Go deeper:** [The client: one per process, direct mode, preferred regions](#db-cosmos-partitioning/h-2-the-client-one-per-process-direct-mode-preferred-regions) · [Q465. HttpClient per call exhausts sockets on AKS](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks)

### Q661. Serverless, autoscale or standard for a permits service

> **Scenario.** A public-sector permits service handles 2,000 requests an hour on weekdays, almost none at night, and a predictable 20-fold spike on two deadline days a year. Do you choose serverless, autoscale or standard provisioned throughput for Azure Cosmos DB, and what are the cost and throttling risks of each?

#### Architectural answer

**1. Root cause / core challenge**

This is a small, spiky workload; the real question is what each model bills for when nobody is using it. Size it first at an illustrative 10 RU per request (measure it from the `x-ms-request-charge` header):

- **Normal weekday:** 2,000 ÷ 3,600 ≈ 0.6 requests a second, so about 6 RU/s on average. Allow a 10-fold peak inside the hour, and that is about 60 RU/s.
- **Deadline day:** 20 × 2,000 = 40,000 an hour, which is about 11 requests a second, or 110 RU/s on average and roughly 1,100 RU/s at peak.
- **Monthly use:** assume ten busy hours on each of 22 weekdays. That is 2,000 × 220 × 10 RU ≈ 4.4 million RU a month.

Now the three models:

- **Serverless.** Learn positions it for intermittent traffic whose average is under 10% of its peak. You pay only for consumed RUs, and each physical partition serves up to 5,000 RU/s, far above 1,100. But it runs in **one region only** and can never add another, write latency has an SLO rather than an SLA, and Learn gives "no assurances of predictable throughput or latency".
- **Autoscale.** Throughput scales between 0.1 × Tmax and Tmax. Each hour bills the highest value it reached, at 1.5 times the manual rate per RU/s, with a floor of 0.1 × Tmax. The smallest Tmax is 1,000, which scales between 100 and 1,000 RU/s.
- **Standard (manual).** The minimum is 400 RU/s, billed every hour whether used or not. Anything above the provisioned figure gets a 429.

How to decide: Learn's own worked example finds serverless cheaper than 500 RU/s of provisioned throughput at 20 million RU a month. This workload uses about a quarter of that.

**2. Production architectural fix**

1. **Settle the requirements before the cost.** If the service needs a DR region or a throughput and latency SLA, as public-sector contracts often do, serverless is out: the account cannot grow a second region, and converting to provisioned later is one-way.
2. **If one region and an SLO are acceptable: choose serverless.**
   - Alert on **Request Units consumed**, so a runaway query or scraping bot shows up as a cost event, not on next month's bill.
   - Point-read by `id` and partition key to keep RU per request low.
3. **If an SLA or a second region is required: choose autoscale, not standard.**
   - Tmax 1,000 for normal days: a 100 RU/s floor per region, and 60 RU/s peaks never throttle.
   - For deadlines, keep Tmax at 2,000 all year, or raise it only for the window (below).
   - Keep dynamic scaling on (default for accounts created after 25 September 2024) so an idle DR region scales down.
4. **Why not standard?** 400 RU/s covers a normal day, but a deadline peak of about 1,100 RU/s throttles unless someone scales in time. Learn's rule is that manual wins only when you use the full figure for at least 66% of hours; this workload idles all night.
5. **Script the deadline change.** The client SDK can change Tmax on an existing autoscale container. Raising it within partitions × 10,000 RU/s is instant. Lowering it is floored at `MAX(1,000, highest Tmax ever / 10, storage in GB × 10)`, which after a 2,000 peak is still 1,000, so the change is safe to undo.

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

| Model | Idle-hour cost | Throttling risk | Choose when |
|---|---|---|---|
| Serverless | Consumed RUs only | Ceiling of 5,000 RU/s per partition; no throughput SLA | One region, and an SLO is enough |
| Autoscale | 0.1 × Tmax every hour, at 1.5× the rate | Only above Tmax or on a hot partition | SLA or DR needed, spiky traffic |
| Standard | Full RU/s every hour | Any minute above the set figure | Steady use above 66% |

#### Follow-up question and quick answer

> **Follow-up:** Finance asks for a fixed annual figure. Does that rule out serverless?
>
> **Quick answer:** Not by itself. Serverless gives a variable bill, so cap the risk instead: a consumption alert, an RU-per-request budget in CI, and a stated plan to convert to provisioned throughput if monthly use passes the crossover point. If the figure must be fixed by contract, choose autoscale. Its worst case is Tmax every hour, which is known in advance.

> 🔗 **Go deeper:** [Throughput modes: manual, autoscale and serverless](#db-cosmos-partitioning/h-throughput-modes-manual-autoscale-and-serverless) · [Throughput operations with az](#db-cosmos-partitioning/h-10-throughput-operations-with-az)

### Q662. Leaving serverless after a viral weekend

> **Scenario.** A gaming start-up launched on serverless Azure Cosmos DB to keep costs near zero. A viral weekend pushed traffic up 50-fold, and the leaderboard API throttled for hours with no burst capacity or priority-based execution to fall back on. What did serverless trade away, and how do you move off it safely?

#### Architectural answer

**1. Root cause / core challenge**

Serverless swaps a fixed bill for a ceiling you cannot raise.

- **The ceiling is set by data, not demand.** A serverless container starts at 5,000 RU/s, and each physical partition serves up to 5,000 RU/s. More capacity only comes from more partitions, and partitions only grow with data. A leaderboard container holds little data, so it almost certainly has one partition, and therefore a hard cap of 5,000 RU/s however much traffic arrives.
- **The usual fallbacks don't exist.** Learn lists serverless as unsupported for each of them:
  - burst capacity;
  - priority-based execution;
  - throughput buckets;
  - throughput redistribution;
  - partition merge.
- **There is no throughput or latency guarantee, and only one region.**

The surge made it worse: a "top 100" leaderboard is usually an ORDER BY query, far dearer than a point read, re-run on every player refresh.

How to prove it:

- **Normalized RU Consumption**, split by PartitionKeyRangeId, sits at 100% on a single range.
- The 429 message is "Request rate is large", not the metadata-request variant, so this is the RU/s budget and not a client-start-up problem.
- **Total Request Units** flatlines near 5,000 a second while request counts climb.

**2. Production architectural fix**

1. **Now: take the leaderboard off the database.**
   - Serve it from Azure Managed Redis (a sorted set) or an in-process cache with a 5–10 second TTL and single-flight refresh. One query per refresh window replaces thousands.
   - Return the last cached board, never an error, when Cosmos DB throttles.
2. **Rebuild the read model.** Use the change feed to maintain a precomputed leaderboard document, or a Redis sorted set, as scores land. The hot path then becomes a point read (about 1 RU for a 1 KB item) instead of a query.
3. **Convert the account in place.** Changing serverless to provisioned throughput has been GA since May 2025: in the portal, choose **Change capacity mode to provisioned throughput**. Know the rules first:
   - It is **irreversible**.
   - It has no SLA on duration, and no management operations can run while it is in progress.
   - The Cosmos DB team's GA post describes it as having no downtime.
   - Each container becomes **manual** throughput at partitions × 5,000. A one-partition leaderboard container therefore lands at 5,000 RU/s, exactly where it throttled. The conversion alone buys nothing.
4. **Then size it.**
   - Switch each container to autoscale (portal, CLI or PowerShell; not the client SDK).
   - Raise Tmax. Up to partitions × 10,000 RU/s is instant. Beyond that, the service splits partitions asynchronously, which typically takes 4–6 hours. So pre-scale before the next marketing push, not during it.
5. **Turn on the levers you lacked.**
   - Burst capacity helps only partitions below 3,000 RU/s.
   - Priority-based execution: tag background score writes as low priority.
   - Dynamic scaling, so idle partitions don't bill at the hot partition's level.
6. **Do it in a calm hour,** after a trial conversion of a non-production copy, as the GA post recommends. A deleted converted account restores as provisioned, whatever the backup's timestamp.

```bash
# After the capacity-mode change (portal) completes - shape only, check current docs
az cosmosdb sql container throughput migrate -g rg-game -a cosmos-game \
  -d game -n leaderboard -t autoscale
az cosmosdb sql container throughput update -g rg-game -a cosmos-game \
  -d game -n leaderboard --max-throughput 10000   # 1 partition x 10,000 = instant
az cosmosdb update -g rg-game -n cosmos-game --enable-priority-based-execution true
```

**3. Key trade-offs**

- **Cost floor:** provisioned bills at least 0.1 × Tmax every hour. Serverless bills zero on an idle day, and that is what the start-up gives up.
- **One-way door:** after conversion you cannot return to serverless, so the "near-zero" option is gone for that account. A new serverless account for dev and test keeps it there.
- **Cache staleness:** a 5–10 second-old leaderboard is fine for a game, but not for a prize payout. Settle payouts from the database.
- **Alternative:** stay on serverless and rely on the cache alone. That works only if every hot path stays far below 5,000 RU/s per partition. It is a bet against the next viral weekend.

#### Follow-up question and quick answer

> **Follow-up:** Why not just write a lot of filler data into the serverless container to force more partitions?
>
> **Quick answer:** It would add partitions in time, since capacity is partitions × 5,000 RU/s. But you pay for the storage, the splits happen on the service's schedule, and a single hot logical key still stops at 10,000 RU/s on one partition. It is a hack that buys an unpredictable ceiling. Converting to provisioned throughput buys a known one.

> 🔗 **Go deeper:** [Burst capacity](#db-cosmos-partitioning/h-burst-capacity) · [Putting the burst levers in order](#db-cosmos-partitioning/h-putting-the-burst-levers-in-order) · [Homepage stampede on a 1.8-second rebuild](#sa-m11/h-q517-homepage-stampede-on-a-1-8-second-rebuild)

### Q663. Dynamic autoscale per region and partition

> **Scenario.** A travel aggregator runs an autoscale container in three regions. Whenever one search partition in one region gets hot, every partition in every region scales to its maximum, and the monthly bill triples. What does dynamic scaling per region and per partition change, and what new risks does it bring?

#### Architectural answer

**1. Root cause / core challenge**

This is how classic autoscale is documented to work. Autoscale scales "based on the most active region and partition". Learn's autoscale page puts it this way: "Without dynamic scaling, the system scales all partitions uniformly based on the hottest partition". The setting applies in every region.

Worked example (illustrative): Tmax is 60,000 RU/s over 6 physical partitions, so each partition can reach 10,000.

- One hot search partition hits 100% in one region.
- All 6 × 3 = 18 partition-regions then bill at 10,000, so 180,000 RU/s for that hour.
- With per-partition scaling, the hot one bills 10,000, and the other 17, at about 20% utilisation, bill about 2,000 each. That totals about 44,000.

Since billing is the highest value reached in each hour, a single hot minute an hour is enough to triple the bill.

How to prove it:

- `az cosmosdb show` reports `enablePerRegionPerPartitionAutoscale: false`. Dynamic scaling is on by default only for accounts created after 25 September 2024, and this account is older.
- **Provisioned Throughput** tracks the hot partition's **Normalized RU Consumption** hour by hour, in all three regions.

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

1. **Enable dynamic scaling.** It is an account-level feature with zero downtime. It applies to every autoscale container and autoscale shared-throughput database in the account. Manual containers are unaffected.

   ```bash
   # Azure CLI 2.71.0 or later
   az cosmosdb update -g rg-travel -n cosmos-search --enable-prpp-autoscale true
   az cosmosdb show -g rg-travel -n cosmos-search --query enablePerRegionPerPartitionAutoscale
   ```

2. **Watch the right metric.**
   - **Autoscaled RU**, split by PhysicalPartitionId, shows each partition-region scaling independently.
   - **Provisioned Throughput** now means the sum, per hour, of the highest value each partition reached in each region. Update FinOps dashboards and any scaling scripts. Learn warns against scaling decisions based on `ReadThroughputAsync()` or Provisioned Throughput. Use Normalized RU Consumption.
3. **Fix the heat, not just the bill.** Find the hot key with `CDBPartitionKeyRUConsumption`. A search partition keyed by destination, at holiday peaks, is a key-design problem. Cache the hottest searches, or spread the key, for example with a hierarchical key or a synthetic suffix.
4. **Check the write topology.** For multi-region-write accounts, the autoscale rate per RU/s equals the manual rate, so autoscale is always the right choice there. For single-write accounts, autoscale costs 1.5 times the manual rate, so dynamic scaling is what makes the read regions affordable.

**3. Key trade-offs and new risks**

- **No extra headroom.** Each partition still tops out at Tmax ÷ partitions in every region, so a hot partition throttles exactly as before. Dynamic scaling cuts cost; it does not add capacity.
- **Harder forecasting.** The bill becomes a sum over 18 partition-regions that each move independently. Budget alerts need recalibrating.
- **Failover.** A DR region that has scaled down rises again automatically and instantly up to its share. Learn notes that its Normalized RU Consumption includes replicated writes, so a quiet region is never at zero. Load-test a failover anyway.
- **Masking.** Cheaper hot partitions remove the financial pressure that used to force the key redesign. Keep a 429-rate SLO per partition.
- **Blast radius.** It is account-wide, with no per-container opt-out, so check what it does to the other containers' bills too.

#### Follow-up question and quick answer

> **Follow-up:** Could you get the same saving by dropping Tmax instead?
>
> **Quick answer:** Only by throttling. Lowering Tmax shrinks every partition's ceiling, including the hot one's, so the search partition would return 429s sooner. You also can't go below `MAX(1,000, highest Tmax / 10, storage GB × 10)`. Dynamic scaling keeps the ceiling and removes the sympathetic scale-up.

> 🔗 **Go deeper:** [Metrics: Normalized RU Consumption per partition](#db-cosmos-partitioning/h-9-metrics-normalized-ru-consumption-per-partition) · [Cosmos DB: multi-region writes and conflict resolution](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution)

### Q664. Per-partition autoscale cannot borrow RU/s

> **Scenario.** A utilities billing firm enabled per-partition autoscale on a container with a 60,000 RU/s maximum spread over 12 physical partitions, expecting its hot month-end partition to borrow from idle ones. It still throttles at about 5,000 RU/s. Why, and what are the real options?

#### Architectural answer

**1. Root cause / core challenge**

Per-partition (dynamic) autoscale changes **billing and scale-down**. It does not change any partition's ceiling.

- Learn states that the Tmax of a container "is divided evenly across all physical partitions". The most a single partition can scale to is Tmax ÷ partitions, so 60,000 ÷ 12 = **5,000 RU/s**.
- Dynamic scaling lets each partition scale independently up to 5,000, presumably down towards 10% of that share (500). Idle partitions bill near their floor instead of following the hot one up. No partition can borrow another's unused share.

Three other levers don't help either:

- **Burst capacity** is only for partitions provisioned below 3,000 RU/s, and these have 5,000.
- **A split** gives each child half the keyspace. It does not create extra RU/s for one key.
- **A single hot logical key** is capped at 10,000 RU/s whatever you do.

Why 12 partitions for 60,000 RU/s, when 6 would do? Either storage is above about 300 GB (50 GB per partition), or someone once scaled higher. Check which, because it decides whether a merge is possible.

How to prove it:

- **PhysicalPartitionThroughput**, split by PhysicalPartitionId, shows 5,000 on each partition.
- One PartitionKeyRangeId is at 100% Normalized RU Consumption at month-end.
- `CDBPartitionKeyRUConsumption` shows whether a single key, such as the current billing cycle or a large industrial account, dominates that range.

**2. Production architectural fix**

1. **Now: pace the month-end job.** Run it with **low priority** and cap its share with a **throughput bucket** (for example 60% of the container), so customer reads survive. Spread the run across more hours if the deadline allows.
2. **Cheapest real fix: raise Tmax.**
   - Setting Tmax to 120,000 gives every partition 10,000. That is instant, because 12 × 10,000 already fits the current layout.
   - With dynamic scaling, idle partitions still bill near their own floor (presumably 10% of their new 10,000 share). Most of the extra cost is the hot partition's month-end hours, plus that higher floor.
   - Side effect: the lowest Tmax you can later return to rises to 12,000.
3. **Targeted fix: redistribute throughput (preview).** Give the hot partition 10,000 and the other 11 partitions about (60,000 − 10,000) ÷ 11 ≈ 4,545 each, so the total stays the same.
   - This needs the `cosmosdb-preview` CLI extension.
   - The policy then becomes **Custom**. Container-level throughput changes are blocked until you reset it with `--evenly-distribute`.
   - The hot range changes when the key changes, so script it per cycle.
   - Learn doesn't describe how it interacts with dynamic autoscale, so test that first.
4. **If storage is small: merge (preview).** Six partitions would give 10,000 each at the same Tmax. But merge excludes accounts using point-in-time restore, CMK or multi-region writes, and it blocks SDKs older than the supported versions. Billing data usually has continuous backup, so merge is often not an option.
5. **Durable fix: the key.** If one logical key takes over 10,000 RU/s, nothing above helps. Spread month-end writes with a hierarchical key (account, then billing period) or a synthetic suffix (`cycle-2026-11-07`), and fan reads out across the suffixes.

```bash
# Targeted redistribution (preview) - partition IDs from PhysicalPartitionThroughput
az extension add --name cosmosdb-preview
az cosmosdb sql container redistribute-partition-throughput -g rg-bill -a cosmos-bill \
  -d billing -n invoices --target-partition-info "0=4545 1=4545 ... 7=10000 ... 11=4545"
# After month-end
az cosmosdb sql container redistribute-partition-throughput -g rg-bill -a cosmos-bill \
  -d billing -n invoices --evenly-distribute
```

Pass the full map. Learn notes that if the new per-partition values don't add up to the current total, the container total changes to match. The partition IDs here are illustrative; this is shape only, so check the current docs.

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Raise Tmax to 120,000 | Instant, GA, simple | Higher floor and minimum Tmax |
| Redistribute | No added cost | Preview; Custom policy blocks normal scaling |
| Merge | More RU/s per partition | Preview; incompatible with PITR and CMK |
| Re-key | Removes the ceiling | Migration effort; reads must fan out |

#### Follow-up question and quick answer

> **Follow-up:** If you redistribute 20,000 RU/s to the hot partition, what happens?
>
> **Quick answer:** It first receives 10,000. The service then splits it and spreads the 20,000 across the two children, and the container total rises. If the heat is one logical key, the split doesn't help, because that key stays on one child at 10,000.

> 🔗 **Go deeper:** [Physical partitions](#db-cosmos-partitioning/h-physical-partitions) · [Synthetic partition keys](#db-cosmos-partitioning/h-synthetic-partition-keys) · [Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys)

### Q665. Priority-based execution for batch and balance reads

> **Scenario.** A retail bank's overnight interest-accrual batch and its mobile app's balance reads share one Azure Cosmos DB container. When the batch overran into the 7 am peak, customers saw 429s and blank balances. How would priority-based execution have changed this, how do you tag requests, and what does it not guarantee?

#### Architectural answer

**1. Root cause / core challenge**

The batch and the app shared one RU/s budget with no rules about who goes first.

- Bulk accrual writes are cheap per item but endless, and they push each physical partition to 100% Normalized RU Consumption.
- From 7 am, balance point reads queue for the same per-second budget, get 429s, and exhaust their retry budget. The app then shows a blank balance instead of a stale one.

Priority-based execution has been GA since November 2025. When requests exceed the provisioned RU/s, it throttles **low-priority** requests first. Here, the accrual writes would have taken most of the 429s while balance reads went through. The batch would then have run even later. That is the right trade for a bank's customers, but it moves the problem to the batch's deadline.

How to prove it:

- **Total Requests**, split by StatusCode, shows 429s.
- The same metric, split by OperationType, shows the reads failing while bulk upserts are running.
- The batch's own logs show the start time drifting later each night.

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

1. **Enable it on the account.** Use the Features blade or `az cosmosdb update --enable-priority-based-execution true` (CLI 2.81.0 or later). It is free, and it reserves no RU/s.
2. **Tag explicitly at the request or client boundary.** Untagged requests default to **High**, so the batch must be tagged Low. Use .NET SDK 3.38.0 or later.

   ```csharp
   // Batch writer: everything it sends is low priority
   var low = new ItemRequestOptions { PriorityLevel = PriorityLevel.Low };
   await container.UpsertItemAsync(accrual, new PartitionKey(accrual.AccountId), low);

   // Mobile API: explicit high, so a future default change can't demote it
   var high = new ItemRequestOptions { PriorityLevel = PriorityLevel.High };
   var balance = await container.ReadItemAsync<Balance>(id, new PartitionKey(id), high);
   ```

   Put the tag in a shared data-access wrapper, keyed by workload, rather than at scattered call sites.
3. **Add a hard cap as well as a preference.**
   - A **throughput bucket** caps the batch at, for example, 50% of the container. Set it in Data Explorer, then use `ItemRequestOptions.ThroughputBucket` or `WithThroughputBucket` on the batch's client (SDK 3.63.0 or later).
   - Buckets reserve nothing, but they stop the batch taking the whole budget even before there is any contention.
4. **Protect the deadline.**
   - Start the batch earlier.
   - Raise autoscale Tmax for the batch window.
   - Make the batch checkpoint and resume, so it can pause at 06:45 rather than race the peak (a bulkhead in time).
5. **Degrade, never blank.** On a 429 or a timeout, the app shows the last-known balance with an "as at" time from a cache.

**3. Key trade-offs: what it does not guarantee**

- **Best effort.** Learn says it "doesn't guarantee always throttling low priority requests", and there is no SLA.
- **No extra capacity.** If balance reads alone exceed a partition's RU/s, they still get 429s.
- **Consistency caveat.** Under **Strong** or **Bounded Staleness**, read prioritisation may not work, and low-priority writes can run regardless. A bank that chose Strong for balances must test this, or serve balances at Session consistency.
- **Other limits.** It is non-deterministic on shared-throughput databases, and not supported on serverless.
- **Retries still cost.** The SDK retries low-priority 429s under its normal retry policy. A tight retry loop adds load, so set the batch's retry options deliberately.

#### Follow-up question and quick answer

> **Follow-up:** Why not move the batch to its own container instead?
>
> **Quick answer:** The batch writes the same balance items the app reads, so a separate container breaks the single source of truth unless you add a merge step. Isolate by budget (bucket plus priority) and time (window and checkpoints). Split containers only when the workloads touch different data.

> 🔗 **Go deeper:** [Priority-based execution](#db-cosmos-partitioning/h-priority-based-execution) · [Priority: shoppers high, jobs low](#db-cosmos-partitioning/h-6-priority-shoppers-high-jobs-low) · [Bulkheads between PDF exports and dashboards](#sa-m05/h-q241-bulkheads-between-pdf-exports-and-dashboards)

### Q666. Low default priority throttles checkout first

> **Scenario.** A platform team made low priority the default in a shared data-access library. Now an online marketplace's checkout writes are throttled first during every catalogue import, because the import team explicitly set high priority. How did a sensible default backfire, and how do you govern who may run at which priority?

#### Architectural answer

**1. Root cause / core challenge**

Priority-based execution (GA since November 2025) has two levels, High and Low. When a container's consumption passes its provisioned RU/s, Cosmos DB throttles Low requests first. The service default is High: Learn says requests with no priority "are executed with **high** priority". You can change that default for the whole account with the CLI (`--default-priority-level low`).

The platform team changed it in their library instead, probably through `CosmosClientOptions.PriorityLevel`. Three facts turned that into an outage.

1. **Request beats client.** In the .NET SDK, a priority set on `RequestOptions` overrides the client-level value. Checkout had never set one, so it inherited Low. The import team wrote `PriorityLevel.High` and so overrode the library.
2. **Bulk follows the client.** With `AllowBulkExecution`, the SDK docs say the client's priority is used. A bulk importer therefore takes whatever its client says, for every write.
3. **Priority is self-declared.** It is a request header that the caller sets. No RBAC role, policy or quota checks whether that caller deserves High. Any code with data-plane access can claim it.

So the two workloads swapped places. Priority also reserves nothing ("no reservation of RU/s", per the FAQ) and is best-effort with no SLA.

How to prove it:

- **Total Requests** and **Throttled Request Percentage** both have a `PriorityLevel` dimension. Split by `PriorityLevel` and `StatusCode`: you will see 429s on Low writes during the import and almost none on High.
- `CDBDataPlaneRequests` in the diagnostic logs shows the throttled operations are checkout's creates and upserts.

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

1. **Now: swap the labels.** Hot-fix checkout to set `PriorityLevel.High` on its order writes and reads, and redeploy the importer with a Low client. Until then, run imports off-peak.
2. **Make priority a declared workload class, not a silent default.** The library's factory requires a class when you create a client. `Interactive` maps to High and `Background` maps to Low. Nothing gets Low because someone forgot to choose.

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

3. **Decide the account default deliberately.** Either keep the service default of High and tag all batch work Low, or set the account default to Low so that unknown callers (scripts, notebooks) start low. Choose the second only after every interactive path sets High explicitly.
4. **Govern the High label.**
   - A build-time check fails any `PriorityLevel.High` outside an allowlist of interactive services. A Roslyn analyser or an architecture test both work.
   - Changes to that allowlist need the platform team's review.
5. **Enforce with something that is not self-declared.**
   - Throughput buckets cap a workload's share of a container's RU/s, up to five buckets per container. You can set a container default bucket, so untagged callers are capped too.
   - Buckets are still chosen in client code, so they limit damage rather than prove intent. They need .NET SDK 3.63.0 or later.
   - For true isolation, give imports their own container or their own throughput, then promote the data with the change feed at a paced rate.
6. **Alert on drift.** Page when Low-priority writes show 429s on an interactive container. Also page when the High share of `TotalRequestUnits` on that container rises during a known batch window: someone has claimed High.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Service default High, batch tagged Low | Forgotten callers stay safe | A forgotten batch job competes as High |
| Account default Low | Unknown callers start low | Any untagged interactive path degrades |
| Throughput buckets | A hard cap per workload | Still client-chosen; not for shared-throughput databases or serverless |
| Separate container | Real isolation | Extra RU/s and a promotion pipeline |

#### Follow-up question and quick answer

> **Follow-up:** Why not just let checkout retry harder when it is throttled?
>
> **Quick answer:** The SDK already retries 429s, typically up to nine times. More retries only stretch checkout latency while the importer keeps taking the RU/s. Priority, buckets and isolation change who gets the capacity; retries only change who waits.

> 🔗 **Go deeper:** [Priority-based execution](#db-cosmos-partitioning/h-priority-based-execution) · [Priority: shoppers high, jobs low](#db-cosmos-partitioning/h-6-priority-shoppers-high-jobs-low) · [Bulkheads between PDF exports and dashboards](#sa-m05/h-q241-bulkheads-between-pdf-exports-and-dashboards)

### Q667. Five-minute load test that measured burst capacity

> **Scenario.** A media streaming service's load test pushed 30% more than the provisioned 20,000 RU/s through a container for five minutes and passed. In production, the same load sustained for 20 minutes throttled heavily after the first few minutes. What did the load test really measure, and how should burst capacity feature in capacity planning?

#### Architectural answer

**1. Root cause / core challenge**

The test measured a savings account, not an income.

**How burst capacity works.** Learn says each physical partition can bank up to 5 minutes of idle capacity (300 s × its own RU/s). It can spend that at up to 3,000 RU/s. Three rules matter here:

- Burst applies only to partitions provisioned below 3,000 RU/s.
- It is "not guaranteed": the service may also use it for background maintenance.
- When the bank is empty, anything above provisioned RU/s gets 429s again.

**The arithmetic (illustrative layout).** Suppose the container holds about 400 GB. At 50 GB per partition that makes 8 physical partitions, each with 2,500 RU/s.

- The test drove 26,000 RU/s, so each partition was about 750 RU/s over its share.
- A full bank of 2,500 × 300 = 750,000 RU lasts 750,000 / 750 = 1,000 s, about 17 minutes.
- So a five-minute test passes easily.

**Why production failed sooner.**

1. **Banks were not full.** The test started after an idle period. Production ramped from steady traffic that had already used most of the provisioned RU/s, so little was banked.
2. **Skew.** Synthetic test keys spread load evenly. Real titles do not. A partition running 60% over its share drains a full bank in 300 / 0.6 = 500 s, about 8 minutes. A partly filled one drains sooner.
3. **Retries hid the signal.** The SDK retries 429s, typically up to nine times. A test that counts only final success can pass while 429s pile up in Azure Monitor.

If the partitions are at or above 3,000 RU/s, burst does not apply at all, and the pass came from retries absorbing throttling.

How to prove it:

- Split **Total Request Units** by `CapacityType` over the test window. Requests served from the bank show `BurstCapacity`.
- **PhysicalPartitionThroughput**, split by `PhysicalPartitionId`, gives the RU/s of each partition.
- Compare the 429 counts in **Total Requests** with what the load tool reported.

**2. Production architectural fix**

1. **Now.** Raise RU/s to the sustained peak with headroom; up to partition count × 10,000 RU/s the change is instant. Or switch to autoscale with a maximum that covers the peak; autoscale uses its maximum before it touches burst.
2. **Size for sustained load per partition, not per container.**
   - Required RU/s ≈ peak RU/s × hottest partition's share × partition count.
   - Take the hottest share from **Normalized RU Consumption** by `PartitionKeyRangeId` in production.
3. **Fix the load test.**
   - Run for at least the length of the real peak, and well past the bank's drain time: 60 minutes here, not 5.
   - Warm the container at the normal baseline first, so the banks start at realistic levels.
   - Replay production's key distribution.
   - Turn off SDK retries, or log every retry, and fail the run if 429s exceed about 1–5% of requests or p99 latency breaks its SLO. Learn calls that 429 range healthy for evenly spread partitions.
   - Run once with burst disabled at account level, or subtract the `BurstCapacity` RUs. Learn says enabling burst takes 15–20 minutes to take effect; allow time when you switch it either way.
4. **Write burst into the capacity plan as a shock absorber.** It covers spikes of seconds to a few minutes, such as a premiere's opening seconds. It never counts as capacity.

```bash
# Shape only — check the current docs. RUs served from burst, minute by minute.
az monitor metrics list --resource "$COSMOS_ID" \
  --metric TotalRequestUnits --interval PT1M --aggregation Total \
  --filter "CollectionName eq 'playback' and CapacityType eq 'BurstCapacity'"
```

5. **Guardrail.** Alert when `BurstCapacity` RUs persist for more than a few minutes. Sustained burst means the provisioned RU/s are already too low.

**3. Key trade-offs**

- **Provision for the sustained peak.** Throttling is predictable, but you pay for idle RU/s off-peak.
- **Autoscale.** It covers 20-minute peaks without manual scaling, but each RU/s is billed at a higher rate than manual (check current pricing).
- **Lean on burst.** It is free, but gives no guarantee, has a 3,000 RU/s ceiling and stops at partitions of 3,000 RU/s or more. Use it only for short spikes.
- **Long load tests.** They cost more test time and RU/s, but they are the only tests that find drain behaviour.

#### Follow-up question and quick answer

> **Follow-up:** If we raise RU/s so each partition passes 3,000 RU/s, do we lose burst capacity?
>
> **Quick answer:** Yes. Learn says partitions at 3,000 RU/s or more can't use burst. That is fine, because the raised baseline now covers the sustained load. You give up a free cushion that is not guaranteed in exchange for capacity that is.

> 🔗 **Go deeper:** [Burst capacity](#db-cosmos-partitioning/h-burst-capacity) · [Putting the burst levers in order](#db-cosmos-partitioning/h-putting-the-burst-levers-in-order) · [429s are a signal, not a failure](#db-cosmos-partitioning/h-429s-are-a-signal-not-a-failure)

## Data modelling, indexing and query cost (Q668–Q674)

### Q668. Index-everything policy on 300-property products

> **Scenario.** An e-commerce catalogue writes 2,000 product updates a second, each a 300-property document, and every write costs about 45 RU under the default index-everything policy. How do you redesign the indexing policy, which queries break when you exclude paths, and how do you roll the change out safely?

#### Architectural answer

**1. Root cause / core challenge**

The default policy indexes every property and puts range indexes on every string and number. Each write therefore updates index entries for all 300 properties, nested attributes included.

The bill is 2,000 × 45 = 90,000 RU/s for writes alone. Learn says trimming indexed paths can "substantially reduce the latency and RU charge of write operations". It also says the index can grow larger than the data itself when everything is indexed.

Most of those 300 properties are display-only: long descriptions, marketing copy, image metadata and per-locale text. No query ever filters or sorts on them.

How to prove it:

- Replay a sample of real updates against a copy and read each response's `RequestCharge`.
- Turn on `PopulateIndexMetrics` for each real query shape. `UtilizedSingleIndexes` lists the paths queries actually use; everything else is cost with no benefit.
- Diagnostic logs (`CDBDataPlaneRequests`) show writes dominating RU.

**2. Production architectural fix**

1. **Inventory the query shapes.** Collect them from code, the query diagnostic logs and the search or feed exporters. Typical shapes filter on category, brand, status, price and stock, and sort by `updatedAt`.
2. **Design an opt-in policy.**
   - Exclude the root `/*` and include only the queried paths.
   - Explicitly include the partition key path. Learn says it isn't indexed under the exclude strategy, and filters on it would otherwise full-scan.
   - Add composite indexes for the multi-property sorts.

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

   The alternative is opt-out: keep `/*` and exclude the heavy subtrees such as `/attributes/*`, `/descriptions/*` and `/media/*`. Learn recommends opt-out in general, because new properties get indexed automatically. With 300 properties and a write-heavy load, opt-in is the deliberate exception.

3. **Know what breaks.**
   - A filter on a path that is no longer indexed falls back to a **full scan**. Its RU charge then grows linearly with data size. It still returns results, so it fails silently on cost.
   - An `ORDER BY` on a non-indexed single property **fails**. Learn says it "always needs a range index".
   - An `ORDER BY` on several properties fails without its composite index.
   - A new property a team adds later isn't indexed until someone changes the policy.
   - `id` and `_ts` are always indexed.
4. **Roll it out safely.**
   - Measure write RU per update on a copy before and after. Run every query shape against the new policy with index metrics, and fix gaps before production.
   - Make the change in **one** policy update. Learn says removals grouped into a single update keep query results consistent and complete. Removals spread over several updates don't.
   - Removing an index takes effect at once. Any missed query full-scans straight away, so ship query changes first.
   - Apply it off-peak. A transformation consumes RU at lower priority than your traffic.
   - Track progress with `PopulateQuotaInfo` and the `x-ms-documentdb-collection-index-transformation-progress` header.
   - Rollback means re-adding paths, which needs a full transformation. Be sure before you remove.
5. **Guardrail.**
   - A CI test replays the query catalogue with `PopulateIndexMetrics` against a staging container on the committed policy. It fails if any shape shows a non-indexed filter or a scan.
   - The indexing policy lives in Bicep beside the code.

**3. Key trade-offs**

- **Write RU and storage.** Both drop a lot. How much is for you to measure; never promise a number before the replay.
- **Opt-in's risk.** Every new query needs a policy change, and one forgotten path means a full scan or an `ORDER BY` error.
- **Opt-out excluding big subtrees.** It is safer for evolving schemas but saves less.
- **Large catalogues with rich search.** Moving faceted search to Azure AI Search, fed from the change feed, lets Cosmos DB index only the operational paths.

#### Follow-up question and quick answer

> **Follow-up:** Could you set indexing mode to None during a bulk reload and switch back afterwards?
>
> **Quick answer:** Yes. Learn suggests exactly that for bulk operations: switch back to Consistent and watch the transformation progress until it completes. Queries can't use the index until then, and None is not allowed while TTL is on. So it suits an offline reload, not a live catalogue taking 2,000 updates a second.

> 🔗 **Go deeper:** [Indexing: how it works and what it costs](#db-cosmos-modeling/h-indexing-how-it-works-and-what-it-costs) · [Indexing policies](#db-cosmos-modeling/h-8-indexing-policies) · [Indexes: the price of fast reads](#sd-storage-engines/h-10-indexes-the-price-of-fast-reads)

### Q669. Composite index for clinic, start time and urgency

> **Scenario.** A clinic-booking platform's appointment query filters on clinic and sorts on start time and then urgency. In one shape it fails outright; in another it costs 3,000 RU. What is the indexing policy missing, and how do you prove the fix with query and index metrics?

#### Architectural answer

**1. Root cause / core challenge**

The policy has range indexes on every path but no composite index. Two documented rules explain the two failures.

1. **The failing shape** is `WHERE c.clinicId = @clinic ORDER BY c.startTime, c.urgency DESC`. Learn says queries that sort on two or more properties "require a composite index". Without a composite index whose paths match the sort in order and direction, or its exact inverse, the query errors.
2. **The 3,000 RU shape** is the workaround someone shipped: `ORDER BY c.startTime` alone, with urgency sorted in the API.
   - Learn says a filter on one property with a sort on another "will still succeed" without a composite index, but costs more, "particularly if the property in the ORDER BY clause has a high cardinality".
   - Start times are almost unique. The engine must combine the clinic filter with a sort on that near-unique property, so it typically loads far more documents than it returns.
   - If the container isn't partitioned by clinic, each query also fans out to every physical partition.

How to prove it:

- Query metrics through `FeedResponse.Diagnostics.GetQueryMetrics()` (.NET SDK 3.36.0 or later). In `ServerSideCumulativeMetrics`, **Retrieved Document Count** far exceeds **Output Document Count**.
- `PopulateIndexMetrics` lists a `PotentialCompositeIndexes` entry with a High impact score.

**2. Production architectural fix**

1. **Add composite indexes that match the sort exactly.** Learn's rules:
   - Equality-filter properties come first in both the index and the `ORDER BY`.
   - Order and direction must match, or be exactly inverted.
   - Each composite index can serve at most one range filter, and that property goes last.

```json
"compositeIndexes": [
  [ { "path": "/clinicId", "order": "ascending" },
    { "path": "/startTime", "order": "ascending" },
    { "path": "/urgency", "order": "descending" } ]
]
```

2. **Rewrite the query to use it.** Add the filter property to the sort, `ORDER BY c.clinicId ASC, c.startTime ASC, c.urgency DESC`. Clinic is fixed, so the result order is unchanged, and the engine can serve both filter and sort from one index.
3. **Mind the range filter.** "Today onwards" adds `c.startTime >= @from`. Learn allows one range filter per composite index, placed last, so confirm with index metrics that this index serves it. If it doesn't, add a second composite of (clinicId, startTime) and let the engine combine them.
4. **Add before you swap.** The composite index applies only once its transformation finishes. Learn notes that until then the query keeps using range indexes. Keep the old query shape until progress reaches 100, then switch.
5. **Fix routing too.** Pass the partition key in `QueryRequestOptions` if the key contains the clinic. If it doesn't, the query stays cross-partition and is worth a modelling review.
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
   - Retrieved roughly equals output.
   - RU falls from 3,000 to a small fraction of it; record the measured figure.
7. **Guardrail.** Add a test that runs every sorted query against staging, fails on a `PotentialCompositeIndexes` entry with a High score, and records RU per query as a budget.

**3. Key trade-offs**

- **Each composite index adds write cost and storage.** Add one per real sort shape, not every combination.
- **Direction matters.** Supporting both "most urgent first" and "least urgent first" within a time slot needs a second composite, unless the whole sort can be inverted.
- **Sorting in the app.** Fine for small pages, but it can't paginate correctly with continuation tokens.
- **Index metrics.** Use them in diagnosis and CI only. Learn recommends against leaving them on in production.

#### Follow-up question and quick answer

> **Follow-up:** Why did the composite index show no improvement for the first two hours after you deployed it?
>
> **Quick answer:** Adding an index starts an asynchronous transformation, and queries use the new index only when it completes. Watch the transformation-progress header with `PopulateQuotaInfo`. Switch the query shape, and judge the fix, only after it reports 100.

> 🔗 **Go deeper:** [Prove a query uses the index](#db-cosmos-modeling/h-9-prove-a-query-uses-the-index) · [Indexing: how it works and what it costs](#db-cosmos-modeling/h-indexing-how-it-works-and-what-it-costs)

### Q670. Midday index transformation and a mid-way rollback

> **Scenario.** An education publisher changed the indexing policy on a 6 TB container at midday. For six hours the queries it was meant to speed up stayed expensive, and an engineer rolled the change back halfway through. What happens during an index transformation, what did the rollback cost, and how do you plan such changes?

#### Architectural answer

**1. Root cause / core challenge**

**What a transformation does.** Learn describes it as online, in place and asynchronous. Its timing depends on provisioned throughput, item count and item size. It consumes your provisioned RU, but "at a lower priority than your CRUD operations or queries". At midday on a 6 TB container there was little spare RU, so the work crawled.

**Why the queries stayed slow.** That was by design. "Queries will only utilize new indexed paths once an index transformation is complete." Until then, queries run exactly as they did before.

**What the rollback cost.** It was not an undo. It was a second policy update, which starts another transformation. The costs:

- **Wasted work.** The RU spent on hours of partial indexing were thrown away. Learn doesn't say whether partial progress survives a superseding change, so plan as if it starts again.
- **The hidden cost, if the change also removed paths.** For example, the engineer may have replaced a range index with a composite. Removals take effect immediately: "the query engine will immediately stop using it, and will do a full scan instead". Rolling back then *re-adds* those paths, and a re-added path is unusable until another transformation over 6 TB completes. Queries that depended on the old index full-scanned from the original change until that second transformation finished.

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
- `SqlContainerUpdate` events in metrics and the activity log give the change times.
- Query metrics show Retrieved Document Count jumping for the affected queries.

**2. Production architectural fix**

1. **Now.** Let the current (rollback) transformation finish. Don't touch the policy again; each change resets the clock. Watch progress. Temporarily move heavy queries off the affected paths, or cache their results.
2. **Plan every policy change as a release.**
   - **Add first, remove later.** Learn's rule for replacing an index: add the new one, wait for the transformation to complete, and only then remove the old one. That is expand and contract for indexes.
   - **Group changes.** Put all additions in one update and all removals in another, later update.
   - **Time it.** Run large transformations off-peak. They use leftover RU, so a quiet night beats a busy noon.
   - **Rehearse on a copy.** Use a point-in-time restore or a container copy of the 6 TB to measure the duration at realistic RU/s, and check the new indexes with index metrics.
   - **Consider extra RU/s.** Learn ties duration to provisioned throughput, so a temporary increase may help; measure it in the rehearsal. Stay below partition count × 10,000 RU/s, or partitions split permanently.
3. **Gate the code on completion.**

```csharp
// Shape only — check the current docs.
var resp = await container.ReadContainerAsync(new ContainerRequestOptions { PopulateQuotaInfo = true });
var progress = long.Parse(resp.Headers["x-ms-documentdb-collection-index-transformation-progress"]);
if (progress < 100) { /* keep the old query path; feature flag stays off */ }
```

4. **Guardrails.**
   - The indexing policy lives in Bicep and changes only through a pipeline. That pipeline blocks a new policy while a transformation is under 100% and posts progress to the change ticket.
   - Set `disableKeyBasedMetadataWriteAccess` on the account (Azure Policy has a built-in for it), so clients holding keys can't change container settings and changes go through Entra-authorised management calls. Check the current docs for exactly which operations it blocks.
   - The runbook says: never roll back mid-transformation; finish, measure, then decide.

**3. Key trade-offs**

- **Waiting for off-peak.** It delays the benefit by a day, but avoids competing with users and avoids surprise full scans.
- **Temporary RU/s.** It costs money and risks a partition split. Bound it by the current partition count.
- **Rehearsing on a 6 TB copy.** It costs storage and time, but it is the only reliable duration estimate.
- **Two-phase add-then-remove.** You carry both indexes for a while, paying extra write RU and storage, in exchange for no window of full scans.

#### Follow-up question and quick answer

> **Follow-up:** Is there any change that is safe to roll back instantly?
>
> **Quick answer:** Removing a path you just *added* is effectively instant for queries, because they were not yet using it. Anything that re-adds a path costs a full transformation. So the expensive direction is always "add back", and that is why you remove last and only after measuring.

> 🔗 **Go deeper:** [Indexing policies](#db-cosmos-modeling/h-8-indexing-policies) · [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases) · [Indexing: how it works and what it costs](#db-cosmos-modeling/h-indexing-how-it-works-and-what-it-costs)

### Q671. Unbounded embedding in candidate documents

> **Scenario.** A recruitment platform embeds every application, note and interview comment inside each candidate document. Busy candidates' documents are nearing the maximum item size, a one-line note costs 80 RU to save, and some writes now fail. Where should embedding stop, and how do you restructure without a big-bang migration?

#### Architectural answer

**1. Root cause / core challenge**

The candidate document holds three **unbounded** arrays. Learn's modelling guide says to embed only when the data is one-to-few, changes infrequently and "does not grow without bound". Notes and comments break all three rules.

Three mechanisms follow.

1. **Hard limit.** An item can be at most 2 MB (the UTF-8 length of its JSON). Past that, the write returns **413 Entity too large**. Those are the failing writes.
2. **Write cost scales with item size.** Learn lists item size, property count and indexed properties as RU drivers. Saving one line replaces the whole large document and re-indexes every embedded property, so the bill is 80 RU, not the few RU a small item would cost.
3. **Patch doesn't rescue it.** Partial document update saves bandwidth, but the patch FAQ says users "shouldn't expect a significant reduction in RU". The item is still rewritten, and it still grows.

Reads hurt too: every profile view pulls a megabyte-sized document to show a name and three notes.

**How to prove it:** log `RequestCharge` beside the serialised item size for each write, and plot one against the other. Then count 413s by candidate. The expensive and the failing candidates will be the same long tail.

**2. Production architectural fix**

The rule: **embed what is bounded and read together, and reference what grows.**

1. **Choose the home for child items.** If the container's partition key is `/candidateId`, put applications, notes and comments in the same container as separate items, with a `type` field. They share the candidate's logical partition, so one query returns the history and a transactional batch can change parent and child atomically. If the key is `/id`, create a `candidateActivity` container keyed by `/candidateId` instead, and give up cross-item atomicity with the parent. A busy candidate is nowhere near the 20 GB logical-partition limit, so you need no hierarchical key here.
2. **Expand: new writes go to child items now.** Behind a flag, every new note becomes its own item. The read path merges the legacy embedded array with the child items and de-duplicates by entry ID. The bleeding stops on day one.
3. **Keep a bounded summary on the parent.** The candidate keeps `latestNotes` (the last five, an illustrative number), counts and the current application stage. Write the child item and patch the summary in one transactional batch.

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

4. **Peel the giants first, then the rest.** A background job walks candidates (a change-feed read from the beginning, or a paged scan), largest first. For each one:
   - It writes child items with **deterministic IDs** derived from the embedded entry IDs, so a retry is a harmless upsert.
   - A batch is capped at 100 operations and a 2 MB request, so a near-2 MB document needs several batches.
   - It finishes with a replace of the trimmed parent, guarded by `IfMatchEtag`. If a user edited the candidate meanwhile, the job re-reads and tries again.
   - Run it at low priority (priority-based execution) so it yields to recruiters.
5. **Contract.** When no document has a legacy array left, delete the merge code and the flag.
6. **Guardrails.**
   - A repository-level size budget alerts on any item over, say, 256 KB (illustrative).
   - Exclude long free-text paths such as `/text` from the indexing policy unless something queries them.
   - Design review: every array needs a stated upper bound.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Child items in the same partition | Small writes, batch atomicity with the parent | History needs a query, not one point read |
| Separate container | Works when the key is `/id` | No cross-item transactions; two reads |
| Bounded summary on the parent | Profile page stays a single point read | Summary must be kept in step, ideally in the same batch |
| Patch only, keep embedding | No code change | RU barely drops and the 2 MB wall still comes |

#### Follow-up question and quick answer

> **Follow-up:** Recruiters still want a one-request profile screen. Doesn't splitting the document undo that?
>
> **Quick answer:** No. The parent keeps everything the first screen shows, so it stays a point read. "Show all notes" becomes a single-partition query on `candidateId` with a continuation token. That is cheap because it never leaves one logical partition.

> 🔗 **Go deeper:** [Embedding vs referencing](#db-cosmos-modeling/h-embedding-vs-referencing) · [Atomic changes inside one partition](#db-cosmos-modeling/h-3-atomic-changes-inside-one-shopper-s-partition) · [ETag replace and conditional patch](#db-concurrency/h-10-cosmos-db-etag-replace-and-conditional-patch)

### Q672. Denormalising a 60-read recipe page

> **Scenario.** A meal-kit company models recipes, ingredients and suppliers as separate referenced items in Azure Cosmos DB, so one recipe page makes 60 point reads and takes 700 ms. Do you denormalise, and how do you keep embedded copies correct when a supplier changes an allergen notice?

#### Architectural answer

**1. Root cause / core challenge**

This is a relational model wearing a document database. Learn notes that normalised models "can require more round trips". Each point read of a 1 KB item costs about 1 RU, so 60 reads cost about 60 RU, which is cheap. The real cost is latency: 700 ms over 60 reads is about 12 ms each, so the page almost certainly issues them **one after another**, walking recipe, then ingredients, then suppliers.

The page is read thousands of times for every recipe edit, and allergen notices change rarely. That ratio is the textbook case for a **read-optimised copy**. The hard part is the second question. An allergen copy that is wrong is a safety incident, not a cosmetic bug, so the design must bound and expose the staleness window.

**How to prove it:** SDK diagnostics on the page request show 60 sequential operations. Their summed client elapsed time matches the 700 ms.

**2. Production architectural fix**

1. **This week: stop being sequential.** Collect the IDs after the recipe read and fetch the ingredients in one `ReadManyItemsAsync` call. Learn says it performs better than a query with IN. Then fetch the suppliers the same way. Three round trips replace 60. Expect well under 100 ms (illustrative), with no model change.
2. **Build a `recipePage` read model.** Use one item per recipe, partition key `/recipeId`. Embed each ingredient's name, quantity, `supplierId`, allergen list and an `allergenRev`. The page becomes one point read. Recipes and ingredients stay the source of truth.
3. **Keep it correct with change-feed projectors.**
   - **Reverse index.** An `ingredientUsage` container keyed by `/ingredientId` lists the recipes that use each ingredient. Projector 1 maintains it from recipe changes.
   - **Allergen propagation.** A supplier's notice updates the affected ingredient items, and their `allergenRev` increments. Projector 2 reads the ingredient change feed, looks up the recipes through `ingredientUsage`, and rewrites each `recipePage` entry with an ETag check.
   - **Idempotent and ordered.** The change feed processor is at-least-once, so apply an entry only if its incoming `allergenRev` is higher than the stored one. Replays and out-of-order deliveries then become no-ops.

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

4. **Bound and expose the window.**
   - Alert on the **change feed estimator** when projector lag passes, say, 60 seconds (illustrative).
   - Never let the copy be the last word on safety. Order confirmation and label printing re-read allergens from the ingredient items, which costs a few RU at the moment of commitment.
   - A nightly reconciler compares each `recipePage` against the sources, repairs drift and counts it. Drift should be zero.
5. **Rebuildable by design.** Because the view is derived, a bad projector release is fixed by replaying the change feed from the beginning into a fresh container.

**3. Key trade-offs**

| Option | Read path | Correctness risk | Cost |
|---|---|---|---|
| ReadMany only | 3 round trips | None: always reads the source | About 60 RU a page, more latency |
| Embedded `recipePage` | 1 point read | Eventual: lag of seconds, bounded by alerts | Projector compute, write RU, a second copy |
| Fully embedded recipes, no source | 1 read | High: every edit is a manual fan-out | Cheapest to start, worst to run |

Choose ReadMany alone if page traffic is modest. Choose the view when reads dwarf writes, as here.

#### Follow-up question and quick answer

> **Follow-up:** The supplier's notice arrives while a customer is mid-checkout with the old allergen list on screen. What happens?
>
> **Quick answer:** Checkout re-validates against the ingredient items, which are the source of truth, not the page copy. If the allergen set changed since the page's `allergenRev`, the customer must acknowledge the new notice before paying. The view makes reads fast. It never makes safety decisions.

> 🔗 **Go deeper:** [Materialised views with the change feed](#db-cosmos-modeling/h-materialised-views-with-the-change-feed) · [The change feed processor, with an estimator](#db-cosmos-modeling/h-6-projector-2-the-change-feed-processor-with-an-estimator) · [Out-of-order change feed updates (Q529)](#sa-m11/h-q529-out-of-order-change-feed-updates-leave-availability-stale)

### Q673. Rebrand fan-out across 4 million posts

> **Scenario.** A creator platform copies each author's display name and avatar into every post. When a top creator with 4 million posts rebrands, the change-feed fan-out job saturates RU/s for six hours and throttles the live feed. How do you redesign what is embedded, and how do you pace the propagation?

#### Architectural answer

**1. Root cause / core challenge**

Learn warns against embedding data that "is used often across items and changes frequently". A display name changes rarely per author, but its **fan-out** is unbounded. One profile edit turned into 4 million writes. Three things made it an outage.

1. **Volume.** At an illustrative 10 RU per small patch, 4 million posts is about 40 million RU of work, triggered by one click.
2. **Concentration.** If posts are keyed by `/authorId`, all 4 million live in one logical partition, and a logical partition can never exceed 10,000 RU/s. The job therefore hammered one physical partition. The other authors' posts on that partition, the live feed, throttled with it, while the container average looked fine. With no pacing, the 429s and retries smeared the work across six hours.
3. **No governance.** The job ran at the same priority as user traffic, with unbounded concurrency. Every patch also emitted a change-feed event for every downstream consumer: search, notifications, the analytics mirror. The amplification multiplied.

**How to prove it:**

- Normalized RU Consumption split by PartitionKeyRangeId pins one range at 100%.
- In the diagnostic logs, requests from the job's client dominate that range.

**2. Production architectural fix**

1. **Now.** Stop the processor; its lease checkpoints keep its position. Let the hot partition drain, then resume with the pacing in step 4.
2. **Embed only what is immutable.**
   - Posts carry `authorId` and, optionally, an `authorProfileVersion`.
   - The feed API resolves names and avatars at read time: an in-process cache, then Redis, then a `ReadManyItemsAsync` on a `profiles` container keyed by `/authorId`.
   - A feed page of 20 posts has at most 20 authors, and most are cache hits. A rebrand becomes **one** profile write plus a cache invalidation.
3. **Make the avatar URL stable.** Store `/avatars/{authorId}/{version}` in the profile and serve it through the CDN. Posts never hold the URL.
4. **Pace any copy you must keep.** Some consumers genuinely need the name embedded, such as the search index or exports. Propagate to them deliberately:
   - **Throughput bucket.** Run the job on a client assigned to a bucket capped at, say, 10% of the container's RU/s (illustrative). Learn says requests beyond a bucket's limit are throttled even when the container has headroom. It needs .NET SDK 3.63.0 or later and isn't available on serverless or shared-throughput databases.
   - **Low priority.** Tag every write `PriorityLevel.Low`, so that under contention the service sheds the job first. Learn calls this best effort, with no SLA.
   - **Client-side budget.** A token bucket meters the job's own `RequestCharge` to a target rate. It is resumable from a checkpoint and idempotent by comparing versions.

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

5. **Guardrails.**
   - Add a modelling rule: *fan-out × change rate* must fit a stated RU budget before a field may be embedded.
   - Gate profile edits for accounts above a post count. The edit is accepted at once and propagated at the paced rate, with a visible "updating" status.

**3. Key trade-offs**

- **Read-time resolution** adds a cache lookup to every feed request and a dependency on Redis. A cache miss storm after a Redis failover must fall back to ReadMany with a circuit breaker.
- **Paced propagation** means search results show the old name for hours. That is usually acceptable for a rebrand, but not for a legal name takedown, which needs an expedited path with a larger, temporary bucket.
- **Throughput buckets** cap, but don't reserve. User traffic still competes with itself.

#### Follow-up question and quick answer

> **Follow-up:** Why not just partition posts by `postId` so the fan-out spreads evenly?
>
> **Quick answer:** It spreads the heat, but the 40 million RU of work remains. You would also lose the cheap single-partition "posts by this author" query. Fix the model first so that a rebrand isn't 4 million writes. Choose the key for the real read paths, not for the propagation job.

> 🔗 **Go deeper:** [Priority-based execution](#db-cosmos-partitioning/h-priority-based-execution) · [Fan-out on write vs fan-out on read](#sd-case-news-feed/h-deep-dive-1-fan-out-on-write-vs-fan-out-on-read-vs-hybrid) · [Bulk repricing floods invalidation (Q530)](#sa-m11/h-q530-bulk-repricing-floods-invalidation-and-the-database)

### Q674. Analytics GROUP BY starving check-in

> **Scenario.** An airline's revenue team runs hourly GROUP BY queries across the whole bookings container, using 40% of provisioned RU/s and throttling online check-in. Do you add a read region, stream the change feed into a lakehouse or use Fabric mirroring, and what does each cost in freshness and operations?

#### Architectural answer

**1. Root cause / core challenge**

A GROUP BY with no partition-key filter fans out to every physical partition and scans the data it aggregates. The bookings container is keyed for check-in (by booking or passenger), so analytics always fans out. Its RU cost grows with the data, not with the answer.

The analytics and check-in traffic draw on the **same RU/s, in the same region, on the same partitions**. RU/s are divided evenly across physical partitions. So "40% overall" means some partitions hit 100% during the hourly run, and check-in requests on those partitions get 429s.

**How to prove it:**

- Normalized RU Consumption per PartitionKeyRangeId spikes on the hour.
- CDBDataPlaneRequests and CDBQueryRuntimeStatistics, split by client or user agent, show the revenue job's queries carrying most of the RU on the hour.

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
   - Tag the revenue queries `PriorityLevel.Low`. Priority-based execution is best effort and doesn't apply to serverless.
   - Better, give the revenue client a **throughput bucket** capped at, say, 15% (illustrative). Check-in then has the rest of the RU/s, and the reports run slower.
2. **Compare the three durable options.**
   - **Read region.** Learn says R RU/s are provisioned in *each* region, so the total is R × N, and you can't size regions differently. Point the revenue client at the read region with `ApplicationPreferredRegions`. Check-in in the write region is then isolated.
     - Freshness: asynchronous replication, usually seconds.
     - Cost: you pay for the whole container's RU/s and storage again, and every report still pays RU to scan.
     - Worth it only if you want the region for disaster recovery anyway.
   - **Change feed to a lakehouse.** A Spark job or change feed processor lands Delta tables in ADLS or a Fabric Lakehouse.
     - RU cost: reading the change feed consumes RU, but only for changes, far less than hourly rescans.
     - Freshness: minutes.
     - Operations: you own the pipeline, schema drift, backfill and replays. Latest-version mode doesn't capture deletes, so cancelled bookings need soft deletes, or the all-versions-and-deletes mode, which requires continuous backup.
   - **Fabric mirroring.** It is GA. Learn says it replicates into OneLake as Delta in near real time, typically minutes, without consuming the container's Request Units.
     - Prerequisites: continuous backup (Learn recommends the 7-day tier, which is free) and the API for NoSQL.
     - Limits: it isn't supported on multi-region-write accounts, and nested data appears as JSON strings.
     - Cost: replication compute is free, and OneLake storage is free up to a capacity-based allowance. The revenue team's queries run on Fabric capacity.
   - **Not Synapse Link.** Learn now says Synapse Link for Cosmos DB "is no longer supported for new projects" and points to mirroring.
3. **Recommendation: Fabric mirroring.** It removes analytics from the RU budget entirely. Freshness of minutes suits an hourly report, and no pipeline code is needed.
   - Rebuild the GROUP BYs as T-SQL views on the SQL analytics endpoint.
   - Apply Fabric row-level and column-level security and masking, because passenger PII now lives in a second place.
   - Drop the bucket once the old queries are switched off.
4. **Guardrail.** No cross-partition aggregate runs against the operational container without the platform team's approval. Enforce it by giving analysts no data-plane role on the account, only Fabric access.

**3. Key trade-offs**

| Option | Freshness | RU impact | Operations | Extra spend |
|---|---|---|---|---|
| Read region | Seconds | Same scans, other region | Low | Full second copy of RU/s and storage |
| Change feed to lakehouse | Minutes | Small, change reads only | High: your pipeline | Spark compute and storage |
| Fabric mirroring | Minutes | None | Low | Fabric capacity for queries; continuous backup |

Choose the change-feed pipeline when you need transformations mirroring can't do, or when the account uses multi-region writes.

#### Follow-up question and quick answer

> **Follow-up:** Revenue now wants minute-by-minute seat-load alerts during sales. Is mirroring still right?
>
> **Quick answer:** Not for alerting. Minutes of latency are too slow and too variable for that. Run a change feed processor that maintains small per-flight counters (or pushes to Event Hubs for stream processing), and keep mirroring for the hourly and historical analysis.

> 🔗 **Go deeper:** [Fabric mirroring: zero-ETL replication](#de-oltp-ingestion/h-fabric-mirroring-zero-etl-replication) · [What mirroring replaces, and what it doesn't](#de-oltp-ingestion/h-12-fabric-what-mirroring-replaces-and-what-it-doesn-t) · [Cross-partition fan-out in detail](#db-cosmos-partitioning/h-cross-partition-fan-out-in-detail)

## Consistency, multi-region writes and conflict resolution (Q675–Q683)

### Q675. Stale address reads across 12 instances

> **Scenario.** A food-delivery app uses Session consistency, but after a customer edits a delivery address, the next screen shows the old one about 3% of the time. The API runs on 12 stateless instances behind a load balancer. What is the root cause, and how do you restore read-your-writes without moving to Strong?

#### Architectural answer

**1. Root cause / core challenge**

Session consistency guarantees read-your-writes **within one client session**. Learn says it "assumes a single 'writer' session or sharing the session token for multiple writers". Each of the 12 instances has its own `CosmosClient` with its own token cache.

1. Instance A writes the address and receives a new session token.
2. The next request lands on instance B, as it will about 11 times in 12 under round-robin.
3. Instance B has no token for that partition, or an older one. Learn says reads without a token "behave as reads with Eventual Consistency".
4. A Session or Eventual read goes to a **single replica**. Writes commit on a local majority, three of the four replicas. If B's read hits the one replica that hasn't applied the write yet, the customer sees the old address. The window is milliseconds, so only a small fraction of reads land in it: here, 3%.

Learn's own example is this exact case: a web tier whose nodes each have their own CosmosClient, behind a load balancer with no affinity.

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
- Also confirm that `CosmosClient` is a singleton. A client created per request has an empty cache every time and would fail far more often.

**2. Production architectural fix**

1. **Return the written state.** The PUT returns the updated customer document, and the next screen renders from it. This fixes the visible symptom with no extra read.
2. **Flow the session token.** Learn's documented fix is to send the token to the client "using a cookie or some other mechanism" and pass it back on reads. Tokens are partition-bound. The customer's data sits in one logical partition (`/customerId`), so one token per customer is enough. Treat it as opaque: Learn says not to modify it.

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

   If the mobile app can't change quickly, keep the latest token in Redis keyed by `customerId`, with a short TTL such as five minutes (illustrative). It costs one cache hop per read.
3. **Not sticky sessions.** Affinity breaks on every scale-out, restart and deployment, and it couples you to the load balancer. Use it only as a stopgap.
4. **Not Strong, and not Bounded staleness account-wide.** Both read from two replicas, so every read in the account pays about double the RU for one screen's problem. The newer per-request `ReadConsistencyStrategy.LatestCommitted` (.NET 3.46+) gives a quorum read for just this call. It is in **preview** and works in direct mode only, so treat it as an option to test, not the fix.
5. **Guardrail.** Add an integration test that writes through one instance and reads through another, pinned by header. Add a metric that counts reads whose `_etag` is older than the version the client says it last wrote.

**3. Key trade-offs**

- **Return the written document:** free, but it only covers the screen straight after the write.
- **Client-carried token:** exact and cheap. It needs app and API changes, and tokens can grow.
- **Redis-held token:** no app change, but it adds a dependency and a hop. If Redis is down, degrade to eventual reads rather than fail.
- **Stronger account consistency:** a single setting to change, but double read RU everywhere, and Strong adds write latency across regions.

#### Follow-up question and quick answer

> **Follow-up:** The account adds a second region and instances use different preferred regions. Does the token still work?
>
> **Quick answer:** Yes. Learn says that if the local replicas lack the data for the token, the SDK retries other replicas and, if needed, other regions until it finds a replica that has it. Expect occasional higher latency right after a write. That is the price of read-your-writes across regions without Strong.

> 🔗 **Go deeper:** [Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers) · [Carrying the session token](#db-cosmos-modeling/h-4-carrying-the-session-token) · [Read-your-own-writes for seller price edits (Q219)](#sa-m05/h-q219-read-your-own-writes-for-seller-price-edits)

### Q676. Strong override ignored on an Eventual account

> **Scenario.** A brokerage set its account default to Eventual for cheap reads, then asked the SDK for Strong on the order-status endpoint. Traders still sometimes see a filled order as open. Why did the per-request setting not help, and how do you design for mixed consistency needs on one account?

#### Architectural answer

**1. Root cause / core challenge**

The classic `ConsistencyLevel` override works in one direction only. Learn says consistency "can only be relaxed" at the SDK instance or request level, and that moving from weaker to stronger means changing the account default. So Strong on an Eventual account is never an upgrade. Depending on SDK version and connection mode, the request is either rejected or the stronger level is simply not honoured. Test which one your stack does; in neither case do you get a stronger read.

What the endpoint actually got was an Eventual read. Learn: the client reads "any one of the four replicas" in the region, and that replica "could be lagging". The fill was written a few milliseconds earlier by the execution engine, so a lagging replica still says "open". If the API reads from a secondary region, cross-region replication lag adds to that.

Session would not have saved it either. The writer is the execution engine, not the trader's API instance. Learn says that if a client has not written to a physical partition, its reads there "behave as reads with Eventual Consistency".

How to prove it:

- Log the request diagnostics on the status read: the contacted region and the consistency level sent.
- Compare the `_etag` the trader saw with the one the fill wrote.
- Use the Probabilistically Bounded Staleness (PBS) metric to show how often Eventual reads have been stale.

**2. Production architectural fix**

1. **Today: stop polling a stale replica.** Push the fill to the trader's screen from the execution engine's order-filled event, so the UI does not wait for a read to catch up. Keep the read only as a fallback.
2. **Invert the default.** Make the account default the *strongest* level any path needs, then relax per request where cheap reads are fine. For a single-write-region account that is usually Bounded staleness. Its reads use two replicas and return "the newest data available in that region", so in the write region a status read sees the committed fill.
   - Pin the order-status client's preferred regions to the write region.
   - Roll out in this order: first ship explicit `Eventual` or `ConsistentPrefix` overrides on every cheap path, then raise the default. Learn says to restart applications after a default change so the SDK clients are recreated.
3. **Or, per read: `ReadConsistencyStrategy`.** In .NET SDK 3.46 or later, `LatestCommitted` does a quorum read of the latest committed version in the local region, even above the account default. It is **preview** and works in direct mode only. `GlobalStrong` is valid only on accounts whose default is Strong. Pilot it, but don't put a brokerage's critical path on a preview feature.
4. **Add a guardrail.** Add an analyser or unit test that fails the build when code asks for a level stronger than the account default. Put the account default in the same Bicep module as the code's expectations, so a change to one is reviewed against the other.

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
| Push fills to the UI | No stale window for the common case | Event plumbing; reads still need fixing |
| Strong-ish default, relax per request | Supported, GA, explicit | Unrelaxed reads cost twice the RU; one default change affects every app |
| `ReadConsistencyStrategy` | Per-read strengthening | Preview, direct mode only |
| Separate accounts per consistency need | Clean isolation | Two accounts to run, and data has to be duplicated |

Learn says reads at Strong and Bounded staleness cost twice the RU of single-replica reads, so relax every read that can tolerate staleness.

#### Follow-up question and quick answer

> **Follow-up:** Why not make Session the default and pass the fill's session token to the trader's API?
>
> **Quick answer:** It works, but it is fragile. Session tokens are bound to a partition and must travel unmodified from the execution engine, through the event, to the API's read. Miss one hop and the read is silently Eventual again. A push update plus a two-replica read in the write region gives the same guarantee with fewer moving parts.

> 🔗 **Go deeper:** [Cosmos DB's five consistency levels](#sd-consistency/h-cosmos-db-s-five-consistency-levels) · [Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers) · [Tunable consistency](#sd-consistency/h-tunable-consistency)

### Q677. Transatlantic Strong consistency for a remittance ledger

> **Scenario.** A cross-border remittance firm wants Strong consistency for its ledger on an account spanning UK South and East US, and write latency jumps from 8 ms to 90 ms. Explain why, then choose between Strong, Bounded staleness and a single-write-region design with Session reads.

#### Architectural answer

**1. Root cause / core challenge**

Every level below Strong commits a write to a local majority (three of four replicas) and replicates to other regions asynchronously. That is the 8 ms. Strong waits for a **global majority**: Learn says an operation completes "only after ensuring the operation is committed to all regions in the account". Its stated bound is 2 × the round-trip time between the two farthest regions, plus 10 ms, at p99.

Do the arithmetic. Azure's published median round-trip time from UK South to East US is 78 ms (the July 2026 dataset). One round trip plus the local commit gives roughly the 90 ms median you see. The p99 bound is 2 × 78 + 10 = 166 ms. The pair is only about 6,000 km apart, inside the 8,000 km limit beyond which Strong is blocked by default. This is not a misconfiguration; it is physics, paid on every write.

There are two more costs:

- Strong and Bounded staleness reads use two replicas, so they cost **twice the RU** of other reads.
- With **only two regions**, Learn says losing the read region costs write availability unless you take that region offline (or per-partition automatic failover steps in). Dynamic quorum needs three or more regions.

To prove the cause, compare server-side latency with end-to-end latency in the request diagnostics, and check replication latency under the Consistency metrics.

**2. Production architectural fix**

Compare the three options against what the ledger actually needs: no double debit, no lost entry, and a stated RPO.

| | Strong, two regions | Bounded staleness | Single write region, Session reads |
|---|---|---|---|
| Write latency | ~90 ms median, 166 ms p99 bound | Local, ~8 ms | Local, ~8 ms |
| Regional RPO (Learn) | 0 | Up to K and T; the multi-region minimum is 100,000 writes or 300 s | Under 15 minutes |
| Read cost | 2× RU | 2× RU | 1× RU |
| Main risk | Write stalls if a region is lost | Writes throttled when the lag exceeds the bound | Stale reads in East US |

My choice is **a single write region in UK South, zone-redundant, with Session reads**, plus ledger invariants enforced in that region:

1. **Make each posting one atomic, idempotent write.** Use `id = transferId`, and write the entry and the balance document in one transactional batch on the wallet's partition, guarded by an ETag. A retry gets a 409 conflict, not a second debit.
2. **Authorise money against the write region.** Balance checks use a client pinned to UK South. East US serves only history and status screens, with Session tokens carried through the API.
3. **Close the RPO gap outside the database.** Every payment instruction also goes through an outbox to the payment rails, and a daily reconciliation against partner statements finds entries lost in a regional disaster.
4. **If the regulator insists on RPO 0,** put the ledger in its *own* account (consistency is set per account) with Strong across nearby regions. UK South to UK West has a published 7 ms median round-trip time. Add a third nearby region for dynamic quorum, and check the latency table for the farthest pair. Keep East US for the customer-facing account.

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

- **Strong across the Atlantic** buys RPO 0 at about 10 times the write latency, with double-cost reads and fragile two-region availability.
- **Bounded staleness** does not fit a ledger. Its floor of 100,000 writes or 300 s is an RPO of up to five minutes, and writes get throttled under lag.
- **A single write region** is fast and cheap, but it needs reconciliation for the under-15-minute RPO. East US users pay a cross-region hop for anything that moves money.

#### Follow-up question and quick answer

> **Follow-up:** Could you enable multi-region writes so East US customers post locally, and keep Strong?
>
> **Quick answer:** No. Learn says multi-region write accounts can't use Strong, and even in theory it would not help, because the write would still have to commit in every region. Multi-region writes also bring conflicts, which a ledger must never resolve by last-writer-wins.

> 🔗 **Go deeper:** [PACELC: the trade-off you pay every single day](#sd-consistency/h-pacelc-the-trade-off-you-pay-every-single-day) · [RPO and RTO](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything) · [Strong global inventory versus 50 ms writes](#sa-m05/h-q250-strong-global-inventory-versus-50-ms-writes)

### Q678. Out-of-order live blog posts and the cheapest fix

> **Scenario.** A sports-news live blog on Eventual consistency shows readers "goal disallowed" before "goal", and replies before the posts they answer. A senior engineer proposes Strong. Which of the five consistency levels fixes this at the lowest cost, and what does each stronger level add on top?

#### Architectural answer

**1. Root cause / core challenge**

Eventual gives no ordering guarantee. Learn says a client "might read values older than those values it read in the past". Each poll reads one of four replicas at random. Poll 1 can hit a fresh replica and poll 2 a lagging one, so the page's incremental merge ("give me everything since my last timestamp") stitches together views from different moments.

There is a second cause, and it is about the model. Learn says read consistency "applies to a single read operation within a logical partition". If posts are partitioned by post ID and replies by reply ID, a reply and its parent live in different partitions. **No level except Strong** orders writes across partitions.

To prove it, log the partition key range and the replica that served each poll (the request diagnostics), and replay a reader's sequence of responses against the write order.

**2. Production architectural fix**

1. **Fix the model first.** Partition the live blog by `/blogId`, so every post, correction and reply for one match is in one logical partition. That is the scope in which every consistency guarantee applies. One match's write rate fits easily under a logical partition's throughput ceiling.
2. **Choose Consistent prefix.** It is the cheapest level aimed at ordering: the same single-replica reads, RU cost and write path as Eventual. Read its current Learn wording carefully, though. Learn defines the guarantee around transactional batches ("never see out of order writes for a transactional batch"), and it says single-document writes "see eventual consistency". So don't treat it as a full answer on its own.
3. **Make ordering explicit, so it is correct whatever replica answers.**
   - A single writer per blog stamps a gap-free `seq` on each post.
   - Replies carry `parentSeq`.
   - The client renders only a contiguous prefix: it holds back post n + 1 until post n arrives, and never replaces its view with an older `maxSeq`.
   - A correction is a new post that references the goal's `seq`, not an in-place edit.
4. **Push rather than poll.** Feed a SignalR hub from the change feed. Learn guarantees change feed order per partition key, so with `/blogId` as the key, updates arrive in write order. Put the read-mostly page behind a short edge cache for the millions of passive readers.
5. **Change the account default, not a request option.** A per-request override can only relax, so going from Eventual to Consistent prefix is an account-level change. Then restart the apps.

What each stronger level adds, from cheapest to dearest:

| Level | Reads | What it adds | Helps this blog? |
|---|---|---|---|
| Consistent prefix | 1 replica, 1× RU | Batches never seen out of order | Yes, with one partition per blog |
| Session | 1 replica, 1× RU | Read-your-writes and monotonic reads, per session token | Not for anonymous readers: with no token, reads behave as Eventual |
| Bounded staleness | 2 replicas, 2× RU | Newest data in the region; cross-region lag bounded by K and T | Yes, at double the read cost |
| Strong | 2 replicas, 2× RU | Linearisable; with several regions, every write waits for all of them | Yes, plus write latency across regions |

**3. Key trade-offs**

- **Consistent prefix plus sequence numbers** costs nothing in RU, but it needs a single writer per blog and a little client logic.
- **Bounded staleness or Strong** doubles the read RU on the hottest read path in the system, and the cross-partition reply problem remains unless you also fix the model.
- **Change-feed push** adds a SignalR tier but removes most polling reads.

#### Follow-up question and quick answer

> **Follow-up:** Readers of a single page see posts vanish and reappear between refreshes. Does Consistent prefix stop that?
>
> **Quick answer:** No. It is about order, not monotonicity: a later poll can land on a more lagging replica and show a shorter prefix. The client's rule never to regress below its highest `seq`, or Session with a token kept per reader connection, fixes it.

> 🔗 **Go deeper:** [The consistency spectrum](#sd-consistency/h-the-consistency-spectrum) · [Out-of-order change feed updates](#sa-m11/h-q529-out-of-order-change-feed-updates-leave-availability-stale) · [Two-second live scores at 200,000 RPS](#sa-m11/h-q550-two-second-live-scores-at-200-000-rps)

### Q679. Last-writer-wins loses concurrent stock decrements

> **Scenario.** A sportswear brand enables multi-region writes so stores on three continents decrement stock locally. During a flash sale, 1,100 units are oversold because concurrent decrements in different regions overwrite each other under last-writer-wins. Why were writes lost, and how do you model stock for active-active?

#### Architectural answer

**1. Root cause / core challenge**

In a multi-region write account, each region commits a write to its own local quorum and acknowledges at once. It sends the write to the hub region asynchronously, and only there is the write "confirmed". Two stores that read `available: 40` and each replace it with 39 both succeed locally. Their ETag checks pass too, because each checks its *own* region's version.

At the hub, that is a replace conflict. The default policy is last-writer-wins on `_ts`: the highest value wins the *whole document*, and the other region's decrement disappears. Its customer was already charged. Each lost decrement is one unit sold twice, so 1,100 oversold units means 1,100 decrements overwritten during the sale.

A partial update would not have saved it. Patch merges concurrent changes only on *different* paths. Learn: "In case the same property of a document is being concurrently patched across multiple regions, the regular conflict resolution policies apply." Two `incr -1` operations on `/available` still conflict.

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

- LWW conflicts never reach the conflicts feed, so compare order lines per SKU with stock movement.
- If continuous backup is on, the "all versions and deletes" change feed shows every version, including the ones that lost.

**2. Production architectural fix**

1. **Contain the damage.**
   - Pin every inventory write to one region, the hub, through the inventory service's client region list. Inventory writes then pay one cross-region hop, and conflicts stop.
   - Reconcile the 1,100 orders: back-order or cancel them, and tell the customers.
2. **Give each region its own stock.** Split each SKU's sale stock into regional quotas, one document per region with `id = sku|region`, written **only** by the owning region. No two regions ever write the same item, so no conflict can occur.
3. **Decrement with a conditional patch.** The filter refuses to go below zero, and the decrement is atomic within the region.
4. **Rebalance by transfer, not by sharing.**
   - A region running low asks a donor region.
   - The donor debits first; the recipient credits with an idempotent `transferId`.
   - Invariant: sold + remaining + in transit = initial stock.
   - See the escrow design in Q250.
5. **Make failover explicit.** If a region goes down, its quota is frozen, not adopted. Otherwise two regions would write one document after recovery. An operator, or an automated transfer, moves the stranded quota.
6. **Add guardrails.**
   - A job checks the invariant every minute and alerts on drift.
   - A pre-sale test fires concurrent decrements at one SKU from two regions.
   - A design rule: no read-modify-write counter on a multi-region write account.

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

- **One write region for inventory** is the simplest and correct, but remote stores pay inter-region latency on each decrement.
- **Regional quotas** keep decrements local, but stock can strand in one region while another sells out. Rebalancing and a final sweep to one region fix that.
- **Per-region paths in one document** would merge at path level. They keep everything in one document, but Learn also warns against rapid repeated updates to one document on multi-region writes. Separate documents are simpler to reason about.
- **Append-only reservation inserts** never conflict, but they cannot enforce a cap without a quota behind them.

#### Follow-up question and quick answer

> **Follow-up:** Would a custom conflict-resolution procedure that sums the decrements fix it without remodelling?
>
> **Quick answer:** Only partly. The merge sees the conflicting *states* (39 and 39), not the operations, so it cannot know that two units left unless every write also records its delta. And by the time the hub merges, both regions have already confirmed the sales. Conflict resolution repairs the record; it cannot stop the oversell.

> 🔗 **Go deeper:** [Cosmos DB: multi-region writes and conflict resolution](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution) · [A G-Counter in C#](#sd-multi-region/h-a-g-counter-in-c) · [Strong global inventory versus 50 ms writes](#sa-m05/h-q250-strong-global-inventory-versus-50-ms-writes)

### Q680. Broken merge procedure and an unread conflicts feed

> **Scenario.** A ride-hailing firm uses a custom conflict-resolution stored procedure, but a release broke it. For three weeks, conflicting trip updates went silently to the conflicts feed, which nothing read, and fares were billed from the wrong version. What happened to the data, and how do you detect and repair it?

#### Architectural answer

**1. Root cause / core challenge**

The documented behaviour when the merge procedure throws an exception at runtime is that the conflicts "are written to the conflicts feed", and "your application then needs to manually resolve" them. Nothing reaches the writer. Each region had already acknowledged its write locally, and conflict resolution happens later in the hub region. So the driver app, the rider app and the back office all saw success.

What happened to the data:

- **Nothing is lost.** The container holds one committed version of each trip, and every other conflicting version waits in the conflicts feed.
- **The committed version was not chosen by your business rule.** Learn does not say which version stays committed when the procedure fails. Treat it as arbitrary and inspect each one with `ReadCurrentAsync`.
- **Billing read the container,** so it priced whichever version survived. That might be a pre-surge or pre-cancellation state.

The change feed may hide this too. Learn says that on multi-region write accounts, latest-version mode can drop a change when a newer change came from another region. Only "all versions and deletes" mode captures every change.

```mermaid
flowchart LR
    A["Driver app write<br/>region A"] --> H["Hub region<br/>conflict detected"]
    B["Back-office write<br/>region B"] --> H
    H --> P{"Merge procedure<br/>succeeds?"}
    P -->|"yes"| C["Container holds<br/>merged trip"]
    P -->|"no, throws"| F["Conflicts feed<br/>unread for 3 weeks"]
    P -->|"no, throws"| X["Container holds<br/>one unchosen version"]
    X --> Bill["Billing prices<br/>the wrong version"]
```

To prove it, run a query over the feed with `GetConflictQueryIterator` and group the conflicts by date. They should start at the release, and the procedure's body should differ from the previous release's.

**2. Production architectural fix**

1. **Fix the procedure first.** Replace it with a corrected version that has been tested against real captured conflicts. A fixed procedure does not reprocess the backlog.
2. **Drain the backlog idempotently.** For each conflict, read both versions and apply the *same* merge rule in C#. For example, the trip state with the higher rank wins, and fare fields come from the finalised version. Write the result with an ETag guard, record the case in an audit container, and only then delete the conflict.
3. **Re-rate and settle.** Compare each billed fare with the repaired fare. Route refunds and extra charges through finance approval and customer communications; don't adjust automatically.
4. **Don't treat restore as the fix.** Point-in-time restore resets a custom-policy container to last-writer-wins on timestamp and does not restore stored procedures. A restored copy (30-day or 35-day tier for three weeks) is useful for forensics only.
5. **Add guardrails.**
   - A timer-triggered function counts conflicts in the feed every few minutes, publishes a custom metric, and pages on any non-zero count.
   - Procedure contract tests run in a two-region test account that forces conflicts before each release.
   - Each trip's writes are routed to its home region, so conflicts become rare.
   - Billing prices only closed trips whose conflict state is clean.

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
| Keep the custom procedure | Business-aware merges | Code that can fail silently; needs monitoring and tests |
| LWW on a custom path such as `tripVersion` | No code to break; conflicts never queue | Loses field-level merges. Learn says the custom policy is set only at container creation, so switching means a new container and a migration |
| Route trip writes to a home region | Few conflicts at all | Cross-region latency for roaming writers |

#### Follow-up question and quick answer

> **Follow-up:** Is the conflicts feed a reliable audit trail you can leave until month-end?
>
> **Quick answer:** No. It is a work queue for manual resolution, and I could not find documented retention or alerting for it on Learn, so treat its durability as unproven. Drain it continuously into your own audit store and alert on its depth, just like a dead-letter queue.

> 🔗 **Go deeper:** [Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree) · [Cosmos DB: multi-region writes and conflict resolution](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution)

### Q681. Delete beats re-add in a shared shopping list

> **Scenario.** A family shopping-list app on multi-region writes keeps losing items: one person re-adds milk on a laptop routed to one region while another deletes it on a phone routed to another. Why does the delete win, and how do you model list operations so intent survives a conflict?

#### Architectural answer

**1. Root cause / core challenge**

Each list entry is one item with a predictable `id` such as "milk", so a re-add is an upsert of the same item. Each region commits writes locally, then sends them asynchronously to the hub region for conflict resolution.

The phone deletes milk in region B. Region A hasn't yet seen the delete, so the laptop's upsert counts as a replace. The hub gets a delete and a replace on one `id`: a **delete conflict**. Learn's last-writer-wins (LWW) rule says the deleted version "always wins" over an insert or replace, whatever the conflict resolution path holds. A later clock time or a custom path can't help.

Three details make this hard to see:

- **It's silent.** LWW-resolved conflicts don't show up in the conflicts feed.
- **The id design adds conflicts.** Learn warns that often recreating the same document ID after a delete hurts replication.
- **Routing is the trigger.** Front Door sends each device to its nearest API, and a phone on mobile data or a VPN can land in the other region.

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

**How to prove it:** log the contacted region from `CosmosDiagnostics`, the item `id` and the operation on every write. Look for a delete and an upsert of the same `id` from different regions seconds apart. An "all versions and deletes" reader also shows both operations, because Learn says that mode captures every change in multi-region write accounts.

**2. Production architectural fix**

1. **Now: give each list a home region.** Store `homeRegion` on the list, keep one `CosmosClient` per region, and write each list through its home region's client. Two regions never write the same items concurrently, so the conflicts stop. A relative abroad pays a cross-region round trip, which a shopping list can afford.
2. **Durable: model operations, not state.** Use an add-wins observed-remove set (OR-Set, a simple CRDT).
   - Every add inserts an immutable item with a fresh GUID: a "tag".
   - A remove inserts a marker naming only the tags that device had seen.
   - Milk is listed while any of its tags has no marker. A concurrent re-add makes a tag the phone never saw, so it survives.
   - Nothing on the hot path is replaced or deleted, and ids are unique, so no conflicts arise. Two devices removing the same tag both write `rm-{tag}`, and either copy means the same thing.
   - With `/listId` as the partition key, one single-partition query reads the whole list.
3. **Edits.** A quantity or "bought" change is a new tag plus a removal of the old one.
4. **Compaction.** Set the container's `DefaultTimeToLive` to -1, so only items given a `ttl` expire. When you remove a tag, give it a `ttl` well beyond replication lag (illustrative: 30 days), and give its marker a longer one. The marker must outlive the tag, or the item reappears.
5. **Guardrail.** A property test replays random interleavings of adds and removes across two clients and checks that an unseen re-add survives.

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

- **Home region per list:** quick, with no model change. A remote writer pays latency, and the list must move if its home region fails.
- **OR-Set:** intent survives any interleaving. Reads merge tags in the app, and storage grows until compaction runs.
- **Add-wins is a policy choice.** "Clear the list" must name the tags it saw, or it keeps concurrent adds.
- **Single write region:** for a family app, this removes conflicts entirely. Multi-region writes pay off only if write availability during a region outage matters more.

#### Follow-up question and quick answer

> **Follow-up:** Why not write a custom conflict-resolution stored procedure that lets the re-add win?
>
> **Quick answer:** A custom policy can be set only at container creation, so it means a new container and a migration. If the procedure throws, conflicts go silently to the conflicts feed, and Learn's own sample resolver still lets a tombstone win. Intent modelled in data is portable and testable.

> 🔗 **Go deeper:** [Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree) · [Cosmos DB multi-region writes and conflict resolution](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution)

### Q682. Multi-region writes or failover for an EU CRM

> **Scenario.** A CRM SaaS wants multi-region writes "for resilience" across two EU regions, although 95% of its users are in one country. Compare that with a single write region plus service-managed failover on RPO, RTO, cost, conflict handling and application changes. Which do you choose, and why?

#### Architectural answer

**1. Root cause / core challenge**

"Resilience" bundles two different numbers, and multi-region writes improve only one of them.

- **RPO, the data you lose, doesn't change.** Learn's durability table gives an RPO under 15 minutes for Session, Consistent prefix and Eventual in a multi-region account, with a single write region *or* with multiple. Only Strong gives an RPO of 0, and Strong isn't allowed with multiple write regions.
- **RTO, the time without writes, does change.**
  - With multiple write regions, Learn expects no downtime if the SDK is configured with `ApplicationRegion` or `ApplicationPreferredRegions`.
  - With a single write region and no per-partition failover, writes stop until either a forced failover (Learn calls this "offline region") or a service-managed failover completes. Learn warns that service-managed failover "might take one hour or more". Reads carry on from the other region throughout.

So the real question: must writes keep working within minutes when a whole region fails, and will the business pay for conflicts to get that?

Two Learn options narrow the gap:

- **Forced failover:** on-call triggers it, and Learn recommends it for restoring availability quickly.
- **Per-partition automatic failover (PPAF):** for single-write-region accounts, it fails over only the affected partitions, automatically. It needs .NET SDK 3.62.0 or later and is billed in the Business Critical tier, as multi-region writes are.

To prove where you stand, measure write unavailability in a forced-failover drill.

**2. Production architectural fix**

| | Single write region and service-managed failover | Multi-region writes |
|---|---|---|
| RPO on region loss | Under 15 min (Session) | Under 15 min (Session) |
| RTO for writes | Possibly an hour or more; minutes with your own forced failover; partition-level with PPAF | About zero if the SDK is configured |
| Throughput bill | RU/s reserved in both regions (T × N) | T × N, at the multi-region write rate (Learn: the cost "can vary") |
| Conflicts | None | LWW by default; a delete always wins |
| App changes | Preferred regions, and retries during failover | Region-local routing, idempotent writes, reworked uniqueness and counters |

My choice is a **single write region in the country's nearest EU region**, with the second region as a read and failover region.

1. **Zone redundancy in both regions.** A zone failure is far more likely than a region failure, and needs no failover at all.
2. **PPAF**, if the SDK upgrade is feasible. Otherwise turn on service-managed failover as a backstop, plus a **forced-failover runbook** with a target such as 15 minutes (illustrative). The original region returns as a read region, so plan the "change write region" step home.
3. **Session consistency**, with both regions in `ApplicationPreferredRegions`, so the SDK follows the write region with no redeploy.
4. **Capacity for the survivor.** Learn says to plan for a lost region's load: autoscale, or over-provision.
5. **Quarterly drills** that measure write downtime and data at risk.

Choose multi-region writes only if a contract demands near-zero write RTO. Even then, send all writes to the primary with Front Door priority routing, so conflicts arise only during a failover. CRM-specific risks remain:

- Two reps editing one opportunity in different regions lose an edit silently under LWW.
- A unique key, such as a contact's email, is checked only locally, so both regions can accept a duplicate.
- Retries after a region switch can apply a non-idempotent patch twice.

```csharp
// Shape only — check the current docs. The SDK follows the account's current write region
var client = new CosmosClient(accountEndpoint, new DefaultAzureCredential(), new CosmosClientOptions
{
    ApplicationPreferredRegions = new List<string> { Regions.WestEurope, Regions.NorthEurope }, // illustrative
});
```

**3. Key trade-offs**

- **Same RPO, better RTO.** Multi-region writes buy write availability, not durability.
- **Conflicts are a product decision.** Every container needs a resolution policy, and a custom policy can be set only when the container is created.
- **Cost.** Two regions already reserve RU/s twice. The extra cost is the rate difference for multi-region writes, or for PPAF, which is also in the Business Critical tier.
- **Choose differently** if your users really are spread across regions, or if a few minutes without writes costs more than an occasional lost edit.

#### Follow-up question and quick answer

> **Follow-up:** The regulator then demands an RPO of zero. What changes?
>
> **Quick answer:** Only Strong consistency with a single write region gives an RPO of 0, according to Learn. Write latency becomes about two round trips between the regions plus 10 ms at p99, which nearby EU regions can absorb. With only two regions, though, Learn says writes stop when the read region fails, until you take that region offline. Add a third region if you need write availability as well.

> 🔗 **Go deeper:** [RPO and RTO](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything) · [Choosing a multi-region data shape](#sd-multi-region/h-choosing-a-multi-region-data-shape) · [Customer-managed failover for a 15-minute RTO](#sa-m12/h-q595-customer-managed-failover-for-a-15-minute-rto)

### Q683. A portal region add moves patient notes to Asia

> **Scenario.** To cut latency for Asian patients, an engineer at a European telemedicine provider adds a Southeast Asia region to the Azure Cosmos DB account holding consultation notes, in five minutes through the portal. Which obligations did that break, and which guardrails stop it happening again?

#### Architectural answer

**1. Root cause / core challenge**

Adding a region copies the whole account. Learn says all data must be fully replicated and committed into the new region before that region is marked available. That means every database and container, so every European patient's notes, not just the Asian patients'.

Continuous backups are also taken in every region the account has, so backup copies now exist in Southeast Asia too.

The engineer needed only control-plane write rights, which Contributor or DocumentDB Account Contributor give; no data-plane permission is involved.

A generic "Allowed locations" policy probably wouldn't have stopped it: it checks the resource's own `location` field, which doesn't change when a replica region is added. Test that in a sandbox subscription.

It may not even have cut latency. Writes still go to the European write region. Reads get faster only if an application tier in Asia lists Southeast Asia first in its preferred regions.

**Obligations likely breached (confirm with the DPO and legal counsel; this isn't legal advice):**

- **International transfer.** Under UK and EU GDPR Chapter V, storing health data in Singapore, where Southeast Asia is hosted, is a transfer to a third country. It needs an adequacy decision or appropriate safeguards such as SCCs or the IDTA, plus a transfer risk assessment.
- **Special-category data.** Consultation notes are health data under Article 9. A new storage location for high-risk processing needs a DPIA update, and the records of processing and the privacy notice must list the transfer.
- **Contracts.** Client contracts, data processing agreements and tender commitments often promise UK or EU hosting. This change breaks them.
- **Clinical confidentiality and change control.** An unreviewed change to where medical records live breaks the provider's own information-governance and ISO 27001-style controls. The DPO decides whether it's also a reportable personal data breach.

**How to prove it:** the Activity Log shows the caller, the time and the account write. Portal metrics show the date the region came online.

**2. Production architectural fix**

1. **Contain (hours).**
   - Remove the Southeast Asia region. In single-write mode, a read region can be removed directly.
   - Ask Microsoft support to confirm in writing what stays there, especially the continuous backups taken in that region.
   - Record the timeline for the DPO's assessment.
2. **Prevent: policy.** Assign the built-in **Azure Cosmos DB allowed locations** policy with Deny at the management group, allowing only UK and EU regions. Learn describes it as restricting the locations used when deploying Cosmos DB resources, for geo-compliance. Exemptions go through a reviewed request, not a portal click.
3. **Prevent: access.**
   - No standing Contributor rights on production data accounts. Use PIM with approval for break-glass work.
   - Make region, failover and backup settings change only through Bicep in a pipeline, where a `what-if` diff of the locations array needs a second approver.
4. **Detect.** Alert on every successful write to the account, and send a weekly drift report to the data-protection owner. Tag accounts with `dataResidency=uk-eu` so the policy and the alerts can target them.

```kusto
// Any control-plane change to Cosmos DB accounts, for an alert rule
AzureActivity
| where OperationNameValue =~ "MICROSOFT.DOCUMENTDB/DATABASEACCOUNTS/WRITE"
| where ActivityStatusValue =~ "Success"
| project TimeGenerated, Caller, ResourceGroup, _ResourceId, Properties
```

5. **Solve the real latency problem.**
   - **Measure first.** Chatty APIs making many round trips to Europe usually cost more than database distance.
   - **Cache only non-personal content at the edge:** static assets and reference data, through Front Door.
   - **A separate stamp if needed.** If Asian patients need in-region hosting, legal approves a jurisdiction, and you deploy a separate stamp with its own account. Each patient's data lives in their home jurisdiction, never in one global account.

**3. Key trade-offs**

- **Deny policies slow down legitimate DR work.** Pre-approve the paired EU regions so a failover design never needs an exemption at 3 a.m.
- **Per-jurisdiction accounts** double the operations: separate backups, keys and deployments, and cross-region reporting through anonymised extracts.
- **Edge caching** helps only with non-personal content. Health data stays at the origin.
- **Pipeline-only changes** remove the five-minute fix during an incident, so keep a PIM break-glass path that is audited.

#### Follow-up question and quick answer

> **Follow-up:** Legal approves Singapore with SCCs. Is the read region acceptable now?
>
> **Quick answer:** Approval is necessary but not enough. The replica still copies every European patient's notes, so you need a lawful basis for all of them, not just the Asian patients. Residency should follow the data subject: a separate account for patients registered in Asia, with routing by home jurisdiction. That also gives the Asian stamp local writes, which a read replica never would.

> 🔗 **Go deeper:** [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [EU residency across Global, Data Zone and regional](#sa-m07/h-q309-eu-residency-across-global-data-zone-and-regional)

## Change feed, TTL, backup and data protection (Q684–Q692)

### Q684. Four leases cap twenty change feed instances

> **Scenario.** A manufacturer's equipment-event projector, built on the change feed processor, falls three hours behind at shift change. It runs 20 instances, but only 4 ever hold leases, and the estimator shows the lag still growing. Why can more instances not help, and how do you scale change feed consumption?

#### Architectural answer

**1. Root cause / core challenge**

The change feed processor creates one lease per feed range, which means one per physical partition. Learn says a lease "is owned by one instance at any time, so the number of instances shouldn't be greater than the number of leases". Four leases means four physical partitions, so 16 of the 20 instances sit idle. Each one still polls the lease container: Learn's default is a lease-acquire query every 17 seconds, and more instances cost the lease container more RUs.

Why four? Each physical partition serves at most 10,000 RU/s and 50 GB, so this container is at most 40,000 RU/s and under 200 GB.

Inside a lease, work is strictly sequential: read a batch, run the delegate, checkpoint, read again. If the delegate makes one downstream write per event, one at a time, each lease's rate is capped by that write's latency.

Illustrative arithmetic:

- 2 ms per event gives 500 events a second per lease, so 2,000 a second in total.
- At shift change every machine reports at once, say 8,000 events a second.
- The backlog grows by 6,000 events a second. More pods can't change that.

**How to prove it:**

- Use `GetChangeFeedEstimator`. Each lease's state shows its `EstimatedLag` (pending changes, a count, not a time) and its owning `InstanceName`. You'll see 4 owners.
- Is the lag even across leases, so the delegate is slow, or skewed, so one equipment line is hot?
- Check the delegate's duration per batch.
- Check for 429s on the target and lease containers. Learn says throttling there delays processing.

**2. Production architectural fix**

1. **Now: make each lease faster.**
   - Learn guarantees order only per partition key, so process a batch in parallel lanes, one lane per equipment ID, keeping the order within each lane.
   - Await every lane before returning. Learn warns that the processor may checkpoint before un-awaited async work finishes, and events can then be lost.
   - Turn on `AllowBulkExecution` for the target writes.
   - Raise `WithMaxItems` so each read returns a bigger batch.
   - Make every write an idempotent upsert, because delivery is at least once.
2. **Right-size the fleet.** Cap replicas at the lease count, with one spare, and scale on estimator lag rather than CPU.
3. **Fix the downstream bottleneck.** If the projection container returns 429s, raise its RU/s or remodel the hot projection document. Faster reading only moves the queue.
4. **Raise the ceiling: more physical partitions.** Learn says the processor adds leases automatically when the container splits.
   - Raising RU/s above 4 × 10,000 splits partitions to ROUNDUP(RU/s ÷ 10,000). For 16 partitions, set 160,000 RU/s.
   - That scale-up is asynchronous, typically 4–6 hours, so it's not an incident fix.
   - Then lower the RU/s again. Lowering doesn't merge the partitions back.
   - Learn's minimum RU/s afterwards becomes about the highest ever set ÷ 100, here 1,600.
5. **Or decouple reading from processing.** Four thin readers forward raw events to Event Hubs, keyed by equipment ID. Consumers then scale to the hub's partition count, which is a ceiling you choose up front.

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

- **Parallel lanes:** the cheapest fix, usually 10–30× per lease (illustrative). It's limited by how many distinct machines appear in a batch and by the target's RU/s.
- **Forcing splits:** this permanently spreads RU/s more thinly per partition, so hot keys throttle sooner after you scale back down. It also raises the minimum RU/s you can set.
- **Event Hubs fan-out:** a second system to run, more latency, and ordering that now depends on the Event Hubs partition key.
- **Fewer instances:** fewer lease-container RUs, but a crashed pod's leases wait for expiry (Learn's default: 60 seconds).

#### Follow-up question and quick answer

> **Follow-up:** Why not give five groups of instances different processor names, so all 20 pods read?
>
> **Quick answer:** Each processor name is a separate deployment unit with its own leases, and each unit receives every change. Five units would process every event five times. You could filter by a hash of the equipment ID per unit, but each unit still reads, and pays RUs for, the whole feed. Fan out after the read instead.

> 🔗 **Go deeper:** [Projector 2: the change feed processor, with an estimator](#db-cosmos-modeling/h-6-projector-2-the-change-feed-processor-with-an-estimator) · [Physical partitions](#db-cosmos-partitioning/h-physical-partitions) · [Event Hubs consumers capped by 32 partitions](#sa-m02/h-q67-event-hubs-consumers-capped-by-32-partitions)

### Q685. Audit gap beyond the continuous backup window

> **Scenario.** A court-records service reads the "all versions and deletes" change feed into an audit store. After a 10-day consumer outage, it cannot read back far enough to recover the gap. What was lost and why, and how should the audit pipeline be designed around the continuous backup window?

#### Architectural answer

**1. Root cause / core challenge**

The "all versions and deletes" (AVAD) feed is built from continuous backup, and it is only as long as the backup window. Learn says you can read only changes within the continuous backup retention period, and that reading outside it "results in an error". The account is on the 7-day tier. Learn now lists three tiers: 7, 30 and 35 days.

The sharper problem is the entry points. AVAD can start only from "now" or from a saved lease or continuation token. It can't start from the beginning or from a past timestamp. The processor's lease points to day 0, which is outside the window, so reading from it fails.

Days 4 to 10 are still inside the window, but nothing can reach them, because no saved position lies inside it. The whole 10-day gap is unreachable through the feed, not just the oldest 3 days.

**Lost from the feed:** every intermediate version, every delete (TTL expiries included), and records created and deleted within the gap. Current state survives: a latest-version reader can re-read every surviving item, but only its latest version.

Point-in-time restore (PITR) helps partly. It restores to a new account at any timestamp in the window, so days 4 to 10 can be sampled as snapshots, not versions. Days 0 to 3 are beyond any restore.

**How to prove it:** compare the lease's last checkpoint time with the account's backup tier, and match the reader's error to Learn's out-of-window error.

**2. Production architectural fix**

1. **Now: every hour, more of the gap ages out.**
   - Start a fresh AVAD reader from "now", so nothing more is lost.
   - Restore to new accounts at the earliest restorable time, then at intervals such as every 6 hours (illustrative). Disable TTL in each restore: Learn warns a restore brings back the TTL settings.
   - Diff consecutive snapshots to infer creates, updates and deletes, and load them marked "reconstructed, intermediate versions unavailable".
   - Tell the records officer about days 0–3. For court records this is a disclosure matter.
2. **Durable: separate the tap from the audit logic.** A tiny reader copies raw AVAD pages to Event Hubs, and Capture lands them in storage (check its support for immutability policies before relying on a WORM copy). The audit projector reads from there, so it can be down for weeks without touching the Cosmos DB window.
3. **Keep a ladder of saved positions.** Learn says an AVAD continuation token stays valid while its changes are inside the window. Persist one hourly, so a reader can restart anywhere in the window.
4. **Buy runway.** Move to the 30- or 35-day tier, which adds a backup-storage charge. Don't assume a tier switch brings back changes that have already aged out.
5. **Alert against the window.** Page on the age of the oldest unread change as a fraction of retention, for example 3 days on a 30-day tier (illustrative), and reconcile counts daily.
6. **Strongest design.** Write an append-only audit item in the same transactional batch as each change. History then lives in the container, and the feed only ships it.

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

**Caveats:** Learn says AVAD doesn't support accounts that have ever merged a partition, and its requests always use Gateway mode. The processor page still labelled AVAD in the .NET processor as preview when checked.

**3. Key trade-offs**

- **Longer tier:** more runway, and it costs backup storage. It is still a limit you can run past.
- **Tap plus Event Hubs:** a second system with its own retention and Capture costs, but the audit store's outages no longer reach the source.
- **Audit items in the transaction:** the most reliable option. It costs extra write RUs and storage on every change, and needs code in every writer.
- **PITR reconstruction:** coarse and charged per restore. It's evidence, not an audit trail.

#### Follow-up question and quick answer

> **Follow-up:** Why not use latest version mode as the audit source? It has no retention limit.
>
> **Quick answer:** It records no deletes and collapses intermediate versions, which are exactly what an audit needs. It's the right tool for rebuilding current state after a gap. It isn't a history.

> 🔗 **Go deeper:** [All versions and deletes on catalog](#db-cosmos-modeling/h-7-all-versions-and-deletes-on-catalog-price-history-and-search-removal) · [Event sourcing or CRUD for a 7-year audit trail](#sa-m05/h-q225-event-sourcing-or-crud-for-a-7-year-audit-trail) · [Cosmos DB outbox that never sees deletes](#sa-m05/h-q213-cosmos-db-outbox-that-never-sees-deletes)

### Q686. All versions mode doubles points and misreads TTL deletes

> **Scenario.** A coffee chain's rewards service switches its projector to "all versions and deletes" mode to catch deletions. Downstream point balances then double for busy members, and TTL-expired vouchers show up as customer cancellations. What changed in the stream the consumer sees, and how must the consumer be rewritten?

#### Architectural answer

**1. Root cause / core challenge**

The two modes deliver different streams, and the projector was written for the old one.

- **Latest version mode** gives you the current state of each changed item. Learn says that if an item is created and then updated before you read the feed, "only the updated version appears". Deletes are not captured at all.
- **All versions and deletes mode** gives you every create, replace and delete in order, including the intermediate versions between reads. Deletes from TTL expiry are captured too.

The payload changed shape too: each change is a `ChangeFeedItem<T>` with `Current` and `Metadata`. Deletes carry no `Current`, only metadata such as `Id`, `PartitionKey`, `Lsn` and `IsTimeToLiveExpired`. Learn says there is no previous image for replaces or deletes.

So two latent bugs surfaced.

1. **Doubling.** An earn transaction is created as pending, then replaced as confirmed seconds later. The projector added `points` on every change. In latest version mode the two writes usually collapsed into one version, hiding the bug; now both arrive. Busy members show it first.
2. **Mislabelled expiry.** The projector treats every delete as a cancellation. TTL purges now arrive as deletes with `IsTimeToLiveExpired` true, and Learn says they arrive at purge time, not expiry time.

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

- For one busy member, compare the projected balance with `SELECT VALUE SUM(c.points) FROM c WHERE c.memberId = @m AND c.status = 'confirmed'`.
- Count change events per transaction ID in the projector logs: two per transaction confirms it.
- Check the old latest-version deployment unit is stopped; two processor names each receive every change.

**2. Production architectural fix**

1. **Contain.** Stop the processor; its leases keep their position. Cap redemptions at a recomputed balance.
2. **Repair from the source, not the feed.** All versions mode starts only from "now" or a saved lease or token, never from the beginning. Rebuild balances from a query over confirmed transactions, or a latest-version replay.
3. **Rewrite the projector so it is state-based and idempotent.**
   - Keep an "applied" marker per transaction, partitioned by member ID. Apply only the difference between what the transaction should contribute now and what was already applied. Write marker and balance in one transactional batch with an ETag check.
   - A replayed or intermediate version then adds zero, in either feed mode.
   - Branch on operation type: a TTL delete means "expired", an explicit delete means "cancelled". Deletes carry no body, so keep each voucher's value in your own projection.
4. **Mind the SDK and transport.** You need .NET SDK 3.60.0 or later, and Learn says this mode always uses Gateway mode. The processor page still labels processor support as preview, so check before production.
5. **Guardrails.** Contract tests replay a recorded stream with creates, replaces, both kinds of delete and a duplicated batch. A nightly reconciliation alerts on any drift between projection and source.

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
| Delta-against-applied projector | Correct under replays, intermediate versions and either mode | One extra marker document and write per transaction |
| Stay in latest version mode with soft deletes | Replay from the beginning; no continuous backup needed | Every writer must soft-delete; queries filter tombstones |
| All versions and deletes mode | Sees hard deletes and expiries | Retention limited to the backup window; no previous image |

#### Follow-up question and quick answer

> **Follow-up:** Why not just de-duplicate on the change's `Lsn`?
>
> **Quick answer:** Learn calls `Lsn` a batch ID, so unrelated items share it. Even an (item ID, `Lsn`) key stops only exact redeliveries, not the create and the confirming replace, which are genuinely different versions. The projector must reason about the state each transaction contributes, not count events.

> 🔗 **Go deeper:** [Projector 1: events to userOrder, idempotently](#db-cosmos-modeling/h-5-projector-1-events-to-userorder-idempotently) · [All versions and deletes on catalog](#db-cosmos-modeling/h-7-all-versions-and-deletes-on-catalog-price-history-and-search-removal) · [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless)

### Q687. Prerequisites for an all versions deletion audit

> **Scenario.** A broadcaster wants a deletion audit trail for its rights-management container and proposes "all versions and deletes" mode. The account uses periodic backup and its services pin an old .NET SDK. What must change first, what does it cost, and when is a soft-delete flag with TTL the better design?

#### Architectural answer

**1. Root cause / core challenge**

This mode is not a container switch. It is built on the account's continuous backup. Three things block the proposal today.

1. **Backup mode.** You must have continuous backup before you enable the feature. Learn says moving from periodic to continuous is "one-way and isn't reversible".
2. **Account eligibility.** Learn excludes accounts that have ever merged a partition, or have partition merge enabled. The move to continuous also fails if Azure Synapse Link was ever disabled on a container.
3. **The SDK.** The .NET pull model and processor need SDK 3.60.0 or later; a Functions trigger needs the isolated-worker extension 4.16.1 or later. Only the consumer needs it: writers on the pinned SDK can stay, because the server produces the feed.

Then there is a design gap. A delete event gives the item's ID, partition key, timestamps and whether TTL caused it, but no previous image and no caller. An auditor asks "what was deleted, by whom, and why?"; this mode answers "which ID, and when".

Prove eligibility with `az cosmosdb show` (`backupPolicy.type`), the partition merge and Synapse Link history, and an SDK inventory of candidate consumers.

**2. Production architectural fix**

1. **Migrate the backup policy.**
   - Choose the tier deliberately; without one, the CLI defaults to `continuous30days`.
   - The feed's retention equals the backup window: on the 7-day tier, a consumer outage beyond seven days loses audit events for good.
2. **Enable the feature** on the Features page, or with the account property `enableAllVersionsAndDeletesChangeFeed` (preview API version 2024-12-01-preview or later). It takes up to 30 minutes, blocks other account changes meanwhile, and can't be set at account creation.
3. **Upgrade only the audit consumer.** It starts from "now", because this mode cannot read history. Snapshot current items into the audit store first, so each later delete matches the last version you captured.
4. **The identity gap remains.** `CDBDataPlaneRequests` logs `OperationName`, `AadPrincipalId` and `ClientIpAddress` per request, but no item ID. You can name who deleted in a time window, not which principal deleted which item.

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

**What it costs** (capacity terms; see the pricing page for rates):

- The 30-day and 35-day tiers bill backup storage per GB of data, multiplied by the number of regions. The 7-day tier has no backup storage charge.
- Every restore is charged, by data size.
- RU/s for the feed reads and the lease container.
- Audit-store storage and consumer compute.

**When a soft-delete flag with TTL is better.** Learn itself suggests it for latest version mode. The application replaces the item with `deleted: true`, `deletedBy`, `deletedAt`, `reason` and a `ttl`, such as 30 days. The latest-version feed captures that update with the full body and the caller, and the item purges itself later. Choose it when:

- the audit must record who, why and the full rights record;
- you need replay from the beginning, or retention beyond 35 days;
- the account is ineligible, or you can't take a one-way backup change now.

Its weakness is bypass: any client can still hard-delete. Give applications a custom data-plane role without the `items/delete` action, and set `disableLocalAuth` so keys can't go around it. If the account is continuous anyway, run all versions and deletes mode as a tripwire that alerts on any delete where `IsTimeToLiveExpired` is false.

**3. Key trade-offs**

| Design | Strength | Weakness |
|---|---|---|
| All versions and deletes | Catches every hard delete and expiry, with no app changes | No previous image or caller; retention capped at the backup window; one-way backup move |
| Soft delete plus TTL | Who, why and the full record; latest-version replay | Every writer and query must comply; tombstones use storage until TTL |
| Both | Business audit plus a bypass tripwire | Two pipelines to run |

#### Follow-up question and quick answer

> **Follow-up:** Can you start on the 30-day tier and drop to 7 days later to save money?
>
> **Quick answer:** Yes. Learn says you can switch tiers, but moving to a shorter window loses restorability beyond it at once. For this design it also shrinks how long the audit consumer can be down without losing deletes. Treat the tier as part of the audit pipeline's recovery objective, not only as a backup setting.

> 🔗 **Go deeper:** [The change feed: a container's own event log](#db-cosmos-modeling/h-the-change-feed-a-container-s-own-event-log) · [All versions and deletes on catalog](#db-cosmos-modeling/h-7-all-versions-and-deletes-on-catalog-price-history-and-search-removal) · [Diagnostic logs to resource-specific tables](#db-cosmos-partitioning/h-7-diagnostic-logs-send-them-to-resource-specific-tables)

### Q688. Per-item TTL ignored without a container default

> **Scenario.** A smart-home company stores one-time pairing codes and device tokens with a per-item `ttl` of 300 seconds, yet a penetration test reads tokens that are a year old. What is wrong with the container's TTL setting, and how do you prove expiry works in every environment?

#### Architectural answer

**1. Root cause / core challenge**

In Azure Cosmos DB, an item's `ttl` is an override, not a switch. Learn states that the item property "is applicable only if `DefaultTimeToLive` is present and it isn't set to null". With the container's TTL off, an item with `ttl = 2000` "never expires". The production container was almost certainly created without `defaultTtl`. Typical causes are an IaC template that omitted it, or a portal toggle set to **Off**. Development containers had **On (no default)**, so tests passed there.

Learn's three container states:

| Container `DefaultTimeToLive` | Item `ttl` = 300 |
|---|---|
| Missing or null (Off) | Ignored; never expires |
| -1 (On, no default) | Expires 300 s after last modification |
| n | Expires 300 s after last modification (the item overrides n) |

The deeper flaw is a security one. The service used TTL, a housekeeping feature, as its only expiry control. Even when TTL works:

- Deletion is a background task on leftover RU/s, delayed when there are none.
- Learn says expired items leave query responses at once, but an authorisation decision should not depend on a storage feature.
- Plain-text codes are readable by anyone with data-plane access.

How to prove it:

- `az cosmosdb sql container show ... --query resource.defaultTtl` returns null in production.
- Tokens with `_ts` older than 300 seconds span a year.

**2. Production architectural fix**

1. **Contain first.**
   - Treat every stored token as exposed. Revoke them, and force devices through re-pairing or refresh.
   - Check whether any live device still depends on an old token. Because nothing ever expired, some firmware may never refresh. Look at authentication logs for tokens older than 300 seconds that were used recently, so the fix doesn't brick devices without warning.
   - Make the validator reject any token whose `expiresAt` has passed. That holds whatever the database does.
2. **Turn TTL on: `az cosmosdb sql container update ... --ttl -1`.** With -1, nothing expires by default and per-item values now apply. The year-old items become expired at once: they leave query results and are purged in the background as RU/s allow. Plan for a burst of purge work. If all versions and deletes mode is on, expect a flood of TTL-delete events in the change feed.
3. **Harden the data.**
   - Store a hash of each code or token, never the value itself.
   - Keep `expiresAt` in the item for the validator, and `ttl` for cleanup.
   - Restrict data-plane access with Entra RBAC, and disable key auth. Then a pentest-style read needs a role, not a leaked key.
4. **Codify the setting.** Set `defaultTtl: -1` on the container resource in Bicep for every environment. Add a pipeline drift check that fails when `defaultTtl` is null on any container tagged for expiring data.
5. **Prove expiry continuously.** A scheduled canary runs in each environment and pages on failure.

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

- **TTL -1 against a container default.** -1 keeps non-expiring item types in the same container safe. A default such as 300 makes forgetting `ttl` fail safe, but it would also expire any long-lived item that lacks `ttl: -1`.
- **Enforcing expiry in code.** It costs one comparison per validation and removes your dependence on purge timing. Always do it for security tokens.
- **Mass purge.** Enabling TTL on a large backlog consumes spare RU/s for a while. On serverless, Learn says expiry deletes are charged like delete operations.
- **A separate container for secrets.** It isolates RBAC scope and TTL policy, at the cost of one more resource to govern.

#### Follow-up question and quick answer

> **Follow-up:** Once TTL is on, can you say the year-old tokens are gone?
>
> **Quick answer:** They are logically gone, because queries stop returning them, but they are physically purged only as spare RU/s allow. With continuous backup they also stay restorable for the whole backup window. Revocation, not deletion, is what closes the exposure, so rotate the tokens and say so in the pentest response.

> 🔗 **Go deeper:** [Revocation: the hard truth about self-contained tokens](#sec-tokens/h-revocation-the-hard-truth-about-self-contained-tokens) · [Zero Trust architecture](#sec-zero-trust)

### Q689. Nightly updates reset TTL on call records

> **Scenario.** A telecom enforces its 13-month retention rule for call records with Azure Cosmos DB TTL, yet an audit finds 3-year-old records still stored, because a nightly enrichment job updates every record. Why do they never expire, and how do you enforce retention from the creation date?

#### Architectural answer

**1. Root cause / core challenge**

Azure Cosmos DB TTL is not "time since creation". Learn defines it as a delta "from the time that an item was last modified", that is, from `_ts`. It adds that a write or update "sets the `_ts` to the current time, and the TTL for the item to expire begins again".

The container's default is about 13 months. Taking 395 days as an illustrative value, that is 395 × 86,400 = 34,128,000 seconds. The nightly enrichment job touches every record, adding a fraud score or a tariff code. Each touch moves `_ts` to last night, so every record is always under a day old in TTL terms. A record from 2023 has been "modified" about 1,000 times and will never expire. A partial-document patch is still a write, so switching the job to patch doesn't help.

The audit finding is the true failure. A retention rule tied to creation date was implemented on a clock tied to modification. Any later writer, such as a correction, a GDPR flag or a re-rating, silently extends retention.

How to prove it:

- Records with `createdAt` (or the call start time) older than 13 months all have a `_ts` from the last 24 hours.
- The enrichment job's write count per night roughly equals the container's item count.
- The data-plane logs (`CDBDataPlaneRequests`) show the job's principal issuing the replaces.

**2. Production architectural fix**

1. **Stop the extension.** Pause the enrichment job's writes to the record container until the fix ships.
2. **Make TTL carry the creation date.** Every write must set the item's `ttl` to the time remaining until `createdAt` plus 13 months, computed fresh on each write. Item `ttl` must be -1 or a positive integer, so an overdue record gets `ttl = 1`.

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

3. **Better still, stop updating the record.** Make call records immutable, and write enrichment to a separate container keyed by call ID, with its own TTL. TTL then counts from creation naturally, and no later writer can extend it.
4. **Backfill the overdue records.** Run a one-off job that sets `ttl = 1` on everything past 13 months.
   - Expired items leave query results at once. The physical purge uses leftover RU/s, so it takes time on a large container.
   - First carve out legal holds, such as disputes or law-enforcement requests, with `ttl: -1`, a hold reason and an owner.
5. **Cover the copies.** With continuous backup, deleted records stay restorable for the 7-, 30- or 35-day window. Analytical copies, mirrors and lake exports need their own creation-based retention, or the rule is still broken.
6. **Evidence for the auditor.**
   - A daily job counts records with `createdAt` older than 13 months plus a grace day, excluding holds, and alerts on any non-zero result.
   - Keep the job's output as evidence.
   - Add a code-review rule and a test: any writer to this container must call `RetentionTtl`.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Re-pin `ttl` on every write | Small change; keeps one document | Every writer must comply; one missed path reopens the gap |
| Immutable record, enrichment elsewhere | Retention is structural | Reads join two containers; enrichment needs its own retention |
| Scheduled delete job by `createdAt` | Independent of `_ts` | Costs RU for queries and deletes; another job to run and monitor |

Choose the immutable design for regulated records. Use the scheduled job as a backstop, not as the primary control.

#### Follow-up question and quick answer

> **Follow-up:** Why not just lower the container default so records expire before the next enrichment?
>
> **Quick answer:** Any write still resets the clock, so the only value that "works" is shorter than the enrichment interval. That would delete records long before 13 months, which breaks the retention obligation in the other direction. Retention must be computed from the business date, not inferred from `_ts`.

> 🔗 **Go deeper:** [Data retention: keep what the law needs, and no more](#fin-compliance/h-data-retention-keep-what-the-law-needs-and-no-more) · [Embedding vs referencing](#db-cosmos-modeling/h-embedding-vs-referencing)

### Q690. Point-in-time restore after 2 million deletes

> **Scenario.** A cleanup script deletes 2 million live member records from a pension administrator's container at 14:05, and continuous backup is on. Walk me through the recovery: what a point-in-time restore gives you, how you pick the timestamp, and how you merge data back while new writes keep arriving.

#### Architectural answer

**1. Root cause / core challenge**

The restore does not rewind production. For a live container it always creates a new account: Learn says same-account restore covers only deleted databases or containers, and this one still exists, minus 2 million items. So recovery has two halves:

1. Restore a consistent copy as of just before the damage.
2. Merge the missing members back into a production container that has kept taking writes since 14:05.

What the restored account brings, and what it doesn't:

- **Brings:** the data and index properties, consistent to the second you choose.
- **Doesn't bring:** firewall, virtual network or private endpoint settings; RBAC assignments; stored procedures, triggers and UDFs; every region; possibly the throughput setting.
- **Watch:** it is publicly reachable unless you pass `--public-network-access Disabled`, and it keeps the source's TTL unless you pass `--disable-ttl True`, so expired data could be deleted.

**Picking the timestamp:**

- Restore points are in UTC, to the second. Convert 14:05 explicitly: for a UK administrator in December, GMT and UTC coincide, but in summer they would not.
- Find the script's first delete in `CDBDataPlaneRequests`: `OperationName` is Delete, filtered by its `AadPrincipalId`, `UserAgent` or `ClientIpAddress`. Choose the second before that.
- Check the container's latest restorable timestamp: Learn says mutations are backed up asynchronously, within 100 seconds in steady state. The portal's event feed shows container events, not item deletes.

```mermaid
flowchart LR
  A["Stop script,<br/>revoke its identity"] --> B["Find first delete<br/>in data-plane logs"]
  B --> C["Restore container<br/>to new account,<br/>TTL off, private"]
  C --> D["Diff: restored IDs<br/>missing in production"]
  D --> E{"Deleted by<br/>the script?"}
  E -->|"Yes"| F["Create in production,<br/>skip on conflict"]
  E -->|"No, legit delete"| G["Leave deleted"]
  F --> H["Reconcile counts<br/>and notify downstream"]
```

**2. Production architectural fix**

1. **Contain (minutes).** Stop the script and disable its identity or key. Put journeys for missing members into a friendly degraded state, and freeze jobs that act on "member not found", such as closures or letters.
2. **Restore (hours).** Run `az cosmosdb restore` for this container only, with `--databases-to-restore`, `--disable-ttl True` and `--public-network-access Disabled`. Duration depends on data size and Learn publishes no figure, so state the RTO honestly. Add a private endpoint and a data-plane role for the merge job's managed identity.
3. **Bound the script's window** from the logs. Exclude legitimate deletes inside it, such as transfers-out from the application's audit log, or you resurrect members who left.
4. **Merge safely.** Create each restored item that is missing in production. Use create, not upsert: a 409 conflict means the member was re-created after 14:05, so newer production data wins and you log it for review. Use bulk mode, throttled so live traffic keeps its RU/s. At about 10 RU per 1 KB create (illustrative), 2 million items is 20 million RU, about 17 minutes at a spare 20,000 RU/s.
5. **Close the gap.** Items changed between the restore second and their deletion return at the older version. Replay their last replace from the all versions feed if it was on, or reconcile from the system of record.
6. **Downstream.** Consumers saw the deletes and will now see re-creates. Projections must handle both, and must not send exit letters.
7. **Guardrails.** Destructive scripts run under a role without delete rights in production, with a dry-run count, a cap and a second approver. A quarterly restore drill measures the real RTO.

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

- **Create-if-missing against upsert.** Create protects post-incident writes; upsert overwrites them with 14:04 data.
- **Earlier timestamp against later.** Earlier is safer from partial damage but loses more legitimate changes to reconcile.
- **Repointing the app to the restored account.** Faster on paper, but it loses every write since 14:05 and needs networking, RBAC and regions rebuilt. Choose it only for broad damage with few writes since.
- **Restore cost.** Each restore is charged by data size, so restore one container, not the whole account.

#### Follow-up question and quick answer

> **Follow-up:** Could the all versions and deletes change feed replace the restore entirely?
>
> **Quick answer:** It gives the deleted IDs, partition keys and timestamps, but no previous image, so you still need the restore for the bodies. It does make the diff exact: you know which IDs were deleted in the script's window.

> 🔗 **Go deeper:** [RPO and RTO: two numbers that design everything](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything) · [Diagnostic logs to resource-specific tables](#db-cosmos-partitioning/h-7-diagnostic-logs-send-them-to-resource-specific-tables)

### Q691. Evidencing erasure across backups and a lakehouse copy

> **Scenario.** An EU online pharmacy deletes a customer's records after an erasure request, but continuous backup and a lakehouse copy fed from the change feed still hold them. The regulator asks how you evidence erasure. How do you design deletion across the operational store, its backups and every derived copy?

#### Architectural answer

**1. Root cause / core challenge**

A delete in Azure Cosmos DB removes one copy. Three others forget on their own schedules.

1. **Continuous backup.** Learn says every mutation is backed up within about 100 seconds and kept for the tier's window: 7, 30 or 35 days. You can't edit a backup or remove one item from it. Until the window passes, a point-in-time restore brings the customer back.
2. **The change feed.** In latest version mode, Learn is explicit: "Deletes aren't captured as changes." A projector on that mode never tells the lakehouse about the delete, so the copy keeps the customer for ever.
3. **The lakehouse.** A Delta `DELETE` is logical. Older files stay for time travel until `VACUUM` passes `delta.deletedFileRetentionDuration`, which defaults to 7 days. On tables with deletion vectors, the rows stay inside the data files until `REORG TABLE ... APPLY (PURGE)` rewrites them.

This is special-category health data, so the regulator wants a system, not a promise. The UK ICO's guidance, a common reference, says to respond within one month and to put backups "beyond use" until overwritten. Your EU supervisory authority and counsel set the exact test.

How to prove the gap: query the lakehouse `VERSION AS OF` an earlier version for the customer ID, and check which change feed mode the projector reads.

```mermaid
flowchart LR
  R["Erasure request<br/>with case ID"] --> O["Erasure orchestrator"]
  O --> C["Azure Cosmos DB<br/>delete the customer partition"]
  C --> F["Change feed<br/>delete events"]
  F --> L["Lakehouse bronze, silver, gold<br/>delete, purge, vacuum"]
  O --> K["Key Vault<br/>destroy the customer key"]
  C -.-> B["Continuous backup<br/>ages out in 7 to 35 days"]
  O --> E["Evidence log<br/>append-only"]
  L --> E
  B --> E
```

**2. Production architectural fix**

1. **Build a data map, then an orchestrator.** List every store holding customer data: container, lakehouse layers, search indexes, caches and exports. A workflow (Durable Functions or a Service Bus saga) fans each case out and records evidence per step: store, time, rows removed and a verification query's result.
2. **Delete in the operational store.** Partition by customer ID so erasure touches one logical partition. Confirm with a count query that returns zero.
3. **Make deletes visible downstream.** Choose one route.
   - **"All versions and deletes" mode:** needs continuous backup and the API for NoSQL, starts from "now" or a checkpoint, and needs .NET SDK 3.60.0 or later.
   - **A tombstone:** a PII-free `{ "deleted": true }` marker with a short `ttl`, carried as an update ([same trap as the outbox](#sa-m05/h-q213-cosmos-db-outbox-that-never-sees-deletes)).
4. **Erase in the lakehouse.** Append the customer ID to a deletion-requests control table. A scheduled `MERGE ... WHEN MATCHED THEN DELETE` runs on bronze first, then silver and gold. Then run `REORG TABLE ... APPLY (PURGE)` and `VACUUM`. The evidence is the Delta history showing the DELETE and VACUUM commits, plus a time-travel probe that no longer finds the record.
5. **Backups: beyond use, then gone.** Pick the shortest tier that meets your recovery objective. The evidence states when the last backup holding the customer expires: deletion time plus the window. Restrict restore rights. The restore runbook replays the erasure log onto any restored account before anyone uses it.
6. **Crypto-shredding for copies you can't reach.** Learn says customer-managed keys are account-level only. So the application encrypts PII fields with a per-customer key in Key Vault; erasure destroys the key, leaving backups and Parquet files with ciphertext.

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

7. **Guardrails.** Run a monthly erasure drill with a synthetic customer, and alert when a case passes its deadline. Legal advice decides which records are exempt, such as prescription records that the law requires you to keep.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| "All versions and deletes" mode | True delete events, TTL expiry flagged | Continuous backup required; no replay before enablement |
| Tombstone and TTL | Works in any mode | A schema convention every writer must follow |
| Per-customer crypto-shredding | Reaches backups and files | Key management, and ciphertext fields can't be indexed |

#### Follow-up question and quick answer

> **Follow-up:** A support engineer restores last week's backup to investigate an incident. Is the erased customer back?
>
> **Quick answer:** Yes, until you replay the erasure log against it. Make the replay a gated runbook step, give the restored account a short life, and log the replay as evidence.

> 🔗 **Go deeper:** [Audit snapshots, history and erasure](#de-delta-streaming/h-7-audit-snapshots-history-and-erasure) · [GDPR in an append-only world](#messaging-kafka/h-gdpr-in-an-append-only-world) · [The change feed](#db-cosmos-modeling/h-the-change-feed-a-container-s-own-event-log)

### Q692. Contributors reading cardholder data through account keys

> **Scenario.** An audit at a credit-card issuer finds that 60 engineers with Contributor on the resource group can read every cardholder document in Azure Cosmos DB, though none holds a data-plane role. How is that possible, and how do you close it without breaking deployments and the services that still use keys?

#### Architectural answer

**1. Root cause / core challenge**

Azure Cosmos DB has two authorisation planes, and keys bridge them.

1. **Control-plane roles can read keys.** Learn lists "Read and regenerate account keys and connection strings" as control-plane access. Contributor allows every action except role management, including `Microsoft.DocumentDB/databaseAccounts/listKeys/action`. A primary key authorises every data operation on the account, and native data-plane RBAC never sees the request.
2. **Even "readers" can read data.** The built-in Cosmos DB Account Reader Role includes `readonlykeys/action`. A read-only key still reads every document.
3. **Contributor can grant itself access.** Even with keys disabled, Contributor holds `sqlRoleAssignments/write` and can create a data-plane assignment. It can also write the account and turn key authentication back on.

How to prove it:

- In the Activity Log, find each engineer's list-keys operations.
- In `CDBDataPlaneRequests`, Learn's columns separate the two paths. `KeyType` or `AuthTokenType` show key-authorised calls; `AadPrincipalId` and `AadAppliedRoleAssignmentId` show Entra calls.

```kusto
// Shape only — check the current docs.
CDBDataPlaneRequests
| where TimeGenerated > ago(14d)
| extend Auth = iff(isnotempty(AadPrincipalId), "Entra", "Key")
| summarize Requests = count() by Auth, KeyType, ClientIpAddress, UserAgent
| order by Requests desc
```

**2. Production architectural fix**

1. **Treat the keys as exposed.** Rotate them with the documented pattern. Move services to the secondary key, regenerate the primary, then swap back. If services read keys through Key Vault references, rotation needs a refresh, not a redeploy.
2. **Remove standing Contributor.** Engineers get **Cosmos DB Operator**. Learn's definition excludes `listKeys`, `readonlyKeys`, `regenerateKey`, `listConnectionStrings`, and writes to SQL role definitions and assignments. It can still manage accounts, databases and containers. Where engineers need wider rights on the resource group, give them a custom role with those same NotActions.
   - NotActions only subtract within that role. An Owner or Contributor assignment higher up restores the action, so review assignments at every scope.
   - Elevation goes through PIM with approval, as in the [Entra-only access answer](#sa-m12/h-q559-shared-sql-admin-to-entra-only-and-just-in-time-access).
3. **Keep deployments working.** The pipeline identity keeps a write role but loses `listKeys`. Search Bicep for `listKeys()` calls that inject connection strings into app settings, and replace them with the account endpoint plus managed identity.
4. **Migrate the key-based services.** Use the KQL above to list every service still on keys, by user agent and IP. Give each one a managed identity with **Cosmos DB Built-in Data Contributor** (`00000000-0000-0000-0000-000000000002`), or a custom role scoped to its container. In the SDK, swap the key for a `TokenCredential`.
5. **Switch keys off.** When the key-call count reaches zero, set `disableLocalAuth` to true. Assign the built-in Azure Policy "Cosmos DB database accounts should have local authentication methods disabled" with Deny, so nobody can turn keys back on.
6. **Engineer data access becomes an event.** Data-plane assignments are native Cosmos DB resources, not Azure RBAC assignments, so PIM can't time-box them directly. Use a just-in-time workflow that creates a scoped Data Reader assignment with a ticket and removes it later. Better still, tokenise the PAN so the documents hold no card numbers at all.
7. **Guardrails.**
   - Alert on any list-keys, regenerate-keys or SQL role assignment write.
   - Send data-plane diagnostics to Log Analytics.
   - Review access quarterly.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Rotate keys at once | Closes copied keys | Must be sequenced with every key consumer |
| Cosmos DB Operator for engineers | No key or data path | Ad hoc data debugging needs the JIT flow |
| Disable local auth | Entra identity on every request | Old tools and scripts on keys break; migrate them first |
| Policy Deny | Setting can't drift | Exemptions need governance |

#### Follow-up question and quick answer

> **Follow-up:** After `disableLocalAuth`, an engineer with Cosmos DB Operator says they still need to read one document for an incident. What do you give them?
>
> **Quick answer:** A time-boxed, ticketed data-plane assignment: Built-in Data Reader scoped to the one container, created by the JIT workflow and removed after the window. Their reads are then logged with their `AadPrincipalId`, which is the audit trail the issuer lacked.

> 🔗 **Go deeper:** [Entra auth to data services](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings) · [RBAC in one page](#az-governance-policy/h-rbac-in-one-page) · [Role assignment matrix](#sec-managed-identity/h-template-2-role-assignment-matrix-data-plane-per-service-per-environment)

## Azure DocumentDB (MongoDB vCore) and Azure Table Storage (Q693–Q700)

### Q693. Points ledger store for a 30-million-member loyalty platform

> **Scenario.** A hotel group is building a loyalty platform for 30 million members: a points ledger that must never double-credit, member profiles with flexible attributes, and a mobile team fluent in MongoDB. Do you choose Azure Cosmos DB for NoSQL, Azure DocumentDB (formerly Cosmos DB for MongoDB vCore) or Azure SQL Database, and why?

#### Architectural answer

**1. Root cause / core challenge**

"Never double-credit" is a precise requirement. A retried stay-completed event must be rejected by a uniqueness rule. The ledger entry and the balance change must commit together. All three engines can do that, but with different scopes.

- **Azure Cosmos DB for NoSQL.** Learn gives ACID with snapshot isolation only within one logical partition. A transactional batch holds up to 100 operations and 2 MB, and runs for at most 5 seconds. A logical partition holds up to 20 GB and 10,000 RU/s, which is plenty for one member's ledger.
- **Azure DocumentDB.** Learn confirms multi-document ACID transactions across logical and physical shards, with a 30-second maximum lifetime. It supports MongoDB wire protocol versions 5.0 to 8.0, so the team's drivers and skills carry over. It is vCore-priced and scales up, with up to 10 physical shards before a support ticket.
- **Azure SQL Database.** It has unique constraints, full transactions, JSON columns for flexible attributes, and [ledger tables](#sa-m12/h-q599-ledger-tables-for-prize-payout-integrity) for tamper evidence. Nobody on the team knows it.

The hidden trap is multi-region writes. If two regions accept the same retried credit, conflict resolution keeps one ledger entry. The balance document, updated in both regions, conflicts too, and last-writer-wins can keep a balance that no longer matches the ledger. Whatever you pick, the ledger writes in one region.

**2. Production architectural fix**

My choice is **Azure DocumentDB** for both workloads, with a strict ledger pattern.

1. **Model.**
   - `members`: one document per member with flexible attributes.
   - `ledger`: one document per credit or debit, with `_id` set to the idempotency key, for example `stay:{stayId}`.
   - `balances`: one per member.

   30 million members fit one cluster. Learn says no shard key is needed until a database reaches multiple terabytes. When you shard, use hashed `memberId` on ledger and balances, so a member's transaction stays on one shard.
2. **Idempotent credit in one transaction.** Insert the ledger entry and `$inc` the balance in a single session transaction. A duplicate `_id` aborts it, and the handler treats that duplicate-key error as "already applied".
3. **Ordering and replays.** Events come through Service Bus with sessions per member. The consumer is idempotent by construction, so at-least-once delivery is safe. This is the [idempotency-key pattern](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit) at the database edge.
4. **Reconciliation.** A nightly job checks that each balance equals the sum of its ledger entries, and pages on any drift.
5. **Platform.**
   - Enable in-region HA and a cross-region replica for DR.
   - Use Entra ID authentication and private endpoints.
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

**When I'd choose differently:**

- **Cosmos DB for NoSQL** when the platform needs instant elastic scale, a 99.999% multi-region SLA and serverless-style spikes. The equivalent pattern is a transactional batch in the member's partition: create the entry with `id` set to the idempotency key, which returns 409 on a duplicate, then patch the balance with an ETag condition.
- **Azure SQL Database** for the ledger alone when finance demands relational reconciliation, ledger-table tamper evidence, or frequent member-to-member transfers.

**3. Key trade-offs**

| Option | Strength | Weakness |
|---|---|---|
| Azure DocumentDB | Team skills, cross-shard transactions, rich aggregation | 99.995% SLA, one secondary region, vertical scaling |
| Cosmos DB for NoSQL | Elastic scale, 99.999% multi-region | Transactions only inside one partition; new SDK to learn |
| Azure SQL Database | Strongest ledger guarantees | Team unfamiliar; flexible profiles fit less naturally |
| Split: SQL ledger plus DocumentDB profiles | Best of each | Two engines to run and secure |

#### Follow-up question and quick answer

> **Follow-up:** Members can gift points to each other. How do you keep that atomic?
>
> **Quick answer:** In Azure DocumentDB, one multi-document transaction debits one member, credits the other and writes both entries, even across shards. In Cosmos DB for NoSQL the two members sit in different partitions, so you need a saga: a pending transfer, a debit, a credit and a compensation path, each idempotent.

> 🔗 **Go deeper:** [Atomic changes inside one partition](#db-cosmos-modeling/h-3-atomic-changes-inside-one-shopper-s-partition) · [Optimistic concurrency with ETags](#sd-coordination/h-optimistic-concurrency-with-cosmos-db-etags)

### Q694. Aggregations throttling RU-based MongoDB before a vCore move

> **Scenario.** A classifieds marketplace runs Azure Cosmos DB for MongoDB on RU-based throughput, and its heavy aggregation pipelines throttle the site. The team plans a move to Azure DocumentDB, but its migration runbook still relies on the retired Azure Data Studio. Is vCore the right fix, and how do you plan the migration and cutover?

#### Architectural answer

**1. Root cause / core challenge**

In the RU model, every operation is charged in request units against the same provisioned RU/s. That budget is divided across physical partitions. A pipeline that groups or looks up across thousands of listings costs as much as thousands of point reads. It drains the budget, and the site's reads get throttled. Learn's comparison is direct: RU-based Cosmos DB is "optimized for point reads and simple queries", while Azure DocumentDB targets "advanced aggregation pipelines and complex joins".

How to prove it:

- Run each top pipeline, then `db.runCommand({getLastRequestStatistics: 1})` to read its `RequestCharge`.
- Line up the throttling spikes with the pipeline schedules in the diagnostic logs.

So vCore is a good fit for the workload, but it is not isolation on its own. On Azure DocumentDB, aggregations burn the same cluster's CPU as the site. You still separate the two kinds of load.

The runbook is also stale. Azure Data Studio was retired on 28 February 2026. For its MongoDB migration extension, Learn lists the replacement as "pending announcement". For an RU source, the documented route is the **Migrate to DocumentDB** job built into the source account.

**2. Production architectural fix**

1. **Relieve the site now.**
   - Move heavy pipelines to off-peak schedules.
   - Precompute the hottest ones, such as listing counts per category and region, into summary documents.
   - Raise RU/s temporarily if the budget allows.
2. **Assess and size.**
   - Run an offline trial job for representative collections into a test cluster.
   - Replay the top 20 pipelines and measure CPU and latency.
   - Choose the compute tier and shard count. Learn advises scaling up during migration and down afterwards.
3. **Prepare the target.**
   - Learn says the job "doesn't transfer the indexes", so create them first with Microsoft's schema script.
   - The job can't change the shard key. Migrate unsharded, then shard on the target if you need to.
   - Use Entra ID authentication and private networking. With public access disabled, Learn's network bypass mode lets the job connect.
4. **Prepare the source.** Online mode requires continuous backup on the RU account. Learn lists continuous-backup limits for this API, such as unique-index restrictions, so check them before you switch.
5. **Remove TTL indexes during the move.** Learn's DocumentDB migration guidance says to record TTL index definitions and remove them before migration. TTL deletes can stop the no-change window that cutover needs, and can skew validation counts. Re-create them after validation.
6. **Run online, then cut over.** Learn warns there is "no rollback", so rehearse first.
   1. Stop writes.
   2. Select **Cutover** once source and target are in sync.
   3. Validate document counts and hash samples.
   4. Switch the connection string through configuration.
   5. Keep the RU account read-only for a fallback period.
7. **Isolate analytics.** Point the heavy pipelines at a replica cluster, or at precomputed views, not the primary. Check how your driver routes reads to the replica.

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
| Stay on RU, add precompute | No migration | Still pays RU for every ad hoc pipeline |
| Move to Azure DocumentDB | Aggregations priced by compute, full pipeline support | 99.995% SLA, vertical scaling, cutover risk |
| Replica cluster for analytics | Site isolated from reports | Extra cluster cost, replica lag |
| Online migration | Minutes of downtime | Continuous backup on the source, a TTL plan, rehearsal time |

Stay on Cosmos DB, or move to Cosmos DB for NoSQL, if the real need is elastic global scale and the aggregations can move to an analytics store.

#### Follow-up question and quick answer

> **Follow-up:** Can you roll back to the RU account after a bad cutover?
>
> **Quick answer:** Not with the job. Once cutover completes, the sync stops, and there is no reverse replication. Rehearse cutover, keep the source read-only and intact, and have a roll-forward fix plan. If business rules demand a rollback path, dual-write from the application for the fallback window.

> 🔗 **Go deeper:** [Migration tooling status](#db-cheatsheet/h-migration-tooling-status) · [Re-planning after DMS classic](#sa-m12/h-q558-re-planning-a-migration-factory-after-dms-classic) · [Indexing what you query](#db-indexing/h-cosmos-db-index-everything-then-take-it-back)

### Q695. Country code shard key pins one DocumentDB shard

> **Scenario.** A connected-car firm shards its trip collection in Azure DocumentDB on `countryCode`. Two-thirds of trips come from one country, so one shard runs at 95% CPU while the others idle, and per-vehicle queries fan out to every shard. What is wrong with the shard key, and how do you re-shard it live?

#### Architectural answer

**1. Root cause / core challenge**

The key fails both tests: it lacks cardinality and doesn't match the queries.

1. **One value, one logical shard.** Learn says Azure DocumentDB hashes the shard key value. "All documents containing the same value for the shard key belong to the same logical shard." Logical shards "are never split across physical shards". The dominant country is a single logical shard carrying two-thirds of writes and storage, so it lives on one node.
2. **More nodes can't help.** Adding physical shards (one at a time, up to 10 before a support ticket) and running the rebalancer moves whole logical shards. The big one stays whole.
3. **No shard key in the query.** Per-vehicle queries filter on `vehicleId`, so every query goes to every shard and merges the results. Learn also caps data pulled across nodes by one query at 1 GB.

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

- Per-shard CPU metrics in Azure Monitor.
- A `$group` count by `countryCode`.
- The `config.chunks` aggregation from Learn, to see where data lives.
- `explain()` on a per-vehicle query, which shows every shard targeted.

**2. Production architectural fix**

1. **Buy headroom now.** Scale the compute tier up. Learn says this happens "without interruption", and it doesn't move data. It treats the symptom only.
2. **Choose the new key: hashed `vehicleId`.**
   - It has high cardinality.
   - It matches the dominant query, which becomes single-shard.
   - Each vehicle's trips stay together.
   - Learn's guidance keeps a logical shard under 4 TB, and one vehicle's trips are far below that.

   Country-level reports now fan out. Serve them from a summary collection or the analytics store.
3. **Rehearse the re-shard.** Learn documents `reshardCollection` for changing the key. It doesn't document how long it runs or whether it throttles writes. Restore a point-in-time copy to a new cluster at production size, run the command there, and measure duration, CPU and client latency.
4. **Path A: in place.** If the rehearsal is acceptable, scale up, run `reshardCollection` in a low-traffic window, and watch per-shard CPU even out.
5. **Path B: copy and switch.** Use this if the rehearsal shows unacceptable impact.
   1. Create `trips_v2` sharded on hashed `vehicleId`.
   2. Dual-write from the ingestion service with upserts by `_id`.
   3. Backfill history in batches, oldest first.
   4. Validate counts per vehicle, then flip reads with a feature flag and retire the old collection.

   Change streams could replace dual-writes. But multishard change streams are in preview and can't be enabled while the multishard rebalancer is on, so dual-writes are the safer path.
6. **Guardrails.**
   - A shard key review in design approval: cardinality, skew, and query match.
   - An alert when one shard's CPU stays far above its peers.
   - A weekly distribution query.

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
| Scale up only | Minutes, no risk | Skew remains, and the ceiling is the biggest tier |
| `reshardCollection` | One command, no app change | Runtime and impact undocumented, so a rehearsal is required |
| New collection and dual-write | Fully controlled, reversible | App changes, a backfill job, double writes for weeks |
| Hashed `vehicleId` | Even load, single-shard vehicle queries | Country reports fan out |

This is the same lesson as the [whale tenant answer](#sa-m13/h-q649-whale-tenant-pins-one-node-despite-rebalancing): rebalancing moves units, it never splits one.

#### Follow-up question and quick answer

> **Follow-up:** One fleet operator's vehicles send far more trips than the rest. Could `vehicleId` become hot too?
>
> **Quick answer:** Only per vehicle, and one vehicle's trip rate is tiny compared with a country's. Hashing spreads that operator's thousands of vehicles across all shards. Watch logical shard size for long-lived vehicles, and archive old trips to the lakehouse when the collection grows.

> 🔗 **Go deeper:** [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) · [Resharding without downtime](#sd-replication-sharding/h-resharding-without-downtime) · [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem)

### Q696. Public DocumentDB cluster open to every Azure tenant

> **Scenario.** A university exposes its Azure DocumentDB cluster on a public endpoint with the firewall option that admits all Azure services, and the student portal connects as one native admin user. A scan shows the endpoint is reachable from any Azure tenant's VMs. What is the risk, and how do you redesign network access and identity?

#### Architectural answer

**1. Root cause / core challenge**

The scan is right, and Learn says so plainly. The **Allow Azure services and resources to access this cluster** checkbox "allows connections from any Azure service, including from services and hosts in other customer subscriptions". The perimeter is therefore anyone who can rent a VM in Azure. It is the same trap as the PostgreSQL rule in [Q625](#sa-m13/h-q625-allow-azure-services-rule-to-private-access).

The identity side makes it worse:

- **One password guards everything.** The built-in administrative account has full privileges, including user management. If it leaks from the portal's configuration, a log or a developer laptop, an attacker can read every student record from any Azure VM.
- **It persists.** That account can create users, so an attacker can add their own and keep access after you change the admin password.
- **No attribution.** Every portal request runs as the same admin user, so the logs can't tell the portal from a person.

Learn's guidance: private access or narrow IP rules, and separate users for applications.

**How to prove it:**

- The cluster's **Networking** blade shows the checkbox ticked.
- A test VM in a separate subscription you own reaches port 10260, the default port.
- `usersInfo` lists the users that exist and their roles.
- On tiers above M30, diagnostic logs in `VCoreMongoRequests` show request volume by user agent. Learn says these logs aren't available on M30 or lower, or on free tier.

**2. Production architectural fix**

Order matters. Rotating the admin password first would take the portal down, so move the callers before you lock anything.

1. **Contain (day 0).**
   - Create a separate native user for the portal, then switch the portal to it.
   - Next, reset the admin password and store it in Key Vault as a break-glass credential.
   - Run `usersInfo` and drop any user nobody can explain.
2. **Private access.**
   - Add a private endpoint with sub-resource `MongoCluster` and the zone `privatelink.mongocluster.cosmos.azure.com`, linked to the portal's VNet.
   - Give the portal (App Service or Container Apps) VNet integration.
   - Keep the `mongodb+srv` connection string, and check from the portal's VNet that the SRV and node records resolve to private IPs.
   - Allow outbound 10260 in the NSGs.
3. **Close the public door.** Clear the checkbox and remove every firewall rule; Learn says that disables public access. Staff reach the cluster over VPN or a jump host through the private endpoint.
4. **Entra ID authentication.** Learn documents Microsoft Entra ID (OIDC) alongside native auth. Enabling it is non-disruptive and needs no restart.
   - Register the DBAs' Entra identities as administrators through ARM.
   - Add the portal's managed identity as a *non-admin* user with `createUser`. The built-in non-admin roles are cluster-wide: `readAnyDatabase`, or `readWriteAnyDatabase` with `clusterAdmin`. Database- and collection-scoped custom roles for native users exist but are in preview, so check their status before relying on them.
   - When logs show no native logins except break-glass, remove `NativeAuth` from `allowedModes`. Learn says you can disable native auth after provisioning.
5. **Guardrails.**
   - Use a policy or a pipeline check that fails any cluster with a firewall rule or the Azure-services option, plus a diagnostic setting to Log Analytics.
   - Replica clusters manage authentication independently, so repeat the work there.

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
| Private endpoint only | No reachability from other tenants | VNet integration for every caller; staff need VPN or a jump host |
| Entra managed identity | No password to leak; per-identity audit | Learn says a token stays valid until it expires, typically up to 90 minutes after issue, even if the principal is removed |
| Built-in cluster-wide roles | GA and simple | Broader than one database; scoped custom roles are still preview |
| Keep native break-glass | Recovery if Entra fails | One vaulted secret to guard |

#### Follow-up question and quick answer

> **Follow-up:** A contractor's Entra account is disabled during an incident. Is their access to the cluster gone?
>
> **Quick answer:** Not immediately. An existing access token keeps working until it expires. Delete the principal's `users` resource on the cluster and drop its roles, as Learn advises, and run the incident playbook for revoking sessions in Entra as well.

> 🔗 **Go deeper:** [Anatomy of a private endpoint](#az-private-endpoints-dns/h-anatomy-of-a-private-endpoint) · [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings) · [Shared SQL admin to Entra-only](#sa-m12/h-q559-shared-sql-admin-to-entra-only-and-just-in-time-access)

### Q697. Minute partition key throttles impression writes

> **Scenario.** An ad-tech firm logs impressions to Azure Table Storage with the PartitionKey set to the current minute. At 15,000 writes a second it gets 503 Server Busy errors, although the storage account is far below its documented targets. What is the root cause, and how do you redesign the keys?

#### Architectural answer

**1. Root cause / core challenge**

Table Storage has two throughput targets, and the team checked the wrong one.

- **Account target.** Learn gives up to 20,000 entities a second per account, assuming 1 KiB entities.
- **Partition target.** A single partition gets up to 2,000 entities a second, counted the same way.

With the current minute as PartitionKey, every insert in that minute lands in **one partition**. So 15,000 writes a second hit a target of 2,000: 7.5 times over. Learn says that past a partition's limit the service returns 503 (Server Busy) or 500 (Operation Timeout).

Two mechanisms stop the platform rescuing you:

- **A partition can't be split.** Learn explains that a partition can't be load-balanced, because it is the scope of an atomic batch.
- **Load balancing works on key ranges.** A node serves *ranges* of partitions, and the service splits a hot range across nodes. Learn names this the **append-only** anti-pattern: keys that follow the clock put all inserts in the last partition of the range. Even an hour or date key would fail the same way.

The account is also not "far below" its target. 15,000 writes a second is 75% of the account target, and every read and scanned entity counts against it too.

**How to prove it:**

- In the **Transactions** metric, split by `ResponseType`, you see `ServerBusyError`. You don't see `ClientAccountRequestThrottlingError`, which is the response type for account-level throttling.
- Log the PartitionKey of every 503 on the client (inserts carry it in the body, not the URI). All of them carry the current minute.

```mermaid
flowchart LR
  A["15,000 impressions<br/>per second"] --> B{"PartitionKey"}
  B -->|"Current minute"| C["One partition<br/>target 2,000 per second"]
  C --> D["503 Server Busy"]
  B -->|"Bucket first, then minute"| E["32 partitions<br/>about 470 per second each"]
  E --> F["Ranges split<br/>across nodes"]
```

**2. Production architectural fix**

1. **Stop the retry storm.** Keep the SDK's exponential backoff and bound the writers' parallelism. Put Event Hubs in front of the writers if it isn't there already, so a 503 means a short delay, not lost impressions.
2. **Re-key with the bucket first.** Use PartitionKey `{bucket:00}_{yyyyMMddHHmm}`, where bucket = hash(impressionId) mod 32.
   - 15,000 / 32 ≈ 470 writes a second per partition, about a quarter of the target. That headroom is illustrative; size it from your load test.
   - The bucket must lead the key. `202612111504_07` would keep all the hot keys next to each other in one range.
   - RowKey = event ticks plus impressionId, so the key is unique and safe to retry.
3. **Batch per partition.** Group each flush by PartitionKey into entity group transactions of up to 100 entities (under 4 MiB). One batch is one billable transaction and one round trip. Learn still counts all 100 entities against the throughput targets.
4. **Plan the account ceiling.** Map the buckets to two storage accounts now (buckets 0–15 and 16–31), so growth adds accounts rather than another redesign.
5. **Reads fan out.** "Impressions for minute M" becomes 32 parallel partition queries. That is fine for dashboards, but measure it.
6. **Guardrail.** Alert on any `ServerBusyError`, and load-test new key schemes at 2× peak before launch.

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

- **More buckets** spread writes but multiply read fan-out. Choose the smallest count that keeps peak load under about half the partition target.
- **Hashing by campaign instead of impressionId** keeps campaign reads cheap, but a viral campaign recreates the hot partition. Use a campaign-plus-bucket key only if reads need it.
- **Table Storage at all.** Learn suggests blobs for data that is written in batches and read in ranges. If impressions are only ever aggregated, Event Hubs Capture to Blob or a time-series store may suit them better than Table Storage.

#### Follow-up question and quick answer

> **Follow-up:** Why not use a random GUID as PartitionKey and be done with it?
>
> **Quick answer:** Writes spread perfectly, but every query by time becomes a full table scan, and Learn counts scanned entities against the same throughput targets. A bounded bucket count keeps both sides predictable: N parallel partition queries per minute.

> 🔗 **Go deeper:** [Hot-key fixes](#sd-replication-sharding/h-hot-key-fixes) · [Synthetic partition keys](#db-cosmos-partitioning/h-synthetic-partition-keys) · [Azure Table Storage](#azs-storage/h-azure-table-storage)

### Q698. Barcode search scans two billion audit events

> **Scenario.** A parcel-locker network stores 2 billion audit events in Azure Table Storage and lets support staff search by parcel barcode, which is not a key property. Searches now take minutes, return a few rows per continuation token and sometimes time out. Why, and do you add index tables or move the workload?

#### Architectural answer

**1. Root cause / core challenge**

Learn says Table Storage "does not create any secondary indexes": only PartitionKey and RowKey are indexed. A filter on `Barcode` is therefore a **table query**, the least efficient kind, and it scans every entity in every partition.

The paging behaviour follows from the documented query limits:

- **Per request:** a response returns at most 1,000 entities and runs for at most five seconds.
- **Continuation tokens:** a token comes back when the query hits either limit, or when it crosses a partition boundary. Learn says a response can contain **no results but still return a token**.
- **A whole request** gets 30 seconds, including scheduling, so slow pages hit client timeouts.

That is why support sees a few rows per page: most pages are spent scanning partitions that hold nothing.

The arithmetic shows it can't be tuned away. Learn counts *scanned* entities, not returned ones, against the account target of up to 20,000 entities a second. One full search of 2 billion entities therefore needs at least 2,000,000,000 / 20,000 = 100,000 seconds, about 28 hours, at the whole account's budget. Meanwhile it competes with locker writes, which is how a support search can throttle production.

**How to prove it:**

- `StorageTableLogs` shows each search as a long chain of Query Entities calls, many with near-empty response bodies.
- Throttling rises in the **Transactions** metric while support is busy.

**2. Production architectural fix**

1. **Now.** Disable the free-form barcode search, or limit it to one locker's partition and a date range, so it can't scan the table.
2. **Add an index table: the right answer if support searches only by exact barcode.**
   - Use Learn's inter-partition secondary index pattern: a `ParcelEvents` table with PartitionKey = barcode and RowKey = inverted ticks plus eventId, so the newest events come first.
   - Store a **copy** of the event fields support needs, not just a pointer. Learn notes that one query against duplicated data beats an index lookup followed by a second read.
   - A search becomes one partition query that scans a handful of entities.
3. **Write path.** An entity group transaction can't span the two partitions.
   - Write both rows from the ingest pipeline as idempotent upserts with deterministic keys.
   - Alternatively, use Learn's eventually consistent transactions pattern: a queue and a worker that retries until both rows exist.
   - Support can tolerate seconds of lag.
4. **Backfill the 2 billion.** Run a throttled job over the main table's partition ranges, or replay from an archive if events also land in Blob. Budget it against the account target. At an illustrative 5,000 entities a second the backfill takes about 4.6 days, so run it off-peak.
5. **Move the workload if the questions are wider.** Partial barcodes, "failed opens at locker 17 last week" or free text need a real query engine.
   - Stream events through Event Hubs into a store built for search: Azure AI Search for text and faceting, or Azure Data Explorer for time-series audit queries.
   - Keep Table Storage as the cheap system of record.
6. **Guardrail.** In code review, reject any production query that has no PartitionKey equality.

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
| Index table | Cheapest; same service; exact lookups in milliseconds | Second write per event, eventual consistency, a multi-day backfill |
| Azure AI Search or Data Explorer | Rich queries, partial matches, aggregations | New service, ingestion pipeline and ongoing cost |
| Cosmos DB for Table | All properties indexed by default; same SDK | Provisioned capacity for 2 billion entities, and a migration |

Index table for one exact-match question; move the workload when the questions multiply.

#### Follow-up question and quick answer

> **Follow-up:** One barcode gets thousands of events from a broken locker retrying. Does the index table get a hot partition?
>
> **Quick answer:** Its write rate is bounded by one parcel's events, far below the partition target of 2,000 a second, so writes are fine. Reads stay one-partition too. Cap the page with `maxPerPage`, and dedupe the retries at ingest so support isn't paging through noise.

> 🔗 **Go deeper:** [Indexes: the price of fast reads](#sd-storage-engines/h-10-indexes-the-price-of-fast-reads) · [Querying across services: three patterns](#services-data/h-querying-across-services-three-patterns)

### Q699. Leaked two-year SAS on 3,000 field devices

> **Scenario.** A water utility's field-service app gives technicians' phones account-key SAS tokens for Azure Table Storage with a two-year expiry, and one leaks in a support ticket. How do you contain it without breaking 3,000 devices, and how do you redesign table access so the next leak is small?

#### Architectural answer

**1. Root cause / core challenge**

Learn says a SAS "is not tracked by Azure Storage in any way": the service only checks the signature, so there is no list to remove one token from. An account-key SAS can be revoked in only two ways:

- **Stored access policy.** If it is a service SAS tied to a policy (its query string carries `si=`), delete or rename that policy on the table. Learn says this immediately affects every SAS tied to it. A table holds at most five policies, and an account SAS can't use one.
- **Key rotation.** Otherwise, regenerate the account key that signed it. Learn says this revokes every account and service SAS signed with that key.

The design fault: one key, two-year tokens and no per-device identity, so killing the leaked token kills 3,000 phones.

Assess before acting:

- Decode the leaked token's `sp` (permissions), `tn`, `spk`/`epk` range and `se` (expiry). Read-only access to one region is a different emergency from write and delete on every table.
- For a SAS, the authentication hash in `StorageTableLogs` names the signing key (key1 or key2) plus a SHA-256 of the signature. Hash the leaked signature and search for it by `CallerIpAddress` to see whether anyone else has used it.

**2. Production architectural fix**

1. **Decide the speed.** If the logs show use from unknown addresses, or the token can write or delete, regenerate the signing key now and accept the outage: data integrity beats availability. Otherwise run steps 2–4 within days, watching the logs hourly.
2. **Ship a token broker first.**
   - Technicians sign in with Microsoft Entra ID; the app asks a broker API for a SAS of about an hour (illustrative), limited to the technician's partition range and role.
   - The broker signs with the *other* account key, read from Key Vault through managed identity.
   - Force the app update through MDM.
3. **Move server-side callers off keys.** Backends using the doomed key move to Entra ID with Storage Table Data roles first, or rotation breaks them.
4. **Rotate.** When the logs show traffic signed with the old key has dropped to stragglers, regenerate that key. The leaked token dies, and stragglers get a forced-update prompt.
5. **Redesign so the next leak is small.**
   - **User delegation SAS.** Learn now documents it for Table Storage from service version 2025-07-05. It is signed with Entra credentials, revoked by revoking user delegation keys, and the key lives at most seven days. From the same version it can be bound to one end user's object ID, who must then present their own Entra token; test that for tables first.
   - The .NET `TableSasBuilder` (Azure.Data.Tables 12.13) still signs only with a shared key, so check SDK support.
   - Better still for writes: the phone calls the broker or BFF, which writes with its managed identity.
6. **Guardrails.**
   - A SAS expiration policy and a key expiration policy on the account.
   - Find remaining account-key callers with Learn's Prevent Shared Key guide, then set `AllowSharedKeyAccess` to false. That guide lists user delegation SAS as allowed for Blob only, so test tables first.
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

- **Rotate now:** certain containment, a fleet outage until the update lands. **Staged:** no outage but days of exposure; acceptable only for a narrow, read-only, unused token.
- **Short SAS** adds a broker dependency; cache tokens and renew well before expiry, as Learn advises.
- **BFF writes** give validation and audit, at the cost of proxy capacity.

#### Follow-up question and quick answer

> **Follow-up:** Why not just create a stored access policy now and revoke through it next time?
>
> **Quick answer:** It helps only for tokens issued from now on that reference it. Existing ad hoc tokens can't be attached. With five policies per table you can only group devices into cohorts, so one revocation still hits a fifth of the fleet. Short-lived, user-bound tokens shrink the blast radius far more.

> 🔗 **Go deeper:** [Pattern: Valet Key](#dp-claim-check-async/h-pattern-valet-key) · [Leaked root SAS key shared by 40 apps](#sa-m06/h-q266-leaked-root-sas-key-shared-by-40-apps) · [One leaked certificate for 25,000 thermostats](#sa-m06/h-q275-one-leaked-certificate-for-25-000-thermostats)

### Q700. Device registry outgrows Table Storage

> **Scenario.** A SaaS device registry on Azure Table Storage now needs atomic updates of a device and its certificates stored under different PartitionKeys, secondary indexes and a second region. Do you stay on Table Storage with workarounds, move to Azure Cosmos DB for Table, or redesign on Azure Cosmos DB for NoSQL, and why?

#### Architectural answer

**1. Root cause / core challenge**

Each requirement collides with a documented limit.

- **Atomicity.** Entity group transactions are Table Storage's "only built-in mechanism" for atomic updates. They work only within one PartitionKey, with up to 100 entities and less than 4 MiB. A device and its certificates under different PartitionKeys can't change together.
- **Secondary indexes.** There are none. Only PartitionKey and RowKey are indexed.
- **Second region.** GRS or GZRS copies data *asynchronously* to the paired region. You can read the secondary only with RA-GRS or RA-GZRS, and it is **read-only** until a customer-managed failover, which can lose recent writes. Learn's 15-minute RPO promise (geo priority replication) is for block blobs, not tables.

Cosmos DB fixes the second and third, not the first: its transactions are also scoped to one logical partition key. The **key design** is the real fix whichever store you pick.

**2. Production architectural fix**

1. **Re-key around the unit of change.**
   - PartitionKey = deviceId, with the device as one row and each certificate as `cert_<thumbprint>` in the same partition.
   - That alone gives atomic device-plus-certificate updates, even on Table Storage.
2. **Weigh the three options.**
   - **Stay on Table Storage.** Re-key, add index entities (eventually consistent) and use RA-GZRS for a read-only DR copy. This works only if the second region never needs to accept writes.
   - **Cosmos DB for Table.** Same SDK, all properties indexed by default, global distribution and five consistency levels. Learn lists real gaps: no change feed in the SDKs, no stored access policies, results not sorted by key, RowKey limited to 255 bytes and batches to 2 MB, and provisioned capacity paid from creation. Its own overview points high-scale workloads to the NoSQL API.
   - **Cosmos DB for NoSQL: my recommendation.**
     - One container partitioned by `/deviceId`, holding the device document and its certificate documents.
     - Transactional batch gives ACID with snapshot isolation within the partition: up to 100 operations, 2 MB and 5 seconds.
     - Queries by tenant, model or firmware use the default indexing; exclude PEM bodies from it to save RUs.
3. **The thumbprint lookup.** Device authentication looks up "which device owns this thumbprint" on its hot path, and that should be a point read, not a cross-partition query.
   - Keep a read-only copy partitioned by `/thumbprint`. Learn's global secondary indexes do this, synced through the change feed: eventually consistent, with a 50–100% RU surcharge on replaces and deletes. The Cosmos DB team announced them as generally available in June 2026; a change feed processor writing a `certIndex` container does the same job.
   - Learn says unique keys are scoped to one logical partition, so they can't enforce a thumbprint across devices. Reserve it instead: create a document with id = thumbprint in a container partitioned by `/id` first. A 409 means the thumbprint is already taken.
4. **Regions.** Add a second read region, with service-managed failover and one write region. Turn on multi-region writes only if devices must register locally, because registry updates then need a conflict policy.
5. **Migrate.** Table Storage has no change feed, so dual-write with idempotent upserts, backfill partition by partition, and reconcile on `Timestamp` ranges before switching reads.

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

| Option | Atomic device and certs | Secondary lookups | Second region | Main cost |
|---|---|---|---|---|
| Table Storage, re-keyed | Yes, within the partition | Index entities, eventual | Read-only, async | Index plumbing |
| Cosmos DB for Table | Yes, within the partition | Automatic | Multi-region | No change feed; provisioned spend |
| Cosmos DB for NoSQL | Yes, transactional batch | Indexes plus change feed views | Multi-region, tunable consistency | SDK rewrite; RU modelling |

Choose Cosmos DB for Table only for a lift-and-shift with no new event-driven needs. Choose NoSQL when the registry is becoming a platform.

#### Follow-up question and quick answer

> **Follow-up:** One tenant's gateway owns 400,000 sensors registered as child devices. Does `/deviceId` still hold?
>
> **Quick answer:** Yes, if each sensor is its own device document. The gateway partition then holds only the gateway and its certificates. Don't embed children in the gateway's partition: it would approach the 20 GB logical-partition limit and concentrate RU/s. Hold the gateway-to-child relationship as a property, and query it through the index.

> 🔗 **Go deeper:** [Atomic changes inside one partition](#db-cosmos-modeling/h-3-atomic-changes-inside-one-shopper-s-partition) · [Materialised views with the change feed](#db-cosmos-modeling/h-materialised-views-with-the-change-feed) · [Multi-region and disaster recovery](#sd-multi-region)


> **Module 14 is complete.** Module 15 (cloud data warehouses, Snowflake and analytics, Q701–Q750) comes next; its titles are in [Index Part 3](#sa-index-3/h-module-15-cloud-data-warehouses-snowflake-analytics-q701-q750).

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
