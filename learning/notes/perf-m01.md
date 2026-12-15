---
title: Module 1 answers · Database and data architecture performance (Q1–Q52)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full architectural answers to the Module 1 performance engineering scenarios at Solution Architect and Enterprise Architect level, covering sharding and partitioning, replication lag and consensus, hot accounts and contended stock, CQRS and projection lag, polyglot persistence, and global read and write locality, each with the root cause, the production fix, the trade-offs and where the fix stops working, and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 1 of the performance engineering interview bank. The scenarios cover sharding and partitioning, replication lag and consensus, hot accounts and contended stock, CQRS and projection lag, polyglot persistence, and global read and write locality, drawn from banking, e-commerce and social networks.

**All 52 answers are here: Q1–Q52.** 30 are pitched at Solution Architect level and 22 at Enterprise Architect level; each answer says which. The next module continues in [Module 2 answers](#perf-m02). The titles are also listed in the [master index](#perf-index/h-module-1-database-and-data-architecture-performance-q1-q52).

Product behaviour, defaults, limits, versions and dates were checked against Microsoft Learn and other official documentation in December 2026, and the pages relied on are listed under Sources. Where a scenario assumes something the documentation does not confirm, the answer says so. Anything that could not be confirmed is marked "check the current docs", and snippets marked "shape only" show the idea rather than a tested script. Timings, volumes and ratios not in a scenario are illustrative. No prices are given apart from the scenarios' own figures. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **Level and domain** | Solution Architect or Enterprise Architect, and the industry. |
| **In plain English and analogy** | The problem with no jargon, then an everyday scene that works the same way, and where that comparison breaks. |
| **1. Root cause / core challenge** | The resource that saturates first, the hidden limit or coupling, and how to prove it with a metric, trace, query or load test. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail. Enterprise Architect answers add the standard, funding model or governance that makes it stick across teams. |
| **3. Key trade-offs** | What the fix costs, ending with where it stops working. |
| **Edge cases and exceptions** | The odd inputs, races and platform exceptions that bend the answer, and what to do about each. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

Some root-cause sections end with a **worked example** that puts the scenario's numbers through the sums. Each section ends with a **mini-challenge**, and the page ends with an eight-question quiz.

> **Interview tip:** Answer out loud before you read. Spend 30 seconds naming the resource that saturates first and putting a number on it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## Sharding and partitioning strategy (Q1–Q9)

### Q1. Celebrity go-live melts one follower partition

> **Scenario.** A short-video social app stores follower edges in Azure Cosmos DB partitioned by `/creatorId`. When a creator with 48 million followers goes live, follow writes and follower-count reads all land on one logical partition, which cannot exceed 10,000 RU/s. Follow p99 climbs from 12 ms to 2.4 s with 40% of requests throttled, while the container's other 180 physical partitions sit idle. How do you re-key the edge store for both the write and read paths, and what does each option cost in fan-out?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** when one hugely popular creator goes live, every "follow" tap for that creator queues at one small slice of the database, while the rest of it sits idle. Fans see a spinning button and give up, and the creator's biggest moment, the one that pulls new users in, looks broken.

**The everyday analogy:** a cricket ground has 181 turnstiles, but the ticket rule sends every fan of the star batter through Gate 7. On match day Gate 7 has a queue down the road while 180 gates stand empty, and hiring more stewards for the ground doesn't help, because they're posted at the other gates. The fix is to send fans by their own seat number, which spreads them across every gate. Where the analogy breaks: a real steward can walk over to Gate 7; Cosmos DB can never give one logical partition more than 10,000 RU/s, however much you pay.

#### Architectural answer

**1. Root cause / core challenge**

The key matches one read pattern ("list this creator's followers") and nothing else. Learn is explicit: a physical partition serves at most 10,000 RU/s, and because a logical partition lives on exactly one physical partition, **a logical partition has the same 10,000 RU/s ceiling**. Provisioned throughput is split evenly across physical partitions, so the other 180 partitions' budget can never help this creator, however much you buy.

Do the arithmetic (illustrative; measure the real charge per request). If a small indexed edge write costs about 10 RU, the ceiling is about 1,000 follows a second for one creator. A go-live burst of 4,000 follows a second needs 40,000 RU/s: four times the ceiling. Worse, the follower count is probably a `COUNT` over the same partition, and each one scans millions of edges in the very partition the writes need. The 2.4 s p99 is the SDK's throttling retries stacking up behind 429s.

One trap: **hierarchical partition keys alone do not fix this.** Learn says HPK co-locates all items with the same first-level key on one physical partition until storage forces a split at 50 GB. Forty-eight million edges of about 300 bytes is roughly 14 GB, so `/creatorId` then `/followerId` would still sit on one 10,000 RU/s partition.

**How to prove it:** the `NormalizedRUConsumption` metric split by `PartitionKeyRangeId` shows one range at 100% and the rest near zero; `CDBPartitionKeyRUConsumption` names the hot key.

**2. Production architectural fix**

Separate the three access patterns. Each gets the key that suits it.

1. **Stop the bleeding.** Serve the count from a cache with a 5-second TTL, and remove every `COUNT` query from the request path.
2. **Write path: key by the follower.** Make `follows` partitioned by `/followerId`, with `id` set to the `creatorId`. A go-live burst comes from millions of distinct followers, so it spreads across all 181 partitions by itself. "Am I following this creator?" becomes a point read of about 1 RU.
3. **Fan-out list: a bucketed copy.** Store a property `creatorBucket = creatorId + "-" + (hash(followerId) mod 64)` on each edge. Build a global secondary index (GA since June 2026) partitioned on `/creatorBucket`. Writes go only to the source container; the platform syncs the index from the change feed. Listing all followers for notification fan-out costs 64 targeted queries. That is fine, because fan-out is a background job.
4. **Count path: sharded counters.** A change feed processor aggregates follow and unfollow events and applies a delta every second to one of 16 counter items per creator (`count-{creatorId}-{k}`). Reading the total is 16 point reads, about 16 RU. Cache the result for a few seconds, and show "48.2M", which is what the UI wants anyway.
5. **Guardrail.** Alert when any partition key range holds above 80% normalised RU for 5 minutes, and load-test a 48-million-follower go-live.

```mermaid
flowchart LR
  F["Follow API"] --> S["Azure Cosmos DB<br/>follows by followerId"]
  S --> CF["Change feed"]
  CF --> G["Global secondary index<br/>by creatorBucket, 64 buckets"]
  CF --> AGG["Counter aggregator<br/>1-second deltas"]
  AGG --> C["16 counter items<br/>per creator"]
  G --> N["Go-live notifier<br/>64 targeted queries"]
  C --> R["Profile API<br/>cached count"]
```

```csharp
// shape only - check the current docs
static string Bucket(string creatorId, string followerId, int n = 64)
{
    uint h = XxHash32.HashToUInt32(Encoding.UTF8.GetBytes(followerId));
    return $"{creatorId}-{h % (uint)n}";
}
// source item: { id: creatorId, followerId, creatorId,
//                creatorBucket: Bucket(creatorId, followerId) }
```

Use a stable hash, never `string.GetHashCode()`, which changes between processes.

**3. Key trade-offs**

| Path | Option | Fan-out cost | What you give up |
|---|---|---|---|
| Write | Key by `followerId` | 1 write plus index propagation | Follower list is eventually consistent |
| Follower list | GSI with 64 buckets | 64 queries per full scan | Index RU and storage; 50-100% surcharge on replaces and deletes |
| Count | 16 sharded counters | 16 point reads, cached | Count lags by about 1-5 s |
| Count | Single counter item | 1 read | Recreates the hot spot at 10,000 RU/s |

Bucket count is a trade: 64 buckets give the hottest creator a ceiling of about 640,000 RU/s, but every small creator also pays 64 queries per list. Some teams bucket only creators above a follower threshold.

**Where this stops working:** if a single follower writes at extreme rates (bots following thousands of accounts a second), the follower key becomes the hot spot. At that point admission control and rate limits at the API win, not keys.

**Edge cases and exceptions:**

- **Unfollows that never arrive.** In latest-version mode the change feed doesn't surface deletes, so a hard-deleted follow edge never reaches the counter and the count only ever goes up. Mark unfollows as soft deletes with a short TTL, or read the feed in all versions and deletes mode.
- **Changing the bucket count later.** Moving from 64 to 128 buckets changes `hash mod n` for about half the edges. Write a second property alongside the first, build a second index from it, and switch readers once it has caught up; never recompute buckets in place.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep `/creatorId` and simply raise RU/s or turn on burst capacity?
>
> **Quick answer:** Extra RU/s goes to the other physical partitions, never above 10,000 RU/s for one logical partition. Burst capacity applies only to partitions provisioned below 3,000 RU/s, bursts to 3,000 RU/s at most, and isn't guaranteed. Neither changes the ceiling; only the key does.

> 🔗 **Go deeper:** [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem) · [Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys) · [Q658. One votes document throttles a live quiz](#sa-m14/h-q658-one-votes-document-throttles-a-live-quiz)

### Q2. Resharding orders from 16 to 64 before peak

> **Scenario.** A fashion marketplace runs its order store on 16 hash-sharded Azure SQL databases behind a client-side shard map. Black Friday forecasts nine times today's 4,000 orders a second, and the busiest shard already peaks at 78% of its log write rate. The team must reach 64 shards within six weeks, with no write freeze longer than 30 seconds. How do you plan the split, the dual-routing window and the cut-over, and how do you prove the headroom before the event?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the order system is about to get nine times busier, and its busiest database is already near its write limit. Miss the deadline and checkout crawls on the most valuable day of the year. The hard part isn't adding databases; it's moving live orders while shoppers keep buying.

**The everyday analogy:** a busy library moving into a building four times the size can't close for a month. It moves one shelf range a night, and the catalogue says which building holds each range. A librarian at the old building refuses returns for a range that has moved and points you across the road. Where the analogy breaks: books don't change while they're on the van, but your orders do, so each range needs change streaming to catch up before the flip.

#### Architectural answer

**1. Root cause / core challenge**

First, check whether 64 shards is even enough. It isn't, on its own.

- Peak: 9 × 4,000 = **36,000 orders a second**.
- Load per shard rises by 9 ÷ 4 = **2.25 times** (nine times the traffic over four times the shards).
- The busiest shard is at 78% of its log rate today, so it lands at 0.78 × 2.25 = **about 176%**. Azure SQL's log rate governor delays log generation (wait type `LOG_RATE_GOVERNOR`), so orders queue and p99 explodes long before CPU looks busy.

To finish at 60% log rate with headroom, the busiest shard needs 0.78 × 9 ÷ 0.6 = **11.7 times** today's per-shard log capacity. The split gives 4 times. The rest must come from bigger shards (a higher log rate per database: Hyperscale, for example, publishes 100 or 150 MiB/s depending on hardware), from fewer log bytes per order, or from fixing skew. Find out why one shard is busier than the average first. A hot seller or a poorly spread hash range moves with the split.

**How to prove it:** `avg_log_write_percent` in `sys.dm_db_resource_stats` per shard, and `LOG_RATE_GOVERNOR` waits at peak.

**2. Production architectural fix**

1. **Split by quartering hash ranges.** Each old shard's range divides into four, so shard 3 feeds new shards 3, 19, 35 and 51. One quarter stays in place, and only three quarters move. Move to about 4,096 virtual buckets in the shard map now, so the next reshard is a mapping change, not a re-hash.
2. **Don't rely on the split-merge tool.** Learn still documents it, but it ships as Azure Cloud Services web and worker roles, and the Cloud Services (classic) model retired on 31 August 2024, so check whether you can still deploy it. Build a copy-and-catch-up mover instead:
   - bulk-copy each moving range to its new shard;
   - stream changes with change tracking or CDC until the target is seconds behind.
3. **Fence every write.** Each shard holds a small `range_ownership` table. The insert procedure rejects writes for ranges it doesn't own. A client with a stale map gets a "moved" error, reloads the map and retries. This is what makes the dual-routing window safe: there are never two writable owners.
4. **Cut over one range at a time**, at night:

```mermaid
sequenceDiagram
  participant M as Mover
  participant SM as Shard map
  participant O as Old shard
  participant N as New shard
  M->>SM: Mark range offline, epoch v41
  M->>O: Revoke ownership, drain in-flight writes
  M->>N: Apply last changes, compare counts and checksums
  M->>N: Grant ownership
  M->>SM: Map range to new shard, epoch v42, online
  Note over M,N: Freeze target under 10 s, hard abort at 25 s
```

   Forty-eight ranges move, at four to eight a night, which takes about two weeks. Each move has a one-command rollback until the old copy is deleted a week later.
5. **Close the rest of the gap.** Scale every shard to the tier with the log rate your sums need, and cut log bytes per order: drop unused indexes, compress rows and move the order-event audit trail to an append-only store.
6. **Prove the headroom (week 5).** Replay production-shaped traffic, with real seller and customer skew, at 1.2 × 36,000 = 43,200 orders a second. Pass criteria: every shard below 70% log write, order-write p99 inside budget, and no `LOG_RATE_GOVERNOR` waits above a set threshold. Kill one shard's primary during the test and record the recovery. Week 6 is a change freeze.

If any reporting uses elastic query against the shard map manager (`SHARD_MAP_MANAGER` data sources), plan its replacement: Learn says that mode reaches end of support on 31 March 2027.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Range-at-a-time cut-over | Freeze stays under 30 s per range | Two weeks of nightly operations |
| Fencing table in each shard | Stale clients can't corrupt data | One extra lookup per write |
| Scale up as well as out | Reaches 11.7 times capacity | Higher unit cost per shard |
| 128 shards instead | Smaller units | Twice the operations, and more fan-out for cross-shard reports |

**Where this stops working:** if one seller or key alone needs more than a single shard's log rate, no amount of splitting helps. That key needs its own sub-sharding or an append-only write path.

**Edge cases and exceptions:**

- **Transactions straddling the fence.** A batch job that opened a transaction before ownership was revoked can try to commit after it. "Drain" must mean waiting for, or killing, open transactions on that range before the new shard is granted ownership.
- **Per-shard identity values.** If order IDs come from each shard's own `IDENTITY` column, copied rows can collide with new inserts on the target. Switch to globally unique IDs, or sequences with disjoint ranges, before the first move.

#### Follow-up question and quick answer

> **Follow-up:** Why not dual-write to old and new shards during the window instead of fencing?
>
> **Quick answer:** Dual writes without a distributed transaction diverge on partial failure, and you'd have to reconcile them during peak preparation. One owner per range, plus change streaming and a short fenced flip, gives the same availability with a single source of truth.

> 🔗 **Go deeper:** [Resharding without downtime](#sd-replication-sharding/h-resharding-without-downtime) · [Azure SQL sharding: the shard map](#sd-replication-sharding/h-azure-sql-sharding-the-shard-map) · [Q561. Log rate ceiling throttles a call-record loader](#sa-m12/h-q561-log-rate-ceiling-throttles-a-call-record-loader)

### Q3. Account history query fans out to 32 shards

> **Scenario.** An instant-payments processor distributes its payments table on an Elastic cluster in Azure Database for PostgreSQL by `payment_id`. Single-payment lookups take 3 ms, but the "all payments for this account in the last 90 days" query fans out to all 32 shards, runs at 6,000 queries a second and has a p99 of 1.8 s, starving the authorisation path of connections. Do you redistribute by account, co-locate with the accounts table or keep a second distributed copy, and what does each do to the hottest accounts?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** when a customer asks for their last 90 days of payments, the database has to search all 32 of its sections. Those searches hog the connections that card authorisations need, so a payment at the till slows down because somebody opened a statement screen.

**The everyday analogy:** a post office at Diwali files every parcel by tracking number across 32 sorting bins. A customer asks for "everything addressed to me", so a clerk walks to all 32 bins. When dozens of clerks are doing that at once, the express counter has nobody left to serve it. Where the analogy breaks: the database searches the 32 bins in parallel, not one after another, so the cost shows up as held connections and a slow-bin tail, not walking time.

#### Architectural answer

**1. Root cause / core challenge**

Elastic clusters are managed Citus. A query that filters on the distribution column routes to one shard. Anything else runs in parallel across all shards. So 6,000 history queries a second become **6,000 × 32 = 192,000 shard tasks a second**.

Little's law explains the starvation. If the mean history latency is 0.4 s (illustrative, against the 1.8 s p99), about 2,400 history queries are in flight at once. Each can hold connections to several worker nodes. Authorisation shares the same nodes, the same pooler and the same connection limits, so it waits behind them. The p99 is set by the slowest of 32 shards on every query (see Q4 for the arithmetic).

The real error is a key chosen for the write (`payment_id` spreads inserts perfectly) without asking which reads matter.

**How to prove it:** check `pg_stat_activity` on the coordinator and workers, grouped by `application_name` and query, and compare connections held by history against authorisation. Run `EXPLAIN` on the history query: it shows a task per shard.

**2. Production architectural fix**

1. **Bulkhead now.** Give history its own database role and pool with a hard cap: for example, 200 connections through the PgBouncer endpoint on port 8432, while authorisation keeps a reserved pool. Add a statement timeout, and return the first page only (`LIMIT 50` with keyset pagination). Authorisation recovers within the hour, even while history stays slow.
2. **Prune by time.** Make the payments table a time-partitioned distributed table (monthly partitions), so the 90-day query reads three partitions per shard, not seven years.
3. **Phase 1, a second copy keyed by account.** Create `payments_by_account`, distributed by `account_id` and co-located with `accounts`. Feed it from the outbox or logical replication. History becomes a single-shard query: 32 times fewer tasks. Authorisation code doesn't change. Isolate it further on the cluster's read replica (Learn: one replica is supported today).
4. **Phase 2, co-locate the system of record.** If authorisation itself needs account balance and payment in one transaction, redistribute `payments` by `account_id`, co-located with `accounts`. Then:
   - a debit and its payment row commit in one shard transaction;
   - embed the account's hash bucket in the payment reference, so a lookup by `payment_id` still routes to one shard: 3 ms becomes about 3 to 4 ms, not a fan-out.

   Redistributing a large live table is heavy: rehearse it on a copy, and check the current docs for which Citus functions (such as `alter_distributed_table`) are online on elastic clusters.

```sql
-- shape only - check the current docs
SELECT create_distributed_table('payments_by_account',
       'account_id', colocate_with => 'accounts');
SELECT payment_id, amount, created_at
FROM payments_by_account
WHERE account_id = $1 AND created_at >= now() - interval '90 days'
ORDER BY created_at DESC LIMIT 50;
```

5. **Guardrail.** Track the share of queries that fan out. Alert if any query class above 100 queries a second hits more than one shard.

**What happens to the hottest accounts.** A payment-service-provider settlement account carrying, say, 3% of all payments (illustrative) puts 3% of traffic on one shard under an account key, plus everything else that hashes there. The rebalancer moves whole shards, not rows, so it can't spread one account. Options:

- move that shard to a quieter node;
- isolate the account onto its own shard if the tenant-isolation function is supported (check the current docs);
- serve whale history from a separate read model with a different key, such as `(account_id, day)`.

**3. Key trade-offs**

| Option | History query | Hot accounts | Cost |
|---|---|---|---|
| Keep `payment_id`, bulkhead only | Still fans out to 32 | Spread perfectly | Cheapest; p99 stays high |
| Second copy by account | 1 shard | One shard per whale | Double writes, seconds of lag, storage |
| Redistribute and co-locate | 1 shard, local joins | Whale pins one shard for everything | Risky migration; best long term |

The copy lags, so a customer who just paid may not see the payment. Merge the session's own recent payment IDs from the primary path.

**Where this stops working:** if one account's write rate approaches a single node's limit, account co-location fails for that account. It needs sub-accounts or a separate ledger design (see Q19).

**Edge cases and exceptions:**

- **Back-dated payments.** Chargebacks and corrections can carry an old `created_at`, landing in a monthly partition you may already have detached for archiving. Keep partitions attached for the full correction window, and alert on inserts into closed months.
- **"Last 90 days" at midnight.** `now() - interval '90 days'` is a rolling moment, not 90 calendar days, so a customer checking just after midnight in their own zone sees a partial first day. If the product means calendar days, compute the start of that day in the customer's zone and convert it to a timestamp, so pruning still works.

#### Follow-up question and quick answer

> **Follow-up:** Elastic clusters can scale out to 20 nodes from the portal. Why not add nodes?
>
> **Quick answer:** Fan-out queries still touch every shard, so more nodes add parallel capacity but not fewer tasks per query, and the slowest-shard tail remains. Learn also says you can't scale an elastic cluster back in today, so it's a one-way cost.

> 🔗 **Go deeper:** [Cross-shard queries and transactions](#sd-replication-sharding/h-cross-shard-queries-and-transactions) · [Q649. Whale tenant pins one node despite rebalancing](#sa-m13/h-q649-whale-tenant-pins-one-node-despite-rebalancing) · [Q648. Scale up, replicas or Elastic clusters for 2,000 tenants](#sa-m13/h-q648-scale-up-replicas-or-elastic-clusters-for-2-000-tenants)

### Q4. Scatter-gather across 64 shards inflates feed p99

> **Scenario.** A social network's feed-ranking service gathers candidate posts from 64 shards of its feature store on every feed request. Each shard answers at a p99 of 15 ms, yet feed assembly has a p99 of 140 ms because every request waits for its slowest shard, and adding shards to cut storage per node made it worse. Explain the tail-amplification arithmetic, then choose between fewer larger shards, hedged requests, re-partitioning by viewer and returning partial results.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** each feed is stitched together from 64 small answers, and it can't be shown until the slowest one arrives. Every piece is quick on its own, but with 64 of them something is almost always slow, so users stare at a loading feed and scroll away.

**The everyday analogy:** a restaurant kitchen at Friday rush is serving a table of 64. The waiter carries nothing out until every plate is ready, so one late dessert holds up the whole table. Hedging is asking a second chef to start the same dish when the first is running late; partial results means serving 60 plates now and the rest when ready. Where the analogy breaks: a late dish in a kitchen is visible, while a shard's pause is random and hidden on its own dashboard, and the arithmetic assumes the 64 legs are independent, which a shared compaction schedule quietly breaks.

#### Architectural answer

**1. Root cause / core challenge**

A scatter-gather request is as slow as its slowest leg. If each shard is under 15 ms 99% of the time, and the shards are independent:

- the chance that **all 64** answer under 15 ms is 0.99^64 = **0.53**;
- so **47% of feed requests** wait for at least one shard's p99. The shard's p99 is now roughly the feed's **median**;
- for the feed's p99 to be 15 ms, each shard would need 0.99^(1/64) = 0.99984, so a **p99.984** of 15 ms.

The 140 ms feed p99 is the shard's p99.98: GC pauses, compactions, noisy neighbours. That tail is invisible on any per-shard dashboard.

Adding shards makes it worse: at 128 shards, only 0.99^128 = **28%** of requests avoid every shard's tail. At 16 shards, 85% do. Smaller storage per node bought nothing, because latency is set by the count of legs, not the size of each.

**How to prove it:** trace one feed request with a span per shard call. Plot the feed latency against the maximum child-span latency: they track almost exactly. Compare a shard's p99.98 with the feed's p99.

**2. Production architectural fix**

1. **Set a deadline and accept partial results (immediately).** Give the gather a 25 ms deadline and rank whatever has arrived. Feeds tolerate missing candidates; money doesn't. Log which shards missed, and track candidate recall and engagement against the full set, so product owns the quality cost.
2. **Hedge the stragglers.** Each shard needs at least two replicas. Send a backup request to another replica only when the first has been outstanding longer than the shard's p95, about 8 ms here. Dean and Barroso's "The Tail at Scale" recommends exactly this deferral, which limits extra load to about 5%. Cancel the loser. Never hedge non-idempotent calls.
3. **Fix the shard tail at source.** Usual culprits: GC (move to server GC with region tuning), background compaction during peak, and oversized responses. Each p99.9 millisecond you remove at the shard removes far more from the feed.
4. **Cut the fan-out (the durable fix).** Don't ask 64 shards on every request. Precompute candidates per viewer:
   - for normal authors, fan out on write into a viewer-keyed candidate store (one shard read per feed);
   - for celebrity authors, fan in on read from a small celebrity-post cache.

   This is the hybrid feed model. It turns a 64-way gather into 1 to 3 reads.
5. **Fewer, larger shards only where you can't re-partition.** Going from 64 to 16 raises the all-fast probability from 53% to 85%, but each shard does four times the work per request. That only helps if the shard's p99 doesn't grow.

```text
p(all n legs under shard p99) = 0.99^n
 n=16   0.85
 n=64   0.53
 n=128  0.28
feed p99 needs shard quantile 0.99^(1/n)
 n=64   p99.984
```

**3. Key trade-offs**

| Option | Tail effect | Cost |
|---|---|---|
| Partial results at a deadline | Caps p99 at the deadline | Lower candidate recall; needs quality metrics |
| Hedging at p95 | Collapses straggler tail | About 5% more load; needs replicas and idempotency |
| Re-partition by viewer | Removes the fan-out | Write amplification; celebrity hybrid logic; storage |
| Fewer larger shards | Fewer legs | Bigger blast radius; each shard's p99 may rise |

**Where this stops working:** hedging fails when the slowness is correlated, for example all replicas paused by the same compaction schedule or overloaded together. Then extra requests feed the overload. Shed load and fix the shared cause instead.

**Edge cases and exceptions:**

- **A deadline below a cold shard's p99.** Right after a deploy, caches are cold and most shards miss 25 ms, so most feeds come back nearly empty. Tie the deadline to recall: below a recall floor, widen it or serve the last cached feed.
- **Cancellation that doesn't cancel.** If the losing shard ignores the cancel and finishes the work anyway, hedging adds load without saving any. Check that the shard stops work when the caller goes away.

#### Follow-up question and quick answer

> **Follow-up:** Hedging doubles requests to slow shards during an overload. How do you stop it making things worse?
>
> **Quick answer:** Budget it. Cap hedges at a fixed share of traffic, such as 5%, with a token bucket, and switch hedging off when shard utilisation or queue depth crosses a threshold. Hedge only to a different replica, and cancel the loser as soon as one answer arrives.

> 🔗 **Go deeper:** [Hedged requests: taming tail latency](#sd-resilience/h-hedged-requests-taming-tail-latency) · [Fan-out on write vs fan-out on read vs hybrid](#sd-case-news-feed/h-deep-dive-1-fan-out-on-write-vs-fan-out-on-read-vs-hybrid) · [Q192. Eighty-shard fan-out turns p99 into p50](#perf-m04/h-q192-eighty-shard-fan-out-turns-p99-into-p50)

### Q5. One shard key for a decade of core banking

> **Scenario.** A retail bank moving its mainframe core to Azure must pick one shard key for 40 million accounts that 30 product teams will build on for a decade. The mainframe partitions by branch, the platform team proposes customer ID, payments wants account ID, and 7% of customers hold joint accounts across branches. Nightly interest accrual must finish across every account in four hours. How do you choose and govern the key across the enterprise, and what performance evidence settles the argument?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank must decide once how to split 40 million accounts across many databases, and 30 teams will build on that choice for ten years. Choose badly and the nightly interest run overruns, payments slow down, and every fix is a multi-year migration.

**The everyday analogy:** a hospital deciding how to file patient records can file by ward, by family or by patient number. File by ward and the folder chases the patient every time they move beds; file by family and a child of separated parents belongs in two drawers. File by patient number and each folder has one home, with a family index card pointing at it. Where the analogy breaks: a hospital can photocopy a folder, but a ledger can't keep two writable copies of one balance, which is exactly why the key must follow the invariant.

#### Architectural answer

**1. Root cause / core challenge**

A shard key is a decision about **which invariant can be enforced in one local transaction**. In a core ledger, the invariants that must never break are per **account**: a posting and its balance change commit together, and there is no overdraft beyond the limit. Everything else (customer views, branch reports) can be a read model.

Test each candidate against that:

- **Branch.** Mirrors the mainframe, but it is skewed (a city-centre branch can be 50 times a village branch), branches merge and close, and customers move. The 7% of joint accounts across branches have no single home. Accrual finishes when the biggest branch finishes.
- **Customer ID.** Good for "my accounts" screens, but a joint account has two or more owners, so it needs an arbitrary "primary owner" home. Business banking, where one company has thousands of accounts, creates whales.
- **Account ID.** Every posting and balance change is single-shard. It hashes evenly, and joint accounts are a non-issue, because the account has one home and the people pointing at it don't matter. Customer views fan out across shards, unless you serve them from a read model.

Accrual arithmetic: 40 million accounts in 4 hours is 40,000,000 ÷ 14,400 s = **about 2,800 accounts a second**. Across 64 account-hashed shards, that is about 45 a second each: trivial, and it finishes evenly. Under a branch key, finish time is set by the largest branch, not by the average.

**2. Production architectural fix**

1. **Decide the principle, then the key.** Record an architecture decision: *the ledger is sharded by a hash of account ID; customer, branch and product views are derived read models.* The customer-to-account relationship lives in a party service keyed by customer, holding a list of account IDs. That is where the 7% joint accounts are modelled correctly, as many-to-many.
2. **Make the key future-proof:**
   - hash into a fixed space of, for example, 4,096 logical buckets, and map buckets to physical shards. Growth for a decade is moving buckets, not re-hashing 40 million accounts;
   - make the account ID immutable and globally unique; never derive the shard from a branch code;
   - for whale business customers, allow sub-ledger accounts under one parent, so no single account carries a corporate's whole flow.
3. **Measure the cross-shard rate.** Transfers between two accounts on different shards need a saga or an internal clearing account, not a distributed transaction. Count them: if internal transfers are 15% of postings (illustrative), that is the price of the account key. Design the saga once, in the platform, not 30 times.
4. **Settle the argument with evidence.** Build a 2-week benchmark harness that replays a synthetic but production-shaped day (real distributions of account activity, joint ownership and branch size) at 2 times peak against each key:

| Measure | Pass criterion (illustrative) |
|---|---|
| Posting p99 at 2 times peak | Inside the posting budget |
| Shard skew (busiest ÷ mean) | Below 1.3 |
| Cross-shard transaction share | Below 20%, with saga p99 measured |
| Interest accrual time | Below 2 hours, half the window |
| Customer 360 read p99 from read model | Inside budget at a stated staleness |

5. **Govern it as a platform contract:**
   - the design authority (chief architect chairing, with payments, platform, risk and the data owner) approves the decision record once;
   - teams consume the key through the platform's data-access SDK and can't choose their own;
   - exceptions go to the same forum with a benchmark;
   - success is measured quarterly: skew, cross-shard share, accrual time and posting p99, published on one dashboard.
6. **Bring in the regulator early.** Operational resilience rules expect impact tolerances per important business service. Show that a shard loss affects 1 ÷ 64 of accounts, and that accrual re-runs per shard.

**3. Key trade-offs**

| Key | Wins | Loses |
|---|---|---|
| Account ID | Single-shard postings; even load; joint accounts simple | Customer views need read models; transfers can cross shards |
| Customer ID | Customer screens local | Joint accounts; whales; postings cross shards |
| Branch | Familiar from the mainframe | Skew, re-orgs, joint accounts across branches |

**Where this stops working:** if most money movement becomes between a customer's own accounts (round-ups, pots, sweeps), the cross-shard rate climbs. Then customer-level co-location, with accounts grouped under a household or customer bucket, starts to win.

**Edge cases and exceptions:**

- **Even accounts, uneven work.** Hashing spreads accounts evenly, but one shard can still draw many large business accounts with thousands of postings. Measure accrual work per shard in postings, not accounts, and let finished workers take buckets from slow shards.
- **Recycled account numbers.** Some legacy cores reuse closed account numbers. If the key derives from the visible number, a new customer can inherit an old customer's history on the same shard. Shard on an immutable internal ID and map the visible number to it.

#### Follow-up question and quick answer

> **Follow-up:** The mainframe team says branch partitioning has worked for 40 years. What do you tell them?
>
> **Quick answer:** It worked because the mainframe scaled up inside one box, where a "partition" was a file, not a network boundary. On a scale-out platform, skew and re-orgs become outages. Show them the replay: branch-keyed accrual finishes when the biggest branch does.

> 🔗 **Go deeper:** [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) · [Shard key strategies](#sd-replication-sharding/h-shard-key-strategies) · [Q45. Orders partitioned by buyer, resharded without downtime](#dp-interview-principal/h-q45-orders-are-partitioned-by-buyer-supplier-queries-fan-out-and-the-biggest-buyer-runs-hot-design-the-sharding-strategy-and-reshard-without-downtime)

### Q6. Cross-partition queries drive 38 percent of RU spend

> **Scenario.** A global retail group's 120 microservices spend 3.4 million a year on Azure Cosmos DB throughput. A FinOps review finds that 38% of consumed RU comes from cross-partition queries, and 12% of containers are partitioned on low-cardinality fields such as `/country` or `/status`. How do you set and enforce an enterprise partition-key standard, with a design review gate and telemetry, and how do you rank which containers to re-key first by return on the effort?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the group pays heavily for its database, and over a third of that spend goes on searches that check every storage section because the query never said where to look. No team chose this; 120 small, reasonable choices added up to it.

**The everyday analogy:** a railway station's left-luggage office has hundreds of lockers, and opening each one costs a small fee. A passenger with the locker number on their ticket opens one locker. A passenger who only remembers "a blue suitcase" makes the attendant open every locker, and pays for each. Where the analogy breaks: the station doesn't add lockers as luggage piles up, but Cosmos DB splits partitions as data grows, so the same vague query quietly gets dearer every year.

#### Architectural answer

**1. Root cause / core challenge**

38% of 3.4 million is about **1.3 million a year** spent on queries that, at least partly, didn't need to visit every partition. Learn prices the overhead: a query without the partition key pays **2 to 3 RU per physical partition** it checks, before doing any useful work.

On a container with 100 physical partitions, a lookup that could have been a 1-RU point read costs 200 to 300 RU. At 500 such queries a second, that is 100,000 to 150,000 RU/s of pure overhead: a hidden tax that grows as the container grows.

The low-cardinality keys are the opposite problem. `/status` has perhaps 6 values, so at most 6 logical partitions, each capped at 10,000 RU/s and 20 GB. These containers throttle and get over-provisioned to compensate, which also shows up as spend.

Nobody decided this. 120 teams each made a local choice with no standard, no review and no feedback on cost.

**2. Production architectural fix**

1. **Telemetry first (weeks 1 to 4).** Send every account's diagnostics to Log Analytics in resource-specific mode (`CDBDataPlaneRequests`, `CDBQueryRuntimeStatistics`, `CDBPartitionKeyRUConsumption`). Build one workbook per container showing:
   - RU by operation type;
   - share of query RU from cross-partition queries;
   - top query shapes by RU;
   - hottest keys and their share.
2. **Publish the standard.** A partition key must:
   - appear as an equality filter in the queries carrying at least 80% of the container's read RU;
   - have cardinality at least 10 times the expected physical partition count;
   - keep every forecast logical partition below 10 GB and 5,000 RU/s at peak (half the hard limits);
   - never be a low-cardinality field (`/country`, `/status`, `/type`, dates) unless it is only the first level of a hierarchical key ending in a high-cardinality value.
3. **Gate it in the pipeline, not in a meeting.** Infrastructure-as-code changes that create a container must carry a short access-pattern sheet: top queries, expected RPS and the key. A pipeline rule fails on banned paths. The platform team reviews exceptions within 48 hours.
4. **Show the money.** Monthly showback per team: Cosmos DB cost per business transaction and cross-partition RU share. Teams fix what they can see.
5. **Give teams cheap fixes in order of effort:**
   - add the partition key to queries that already know it (days);
   - add a **global secondary index** (GA since June 2026) with a different key for the second access pattern. Source writes don't change, but the index costs its own RU and storage, and replaces and deletes on the source pay a 50 to 100% surcharge;
   - re-key into a new container with container copy jobs or a change-feed migration (weeks).

**Ranking by return.** For each container, estimate:

```text
annual waste W = container RU cost x waste share
waste share    = cross-partition RU share x 0.8
                 (or throttling over-provision share)
effort E       = engineer-weeks, x2 if data migration
score          = W / E, then sort; break ties by risk
```

Illustrative ranking:

| Container | W per year | Fix | E | Score |
|---|---|---|---|---|
| Catalogue by `/country` | 220,000 | GSI by `productId` | 2 | 110,000 |
| Reviews by `/id` | 40,000 | Add key to two queries | 0.5 | 80,000 |
| Orders by `/status` | 180,000 | Re-key to `/customerId` | 6 | 30,000 |

The top 15 containers usually carry most of the waste. Fund them as one programme with a target, for example cutting cross-partition RU share from 38% to 15% in two quarters, and report the saving against the baseline.

**3. Key trade-offs**

- A GSI is the fastest fix, but it is eventually consistent and adds a second bill. It's wrong for read-your-writes paths.
- Re-keying removes the cost permanently but needs a migration and a cut-over per container.
- A hard pipeline gate slows new services slightly; an advisory gate gets ignored at 120 teams.
- Some cross-partition queries are legitimate (admin search, small containers of five partitions or fewer, where Learn says the key barely matters). Exempt them explicitly.

**Where this stops working:** when a container's queries are genuinely ad hoc (analysts exploring), no key fits. Move that workload to an analytical copy or a search index rather than forcing a key.

**Edge cases and exceptions:**

- **Queries that look targeted but aren't.** A filter that wraps the key in a function, such as `LOWER(c.customerId) = @id`, can hide the value from routing so the query fans out. Check the query metrics for partitions visited, not just the text of the `WHERE` clause.
- **Change-feed consumers after a re-key.** Downstream projections read the old container's change feed with their own leases. On cut-over they must start on the new container, so make consumers idempotent and replay from a known point rather than risk gaps.

#### Follow-up question and quick answer

> **Follow-up:** A team says their `/status` container is tiny and the rule is bureaucracy. Do you grant an exception?
>
> **Quick answer:** Yes, with numbers: if it stays on one physical partition, under about 1 GB and well under 10,000 RU/s at forecast peak, the key doesn't matter. Record the thresholds in the exception, alert when they're crossed, and the exception expires itself.

> 🔗 **Go deeper:** [Cross-partition fan-out in detail](#db-cosmos-partitioning/h-cross-partition-fan-out-in-detail) · [8. KQL: name the hot key](#db-cosmos-partitioning/h-8-kql-name-the-hot-key) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q7. Sale-morning RU scale-up still splitting at noon

> **Scenario.** A fashion e-tailer raises its Cosmos DB orders container from 60,000 to 600,000 RU/s on the morning of a 10x sale. The scale-up needs new physical partitions, is still running when the sale opens at noon, and 30% of checkouts are throttled. Afterwards the team lowers RU/s, but hot sellers now throttle sooner than before the sale. How should capacity have been pre-provisioned, and what did the splits leave behind for the rest of the year?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the team asked the database for ten times more capacity on the morning of a big sale, but building that capacity takes hours, so checkout failed when the sale opened. Worse, the rebuild left the data carved into many smaller pieces, so popular sellers now hit their limit sooner all year.

**The everyday analogy:** a family invites ten times the guests to a wedding buffet and orders extra marquees on the wedding morning. Marquees take hours to put up, so at noon half the guests stand in the rain. Afterwards the caterer goes back to the old budget but keeps all 60 marquees, so each one gets a tenth of the waiters and the busiest table waits longest. Where the analogy breaks: real marquees come down in an afternoon, but Cosmos DB partitions never merge by themselves, and merge is a preview with strict eligibility.

#### Architectural answer

**1. Root cause / core challenge**

Two Cosmos DB rules, both on Learn, explain both halves.

**Scale-up isn't always instant.** A container can jump instantly to `physical partitions × 10,000 RU/s`. Beyond that, Cosmos DB must split partitions until there are `ROUNDUP(600,000 ÷ 10,000) = 60` of them. Learn says this asynchronous scale-up **typically takes 4 to 6 hours**. A morning request for a noon sale was a coin toss, and until the splits finished, the container couldn't serve 600,000 RU/s. Hence 30% of checkouts throttled.

**Splits don't undo themselves.** Scaling down is instant, but partitions aren't merged, and throughput is divided evenly across them. Before the sale: say 6 partitions (illustrative) at 10,000 RU/s each. After lowering back to 60,000 RU/s across 60 partitions: **1,000 RU/s per partition**. A hot seller's logical partition used to have up to 10,000 RU/s of headroom on its physical partition; now it has 1,000. It throttles at **one-tenth** of the load it handled before.

There is also a floor. The minimum RU/s you can set is now at least the highest RU/s ever provisioned ÷ 100: 600,000 ÷ 100 = 6,000 RU/s.

**How to prove it:** the Activity Log shows the throughput operation's start and end. The `instantMaximumThroughput` property (on the container's Scale and Settings page) shows what would have been instant. The `NormalizedRUConsumption` metric split by `PartitionKeyRangeId` shows the hot seller's range at 100% while the others idle.

**2. Production architectural fix**

**What should have happened:**

1. **Check the instant ceiling a week out.** If the target exceeds `instantMaximumThroughput`, raise RU/s at least **two days early**, giving the splits time with margin. Paying for 600,000 RU/s for two extra days is the cost of a guaranteed peak.
2. **Split evenly.** Learn's formula avoids lopsided splits. From P partitions to a target S, first set `10,000 × P × 2^ROUNDUP(log2(S ÷ (10,000 × P)))`. From 6 partitions to 600,000, that is 960,000 RU/s (96 partitions), then lower to 600,000. Otherwise some children carry twice the keyspace of others.
3. **Load-test on the real layout.** A test on a container that already has 60 partitions measures the sale. A test on 6 partitions, after a same-day scale-up, measures luck.

**What to do about the leftovers:**

4. **Fix the key.** Sellers shouldn't be the partition key for orders. Key orders by `orderId` or `customerId`, and serve seller views from a global secondary index or a change-feed projection. Then no single seller can exhaust one partition.
5. **Defragment, with care.** Partition merge is still **preview**. It is recommended when RU/s per partition is 5,000 or less and average storage is under 20 GB per partition. Eligibility excludes accounts with continuous backup (point-in-time restore), customer-managed keys, multi-region writes and some other features, and it needs merge-aware SDKs on every client. Allow 5 to 6 hours. If you are eligible, merge after the sale.
6. **Or rebalance throughput.** Redistributing throughput across partitions (preview) can give the hot sellers' partitions more of the total than the even share. Treat it as a stopgap until the key is fixed.
7. **Don't count on burst capacity.** Partitions under 3,000 RU/s are now eligible, and can accumulate up to 5 minutes of idle capacity and spend it at up to 3,000 RU/s. Learn says it isn't guaranteed, so it smooths blips but it isn't capacity.
8. **Guardrail.** Make peak runbooks read `instantMaximumThroughput` and refuse a same-day scale-up above it. Alert on RU/s per partition falling below the hottest key's measured peak.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Scale up two days early | Peak capacity guaranteed | Two extra days at peak RU/s |
| Even split to 96 partitions | No lopsided children | Even more partitions to fragment later |
| Merge after peak (preview) | Restores RU per partition | Feature limits; SDK constraints; hours to run |
| Re-key orders | Hot sellers stop mattering | Migration; seller views become eventually consistent |
| Keep RU/s high all year | Simple | Pays for capacity that only a few keys use |

**Where this stops working:** if the account needs continuous backup or multi-region writes, merge isn't available. Then the clean way back to fewer partitions is a copy into a new container sized for steady state.

**Edge cases and exceptions:**

- **Splits you didn't ask for.** Physical partitions also split when their storage grows past 50 GB, so a container that ingests heavily during the sale can gain partitions without any RU/s change. Re-check per-partition RU/s after big loads, not only after throughput changes.
- **A merge that silently stops.** Learn says changing TTL, indexing policy or unique keys, or raising RU/s, cancels a merge in progress. Freeze container settings and throughput for the merge window, and confirm completion in the Activity Log.

#### Follow-up question and quick answer

> **Follow-up:** Would autoscale have avoided this?
>
> **Quick answer:** No. Raising the autoscale maximum above the instant ceiling triggers the same asynchronous splits, and autoscale divides its current RU/s evenly across partitions too. Autoscale handles minute-to-minute swings inside a layout you've already built; it doesn't build the layout for you.

> 🔗 **Go deeper:** [Q657. Black Friday scale-up fragments throughput](#sa-m14/h-q657-black-friday-scale-up-fragments-throughput) · [Burst capacity](#db-cosmos-partitioning/h-burst-capacity) · [Q664. Per-partition autoscale cannot borrow RU/s](#sa-m14/h-q664-per-partition-autoscale-cannot-borrow-ru-s)

### Q8. Shard directory bottleneck after a cross-cloud merger

> **Scenario.** After acquiring a rival, a social media group runs 14 user shards: 10 on Azure Cosmos DB and four on another cloud's database, routed by a shard-directory service that every request consults. At 900,000 requests a second, the directory adds 18 ms at p99 across the inter-cloud link and has failed twice this quarter, taking every shard down with it. How do you redesign routing for the merged estate, and what platform standard do you set for teams that create new shards?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** every request first asks one central service "which database holds this user?", and that service sits across a link to another cloud. It slows everything down, and when it falls over it takes the whole app with it, even though every database is healthy.

**The everyday analogy:** imagine every taxi driver in a city phoning the central dispatch office before each fare to ask which street a postcode is on. The calls slow every journey, and when the phone line drops, the whole fleet stops. Give each driver a printed map with an edition number instead, and put a "this road has moved" sign on any street that changed. Where the analogy breaks: a driver can see that a map looks old, but a client only learns its map is stale when a shard rejects it, so fencing at the shard isn't optional.

#### Architectural answer

**1. Root cause / core challenge**

The directory is on the **data path** when it should be on the **control path**. The routing table for 14 shards is tiny and changes a few times a year. Yet it is fetched 900,000 times a second, so it has the availability of a single service and the latency of a cross-cloud hop.

Two consequences:

- **Latency.** Every request pays a directory round trip first; across the inter-cloud link that is the 18 ms at p99.
- **Availability.** The whole estate's availability is now *at most* the directory's. Two failures this quarter took 14 healthy shards down, a textbook shared-fate dependency.

Little's law shows the waste: 900,000 lookups a second × 18 ms means about 16,000 requests waiting on the directory at any instant at the tail. A local cache with a 99.99% hit rate would cut directory calls to about 90 a second.

**2. Production architectural fix**

1. **Contain now.** Add an in-process cache of the shard map in every service, with a TTL of minutes and *fail-static* behaviour: if the directory is down, keep using the last good map. This alone removes the outage mode and most of the latency.
2. **Make routing a function, not a lookup.** Users hash into a fixed space of, say, 16,384 logical buckets. A versioned map assigns bucket ranges to the 14 physical shards: about 2 KB of data. Every client library holds it in memory. Routing becomes a hash and an array index: microseconds.
3. **Push the map; don't pull it per request.**
   - The directory becomes a control-plane service that publishes a new map version (epoch) to a config store replicated into **both clouds**.
   - Clients poll or subscribe, and accept a new epoch only if it is newer.
   - Each shard knows the bucket ranges it owns at the current epoch and rejects others with a "wrong shard, epoch N" error. A client with a stale map refreshes and retries once. Correctness never depends on every client being current.
4. **Place compute with data.** Requests for users homed on the other cloud should run on that cloud. Route at the edge by user home, so the inter-cloud link carries only genuinely cross-shard work (a follow between users on different clouds), not every request.
5. **Plan the convergence.** Long term, migrate the four shards into the main platform by moving bucket ranges. The epoch-and-fencing machinery used for routing is the same one that moves data safely.

```mermaid
flowchart LR
  subgraph cp["Control plane, both clouds"]
    D["Shard directory<br/>writes map epochs"] --> CS["Replicated config store"]
  end
  CS -. "push new epoch" .-> L1["Client library<br/>in-memory map"]
  L1 --> A["Azure Cosmos DB<br/>shards 1 to 10"]
  L1 --> B["Other-cloud shards<br/>11 to 14"]
  A -. "wrong shard, epoch N" .-> L1
```

**The platform standard for new shards:**

- No per-request lookups on the data path. Routing must be computable locally, from a map of under 1 MB.
- Every shard enforces ownership by epoch and returns a standard "moved" error.
- Maps are published through the platform API only. A new shard is registered, load-tested and then added by bucket moves, never by hand edits.
- Fail-static is mandatory: a client must survive the control plane being down for 24 hours.
- SLOs published per shard: routing adds under 1 ms at p99; map propagation under 60 s; zero data-path calls across clouds for single-shard requests.
- The platform architecture board owns the standard. Success is measured as directory calls per request (target near zero), shared-fate incidents (target zero) and cross-cloud bytes per request.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Fail-static cache | Ends total outages at once | Stale map for minutes; needs fencing to be safe |
| Map in a client library | Microsecond routing | Library rollout across all teams, in every language |
| Epoch fencing at shards | Safe with stale clients | Change in every shard's write path |
| Edge routing by home | Cuts inter-cloud traffic | Edge must know user home; cross-shard features still cross |

**Where this stops working:** if the map must change per user, constantly (for example rehoming millions of users a day by behaviour), a bucket map no longer captures it. You then need a real per-key directory, which must be a replicated, read-local store with its own SLO, never a single service.

**Edge cases and exceptions:**

- **Rolling back a bad map.** If you republish the old map with its old epoch, clients that already accepted the newer epoch ignore it. Roll back by publishing the old content under a new, higher epoch.
- **Clients that never refresh.** A batch job started before a bucket move and running for days can hit "wrong shard" errors on every write if it caches the map with no refresh path. Build refresh-on-moved into the library, and alert on repeated moved errors from one client.

#### Follow-up question and quick answer

> **Follow-up:** Why not just run three replicas of the directory in each cloud behind a load balancer?
>
> **Quick answer:** That improves availability, but every request still waits on a network hop, and a bad directory deployment still takes everything down at once. The point is to take the directory off the data path, so its failure costs freshness, not availability.

> 🔗 **Go deeper:** [Consistent hashing, step by step](#sd-replication-sharding/h-consistent-hashing-step-by-step) · [Rebalancing strategies](#sd-replication-sharding/h-rebalancing-strategies)

### Q9. Seven years of trades slow the intraday path

> **Scenario.** A global investment bank keeps seven years of trades and orders, 380 billion rows, in its online trading database because regulators can demand a reconstruction at any time. Intraday insert p99 has crept from 3 ms to 19 ms as indexes, statistics and maintenance windows grow. How do you partition and tier hot, warm and archive data across the estate so the trading path regains its latency while reconstructions still meet the regulator's deadline, and who owns that standard?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the trading system keeps seven years of history in the same place it records today's trades, so every new trade pays a little for all that old data. Traders feel it as slower orders. The regulator still needs the history, just not in the fast lane.

**The everyday analogy:** a busy pharmacy keeps seven years of prescriptions in the drawers behind the dispensing counter. Every new prescription means rummaging past folders nobody will open again, and the nightly tidy-up now runs into the morning queue. Move the old folders to a sealed, indexed archive room, and keep a tested routine for fetching any folder an inspector asks for. Where the analogy breaks: the pharmacist can't scribble on a sealed folder, and neither can you, so corrections must arrive as new records, not edits.

#### Architectural answer

**1. Root cause / core challenge**

The trading path pays, on every insert, for data it will never touch again. Three mechanisms grow with total history, not with today's volume:

- **Index depth and working set.** Each secondary index over 380 billion rows is a deep B-tree. Inserts into non-sequential indexes (by client, by instrument) land on random pages that no longer fit in memory, so an insert waits on reads.
- **Statistics.** Automatic statistics updates on huge tables take longer, and a synchronous update on a hot table stalls the query that triggered it.
- **Maintenance.** Index rebuilds and integrity checks that once fitted overnight now overlap Asian or US trading hours.

The regulator's requirement is about **retention and retrievability**, not about keeping everything in the OLTP engine. Conflating the two is the design error.

**How to prove it:** compare insert wait statistics (page-read waits on inserts, statistics-update waits) and buffer-pool hit ratios for the hot indexes. Then replay an hour of inserts against a copy holding only 30 days: the p99 difference is the cost of history.

**Worked example:** how much of the cost is history (row counts from the scenario; entry size and memory are illustrative).

- Hot share: 30 days ÷ (7 × 365 days) = 30 ÷ 2,555 = about 1.2%, so about 4.5 billion of the 380 billion rows.
- One secondary index at 40 bytes an entry: 380 billion × 40 bytes = about 15 TB; 4.5 billion × 40 bytes = about 180 GB.
- With 1 TB of buffer pool, a random insert into the 15 TB index usually misses memory and waits on a page read. The 180 GB hot index fits entirely, so the same insert never leaves memory.

**2. Production architectural fix**

1. **Partition by trade date.** Daily partitions for the current month, monthly beyond that, with every index **aligned** to the partition scheme. Partition switching is then a metadata operation. Learn caps SQL Server and Azure SQL at 15,000 partitions per table and warns against many hundreds or thousands without testing, so seven years at monthly grain (84) plus daily for the open month is safe.
2. **Tier by age:**

| Tier | Age | Store | Shape |
|---|---|---|---|
| Hot | 0 to 30 days | Trading database | Row store, minimal indexes |
| Warm | 30 days to 2 years | Separate reporting database or replica | Columnstore, compressed |
| Archive | 2 to 7 years | Immutable Blob Storage | Parquet by date, with a manifest |

   The intraday path sees 30 days. Its indexes, statistics and maintenance shrink by about two orders of magnitude.
3. **Move data with switches, not deletes.** Nightly, switch the oldest hot partition into a staging table, copy it to warm, verify row counts and hashes, then truncate. Monthly, export warm partitions past two years to Parquet in a container with a **locked time-based retention policy**. Learn says immutable Blob Storage, with a locked policy, was assessed as meeting SEC 17a-4(f), FINRA 4511 and CFTC 1.31(c)-(d) storage requirements. Confirm with compliance which rules apply in each jurisdiction.
4. **Make reconstruction a tested service.** Archive files are queried by date and instrument with a serverless SQL or lakehouse engine, plus warm and hot via one view. Measure it: run a quarterly drill that reconstructs a random day's trades for a random client and times it against the regulator's deadline, with the result filed as evidence.
5. **Govern across the estate.** The same tiering applies to every trading, order and market-data store, not just one database:
   - the **chief data officer** owns the retention standard with records management and compliance;
   - the **platform team** provides the archive tier, the switch-and-export tooling and the reconstruction service as shared capabilities;
   - each **trading technology owner** owns the hot-tier SLO (insert p99 back under 5 ms is an illustrative target).

   The architecture board measures adoption: share of history outside OLTP, hot-tier p99 and drill pass rate.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| 30-day hot tier | Insert p99 recovers; small maintenance | Queries over 30 days hit another store |
| Columnstore warm tier | Cheap, fast scans | Not for single-row updates; corrections need a process |
| Immutable archive | Tamper-evident, cheap | Can't fix bad data in place; corrections are new records |
| Quarterly drills | Evidence for the regulator | Engineering time every quarter |

**Where this stops working:** if trade corrections and amendments routinely arrive months later, a strict age-based tiering forces updates into warm or archive tiers. Then you model corrections as new, linked records and reconstruct by replaying them, rather than tiering purely on trade date.

**Edge cases and exceptions:**

- **Late bookings across the hot boundary.** A trade booked today with a trade date 31 days ago lands in a partition already switched out. Keep a short overlap beyond 30 days, or have the switch-out wait until the late-booking window has closed.
- **Legal holds outlive retention.** Litigation or an investigation can freeze specific records past seven years, and a time-based policy alone would let them expire. Apply a legal hold to the affected containers before expiry, and record who released it.
- **Seven years of schema drift.** The archive will span several schema versions. Record the schema version in each manifest, and run the quarterly drill against the oldest files too, not just last month's.

#### Follow-up question and quick answer

> **Follow-up:** Compliance asks for proof that archived trades weren't altered after export. What do you give them?
>
> **Quick answer:** The locked retention policy and its audit log, plus a hash manifest for every file, written at export, compared with the source partition's row hash, and itself stored immutably. A drill re-computes hashes on a sample each quarter.

> 🔗 **Go deeper:** [Q631. Online monthly partitioning with a global payment reference](#sa-m13/h-q631-online-monthly-partitioning-with-a-global-payment-reference) · [Q590. New index breaks the monthly partition switch](#sa-m12/h-q590-new-index-breaks-the-monthly-partition-switch)

> **Mini-challenge:** *(Solution Architect)* A marketplace stores product reviews in Azure Cosmos DB, partitioned by `/productId`. A flagship phone launch will bring 3,000 review writes a second at about 12 RU each (illustrative). The container has 10 physical partitions at 100,000 RU/s. Plan A: raise it to 400,000 RU/s on launch morning. Plan B: spread each product over 32 buckets, and have the product page query all 32, each answering within 10 ms at p99. What happens under each plan, and what would you ship?

<details><summary>Answer</summary>

The launch needs 3,000 × 12 = 36,000 RU/s on one logical partition, and a logical partition is capped at 10,000 RU/s whatever the container holds ([Q1](#perf-m01/h-q1-celebrity-go-live-melts-one-follower-partition)). So **Plan A buys the phone nothing**. Worse, 400,000 RU/s needs 40 physical partitions, and the splits typically take 4 to 6 hours, so launch morning is too late. Scale back to 100,000 RU/s afterwards and the 40 partitions stay: each gets 2,500 RU/s instead of 10,000, so every other hot product throttles at a quarter of its old load ([Q7](#perf-m01/h-q7-sale-morning-ru-scale-up-still-splitting-at-noon)).

**Plan B fixes writes** (36,000 ÷ 32 = 1,125 RU/s per bucket) but taxes every read: 0.99^32 is about 0.72, so roughly 28% of page views wait on some bucket's p99 ([Q4](#perf-m01/h-q4-scatter-gather-across-64-shards-inflates-feed-p99)).

Ship the middle way: 8 buckets for writes (4,500 RU/s each, under half the ceiling), and serve the page from one precomputed review summary refreshed from the change feed, so the page makes one point read, not a fan-out.

</details>

## Replication lag, consensus and read-your-writes (Q10–Q18)

### Q10. Raft commit latency across three regions

> **Scenario.** A card-payments switch is evaluating a Raft-based distributed SQL database for its authorisation ledger. Across three availability zones, commit p99 is 4 ms; stretched across three UK and EU regions to survive a regional loss, it is 38 ms, against a 15 ms database budget inside a 100 ms authorisation SLO. Which replica placement, leader-pinning and quorum choices close the gap, and which failure are you accepting with each?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the card switch wants its ledger to survive losing a whole region, but that means waiting for another region to confirm every write, and the round trip blows the time budget. Shoppers feel it as slower card approvals, and the business must choose between speed and what it will accept losing in a disaster.

**The everyday analogy:** a company cheque needs three of five signatures. If the clerk who drafts cheques sits in London but the signers are in Paris and Amsterdam, every cheque crosses the Channel twice. Seat the drafter in London with one London co-signer, and the cheque clears as soon as the quickest of the three overseas signers replies. Where the analogy breaks: a human signer can pre-approve a batch, but a Raft follower must durably write each entry before it acknowledges, and the leader itself can move city mid-day.

#### Architectural answer

**1. Root cause / core challenge**

A Raft commit is done when the **leader** has the entry durable on a **majority** of replicas. So commit latency is roughly:

```text
client to leader hop
+ leader to the fastest follower(s) completing
  the majority, round trip
+ fsync and queueing
x number of consensus rounds per transaction
```

Use Learn's published Azure round-trip medians (30 days to July 2026): UK South to France Central about 10 ms, UK South to West Europe about 11 ms, West Europe to France Central about 13 ms. One cross-region round trip is about 10 to 13 ms at the median. **That is the physics floor for surviving a region with zero data loss.** Some other region must acknowledge before you answer.

38 ms means the test pays two or three of those. The usual causes:

1. **Leaders are scattered.** The switch runs in UK South, but a range's leader may sit in France Central. That adds a full hop before replication even starts.
2. **More than one consensus round.** A transaction that writes the ledger row and a secondary index, or a second table, on a different range needs a commit protocol across ranges: at least two rounds.
3. **Tail.** p99 of "the slowest member of the majority" across a WAN has its own jitter.

**How to prove it:** trace one authorisation commit and break the time into: hop to the leaseholder or leader, replication wait, and number of ranges written. The database's own statement diagnostics usually expose all three.

**2. Production architectural fix**

1. **Pin leaders to the switch's region.** Set a leader (leaseholder) preference for the ledger's ranges to UK South. This removes the first hop, and is usually worth 10 to 15 ms on its own.
2. **One range, one round, per authorisation.** Model the authorisation so the hold and the balance change sit in one row, or in rows the database guarantees share a range. Keep secondary indexes off the hot write path, and assert in tests that each authorisation takes the engine's single-range commit fast path.
3. **Place five replicas, 2-2-1.** Two in UK South (separate zones), two in France Central and one in West Europe. A majority is 3: the leader, its UK South partner (about 1 to 2 ms) and the **fastest of three remote replicas**. Commit is one cross-region round trip, but the p99 is the best of three paths, not one.

| Placement | Expected commit p99 (illustrative) | Region loss | Failure you accept |
|---|---|---|---|
| 3 zones, UK South only | 4 ms | Data loss or outage | A UK South loss stops the ledger |
| 3 regions, 1 each, unpinned | 38 ms (measured) | Survives | Budget breached |
| 3 regions, pinned UK South | 13 to 18 ms | Survives | Seconds of unavailability while leaders move |
| 5 replicas 2-2-1, pinned | 12 to 15 ms | Survives | Same, plus a 5-replica storage and write cost |
| 3 zones plus async copy | 4 ms | Seconds of RPO | Lose recent authorisations in a regional loss |

4. **Decide the last 2 to 3 ms explicitly.** Even 2-2-1 sits at the edge of 15 ms at p99. Two honest options:
   - Rebalance the 100 ms SLO budget: give the database 20 ms by trimming another hop, such as a synchronous fraud call that could run in parallel.
   - Or choose zone-only placement with an asynchronous copy, and recover lost authorisations from the scheme's clearing records after a regional disaster. That is a business decision with a reconciliation runbook, not an engineering default.
5. **Prove it.** Run a 24-hour soak at peak authorisation rate and plot commit p99 and p99.9. Then fail each region in turn with Azure Chaos Studio or a network fault, and record time-to-leader and post-failover p99.

**3. Key trade-offs**

- Five replicas cost 67% more storage and write bandwidth than three, in exchange for a tighter tail and survival of any one region.
- After a UK South loss, leaders move to France Central. The switch must fail over with them, or it pays the cross-region hop on every call.

**Where this stops working:** if you need active authorisation in two regions at once, with each writing locally, a single Raft group can't give both regions local commits. You then partition accounts by home region (each region leads its own accounts) or accept the cross-region round trip.

**Edge cases and exceptions:**

- **A sick leader that isn't dead.** Slow disks or a noisy host in UK South may not trigger a leader transfer, so commits queue behind a degraded leader while health checks stay green. Alert on commit latency per leader, and keep a runbook to move leases away by hand.
- **Clock skew stops nodes.** Many Raft-based databases use time-based leader leases and stop a node whose clock drifts past a maximum offset. Monitor clock offset across regions; a time-sync fault can look like a regional outage.

#### Follow-up question and quick answer

> **Follow-up:** Why not add a seventh replica in a closer region to speed up quorum?
>
> **Quick answer:** A bigger group raises the majority from 3 to 4, so the leader needs more acknowledgements, not fewer. Speed comes from where the fastest *majority* sits relative to the leader. Add non-voting replicas if you need local reads elsewhere.

> 🔗 **Go deeper:** [What does strong consistency cost in latency?](#sd-consistency/h-what-does-strong-consistency-cost-in-latency) · [Q677. Transatlantic Strong consistency for a remittance ledger](#sa-m14/h-q677-transatlantic-strong-consistency-for-a-remittance-ledger) · [Q287. Synchronous or asynchronous geo-replication for authorisations](#sa-m06/h-q287-synchronous-or-asynchronous-geo-replication-for-authorisations)

### Q11. Notification opens a post the replica lacks

> **Scenario.** A photo-sharing app writes posts to a PostgreSQL flexible server primary in one region and serves reads from four cross-region read replicas. A notification reaches followers within 200 ms of a post, but replica lag at evening peak runs at 1.5 to 3 seconds, so 6% of tapped notifications open a "post not found" page. How do you give causal consistency across the notification and read services without routing every read to the primary?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** followers get a "new post" alert before the post has reached the copy of the database they read from. Tap quickly and the app says "post not found", which looks broken and teaches people to ignore notifications.

**The everyday analogy:** a courier texts "your parcel is in locker 14" while the van is still on the motorway. You walk down, open the locker and find it empty. The fix is to send the text only when the locker's scanner confirms the parcel, or to have the locker say "arriving shortly" and wait a moment. Where the analogy breaks: a locker holds one parcel, but a replica that has replayed past an LSN also holds everything committed before it, which is why one number is a complete causal check.

#### Architectural answer

**1. Root cause / core challenge**

The notification travels faster than the data. It leaves within 200 ms. The post reaches a cross-region replica only after 1.5 to 3 seconds at peak, because Learn says read replicas are updated **asynchronously** by physical replication, with lag that "typically ranges from a few seconds to minutes". A follower who taps quickly reads a replica that hasn't replayed the post yet.

This is a **causality** violation. The notification was caused by the post, so any read caused by the notification must see the post. The two services share no token that expresses "at least this point in history".

PostgreSQL already has the token: the **WAL position (LSN)**. A single primary orders every change, so "has this replica replayed past LSN X?" is an exact causal test.

**How to prove it:** the replica metric `Read Replica Lag` (seconds since the last replayed transaction) at evening peak, joined in traces to "post not found" responses by replica name. The two should line up.

**Worked example:** the vulnerable window, using the scenario's timings (the tap volume is illustrative).

| Time after the post commits | What has happened |
|---|---|
| 0.2 s | The push notification lands |
| 1.5 to 3 s | The regional replica replays the post |
| 0.2 s up to 1.5 to 3 s | Any tap reads a replica without the post: a window of 1.3 to 2.8 s |

At 2 million notification taps an evening, 6% is about 120,000 "post not found" pages a night.

**2. Production architectural fix**

1. **Carry the LSN.** When the post commits, the write service reads `pg_current_wal_lsn()` in the same session and stores it with the post event. The notification payload carries `postId` and `minLsn`.
2. **Option A: gate the notification (preferred).** The notification service holds each region's batch until that region's replica has replayed `minLsn`. It polls `pg_last_wal_replay_lsn()` on each replica every 100 ms, which costs 40 queries a second across four replicas. At peak, notifications arrive 1.5 to 3 seconds later. Nobody notices, and **every** tap finds the post. Primary read load doesn't change.
3. **Option B: check on read (the safety net).** The read service compares the replica's replay LSN with the token in the deep link:

```sql
-- shape only; run on the replica
SELECT pg_last_wal_replay_lsn() >= $1::pg_lsn AS caught_up,
       pg_wal_lsn_diff($1::pg_lsn,
                       pg_last_wal_replay_lsn()) AS bytes_behind;
```

   If it is behind, wait up to 300 ms, re-checking, then fall back to the primary for **that post only**, through a rate-limited pool. Expect fallback on a small fraction of the 6%, since the wait closes most gaps.
4. **Render from the payload.** Put the thumbnail URL and caption in the notification, so the screen draws at once and hydrates comments when the replica catches up.
5. **Reduce the lag itself.**
   - Size replicas at least as large as the primary; Learn requires replica compute and key parameters to be at least the primary's.
   - Look for evening WAL bursts, such as batch updates of view counts that belong in a counter store.
   - Check that long reporting queries aren't delaying replay on the replicas.
   - Alert when `Read Replica Lag` exceeds 2 seconds for 5 minutes.

```mermaid
sequenceDiagram
  participant W as Post service
  participant P as Primary
  participant N as Notifier
  participant R as Regional replica
  participant U as Follower app
  W->>P: INSERT post, read current WAL LSN
  W->>N: post event with postId and minLsn
  loop every 100 ms
    N->>R: replay LSN reached minLsn?
  end
  N->>U: push notification with minLsn
  U->>R: open post, minLsn
  R-->>U: post found
```

**3. Key trade-offs**

| Option | Freshness guarantee | Cost |
|---|---|---|
| Gate notifications by LSN | Every tap sees the post | Notifications up to about 3 s later at peak |
| Check on read, fall back to primary | Every tap sees the post | Some primary reads; a wait of up to 300 ms |
| Render from payload | First screen always works | Bigger push payload; comments may lag |
| Route all reads to primary | Trivially consistent | Loses read scale and regional latency |

**Where this stops working:** with several writable primaries (a multi-primary or sharded write tier), one LSN no longer orders everything. You'd need a token per shard or a hybrid logical clock, and the comparison becomes a vector.

**Edge cases and exceptions:**

- **A replica paused by a long query.** PostgreSQL can delay replay up to `max_standby_streaming_delay` while a conflicting query runs on the replica, and the gate then holds that whole region's notifications. Cap the gate at a few seconds and send anyway, with the read-side check as the safety net.
- **Posts that really are gone.** The gate proves the post existed, but the author may delete it or make it private before the tap. Show "no longer available" instead, and keep those out of the lag metric so it measures lag, not deletes.

#### Follow-up question and quick answer

> **Follow-up:** The read service sits behind a connection pooler and a virtual endpoint. Can it still trust the replay LSN it reads?
>
> **Quick answer:** Yes, provided the check and the post read run on the same connection to the same replica, ideally in one round trip. If the endpoint could move you between servers mid-request, read the LSN and the post in a single statement, so both come from one server.

> 🔗 **Go deeper:** [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them) · [C#: read-your-writes routing](#sd-replication-sharding/h-c-read-your-writes-routing) · [Q226. Monotonic reads across two lagging replicas](#sa-m05/h-q226-monotonic-reads-across-two-lagging-replicas)

### Q12. Nightly repricing transaction stalls the geo-secondary

> **Scenario.** A home-improvement retailer serves catalogue reads in its second region from an Azure SQL geo-secondary, while checkout reads the primary. A nightly repricing job updates 14 million rows in a single transaction; for 25 minutes afterwards the secondary shows old prices, checkout charges new ones, and basket abandonment doubles. Why does one large transaction create a lag spike, and how do you restructure the repricing job and the read path?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a nightly job changes 14 million prices in one giant step, and the database copy in the second region takes 25 minutes to catch up. Meanwhile shoppers there see old prices but pay new ones, and many abandon their baskets.

**The everyday analogy:** a supermarket re-labels every shelf overnight behind a curtain that lifts only when the last label is on. The branch across town gets its labels by van 25 minutes later, while its tills already charge the new prices. Better: print the new labels early, stack them behind the old ones, and flip one "today's prices" sign in both shops at the same moment. Where the analogy breaks: the second shop never sees half-done aisles; the secondary shows none of the transaction until it replays the commit record, so the lag lands as one sudden jump, not a gradual drift.

#### Architectural answer

**1. Root cause / core challenge**

Active geo-replication ships the **transaction log** asynchronously, and the secondary **redoes** it. Learn describes two quantities: the **redo queue** (log received but not yet applied) and **redo lag** (time from commit on the primary to replay on the secondary). Learn also says redo lag doesn't make the primary wait, which is why checkout never noticed.

One 14-million-row update produces three effects:

1. **A log burst.** Every changed row, plus every index containing the price column, writes log records. At an illustrative 500 to 800 bytes a row, that is 7 to 11 GB of log in one go. The primary generates it as fast as log rate governance allows; the secondary must replay all of it.
2. **All-or-nothing visibility.** Readers on the secondary only see committed data. Until the secondary has replayed the **commit record** at the very end, every catalogue read sees the old prices. The secondary doesn't drift; it is simply 25 minutes behind.
3. **Competing work on the secondary.** Catalogue queries in the second region compete with redo for CPU and IO. Learn notes that operations taking schema-modification locks, such as index rebuilds, can block the redo thread.

So the defect is not "lag happens". It is that **two regions price from two different points in time**, and the job makes that gap huge once a night.

**How to prove it:** on the secondary, read `redo_queue_size` and `secondary_lag_seconds` from `sys.dm_database_replica_states` through the job window. On the primary, read `replication_lag_sec` in `sys.dm_geo_replication_link_status`. Check that the secondary's service objective matches the primary's; a smaller secondary makes all of this worse.

**2. Production architectural fix**

1. **Batch and pace the job.** Update in chunks of 20,000 to 50,000 rows (tune by measurement), each its own transaction. Only touch rows whose price actually changes; repricing often moves 5 to 10% of rows, not all 14 million. Between batches, read `secondary_lag_seconds` and pause while it is above, say, 10 seconds. Lag now stays in seconds instead of a 25-minute cliff.
2. **Version prices instead of overwriting them.** Better still, make the job insert into `PriceVersion` rows, keyed by product and version, with no updates to live rows. When the load is complete *and* the secondary has replayed it (`last_commit` on the secondary at or past the job's final commit), flip one row: `ActivePriceVersion = 812`. That is one tiny transaction, replicated in milliseconds, so both regions switch together.
3. **Make the read path version-aware.**
   - Catalogue responses carry `priceVersion`, and the basket stores the version the shopper saw.
   - Checkout prices from the basket's version if it is still within an honour window (for example 30 minutes, a commercial decision). Otherwise it shows "price updated" **before** payment, never after.
   - For the basket and checkout pages only, read prices from the primary. That is a small, bounded read load.
4. **Right-size and protect the secondary.** Keep it at the same service objective as the primary, as Learn recommends. Schedule index maintenance away from the repricing window.
5. **Guardrail.** Alert on `secondary_lag_seconds` above 60 for 5 minutes. Make the deployment pipeline reject jobs that change more than a set row count in one transaction.

```sql
-- shape only - check the current docs
-- run on the geo-secondary
SELECT redo_queue_size, redo_rate, secondary_lag_seconds,
       last_commit_time
FROM sys.dm_database_replica_states
WHERE database_id = DB_ID();
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Batched, paced updates | Lag stays at seconds | Prices change gradually over the job; mixed old and new for a while |
| Price versions plus one flip | Both regions switch together | Schema change; old versions to clean up |
| Honour window at checkout | Shopper pays what they saw | Margin risk on price rises within the window |
| Basket and checkout read the primary | Exact prices where it matters | Cross-region reads for that region's checkout |

Batching alone leaves a window where some products show new prices and some old. For promotions that must start at once, versions are the real fix.

**Where this stops working:** if prices change continuously (dynamic pricing every few seconds), a nightly version flip doesn't fit. You then need a pricing service that both regions call, or a replicated price cache with an explicit version on every price.

**Edge cases and exceptions:**

- **Failover in the middle of the job.** Geo-replication is asynchronous, so after a forced failover the batches the secondary hadn't received are gone. Make the job restartable from a watermark (the last product ID applied) and idempotent, so it resumes on the new primary.
- **Prices that must start at midnight.** Pacing can't promise a start time. Load the version early and flip at 00:00, but only once `last_commit_time` on the secondary has passed the load's final commit.

#### Follow-up question and quick answer

> **Follow-up:** Why not call `sp_wait_for_database_copy_sync` after the job so the secondary catches up before the morning?
>
> **Quick answer:** It only blocks the caller until committed transactions are replicated and acknowledged by the secondary; Learn doesn't promise they have been replayed, and it doesn't make replay faster. The secondary can still show old prices, so gate the version flip on the secondary's `last_commit_time` (step 2), with this call as a helper. It is no fix for the big transaction.

> 🔗 **Go deeper:** [Q594. Half-size geo-secondary throttles the primary](#sa-m12/h-q594-half-size-geo-secondary-throttles-the-primary) · [Q562. Finance report blocks redo on the readable replica](#sa-m12/h-q562-finance-report-blocks-redo-on-the-readable-replica) · [Azure SQL: isolation and replication](#sd-consistency/h-azure-sql-isolation-and-replication)

### Q13. Bounded staleness throttles wallet writes

> **Scenario.** A digital wallet's Azure Cosmos DB account uses Bounded staleness, writing in West Europe with a read region in Southeast Asia. During a cash-back promotion, writes to two physical partitions are suddenly throttled although normalised RU consumption sits at 55%, and top-up p99 jumps from 9 ms to 1.1 s. What is throttling the writes, and how do you choose between Bounded staleness, Session consistency with shared tokens and a write-region read path for balance checks?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the wallet promises that its copy in Asia is never too far behind Europe. When a promotion makes writes surge on a few accounts, Asia falls behind, and the database keeps its promise by slowing the writes themselves. Top-ups take over a second just when marketing is paying for the traffic.

**The everyday analogy:** a teacher dictates notes to a remote classroom with one rule: never get more than 100 lines ahead of the slowest copyist. On a normal day nobody notices. During a sudden burst the remote class falls behind and the teacher must stop talking, even though the teacher's voice, like the RU budget, is perfectly fine. Where the analogy breaks: Cosmos DB applies the rule per physical partition, so only the desks taking the burst pause, while every other partition carries on at full speed.

#### Architectural answer

**1. Root cause / core challenge**

It isn't RU. It is the staleness bound. Learn: under Bounded staleness, "if the data lag in a region (determined per physical partition) exceeds the configured staleness value, writes for that partition are throttled until staleness is back within the configured upper bound."

For a multi-region account, the smallest bound you can set is **100,000 write operations or 300 seconds**. Do the arithmetic for a promotion that concentrates top-ups on two partitions:

- if those partitions take 5,000 writes a second each (illustrative), 100,000 operations of backlog is only **20 seconds** of replication lag to Southeast Asia;
- West Europe to Southeast Asia is about 169 ms round trip at the median (Learn's latency table), so a burst that outruns replication for 20 seconds is entirely plausible;
- the throttle hits only the partitions whose replication fell behind, which is why the other partitions, and the 55% RU figure, look healthy.

Reads cost double too: Bounded staleness reads two replicas (a local minority quorum), so **read RU is twice** Session's.

**How to prove it:**

- the `ReplicationLatency` metric (source West Europe, target Southeast Asia) rising during the promotion;
- throttled writes on exactly the two partition key ranges while `NormalizedRUConsumption` stays below 100%;
- check the throttle's substatus in `CDBDataPlaneRequests` against the current docs; it differs from RU-budget throttling.

**2. Production architectural fix**

1. **Mitigate now.** Raise K and T towards the largest values the RPO allows. This buys headroom but doesn't change the design.
2. **Decide what each read needs:**

| Read | Who | Freshness needed | Path |
|---|---|---|---|
| Balance for a spend or withdrawal | Payment service | Authoritative | Enforced at write in West Europe |
| Balance shown after my top-up | The same user | Read-your-writes | Session token |
| Balance on the app home screen | Any user | Seconds stale is fine | Local Southeast Asia replica |
| Statements, history | Any user | Minutes stale is fine | Local replica or read model |

3. **Move the account to Session consistency.** Writes stop being throttled by replication lag, and reads drop to single-replica cost. To give read-your-writes across stateless services:
   - return the **session token** from each top-up and keep it with the user's session (for example in a signed cookie or the API gateway's session store);
   - pass it on reads to the Southeast Asia region. The SDK retries other replicas, then other regions, until data for that token is present.

   Tokens are partition-bound and opaque: store them per wallet, and never modify them. Learn also says to restart applications after changing the default consistency level, so the SDK picks it up.
4. **Never decide money on a replica.** A spend is a conditional write in the write region: a patch with an ETag precondition, or a transactional batch that checks `balance >= amount`. The write itself is the balance check. A stale read can then only produce a "please retry", never an overdraft.
5. **Check the RPO trade with risk.** For a single-write-region account, Learn gives Session an RPO of under 15 minutes on a region loss, and Bounded staleness an RPO bounded by K and T. If the wallet relies on that bound, keep Bounded staleness for the ledger container's account and move display reads, which don't need it, to a Session-consistency read model in a separate account.

**3. Key trade-offs**

| Option | Write latency under bursts | Read cost | What you accept |
|---|---|---|---|
| Bounded staleness | Throttled when lag passes K or T | 2 times read RU | Writes stall to protect remote freshness |
| Session plus shared tokens | Unaffected by remote lag | 1 times read RU | Other users may see stale balances briefly |
| Write-region reads for balance | Unaffected | Southeast Asia users pay about 170 ms | Latency for distant users |
| Conditional write as the check | Unaffected | None extra | Retries on conflict |

**Where this stops working:** if the business needs every region to show the exact balance at all times, no weak level fits. You'd need Strong consistency, with each write paying about two round trips to the farthest region, which Learn blocks by default beyond 8,000 km. In practice that means keeping balance-critical reads in the write region.

**Edge cases and exceptions:**

- **Two writes racing on one wallet.** A cash-back credit and a spend arriving together on one wallet make one ETag precondition fail with `412 Precondition Failed`. Re-read and retry with a short jittered delay and a small cap; if one wallet stays hot, queue its writes through a single writer.
- **Regional failover under Session.** After a West Europe loss, top-ups inside the RPO may vanish while the payment provider still shows them as paid. Reconcile against the provider's records after any failover, before customers notice a missing balance.
- **A missing token looks like a bug.** A user who switches devices has no session token, so their first read may show the old balance. Treat "balance just changed" screens as write-region reads, and log reads made without a token so the rate is visible.

#### Follow-up question and quick answer

> **Follow-up:** A top-up lands in West Europe, and the user's next request hits a different app instance in Southeast Asia with no token. What does the user see?
>
> **Quick answer:** Without the token, that read behaves like Eventual consistency and may show the old balance. Store the latest token per wallet in the session that every instance reads, or route the first read after a top-up to the write region.

> 🔗 **Go deeper:** [Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers) · [Consistency levels in depth](#db-cosmos-modeling/h-consistency-levels-in-depth) · [Q675. Stale address reads across 12 instances](#sa-m14/h-q675-stale-address-reads-across-12-instances)

### Q14. Cross-region quorum reads wreck timeline latency

> **Scenario.** A social network's timeline store runs Azure Managed Instance for Apache Cassandra in three regions with a replication factor of three in each. A configuration change moved reads and writes from LOCAL_QUORUM to QUORUM, and timeline p99 jumped from 9 ms to 160 ms. Explain why, then design a per-operation consistency matrix for timelines, follower counts and blocking a user, given that a block must take effect in every region within two seconds.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** one settings change told every timeline request to wait for confirmation from servers on other continents. Timelines that loaded in a blink now visibly hang, and that's where people scroll away. The safety bought in return is mostly safety nobody needed.

**The everyday analogy:** a joint family spread over three cities, three elders in each house. Deciding tonight's dinner used to need two of the three elders at home. Someone changed the rule to "five of all nine", so every decision now waits for a phone call to another city, and one elder with a bad line slows all three houses. Where the analogy breaks: elders argue, replicas don't; waiting for more of them buys a fresher copy, never a better decision.

#### Architectural answer

**1. Root cause / core challenge**

QUORUM is counted across the whole cluster, not per region. Cassandra defines it as a majority (n/2 + 1) of the replicas. LOCAL_QUORUM is a majority of the replicas in the coordinator's own datacentre.

Do the arithmetic. Three datacentres at a replication factor of three gives **nine replicas** for each row:

- LOCAL_QUORUM needs 2 of the 3 local replicas, all a millisecond or two away.
- QUORUM needs 5 of the 9. The local datacentre holds only 3, so **every** request must wait for at least two replies from another region.

So the change turned every timeline read and write into a cross-region operation. The jump from 9 ms to 160 ms is the inter-region round trip, plus the tail of the slowest of five replicas, showing through. Exact round trips depend on the region pair, so measure yours. The change also coupled the regions: one slow remote region now slows all three.

It bought almost nothing. A timeline is a per-user, append-mostly view. A second of cross-region staleness on someone else's post is invisible to the reader.

**How to prove it:**

- In the driver's per-statement metrics, split request latency by consistency level. The QUORUM requests carry the whole regression.
- Compare coordinator latency (`ClientRequest` read and write) with table-level local read latency. The local figure stays flat while the coordinator figure jumps, so the time goes on the network. Managed Instance sends node metrics to Azure Monitor and Prometheus.
- Trace one read in cqlsh (`TRACING ON`). The trace shows messages sent to replicas in a remote datacentre.

**2. Production architectural fix**

1. **Revert now.** Set the default execution profile back to LOCAL_QUORUM. Pin the local datacentre in the driver's load-balancing policy so the coordinator is always local.
2. **Make consistency a per-operation choice, not a global default.** Give each operation its own named execution profile:

| Operation | Write | Read | Why |
|---|---|---|---|
| Timeline fan-out append | LOCAL_QUORUM | n/a | Local durability. Other regions catch up asynchronously. |
| Own-timeline read after posting | n/a | LOCAL_QUORUM | 2 + 2 > 3 in the region, so you read your own write |
| Timeline read | n/a | LOCAL_ONE, speculative retry | Cheapest. The table's `speculative_retry` setting clips the tail. |
| Follower count | Event stream, then one materialised value at LOCAL_ONE | LOCAL_ONE | Approximate by design |
| Block a user | **EACH_QUORUM** | LOCAL_QUORUM | Majority in every region before the acknowledgement |
| Unblock | LOCAL_QUORUM | LOCAL_QUORUM | Arriving late to an unblock is safe |

3. **Why EACH_QUORUM meets the two-second rule.** EACH_QUORUM acknowledges only after 2 of 3 replicas **in every datacentre** hold the block. A LOCAL_QUORUM read in any region touches 2 of 3 local replicas, so it must overlap one that has the block. Visibility is immediate from the moment the call returns. You pay once, on a rare, user-initiated action: about one round trip to the farthest region (100 to 200 ms, illustrative).
4. **Plan for a region that can't answer.** EACH_QUORUM then fails. Don't quietly downgrade it.
   - Write the block at LOCAL_QUORUM.
   - Publish a block event that every region's feed, messaging and comment services consume, and that they enforce on the read path.
   - Alert on-call.
   - Any read-path cache of block lists must be invalidated by that event. A TTL longer than two seconds breaks the rule.
5. **Keep follower counts off Cassandra counters on the hot path.** A counter increment isn't idempotent, so a timed-out increment can't be safely retried. Aggregate follow events in a stream processor and write the materialised count every few seconds.
6. **Prove the SLO.** In each region, a synthetic prober blocks a test account every minute and reads the block back from the other two regions. Alert if time-to-visible exceeds one second at p99.
7. **Guardrail.** The data-access library refuses QUORUM, ALL and EACH_QUORUM on multi-datacentre keyspaces unless the statement is on a reviewed allowlist. Driver configuration changes go through code review, not a config map.

**3. Key trade-offs**

- **EACH_QUORUM for blocks:** correct from the acknowledgement, but the block depends on every region being up. The fallback is event-enforced, so it's eventually correct and needs an alert.
- **LOCAL_ONE timeline reads:** lowest latency, but a lagging local replica can return a slightly stale timeline. Use LOCAL_QUORUM where the user must see their own post.
- **Speculative retry:** cuts p99, but adds some extra read load.
- **Materialised counts:** cheap and retry-safe, but seconds stale.

**Where this stops working:** if a feature needs cross-region read-your-writes on every action (shared editing across continents, say), per-operation consistency levels can't hide the round trip. Home each object in one region and route writers there.

**Edge cases and exceptions:**

- **"Local" means local to the coordinator, not to the app.** If the driver's configured local datacentre name is wrong, a LOCAL_QUORUM request can run entirely in a remote region while the config review looks clean. Check the coordinator's datacentre in traces or per-node driver metrics from each region after every deployment.
- **Block then unblock from two devices in two regions.** Cassandra keeps the write with the later timestamp, so clock skew between app hosts can let the older action win. Write both actions through the blocker's home region, or store a version number and keep the higher one.

#### Follow-up question and quick answer

> **Follow-up:** Why not use plain QUORUM for blocks only? It's simpler than EACH_QUORUM.
>
> **Quick answer:** QUORUM's 5 of 9 can be satisfied by the 3 local replicas plus 2 in one remote region, leaving the third region with no copy at acknowledgement. A LOCAL_QUORUM read there misses the block. Only EACH_QUORUM guarantees a majority in every region.

> 🔗 **Go deeper:** [Quorums: N, R and W](#sd-consistency/h-quorums-n-r-and-w) · [Q246. Quorum placement for a two-region lock cluster](#sa-m05/h-q246-quorum-placement-for-a-two-region-lock-cluster)

### Q15. Enterprise staleness budget for 60 teams

> **Scenario.** A global retailer's 60 teams read from replicas on Azure SQL, PostgreSQL and Cosmos DB, each with its own idea of acceptable staleness. Post-incident reviews link four of last year's nine checkout incidents to replica lag of 5 to 90 seconds that nobody alerted on. How do you define a staleness budget per data class, a shared read-routing library that gives read-your-writes, and lag SLOs that every platform team must publish and meet?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** many teams read copies of the database that trail the original by anything from seconds to a minute and a half. Nobody agreed how old a copy may be, so a shopper can be charged a price or promised stock that changed a minute ago. Four checkout incidents in a year is the bill.

**The everyday analogy:** a big railway station where each platform's departure board is updated by its own clerk. Some clerks refresh every few seconds, some every minute and a half, and no board says how old it is, so passengers sprint for trains that have already left. The fix: label every board with its age, cap that age, and send anyone who just bought a ticket to the booking office. Where the analogy breaks: a stale paper board at least looks old; a lagging replica answers as confidently as a fresh one, so you need a heartbeat to see the lag.

#### Architectural answer

**1. Root cause / core challenge**

Lag isn't a bug. It's a property of every asynchronous replica, and it peaks exactly when checkout matters: at peak write rate. Three gaps let it cause incidents:

- **No contract.** Each team decided for itself which reads may be stale, so a checkout service read stock or price from a replica nobody had promised was fresh.
- **No shared measure.** Each engine reports lag differently:
  - Azure SQL's `replication_lag_sec` measures commit-to-**hardened** on the geo-secondary, not commit-to-visible. Learn says to compare `last_commit` times on the two databases to measure the visible gap.
  - PostgreSQL's Read Replica Lag (`physical_replication_delay_in_seconds`) is time since the last replayed transaction, so it rises on an idle primary.
  - Cosmos DB shows replication latency in the portal's Consistency metrics.

  Nobody compared like with like, so nobody alerted.
- **No fallback.** When lag grew, code kept reading the replica.

**How to prove it:** replay the four incidents against replica lag and checkout errors on one time axis. Then count, from connection strings in configuration, how many services read replicas on checkout paths.

**Worked example:** a price change commits on the primary at 12:00:00, and a replica is running 90 s behind.

| Lag | Replica shows old price until | Checkouts at the old price (illustrative 50 a second for that item) |
|---|---|---|
| 5 s | 12:00:05 | 250 |
| 90 s | 12:01:30 | 4,500 |

Lag doesn't add a new kind of error; it multiplies every error by its duration.

**2. Production architectural fix**

1. **Define data classes and budgets.** Enterprise architecture owns the classes, and each product owner signs the class for their data:

| Class | Examples | Staleness budget | Replica allowed |
|---|---|---|---|
| 0 Decision | Stock reserve, payment, price charged | 0 | No: primary or owning service |
| 1 Own writes | Basket, address, order status | Read-your-writes; others 5 s | Yes, with a fence |
| 2 Shared reference | Catalogue, browse prices, reviews | 30 s p99, 5 min ceiling | Yes |
| 3 Analytical | Reports, extracts | 15 min | Yes, or the analytics platform |

2. **Measure lag the same way everywhere with a heartbeat.** Each relational primary writes a timestamp row every second. Lag is the current time minus the heartbeat read on the replica. It measures what readers actually see, identically on SQL, PostgreSQL and MySQL, and it doesn't rise on an idle primary. Native metrics stay as a second signal.
3. **Ship one read-routing library** (shape only):
   - The caller declares a class: `Read(DataClass.OwnWrites, …)`.
   - After a write, the library stores a fence in the user's session:
     - PostgreSQL: the commit LSN (`pg_current_wal_lsn()`), checked against `pg_last_wal_replay_lsn()` on the replica;
     - Cosmos DB: the session token, which Learn says can be passed between clients unmodified;
     - Azure SQL: a timestamp compared with the replica's heartbeat.
   - It uses a replica only if the replica has passed the fence **and** its heartbeat age is inside the class budget. Otherwise it reads the primary.
   - A circuit breaker caps fallback. If more than 20% (illustrative) of reads fall back, Class 2 reads are served from cache rather than stampeding the primary.
4. **Platform teams publish lag SLOs.** For example, p99 heartbeat lag of 2 s or less up to a stated write rate, and 10 s during declared batch windows. Each team states that write-rate ceiling from a load test, and alerts at half the budget. A breach burns error budget like any availability SLO.
5. **Govern it:**
   - The architecture review requires a data class on every new read path.
   - Replica connection strings are issued only through the library's configuration, so a raw replica connection is a policy finding.
   - The checkout reliability forum reviews monthly lag-SLO reports.
6. **Roll out in phases:**
   - Weeks 1 to 4: heartbeats and alerts on every replica.
   - Weeks 5 to 12: the library in the checkout and payment teams.
   - Next two quarters: the remaining teams, ranked by incident exposure.

   Success means **zero lag-caused checkout incidents**, the replica share of reads held or improved, and primary fallback under 5% (illustrative).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Fences and fallback | Correct reads for users | Extra primary load when lag spikes |
| Heartbeat measure | Comparable across engines | One write a second per primary, and a table to own |
| Class 0 banned from replicas | Removes the incident class | Primary sized for decision reads |

**Where this stops working:** if the write rate runs above what a replica can apply for long periods, lag grows without bound. Routing then pushes everything onto the primary. That needs sharding or a purpose-built read model, not a smarter library.

**Edge cases and exceptions:**

- **Fences after a failover.** A stored LSN or timestamp from the old primary may be ahead of anything the promoted replica ever received, so those sessions fall back to the primary for good, or worse, compare against meaningless numbers. Stamp every fence with a primary epoch and discard fences from an older epoch.
- **Read-your-writes across devices.** A fence in a browser session doesn't follow the user to their phone, so the new address can vanish there for up to the Class 1 budget. Keep the fence server-side, keyed by user.

#### Follow-up question and quick answer

> **Follow-up:** A team says time-based pinning to the primary for 10 seconds after a write is good enough. Is it?
>
> **Quick answer:** Only while lag stays under 10 seconds, and this retailer saw 90. A fence such as an LSN or a session token is exact. A timer is a guess that fails silently at peak. Allow timers only for Azure SQL, and only with the heartbeat check on top.

> 🔗 **Go deeper:** [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them) · [C#: read-your-writes routing](#sd-replication-sharding/h-c-read-your-writes-routing) · [Q226. Monotonic reads across two lagging replicas](#sa-m05/h-q226-monotonic-reads-across-two-lagging-replicas)

### Q16. Zero data loss halves instant-payment throughput

> **Scenario.** A pan-European instant-payments processor is told by its supervisor to show zero data loss if a region fails. Synchronous replication between its two regions, 900 km apart, adds 11 ms to every commit and cuts peak throughput from 8,000 to 4,000 transfers a second, below the 6,500 the scheme requires at peak. Which architecture meets both demands, and how do you present the latency, throughput and recovery trade-off to the regulator and the board?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the regulator wants proof that no confirmed payment can vanish if a whole region fails. The obvious way, waiting for the far region on every payment, halves how many payments the system can handle, and peak demand is above that halved figure.

**The everyday analogy:** a notary office that must courier a copy of every signed deed to a second office 900 km away before the client may leave. If the clerk keeps the ledger locked while waiting for each courier's call, the queue halves. A smarter clerk files the deed, frees the ledger for the next client, and seats finished clients in the lounge until one call confirms the whole stack. Where the analogy breaks: a courier's stack can arrive with one envelope missing, but a transaction log is strictly ordered, so a confirmation for the last entry really does cover every earlier one.

#### Architectural answer

**1. Root cause / core challenge**

The 11 ms is physics: light in fibre covers about 200 km a millisecond, so 900 km is about 9 ms round trip before any flush. What you can fix is the **halving**, and that is Little's law, not bandwidth:

- Throughput = work in flight ÷ time per item. At 8,000 transfers a second, a commit path of about 11 ms means roughly 88 commits in flight (8,000 × 0.011).
- Add 11 ms with that concurrency fixed, and 88 ÷ 0.022 s is **4,000 a second**: exactly what you saw.
- So something caps concurrency. The usual culprit is **row locks held across the remote round trip**: on the scheme settlement account, on internal fee accounts, on the sequence row. A lock held for 22 ms allows at most about 45 commits a second on that row.

Reaching 6,500 at 22 ms needs about 143 transfers in flight, with no hot row serialising them.

**How to prove it:** run the load test with injected latency of 0, 5, 11 and 20 ms. Plot throughput against latency next to lock-wait time per resource. If throughput falls as 1 ÷ latency and lock waits concentrate on a handful of rows, concurrency is the cap.

**2. Production architectural fix**

Separate **durability** from **locking**: commit locally, release the locks, and withhold the acknowledgement until the commit is safe in the second region.

```mermaid
sequenceDiagram
    participant S as Scheme
    participant A as Payment service
    participant P as Primary region DB
    participant B as Durability barrier
    participant R as Secondary region DB
    S->>A: Transfer request
    A->>P: Commit locally, zone-redundant
    P-->>A: Committed, locks released
    A->>B: Wait for my commit
    B->>R: One sync wait covers all earlier commits
    R-->>B: Hardened
    B-->>A: Release batch
    A-->>S: Accept
```

1. **Zone loss: RPO 0 inside the region.** Run the primary zone-redundant, which replicates synchronously across zones over a sub-2 ms hop.
2. **Region loss: acknowledge only after the remote harden.** Azure SQL active geo-replication is asynchronous, but Learn documents `sp_wait_for_database_copy_sync`. Called after a commit, it blocks until the last committed transaction is hardened **and redone** on the geo-secondary.
   - Don't call it once per transfer. A durability-barrier service calls it every few milliseconds and releases every transfer that committed before the call started.
   - Locks are long gone, so concurrency is no longer capped. Each transfer pays about 11 ms more response time, well inside the scheme's ten-second limit, and peak throughput returns to the local commit capacity.
   - Learn warns that the wait grows with untransmitted log, so alert on barrier latency.
3. **Why this is zero loss for what matters.** The log is sequential, so a hardened barrier covers every earlier commit. A transfer committed locally but not yet hardened was **never acknowledged**. If the region dies then, the scheme times the transfer out and the payer is never told it succeeded. Keep an idempotent instruction log so operations can reconcile those in-doubt items after a forced failover.
4. **Remove the hot rows anyway.** Split settlement and fee accounts into sub-accounts, sharded by transfer ID and swept every second ([Q21](#perf-m01/h-q21-shared-fee-and-suspense-accounts-cap-the-ledger)). Use range-allocated sequences instead of one sequence row.
5. **Options you rejected, and say so in writing:**
   - **Fully synchronous DB replication:** today's design, which fails on throughput.
   - **Cosmos DB with strong consistency:** for a multi-region account (which allows only one write region at this level), Learn puts write latency at twice the round trip between the two farthest regions, plus 10 ms at p99. It's viable only with a nearer third region.
   - **Synchronous journal plus asynchronous database:** replicate a small instruction journal synchronously (Event Hubs geo-replication has a synchronous mode; check the current docs) and replay it after failover. More moving parts.
6. **Present it as a decision table.** Per option: measured p99 commit time, peak transfers a second at 1.3x load, RPO for **acknowledged** payments, drilled RTO, run cost and the failure accepted. The regulator gets the drill evidence and the in-doubt reconciliation procedure. The board signs the risk appetite: "RPO 0 for acknowledged payments; in-doubt items reconciled within N minutes."

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Commit, then barrier, then ack | Throughput restored; RPO 0 for acks | +11 ms response; barrier is a critical component |
| Sub-account sharding | No hot rows | Sweep jobs and reconciliation controls |
| Synchronous journal | Small sync payload | Replay logic, double storage |

**Where this stops working:** if the supervisor defines loss as any **locally committed** transaction rather than any acknowledged one, the barrier doesn't satisfy it. You're back to synchronous commit, with throughput bought by removing every hot row and adding concurrency.

**Edge cases and exceptions:**

- **The barrier service restarts mid-batch.** Transfers it was holding are committed but unacknowledged. A new instance must issue a fresh `sp_wait_for_database_copy_sync` call before releasing them; it covers every earlier commit.
- **Hardened, but too late for the scheme.** A transfer can commit, harden and then miss the scheme's timeout, so the scheme treats it as failed while your ledger moved the money. Put these on the in-doubt list with the never-hardened ones, and reverse or report them by the scheme's rules.

#### Follow-up question and quick answer

> **Follow-up:** The secondary region is degraded and the barrier wait climbs to 2 seconds. What happens?
>
> **Quick answer:** Acknowledgements slow, and once the in-flight queue fills you shed new transfers rather than acknowledging unprotected ones. The board pre-approves whether to keep RPO 0 and lose throughput, or to declare a degraded mode with a stated RPO for a bounded time. Either way it's a documented, pre-agreed switch, not an on-call improvisation.

> 🔗 **Go deeper:** [Q287. Synchronous or asynchronous geo-replication for authorisations](#sa-m06/h-q287-synchronous-or-asynchronous-geo-replication-for-authorisations) · [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [RPO and RTO: the two numbers that design everything](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything)

### Q17. On-premises primary leaves cloud replicas 40 seconds behind

> **Scenario.** A social platform leaving its own data centres keeps its MySQL user-graph primary on-premises and serves reads from Azure Database for MySQL replicas over ExpressRoute. At evening peak, replication lag reaches 40 seconds and unfollowed accounts reappear in feeds. Moving the primary is nine months away and 25 teams depend on it. How do you find whether the link, the replica's apply rate or write bursts cause the lag, and what interim design keeps feeds correct?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the main copy of who-follows-whom still lives in the old data centre, and the cloud copies that feeds read from run up to 40 seconds behind at the evening peak. So when someone unfollows an account, it keeps popping back into their feed. Users read that as "the app ignores me".

**The everyday analogy:** a newspaper printed in one city and trucked to another. Late news can be slow because the truck is stuck (the link), because the local depot can't sort bundles fast enough (apply), or because tonight's special edition is three times thicker (a burst). The interim fix is a stop-press slip stapled to each copy at the kiosk: "these readers changed their minds today". Where the analogy breaks: a kiosk can phone the printing press for the latest news; a replica can't, so the feed service has to do the asking, through the GTID wait or the overlay.

#### Architectural answer

**1. Root cause / core challenge**

The Azure replicas use **data-in replication**: binlog replication from an external source into flexible server, by file position or GTID. Learn notes it works with private access (VNet integration), but not when the server is reachable only through a private endpoint. Like every asynchronous replica, lag has three possible sources, and each needs a different fix:

1. **Receive lag** (the link or the source). The replica's I/O thread can't pull binlog as fast as the source writes it: ExpressRoute bandwidth, latency, or a busy source.
2. **Apply lag** (the replica). The binlog has arrived, but the applier can't replay it fast enough: too few parallel workers, tables without primary keys, a long DDL, or a replica smaller than the source.
3. **Bursts** (the workload). Evening fan-out jobs or bulk graph rewrites produce more binlog than either stage can absorb, and the backlog takes minutes to drain.

The reappearing accounts are the symptom: an unfollow is committed on-premises, but the feed reads an Azure replica that hasn't applied it.

**How to prove which one.** Learn's troubleshooting page gives the signatures from `SHOW REPLICA STATUS`:

- **Receive lag:** the source's current binlog file is ahead of the file the replica has received, and the I/O state is "Waiting for source to send event". Check source CPU, then ExpressRoute `BitsInPerSecond` and `BitsOutPerSecond` against circuit bandwidth, at one-minute grain over the peak.
- **Apply lag:** same file, but the executed position (`Exec_Source_Log_Pos`) trails the read position (`Read_Source_Log_Pos`). Check `performance_schema.replication_applier_status_by_worker` and replica CPU and IOPS.
- **Bursts:** the I/O state reads "waiting for the SQL thread to free enough relay log space". The slow query log on the source names the large transactions.

Chart source binlog bytes a second, received position and executed position on one time axis for three evenings. The widening gap shows you the cause.

**Worked example:** illustrative evening peak. The source writes binlog at 12 MB a second, and the replica applies 10 MB a second.

- Each second of peak adds 2 MB of backlog, which is 1/6 of a second of lag (2 ÷ 12).
- After 240 seconds of peak: 480 MB of backlog and 40 seconds of lag, the figure you see.
- After the peak, writes drop to 4 MB a second, so the replica has 6 MB a second spare and drains the 480 MB in 80 seconds.

A replica only 17% too slow builds tens of seconds of lag, because the shortfall compounds all peak.

**2. Production architectural fix**

**Interim design for correctness, which doesn't wait for the lag fix.**

1. **Overlay recent graph changes.** On every follow, unfollow and block, the graph service also writes a small change record to a regional overlay store in Azure (Azure Managed Redis, or a Cosmos DB container with TTL). Keep each record for longer than the worst lag: 10 minutes, illustrative. Feed assembly reads the replica, then applies the overlay for the viewer. The newest overlay record for a pair wins over the replica, so an unfollow hides the post at once and a refollow shows it again.
2. **Read-your-writes for the actor.** For the user who just unfollowed, the feed service can wait for the replica to apply the write's GTID (`WAIT_FOR_EXECUTED_GTID_SET` with a 200 ms timeout), then fall back to the overlay. This needs GTID mode on the replication link.
3. **Ship the overlay as a library, not a request.** Put it in the shared graph-client package the 25 teams already use, so they get it with a version bump. Teams that read the graph tables directly are found from query logs and moved first.

**Lag reduction, by cause:**

- **Link:** right-size the ExpressRoute circuit for peak binlog throughput plus headroom. Compress replication traffic only where the MySQL version supports it (check the current docs).
- **Apply rate:** Learn says flexible server replicas apply in parallel by default. Help them:
  - Add primary keys to every replicated table.
  - Size the replica at least as large as the source.
  - Set `binlog_group_commit_sync_delay` on the on-premises source, about 1,000 µs per Learn's guidance, to form bigger commit groups that apply in parallel. Keep it at 0 on the replica.
- **Bursts:** throttle bulk graph jobs at the source, chunk them into small transactions, and move DDL outside the peak.

**Governance for nine months:**

- Publish a lag SLO, for example p99 of 5 s at evening peak (illustrative).
- Graph-platform owners review it weekly.
- Freeze new direct replica consumers.

Success means zero reappearing-unfollow reports and overlay hit rates trending down as lag falls.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Overlay store | Correct feeds whatever the lag | Another store, a TTL to tune, a library to own |
| GTID wait | Exact for the actor | Up to 200 ms extra on that read |
| Bigger circuit | Removes receive lag | Run cost until the primary moves |
| Group-commit delay | Faster parallel apply | Small added commit latency on-premises |

**Where this stops working:** the overlay covers point changes (unfollows, blocks). If a bulk change such as a mass account takedown exceeds the overlay's TTL or size, feeds must read the primary, or pause that cohort, until the replica catches up.

**Edge cases and exceptions:**

- **Unfollow, then follow again inside the TTL.** If the overlay records "unfollow wins", a refollow stays hidden for up to 10 minutes. Store each user pair's latest action with its source commit time, and let the latest action win.
- **The lag figure lies during receive lag.** `Seconds_Behind_Source` compares the applier with what the replica has already received, so it can read near zero while the link is minutes behind. Use a heartbeat table written on the source as your lag SLO measure.

#### Follow-up question and quick answer

> **Follow-up:** Why not just reverse the direction now: primary in Azure, with on-premises replicas?
>
> **Quick answer:** That **is** the primary move, which is nine months of dependency work for 25 teams. Doing it early puts every on-premises writer across ExpressRoute on its commit path. The overlay fixes correctness this week, and the lag work shrinks the risk of the eventual cut-over.

> 🔗 **Go deeper:** [Azure Database for MySQL flexible server](#azs-databases/h-azure-database-for-mysql-flexible-server) · [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them)

### Q18. Consensus store caps flash-sale reservations

> **Scenario.** A flash-sale platform coordinates stock reservations through leases in a three-node Raft-based key-value store. At 30 times normal traffic, every one of 12,000 lease writes a second goes through the single leader, lease p99 rises to 900 ms and checkouts time out. A proposal to grow the cluster to seven nodes is on the table. Why will more nodes not raise write throughput, and how do you partition the coordination or take it off the hot path?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** every stock reservation in the flash sale has to be approved by one single machine, and at 30 times normal traffic that machine is swamped. Checkouts time out and sales are lost. The tempting fix, adding more machines, makes that one machine's job harder.

**The everyday analogy:** a restaurant kitchen at Friday rush with one head chef who must stamp every order ticket and shout it to each sous-chef, waiting for most of them to shout back before the dish can start. Hiring four more sous-chefs means more shouting per ticket, not more tickets. The fix is to give each waiter a pad of 100 pre-stamped tickets, so the chef stamps pads, not orders. Where the analogy breaks: extra sous-chefs at least cook; extra Raft followers only copy the leader's log, adding resilience and cost but never capacity.

#### Architectural answer

**1. Root cause / core challenge**

Raft is leader-based. The etcd FAQ says it plainly: the leader handles every request that needs consensus, and followers forward writes to it. Each lease write costs the leader:

- one log append and fsync;
- one send to every follower;
- the wait for a majority to fsync and acknowledge.

Throughput is bounded by **one machine's** disk and network, however many nodes exist.

**Seven nodes make it worse, not better:**

- The majority rises from 2 of 3 to 4 of 7, so each commit waits for a slower fourth-fastest replica.
- The leader sends 6 copies of every entry instead of 2, tripling its per-write network and CPU cost.
- etcd's own guidance: no more than seven members, and larger clusters write **slower** because data must be replicated across more machines.

The queueing arithmetic explains the 900 ms. By Little's law, 12,000 writes a second × 0.9 s is about **10,800 writes in flight**. Latency like that means the arrival rate is above the leader's service rate: utilisation is pinned at 1 and the queue grows until clients time out.

The design flaw is upstream. **Stock reservation doesn't need a consensus log entry per unit.** It needs an atomic, durable decrement per SKU. Consensus is for low-rate, high-value decisions such as membership, configuration and leader election.

**How to prove it:** the store's metrics show leader proposal rate flat at its ceiling, pending proposals climbing, and WAL fsync latency rising. Follower CPU is low. A load test at 3, 5 and 7 nodes shows peak write rate falling as members are added.

**2. Production architectural fix**

1. **Decline the seven-node proposal.** Keep three nodes, or five if you need to survive two failures. Size the leader's disk for fsync latency, because that is the ceiling.
2. **Lease blocks of stock, not single units.** A checkout node asks the store for a **block** of, say, 100 units of a SKU, as one write, and then hands units out from memory.
   - 12,000 reservations a second become about 120 consensus writes a second.
   - Unused units return when the block lease expires or at sale end.
   - Size blocks smaller as stock runs low, and switch to single units for the last few hundred, so stock doesn't strand on one node.
3. **Or move the decrement to a partitioned store.** Keep per-SKU stock in Azure SQL or Cosmos DB with a conditional decrement:
   - Azure SQL: `UPDATE … SET stock = stock - 1 WHERE stock > 0`.
   - Cosmos DB: a Patch `incr` of -1 with a filter predicate. Learn documents conditional patch.

   Many SKUs spread across partitions. A hot SKU gets split into buckets ([Q22](#perf-m01/h-q22-sneaker-drop-outruns-a-single-stock-row)).
4. **If you must keep consensus for leases, partition it.** Run N independent Raft groups (multi-Raft), each owning a hash range of SKUs. Throughput scales with the number of leaders. It doesn't help a single viral SKU, so combine it with step 2.
5. **Admit before you reserve.** Put a waiting room ahead of checkout that admits shoppers at the rate the reservation tier sustains in testing, with 30% headroom (illustrative). The consensus tier never sees 30x.
6. **Prove it.** Load-test at 30x with production SKU skew, the top SKU at 20% of traffic for example. Pass criteria: reservation p99 under 50 ms (illustrative), zero oversell in the reconciliation, and leader proposal rate under 50% of its measured ceiling.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Block leasing | 100x fewer consensus writes | Stock can strand on a crashed node until lease expiry |
| Partitioned store, conditional decrement | Scales with partitions | Hot SKUs still need buckets |
| Multi-Raft | Keeps the familiar store | More clusters to run; doesn't fix one hot SKU |
| Waiting room | Protects every tier | Shoppers wait, and the queue needs fair-ordering rules |

**Where this stops working:** block leasing breaks down when stock is tiny relative to nodes, say 500 units across 200 checkout pods. Blocks of 2 or 3 strand too much. Use one authoritative conditional decrement per unit, behind a waiting room that admits only a little over the stock count.

**Edge cases and exceptions:**

- **Leader election mid-sale.** While a new leader is elected (bounded by the election timeout), no consensus write succeeds. With block leasing, pods keep selling from the blocks they hold, so size blocks to cover at least one election at peak rate.
- **A paused pod outlives its lease.** A long garbage-collection pause or VM freeze can let a block lease expire while the pod still believes it owns the units, and the store has already returned them: oversell. Commit each order with the block's lease ID (a fencing token) and reject it if that lease is gone.

#### Follow-up question and quick answer

> **Follow-up:** A checkout pod holding a block of 100 crashes. What happens to those units?
>
> **Quick answer:** They stay reserved until the block lease expires, so keep the lease short (30 seconds, illustrative) and have pods renew it while healthy. On expiry the store returns the unconsumed count. The pod's sold units were already committed per order, so reconciliation sums orders, not the pod's memory.

> 🔗 **Go deeper:** [Consensus](#sd-coordination/h-consensus) · [etcd: the cluster's memory, kept by Raft](#k8s-control-plane/h-etcd-the-cluster-s-memory-kept-by-raft) · [Admission and inventory](#sd-case-flash-sale/h-admission-and-inventory)

> **Mini-challenge:** *(Enterprise Architect)* A retail group's platform board must approve two standards for 40 teams. Standard 1: every Cassandra keyspace, replicated three ways in each of three regions, uses QUORUM "to be safe". Standard 2: after any write to a PostgreSQL primary, the app reads from the primary for 10 seconds, then goes back to the replicas. Last Black Friday, replica lag peaked at 25 seconds. Which flaws do you raise, and what do you approve instead?

<details><summary>Answer</summary>

**Standard 1 makes every request a cross-region request.** Three regions at a replication factor of three is nine replicas. QUORUM needs 5 of 9, and the local region holds only 3, so every read and write waits for at least two remote replies. That is how a timeline went from 9 ms to 160 ms ([Q14](#perf-m01/h-q14-cross-region-quorum-reads-wreck-timeline-latency)); the standard spreads that estate-wide. Approve LOCAL_QUORUM (2 of 3 local) as the default, and EACH_QUORUM only for the small class that must be visible in every region, such as blocks.

**Standard 2 is a timer, and timers fail silently at peak.** With lag at 25 seconds, any read between 10 and 25 seconds after a write can come back stale. Approve a fence instead: carry the write's LSN and read a replica only once it has replayed past it ([Q11](#perf-m01/h-q11-notification-opens-a-post-the-replica-lacks), [Q15](#perf-m01/h-q15-enterprise-staleness-budget-for-60-teams)). Then make each platform publish a lag SLO per data class, with an alert.

</details>

## Hot accounts, high-contention locking and inventory counters (Q19–Q27)

### Q19. Marketplace merchant balance row serialises captures

> **Scenario.** A payment facilitator posts every card capture to its merchant's balance row in Azure SQL. One marketplace merchant now receives 3,500 captures a second at peak; the row serialises behind its lock, posting p99 reaches 1.9 s, and deadlocks with the payout job hit 40 a minute. Compare sub-account sharding, append-only postings with periodic balance roll-up, and batched netting, and explain what each does to real-time available-balance checks.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** one very busy merchant's balance is a single line in the database, and every card payment queues to change it. Payments to that merchant now take nearly two seconds to post, and the payout job keeps colliding with them. The merchant's success is jamming the system.

**The everyday analogy:** a wedding gift table with one guestbook and one pen, where every guest must write their gift amount and update the running total before leaving. The better table has a box: guests drop envelopes, someone totals them every few minutes, and the family, who are the only ones spending, read "last total plus envelopes since". Where the analogy breaks: a guest dropping the same envelope twice is obvious at a wedding; a retried capture isn't, which is why every posting carries an idempotency key.

#### Architectural answer

**1. Root cause / core challenge**

Every capture runs `UPDATE balance SET amount = amount + @x` on the same row, inside a transaction that also inserts the posting. The exclusive lock is held until commit, so the row's ceiling is 1 ÷ lock hold time.

- At an illustrative 0.4 ms hold, including the log flush, one row handles about 2,500 updates a second.
- 3,500 arrivals against 2,500 service is utilisation above 1, so the queue grows until the burst ends. That's your 1.9 s p99.

Azure SQL's optimized locking is always on. It releases row locks early and avoids escalation, but it can't make two writers share **one** row: the second waits on the first transaction's TID lock.

The deadlocks come from **lock order**:

- A capture locks the balance, then inserts the posting.
- The payout job reads postings, then locks the balance to debit it.

Two resources taken in opposite order, at 3,500 a second, give you 40 deadlocks a minute.

The key observation: **captures are credits**. A credit can never overdraw. Only payouts, refunds and chargebacks debit, so only they need a real-time available-balance check.

**How to prove it:**

- `sys.dm_exec_requests` shows `LCK_M_X` or `LCK_M_S_XACT_MODIFY` waits, all on one key.
- Deadlock graphs captured through Extended Events show the capture and the payout as the two victims, with the balance key and the postings index as the two resources.

**2. Production architectural fix**

1. **Today:** make the payout job take locks in the same order as captures (balance first), and run it in small batches. Deadlocks drop to near zero, though the hot row stays.
2. **Durable fix: append-only postings with a roll-up.** It suits a credit-heavy merchant best.
   - A capture becomes **insert-only**: one posting row with an idempotency key. No balance row is touched.
   - Use a non-sequential clustered key such as (merchant, capture ID), or `OPTIMIZE_FOR_SEQUENTIAL_KEY`, so inserts don't pile onto the last page.
   - A roll-up job, one per merchant every second, writes `balance_snapshot(asof_posting_id, amount)`.
   - Available balance = latest snapshot + `SUM(postings after asof)`. That's a small range seek, because it covers at most about a second of postings.
3. **Gate debits on the exact balance.** A payout or refund locks the merchant's **debit gate** row, a different row from any capture. It computes the exact available balance (snapshot + tail − pending debits), inserts the debit posting and commits. Debits run at tens a minute, so the gate never gets hot.

```sql
-- shape only - check the current docs
SELECT @avail = s.amount + ISNULL(SUM(p.amount), 0)
FROM balance_snapshot s
LEFT JOIN postings p
  ON p.merchant_id = s.merchant_id
 AND p.posting_id > s.asof_posting_id
WHERE s.merchant_id = @m
GROUP BY s.amount;
```

4. **Guardrail.** Alert when any single key exceeds 50% of its measured update ceiling (illustrative). Load-test the top 10 merchants at 2x their peak every quarter.

**How the three options compare on available balance:**

| Option | Write path | Available-balance check | Cost |
|---|---|---|---|
| Sub-account sharding (N rows) | Credit a random one of N; capacity × N | Must sum N rows; a debit locks all N, or one with enough funds | Debits get harder as N grows |
| Append-only plus roll-up | Insert only; no hot row | Exact: snapshot plus a one-second tail | Roll-up job and snapshot table |
| Batched netting | Buffer for 100 ms, one net posting | Lags by the batch window | Buffer must be durable; added latency |

Batched netting is the right answer when the **source** of the burst is a single upstream feed, such as a settlement file. For live captures, the buffer becomes a new place to lose money unless it sits on a durable queue.

**3. Key trade-offs**

- **Append-only:** best throughput and exact balances. Reads cost a small aggregate, and postings grow, so partition by month.
- **Sub-accounts:** simple for credits, but they push complexity onto every debit and every report.
- **Netting:** cheapest writes, but the balance is always a batch behind. That's unacceptable when instant payouts read it.

**Where this stops working:** if a merchant were **debit**-heavy, with thousands of refunds or payouts a second, the single debit gate would become the hot row. You'd need sub-account sharding of the spendable balance with periodic rebalancing ([Q20](#perf-m01/h-q20-payroll-funding-account-locks-up-salary-day)).

**Edge cases and exceptions:**

- **Out-of-order commits fool the roll-up.** Posting IDs are allocated at insert, but transactions commit in any order: 1001 can commit before 1000. A snapshot taken "as of 1001" then misses 1000 for good, because the tail only reads IDs above it. Roll up only to a watermark older than your longest transaction, a few seconds, and let the tail cover the rest.
- **A retry after a timeout hits the unique key.** The first insert committed; the reply was lost. Treat a duplicate-key error on the idempotency key as success, and return the original posting.

#### Follow-up question and quick answer

> **Follow-up:** A chargeback arrives that would take the merchant negative. Does your design allow it?
>
> **Quick answer:** Yes, deliberately. Chargebacks are imposed by the scheme, so they post through the debit gate without the funds check and can push the balance negative. Payouts are then blocked until it recovers. The rule lives in the gate, so it's applied in exactly one place.

> 🔗 **Go deeper:** [Balance as a projection, and snapshots](#fin-ledger/h-balance-as-a-projection-and-snapshots) · [A systematic method for eliminating deadlocks](#db-concurrency/h-a-systematic-method-for-eliminating-deadlocks) · [Optimized locking: TID locking and lock after qualification](#db-concurrency/h-optimized-locking-tid-locking-and-lock-after-qualification)

### Q20. Payroll funding account locks up salary day

> **Scenario.** On salary day, a payroll bureau's funding account at a neobank takes 1,200 debits a second, each running `SELECT ... FOR UPDATE` on one row in Azure Database for PostgreSQL flexible server. Lock waits push debit p99 to 3 s, connections pile up to the pool limit, and unrelated customers' transfers time out. How do you keep the no-overdraft guarantee while removing the single-row serialisation, and how do you contain the blast radius until the redesign ships?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** on salary day a payroll company pays out from one shared account, and each payment locks that account while the system checks the balance. Payments queue for seconds, and because they grab every database connection while they wait, ordinary customers' transfers start failing too. One client's busy day becomes everyone's outage.

**The everyday analogy:** a bank branch on salary day with one cashier. A factory's 1,200 workers queue for the same account, and for each one the cashier walks to the vault, checks the balance, walks back and writes the slip. Worse, the factory queue fills every seat in the waiting hall, so other customers can't even get a token. Where the analogy breaks: a cashier tires; a row never does, it just can't be in two transactions at once, so the only lever is how long each holds it.

#### Architectural answer

**1. Root cause / core challenge**

`SELECT ... FOR UPDATE` then application logic then `UPDATE` then `COMMIT` holds the row lock across **several network round trips**.

- At an illustrative 1.5 ms hold, one row serves at most about 650 debits a second.
- 1,200 arriving means the queue grows for as long as the payroll run lasts.

Little's law shows the damage: 1,200 a second × 3 s is about **3,600 debits waiting**. Each one holds a pooled server connection while it waits, so the pool fills with sessions blocked on one row, and every other customer's transfer queues behind them. The hot account's problem became everyone's because they **share the connection pool**.

**How to prove it:**

- `pg_stat_activity` shows hundreds of sessions with `wait_event_type = 'Lock'` and `wait_event = 'transactionid'` or `'tuple'`, all blocked by `pg_blocking_pids()` chains that lead to the funding account's row.
- PgBouncer's waiting-client-connections metric climbs at the same moment.

**2. Production architectural fix**

**Contain it first (days):**

1. **Give the hot workload its own pool.** The built-in PgBouncer's `pgbouncer.default_pool_size` applies **per user and database pair** (default 50). Run bureau debits under a dedicated database role, so they get their own capped pool and can't consume connections meant for retail transfers.
2. **Fail fast instead of piling up.** Set `ALTER ROLE bureau_debits SET lock_timeout = '200ms'` and a `statement_timeout`. The service retries with jitter, or returns "queued" to the bureau.
3. **Add an in-app bulkhead.** Allow at most 32 debits in flight per funding account (illustrative). Everything else waits in an in-memory queue with a deadline, so connections never queue at the database.

**Remove the serialisation (weeks):**

4. **Collapse the lock hold to one statement.** The no-overdraft check moves into SQL, so the lock lasts only one statement:

```sql
-- shape only - check the current docs
UPDATE funding_account
SET balance = balance - $1
WHERE account_id = $2 AND balance >= $1
RETURNING balance;
-- 0 rows returned means insufficient funds: reject
```

   One round trip instead of three typically cuts hold time severalfold. Measure it.
5. **Batch per account with a single writer.** Route the bureau's debits to one writer per funding account, keyed by account through a partitioned queue. Each loop:
   - takes up to 200 debits;
   - locks the row once;
   - applies them in order against a running balance;
   - rejects any debit that would overdraw;
   - inserts the ledger rows and commits.

   1,200 debits a second become about 6 to 12 transactions a second. Each debit waits at most one batch window, 20 ms for example. No-overdraft holds because one writer sees every debit in sequence.
6. **Escrow sub-balances, if one writer isn't enough.** Split the funding balance into N sub-balance rows when the bureau pre-funds. Each debit takes from a sub-balance with enough funds, using the conditional update above. Every part stays non-negative, so the sum does too: **no overdraft by construction**. A sweeper rebalances parts that run low, so funds aren't stranded in one part while another rejects.
7. **Keep payroll off the critical path where the product allows it.** Payroll files arrive hours ahead, so reserve the whole run's total with one debit when the file is accepted. Then pay the individual credits from that reservation, with no balance check per item.

**Guardrail:** alert on any row with lock waits above 100 ms at p99. Make salary-day load tests part of the bureau onboarding checklist.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Dedicated pool and timeouts | Protects other customers in days | Bureau debits see rejects or queueing at peak |
| Single-statement update | Several times more capacity | Still one hot row |
| Single-writer batching | Order of magnitude more | Up to one batch window of extra latency; writer must fail over cleanly |
| Escrow sub-balances | Scales with N | Rebalancing; "insufficient" can be false while funds sit in another part |
| Reserve whole run | Removes per-item checks | Needs the payroll file upfront |

**Where this stops working:** escrow and batching assume the account's total balance changes slowly relative to the debits. A shared account that is credited and debited thousands of times a second in both directions needs a real ledger design: append-only postings with a debit gate ([Q19](#perf-m01/h-q19-marketplace-merchant-balance-row-serialises-captures)).

**Edge cases and exceptions:**

- **Session settings under transaction pooling.** A plain `SET lock_timeout` from the app sticks to the server connection, and the next client that borrows it inherits the value. Use the role-level setting shown above, or `SET LOCAL` inside the transaction.
- **A debit bigger than any single escrow part.** A salary of 50,000 is rejected when every part holds 40,000, even though the total is 400,000 (illustrative). Send large debits down a gather path that locks several parts in a fixed order, or keep one part for large items.

#### Follow-up question and quick answer

> **Follow-up:** The single writer for the funding account crashes mid-batch. Do you double-debit when it restarts?
>
> **Quick answer:** No. Each debit carries the bureau's instruction ID as a unique key on the ledger table, and the batch commits atomically. On restart the writer re-reads uncommitted queue messages, and any duplicates fail the unique constraint and are acknowledged as already applied.

> 🔗 **Go deeper:** [Pending, held and available balances](#fin-ledger/h-pending-held-and-available-balances) · [Formula: Little's Law for any pool](#sre-pillars/h-formula-little-s-law-for-any-pool) · [Idempotent transfers](#fin-ledger/h-idempotent-transfers)

### Q21. Shared fee and suspense accounts cap the ledger

> **Scenario.** A bank moving 14 product ledgers onto one shared cloud general-ledger platform finds that every product posts fees to the same 40 internal income and suspense accounts, which take 22% of all postings. In load tests at twice today's 15,000 postings a second, those accounts cap throughput at 9,000. How do you change the chart of accounts, the posting model and the platform contract across product teams, and what must finance controllers and auditors agree to?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** every product in the bank books its fees into the same few dozen internal accounts, so a fifth of all postings queue for the same handful of records. Load tests top out well short of the bank's target. The accounting layout, not the hardware, sets the ceiling.

**The everyday analogy:** a toll plaza with fourteen lanes, where every car must also stop at one central booth to have its toll written in a single book. The fix is a tally sheet in each lane and a supervisor who adds them into the book every minute. Where the analogy breaks: nobody audits a toll tally line by line, but a bank's auditor must trace each summary entry back to the individual postings, so your "tally sheets" are immutable detail rows, not just running totals.

#### Architectural answer

**1. Root cause / core challenge**

The chart of accounts was designed for reporting, but the platform is treating it as a **concurrency model**.

- Today 22% of 15,000 postings a second is 3,300 on 40 accounts. That's 80 a second on average, but fees are skewed: card fee income alone may take a large share (illustrative).
- At the 30,000 target, 6,600 postings a second must land on those 40 rows.

Each posting is a balanced journal entry in one transaction, so the customer leg waits for the internal leg's lock. At the observed cap, 9,000 × 22% is about **1,980 a second on internal accounts**. Above that, the hottest few saturate and every product's postings queue behind them.

No product team caused this. The platform offered "post to GL 4010" as one row, and 14 teams did the reasonable thing.

**How to prove it:** in the load test, rank lock wait time by account. Expect the top five internal accounts to hold most of it, with customer accounts showing almost none. Then rerun the test with internal legs stubbed out. Throughput should rise towards the target, which proves the cap is the internal accounts and not the platform in general.

**2. Production architectural fix**

1. **Chart of accounts: add a sub-account dimension.** GL 4010 (fee income) becomes 4010-[product]-[shard 00..31]. Financial statements roll up by the GL code, so **the published accounts don't change**. Only the posting grain does. Suspense accounts get the same treatment per product, which also makes ageing and ownership clear.
2. **Posting model: two classes of account.**
   - **Balance-checked** accounts (customer accounts) post synchronously, with the funds check.
   - **Aggregating** accounts (income, suspense, clearing) take the customer leg's counter-entry on a **sharded clearing sub-account** chosen by transaction ID. That's no hot row, and each entry still balances.
   - A sweep job posts one summary entry per product per minute from the clearing shards to the GL income account. Every summary references the detail IDs it covers.

   This takes 6,600 internal postings a second down to about 32 shards × 14 products × 2 (debit and credit), so a few hundred rows share the load. The GL account itself gets a handful of entries a minute.
3. **Platform contract.** Product teams post through an API that declares the account **class**, not the physical row:
   - The platform owns the sharding, sweep timing and reconciliation.
   - The contract states the freshness of each class: balance-checked is real-time; aggregating is "as of last sweep, at most 60 s".
   - A design review gate rejects any new internal account marked balance-checked without a business reason.
4. **What controllers and auditors must agree to:**
   - **Intraday internal balances are as of the last sweep.** Real-time balances stay exact for customer accounts.
   - **Completeness and accuracy:** detail postings are immutable and retained. An automated control proves, for every sweep, that the sum of details equals the summary, and that clearing shards net to zero after the sweep. Exceptions raise a break within minutes.
   - **Cut-off:** a final sweep runs at the period-end cut-off before close, and the close checklist checks that all clearing shards are zero.
   - **Audit trail:** any GL summary line drills down to the transactions. The external auditor walks this through before go-live, and internal audit signs the control design.
5. **Rollout:** start with the two products with the most fee postings, run old and new in parallel for one month-end, then migrate the rest product by product. The decision forum is the finance architecture board (the CFO's delegate, the head of internal audit, the platform owner). Success means 30,000 postings a second sustained in load tests, zero unreconciled sweeps, and an unchanged close timeline.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Sharded clearing plus sweep | Removes the cap | Intraday internal balances up to a minute old |
| Sub-account dimension | Unchanged statements, finer ownership | Chart-of-accounts change process, mapping tables |
| Account classes in the contract | Platform owns concurrency | Teams lose "post anywhere" freedom |

**Where this stops working:** if a regulator or a treasury process needs a **real-time** balance on an internal account (an intraday liquidity buffer, say), that account can't aggregate. Keep it balance-checked and give it the escrow treatment of [Q20](#perf-m01/h-q20-payroll-funding-account-locks-up-salary-day).

**Edge cases and exceptions:**

- **A posting straddles the period-end cut-off.** One stamped 23:59:59 may commit after the final sweep and land in the wrong period. Give every posting an accounting date when it's created, sweep by accounting date, and make the final sweep wait until no older posting is still in flight.
- **Reversals of swept postings.** A reversal that posts straight to the GL account breaks the detail-equals-summary control. Route reversals through a clearing shard like any other posting, referencing the original.

#### Follow-up question and quick answer

> **Follow-up:** The sweep job fails for 20 minutes during peak. What breaks?
>
> **Quick answer:** Nothing customer-facing. Postings keep landing in clearing shards, and only the GL's intraday income view goes stale. An alert fires once sweep age passes twice the interval. The job catches up idempotently, because each summary records the detail range it covered.

> 🔗 **Go deeper:** [The chart of accounts](#fin-ledger/h-the-chart-of-accounts) · [Every money movement as balanced entries](#fin-ledger/h-every-money-movement-as-balanced-entries) · [Journal vs ledger](#fin-ledger/h-journal-vs-ledger)

### Q22. Sneaker drop outruns a single stock row

> **Scenario.** A sneaker marketplace releases 20,000 pairs of one shoe to 1.5 million waiting shoppers. Its conditional `UPDATE ... WHERE stock > 0` on a single Azure SQL row sustained 2,000 decrements a second in testing, but the release will bring 60,000 attempts in the first 10 seconds. How do you split stock into buckets or tokens, admit shoppers ahead of the database, and reconcile the remainder, so you neither oversell nor strand pairs in buckets that look empty?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a famous shoe goes on sale and 1.5 million people try to buy 20,000 pairs in the same few seconds. The database line that holds the stock count can only be changed about 2,000 times a second, so it jams. Buyers who could have succeeded time out instead.

**The everyday analogy:** a cricket ground on final day: 20,000 seats, 1.5 million fans outside and one turnstile. You run a ballot before the gates open so only ticket holders come (the waiting room), open twenty turnstiles (buckets), and as the stands fill you close all but one gate so the last few seats aren't stranded behind locked ones. Where the analogy breaks: a steward can see empty seats; an empty bucket looks exactly like a busy one from outside, so the router needs its bitmap and a final `SUM(qty)` check before it says "sold out".

#### Architectural answer

**1. Root cause / core challenge**

The arithmetic first:

- 60,000 attempts in 10 seconds is **6,000 a second**, three times the row's 2,000 ceiling.
- Only 20,000 pairs exist, so 1.48 million of the 1.5 million shoppers will leave without a pair. Most of the load is people who **cannot** succeed.

The conditional update is correct: it never oversells. It's just serial. At 6,000 arrivals and 2,000 service, the queue grows by 4,000 a second, timeouts start, and retries add more load.

So there are two problems:

- **Admission:** stop 1.5 million people hammering a row that can satisfy 20,000.
- **Parallelism:** let the 20,000 who can succeed do so in parallel.

**How to prove it:** a load test with production-like arrival curves. Watch `LCK_M_*` waits on the stock row, decrement throughput flat at about 2,000 a second, and client timeouts rising from second three.

**2. Production architectural fix**

```mermaid
flowchart LR
  U["1.5 million shoppers"] --> W["Waiting room<br/>random order"]
  W -->|"admit about 1.1 x stock"| T["Purchase token"]
  T --> R["Bucket router<br/>bitmap of non-empty"]
  R --> B1["Bucket 1"]
  R --> B2["Bucket 2"]
  R --> BN["Bucket 20"]
  B1 --> DB["Azure SQL Database"]
  B2 --> DB
  BN --> DB
  DB --> RC["Reconciler<br/>drain and merge"]
```

1. **Admit ahead of the database.** A virtual waiting room randomises everyone who arrives before the release time, then issues signed, single-use **purchase tokens** in that order. Issue about 22,000 tokens (illustrative, about 1.1 × stock) to cover drop-outs, at a rate the database sustains. Everyone else gets an honest "sold out, join the restock list" within seconds instead of a spinner.
2. **Split stock into buckets.** Use 20 rows of 1,000 pairs, on separate pages or in a memory-optimized table if the tier supports it. At about 2,000 decrements a second per row, that's about 40,000 a second of capacity, far above the admitted rate. Each purchase does:
   - `UPDATE stock_bucket SET qty = qty - 1 WHERE sku = @s AND bucket = @b AND qty > 0`
   - plus an order row with the token as a unique key, in one transaction.

   **No oversell:** each bucket is conditionally decremented and buckets are disjoint.
3. **Avoid false "sold out".** The router keeps a small bitmap of non-empty buckets, refreshed from each update's row count.
   - On a 0-row result, mark that bucket empty and try another non-empty one, up to three tries.
   - Only when the bitmap is empty **and** a direct check of `SUM(qty)` returns 0 does the router declare sold out.
4. **Drain the tail.** When total remaining stock drops below about 5% (1,000 pairs), the reconciler merges the leftovers into one bucket in a single transaction. The last pairs then flow through one row, where contention no longer matters because demand left is small. This is what stops pairs stranding in buckets that look empty.
5. **Reconcile the remainder.** Tokens expire after 10 minutes (illustrative). Paid orders are final. Unpaid reservations return to the merged bucket, and the waiting room issues new tokens for them. At sale end, confirm `initial − SUM(qty) = count(paid orders)`.
6. **Fairness and bots.** Allow one token per verified account and device. Tokens are signed and bound to the account, so they can't be shared.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Waiting room plus tokens | Database sees about 22,000 buyers, not 1.5 million | Queue to build, fairness rules to publish |
| 20 buckets | 20x write capacity | Router and tail-merge logic |
| Tail merge at 5% | No stranded pairs | A brief single-row phase, fine at low demand |
| Over-issuing tokens | Fewer unsold pairs | Some token holders find it sold out |

**Where this stops working:** with many hot SKUs in one drop (every size of a shoe, say 15 sizes), buckets multiply and the bitmap becomes a per-SKU structure. Still fine. But if stock is in the millions and demand is spread out, buckets are unnecessary overhead: one conditional decrement per SKU, sharded across partitions, is simpler.

**Edge cases and exceptions:**

- **The tail merge races buyers.** If the merge reads leftovers and then writes the total, a purchase in between is counted twice. Move stock in one transaction that conditionally empties each source bucket and adds exactly what it removed to the target.
- **Payment outlives the token.** A 3-D Secure challenge or a bank app can take longer than the 10-minute token, so the pair returns to the bucket while the shopper is paying. Extend the reservation when payment starts, and check it's still held before capture.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep stock in Redis with an atomic decrement and skip the database?
>
> **Quick answer:** It's fine as a fast **gate** that rejects most attempts early. It must not be the system of record for paid stock, because a failover can lose recent decrements and cause oversell. Use it in front of the buckets, and let the database's conditional update and order row decide.

> 🔗 **Go deeper:** [Deep dive 3: the inventory gate and the slot claim](#sd-case-flash-sale/h-deep-dive-3-the-inventory-gate-and-the-slot-claim) · [Deep dive 2: the virtual waiting room and the lottery](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery) · [Q30. Sharding a hot seat-inventory entity](#sa-m01/h-q30-sharding-a-hot-seat-inventory-entity)

### Q23. Basket holds strand a third of sale stock

> **Scenario.** A homeware flash-sale site reserves stock for 15 minutes when a shopper adds an item to the basket. During a 50x spike, 31% of stock sits in holds that never convert, the expiry sweeper's bulk deletes block new reservations for four seconds at a time, and the sale shows sold out while units remain. How do you redesign hold length, expiry and release so that both lock contention and stranded stock fall?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the site holds an item for 15 minutes the moment someone puts it in their basket, and most of those people never buy. A third of the stock sits locked up, the clean-up job freezes new reservations while it runs, and the shop says "sold out" with stock in the warehouse.

**The everyday analogy:** a cinema on a blockbuster's opening night that holds a seat for anyone who points at the seat map, then sends one usher round the hall every few minutes to clear expired holds, and stops the box office while the usher walks. The better cinema holds seats only at the payment counter, prints the expiry time on each hold, and lets any clerk resell a hold whose time is up. Where the analogy breaks: cinema seats are distinct, but your slots are interchangeable, so a buyer can take any free or expired one, which is what lets `SKIP LOCKED` step past busy rows.

#### Architectural answer

**1. Root cause / core challenge**

Two design choices compound.

**Holds are too early and too long.** Little's law applies to stock just as it does to requests: units held = hold rate × hold duration. Holding on add-to-basket means every browser who adds "just in case" locks a unit for 15 minutes.

- Illustrative peak: 2,000 adds a minute × 15 minutes = **30,000 units held**.
- If most never convert, the 31% stranded figure follows directly.
- A 50x spike multiplies the hold rate, but conversions don't rise with it.

**Expiry depends on a sweeper.** Availability counts a unit as held until a background job deletes its row.

- A bulk `DELETE … WHERE expires_at < now()` touches thousands of rows in the same SKU ranges the reservation path is updating, so new reservations wait behind it. In SQL Server terms, a statement past about 5,000 locks can escalate to a table lock. Azure SQL's optimized locking makes escalation much less likely, but a large delete still contends.
- Worse, a hold that **has** expired still blocks sales until the sweeper reaches it. The site shows "sold out" while units are free in all but name.

**How to prove it:**

- Plot held units, converted holds and available units over the sale.
- Line up the sweeper's run times with reservation p99 spikes and blocking-chain captures. Each four-second stall should match a sweeper batch.

**2. Production architectural fix**

1. **Hold later and shorter.** Add-to-basket shows live availability but holds nothing. The hard hold starts at **checkout start**, for 5 minutes, extended in 2-minute steps by a heartbeat while the payment page is open, up to 10 minutes.
   - Illustrative result: if 40% of baskets reach checkout, the hold rate is 800 a minute × 5 minutes = **4,000 units held**, down from 30,000.
2. **Make expiry lazy, so availability never waits for a sweeper.** Model stock as one row per unit (a "slot") or per small lot, each with `status` and `expires_at`. Reserving claims **any slot that is free or whose hold has expired**, in one statement, skipping locked rows:

```sql
-- shape only - PostgreSQL syntax; Azure SQL uses UPDATE TOP (1) with READPAST
UPDATE slot SET status = 'held', holder = $1,
       expires_at = now() + interval '5 minutes'
WHERE slot_id = (
  SELECT slot_id FROM slot
  WHERE sku = $2
    AND (status = 'free'
         OR (status = 'held' AND expires_at < now()))
  LIMIT 1 FOR UPDATE SKIP LOCKED)
RETURNING slot_id;
```

   An expired hold is reusable the instant it expires. Availability = slots that are free or expired, maintained as a per-SKU count or computed from an index on (sku, status, expires_at).
3. **Demote the sweeper to housekeeping.** It now only tidies rows for reporting:
   - Delete in batches of 500 or fewer, with a short pause between batches.
   - Skip locked rows.
   - Run per SKU range, and never during the first minutes of a sale.

   It's no longer on the correctness path, so its speed doesn't matter.
4. **Release early on clear signals.** Release the hold when the shopper removes the item, the payment fails or the session ends. Fire a release event so the unit goes back immediately, not at expiry.
5. **Be honest in the UI.** When free stock is 0 but slots are held, show "All remaining items are in shoppers' baskets: check back in a few minutes" and offer a notify-me option. That's not "sold out".
6. **Guardrail.** Alert when the share of held stock stays above 15% for five minutes (illustrative). Hold length becomes a per-sale setting that merchandising owns, set from conversion data.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Hold at checkout start | Far less stranded stock | Shopper can lose an item between basket and checkout |
| Lazy expiry on slots | No sweeper on the hot path | One row per unit or lot; more rows to index |
| Heartbeat extension | Fair to slow payers | Client and server timers to keep in step |
| Early release events | Faster recycling | Another event path to test |

**Where this stops working:** slot rows suit thousands to low millions of units. For SKUs with huge stock and low contention, keep a per-SKU counter of held and free units with lazy expiry from a small holds table. One row per unit is wasted there.

**Edge cases and exceptions:**

- **Background tabs miss heartbeats.** Browsers throttle timers in background tabs, so a shopper approving payment in their bank's app can lose the hold. Extend the hold on the server when the payment is created with the provider, not only on the client heartbeat.
- **Payment succeeds on a reclaimed slot.** The hold expired and someone else took the unit seconds before capture. Check the holder at capture: if it changed, take another free slot or refund automatically, and count these cases.

#### Follow-up question and quick answer

> **Follow-up:** Product insists on holding at add-to-basket, because shoppers hate losing items at checkout. What do you offer?
>
> **Quick answer:** A short basket hold of 2 to 3 minutes, converted to the 5-minute checkout hold only when the shopper proceeds. Cap active holds per shopper. Then show product the stranded-stock and conversion numbers from one sale run each way, and let the data settle it.

> 🔗 **Go deeper:** [Inventory slots (Azure SQL Database), the source of truth](#sd-case-flash-sale/h-inventory-slots-azure-sql-database-the-source-of-truth) · [7. The atomic reserve and the batched expiry](#db-concurrency/h-7-the-atomic-reserve-and-the-batched-expiry) · [Q418. Locking choices for 20,000 seat holds a second](#sa-m09/h-q418-locking-choices-for-20-000-seat-holds-a-second)

### Q24. Central available-to-promise service times out tills

> **Scenario.** A retailer with 900 stores and three online storefronts runs one central available-to-promise service that every channel calls synchronously. At holiday peak it takes 85,000 stock checks a second, p99 reaches 700 ms and store tills time out. Channel teams want local stock copies, and finance fears oversell write-offs of 0.4% of revenue. How do you allocate stock across channels and set the consistency contract enterprise-wide, and how do you weigh latency gains against oversell cost?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** every till in 900 stores and every online shop asks one central system "is this in stock?" before each sale, and at holiday peak it can't answer fast enough. Tills freeze with customers standing at them. Letting each channel keep its own stock copy is faster, but finance fears selling things that aren't there.

**The everyday analogy:** a hospital where every ward must phone the central pharmacy before giving any tablet, even the paracetamol already on its own trolley. Wards keep a stocked trolley and report what they used afterwards; only controlled drugs need the phone call, and the pharmacy moves stock between wards as needs shift. Where the analogy breaks: wards rarely give tablets back, but the rebalancer can pull unsold allocation back from a channel, which is what keeps stranded stock low.

#### Architectural answer

**1. Root cause / core challenge**

One service has become a synchronous dependency of every sale in the enterprise. Its p99 is now everyone's p99.

**Most of the 85,000 checks are the wrong question.**

- A shopper at a till is holding the item. Stock-on-hand is a physical fact, so the till needs a decrement **after** the sale, not a promise **before** it.
- Browse pages ask "roughly in stock?", which tolerates minutes of staleness.
- Only a few calls need a real promise: online checkout, click-and-collect and ship-from-store.

**One global pool.** Each check computes availability across all channels and locations, and the last units of popular SKUs become hot keys.

**Finance's fear has a shape.** Oversell happens only when a channel sells on a stale view **near zero stock**. With copies but no allocation, two channels can sell the same last unit. With allocation, each channel sells only stock it owns, so oversell is zero by construction. The cost moves to **stranded stock**: units allocated to a channel that doesn't sell them.

**How to prove it:**

- Classify a day of ATP calls by caller and purpose. Expect tills and browse to dominate.
- Join historical oversell write-offs to SKU stock level at sale time. Expect almost all of it below a few units.

**Worked example:** an illustrative split of the 85,000 checks a second.

| Caller | Checks a second | Needs a synchronous promise? |
|---|---|---|
| Store tills | 45,000 | No: decrement after the sale |
| Browse and search | 32,000 | No: 60 s staleness is fine |
| Checkout, collect, ship-from-store | 8,000 | Yes, but mostly from allocation |
| Of those, SKU-locations under 5 units (10%) | 800 | Yes, central |

About 1% of today's calls need the central service at all.

**2. Production architectural fix**

1. **Set the enterprise consistency contract in three tiers.** Every channel declares which tier each call uses:

| Tier | Use | Read from | Staleness | Who owns oversell risk |
|---|---|---|---|---|
| Advisory | Browse, search, store-stock badges | Regional projection or cache | 60 s or less | Nobody: display only |
| Allocated promise | Online checkout, click-and-collect | Channel's own allocation, decremented locally | Exact within the channel | Channel, inside its allocation |
| Scarce | SKU-location under a threshold, for example 5 units | Central reserve, 50 ms budget | Exact | Central ATP |

2. **Tills leave the synchronous path.** A till records the sale locally and publishes a decrement event. It never blocks on ATP, and offline tills keep selling. Store stock-on-hand is a projection of those events.
3. **Allocate stock to channels.** Online storefronts get allocations from distribution-centre stock and from store pools that allow ship-from-store, each with a safety stock. A rebalancer moves unsold allocation between channels every 15 minutes (illustrative), weighted by each channel's sell-through. When a SKU-location drops below the scarce threshold, its remaining units return to central ATP and every channel must call synchronously for them. That's a tiny share of traffic.
4. **Size the central service for what's left.** Scarce checks plus checkout promises, partitioned by SKU, with conditional reserve operations and its own SLO: p99 50 ms at 3x the scarce-tier peak, for example.
5. **Weigh latency against oversell with one model** that finance co-owns:
   - Expected oversell cost = rate of stale-near-zero sales × average write-off cost. Allocation drives this towards zero.
   - Stranded-stock cost = units allocated but unsold at period end × markdown cost.
   - Latency value = conversion change per 100 ms. **Measure it** with an A/B test on one storefront; don't assume it.

   Tune the safety stock and the scarce threshold until the sum of all three is lowest. Report the result monthly against the 0.4% fear.
6. **Govern it:**
   - A retail operations council (merchandising, finance, channel heads) owns allocation rules and thresholds.
   - The architecture board owns the tier contract, and no new synchronous ATP caller is allowed without a Scarce-tier justification.
   - Roll out tills first, because it's the biggest load cut and needs no allocation. Then browse, then online allocation.

   Success means till timeouts at zero, ATP traffic down by an order of magnitude, and oversell write-offs below the agreed tolerance.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Tills event-only | Removes the biggest load, works offline | Store stock view lags by seconds |
| Channel allocation | Zero cross-channel oversell | Stranded stock; rebalancer to run |
| Scarce tier central | Exact where it matters | A synchronous dependency for the last units |

**Where this stops working:** for SKUs that are scarce everywhere, such as a limited release, the scarce tier carries all the traffic again. Treat those as drops, with a waiting room and bucketed stock ([Q22](#perf-m01/h-q22-sneaker-drop-outruns-a-single-stock-row)), not ATP.

**Edge cases and exceptions:**

- **An offline till comes back.** It replays hours of sales at once, and the store's stock can go negative. Treat negative stock as a sign the shelf held more than the system knew, throttle the replay, and flag the SKU-location for a count.
- **Stock flapping across the scarce threshold.** A return lifts a SKU-location from 4 to 5 units, a sale drops it back, and it hops between tiers each minute. Add hysteresis: enter the scarce tier at 5, leave it only at 8 (illustrative).

#### Follow-up question and quick answer

> **Follow-up:** A store's physical count disagrees with the system, and its allocation was already promised online. Who wins?
>
> **Quick answer:** The physical count wins: you can't ship what isn't there. The store's ship-from-store allocation is frozen until the count is corrected, and affected orders are re-sourced from the nearest allocation, or the customer is told within the SLA. Shrinkage write-offs are tracked separately from oversell, so the model stays honest.

> 🔗 **Go deeper:** [Deep dive 7: one global inventory, or one per region?](#sd-case-flash-sale/h-deep-dive-7-one-global-inventory-or-one-per-region) · [Q250. Strong global inventory versus 50 ms writes](#sa-m05/h-q250-strong-global-inventory-versus-50-ms-writes)

### Q25. Viral clip counters bloat one PostgreSQL row

> **Scenario.** A social video app stores view and like counts as columns on each post's row in Azure Database for PostgreSQL flexible server. A viral clip takes 40,000 increments a second; the row churns through dead versions faster than autovacuum can reclaim them, and p99 for reading that post climbs to 600 ms. How do you redesign counting, for example with write-behind aggregation, sharded counters or approximate counts, and what freshness do you promise the creator?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every view and like of a post rewrites the post's own record in the database. When one clip goes viral, that record is rewritten 40,000 times a second and the database can't clean up behind it. Simply opening that post becomes slow, at the very moment the most people want to see it.

**The everyday analogy:** a village notice board where nothing may be erased: every new count is a fresh sheet pinned on top, and the caretaker may only remove sheets nobody is still reading. During a big match the board becomes a haystack and every reader digs. The fix is a tally clerk who counts clicks for a second and pins one sheet. Where the analogy breaks: paper sheets don't slow other notices, but once a page is full each new row version also adds index entries, so the mess spreads beyond the one post.

#### Architectural answer

**1. Root cause / core challenge**

PostgreSQL's MVCC never updates in place. Each `UPDATE posts SET views = views + 1` writes a **new row version** and leaves a dead one. At 40,000 increments a second, that one post produces 40,000 dead versions a second. Three effects follow:

- **Version chains.** When no indexed column changes and the page has free space, the update is a HOT update. Old versions can be pruned during normal access, but only once no snapshot can still see them. Any long-running transaction, or a replica with `hot_standby_feedback`, holds the horizon back, so readers of that post walk ever-longer chains of dead versions.
- **Page overflow.** When the page is full, updates stop being HOT. Every index then gets a new entry and the table bloats.
- **Serialisation.** Every increment takes the row lock, and the post's **read** path hits the same page under heavy buffer contention.

The 600 ms read p99 is the hot page and chain walk, not slow SQL. Autovacuum can't fix a write pattern that produces garbage faster than any caretaker can sweep.

**How to prove it:**

- `pg_stat_user_tables` for `posts` shows `n_dead_tup` climbing and `n_tup_hot_upd` falling as a share of `n_tup_upd`.
- `pg_stat_activity` shows `Lock: tuple` and `LWLock: BufferContent` waits on that post.
- `EXPLAIN (ANALYZE, BUFFERS)` on the post read shows far more buffers than one row needs.

**Worked example:** illustrative sizes. A posts row of about 200 bytes means roughly 40 versions fit on an 8 KB page.

- At 40,000 updates a second, a page's free space is gone in about 1 ms if pruning can't keep up.
- A 60-second report query holding the xmin horizon pins 40,000 × 60 = **2.4 million** dead versions of that one post, none of which vacuum may remove.

**2. Production architectural fix**

```mermaid
flowchart LR
  C["Clients<br/>view and like events"] --> EH["Event Hubs<br/>keyed by post"]
  EH --> AG["Aggregator<br/>sums per post per second"]
  C --> RD["Azure Managed Redis<br/>sharded live counters"]
  AG --> PG["Azure Database for PostgreSQL<br/>post_counts table"]
  PG --> API["Post read API"]
  RD --> API
```

1. **Move counters off the post row today.** Create `post_counts(post_id, views, likes)` with a low `fillfactor` (70, illustrative) so updates stay HOT. The post's content row stops churning, so reading the post is fast again even before the counting redesign lands.
2. **Write-behind aggregation for views.** Clients emit view events to Event Hubs, keyed by post ID. An aggregator sums them per post per second, then issues one `UPDATE post_counts SET views = views + $delta`. 40,000 writes a second become **one** a second for that post. Checkpoint the consumer only after the database commit, and store the last applied event-batch ID with the count, so a replay after a crash doesn't add the delta twice.
3. **Show a live number from sharded counters.** For the "climbing" number on screen, increment one of 16 Azure Managed Redis keys for the post (`views:{id}:0..15`) and sum them on read, cached for a second. Redis is the display path; PostgreSQL is the durable path. If Redis loses data, the next aggregation flush corrects the display.
4. **Likes are different: they're per-user facts.** A like must be idempotent and reversible.
   - Store `(post_id, user_id)` in a likes table with a unique key. That's insert-only, with no hot row.
   - Derive the count by the same aggregation.
   - The user's own like shows instantly on their device, and the server confirms through the unique key.
5. **Use approximate counts where exactness isn't promised.** Unique viewers use HyperLogLog sketches, about 1% error (illustrative, depends on configuration). Displays round ("1.2M"), which also hides small lag.
6. **Promise the creator this:**
   - The live counter updates within about 2 s and is approximate while live.
   - Analytics totals are exact and final within 5 minutes.
   - Monetised view counts (if paid) are reconciled daily from the event store.

   Write it down. Creators complain about inconsistency, not about delay.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Separate counts table | Immediate relief for post reads | Still one hot row per viral post |
| Write-behind aggregation | 40,000x fewer writes | Seconds of lag; replay-safe flushes needed |
| Sharded Redis counters | Smooth live display | Second store; not the record |
| HyperLogLog | Tiny memory for uniques | Approximate by design |

**Where this stops working:** write-behind suits counts nobody spends. Gift balances and paid credits move money, so they need a ledger with idempotent postings ([Q27](#perf-m01/h-q27-live-stream-gifts-flood-one-streamer-wallet)), not an aggregator that might replay.

**Edge cases and exceptions:**

- **The viral post's events all land on one partition.** Keying by post ID sends every view of the hot clip to a single Event Hubs partition, which has its own throughput limit (check the current docs). For views, add a small salt to the key and let the aggregator sum across partitions for each post.
- **An unlike arrives before its like is aggregated.** The count dips to -1 for a second. Derive likes from inserted and deleted rows in the likes table, and clamp the display at 0.

#### Follow-up question and quick answer

> **Follow-up:** Can't you just tune autovacuum to run constantly on the posts table?
>
> **Quick answer:** It helps a cooler table, but it can't reclaim versions a live snapshot still needs, and it can't remove the row-lock serialisation. Tune it as hygiene, with per-table settings, but change the write pattern. A collector can't keep up with a fire hose.

> 🔗 **Go deeper:** [HOT updates and fillfactor: the update that skips the indexes](#db-postgres-mvcc/h-hot-updates-and-fillfactor-the-update-that-skips-the-indexes) · [The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back) · [C#: a sharded like counter](#sd-replication-sharding/h-c-a-sharded-like-counter)

### Q26. Twelve apps reinvent counters and balances

> **Scenario.** A social media group with 12 apps finds that each has built its own tables for likes, views, gift balances and rate limits, on four different database engines. Five of the last eight peak-traffic incidents were hot-row contention in one of them, and every fix was reinvented by a different team. Do you build a shared counter-and-balance platform, publish a pattern library, or both, and what throughput, freshness and correctness tiers should that platform offer?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** twelve apps each built their own way of counting likes, views, gifts and rate limits, and most of their busiest-day outages were the same jam in a different place. Each team fixed it alone, differently, so the group keeps paying for the same lesson.

**The everyday analogy:** a housing society where each of twelve buildings built its own water tank, pump and meter, and five of the last eight summer shortages were the same burst pipe. The society lays one shared supply with grades (garden water, drinking water), while the treasurer's cash box stays with the treasurer under audited rules. Where the analogy breaks: water is interchangeable, but a like is a fact about one user, so the shared service has to remember who did what, not just how much flowed.

#### Architectural answer

**1. Root cause / core challenge**

These look like four features, but they are one problem: **many writers aimed at one logical value**. Each team met the hot row at its first viral moment and solved it under incident pressure, on its own engine, from scratch. Five of eight peak incidents means the group pays for the same lesson repeatedly. It also fixes it inconsistently: one app's like count is exact, another's drifts, and a third's gift balance can double-credit on retry.

The deeper issue is that the four needs sit at **different correctness levels**, and teams used one tool for all of them:

| Need | Correctness | Freshness | Write rate per key |
|---|---|---|---|
| Views | Approximate is fine | Seconds | Very high |
| Likes, follows | Exact eventually; idempotent per user | Seconds | High |
| Rate limits | Best-effort, fail-open or fail-closed by policy | Milliseconds | Very high |
| Gift and coin balances | Exact, no loss, no double credit, auditable | Debit side real-time | Moderate per payer, extreme per creator |

**How to prove it:** tag the eight incident reviews by pattern and engine. Inventory every counter and balance table across the 12 apps, with peak writes a second per key. The overlap makes the case.

**Worked example:** 12 apps × 4 needs = 48 separate implementations on 4 engines, and 5 of 8 peak incidents is 62%. Illustrative live stream: 200,000 viewers, 1 in 100 sending a gift every 10 seconds, puts 200 credits a second on one creator's balance. One like per viewer per minute puts about 3,300 increments a second on one like count. Both are one hot key; one needs an audit trail and the other doesn't.

**2. Production architectural fix**

Do **both**, with a clear line between them. A platform for the three tiers that are commodity. A certified pattern for money, because ledgers carry domain rules the platform shouldn't own alone.

```mermaid
flowchart TB
  A["App calls one counter API"] --> D{"Declared tier"}
  D -->|"Approximate"| T1["Sharded counters<br/>and sketches"]
  D -->|"Exact eventual"| T2["Event log plus<br/>idempotent aggregator"]
  D -->|"Rate limit"| T3["Token buckets<br/>in memory store"]
  D -->|"Money"| T4["Ledger pattern<br/>certified per app"]
  T1 --> R1["Azure Managed Redis"]
  T2 --> R2["Event Hubs"]
  T2 --> R3["Azure Cosmos DB"]
  T3 --> R1
  T4 --> R4["App-owned ledger store"]
```

1. **Platform tiers, each with a published contract** (numbers illustrative; prove them in load tests):
   - **Tier A, approximate:** sharded counters and HyperLogLog sketches. Over 1 million increments a second per key, readable within 2 s, error stated per counter type.
   - **Tier B, exact eventual:** events carry an idempotency key into Event Hubs, and an aggregator applies per-key deltas to Cosmos DB with Patch `incr`. Exact within 30 s, no double counts on replay, per-user membership (who liked) kept as unique facts.
   - **Tier C, rate limits:** token buckets in Azure Managed Redis, decision p99 under 2 ms, with fail-open or fail-closed declared per limit.
   - **Tier D, money:** not a platform API. A **certified ledger pattern**: double-entry, idempotent postings, a debit-side atomic check, and the hot-recipient credit path made asynchronous and convergent ([Q27](#perf-m01/h-q27-live-stream-gifts-flood-one-streamer-wallet)). It ships as a reference implementation with tests, and finance and audit review each adoption.
2. **The pattern library covers the rest.** It holds the reasoning behind each tier, the anti-patterns (counter columns on content rows, read-modify-write balances, non-idempotent increments) and engine-specific notes for the four engines in use, for teams that can't migrate yet.
3. **Funding and ROI.** Fund the platform centrally for a year, then charge per million operations per tier, with Tier A cheapest. Build the case from incident cost: five incidents × (revenue lost + engineering hours + creator trust). Add duplicated build effort across 12 apps, against a platform team of about six engineers (illustrative).
4. **Governance:**
   - The architecture review gate asks one question of every new design: "Is this a counter or a balance? Which tier?"
   - A custom implementation needs a written exception.
   - The platform publishes SLOs per tier.
5. **Phased rollout.** First the two apps behind the most recent incidents, then views and likes everywhere (easy migrations), then rate limits. Balances move only at each app's next ledger change.

   Success means **zero hot-row peak incidents** in counters within two quarters, platform adoption by key count, and the platform's unit cost per million operations falling as volume grows.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Platform tiers A to C | One hardened fix for most incidents | Central team, migration effort, a shared dependency |
| Money as a pattern, not a service | Domain rules stay with owners | Less reuse; certification work per app |
| Chargeback per operation | Honest usage signals | Teams may build around it to save cost |

**Where this stops working:** if the apps' balances converge on one shared wallet (a group-wide coin), money stops being app-owned. Tier D must then become a platform ledger service, with finance as a co-owner.

**Edge cases and exceptions:**

- **A team declares the cheaper tier.** A gift count that feeds payouts, declared as Tier A to save cost, quietly becomes approximate money. Refuse Tier A and B for any value that feeds a payout or invoice, and check it at the review gate.
- **Double counting during migration.** While the old table and the platform both count, totals double. Freeze the old count as a baseline at a cut-over watermark, and have the platform count only events after it.

#### Follow-up question and quick answer

> **Follow-up:** The platform's Redis cluster has an outage. What happens to likes, views and rate limits?
>
> **Quick answer:**
> - **Views:** the live display freezes, but durable counts still flow through Event Hubs and catch up.
> - **Likes (Tier B):** don't depend on Redis, so they keep working.
> - **Rate limits:** follow their declared policy. Fail-open limits let traffic through with an alert; fail-closed limits, such as for sign-ups, reject.
>
> The tiers exist so that one outage has three predictable outcomes, not twelve surprises.

> 🔗 **Go deeper:** [The like counter, three ways](#sd-storage-engines/h-the-like-counter-three-ways) · [A G-Counter in C#](#sd-multi-region/h-a-g-counter-in-c) · [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem)

### Q27. Live-stream gifts flood one streamer wallet

> **Scenario.** During a live stream watched by two million people, viewers send paid virtual gifts at 25,000 a second, every one crediting the streamer's coin wallet, a single Azure Cosmos DB item. Throttling on that item drops gifts, and some viewers are debited without their gift appearing. How do you split the debit and credit paths so the viewer side stays atomic and fast while the streamer's balance converges, and how do you guarantee nothing is lost or credited twice?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** during a huge live stream, every paid gift tries to add coins to one streamer's balance at the same moment, and that one record can't keep up. Gifts fail, some viewers pay without their gift arriving, and the support queue grows to the size of the audience.

**The everyday analogy:** a wedding where every guest must hand their envelope to one uncle, who logs each before taking the next. The fix: guests write their own slips at their own tables, and 64 helpers gather slips into 64 boxes that are totalled at the end. Where the analogy breaks: a helper can drop a slip; here the gift item is durable, and the hourly reconciliation proves every one was counted.

#### Architectural answer

**1. Root cause / core challenge**

Two separate faults share one symptom.

**The hot item.** Learn caps every logical partition, and every physical partition, at **10,000 RU/s**. Every gift writes the same item. At an illustrative 10 RU per small update, 25,000 gifts a second need about 250,000 RU/s: **25 times the ceiling**, however much the container has. Concurrent writes to one document also draw HTTP 449 ("retry with"), which Learn says points to too many concurrent operations on the same object.

**The split write.** The handler debits the viewer, then credits the streamer, as two writes in two partitions. When the credit is throttled past the SDK's 429 retries, the error reaches the app with the debit already committed. Learn also notes the SDKs do **not** retry write timeouts, because writes aren't idempotent. Nothing records the debt, so the gift vanishes.

**How to prove it:**

- Normalised RU consumption split by `PartitionKeyRangeId` shows one range at 100% while the rest idle.
- `CDBPartitionKeyRUConsumption` names the wallet's partition key.
- A reconciliation query finds viewer debits with no matching credit.

**2. Production architectural fix**

1. **Stop the loss today.** Write only the viewer side in the request; credit asynchronously (step 3). Coalesce rapid taps into client-side combos ("x10").
2. **Make the viewer side one atomic write.** Store each gift as an item in the **viewer's** logical partition, beside their wallet. One transactional batch:
   - patches the wallet with `Increment` and a filter predicate that blocks overdraft;
   - creates the gift item, whose `id` is a `giftId` the client generated at tap time.

   Learn's batch is all-or-nothing within one partition key. A retry with the same `giftId` gets 409 on the create, which you treat as "already done". The 25,000 writes a second now spread across hundreds of thousands of viewer partitions.

```csharp
// shape only - check the current docs
var batch = wallets.CreateTransactionalBatch(new PartitionKey(viewerId))
  .PatchItem(walletId,
     new[] { PatchOperation.Increment("/coins", -price) },
     new TransactionalBatchPatchItemRequestOptions {
       FilterPredicate = $"FROM c WHERE c.coins >= {price}" })
  .CreateItem(new Gift(giftId, viewerId, streamerId, price));
using var res = await batch.ExecuteAsync();
// 409 on the create: this giftId was already applied
```

3. **Credit through the change feed, into buckets.** A change feed processor reads gift items and writes to a credit ledger partitioned by a **flat synthetic key**, `streamerId-bNN`, where the bucket is `hash(giftId) mod 64`. Don't use a hierarchical key here: Learn says items sharing a first-level key are co-located on one physical partition until it passes 50 GB, which would recreate the hot spot.
4. **Make each credit idempotent and cheap.** For each bucket in a change-feed batch, run one transactional batch: up to 99 `Create` operations (one credit entry per gift, `id = giftId`) plus one `Increment` on the bucket's subtotal item (the limit is 100 operations). A redelivered gift's create returns 409, the batch rolls back, and you replay that chunk gift by gift, skipping 409s. Each bucket takes about 25,000 ÷ 64 ≈ 390 gifts a second; at an illustrative 6 RU per create, about 2,500 RU/s, a quarter of its ceiling.
5. **Read the balance as a sum.** Streamer balance = 64 subtotals via `ReadMany`, cached for one second. Promise "credited within 5 seconds" (illustrative) and alert on change-feed lag above it.
6. **Prove nothing is lost.** An hourly control compares the sum of gift items per streamer with the sum of credit entries. A stalled processor delays credits; it never drops them.

```mermaid
flowchart LR
  V["Viewer app"] --> API["Gift API"]
  API --> W["Azure Cosmos DB<br/>wallets, key viewerId"]
  W --> CF["Change feed processor"]
  CF --> L["Credit ledger<br/>64 buckets per streamer"]
  L --> B["Balance reader<br/>ReadMany, 1 s cache"]
  B --> S["Streamer overlay"]
  W --> R["Hourly reconciliation"]
  L --> R
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Viewer-partition batch | Atomic debit and gift, scales with viewers | Gift history lives with viewers; streamer queries go to the ledger |
| 64 flat buckets | 25,000 writes spread across partitions | Balance read is 64 point reads |
| Asynchronous credit | No hot item on the request path | Streamer sees seconds of lag |

**Where this stops working:** when the streamer must spend coins the instant they land (re-gifting, instant withdrawal). A summed, lagging balance can't authorise spending; you then need per-bucket spend allowances, as in [Q19](#perf-m01/h-q19-marketplace-merchant-balance-row-serialises-captures).

**Edge cases and exceptions:**

- **A reused `giftId`.** If a client bug sends one ID for two taps, the second gets 409: the viewer pays once for two gifts, the safe direction. Use UUIDs and alert on the 409 rate; a spike means a client bug.
- **Refunds.** Never delete a gift item to reverse it: the default latest-version change feed doesn't surface deletes, so the credit stays. Write a reversal item that flows through the same pipeline as a negative credit.
- **Growing the bucket count.** Moving from 64 to 128 buckets changes `hash(giftId) mod N`. Store a versioned bucket count per streamer and sum both sets until the old buckets are folded in.

#### Follow-up question and quick answer

> **Follow-up:** The change feed processor falls ten minutes behind at peak. What does the streamer see, and how do you catch up?
>
> **Quick answer:** Credits arrive late but none are lost, because the gift items are durable. Show a "pending" figure from a fast, non-authoritative counter fed by the gift API, and scale processor instances up to the number of leases, which tracks physical partitions of the wallets container.

> 🔗 **Go deeper:** [Synthetic partition keys](#db-cosmos-partitioning/h-synthetic-partition-keys) · [Pending, held and available balances](#fin-ledger/h-pending-held-and-available-balances) · [Q19. Marketplace merchant balance row serialises captures](#perf-m01/h-q19-marketplace-merchant-balance-row-serialises-captures)

> **Mini-challenge:** *(Solution Architect)* On a televised charity appeal night, a bank's appeal account takes 4,000 donations a second. Each runs an `UPDATE` on one balance row in Azure Database for PostgreSQL flexible server and holds the row lock for about 0.5 ms (illustrative). The connection pool has 400 connections, shared with everyday card payments. The on-call engineer proposes raising the pool to 1,600. Predict what happens in the first second, and say what you would do instead.

<details><summary>Answer</summary>

One row serves at most 1 ÷ 0.0005 = 2,000 updates a second. With 4,000 arriving, utilisation is 2 and the queue grows by 2,000 a second without limit. Every waiter holds a pooled connection, so 400 connections fill with blocked donations in 0.2 seconds, and card payments queue behind a row they never touch ([Q20](#perf-m01/h-q20-payroll-funding-account-locks-up-salary-day)). At 1,600 the pool fills in 0.8 seconds instead: you have bought 0.6 seconds and four times as many sessions stuck on one lock. More connections never raise a row's ceiling.

Start from the invariant. Donations are **credits**, and a credit can never overdraw ([Q19](#perf-m01/h-q19-marketplace-merchant-balance-row-serialises-captures)). So stop updating a balance: insert each donation as an append-only posting, with no hot row, and roll the total up every second for the on-screen tally. Give the appeal its own small pool so it can't starve card payments, and keep the balance-checked debit path for the single transfer out to the charity.

</details>

## CQRS, event sourcing and projection lag (Q28–Q35)

### Q28. Day-trader streams of 400,000 events

> **Scenario.** An event-sourced brokerage platform rehydrates each account aggregate from its full event stream before accepting an order. Active day-traders' streams have grown to 400,000 events, so their order validation takes 1.2 s against a 50 ms budget, while typical accounts take 4 ms. How do you design snapshots, stream archiving or closing-the-books events to restore the budget, and how do you keep the audit trail that regulators expect?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** before accepting a trade, the system re-reads the customer's whole trading history to work out what they own. For the busiest traders that takes over a second per order, and they're the clients who trade most and notice first.

**The everyday analogy:** a bank clerk who reads your passbook from page one before every withdrawal. Instant for a pensioner; a queue out of the door for a market trader on their fortieth passbook. A snapshot is the "balance brought forward" line; the daily close is a fresh passbook each morning. Where the analogy breaks: the clerk trusts the printed line, but your system must prove it nightly, because a snapshot bug quietly corrupts every later decision.

#### Architectural answer

**1. Root cause / core challenge**

Rehydration cost grows linearly with stream length, and this design pays it on **every order**. 1.2 s for 400,000 events is about 3 µs per event, read and applied. A typical account with about 1,300 events lands at 4 ms. The busiest clients are also the ones who send the most orders, so the slowest path runs most often.

The deeper mistake: order validation needs a small state (cash, buying power, positions, open orders), but the aggregate rebuilds years of fills to get it. The audit trail and the decision state have been fused.

**How to prove it:**

- Add a trace span around "load aggregate" with the event count as an attribute. Plot latency against count: it should be close to a straight line.
- Histogram stream lengths. Usually a fraction of a per cent of accounts hold most of the events.

**2. Production architectural fix**

1. **Snapshots now.** After every N appends (start with 1,000), write a snapshot asynchronously: the state, the stream version it reflects, and a schema version. Rehydration becomes one point read plus a tail of at most 1,000 events: about 3 ms of apply plus one or two page reads. Snapshot writes never sit on the order path; if one fails, the next append retries it.
2. **Keep hot aggregates in memory.** Give each account a single writer (an actor or a partition-owned worker), so it rehydrates only on activation or failover. Each order still appends with an expected-version check. If the check fails, another writer moved the stream, so reload the tail and re-validate. Steady-state p99 is now the append latency, not the replay.
3. **Close the books each trading day.** At end of day, append `DayClosed` carrying positions, cash, unsettled trades and the hash of the last event. The next day's stream (for example `acct-42:2026-12-15`) opens with `BalancesCarriedForward`. A day trader's busiest stream is now thousands of events, not hundreds of thousands, and snapshots become a second line of defence.
4. **Archive closed streams without losing them.** After the reconstruction window you serve from hot storage (say 90 days, illustrative), copy closed day streams to Blob Storage with a **locked** time-based retention policy. Learn says locked WORM was assessed against SEC 17a-4(f), CFTC 1.31(c)-(d) and FINRA 4511. For MiFID II, ESMA's Q&A sets record-keeping at five years, extendable to seven at the competent authority's request. Set retention to the longest rule that applies.
5. **Keep the audit trail provable.** Snapshots and `DayClosed` events are derived, never the record. A nightly control replays the closed day from its opening balances and compares the result with `DayClosed`, field by field. A mismatch blocks the next snapshot generation and pages the ledger team.
6. **Version snapshots deliberately.** When the aggregate's schema changes, build new-version snapshots offline before the deployment. Never fall back to a full replay on the hot path.
7. **Guardrails.** Alert when events since the last snapshot exceed 2,000 or snapshot age exceeds one trading day. Keep a load test with synthetic 400,000-event accounts in the release gate.

```text
Order path, before and after (illustrative)
before: read 400,000 events + apply  ~1,200 ms
after:  in-memory state, append only     ~5 ms
cold:   snapshot read + <=1,000 events  ~10 ms
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Snapshots | Quick, no model change | Versioning; storage still unbounded |
| In-memory single writer | p99 near append cost | Placement, failover and warm-up to run |
| Daily close | Bounded streams by design | End-of-day logic must be exactly right |
| WORM archive | Regulatory retention, cheap storage | Reconstructions take minutes, not milliseconds |

**Where this stops working:** when validation needs state across accounts, such as a household or firm-wide credit limit. Then the aggregate boundary is wrong; put the limit in its own small aggregate or a pre-trade risk service, as in [Q46](#perf-m01/h-q46-pre-trade-credit-check-pays-a-transatlantic-trip).

**Edge cases and exceptions:**

- **Late corrections to a closed day.** A busted trade for yesterday can't reopen a stream sealed in WORM storage. Append a correcting event to today's stream that references the original, and have the nightly control account for it.
- **Corporate actions between sessions.** A split posted after `DayClosed` belongs in the new day's stream, after `BalancesCarriedForward`, never patched into the closed day.
- **No quiet midnight.** With near-round-the-clock sessions, close on a business-date cut-off, and let the single writer hold new orders for the milliseconds it takes to append `DayClosed`.

#### Follow-up question and quick answer

> **Follow-up:** The regulator asks for the account's exact state at 14:32:07 on a day three years ago. How long does that take?
>
> **Quick answer:** Fetch that day's archived stream and the previous `DayClosed`, verify the hash chain, and replay to the timestamp. That's minutes, which meets any request-based deadline, and it never touches the trading path.

> 🔗 **Go deeper:** [Q222. Unbounded account stream hits the partition ceiling](#sa-m05/h-q222-unbounded-account-stream-hits-the-partition-ceiling) · [Balance as a projection, and snapshots](#fin-ledger/h-balance-as-a-projection-and-snapshots)

### Q29. Celebrity post stalls one projector partition

> **Scenario.** A social network projects post, like and comment events from Azure Event Hubs into per-user feed read models, keyed by author. When a celebrity posts, one partition receives 30 times its normal rate and its projector falls nine minutes behind, while the other 31 partitions stay current. Why will adding consumers not help, and how do you re-key, split hot authors or prioritise events so projection lag stays under five seconds for everyone?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** when a celebrity posts, millions of reactions land in one lane of the event pipeline, and the one worker reading it falls minutes behind. Fans see stale feeds while everyone else is fine, which makes it maddening to diagnose.

**The everyday analogy:** a cricket ground with 32 gates, where your gate is chosen by the star you came to watch. When the superstar plays, gate 7 queues back to the station while 31 stewards stand idle, and extra stewards don't help: only one can work gate 7's turnstile. Re-keying allocates gates by seat number. Where the analogy breaks: fans don't care about entry order, but an edit must follow its create, so only order-free events get spread.

#### Architectural answer

**1. Root cause / core challenge**

The partition key maps every event about the celebrity's post to one partition, through a static hash. Learn is explicit about consumers: within a consumer group, **one epoch consumer owns a partition at a time**, and processor instances beyond the partition count sit idle. So the ceiling for that celebrity is one projector's throughput, whatever you deploy.

Two kinds of work pile onto that one owner:

- **Volume skew.** Likes and comments from millions of fans are keyed by the author, not by the fan.
- **Work skew.** If the projector fans each new post out to followers' feeds, one event becomes millions of feed writes on one consumer.

Lag is backlog divided by drain rate. With illustrative numbers, 500 events a second become 15,000 at 30 times. A projector that drains 2,000 a second gains backlog at 13,000 a second; about 85 seconds of peak builds the roughly 1.1 million events that take nine minutes to clear.

**How to prove it:** per-partition lag, measured as now minus the `EnqueuedTime` of the last processed event, shows one partition climbing. Group events by key on that partition: one author dominates.

**2. Production architectural fix**

1. **Key by what needs ordering, not by author.**
   - Post lifecycle events (create, edit, delete) need per-post order: key by `postId`.
   - Like and view counts are commutative, so they need no order. Key them by `postId` plus a shard, `hash(userId) mod 16`, so one viral post spreads across 16 partitions.
   - Comments need order only for display. Key them by `commentId` and sort by timestamp at read time.
2. **Split hot authors out of fan-out on write.** Above a follower threshold (say one million, illustrative), don't write the post into followers' feeds. Write one record to a per-author "recent posts" list; feed assembly merges those lists at read time. This is the hybrid fan-out every large feed uses, and it removes millions of writes per celebrity post.
3. **Make normal fan-out parallel.** For other authors, the projector emits fan-out tasks of, say, 5,000 followers each to a second event hub without a key (round-robin). All 32 partitions and all consumers now share the work.
4. **Coalesce counters.** Each counter consumer sums deltas per post per second and writes one increment, not one write per like.
5. **Give feed-visible events their own lane.** Post creates and deletes go to a small priority hub with dedicated consumers. A burst of likes can never queue a post or a takedown behind it.
6. **Plan the partition change.** Learn says Standard-tier partition counts can't change after creation. Premium and Dedicated can add partitions, but that changes the key-to-partition mapping. Either way, create a new hub and cut over at a quiet point.
7. **Set the SLO on the worst partition.** Alert when the maximum per-partition lag exceeds 5 seconds, not the average. Load-test a celebrity post at 30 times normal and require drain capacity of at least twice peak arrival on every partition.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Shard counters by user hash | Viral post spreads over 16 partitions | Count is a sum; order is gone, which counters don't need |
| Pull celebrities at read time | Removes the largest fan-out | Feed read merges an extra list |
| Fan-out tasks, round-robin | All consumers share hot work | Two hops, more events |
| Priority lane | Posts never wait behind likes | Another hub and consumer to run |

**Where this stops working:** when one post's comment thread needs a strict global order at a rate above one partition's throughput. Then you either sequence at read time and accept small reorderings, or split the thread into pages with their own order.

**Edge cases and exceptions:**

- **Like then unlike.** Because the shard is `hash(userId)`, one fan's like and unlike land on one partition, in order. A random shard could apply the unlike first and send a count negative.
- **An author crossing the threshold.** Older posts were fanned out, new ones are pulled, so a feed can hold both. Deduplicate by `postId` at assembly, and add hysteresis (switch at one million, back at 800,000, illustrative) so authors don't flap.
- **Lag that lies.** "Now minus `EnqueuedTime`" reports ten minutes on a partition that simply received nothing for ten minutes. Report time lag only when the last enqueued sequence number is ahead of the last processed one.

#### Follow-up question and quick answer

> **Follow-up:** Why not drop the partition key entirely and publish round-robin?
>
> **Quick answer:** Then an edit or delete can be projected before its create, and a deleted post comes back. Round-robin is safe only when the projector is order-tolerant: carry a version on every event and apply last-writer-wins by version.

> 🔗 **Go deeper:** [The whale customer problem](#messaging-delivery/h-the-whale-customer-problem) · [Q277. Hot site key pins 60 percent to one partition](#sa-m06/h-q277-hot-site-key-pins-60-percent-to-one-partition)

### Q30. Stock change fans out to 11 read models

> **Scenario.** A marketplace's CQRS design copies price, stock and seller rating into 11 read models, from search and category pages to recommendations. During a 20x flash sale, each stock decrement fans out to 11 projection writes, projectors consume 70% of the Cosmos DB RU budget, and search shows "in stock" for 40 seconds after sell-out. How do you cut the write amplification, and how do you decide which read models need fresh stock and which can lag?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** every sale rewrites the item's stock level in eleven places, so a flash sale becomes a storm of bookkeeping that eats the database budget checkout needs. Meanwhile search shows sold-out items as available, and shoppers tap, find nothing and leave.

**The everyday analogy:** a supermarket sale where each tin of beans sold sends a runner to update eleven signs around the store. Runners clog the aisles and shoppers can't reach the tills. Change a sign only when the shelf changes state ("plenty", "few left", "gone"), and let the till check the shelf itself. Where the analogy breaks: a printed sign can't be queried, but the read-time overlay can, so search shows near-live state with no runner at all.

#### Architectural answer

**1. Root cause / core challenge**

Stock was modelled like price: an attribute copied everywhere. But stock changes on every sale, and in a flash sale thousands of times a second. Every decrement now costs 11 writes. Each one is usually a full-document replace, and its RU charge grows with document size.

With illustrative numbers, 3,000 decrements a second at 20 times become 33,000 projection writes a second. At about 15 RU each, that's roughly 500,000 RU/s. It competes with checkout in the same account, which is why projectors reach 70% of the budget.

The 40-second staleness has the same root. Search is the 11th consumer in a queue that is busy with ten others, then its index batches the update.

**How to prove it:** split RU consumption by operation and by caller identity. Projector writes dominate. Plot, per read model, the time from the `StockChanged` event to the visible update.

**2. Production architectural fix**

1. **Classify every read model by what it actually needs.**

| Read model | Needs | Freshness |
|---|---|---|
| Basket, checkout | Exact count at decision time | Read the inventory service, never a copy |
| Search, category, product badge | State only: in stock, low, sold out | Seconds |
| Recommendations, email, feeds, sitemap | Exclude sold-out items | Minutes |

2. **Project transitions, not decrements.** The inventory service emits `AvailabilityChanged` only when a SKU crosses a threshold: in stock, low, sold out, back in stock. A SKU that sells 10,000 units in the sale emits about three events, not 10,000. This single change removes nearly all of the amplification.
3. **Overlay availability at read time for search.** The search index keeps slow-changing attributes. The search API takes the top 48 hits and fetches their availability state in one call from a small, fast store (a Redis hash, or Cosmos DB `ReadMany` on an availability container). Display freshness is now about a second, however far behind the index is. The index still receives the sold-out transition as a small merge, so the "in stock only" filter catches up within seconds.
4. **Write less per update.** Use patch operations on the one field that changed, not full replaces. Conflate per SKU per second, so the last value wins.
5. **Protect checkout's throughput.** Move read models to their own container or account with their own RU/s. Where they must share, enable priority-based execution and mark projector writes low. Learn says it's best effort with no SLA, so treat it as a cushion, not a guarantee.
6. **Publish a freshness SLO per read model** (for example, badge state p99 under 5 seconds) and measure it from event time to visible time.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Transition events | Writes fall by orders of magnitude | Read models lose exact counts, which they don't need |
| Read-time overlay | Display fresh within a second | One more lookup per search page |
| Separate throughput | Checkout never starves | More capacity to own |
| Authoritative checkout read | No oversell from a stale copy | Inventory service on the critical path |

**Where this stops working:** with long-tail sellers whose SKUs hold one or two units, where nearly every sale is a transition. Then transition events save little, and the overlay plus the authoritative basket check carry the whole load.

**Edge cases and exceptions:**

- **Flapping at a threshold.** Returns and abandoned baskets push a SKU above and below "low" repeatedly. Add hysteresis (low at 10, back in stock at 15, illustrative) and a minimum dwell time.
- **Expiring reservations.** As basket holds lapse after the sale, "sold out" becomes "back in stock" in a burst. Derive state from on hand minus reserved, and batch those transitions for read models that only need minutes.
- **Out-of-order transitions.** An older "in stock" taking a slower path can overwrite a newer "sold out". Carry a per-SKU version and patch only when it's newer.

#### Follow-up question and quick answer

> **Follow-up:** Search says "in stock", the shopper taps through, and it's sold out. Is that acceptable?
>
> **Quick answer:** Yes, if the contract says so: search may be seconds stale, the basket is authoritative. Track "sold out on tap" as a KPI and keep it under an agreed rate. If it climbs, shorten the overlay cache before you add projection writes.

> 🔗 **Go deeper:** [Pattern: Materialized View](#dp-cqrs-event-sourcing/h-pattern-materialized-view) · [Q22. Sneaker drop outruns a single stock row](#perf-m01/h-q22-sneaker-drop-outruns-a-single-stock-row)

### Q31. Global sequence column caps event appends

> **Scenario.** A payments firm's home-grown event store on Azure SQL stamps every event with a global sequence from one identity column so projectors can read in order. At 18,000 appends a second, inserts contend on the last page and throughput flatlines at 40% CPU, and projectors still skip events because transactions commit out of sequence order. How do you redesign ordering, with per-stream versions, partitioned positions or a log such as Event Hubs, so appends scale and projectors stay correct?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** every payment event takes a number from one shared counter, so all writers crowd one spot in the database and throughput stalls while the CPU sits half idle. Worse, the numbers don't match the order events become visible, so readers occasionally skip one: in payments, a missing transaction.

**The everyday analogy:** a post office at Diwali where every clerk must write on one ledger page with one pen. And a customer holding ticket 1001 but still filling in the form is overtaken by 1002, so the courier collecting "everything up to 1002" leaves 1001 on the counter. Where the analogy breaks: a courier would notice the gap; a projector sees only a checkpoint number, so the low-water mark must be built in.

#### Architectural answer

**1. Root cause / core challenge**

One column is doing two jobs, and fails at both.

**Throughput.** An identity clustered key sends every insert to the same last page. Learn calls this last-page insert contention: threads queue on a page latch, visible as `PAGELATCH_EX` waits. The CPU sits at 40% because threads are waiting, not working. If each insert holds the latch for about 50 µs (illustrative), the page serialises at about 20,000 inserts a second, which is where you are.

**Correctness.** Identity values are handed out at insert time, but rows become visible at commit time. So transaction A can take 1001, transaction B take 1002, and B commit first. A projector reads up to 1002, checkpoints, and never sees 1001.

```mermaid
sequenceDiagram
  participant A as Txn A
  participant B as Txn B
  participant DB as Event table
  participant P as Projector
  A->>DB: insert, gets seq 1001
  B->>DB: insert, gets seq 1002
  B->>DB: commit
  P->>DB: read seq above 1000
  DB-->>P: returns 1002 only
  P->>P: checkpoint 1002
  A->>DB: commit 1001
  Note over P: 1001 is never read
```

**How to prove it:**

- Query Store wait categories, or `sys.dm_exec_requests`, show `PAGELATCH_EX` on the event table's clustered index.
- For skips, compare each stream's highest version in the store with the version each projector has applied.

**2. Production architectural fix**

1. **Relieve the latch now.** Set `OPTIMIZE_FOR_SEQUENTIAL_KEY = ON` on the clustered index. Learn says it improves throughput for high-concurrency inserts into sequential keys. Expect relief, not scale.
2. **Stop the skips now.** Add a `rowversion` column and have projectors read only below the safe low-water mark:

```sql
-- shape only - check the current docs
SELECT EventId, StreamId, Version, Body, Rv
FROM dbo.Events
WHERE Rv > @lastRv AND Rv < MIN_ACTIVE_ROWVERSION()
ORDER BY Rv;
```

   `MIN_ACTIVE_ROWVERSION()` returns the lowest row version still active in an open transaction, so everything below it is committed. Learn's Azure AI Search docs rely on the same function and note it isn't supported on read-only replicas, so these projectors read the primary.
3. **Order per stream, not globally.** Make the key `(StreamId, Version)` with a unique constraint. The writer appends with an expected version, which gives optimistic concurrency per account for free. Inserts now spread across the B-tree by stream, so there is no single hot page. Set a fill factor to soften page splits.
4. **Give projectors partitioned positions.** Most projectors need per-stream order and a resumable checkpoint, not a total order. Publish committed events through an outbox relay, or change data capture, to Event Hubs keyed by `StreamId`. Each partition's sequence number becomes a position, and 32 partitions give 32 independent checkpoints. Because the relay reads after commit, the skip problem disappears.
5. **Keep a total order only where it's truly needed.** A regulatory journal can consume one merged stream at a lower rate, off the payment path.
6. **Guardrails.** Run a nightly control that counts events per stream against applied versions in every projector. Alert on `PAGELATCH_EX` above a threshold.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Sequential-key option | One setting, quick relief | Ceiling moves, doesn't vanish |
| Low-water mark read | No skips, no redesign | Projectors wait behind long transactions |
| Per-stream versions | Concurrency control, no hot page | Page splits; no global position |
| Event Hubs positions | Parallel projectors, committed-only reads | Relay to run; one more hop of latency |

**Where this stops working:** when a consumer genuinely needs one total order across all streams at full rate. A single ordered log is one partition, and Learn's starting guidance is about 1 MB/s of ingress per partition on Standard, so you trade total order for throughput.

**Edge cases and exceptions:**

- **One stalled transaction freezes everyone.** A hung session holds `MIN_ACTIVE_ROWVERSION()` down and every projector stops behind it. Alert on the oldest active transaction's age and give writers a short command timeout.
- **Identity gaps are normal.** Values jump after a restart or failover (the identity cache), and rolled-back inserts burn values. A projector waiting for "the missing number" waits forever; never infer completeness from gaps.
- **Updating an event moves it.** `rowversion` changes on every update, so a redaction jumps an old event to the top and projectors apply it again. Keep events immutable and skip any `(StreamId, Version)` already applied.

#### Follow-up question and quick answer

> **Follow-up:** Why not run appends as SERIALIZABLE so commit order matches the sequence?
>
> **Quick answer:** That serialises every append behind one lock, which is the same ceiling in a worse form. The fix is to stop needing a global commit order, not to enforce it.

> 🔗 **Go deeper:** [Ordering through the outbox](#messaging-outbox/h-ordering-through-the-outbox) · [Q212. Outbox relay polling a 90-million-row table](#sa-m05/h-q212-outbox-relay-polling-a-90-million-row-table)

### Q32. Simultaneous replays starve live payment projections

> **Scenario.** A bank's enterprise event backbone keeps three years of ledger events so that any of 45 consuming teams can rebuild its read models. Last quarter, three teams replaying at once saturated the shared cluster's egress, and live payment-status projections fell 14 minutes behind across the bank. How do you govern replay as a platform capability, through tiered storage, replay quotas, snapshot exports and priority for live consumers, and who pays for it?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** any team can rebuild its data by re-reading three years of history from the shared pipeline. Three teams did it at once, used up the pipe, and live payment-status screens fell 14 minutes behind: a customer-facing outage caused by housekeeping.

**The everyday analogy:** a town water main that also feeds the fire hydrants. Three factories refill their reservoirs on one afternoon and the hospital's taps run dry. Factories should refill from a tanker depot (the lake), book slots on the main, and be cut by a pressure valve when the hospital's pressure drops. Where the analogy breaks: a factory can't start from "my reservoir as it was on the first", but a team can, which is why snapshots shrink the problem instead of rescheduling it.

#### Architectural answer

**1. Root cause / core challenge**

Replay is a bulk scan, and it shares egress, network and cache with live consumers on the same brokers. Live consumers read the tail, usually from memory. A replay reads cold history: it pulls old segments from disk or a remote tier and pushes hot pages out of the cache. Live reads then slow down as well.

The numbers show the scale (illustrative). Three years at an average of 2 MB/s of events is about 190 TB. Three teams scanning that at full speed is a denial of service against your own payment-status page.

Two product facts shape the fix:

- On Azure Event Hubs, Learn caps retention at **90 days** on Premium and Dedicated (seven on Standard). Three years must therefore already sit in a lake via Capture, or the backbone is Kafka with tiered storage (production-ready since Kafka 3.9). Tiered reads in Kafka still flow through the brokers.
- On Standard, Learn sets egress at 2 MB/s per throughput unit. Premium and Dedicated have no fixed per-unit limit, but capacity is still finite.

So no team should replay three years from the live cluster.

**2. Production architectural fix**

1. **Protect live consumers this week.** Throttle replay identities.
   - On Event Hubs Premium or Dedicated, create application groups keyed by each replay client's Entra application ID, with an `OutgoingBytes` throttling policy. Learn notes these policies act over minutes, not seconds.
   - On Kafka, set per-principal fetch byte-rate quotas.

   Exempt the payment-status consumers.
2. **Tier the history.** Keep 7 to 30 days on the brokers for live and short replays. Everything older lives in the lake: Event Hubs Capture writes Avro to ADLS, and Learn says Capture reads from internal storage and **doesn't consume egress quota**. Compact it into Delta or Parquet partitioned by day and entity.
3. **Publish snapshot exports.** Each month the platform writes the state of every entity, such as every account, as of month end, with the source offsets. A team rebuilds from the latest snapshot plus at most 30 days of tail, which cuts replay volume by 30 to 100 times.
4. **Make replay a booked service.** A self-service request picks the source (lake or brokers), the range and a throughput tier. The rule: at most one broker replay per cluster at a time, and unlimited lake replays on the team's own compute.
5. **Add a feedback brake.** If live projection lag exceeds 30 seconds (illustrative), replay throttles halve automatically until lag recovers.

**Who decides and who pays:**

- **Event platform team:** owns the standard, the snapshot exports and the throttles.
- **Architecture review board:** approves any consumer asking for broker retention beyond 30 days.
- **Operational resilience function:** payment status is an important business service, so its impact tolerance sets the live-lag SLO.
- **Funding:** the hot tier and snapshot exports are a shared platform cost, allocated by events produced. Replays are charged back per TB scanned plus compute, shown as showback for one quarter before billing. The price makes snapshots the cheap default.

**Rollout:**

| Phase | Weeks | Deliverable |
|---|---|---|
| 1 | 0 to 4 | Throttles, per-consumer lag dashboards |
| 2 | 4 to 12 | Lake tier, first monthly snapshot |
| 3 | 12 to 20 | Replay portal, chargeback, broker retention cut to 30 days |

**Measures of success:** zero live-lag breaches caused by replay; median rebuild time per team; cost per TB replayed; broker storage down.

**3. Key trade-offs**

- **Throttled replays take longer.** A rebuild may take days. Snapshots are what make that acceptable.
- **Lake replays need Spark or similar skills.** Some of the 45 teams will need a platform-provided rebuild job.
- **Chargeback creates friction.** It's also the only signal that stops "replay three years" being the default.

**Where this stops working:** during an incident, a team may need replay at full speed to restore a broken projection. Give it a break-glass path that ops approves, which lifts the throttle for one identity and pauses the others.

**Edge cases and exceptions:**

- **The snapshot-to-tail seam.** A snapshot taken while events flow reflects a different offset per partition. Start the tail from those recorded offsets, not a single timestamp, or you double-apply some events and skip others.
- **Three years of schemas.** A replay can die on a two-year-old event the current code can't read. Keep every schema version in the registry and dry-run the rebuild against lake data before booking broker time.
- **The newest window isn't in the lake yet.** Capture writes on a time or size window, so the last few minutes exist only on the brokers. Overlap the broker tail slightly and deduplicate.

#### Follow-up question and quick answer

> **Follow-up:** A team says snapshots break their rebuild because their projection logic needs every intermediate event. Do you make an exception?
>
> **Quick answer:** Yes, but they replay from the lake, not the brokers, on their own compute. The exception is about data, never about sharing live egress.

> 🔗 **Go deeper:** [Retention, compaction and tiered storage](#messaging-kafka/h-retention-compaction-and-tiered-storage) · [Q286. Replaying one consumer after a scoring bug](#sa-m06/h-q286-replaying-one-consumer-after-a-scoring-bug)

### Q33. Twenty-three catalogue read models cost four times more

> **Scenario.** A global retailer's move to CQRS has left 23 read models of its product catalogue across Cosmos DB, Azure AI Search, Redis and three warehouses, owned by 17 teams. Each price change triggers 23 updates, catalogue data now costs four times what the monolith did, and freshness ranges from two seconds to six hours. How do you rationalise read models by access pattern and freshness need, and build the cost-to-performance case for consolidating?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** 17 teams built 23 copies of the product catalogue, so every price change is written 23 times, the bill is four times the monolith's, and some copies lag by six hours. The website and the app can quote different prices for the same product.

**The everyday analogy:** a school where every department keeps its own copy of the pupil list. A change of address means 23 updates, a few get missed, and the bus calls at the old house. Keep one register in the office and a few printed views, each copied from the register, never from each other. Where the analogy breaks: a school can sort it out over tea; 17 teams need a written contract, one versioned stream.

#### Architectural answer

**1. Root cause / core challenge**

CQRS let every team build the read model it wanted, and nobody owned the sum. Each read model brings a fixed cost (capacity, a pipeline, on-call, schema drift) and a variable cost (one write per catalogue change). With 23 copies, a price change costs 23 writes. The fixed costs also multiply across 17 teams.

The freshness spread is the clue. Two seconds to six hours means that each team engineered its pipeline differently, not that the business needs 23 different freshness levels. Most of the 23 serve one of four or five access patterns.

**How to prove it:**

- Inventory every read model with five fields: query shape, peak QPS, freshness needed versus delivered, owner, and monthly cost from tags.
- Pull 30 days of query logs. Read models with almost no reads usually turn up in any estate this size.

**Worked example:** an illustrative promotion night with 2 million price changes.

- 23 read models: 46 million update writes. About 6 read models: 12 million, the 74% cut below.
- If variable writes are half of today's fourfold bill (illustrative), that cut alone takes the bill to about 2.5 times the monolith. Retiring 17 models' fixed costs closes most of the rest.

**2. Production architectural fix**

1. **Group by access pattern.** Typical archetypes:

| Archetype | Serves | Shared store | Freshness target |
|---|---|---|---|
| Key lookup | Product page, basket, apps | Cosmos DB by SKU, plus cache | Seconds |
| Search and browse | Search, category, facets | One Azure AI Search index per locale | Seconds |
| Analytical | Merchandising, pricing analysis | One lakehouse table fed by change data | Minutes |
| Feeds | Marketplaces, ads, email | Generated from the lakehouse | Hourly |
| Bespoke | Recommendation features, vector search | Owned by the team that needs it | As justified |

2. **Make the catalogue domain publish one contract.** One `ProductChanged` stream with a versioned schema; every read model consumes it. No read model may copy from another.
3. **Run the shared read models as a product.** A catalogue platform team owns the first four archetypes, with published SLOs for freshness and p99. Channel teams become tenants. A field they need is added to the shared model, not built as a new copy.
4. **Gate new read models.** Architecture review asks two questions: "why can't an existing archetype serve this?" and "what is the unit cost per 1,000 catalogue changes and per million reads?" Register every approved read model with owner, SLO and cost tag.

**The cost-to-performance case:**

- **Unit cost per catalogue change** = sum of write cost across read models. Going from 23 to about 6 cuts update writes by about 74% (illustrative).
- **Fixed run cost per read model** = capacity plus a share of on-call. Retiring 17 is the larger saving in most estates.
- **Freshness gain.** One well-built pipeline delivers seconds to every model that needs it, so the six-hour tail disappears.
- **Risk.** Fewer copies mean fewer price-mismatch incidents. Count last year's and price them.

Present it as "cost per SKU per month" and "price-change propagation p99", before and after, so finance and product read the same chart.

**Who decides:** the CTO's architecture board, with the catalogue product owner and a finance partner. The board ranks consolidations by saving per engineering week.

**Rollout:**

1. **Weeks 0 to 6:** inventory, tagging, retire unread models.
2. **Next quarter:** one search index per locale.
3. **Following quarter:** shared key-value view; warehouses merge into one lakehouse.
4. **Bespoke models:** stay, but must consume the shared stream.

**Measures of success:** number of read models, cost per SKU, freshness SLO attainment, and lead time for a new catalogue field.

**3. Key trade-offs**

- **Shared models couple teams.** A schema change now needs coordination. Versioned contracts and additive-only changes contain this.
- **A shared index is a bigger blast radius.** Deploy per locale and keep a blue-green index swap.
- **Platform team cost.** It's real, and it must be smaller than the 17 duplicated pipelines it replaces. Show both.

**Where this stops working:** when a team's query shape genuinely differs, such as vector similarity for recommendations or a graph for bundles. Forcing it into a shared store hurts its p99. Keep it bespoke, but fed from the same stream.

**Edge cases and exceptions:**

- **Unread is not unneeded.** A quarterly auditor's feed or a scheduled partner export shows almost no reads in 30 days. Confirm with the owner, then park it (no updates, data kept) for a quarter before deleting.
- **Locales multiply writes.** One index per locale turns one price change into a dozen writes. Count locales in the unit cost, or overlay prices at render time.
- **Cost rises before it falls.** During each cut-over, old and new models both consume the stream. Budget the overlap and set firm decommission dates, or the "temporary" copy becomes model 24.

#### Follow-up question and quick answer

> **Follow-up:** A channel team refuses to move because the shared index adds 20 ms to its p99. What do you do?
>
> **Quick answer:** Ask whether 20 ms breaks their SLO or just their baseline. If it breaks the SLO, fund a dedicated replica set or a per-channel index alias inside the shared service. That keeps one pipeline and one contract.

> 🔗 **Go deeper:** [Pattern: Materialized View](#dp-cqrs-event-sourcing/h-pattern-materialized-view) · [Q30. Stock change fans out to 11 read models](#perf-m01/h-q30-stock-change-fans-out-to-11-read-models)

### Q34. Per-event dedupe cuts projector throughput fourfold

> **Scenario.** A social app's comment-count projection consumes events delivered at least once. After a consumer rebalance, 0.3% of events were applied twice and counts drifted, so the team added a lookup against a processed-events table before every update, cutting projector throughput from 40,000 to 9,000 events a second. How do you make the projection idempotent without a per-event read, and what does each approach cost?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** after a restart, the messaging system re-delivers a few events, so some comments were counted twice. The fix, asking "have I seen this?" before every update, made the counter four times slower, so busy posts now lag.

**The everyday analogy:** a toll plaza where, after a shift change, the new attendant may charge some cars twice. Today's fix is phoning head office before every car. The better fix is a board in each lane showing the last ticket processed; any car with a lower number is waved through. Where the analogy breaks: ticket numbers mean something only within one lane, so if a car can arrive through two lanes the board is useless, which is the limit in section 3.

#### Architectural answer

**1. Root cause / core challenge**

The duplicates are normal. At-least-once delivery means that after a rebalance, a new owner resumes from the last checkpoint and reprocesses whatever came after it. The 0.3% is roughly the share of events between checkpoint and handover.

The slowdown is arithmetic. A partition is processed in order, one event at a time, so its throughput is about 1 ÷ (time per event). Adding a synchronous read of about 2 ms to a write of about 1 ms (illustrative) moves time per event from about 1 ms to about 3 ms or more. Little's law for a sequential loop does the rest: concurrency stays at one, latency triples or quadruples, and throughput drops by the same factor, from 40,000 to 9,000.

The fix is to make the **write itself** reject a repeat, so you never ask first.

**How to prove it:** trace one projector batch. The span for the processed-events lookup sits on the critical path for every event, and the processed-events table's read latency drives projector throughput.

**2. Production architectural fix**

1. **Key so that one owner sees all of a post's events in order.** Partition the source stream by `postId`. Each post's events then arrive on one partition, in sequence-number order.
2. **Store a watermark on the projected document and write conditionally.** The count document holds `count` and `lastSeq`, the highest source sequence number applied. Apply each delta with a patch whose filter predicate says `lastSeq` is below the event's sequence number. A replayed event fails the precondition, costs one cheap rejected write and is skipped. One write, no read.
3. **Aggregate per batch.** The processor receives events in batches. Group by post, sum the deltas, and apply one conditional patch per post: increment by the sum, set `lastSeq` to the batch's maximum, on condition that `lastSeq` is below the batch's minimum. A viral post with 5,000 comments in a batch becomes one write. If the condition fails because a batch partly overlaps an earlier application (rare, since checkpoints align with batches), fall back for that post alone: read `lastSeq` and apply only the newer events.
4. **For exact, auditable counts, make the comment the unit.** The comment read model stores one item per comment, `id = commentId`, in the post's partition. A transactional batch does `Create(comment)` plus `Increment(count)`. A duplicate gets 409 and the whole batch rolls back, so the count can never double. You already pay for the comment write, so the count is almost free.
5. **Reduce duplicates at the source as well.** Checkpoint after every batch, and drain in-flight work on graceful shutdown before releasing ownership. This shrinks the 0.3%; it can't make it zero.
6. **Guardrail.** Run a nightly control that recounts comments per post for a sample of posts and alerts on any drift.

**Cost of each approach:**

| Approach | Extra reads | Extra writes | Constraint |
|---|---|---|---|
| Lookup per event (today) | One per event | One per event to the dedupe table | 4x slower, table grows without limit |
| Watermark plus conditional patch | None | None; rejected writes are cheap | All of a post's events on one partition |
| Batch aggregation with watermark | None in the common case | One per post per batch | Rare fallback path to code and test |
| Comment-as-unit batch | None | The comment write you already need | Count and comments share a partition |
| Dedupe cache with a TTL | Batched, pipelined | Insert per event | Window must exceed worst-case redelivery |

**3. Key trade-offs**

- **Watermarks tie you to the key.** If you later re-key the stream, sequence numbers from different partitions can't be compared.
- **Batch aggregation trades latency for throughput.** The count updates once per batch, typically sub-second, which is fine for a comment badge.
- **Exactness costs storage.** The comment-as-unit approach is exact by construction, but only because the comment item exists.

**Where this stops working:** when one post's events can arrive on several partitions or from several producers without a shared sequence. A single watermark is then meaningless, and you need a bounded dedupe window (a cache of recent event IDs with a TTL, read in batches) or the comment-as-unit design.

**Edge cases and exceptions:**

- **The first event for a new post.** A conditional patch on a document that doesn't exist yet fails with 404. Create it with `lastSeq` at minus one on first sight (a 409 there is fine), then patch.
- **A full replay after a lost checkpoint store.** Rejected writes still cost request units, so per-event patches across a full retention replay can throttle the container. Batch aggregation makes it one rejected write per post per batch; throttle replays anyway.
- **Deletes.** With comment-as-unit, a delete that overtakes its create lets the later create count. Store a tombstone with the same `id` so the create gets 409.

#### Follow-up question and quick answer

> **Follow-up:** You migrate to a new event hub and sequence numbers restart at zero. What happens to the watermarks?
>
> **Quick answer:** Every new event looks like a duplicate and is dropped. Make the watermark a pair, (epoch, sequence), compare it in that order, and bump the epoch at cut-over from a known clean point.

> 🔗 **Go deeper:** [Where to store "already processed"](#messaging-delivery/h-where-to-store-already-processed) · [8. Kafka into a database: effectively-once, done properly](#messaging-delivery/h-8-kafka-into-a-database-effectively-once-done-properly) · [Q27. Live-stream gifts flood one streamer wallet](#perf-m01/h-q27-live-stream-gifts-flood-one-streamer-wallet)

### Q35. One-hour takedown across 14 read models

> **Scenario.** Under a new online-safety regime, a social network must remove flagged content from every surface within one hour. Removal events share queues with two million ordinary events a second, so they wait behind backlogs, and p99 propagation to 14 read models, search and the CDN is five hours. How do you design a priority lane and an enterprise propagation SLO across the owning teams, and how do you evidence compliance to the regulator?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** flagged content must vanish from every surface within an hour, but removal instructions queue behind millions of likes and views a second, so the worst cases take five hours. That means regulatory fines, and real harm while the content stays up.

**The everyday analogy:** a chain of chemists recalling a contaminated batch of cough syrup. Instead of waiting for every branch to clear its shelves, head office blocks the barcode at every till within minutes, and staff pull the stock at their own pace: hide first, delete second. Where the analogy breaks: the block works only because every till checks the same list; a cached page or partner feed that skips suppression is a till outside the chain.

#### Architectural answer

**1. Root cause / core challenge**

This is priority inversion. A removal event is rare and urgent, but it sits in FIFO queues behind millions of likes and views. By Little's law, waiting time is backlog divided by drain rate, so any backlog anywhere in 14 pipelines becomes removal latency. The p99 is set by the slowest of 16 surfaces, which means one lagging team breaks the whole promise.

The CDN adds a second clock. A cached object stays served until its TTL expires or a purge reaches every point of presence. Learn says a Front Door purge can take **up to 10 minutes** to propagate.

One-hour duties exist already. For example, the EU's terrorist content regulation, 2021/784, requires removal within one hour of a removal order. So design for a target well inside the hour, with evidence.

**Worked example:** illustrative, except the 16 surfaces.

- If each surface meets one hour for 99% of removals, independently, all 16 meet it together only 0.99 to the power of 16, about 85% of the time: one removal in seven misses somewhere.
- A pipeline with 1.8 billion events queued, draining 100,000 a second, makes a removal at the back wait 18,000 seconds: five hours.

**2. Production architectural fix**

1. **Hide first, delete second.** Build a suppression service: a replicated set of suppressed content IDs, written once per decision and read by every serving path (feed API, search API, profile, media token service). Each serving path filters suppressed IDs before returning results. A feed page of 50 items is one batched lookup, about a millisecond. Content disappears from every surface within seconds, even while read models still hold it. Physical deletion from the 14 read models follows asynchronously.
2. **Give removals their own lane.** A small, dedicated event hub (or topic) for visibility events, with its own consumer group and compute in every owning team. It never shares partitions or workers with bulk traffic, so its lag is near zero.
3. **Close the CDN gap.** Serve user media through short-lived signed URLs (minutes), and have the token service refuse suppressed IDs. Cap edge cache duration for user content with a rules-engine override. Purge the paths as well; with short TTLs, the purge is the backstop, not the critical path.
4. **Set one enterprise propagation SLO with tiers** (illustrative):

| Stage | p99 target |
|---|---|
| Decision to suppression on all serving paths | 2 minutes |
| CDN purge confirmed | 15 minutes |
| Physical removal from all read models and search | 30 minutes |

5. **Make every surface acknowledge.** Each owning team emits `RemovalApplied` (content ID, surface, region, timestamp) when done. A tracker joins acknowledgements to decisions and pages the owning team when any surface passes its target.
6. **Prove it continuously.** Every five minutes an independent prober posts canary content in each region, issues a takedown and checks all 16 surfaces. That produces a measured SLO even on quiet days.

```mermaid
flowchart LR
  T["Trust and safety decision"] --> S["Suppression service"]
  T --> L["Priority lane<br/>Event Hubs"]
  S --> R["Serving APIs filter<br/>feed, search, media"]
  L --> M["14 read-model owners<br/>physical removal"]
  L --> C["CDN purge<br/>short-lived URLs"]
  M --> A["Acknowledgement tracker"]
  C --> A
  R --> A
  A --> E["Immutable evidence log"]
  P["Canary prober"] --> A
```

**Evidence for the regulator:**

- **Takedown ledger.** Per order: received, decided, suppressed, and each surface's acknowledgement. Store it as append-only records in Blob Storage with a locked retention policy.
- **Monthly report.** p50, p99 and maximum per surface, every breach with its cause, and canary results.
- **On request.** The complete timeline for any single order within minutes.

**Governance:**

- **Trust and safety:** owns the policy and the decision.
- **Platform team:** owns the lane, the suppression service and the tracker, funded centrally as a compliance capability.
- **The 14 surface owners:** each signs the propagation contract. A new surface can't launch until it consumes the lane, filters through suppression and passes the canary.
- **The risk committee:** reviews the SLO quarterly.
- **Success:** zero breaches of one hour, and canary p99 inside target.

**3. Key trade-offs**

- **Serve-time filtering adds a lookup to every read.** Batching keeps it to about a millisecond, but it's on the hot path, so the suppression store needs its own SLO.
- **A second lane is more to run.** It's tiny next to the fines and trust at stake.
- **Short-lived media URLs reduce cache efficiency.** Separate the token from the content key so the bytes stay cacheable.

**Where this stops working:** copies outside your serving paths, such as partner feeds already delivered or user downloads. Filtering can't reach them; you need contractual takedown with partners and per-partner acknowledgements.

**Edge cases and exceptions:**

- **Re-uploads.** The same video under a new ID passes ID-based suppression. Match uploads against hashes of removed content, including perceptual hashes for media.
- **Reinstatement on appeal.** Restored content must reappear everywhere after read models deleted it. Keep a quarantined copy until the appeal window closes, and reinstate through the same lane with its own SLO.
- **Single-country orders.** Put the region in the suppression key and vary the CDN cache by region for that content, or you serve it where it's banned or remove it everywhere.

#### Follow-up question and quick answer

> **Follow-up:** The suppression service is down. Do the serving paths fail open or fail closed?
>
> **Quick answer:** Serve from a local copy of the suppression set refreshed every few seconds, so a short outage changes nothing. If the copy grows older than the SLO allows, fail closed for content flagged in the last hour and open for the rest, and alert.

> 🔗 **Go deeper:** [Deep dive 6 · Deletes, edits, privacy and blocks](#sd-case-news-feed/h-deep-dive-6-deletes-edits-privacy-and-blocks) · [Deep dive 9 · Priority queues, retries and the DLQ](#sd-case-news-feed/h-deep-dive-9-priority-queues-retries-and-the-dlq) · [Q32. Simultaneous replays starve live payment projections](#perf-m01/h-q32-simultaneous-replays-starve-live-payment-projections)

> **Mini-challenge:** *(Enterprise Architect)* A social group's shared event hub has 32 partitions. After a celebrity's post, one partition holds a backlog of 600,000 events: its projector drains 2,500 a second while 1,500 a second keep arriving (illustrative). A content-removal event joins the back of that partition, and the safety team must reach every read model within five minutes. The feed team wants 64 more projector instances; the data team wants to start a 30-day replay on the same hub tonight. What do you tell each team?

<details><summary>Answer</summary>

**To the feed team:** within a consumer group, one consumer owns a partition at a time, so instances beyond 32 sit idle and the hot partition drains no faster ([Q29](#perf-m01/h-q29-celebrity-post-stalls-one-projector-partition)). The removal waits behind 600,000 events at 2,500 a second: 240 seconds, four minutes, before it even reaches the read models. The backlog itself takes 10 minutes to clear, at a net 1,000 a second.

**To the data team:** a replay competes for the same brokers, egress and cache as live consumers ([Q32](#perf-m01/h-q32-simultaneous-replays-starve-live-payment-projections)). If it halves the drain to 1,250 a second, that is below the 1,500 arriving, so the backlog grows for good and the removal waits 600,000 ÷ 1,250 = 480 seconds, and rising.

**The fix:** removals get their own priority lane with dedicated consumers ([Q35](#perf-m01/h-q35-one-hour-takedown-across-14-read-models)); replays run from the lake copy under a quota; and likes on hot posts are keyed by post plus a shard, so one celebrity spreads across partitions.

</details>

## Polyglot persistence and data-store fit under load (Q36–Q43)

### Q36. Faceted search on the checkout database

> **Scenario.** A DIY retailer serves faceted catalogue search straight from Azure SQL, with `LIKE` predicates and 14 facet count queries per page. At 3,000 searches a second during a sale, the database runs at 95% CPU and checkout, on the same database, slows to two seconds. Do you move search to Azure AI Search fed by change tracking, add a read replica, or both, and how do you size freshness, indexing rate and the cost of a second store?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** product search runs on the same database that takes payments. During a sale, search eats nearly all its power, checkout slows to two seconds, and customers abandon their baskets.

**The everyday analogy:** a restaurant kitchen at Friday rush where the head chef must also answer every "what's vegetarian and gluten-free?" by walking the cold room. Mains go out late. A read replica hires a second chef to do the same walks; a search index is a printed menu with symbols, read by anyone. Where the analogy breaks: menus must be reprinted when dishes change, and a stale one still sends orders back, hence the freshness SLO and reconciliation.

#### Architectural answer

**1. Root cause / core challenge**

The database is doing a search engine's job badly. A leading-wildcard `LIKE '%drill%'` can't seek an index, so each search scans. Each page then runs 14 `GROUP BY` counts over the matching set. That's 3,000 searches plus 42,000 facet queries a second, all scans, on the same CPUs as checkout. At 95% CPU, queueing theory says waiting time explodes (it scales with ρ ÷ (1 − ρ)), so checkout's small, fast queries wait behind scans and reach two seconds.

A read replica would separate the workloads, which is good. But it doesn't make search cheaper. The replica needs the same compute to run the same scans, and it caps out the same way at the next sale.

**How to prove it:** Query Store's top queries by CPU will be the search and facet statements. Checkout statements will show their waits rising, not their CPU time.

**2. Production architectural fix**

Do both, in order: the replica is the tourniquet, search is the cure.

1. **This week: separate the workloads.** Point search at a readable secondary with `ApplicationIntent=ReadOnly`, where your tier offers one (check the current docs for your service tier). Cache facet counts for the 1,000 most common queries for 60 seconds. Checkout recovers at once.
2. **Move search to Azure AI Search.** An inverted index answers the text match, and one request returns all 14 facets via the `facets` parameter:

```json
// shape only - check the current docs
POST /indexes/products/docs/search?api-version=2026-10-01
{ "search": "cordless drill",
  "filter": "availability ne 'soldout'",
  "facets": ["brand,count:20", "voltage", "price,interval:50"],
  "top": 24, "select": "sku,name,price,rating" }
```

3. **Feed it by push, not by the indexer.** Learn says the Azure SQL indexer runs at most every **5 minutes**. Its integrated change-tracking policy also requires the table not to be clustered, which you won't do to checkout tables. Instead, publish product changes through an outbox or change data capture. An indexing worker pushes `mergeOrUpload` batches of up to **1,000 documents** (16 MB per request). Price changes reach search in seconds.
4. **Keep stock out of the index's critical path.** Index an availability state on transitions only. Overlay live availability for the 24 results at render time (see [Q30](#perf-m01/h-q30-stock-change-fans-out-to-11-read-models)).
5. **Size from a load test, not a table.** Learn doesn't publish queries per second per replica, because it varies with query shape.
   - **Replicas for query load.** If a test shows about 400 faceted queries a second per replica at p95 under 100 ms (illustrative), 3,000 at peak needs 8, so run 10 for headroom. Learn's limit is 12 replicas on S1 to S3.
   - **Partitions for storage and indexing throughput.**
   - **SLA.** Learn's SLA needs at least two replicas for queries and three for queries plus indexing.
6. **Size freshness and indexing rate.** On sale morning, 2 million price changes at 10 batches of 1,000 a second index in about 200 seconds (illustrative). Publish a freshness SLO (price p99 under 30 seconds) and measure event-to-searchable.

**The cost case:** compare (a) the Business Critical vCores needed to run scans at 3,000 a second with headroom, plus a replica, with (b) the search units in step 5 plus a small indexing worker. Express both as cost per 1,000 searches at peak. The second store usually wins at this scale, and it protects checkout revenue, which belongs on the same slide.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Replica only | Fast, no new skills | Same scans; cost scales linearly with searches |
| Search service | Facets in one call, sub-100 ms at scale | Second store, a sync pipeline, relevance tuning |
| Push pipeline | Seconds of freshness | You own retries, ordering and replays |

**Where this stops working:** with contract pricing per B2B customer. If every account sees a different price, filtering and faceting on price in the index needs a field per price list. Then you search on the index and price the 24 results at render time.

**Edge cases and exceptions:**

- **Out-of-order pushes.** Two workers updating one SKU can finish in the wrong order, and `mergeOrUpload` keeps whichever lands last. Key the relay by SKU so one worker owns each SKU.
- **Ghost products.** An outbox that emits only upserts never removes a delisted product. Emit explicit deletes and include them in the reconciliation.
- **Facet counts that drift.** Learn notes counts can be inaccurate when `count` is below the number of unique values, because each shard reports only its top N. Request more terms than you display, accepting a little latency.

#### Follow-up question and quick answer

> **Follow-up:** The push pipeline drops an update during the sale. How do you notice and heal?
>
> **Quick answer:** Run a reconciliation every 15 minutes that compares a hash of each product's indexed fields with the source for recently changed SKUs, and re-pushes mismatches. Do a full rebuild into a new index behind an alias weekly.

> 🔗 **Go deeper:** [Pushing changes from the outbox to the index](#sd-data-pipelines/h-pushing-changes-from-the-outbox-to-the-index) · [Q568. Catch-all search with twelve optional filters](#sa-m12/h-q568-catch-all-search-with-twelve-optional-filters)

### Q37. Fraud features spread across three stores

> **Scenario.** A card issuer's real-time fraud model needs 180 features per authorisation within a 25 ms scoring budget. Customer profile features live in Cosmos DB, 30-day aggregates in Azure SQL and velocity counters in Azure Managed Redis, and the fan-out puts p99.9 at 41 ms. Do you consolidate into one online feature store, precompute one feature vector per card, or parallelise and hedge the calls, and how do you keep features fresh?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** to judge a card payment, the fraud model needs 180 facts fetched from three databases, and waiting for the slowest pushes the worst cases to 41 ms against a 25 ms budget. Those authorisations either breach their deadline or get scored with less information.

**The everyday analogy:** a Formula 1 pit stop where the crew waits for three runners from three storerooms: tyres, fuel, a new wing. The stop lasts as long as the slowest runner. Precomputing the vector lays everything out on the pit lane before the car arrives. Where the analogy breaks: the crew knows which car is coming; fraud scoring must be ready for any card at any moment, so you pre-stage for every card and pay in freshness and memory.

#### Architectural answer

**1. Root cause / core challenge**

The tail is the product of three tails. If the three calls run in parallel, the request is fast only when **all three** are fast. For the combined call to meet a p99.9, each store must meet roughly its p99.97, because 0.999 to the power of one-third is about 0.99967. If any call runs in sequence, the latencies add as well.

41 ms against a 25 ms budget usually means both: a partly sequential path (profile first, because it yields the keys for the rest) and at least one slow store. Here that's the 30-day aggregates computed by a query at authorisation time.

**How to prove it:** a distributed trace per authorisation with one span per store. Compute the critical path for the slowest 0.1%. You'll typically find the SQL aggregate span and the sequential hop.

**2. Production architectural fix**

Split the features by how fast they change, then fetch each class the cheap way.

| Class | Example features | Changes | Serve from |
|---|---|---|---|
| Profile | Card age, home country, limits | Days | Precomputed vector |
| Aggregates | 30-day spend by merchant category | Hours to minutes | Precomputed vector, streamed updates |
| Velocity | Transactions in last 1 or 10 minutes | Every authorisation | Counters beside the vector |

1. **Precompute one feature vector per card.** Pack the roughly 170 slow-changing features into one compact binary value keyed by card token in Azure Managed Redis. That's one `GET` instead of a Cosmos DB read plus a SQL query.
2. **Co-locate velocity counters.** Keep the counters in the same cache under the same hash tag, for example `{card123}:vec` and `{card123}:vel`. One pipelined round trip then fetches both, and the cluster keeps them in one slot.
3. **Keep features fresh by streaming, with batch correction.**
   - Profile changes flow through change data capture within minutes.
   - Aggregates update incrementally from the authorisation stream within seconds; a nightly batch recomputes them from the ledger and overwrites any drift.
   - Velocity counters update after each authorisation decision.
   - Learn's managed feature store can materialise to an online store on Redis, which keeps training and serving features defined once. Check whether its schedule meets your aggregate freshness.
4. **Budget the 25 ms explicitly** (illustrative):

| Step | p99.9 |
|---|---|
| Network in and out | 3 ms |
| Feature fetch, one pipelined call | 4 ms |
| Model | 10 ms |
| Rules and decision | 3 ms |
| Headroom | 5 ms |

5. **Hedge the one remaining call.** If the fetch hasn't returned at its p95, send the same request to a second copy, such as a cache in another zone, and take the first answer. This costs a few per cent extra load and trims the tail. Check whether your tier allows reads from replicas.
6. **Degrade, never stall.** Give the fetch a hard 8 ms timeout. On a miss, score with population defaults plus stricter rules, and flag the decision for review. Never let feature latency hold the authorisation.

**3. Key trade-offs**

| Option | p99.9 effect | Cost |
|---|---|---|
| Parallelise and hedge three stores | Better, still three tails | Least change; extra load from hedges |
| One online feature store | One tail | Migration; freshness depends on materialisation |
| Precomputed vector plus counters | One round trip | Streaming pipeline and nightly correction to own |

The precomputed vector wins because it removes fan-out instead of managing it.

**Where this stops working:** when the model adds features about other entities, such as the device, the merchant or shared-device graphs. Each entity adds a key and the fan-out returns. Precompute per entity, co-locate where you can, and keep the number of lookups per authorisation fixed and small.

**Edge cases and exceptions:**

- **Brand-new cards and tokens.** A card issued minutes ago has no vector. That miss is expected: score with cohort defaults plus "new card" features, and keep it out of the stale-vector alert.
- **Simultaneous authorisations.** In card-testing attacks, two authorisations can read the counter before either updates it, and both see "first in a minute". Increment atomically on arrival and score with the returned value.
- **Training–serving skew.** Streamed aggregates and the nightly batch disagree at the edges (late transactions, reversals). Log the served vector with each decision and train on those logs.

#### Follow-up question and quick answer

> **Follow-up:** A card's vector is 20 minutes stale after a streaming outage. Is the decision still safe?
>
> **Quick answer:** Velocity counters are still current, and they catch most fast-moving fraud. Track the vector's age as a feature, so the model and rules can weigh staleness. Alert when the share of stale vectors passes a threshold.

> 🔗 **Go deeper:** [Hedged requests: taming tail latency](#sd-resilience/h-hedged-requests-taming-tail-latency) · [Q72. Hedging search requests against a 900 ms tail](#perf-m02/h-q72-hedging-search-requests-against-a-900-ms-tail) · [Q192. Eighty-shard fan-out turns p99 into p50](#perf-m04/h-q192-eighty-shard-fan-out-turns-p99-into-p50)

### Q38. Recursive SQL for people-you-may-know times out

> **Scenario.** A professional social network computes "people you may know" with a recursive SQL query over three billion connection edges on its primary database. At two hops the query averages 800 ms; at three hops it times out, and it drags down profile writes. Compare a graph database, a candidate table precomputed by a batch pipeline, and sampled traversal, on latency, freshness and cost, and say which belongs on the request path.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** "people you may know" is computed live by walking billions of connections on the main database. Two steps takes almost a second, three fails, and members updating their profiles feel the slowdown too.

**The everyday analogy:** a railway enquiry desk where every "where can I get with one change?" sends the clerk through the national timetable by hand while the ticket queue grows. Print "connections from here" leaflets overnight, and update one the moment a new service starts. Where the analogy breaks: timetables change rarely and for everyone; a social graph changes constantly and per person, so overnight leaflets are stalest for the most active members.

#### Architectural answer

**1. Root cause / core challenge**

Traversal cost grows as degree to the power of hops. With an illustrative average of 150 connections, two hops touch about 22,500 edges (150 × 150) and three hops about 3.4 million. Degree is skewed, too. One "super-connector" with 30,000 connections in the first hop adds 30,000 rows by itself, so the slowest users are far worse than the average.

On the primary, each recursive step is a join of random index seeks. The intermediate sets spill to `tempdb` or work memory, and the pages they pull in push hot profile pages out of the buffer pool. Profile writes slow down because they now miss cache and compete for I/O. This isn't lock contention.

The real issue is placement: a batch-shaped computation runs on the request path, on the system of record.

**How to prove it:** compare the actual rows per recursion level in the query plan with the user's degree. Plot buffer cache hit ratio and page reads against query volume. Profile write latency tracks them.

**2. Production architectural fix**

1. **Today:** take the query off the primary. Serve the last good result from a cache. If you must compute live, do it on a replica with a statement timeout and a two-hop limit.
2. **Compare the three options:**

| Option | Request latency | Freshness | Cost |
|---|---|---|---|
| Graph database | Tens of ms at two hops; three hops still explodes on super-nodes | Seconds behind the source via change data | A second store, sync pipeline and new skills |
| Precomputed candidates (batch) | One point read, a few ms | Hours to a day | A large daily job, cheap to serve |
| Sampled traversal (random walks) | Bounded, tens of ms | Live | An in-memory adjacency service |

   - **Graph database.** Adjacency is cheap to walk, and Learn describes Cosmos DB for Apache Gremlin as able to store billions of vertices and edges. But it doesn't change the maths: you still enumerate friends of friends and count mutual connections, and super-nodes still dominate.
   - **Precomputed candidates.** A Spark job joins the edge list with itself, caps each user's fan-in to avoid skew, scores candidates on mutual connections, shared employers and schools, and keeps the top 500 per user. It writes one document per user to a key-value store.
   - **Sampled traversal.** Run a few thousand random-walk steps with restarts from the user, and rank the nodes visited most. The work is bounded whatever the degree, and the result is approximate but fresh. Three billion edges at 8 to 16 bytes each is 24 to 48 GB of adjacency, which fits in a sharded in-memory service.

3. **Put a precomputed read plus a real-time delta on the request path.**
   - The page reads the user's candidate document: one point read.
   - When the user adds a connection, an event triggers a small job. It takes the new connection's own connections (one hop, bounded by degree) and merges them into the candidate document within seconds. This covers "I just connected and expect suggestions to change".
   - For new users with no batch result, run a sampled walk asynchronously on first visit and cache it. Show generic suggestions until it's ready.
4. **Keep the graph database off the request path** unless you already run one. If you do, it's a good engine for the delta job.
5. **Guardrails.**
   - Ban recursive CTEs against the edge table on the primary, checked in code review and by a Query Store alert.
   - Track candidate age and acceptance rate per cohort.

**3. Key trade-offs**

- **Batch freshness.** Daily candidates miss yesterday's changes; the delta covers the user's own actions, not their friends'.
- **Sampling is approximate.** Rankings vary slightly between runs, which users rarely notice and A/B tests can measure.
- **The batch job is big.** A self-join of three billion edges is the costliest piece. Run it incrementally where possible, recomputing only users whose neighbourhood changed.

**Where this stops working:** when ranking needs signals beyond two hops, such as similar careers in other companies. Neighbourhood counting runs out; train graph embeddings offline and serve candidates through approximate nearest-neighbour search instead.

**Edge cases and exceptions:**

- **Blocks and privacy changes.** Yesterday's batch can suggest someone blocked this morning. Filter candidates at read time against blocks, visibility, existing connections and pending invites; never trust the batch for safety rules.
- **Super-connectors dominate.** A recruiter with 30,000 connections is a mutual friend of everyone. Down-weight each intermediary by degree, for example Adamic-Adar (one over the log of degree).
- **A walk with nowhere to go.** With two inactive connections, a random walk keeps restarting on the same few nodes. Detect low coverage and fall back to same-employer or same-school suggestions.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add the third hop to the batch job?
>
> **Quick answer:** Three hops is about 150 times the work of two for an average user, and super-nodes make it worse. The extra recall rarely pays. Sampled walks reach three-hop neighbours with bounded work, so use them for the long tail.

> 🔗 **Go deeper:** [Part C: batch versus stream processing](#sd-data-pipelines/h-part-c-batch-versus-stream-processing) · [The four Spark killers](#de-cheatsheet/h-the-four-spark-killers)

### Q39. Audit records eat a third of Hyperscale

> **Scenario.** A shared API platform serving retail, banking and media clients writes a 6 KB audit record for every request into its Azure SQL Hyperscale transactional database: 4,000 rows a second at peak, about 9 TB a month. Index maintenance and log generation for audit now take 35% of the database's capacity, and audit queries compete with business transactions. Where should audit data live instead, and how do you keep it tamper-evident and queryable within minutes?

**Level:** Solution Architect · **Domain:** Cross-industry

**In plain English:** every API call writes a detailed audit record into the main transactional database: 9 TB a month of write-only data using a third of its capacity. Business transactions slow down, and the database heads for its size ceiling in about a year.

**The everyday analogy:** a library whose issue desk files a photocopy of every loan slip on the reading-room shelves. Each copy takes a librarian from the desk, pushes books off the shelves, and fills the room within a year. Slips belong in a sealed archive store, with one line in the desk register. Where the analogy breaks: a seal proves nothing until someone checks it, and it can't show a slip never arrived; the digest-chain job and count comparisons are those checks.

#### Architectural answer

**1. Root cause / core challenge**

Start with the arithmetic. 4,000 rows × 6 KB is about **24 MB a second** of row data at peak, before index and log overhead. Learn lists Hyperscale's maximum log rate as 100 MiB/s on standard-series and 150 MiB/s on premium-series, so audit alone takes a large slice of the log budget every peak, which fits the 35% the team measured. 9 TB a month averages about 3.5 MB a second, or roughly 580 audit rows a second, so peaks run about seven times the average. Plan capacity for the peak and storage for the average.

Either way, audit is the wrong shape for this database:

- **It's write-only, append-only and time-ordered.** Every row pays for log generation, index maintenance and page splits, and log rate is the resource the business transactions need most.
- **It grows without limit.** Learn's Hyperscale maximum data size is 128 TB. At 9 TB a month, audit alone reaches it in about 14 months.
- **Its queries are scans.** They compete for the same buffer pool as checkout and payments.

**How to prove it:** split log generation by table, and compare the audit table's share of log bytes and page writes with its share of business value.

**2. Production architectural fix**

1. **Emit audit as a stream.** The API layer publishes each audit record to Event Hubs, keyed by client, with the request ID as the event ID. A small local buffer absorbs short broker blips. Size from a load test: Learn's example gives about 5 to 10 MB/s of ingress per Premium processing unit, so the 24 MB/s peak needs only a few Premium processing units, with headroom confirmed by the load test.
2. **Keep a transactional stub where the contract needs it.** Banking clients may require the audit fact to commit with the business change. Write a small stub (request ID, actor, action, hash of the full record) in the same transaction, in a ledger table, and send the 6 KB body to the stream. The database keeps under 100 bytes per request instead of 6 KB.
3. **Make it queryable within minutes.** Ingest from Event Hubs into Azure Data Explorer, or a Fabric Eventhouse, which uses the same engine.
   - Use queued ingestion. Learn recommends it above about 4 GB an hour per table, and a 24 MB/s peak is about 86 GB an hour.
   - Lower the batching window from the 5-minute default to Learn's low-latency setting of 20 to 30 seconds, so records are queryable within about a minute.
   - Keep 30 to 90 days in hot cache and the rest in retention.
4. **Make it tamper-evident.**
   - Capture the same stream to a storage container with a **locked** time-based retention policy. Learn says locked WORM was assessed for SEC 17a-4(f), CFTC and FINRA rules.
   - For each captured file, compute a digest and chain it to the previous one. Record the digests in an Azure SQL **ledger** table; Learn says automatic digest storage writes the database digest every 30 seconds to immutable storage or Azure Confidential Ledger.
   - A daily job recomputes the chain from the files and fails loudly on any gap.
5. **Migrate.** Flag new writes to the stream, run both paths for two weeks and compare counts per client per hour. Export history to the lake, then switch out and drop old partitions of the audit table.

```mermaid
flowchart LR
  A["API platform"] --> E["Event Hubs"]
  A --> Q["Azure SQL Database<br/>ledger stub"]
  E --> K["Azure Data Explorer<br/>query in about a minute"]
  E --> W["Storage Account<br/>locked WORM"]
  W --> D["Digest chain job"]
  D --> Q
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Stream plus analytics store | Frees log rate and storage; fast scans | Two more services; eventual, not transactional |
| Ledger stub | Transactional proof where contracts need it | Small writes stay in the database |
| WORM plus digest chain | Tamper evidence an auditor can verify | Deleting under privacy law needs crypto-shredding |
| 20 to 30 second batching | Minutes become about one | More ingestion overhead than the default |

**Where this stops working:** when a client needs sub-second audit search, such as a live security console. Then use streaming ingestion on a smaller table for that client only, within Learn's size guidance, or serve that view from the stream directly.

**Edge cases and exceptions:**

- **The stream is down, the API isn't.** If Event Hubs is unreachable past the local buffer, you block requests or lose audit. Decide per client: banking may require fail-closed; media may accept a disk spill replayed later with the original request IDs.
- **Duplicates on replay.** Retries can send a record twice and ingestion won't always dedupe it. Query with "one per request ID", and compare distinct request IDs during migration.
- **Clock skew across API nodes.** Records from different hosts arrive out of time order. Store both producer time and enqueued time, and query a slightly wider window than asked.

#### Follow-up question and quick answer

> **Follow-up:** A media client invokes erasure rights for a user whose records sit in locked WORM storage. What do you do?
>
> **Quick answer:** Encrypt personal fields per data subject before they reach the stream, and keep the keys outside the WORM store. Erasure deletes the key, so the records stay intact and verifiable but the personal data is unreadable. Agree this design with each client's data protection officer up front.

> 🔗 **Go deeper:** [Q599. Ledger tables for prize-payout integrity](#sa-m12/h-q599-ledger-tables-for-prize-payout-integrity) · [Q698. Barcode search scans two billion audit events](#sa-m14/h-q698-barcode-search-scans-two-billion-audit-events) · [Capturing everything to the lake](#sd-data-pipelines/h-capturing-everything-to-the-lake)

### Q40. Fourteen database engines and too few experts

> **Scenario.** A universal bank runs 2,300 database instances on 14 engines across its own data centres and two clouds, and its DBA teams cannot tune them all. Three of last year's five payment-latency incidents were in engines that only one engineer understood. How do you set an approved-engine catalogue with performance patterns and an exception process, decide which workloads move first, and model the cost and latency return of consolidation?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank runs fourteen kinds of database, and for several of them only one person knows how to find out why they've gone slow. When that person is asleep or on leave, a payment outage lasts as long as it takes to reach them. Customers see failed card payments; the bank sees breach minutes and a regulator asking questions.

**The everyday analogy:** picture a village garage that services fourteen makes of car, where only one mechanic understands the old diesel. When it breaks down on a Saturday, it sits in the yard until he's back from his cousin's wedding. The catalogue is the garage deciding which makes it will service, and the pattern pack is the workshop manual on the wall for each one. Where the analogy breaks: a customer can buy a new car and drive it away, but you migrate a database while it is still carrying payments.

#### Architectural answer

**1. Root cause / core challenge**

The scarce resource is not compute. It is **diagnostic expertise per engine**. A latency incident is solved by someone who can read that engine's waits, locks, vacuum or redo behaviour quickly. With 14 engines, that knowledge is spread so thin that some engines have a bus factor of one. Three of five payment incidents landing there is the signature: time to diagnose, not time to fix, set the outage length.

Estates like this are usually long-tailed: three or four engines hold most instances, while the other ten carry risk out of proportion to their size.

**How to prove it:**

- Build an inventory from Azure Resource Graph, the other cloud's asset inventory and the on-premises CMDB.
- Join it to 24 months of incident records. For each engine, compute instance count, payment-critical instance count, incidents, median time to diagnose, and the number of engineers who closed an incident on it.
- The **time to diagnose by engine** chart, next to the **engineers per engine** count, is the board slide.

**Worked example:** suppose (illustrative) four engines hold 2,000 of the 2,300 instances, the other ten hold 300, and the three one-expert engines sit in that tail. Last year's five payment incidents then split two and three:

- Big four: 2 incidents ÷ 2,000 instances = 1 per 1,000 instances.
- Long tail: 3 incidents ÷ 300 instances = 10 per 1,000 instances.

Per instance, the tail is about ten times riskier while holding about 13% of the estate.

**2. Production architectural fix**

1. **Contain the risk now.** For every payment-path engine with a bus factor below three: pair a second and third engineer, write the top-ten wait and lock runbooks, put its metrics into the bank's standard observability stack, and buy or renew vendor support with a named escalation.
2. **Publish the approved-engine catalogue,** owned by the data platform design authority:

| Tier | Meaning | Example placement |
|---|---|---|
| Strategic | Default for new work; platform-run | Azure SQL / SQL Managed Instance, PostgreSQL flexible server, Cosmos DB, a managed cache |
| Contained | Runs today; no new workloads | Older commercial engines, self-run NoSQL |
| Retire | Funded exit date | Engines with no vendor support or one expert |

3. **Ship a performance pattern pack with every strategic engine,** so a team adopting it inherits expertise rather than reinventing it: reference configuration, connection-pool sizing rules, partitioning and replica guidance, a standard dashboard (waits, log rate, replica lag, p99 by query), a load-test harness, known limits, and a p99 SLO template. That pack is what makes four engines tunable by a central team of the same size.
4. **Run an exception process with teeth.** A team may use a non-strategic engine if it shows a measured p99 or cost gap that a strategic engine cannot close, names at least three engineers, funds support, emits the standard telemetry, and has an exit review date. The design authority approves; exceptions are re-reviewed yearly.
5. **Rank the moves.** Score each workload on payment criticality, incident history, bus factor, licence and support cost, and migration effort. Move first where risk is high and effort is moderate. Where effort is very high, for example a core ledger on a mainframe engine, choose "contain" now and plan the exit in the modernisation roadmap.
6. **Model the return** per migrated workload, using illustrative inputs:
   - **Cost side:** migration engineering, dual running, retraining.
   - **Return side:** licence and support removed, DBA toil per instance (hours per month), and incident cost, which is breach minutes on the payment path multiplied by the business cost per minute.
   - **Latency side:** p99 before and after, measured in a load test at peak shape, giving **cost per p99 millisecond saved**. Many consolidations pay back in risk and toil, not raw speed; say so.

**Who decides and how you measure:** the CIO or CTO sponsors; the design authority, chaired by the chief data architect, owns the catalogue; product lines fund their own moves. Track strategic-engine share of payment-critical instances, minimum bus factor on payment engines, median time to diagnose database incidents, and percentage of instances on standard telemetry.

**3. Key trade-offs**

- **Fewer engines** concentrate skills, but also concentrate risk: one engine bug or bad patch can hit many services at once. Stagger patch rings and keep two strategic relational engines, not one.
- **Migration work is real and visible; the risk it removes is invisible** until an incident. Present it as risk reduction priced in breach minutes.
- **Specialised needs** such as time-series, graph or in-memory trading stores may still justify an exception.

**Where this stops working:** when a workload's p99 depends on a specialised engine's internals (for example a microsecond-scale in-memory store for pricing) and no strategic engine can meet it in a load test. Then a funded, well-staffed exception wins over consolidation.

**Edge cases and exceptions:**

- **Versions are engines too.** Two major versions of the same engine can differ in planner, vacuum or redo behaviour, so "four strategic engines" may really be nine. Put version floors in the catalogue and count version families when you measure bus factor.
- **Packaged software brings its own database.** A vendor core banking or trading package may ship an embedded engine you cannot move. Classify it as contained by contract: demand vendor telemetry and a named escalation, and keep it out of the migration ranking.

#### Follow-up question and quick answer

> **Follow-up:** A product team wants a 15th engine for vector search next quarter. What do you say?
>
> **Quick answer:** Run a two-week proof against the strategic engines' vector capabilities at the team's real recall and p99 targets. If one meets them, it goes there. If not, approve a time-boxed exception with three named owners, standard telemetry and a review date, so the catalogue grows by decision, not by drift.

> 🔗 **Go deeper:** [The tech radar: choices you can see](#ea-tech-strategy/h-the-tech-radar-choices-you-can-see) · [Architecture review boards: unblock, don't gatekeep](#ea-adr-rfc/h-architecture-review-boards-unblock-don-t-gatekeep) · [FinOps and cloud economics](#ea-cheatsheet/h-finops-and-cloud-economics)

### Q41. Dual writes to four stores in one handler

> **Scenario.** A marketplace group's order service writes to Azure SQL, Cosmos DB, Azure AI Search and Redis inside one request handler. Order-creation p99 is 650 ms, and 0.2% of orders are missing from at least one store after partial failures. With 30 teams now copying the pattern, how do you set an enterprise standard for propagating writes, through an outbox, change data capture or the change feed, and what does each impose on write latency, consistency and cost?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** when a customer places an order, the code tries to save it in four places, one after another. That makes checkout slow, and when one save fails the order is missing from that place, and search, the cache or reporting never sees it. Two in every thousand orders turn into support tickets or lost sales.

**The everyday analogy:** a wedding host changes the venue and rings four relatives in turn from the same phone. Each call adds minutes, and if the line drops on the third, an aunt turns up at the old hall. The outbox is writing the change once in the family register, then giving a cousin one job: tell everyone, and keep calling until each says "got it". Where the analogy breaks: a relative told twice may get confused, but a projector that upserts by order version shrugs off duplicates.

#### Architectural answer

**1. Root cause / core challenge**

Four writes in one handler give you the **sum of four latencies and the product of four failure rates**, with no transaction across them.

- **Latency.** Sequential writes add up, and tails add up worse: each store's slow moments now land on the order path. A 650 ms p99 is what four stores' p99s, plus retries, look like stacked.
- **Correctness.** If each write succeeds 99.95% of the time (illustrative), the chance that at least one of four fails is 1 − 0.9995⁴, which is about 0.2%. That matches the missing orders exactly. A retry after a partial failure can also create duplicates in the stores that did succeed.
- **Spread.** Thirty teams copying the pattern turn one bug into an enterprise-wide data-quality problem.

**How to prove it:** distributed traces of order creation show four sequential dependency spans. A nightly reconciliation query (order IDs in SQL but not in Cosmos DB, Search or Redis) gives the true miss rate per store.

**2. Production architectural fix**

1. **Name one system of record.** For orders, Azure SQL. The handler commits the order **and an outbox row in the same transaction**, then returns. Every other store is a projection.
2. **Relay the outbox** to Event Hubs or Service Bus. Projectors update Cosmos DB, AI Search and Redis, each idempotently (upsert by order ID with a version check), so redelivery is harmless.
3. **Pick the feed by source, as an enterprise standard:**

| Mechanism | Use when | Write-path cost | Consistency | Run cost |
|---|---|---|---|---|
| Transactional outbox | Relational system of record; you want domain events with a designed schema | One extra insert in the same transaction, a few ms | Projections lag by the relay interval, typically sub-second to seconds | Relay compute, broker, outbox clean-up |
| Change data capture | You cannot change the writer, or need table-level replication | None on the request path; log reading adds load on the source | Consumers see table rows, coupled to the schema | CDC tooling and its source load |
| Cosmos DB change feed | Cosmos DB is the system of record | None | Latest version mode omits deletes; all versions and deletes mode needs continuous backup | Feed-reading RU and compute |

   On Azure SQL, change event streaming to Event Hubs is still in preview; check the current docs before standardising on it.
4. **Treat search as push, not pull.** The AI Search Azure SQL indexer can run at most every five minutes. For order lookups that must appear in seconds, the projector pushes documents through the indexing API.
5. **Keep read-your-writes where users notice.** The confirmation page reads from SQL, or from a projection carrying the order version, never from a projection that may lag.
6. **Make the standard enforceable:**
   - A shared relay library or platform component, so teams don't build their own.
   - A design-review question: "does any handler write to more than one store?"
   - A propagation-lag SLO per projection (illustrative: Redis under 1 s, search under 5 s at p99), on a shared dashboard.
   - A daily reconciliation job per projection that alerts on any gap.

```mermaid
flowchart LR
  API["Order API"] -->|"one transaction"| SQL["Azure SQL Database<br/>orders plus outbox"]
  SQL --> RLY["Outbox relay"]
  RLY --> EH["Event Hubs"]
  EH --> P1["Projector: Cosmos DB view"]
  EH --> P2["Projector: search push"]
  EH --> P3["Projector: cache refresh"]
  P1 --> CDB["Azure Cosmos DB"]
  P2 --> SRCH["Azure AI Search"]
  P3 --> RDS["Azure Managed Redis"]
  REC["Nightly reconciliation"] -.-> SQL
  REC -.-> CDB
```

**Expected effect:** order-creation p99 falls to roughly the SQL write plus the outbox insert (illustrative: tens of ms), and "missing in one store" becomes "late in one store, then repaired by replay".

**3. Key trade-offs**

- **Eventual consistency** for projections: search can show an order a second or two late. Publish that as part of the contract.
- **Double write volume on SQL** (order plus outbox row), more log and more clean-up work.
- **CDC** avoids code changes but leaks table schemas to consumers; every column rename becomes a cross-team change.
- **More moving parts:** relay, broker, projectors and lag dashboards, run by a platform team.

**Where this stops working:** when the decision itself needs another store in the same transaction, for example reserving stock held elsewhere. Then move that data into the system of record's transaction, or run a saga with compensations; propagation cannot give atomicity.

**Edge cases and exceptions:**

- **Commit order is not ID order.** A relay that polls "outbox rows with an ID above the last one I sent" can skip a row: a slow transaction takes ID 101, a fast one commits 102 first, and the relay moves past 101 for good. Re-scan a trailing window, or mark rows as sent.
- **Deletes need events too.** A projector that only upserts never removes a cancelled or erased order. Publish explicit delete events, and make the reconciliation check both directions: missing from a projection, and still in a projection but gone from SQL.

#### Follow-up question and quick answer

> **Follow-up:** Why not wrap the four writes in a distributed transaction?
>
> **Quick answer:** These services share no common two-phase-commit coordinator, and even where one exists, holding locks across four stores raises p99 and makes every store's outage an order outage. The outbox gives one local commit and repairable propagation instead.

> 🔗 **Go deeper:** [The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) · [Change data capture options on Azure](#messaging-outbox/h-change-data-capture-options-on-azure) · [Pushing changes from the outbox to the index](#sd-data-pipelines/h-pushing-changes-from-the-outbox-to-the-index)

### Q42. Moving 1,400 Cassandra nodes to Azure

> **Scenario.** A social platform runs 1,400 self-managed Cassandra nodes in its own data centres for messages and timelines, at four million writes a second. For the move to Azure, one camp wants Azure Managed Instance for Apache Cassandra, another Azure Cosmos DB for Apache Cassandra, and a third a redesign on Cosmos DB for NoSQL. How do you compare them on peak p99, throughput cost, migration risk and team skills, and what proof of concept settles it?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the platform has to move the database holding every message and timeline into the cloud, without users noticing slower feeds. The wrong pick means either years of rework or a cloud bill and latency nobody planned for.

**The everyday analogy:** you're moving house. Hire movers and take all your own furniture (Managed Instance). Rent a furnished flat laid out like your old one, with a strict rule on how much each room may hold (Cosmos DB for Apache Cassandra). Or build a new house to a new plan (Cosmos DB for NoSQL). Where the analogy breaks: an overfull room in a flat just feels cramped, but an overfull Cosmos DB partition refuses the next write outright.

#### Architectural answer

**1. Root cause / core challenge**

The three camps are not choosing a product. They are choosing **how much to change at once**: the operator, the storage engine, or the data model.

- **Managed Instance for Apache Cassandra** runs real open-source Cassandra (Learn says up to version 5.0) on VM scale sets, priced per instance with no licence fee. Same engine, same tunable consistency, same compaction and repair behaviour. Your team's Cassandra skills stay relevant, and so do your p99 problems.
- **Cosmos DB for Apache Cassandra** is a wire-compatible layer over Cosmos DB. Learn's comparison says it suits workloads whose data is fairly uniform across partition keys and where a read consistency of ONE or ALL is enough. You pay in request units; hot partitions now **throttle** (a physical partition serves at most 10,000 RU/s) instead of slowing down.
- **Cosmos DB for NoSQL** is a rewrite: new model, new SDK, new access patterns. It has the most upside and the most risk.

At four million writes a second, the deciding numbers are the **skew** of messages and timelines (celebrity timelines, huge group chats), the consistency levels in use, and cost per million operations at peak.

**How to prove it:** from today's cluster, extract per-table write and read rates, partition-size histograms (the top 0.01% of partitions), the consistency levels each query uses, and current p99 and p99.9 per operation.

**Worked example:** 4,000,000 writes a second over 1,400 nodes is about 2,860 writes a second per node on average. If a message write cost 6 RU (illustrative; measure your own item size and indexing), one physical partition's 10,000 RU/s caps it at about 1,670 writes a second. A celebrity timeline or busy group chat that needs more than that on one partition key throttles, however much throughput the account holds.

**2. Production architectural fix**

1. **Set the decision criteria before the proof of concept,** so nobody grades their own homework:

| Criterion | Managed Instance | Cosmos DB for Cassandra | Cosmos DB for NoSQL |
|---|---|---|---|
| Peak p99 risk | Compaction, GC and repair spikes, as today | Throttling on hot partitions | Same, plus new-model unknowns |
| Throughput cost model | Nodes and disks; you size for peak | RU/s per region; autoscale possible | RU/s per region |
| Consistency | Full Cassandra tunable set | Mapped levels | Cosmos levels |
| Migration risk | Lowest: same engine | Medium: driver-compatible, behaviour differs | Highest: rewrite |
| Team skills | Reuses Cassandra skills | Needs RU capacity modelling | Needs new skills and code |

2. **Build the proof of concept on real shape, not averages:**
   - Mirror 1–2% of production writes plus a recorded read mix, with the real hot-key distribution.
   - Run at 1x and 3x per-node (or per-partition) load for at least 24 hours, so compaction and repair cycles are inside the window.
   - Measure p99 and p99.9 per operation, throttling rate, and **cost per million writes at peak**, all at the same consistency.
   - Inject failures: node loss, zone loss and region loss, and measure the p99 during each.
3. **Rehearse the migration on one keyspace.** Learn documents a dual-write proxy plus Spark bulk copy for both targets, and now recommends the dual-write proxy over the older hybrid-ring approach for Managed Instance. Measure the proxy's effect on source latency and how long the backfill takes per terabyte.
4. **Decide by workload, not for the whole estate.** A likely outcome: messages and timelines move to Managed Instance first (same engine, lowest risk at this scale), while new features are built on Cosmos DB for NoSQL. Cosmos DB for Cassandra wins only for tables that are uniform and happy with ONE or ALL.
5. **Guardrails after the move:** per-table p99 SLOs, partition-size alerts, and a capacity model tied to writes per node or RU per write.

**Who decides:** the CTO, on a recommendation from the platform architecture board, with the messaging product owners and SRE leads as voting members. Success is p99 at or better than today at peak, cost per million operations within an agreed band, and zero data loss during cut-over.

**3. Key trade-offs**

- **Managed Instance** removes patching and node replacement but keeps tuning work: you still own compaction strategy and data modelling.
- **Cosmos DB options** remove server tuning but bring hard per-partition limits; a 50,000-member group chat on one partition key throttles.
- **The rewrite** can fix bad models (unbounded partitions, tombstone-heavy deletes) but doubles the migration timeline.

**Where this stops working:** if the team cannot staff Cassandra expertise at this scale even with managed operations, the "lowest-risk" engine becomes the highest-risk one. Then the redesign on Cosmos DB for NoSQL wins, phased one feature at a time.

**Edge cases and exceptions:**

- **A 1–2% mirror hides hot keys.** Sampling writes spreads a celebrity partition's load thinly, so a key that throttles at full scale looks healthy in the proof. Replay the hottest keys at their full per-key rate, and sample only the long tail.
- **Backfill timestamps decide who wins.** Cassandra resolves conflicts by write timestamp. A bulk copy that writes rows with the current time can overwrite newer data the dual-write proxy already wrote, and dropping TTLs resurrects expired messages. Copy each cell with its original write time and remaining TTL.

#### Follow-up question and quick answer

> **Follow-up:** The Cosmos DB camp says its RU bill is predictable and the node bill isn't. Is that true?
>
> **Quick answer:** RU/s is predictable per operation, but you provision it in every region, and indexing and item size change the RU per write. Nodes are predictable per node, but you buy headroom for compaction and failures. Compare cost per million operations at the same p99 and consistency, measured in the proof of concept.

> 🔗 **Go deeper:** [Partition keys, hot partitions and hierarchical keys](#sa-m14/h-partition-keys-hot-partitions-and-hierarchical-keys-q651-q659) · [Q664. Per-partition autoscale cannot borrow RU/s](#sa-m14/h-q664-per-partition-autoscale-cannot-borrow-ru-s)

### Q43. Analytics reads breach transactional latency

> **Scenario.** Across a conglomerate's banking, retail and media divisions, 40% of transactional database load now comes from reports, data-science extracts and analytics APIs, and four divisions trace peak-hour latency breaches to them. How do you set an enterprise rule for isolating analytical reads from transactional stores, through replicas, mirroring into an analytics platform or change-data streams, and how do you charge for and govern it?

**Level:** Enterprise Architect · **Domain:** Cross-industry

**In plain English:** people running reports and data-science jobs query the same databases that take payments and orders. At the busiest hour, those big queries hog the machine, so checkouts and payments slow down or time out. Customers wait, and four divisions have broken their latency promises.

**The everyday analogy:** a restaurant kitchen at Friday rush, and the accountant walks in to count every jar in the pantry. Every plate leaves a little later, though no recipe changed. A replica is a photo of the pantry he counts from in the back office; mirroring is a full copy of the stockroom in another building. Where the analogy breaks: you can't copy a pantry in seconds, but data copies continuously, so the real question is how far behind the copy may be.

#### Architectural answer

**1. Root cause / core challenge**

Analytical queries and transactions want opposite things from the same engine. A report scans millions of rows, fills the buffer pool with cold pages, spills to temp storage and saturates CPU and I/O. A payment or checkout reads ten rows and wants them in milliseconds. When both share a primary, the scan wins the resources and the transaction pays in p99.

By queueing logic, utilisation is what moves the tail. If analytics takes the primary from 50% to 85% busy at peak, queueing delay for every short query rises several times over, even though no transactional query changed. In MVCC engines, long reads also hold old row versions, which slows clean-up and inflates the version store or bloat.

**How to prove it:** tag every connection with an application name. Then group load by consumer type using Query Store (Azure SQL) or `pg_stat_statements` (PostgreSQL), and overlay it on p99 breach windows. If breaches line up with report schedules and extract jobs, you have the evidence.

**Worked example:** if transactional work keeps the primary 51% busy and analytics is 40% of total load, total utilisation is 0.51 ÷ 0.60, about 85%. In a simple single-queue model (illustrative; many cores soften it), average wait scales with busy ÷ (1 − busy): 0.51 ÷ 0.49 is about 1.0, while 0.85 ÷ 0.15 is about 5.7. The same ten-row payment query now queues nearly six times longer.

**2. Production architectural fix**

1. **Set the enterprise rule:** "No analytical workload on a transactional primary." Then give three routes by freshness need:

| Route | Freshness | Fits | Watch out |
|---|---|---|---|
| Readable replica: Azure SQL read scale-out, Hyperscale named replicas, PostgreSQL read replicas | Seconds | Operational reports on the same schema | Long queries can delay redo on the replica, or bloat the primary through feedback settings |
| Mirroring into Microsoft Fabric | Near real time; Learn says changes can publish as often as every 15 seconds | BI, data science, cross-source joins | A second platform to secure and govern |
| Change-data streams into Event Hubs or Kafka | Seconds | Real-time analytics APIs, data products, alerts | Someone must own the schema contract |

2. **Prefer mirroring for heavy analytics.** Fabric mirroring supports Azure SQL Database, SQL Managed Instance, Cosmos DB and PostgreSQL, among others. Learn says the background replication compute is free, and storage for mirrored replicas is free up to 1 TB per capacity unit. Query compute is billed as normal. For Cosmos DB, Synapse Link is no longer supported for new projects, so mirroring is the route.
3. **Enforce by identity, not by memo.** Analytics service principals get access only to replicas or mirrors. Revoke their access to primaries. Divisions see a temporary exception list with an expiry date.
4. **Migrate in waves.** Inventory the top 20 analytical consumers per division by load, move the biggest first, and measure primary CPU and p99 before and after each wave.
5. **Charge for it.** The consumer pays for replicas, named replicas and analytics capacity through showback, then chargeback. Publish a unit cost per data product (for example cost per refreshed table per day) so teams see what freshness costs.
6. **Govern it.** A data platform board, chaired by the group chief data officer with divisional CTOs, owns the rule, the exception list and freshness tiers. Success measures:
   - Analytics share of primary load, from 40% to under 5% (illustrative target).
   - Zero p99 breaches attributed to analytics.
   - Freshness SLOs met per route.

**3. Key trade-offs**

- **Replicas** are cheap to adopt and keep the schema, but they share the engine and still need guardrails for long queries.
- **Mirroring** isolates compute completely, but adds a platform, its security model and its own cost.
- **Streams** give the freshest data and the most flexibility, but cost the most engineering, and schema changes become events.
- **Chargeback** changes behaviour but causes friction; start with showback for a quarter.

**Where this stops working:** regulatory reports that need an exact transactional cut-off (for example "all balances as at 23:59:59") cannot rely on a lagging copy unless it records the source position it reflects. For those, take a consistent snapshot or use a replica with a known log position, or run the query against a database copy at a fixed point in time.

**Edge cases and exceptions:**

- **Some "reads" write.** Data-science extracts often create staging tables or run `SELECT INTO`, so they fail on a read-only replica on their first run. Give them a scratch database, or do the shaping on the analytics platform, before the wave that moves them.
- **Read scale-out can't be enforced by identity alone.** On Azure SQL read scale-out the replica is the same database with the same users, and a session lands there only if its connection asks for read-only intent; a BI tool that drops that setting quietly lands on the primary. Where identity must enforce it, use named replicas, which can have their own logical server and logins.

#### Follow-up question and quick answer

> **Follow-up:** A division says its dashboards need data that is one second old, so only the primary will do. Do you grant an exception?
>
> **Quick answer:** Ask what decision changes in one second versus fifteen. Usually none, and a readable replica gives seconds anyway. If a real one-second need exists, serve it from a purpose-built stream-fed view, not from ad-hoc queries on the primary.

> 🔗 **Go deeper:** [Q564. Named replicas or Fabric mirroring per team](#sa-m12/h-q564-named-replicas-or-fabric-mirroring-per-team) · [Q562. Finance report blocks redo on the readable replica](#sa-m12/h-q562-finance-report-blocks-redo-on-the-readable-replica) · [Fabric mirroring: zero-ETL replication](#de-oltp-ingestion/h-fabric-mirroring-zero-etl-replication)

> **Mini-challenge:** *(Solution Architect)* A neobank's "search my transactions" box runs `LIKE '%coffee%'` queries on its payments database in Azure SQL. The database sits at 90% CPU at payday peak, and search is about half of that load. Plan A: add a read replica and point search at it. Plan B: index transactions in Azure AI Search, written by the payment API straight after its SQL commit; each index write succeeds 99.95% of the time (illustrative), across 2 million payments a day. Which do you choose, and what would you change?

<details><summary>Answer</summary>

**Plan A separates the workloads but not the cost.** A leading-wildcard `LIKE` scans whichever copy runs it, so the replica needs the same compute and caps out the same way next payday ([Q36](#perf-m01/h-q36-faceted-search-on-the-checkout-database)).

**Plan B picks the right store but the wrong pipe.** Writing the index from the payment handler is a dual write ([Q41](#perf-m01/h-q41-dual-writes-to-four-stores-in-one-handler)): 0.05% of 2 million is about 1,000 payments a day missing from search, and the index's tail now sits on the payment path.

The prize is the primary's queueing. Waiting time scales with ρ ÷ (1 − ρ): at 90% busy that is 9. Move half the load off and you are at 45%: 0.45 ÷ 0.55 is about 0.8, roughly an eleventh of the queueing delay for every payment ([Q43](#perf-m01/h-q43-analytics-reads-breach-transactional-latency)).

Ship Plan B's store with an asynchronous feed: change tracking or an outbox drives the indexer, freshness is a few seconds, and a nightly reconciliation catches any gap.

</details>

## Global read/write locality and data residency (Q44–Q52)

### Q44. Home-region writes slow travelling messengers

> **Scenario.** A global messaging app homes each user's data in one of five regions and routes all of that user's writes there. Travellers, and users whose contacts live on other continents, see send latency of 250 to 400 ms, and 18% of messages cross regions. Do you move to multi-region writes, rehome users by where they and their contacts are, or write locally and forward, and how does each option affect message ordering and conflicts?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every message is sent to a data centre picked for its sender, which may be on the other side of the world. Travellers, and people chatting across continents, wait a third of a second on each send, so the app feels sluggish. Nearly one message in five makes the long trip.

**The everyday analogy:** you post a letter at your local post office, and the clerk hands you a receipt at once: that's your "sent" tick. The sorting office at the destination then stamps each letter for a household with the next number in its ledger, so the family reads them in one agreed order. Where the analogy breaks: real post promises no order at all, and no household waits for letter 41 before opening letter 42; your clients briefly do.

#### Architectural answer

**1. Root cause / core challenge**

The design homes the wrong thing. A message doesn't belong to its sender; it belongs to a **conversation**, and ordering only matters within a conversation. Homing by user means:

- A traveller pays the round trip to home on every send. Learn's region-to-region figures show why: Australia East to North Europe is about 263 ms median round trip, before TLS, queueing and retries. That's the 250–400 ms band.
- A conversation between users homed on two continents has no natural home, so one side always pays, and the two homes must agree on order.

So the question is really: **where is each conversation sequenced, and how fast can a sender get a durable acknowledgement?**

**How to prove it:** trace a send end to end. Split it into client-to-ingest, ingest-to-sequencer, sequencer commit and fan-out to recipients, tagged with the sender's current region, home region and conversation home. The 18% cross-region share should sit almost entirely in the ingest-to-sequencer span.

**Worked example:** take 1,000 sends. 820 stay local (illustrative: 30 ms) and 180 cross regions at 250–400 ms. But the slowest 18% are all cross-region, so p85, p90 and p99 all land in the 250–400 ms band. When the slow share exceeds the tail you watch, only removing the long trip moves it.

**2. Production architectural fix**

Compare the three options on ordering and conflicts first, because that's where they differ most.

| Option | Sender latency | Ordering | Conflicts |
|---|---|---|---|
| Multi-region writes everywhere | Local | No single order: each region stamps its own time, and replicas may show different orders until they converge | Appends with unique IDs rarely conflict; edits and deletes resolve last-writer-wins on `_ts` by default |
| Rehome users by contacts | Better for the majority; travellers still pay | One sequencer per user's data | None new |
| Write locally, forward to the conversation's sequencer | Local acknowledgement | One sequencer per conversation: a single total order | None: one writer per conversation |

My recommendation combines the last two:

1. **Home conversations, not users.** Each conversation gets a sequencer region: for one-to-one chats, the region of the more active participant; for groups, the region with most members. Rehome a conversation in the background when its participants move for good. Rehoming moves only a small amount of data.
2. **Ingest locally, acknowledge durably.** The sender's nearest region writes the message to a zone-redundant local log (Event Hubs, partitioned by conversation ID) and returns "sent" within a local round trip (illustrative: 20–40 ms). That's one tick on the screen.
3. **Forward and sequence.** A forwarder sends the message to the conversation's sequencer, which assigns the next sequence number and commits. Recipients see messages in sequence order. The message ID is the idempotency key, so a forward retry never duplicates.
4. **Show causality honestly.** The sender sees their message immediately, marked delivered when sequenced. Recipients never see a gap: a recipient's client renders in sequence order and waits briefly for missing numbers.
5. **Keep multi-region writes for data that tolerates last-writer-wins,** such as presence, read receipts and profile settings.

```mermaid
sequenceDiagram
  participant S as Sender in Sydney
  participant L as Local ingest log
  participant Q as Conversation sequencer in Europe
  participant R as Recipient
  S->>L: send message with id
  L-->>S: durable ack in tens of ms
  L->>Q: forward with retry
  Q->>Q: assign sequence and commit
  Q-->>R: deliver in sequence order
  Q-->>S: delivered tick
```

**Failure handling:** if the sequencer region is down, messages queue in the senders' local logs and the conversation fails over to a secondary sequencer region, with the last committed sequence number as the start point. A message acknowledged locally is never lost; it may arrive late.

**How to prove it worked:** p99 of time to first tick by sender region, p99 of send-to-delivered, the cross-region share for sequencing (expected well below 18% after conversation homing), and a duplicate-rate counter that stays at zero.

**3. Key trade-offs**

- **Two latencies, not one:** "sent" is fast, "delivered" still crosses the ocean for some conversations. Product must accept the two-tick model.
- **Conversation homing** adds a directory lookup and a rehoming job.
- **Multi-region writes everywhere** look simplest but give up a single order per conversation, which users notice as reshuffled messages.
- **Local logs in five regions** cost broker throughput and storage.

**Where this stops working:** large group chats with members spread evenly across continents have no good home, so someone always waits for sequencing. There, accept per-sender ordering with a hybrid logical clock merged on the client, and stop promising one global order.

**Edge cases and exceptions:**

- **Edits and deletes race their original.** An edit forwarded from a fast region can reach the sequencer before the message it edits. Route edits and deletes through the same sequencer, and hold an operation for an unknown message ID briefly instead of dropping it.
- **Rehoming can create two sequencers.** If a conversation moves while forwards are in flight, the old and new homes may both hand out number 501. Fence it with an epoch: the old home passes on its last number and stops, and forwarders that reach it get "moved" and retry at the new home.

#### Follow-up question and quick answer

> **Follow-up:** Why not let each region order messages by server timestamp and merge?
>
> **Quick answer:** Clocks in different regions drift by milliseconds, and messages sent within that drift can sort differently in each region. Users then see a reply above its question. A single sequencer per conversation, or a hybrid logical clock with a deterministic tie-break, gives every device the same order.

> 🔗 **Go deeper:** [Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree) · [Q678. Out-of-order live blog posts and the cheapest fix](#sa-m14/h-q678-out-of-order-live-blog-posts-and-the-cheapest-fix)

### Q45. New read regions leave Sydney at 310 ms

> **Scenario.** A cross-border marketplace adds Azure Cosmos DB read regions in Australia and Brazil, yet catalogue p99 in Sydney stays at 310 ms. Traces show reads still landing in the North Europe write region, and the Sydney app tier makes three sequential catalogue calls per page. Why did the new region not help, and how do you verify and fix locality end to end, across SDK region preference, the app tier, caches and call patterns?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the marketplace paid for copies of its product data in Australia and Brazil, yet Sydney shoppers still wait about a third of a second per lookup, three times per page. The business pays twice: for the extra regions and for the slow pages.

**The everyday analogy:** the council opens a library branch at the end of your street, but your library app still sends every request to the central library across town, and you make three separate trips for three books. Where the analogy breaks: a real branch holds only some books, while a read region holds every item, kept moments behind the original.

#### Architectural answer

**1. Root cause / core challenge**

Adding a region to the account doesn't move any traffic. The **client** chooses where to read. Learn is explicit: if the preferred-locations list isn't set, the SDK serves all requests from the current write region. So the Sydney app tier still reads from North Europe.

The numbers agree. Learn's median round trip between Australia East and North Europe is about 263 ms. Add request processing and tail, and each catalogue call lands around 300 ms, so 310 ms at p99 per call is what you'd expect. With three **sequential** calls, a page pays that three times, around 900 ms, before rendering.

Three other suspects deserve a check, because fixing one can leave another in place:

- **A cache in the wrong region.** If the Sydney app tier uses a Redis instance in North Europe, every cache hit still crosses the world.
- **Session tokens from writes.** If the same client also writes (baskets, wishlists), Session-consistency reads in Australia may wait for, or fall back to, the write region when the local replica hasn't caught up. Check the SDK diagnostics before assuming.
- **Brazil:** the same misconfiguration almost certainly applies there.

**How to prove it:** log `CosmosDiagnostics` for slow requests. They list the regions contacted. Also split Cosmos DB's total requests metric by region; Australia East will show almost no reads.

**2. Production architectural fix**

1. **Set region preference per deployment.** Each regional app tier sets `ApplicationRegion` from its own environment, and the SDK orders the other regions by proximity for failover.

```csharp
// shape only - check the current docs
var options = new CosmosClientOptions {
    ApplicationRegion = Environment.GetEnvironmentVariable("COSMOS_REGION"), // "Australia East"
    ConnectionMode = ConnectionMode.Direct
};
// One client per process, warmed at start-up
var client = await CosmosClient.CreateAndInitializeAsync(
    endpoint, credential,
    new List<(string, string)> { ("catalog", "products") }, options);
```

2. **Kill the sequential calls.** If the three calls are independent, run them in parallel; the page pays the slowest, not the sum. Better, collapse them: point reads by ID and partition key through `ReadManyItemsAsync`, or one query that returns what the page needs.
3. **Put the cache next to the users.** A Redis instance in Australia East and one in Brazil South, filled from the local Cosmos DB replica. For anonymous catalogue pages, cache at the edge too, with a short TTL and purge on price change.
4. **Separate read and write clients** if session tokens are pulling reads back to the write region, or accept Session's fallback only for the user's own basket.
5. **Guardrails:**
   - At start-up, each pod logs the SDK's chosen read endpoint and fails its readiness probe if it isn't the local region.
   - A synthetic probe per region asserts that catalogue reads contact only the local region.
   - A code-review rule: no `CosmosClient` without a region setting.

**Expected arithmetic:** local reads take single-digit milliseconds plus the app tier's own time. Three calls collapsed into one local call turn about 900 ms into tens of milliseconds at p99. Test it in a load test from Sydney before you claim it.

**3. Key trade-offs**

- **Local reads are replica reads.** Under Session, Consistent Prefix or Eventual, Sydney may show a price a moment behind North Europe. For catalogue browsing that's fine; for the price charged at checkout, read the authoritative price (or carry a price version) in the checkout call.
- **Regional caches** multiply invalidation paths: a price change must purge three regions.
- **Parallel calls** raise request fan-out and RU spikes; collapsing calls is cheaper than parallelising them.
- **Read regions** bill RU/s and storage in each region.

**Where this stops working:** if the page needs data that is only consistent in the write region, for example live stock for the last unit, or a Strong-consistency account, local replicas can't serve it. Keep that one call remote and make it the only remote call.

**Edge cases and exceptions:**

- **The locality probe can cause the outage.** A readiness probe that fails when reads leave the local region is right at start-up. During a real Australia East outage, though, the SDK correctly fails over, and the probe then takes every pod out of service. Check at start-up only, and alert rather than fail once the pod is serving.
- **A price purge in three regions is a stampede.** Every pod misses the cache at the same moment and hits the local replica together. Coalesce concurrent misses for the same key, or overwrite the entry with the new price instead of deleting it.

#### Follow-up question and quick answer

> **Follow-up:** The team set `ApplicationPreferredRegions` with North Europe first "for safety". What happens?
>
> **Quick answer:** The SDK reads from the first available region in the list, so every read still goes to North Europe and nothing improves. Put the local region first, or use `ApplicationRegion` and let the SDK order the rest by proximity.

> 🔗 **Go deeper:** [2. The client: one per process, direct mode, preferred regions](#db-cosmos-partitioning/h-2-the-client-one-per-process-direct-mode-preferred-regions) · [Q675. Stale address reads across 12 instances](#sa-m14/h-q675-stale-address-reads-across-12-instances)

### Q46. Pre-trade credit check pays a transatlantic trip

> **Scenario.** A broker's smart order router in UK South must check each client's position and credit limit before sending orders to venues in London, Frankfurt and New York. The position store lives only in UK South, so every New York order pays an extra 75 ms round trip and misses fills. Do you replicate positions, allocate per-venue credit slices or move checks next to the venues, and how do you stop a client exceeding their total limit?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** before every trade, the broker must check the client hasn't gone over their credit limit, but that check lives in London. Orders bound for New York wait for a transatlantic round trip, and by the time they arrive the price has moved. The client gets a worse price or no fill at all.

**The everyday analogy:** a school trip splits into three groups in three cities. The head teacher gives each group leader an envelope of cash from a fixed budget and keeps the rest. Leaders spend from their envelope without phoning home, and the trip can never overspend because the envelopes add up to the budget. Where the analogy breaks: cash can't be spent twice, but a software slice can, unless every debit is atomic and reconciliation proves the sum.

#### Architectural answer

**1. Root cause / core challenge**

The credit check is a **global invariant enforced through a single remote counter**: "this client's total exposure must never exceed their limit". Every order must consult that counter synchronously, so the order path pays the distance to it. Learn's median round trip between UK South and East US is about 78 ms, which matches the 75 ms you see. In fast markets, 75 ms is long enough for the quote to move and the fill to go elsewhere.

The control itself isn't optional. For US market access, SEC Rule 15c3-5 requires pre-trade controls that stop orders exceeding pre-set credit thresholds, in aggregate per customer. European and UK algorithmic-trading rules also expect pre-trade limits. So the real problem is: **how do you check locally and still keep the aggregate guarantee?**

**How to prove it:** trace the New York order path (router decision, credit check, venue send) and correlate missed fills with signal-to-venue time.

**Worked example:** an illustrative New York order path is router decision 1 ms, credit check 75 ms, venue send 2 ms. The credit check is about 96% of the time from signal to venue. Halving the router's time saves half a millisecond; moving the check saves about 75 ms.

**2. Production architectural fix**

Compare the options on what they do to the invariant:

| Option | New York check latency | Can the total be exceeded? |
|---|---|---|
| Replicate positions read-only to New York | Local | **Yes.** Two regions can approve against the same stale headroom during replication lag |
| Per-venue credit slices | Local | **No,** if slices are allocated from the limit atomically |
| Move the check next to the venue | Local | Depends on the state the check uses: replicas break it, slices keep it |

Replication only works when headroom far exceeds the most exposure that can be added during the lag window: lag × order rate × maximum order size. That's rarely true for active clients near their limits. So use **slices**, and run the check next to the venues:

1. **Split each client's limit into slices,** one per venue region plus an unallocated central pool, held in UK South. The invariant is: London slice + Frankfurt slice + New York slice + pool = total limit, always.
2. **Check locally, atomically.** A risk-check service sits beside each venue gateway, with its slices in memory and journalled to a local durable log. An order debits the local slice in microseconds to low milliseconds. If the slice can't cover it, the order is rejected or waits for a top-up.
3. **Top up ahead of need.** When a slice falls below a low-water mark (illustrative: 20% of its allocation), the local service asks the UK South allocator for more, asynchronously. The allocator moves headroom from the pool or from idle slices. Allocation follows each client's recent venue mix.
4. **Borrow synchronously only at the edge.** If an order is larger than the local slice but the client has total headroom, the order pays one synchronous borrow from UK South: 75 ms, but only on rare large orders.
5. **Feed fills back.** Fills and cancels release or consume credit in the local slice first, then stream to UK South, where the authoritative position is rebuilt.

**Failure behaviour:** if the transatlantic link fails, New York keeps trading within its slice; exposure is bounded by that slice. If New York is lost, its slice is frozen as used until reconciled from venue drop copies. Never reissue it blindly.

**How to prove it:**

- p99 of the credit check by venue region; target single-digit milliseconds (illustrative).
- False-reject rate, which is rejections while total headroom remained, and borrow rate.
- A continuous reconciliation that checks the sum of slices plus pool against the limit for every client, alerting on any drift.
- A kill switch per client that zeroes all slices at once.

**3. Key trade-offs**

- **Slices fragment headroom.** A client can be rejected in New York while London holds unused credit. Predictive allocation and borrowing keep this rare, but not zero.
- **More moving parts:** allocator, journals and reconciliation are themselves controls that auditors will test.
- **Replication** is simpler but cannot honour the aggregate guarantee near the limit.

**Where this stops working:** when a client's typical order is close to their total limit, slicing forces most orders into synchronous borrows, so you're back to 75 ms. For those clients, a central check (or pre-allocating the whole limit to one venue for the session) is the honest choice.

**Edge cases and exceptions:**

- **Amendments and fills race.** A cancel-replace that raises size must debit only the difference, atomically, and a fill landing during a cancel can release credit twice. Key credit by order ID with a small state machine, and release only on a final state.
- **Parent orders that span venues.** A sweep across London and New York can be approved child by child, then stall mid-sweep when one slice runs dry, leaving half an order on the book. Reserve the whole parent's credit first, from the pool if no single slice covers it, then split.

#### Follow-up question and quick answer

> **Follow-up:** Risk wants a new limit to apply everywhere within one second when a client's credit is cut. How?
>
> **Quick answer:** Cuts go out as a push from UK South that shrinks every slice, and the local services apply them on receipt. Until a region acknowledges, the allocator treats that region's slice as fully used, so total exposure can't exceed the new limit even if one region is slow to hear.

> 🔗 **Go deeper:** [Q677. Transatlantic Strong consistency for a remittance ledger](#sa-m14/h-q677-transatlantic-strong-consistency-for-a-remittance-ledger) · [Q22. Sneaker drop outruns a single stock row](#perf-m01/h-q22-sneaker-drop-outruns-a-single-stock-row)

### Q47. Active-active checkout with one write region

> **Scenario.** A grocery marketplace runs checkout active-active in West Europe and North Europe, but both regions decrement stock in a single-write-region Cosmos DB account in West Europe. North Europe checkouts pay about 30 ms extra on each of six database calls. Do you give each fulfilment centre's stock to its nearest region, enable multi-region writes with reservations, or batch the calls, and how do you handle a region loss in the middle of an order?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** checkout runs in two regions, but stock lives in only one, so every checkout in the second region keeps phoning the first. Worse, if the first region goes down, neither region can sell anything.

**The everyday analogy:** two branches of a sweet shop share one stock register, kept in the first shop. Staff in the second shop phone the first six times for every box they sell, and if the first shop's phone line dies, both stop selling. Giving each shop its own shelves and register fixes both problems at once. Where the analogy breaks: sweets physically sit in one shop, but data can be read anywhere; it's the writes that must have one home.

#### Architectural answer

**1. Root cause / core challenge**

The compute is active-active; the **data is active-passive**. Every North Europe stock write crosses to West Europe. Learn's median round trip between the two is about 17 ms; with connection handling and tail, 30 ms per call is plausible. Six sequential calls add about 180 ms to every North Europe checkout.

The bigger issue is resilience. If West Europe fails, **both** regions lose stock writes until a failover. Learn says service-managed failover can take an hour or more, and a forced failover may lose unreplicated writes (Learn gives an RPO under 15 minutes for Session and weaker consistency). So the "active-active" label is hiding a single point of failure.

**How to prove it:** trace a North Europe checkout and count the remote Cosmos DB spans. Then run a game day that blocks West Europe and watch what checkout does.

**2. Production architectural fix**

1. **Batch first; it's the quickest win.** Six calls usually mean read item, check stock, reserve, write order lines and so on. Put the stock items for one fulfilment centre in one logical partition and do the reservation as one `TransactionalBatch`, or move the six steps into a small stock service in West Europe and call it once. One 30 ms trip instead of six saves about 150 ms immediately.
2. **Then give stock an owner region.** Grocery fulfilment is local: a basket is picked from one fulfilment centre, chosen by delivery address. So partition stock ownership by centre:
   - Centres served from Ireland are owned by North Europe; centres in the Netherlands by West Europe.
   - Use **two single-write-region accounts**, each writing in its owner region and replicating to the other as a read region.
   - The checkout router sends each order to the region that owns its fulfilment centre.
   Every stock write is now local, and losing one region stops only the centres it owns.
3. **Use multi-region writes only with escrow.** If a centre must be sold from both regions at once, last-writer-wins on a shared stock counter loses decrements. Instead, split each SKU's stock into per-region quota documents. Each region writes only its own quota, so no document is written in two regions and no conflict arises. A rebalancer moves quota between regions. That works, but it costs a different throughput price and more complexity; use it only where ownership can't be split.

**Region loss mid-order.** Treat checkout as a saga with idempotent steps:

| Step | If the owner region fails here |
|---|---|
| Reservation written, payment not yet authorised | Reservation expires by TTL; customer retries after failover |
| Payment authorised, order not confirmed | Order held as pending; authorisation is voided or captured after reconciliation |
| Order confirmed | Unaffected; the fulfilment centre gets the order from the replicated log |

- Every step carries the order ID as an idempotency key, so a replay after failover never decrements twice.
- After a forced failover, reconcile reservations against the payment provider and the centre's picking system to catch writes lost inside the RPO window.
- Consider per-partition automatic failover (PPAF) for single-write accounts, which Learn describes as failing over individual partitions. Check the current docs for availability.

**How to prove it:** North Europe checkout p99 before and after batching; remote spans per checkout (target: zero after ownership); and a game day showing that losing West Europe stops only West Europe-owned centres.

**3. Key trade-offs**

- **Ownership by centre** requires order routing by delivery address and two accounts to run.
- **Escrow with multi-region writes** keeps sales open everywhere but can show "out of stock" in one region while quota sits in the other.
- **Batching** keeps the single point of failure; it's a latency fix, not a resilience fix.

**Where this stops working:** if most stock sits in a few national warehouses that sell into both regions, ownership homing puts half the traffic back across the sea. Then escrow quotas with multi-region writes, or simply accepting one remote call per checkout, beats splitting.

**Edge cases and exceptions:**

- **A basket that spans two centres.** A substitution picked from another centre puts one order across two owner regions. Either route the whole basket to one centre or run the second reservation as its own saga step, never as a cross-region write inside the first.
- **The reservation expires as payment lands.** If the TTL fires just as authorisation succeeds, the stock is sold twice. Extend the reservation when payment starts, and on confirmation check it still exists; if it doesn't, re-reserve or void the authorisation.

#### Follow-up question and quick answer

> **Follow-up:** Why not just enable multi-region writes and keep one stock document per SKU?
>
> **Quick answer:** Two regions decrementing the same document at the same moment conflict, and last-writer-wins keeps one decrement and drops the other, so you oversell. Multi-region writes are safe only when each document has one writer region, which is what escrow quotas give you.

> 🔗 **Go deeper:** [Q679. Last-writer-wins loses concurrent stock decrements](#sa-m14/h-q679-last-writer-wins-loses-concurrent-stock-decrements) · [Cosmos DB: multi-region writes and conflict resolution](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution)

### Q48. Local-processing rules break the fraud budget

> **Scenario.** A global card network's fraud scoring relies on cross-border behaviour features, but three jurisdictions it operates in require payment data to be stored and processed locally. Scoring those markets centrally added 140 ms and broke the 50 ms budget, so they currently run a weaker rules-only check. How do you architect regional scoring with shared aggregated or anonymised features, and how do you govern model and feature parity across jurisdictions?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** in three countries, the law says card payment data must stay in the country, so the fraud model that relies on worldwide signals can't run there fast enough. Those markets fell back to simple rules, which catch less fraud and block more genuine shoppers. The cost shows up as fraud losses and annoyed cardholders.

**The everyday analogy:** a hospital triage desk can't send patient records abroad, but it can receive the global outbreak bulletin and a protocol written by specialists elsewhere. The nurse decides locally, with knowledge that crossed the border though no patient file did. Where the analogy breaks: an outbreak bulletin is about diseases, not people, while some fraud signals are about specific cards, so even the inbound direction may need legal sign-off.

#### Architectural answer

**1. Root cause / core challenge**

Two constraints collide. The model's best signals are **global**: "this card was used in another country ten minutes ago", "this merchant's fraud rate is spiking worldwide". The law says those markets' **payment data must be stored and processed in-country**. Central scoring breaks the latency budget (140 ms is two long round trips plus queueing against 50 ms). Rules-only scoring keeps the law and the budget but costs fraud losses.

The way out is to notice that the law constrains **which data leaves**, not which knowledge arrives. Most cross-border signals can reach the local scorer as features computed elsewhere, without local raw data leaving. The exact rules differ per jurisdiction, so every data flow below needs that jurisdiction's legal sign-off.

**How to prove the cost of today's gap:** compare fraud loss rate (basis points of volume) and false-positive rate in the three markets against similar markets on the full model. That gap, in money, funds the regional stacks.

**Worked example:** the budget is 50 ms for everything. Central scoring adds 140 ms of travel before a single feature is read, which is 2.8 times the whole budget. Even a model that answered in zero time would miss by 90 ms. Only moving the scoring closes that gap.

**2. Production architectural fix**

1. **Put a scoring stack in each jurisdiction:** model serving, an online feature store and the raw payment data, all in-country. Scoring is local, so the 50 ms budget is easy (illustrative: 5–15 ms for feature lookup and inference).
2. **Classify every feature by what it needs to cross a border:**

| Feature class | Example | How it reaches the local scorer |
|---|---|---|
| Local | Card's local velocity, device history | Computed in-country |
| Global inbound | Merchant fraud rate worldwide, compromised-card lists from other markets | Pushed in from the global platform |
| Shared aggregate | Fraud rate by merchant category and corridor | Computed locally, exported only as aggregates with a minimum group size |
| Not available | Raw local transactions used abroad | Never exported; the model has no feature for it |

3. **Handle the cross-border card case carefully.** When a locally issued card is used abroad, that authorisation happens elsewhere, and its signal (pseudonymised card token, country, time) can be pushed into the local feature store if the foreign jurisdiction allows it. When a foreign card is used locally, send only what that market's law permits: often nothing card-level, sometimes a keyed-hash token. Pseudonymised data is usually still personal data, so treat it that way.
4. **Train without moving data.** Options, in order of simplicity:
   - Train a global model on permitted data, then fine-tune and validate it in-country on local data.
   - Federated training, where each jurisdiction trains locally and shares model updates. Legal must confirm updates aren't treated as exported data.
5. **Fall back safely.** If global inbound features are stale or missing, the local model scores with defaults and flags it; rules remain as a backstop for high-risk patterns.

**Govern parity:**

- **Feature parity matrix:** for each feature and each jurisdiction, marked available, aggregate-only or unavailable, and versioned.
- **Model parity:** the same model family and release cadence in every region, released through deployment rings, with champion and challenger testing locally.
- **Performance parity:** detection rate and false-positive rate per market, with an agreed maximum gap to the global model (illustrative: recall within a few points). Breaches trigger review.
- **Who decides:** the model risk committee, chaired by the chief risk officer, with the DPO and each jurisdiction's compliance lead. The platform team owns the regional stack blueprint, so the fourth jurisdiction is a deployment, not a project.

**3. Key trade-offs**

- **Three regional stacks** cost fixed money for small markets; compare it with today's fraud losses, not with zero.
- **Inbound features** add freshness lag: global signals may be minutes old locally.
- **Aggregates and minimum group sizes** lose card-level precision for rare cross-border patterns.
- **Federated training** adds complexity and legal review for every model release.

**Where this stops working:** if a jurisdiction forbids even inbound features or models trained abroad, or a market is too small to train or validate a model locally, the regional model degrades towards rules. Then a strong rules engine with locally computed behavioural features may beat a starved model.

**Edge cases and exceptions:**

- **Tokens that don't join.** If each jurisdiction hashes card numbers with its own key, the same card has different tokens in two markets, and cross-border features silently match nothing. Whether a shared key is allowed is a legal question; decide it with the DPO, and monitor the join rate.
- **Fraud labels arrive weeks late.** Fraud is confirmed when a cardholder disputes, often weeks after scoring, so in-country validation measures last month's fraud. Track early signals, such as declines the cardholder confirms as genuine, and hold the parity verdict until labels mature.

#### Follow-up question and quick answer

> **Follow-up:** The regulator asks how you know the local model is as good as the global one. What do you show?
>
> **Quick answer:** A monthly parity report: per market detection rate, false-positive rate and fraud basis points against the global model, the feature parity matrix for that release, and the validation run performed in-country. Breaches of the agreed gap show the action taken and its date.

> 🔗 **Go deeper:** [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [Q37. Fraud features spread across three stores](#perf-m01/h-q37-fraud-features-spread-across-three-stores)

### Q49. EU residency versus one global social graph

> **Scenario.** A social network with 400 million users must keep EU users' personal data in the EU, but its single global graph lets anyone follow anyone. Feed assembly for EU users who follow US creators fetches from three regions, and its p99 is 900 ms. How do you partition the graph and content by residency while keeping public posts fast everywhere, and what do you tell the data protection officer about copies cached at the edge?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** European users' personal data must stay in Europe, but their feeds include posts from American creators stored in America. Building one feed takes several trips across the Atlantic, so it takes almost a second. Slow feeds mean less scrolling, fewer ad views and less revenue.

**The everyday analogy:** a global newspaper prints each country's edition locally from the same plates, so the front page travels once and is printed near the reader. Subscribers' names and addresses stay with the local delivery office and never go to head office. Where the analogy breaks: a newspaper is the same for every reader, while a feed is personal, which is exactly why it must be assembled inside the reader's region.

#### Architectural answer

**1. Root cause / core challenge**

Feed assembly crosses the Atlantic several times in sequence: graph edges in one region, US creators' posts in another, media metadata in a third. Learn's median round trip between West Europe and East US is about 85 ms. Three or four sequential remote fetches, with their tails, reach 900 ms at p99.

The design mistake is treating "the graph" as one residency class. Split it by **whose personal data each item is**:

- An EU user's profile, private posts, messages and **the fact that they follow someone** are that EU user's personal data. They stay in the EU.
- A US creator's **public post** is the US creator's data, published to the world. Copying it into the EU region needs no EU residency exception.
- An EU creator's public post is still EU personal data, even when public. Serving it to US viewers from a US copy is a transfer under GDPR, which needs a transfer mechanism. The EU-US Data Privacy Framework survived its first challenge at the General Court in September 2025, and standard contractual clauses are the fallback. That's a DPO decision, not an architecture default.

**How to prove it:** count cross-region spans per EU feed request, and tag every stored entity with its subject's residency and visibility.

**2. Production architectural fix**

1. **Home personal data by the data subject's residency.** EU users' profiles, follow edges, private content and interaction history live in EU regions. Other users live in their home regions.
2. **Replicate public content to every region.** Public posts from non-EU creators are copied into a regional public-content store in each region. Celebrity posts are pushed (fan-out on write to a regional cache); long-tail creators are fetched on read from the local replica.
3. **Assemble feeds in one region.** An EU feed needs: the EU user's edges (EU), public posts of those they follow (EU replica), and ranking features (EU). Nothing crosses the Atlantic on the request path, so p99 falls to single-region figures (illustrative: 100–150 ms including ranking).
4. **Decide EU public content with the DPO.** Either replicate EU creators' public posts to other regions under the approved transfer mechanism, with a transfer impact assessment, or serve them to non-EU viewers from the EU and accept the extra latency for those views.
5. **Edge caching rules:**
   - Cache only public, non-personalised content (public post media, thumbnails, static assets).
   - Personalised feeds, profiles of private accounts and anything after sign-in carry `Cache-Control: private, no-store`, on routes with caching disabled.

```mermaid
flowchart LR
  subgraph eu["EU regions"]
    EUG["EU users, edges<br/>and private data"]
    EUP["Public content replica"]
    FEU["EU feed assembly"]
  end
  subgraph us["US regions"]
    USG["US users, edges<br/>and private data"]
    USP["US creators public posts"]
    FUS["US feed assembly"]
  end
  USP -->|"public posts replicated"| EUP
  EUG --> FEU
  EUP --> FEU
  USG --> FUS
  USP --> FUS
  EUG -.->|"only if DPO approves transfer"| USP
  FEU --> AFD["Azure Front Door<br/>public media only"]
```

**What you tell the DPO about the edge,** in writing:

- **What is cached:** only public content the author chose to publish, never personalised responses. Routes enforce it and a CI check fails any cacheable personal route.
- **Where:** Front Door and Azure CDN cache at global edge locations and are listed by Microsoft as excluded from the EU Data Boundary. There's no setting to pin a profile's cache to EU points of presence, so public EU content can sit in caches abroad.
- **How long, and how it's removed:** cache duration is configurable; deletion and takedown trigger a purge, with a measured purge time.
- **Logs:** edge access logs (client IP, URL) go to an EU Log Analytics workspace.

**Who decides:** the DPO and legal own the transfer position; the chief architect owns the data placement standard; success is EU feed p99, zero personal data outside its residency class in quarterly audits, and purge time.

**3. Key trade-offs**

- **Replicating all public content everywhere** costs storage and replication egress. Replicate on popularity for the long tail.
- **Residency-aware services** need a directory that knows each user's home, and cross-region follow notifications become asynchronous events.

**Where this stops working:** if the legal position changes, for example the transfer framework is struck down on appeal, EU public content can no longer be copied out freely. Then fall back to standard contractual clauses, or serve it from the EU only and accept slower views abroad.

**Edge cases and exceptions:**

- **Users move.** An EU user who relocates to the US changes residency class. Decide the trigger (declared country, not IP address), then migrate profile, edges and history as a job with a cut-over, not row by row on the request path.
- **Public can become private.** When an account turns private, its posts in regional public replicas and edge caches are suddenly in the wrong class. Treat the visibility change as a deletion event for every replica and purge the edge, exactly as for a deleted post.

#### Follow-up question and quick answer

> **Follow-up:** An EU user deletes a public post that is now in six regional replicas and many edge caches. How fast is it gone?
>
> **Quick answer:** Deletion is an event that every regional replica consumes, with a propagation SLO (illustrative: under a minute at p99), followed by an edge purge of that post's URLs. Measure both and report them. Short edge TTLs on user content bound the worst case if a purge fails.

> 🔗 **Go deeper:** [Q549. UK-only personal data behind a global edge](#sa-m11/h-q549-uk-only-personal-data-behind-a-global-edge) · [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [Q204. Residency split erodes ranking economies of scale](#perf-m04/h-q204-residency-split-erodes-ranking-economies-of-scale)

### Q50. Sovereign-cloud market gets prices four hours late

> **Scenario.** A retailer entering a market whose rules require a locally operated cloud runs a separate commerce stack there. Catalogue and pricing sync from Azure by a four-hour batch over a link with 200 ms round trips, so promotions start late and local prices disagree with the global site. How do you design cross-cloud replication within the residency rules, what freshness does each data class need, and what standard do you set for future sovereign markets?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the retailer's shop in a country with strict local-cloud rules gets its products and prices from head office only every four hours, over a slow link. So promotions start hours late, and the local site shows different prices from the global one. Customers notice and complain.

**The everyday analogy:** a railway timetable is printed weeks before it starts, and at midnight every station switches to it by its own clock. Nobody phones head office to ask whether the 07:15 runs today. Where the analogy breaks: timetables rarely change at short notice, while a wrong price sometimes must be fixed within a minute, and that correction still travels at link speed.

#### Architectural answer

**1. Root cause / core challenge**

A four-hour batch gives a worst-case staleness of four hours plus the batch's own run time. Promotions that start at 09:00 globally can start after 13:00 locally. Two other things make it worse:

- **Chatty protocols over 200 ms.** A sync that does row-by-row requests pays 200 ms per round trip. A thousand sequential requests take over three minutes, whatever the bandwidth.
- **Wrong reading of the rules.** Sovereign-cloud rules usually restrict personal and operational data leaving the country, and who operates the platform. Catalogue and prices flowing **in** are rarely the problem. Confirm with local counsel, but don't design for restrictions that don't exist.

The deeper fix isn't faster copying. **Most price changes are known in advance.** If prices travel early and switch on locally by clock, the link speed hardly matters.

**How to prove it:** measure, per price change, the time from approval in the global pricing system to visibility on the local site, and log the batch's request count and run time.

**2. Production architectural fix**

1. **Make prices effective-dated.** Every price and promotion carries `effectiveFrom` and `effectiveTo`. The global pricing system publishes changes as soon as they're approved, often days ahead. The local stack activates them on its own clock. Promotions start on time even if the link was down for an hour before.
2. **Replace the batch with an event stream:**
   - The global side publishes catalogue and price events to Event Hubs (Kafka endpoint).
   - The sovereign side **pulls** them into its own broker, using a replicator it operates (for example MirrorMaker 2). Connections start from inside the sovereign cloud, which suits local-operation rules.
   - Configure for a long fat pipe: large batches, several in-flight requests and large TCP windows. At 1 Gbps and 200 ms, about 25 MB must be in flight to fill the link (the bandwidth-delay product).
3. **Set freshness per data class:**

| Data class | Direction | Freshness target (illustrative) |
|---|---|---|
| Scheduled prices and promotions | In | Delivered at least 1 hour before effective time |
| Urgent price corrections | In | Under 1 minute at p99 |
| Catalogue text and attributes | In | Minutes |
| Images and media | In | Hours; served from a local origin and CDN |
| Stock, orders, customers, payments | Stay local | Never leave |
| Sales aggregates for group reporting | Out, if approved | Daily, anonymised |

4. **Reconcile continuously.** Every hour, both sides compute a checksum of active prices per SKU range; any mismatch alerts and triggers a targeted resend. Divergence becomes a metric, not a customer complaint.
5. **Degrade safely.** If the stream stops, the local site keeps selling at the last confirmed prices, and urgent corrections can be entered locally through an audited override.

**The standard for future sovereign markets,** owned by the enterprise architecture board with legal and the regional business:

- A data classification that marks each class as inbound, local-only or outbound-with-approval.
- An event contract: versioned schemas, effective dating and idempotent consumers.
- A pull-based replication pattern operated from the sovereign side.
- Freshness SLOs per class, published on a dashboard.
- A conformance test pack, run before go-live, covering lag, reconciliation and link-loss behaviour.

Success is measured by promotion start delay (target: zero for scheduled ones), price mismatch rate, and time to launch the next sovereign market.

**3. Key trade-offs**

- **Effective dating** needs discipline in the global pricing process: late approvals still travel at link speed.
- **A second broker and replicator** in the sovereign cloud cost money and local operations staff.
- **Local overrides** create divergence by design; they must be audited and reconciled back.
- **Streams** are more complex than a batch file, but the batch was hiding four hours of risk.

**Where this stops working:** if the market requires local price authority, for example regulated pricing or a local legal entity setting prices, global replication is the wrong model. Then the global side sends recommendations, and local pricing decides.

**Edge cases and exceptions:**

- **Whose 09:00?** Store `effectiveFrom` as a UTC instant alongside the market's time zone. A promotion entered as "09:00" with no zone, or one that crosses a daylight-saving change, starts an hour early or late.
- **Clocks disagree.** If every pod activates prices by its own clock, a few seconds of skew shows two prices for one SKU at once. Monitor time sync, and let one activation service flip the market's active price version.

#### Follow-up question and quick answer

> **Follow-up:** Why not just call the global pricing API live from the sovereign stack?
>
> **Quick answer:** Every page would pay a 200 ms round trip plus the global API's tail, and a link failure would stop local sales. It may also break the local-operation rule, since the market would depend on a foreign platform at runtime. Replicated, effective-dated data keeps the market fast and independent.

> 🔗 **Go deeper:** [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [Q736. Delivering datasets to 120 customers across clouds](#sa-m15/h-q736-delivering-datasets-to-120-customers-across-clouds) · [Q200. Inter-cloud hop dominates product page tail](#perf-m04/h-q200-inter-cloud-hop-dominates-product-page-tail)

### Q51. Every mobile screen crosses ExpressRoute twelve times

> **Scenario.** A UK bank keeps its mainframe core as the system of record in its own data centre, while 90 new digital services run in two Azure regions. Each mobile-app screen makes 12 balance and transaction calls across ExpressRoute, adding 8 to 11 ms each, and mainframe processing charges climb with every read. How do you design a cloud-side read model fed by change data capture, what staleness does each journey tolerate, and how do you build the cost case?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** every time a customer opens a screen in the banking app, the cloud services ask the old mainframe a dozen questions over a private line. That's slow, and the bank pays the mainframe more for every question. Balance checks, the thing customers do most, have become some of the most expensive.

**The everyday analogy:** at a cricket ground, the official scorer keeps the scorebook, and the big scoreboard copies it a few seconds later. Thousands of spectators read the board; nobody walks up to the scorer's box to ask the total. Where the analogy breaks: a scoreboard can't show runs still under review, but your read model can, as pending items, and it must remove them if the review goes the other way.

#### Architectural answer

**1. Root cause / core challenge**

Each screen pays twelve network trips plus twelve mainframe transactions. If the calls run in sequence, that's 96–132 ms of network alone, before mainframe time and queueing. In parallel, the screen waits for the slowest of twelve, so its p99 approaches each call's p99.9.

The cost problem is separate. Mainframe charges usually follow peak consumption, and digital reads (balance checks on app launch, pull-to-refresh) are often the largest share of that peak. Every new digital service adds reads to the most expensive compute the bank owns.

**How to prove it:** trace one screen across the backend-for-frontend, the integration layer and the mainframe transactions. Then take the mainframe capacity reports for the peak window and split consumption by transaction type, so you know what share of the peak is digital reads.

**2. Production architectural fix**

1. **Capture changes at the source.** Log-based change data capture on the core's databases publishes postings and balance changes to Event Hubs (Kafka endpoint) in Azure. The core is untouched; capture reads its logs.
2. **Build screen-shaped read models.** A projector maintains, per customer, an account-summary document (balances, last 50 transactions, pending items) in Cosmos DB, replicated to both Azure regions. One screen becomes one or two local reads.
3. **Keep writes on the mainframe.** Payments and transfers still go to the core synchronously. After a write, the digital service adds the transaction to the read model as **pending**, so users see their payment at once (read-your-writes). The CDC event later replaces it with the posted version.
4. **Set staleness per journey and show it:**

| Journey | Tolerated staleness (illustrative) | Source |
|---|---|---|
| Home screen balances | Up to 5 s at p99, with an "as at" time | Read model |
| Transaction list | Up to 30 s | Read model |
| Pending payment just made | Immediate | Write response plus pending overlay |
| Can I afford this payment? | None | Mainframe, inside the payment itself |
| Statements and documents | Hours | Read model or archive |

5. **Watch the batch window.** End-of-day posting can produce millions of changes in minutes, and CDC lag grows. Publish lag as a metric; when it exceeds a journey's tolerance, show the "as at" time prominently or route that journey back to the core.
6. **Reconcile daily.** Compare read-model balances with the core's end-of-day balances for every account; any difference alerts and triggers a rebuild from the event history.

```mermaid
flowchart LR
  APP["Mobile app"] --> BFF["Backend for frontend<br/>in Azure"]
  BFF -->|"reads, 1 to 2 calls"| RM["Azure Cosmos DB<br/>account summaries"]
  BFF -->|"payments only"| ER["ExpressRoute"]
  ER --> CORE["Mainframe core<br/>system of record"]
  CORE --> CDC["Log-based CDC"]
  CDC --> EH["Event Hubs"]
  EH --> PRJ["Projector"]
  PRJ --> RM
  REC["Daily reconciliation"] -.-> RM
  REC -.-> CORE
```

**The cost case,** per 1,000 screen views before and after:

- **Mainframe:** read transactions removed from the peak window, priced at the bank's internal rate. The saving is real only if digital reads drive the peak, which the capacity reports prove.
- **Network and latency:** twelve crossings become zero for reads, and screen p99 drops to local-read figures (illustrative: from 150+ ms to under 30 ms).
- **Added cost:** CDC tooling, Event Hubs, Cosmos DB RU/s in two regions, projector compute and the reconciliation job.

**Who decides:** the CIO and CFO jointly, as it moves cost from mainframe to cloud budgets. Operational-resilience and outsourcing owners must agree the copy's role: it's a read copy, and the core stays the system of record.

**3. Key trade-offs**

- **Staleness becomes a product decision:** "as at" timestamps and pending overlays must be designed, not bolted on.
- **CDC on a mainframe** is specialist work (record formats, ordering across files, initial load). Budget for it.
- **Mainframe savings** depend on the pricing model; some savings only appear once the peak itself falls.

**Where this stops working:** journeys that decide something with money, such as overdraft decisions or payment authorisation, need the authoritative balance and must stay on the core. And if most screens show data that changes in large batch runs, the read model's lag at those times may exceed what users accept.

**Edge cases and exceptions:**

- **Pending items can appear twice.** The posted CDC event must replace the pending entry. If the core assigns a new ID and no shared reference survives, the customer sees the payment twice. Carry one reference from the app to the core and into the CDC event.
- **Initial load and stream overlap.** The snapshot and the change stream cover some of the same postings. Record the log position before the snapshot, replay from there, and apply changes idempotently by posting sequence, so nothing is counted twice or skipped.

#### Follow-up question and quick answer

> **Follow-up:** A customer sees a balance in the app that disagrees with the ATM. What do you do?
>
> **Quick answer:** The app shows an "as at" time and pending items, so most cases explain themselves. Track the CDC lag at that moment and the reconciliation result for the account. If the read model is wrong, not just late, rebuild that account from the event stream and fix the projector, because a wrong balance is an incident.

> 🔗 **Go deeper:** [Q88. Balance cache meant to cut mainframe MIPS](#perf-m02/h-q88-balance-cache-meant-to-cut-mainframe-mips) · [Q199. Balance check crosses six teams and mainframe](#perf-m04/h-q199-balance-check-crosses-six-teams-and-mainframe) · [Services, messaging and change data capture](#db-story/h-services-messaging-and-change-data-capture)

### Q52. Writing every clip to seven regions

> **Scenario.** A short-video group runs one global Azure Cosmos DB account with multi-region writes across seven regions for all user content. Replicating every write everywhere now costs more than its compute, although 85% of content is only ever watched in its origin region, and two new markets demand in-country storage. Do you move to per-region accounts with selective global replication of popular content, and how do you redesign global trending and cross-region duets?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** every clip and every like is saved in seven data centres around the world, though most clips are only ever watched where they were made. The copying now costs more than the computers running the app. And two new countries want their users' clips kept at home.

**The everyday analogy:** a regional film is dubbed and released in every state's cinemas at once, though most such films only sell tickets at home. A smarter studio opens at home and widens the release when a film becomes a hit. Each state reports its takings nightly, and the national chart adds them up. Where the analogy breaks: widening a film release takes weeks, while promotion fires in minutes, but the first viewers abroad still pay the slow path.

#### Architectural answer

**1. Root cause / core challenge**

In Cosmos DB, the throughput you provision is reserved **in every region**: Learn's cost guide puts total provisioned throughput at T × N, where N is the number of regions, and storage is billed in each region too. Multi-region-write throughput is also priced differently from single-write throughput (check the pricing page). So with seven regions, every clip's metadata and every like and comment is stored seven times and written seven times.

Now apply the usage figure. If 85% of content is only watched where it was made, then about 85% of the six remote copies serve nobody. The account pays global prices for local data.

Residency makes it urgent. A single global account replicates everything to every region, so it can't honour "this market's content stays in-country" by design.

**How to prove it:** split cost by meter (RU/s per region, storage per region, inter-region transfer). Join view logs to content origin to get, per region, the share of reads served for content created elsewhere.

**2. Production architectural fix**

1. **Home content by origin.** Each user's content lives in an account for their home region or jurisdiction: single write region, plus one paired read region for disaster recovery. The two new markets get in-country accounts with no replicas outside the country.
2. **Keep a small global index.** A global container maps content ID to home region, with a popularity score. It's tiny compared with the content itself, so replicating it everywhere is cheap.
3. **Promote popular content, don't replicate all of it.** When views from other regions pass a threshold (illustrative: 1,000 views from outside the origin region in 10 minutes), a promoter copies the clip's metadata into a global "popular" container replicated to all regions. The video files themselves already go through the CDN. In-country markets are excluded from promotion unless local law allows it.
4. **Redesign trending around aggregates.** Each region counts views and engagement locally and ships **aggregates**, such as top-K lists and count sketches, every 10–30 seconds to a global trending service. That service merges them and publishes the global trending list back to every region. View counts aren't personal data, so they can move where content can't.
5. **Make duets reference, not copy.** A duet stores a reference to the original (content ID and home region) in the duetter's home account. Creating a duet fetches the original once across regions (illustrative: 100–250 ms, acceptable in a creation flow). If the duet becomes popular, promotion carries both pieces. The original creator is notified through a cross-region event.
6. **Migrate in phases:**
   - Phase 1: new markets start on in-country accounts.
   - Phase 2: create regional accounts and copy each region's content from the global account with the change feed, with dual reads during cut-over.
   - Phase 3: route writes by home region, then remove regions from the global account.

**Illustrative arithmetic:** today every write is carried by 7 regions. With origin homing (1 write region plus 1 DR replica) and 15% of content promoted to 7 regions, the average write is carried by about 2 + 0.15 × 5, so about 2.75 region-copies instead of 7. That's roughly 60% less replicated write and storage cost, before the global index and promotion overhead. Validate it with a cost model on real traffic.

**Who decides and how it's measured:** the CTO and CFO approve; the data platform board owns the "home by default, global by promotion" standard. Track cost per thousand uploads, the share of reads served from local copies, trending freshness, and residency audit results.

**3. Key trade-offs**

- **Viral lag:** the first viewers abroad pay a cross-region read until promotion fires. Pre-promote creators with known global audiences.
- **More accounts** mean more routing, capacity planning and failover runbooks.
- **Single-write regional accounts** give up local writes for travellers; their uploads go home.
- **Aggregated trending** is seconds stale rather than live.

**Where this stops working:** if most engagement becomes cross-region, for example the product pivots to a global following model where a large share of content is watched abroad, promotion becomes the norm. Then a global multi-region-write account for public content, with only residency-bound markets split out, is cheaper to run.

**Edge cases and exceptions:**

- **Count sketches overcount.** A count-min sketch never undercounts but can overcount, so a quiet clip that collides with popular ones can sneak into trending. Use the sketch to shortlist, then confirm the top-K with exact counts from the regions before publishing.
- **Duets outlive originals.** If the original is deleted, made private or blocked in a market, the duet's reference points at nothing. Resolve references through the global index at render time, and show a placeholder rather than an error.

#### Follow-up question and quick answer

> **Follow-up:** A clip from an in-country market goes viral worldwide. What happens?
>
> **Quick answer:** If local law allows public content to be served abroad, it's served through the CDN from the in-country origin, and only metadata promotion is blocked or allowed per the market's rules. If it doesn't allow it, viewers abroad stream from the in-country origin and accept the latency. Either way the decision is made by the market's data policy in the promoter, not by whoever is on call.

> 🔗 **Go deeper:** [Q683. A portal region add moves patient notes to Asia](#sa-m14/h-q683-a-portal-region-add-moves-patient-notes-to-asia) · [Q682. Multi-region writes or failover for an EU CRM](#sa-m14/h-q682-multi-region-writes-or-failover-for-an-eu-crm)

> **Mini-challenge:** *(Enterprise Architect)* A banking group's single Azure Cosmos DB account writes in West Europe, with read regions in North Europe and UK South, at 200,000 RU/s. Its card-spend screen in Singapore takes about 700 ms and makes four sequential reads, and traces show every one landing in West Europe. The platform board proposes adding four Asian read regions "to be safe". Predict the effect on latency and on provisioned throughput, and say what standard you would set instead.

<details><summary>Answer</summary>

Learn's median round trip from West Europe to Southeast Asia is about 169 ms, so four sequential reads cost about 676 ms: the 700 ms is almost pure distance. Adding regions moves no traffic by itself; the SDK reads from the write region unless the app sets its preferred regions ([Q45](#perf-m01/h-q45-new-read-regions-leave-sydney-at-310-ms)). So the screen may well stay at 700 ms.

The bill moves at once. Provisioned throughput is reserved in every region, T × N ([Q52](#perf-m01/h-q52-writing-every-clip-to-seven-regions)): 200,000 × 3 = 600,000 RU/s today, 200,000 × 7 = 1.4 million afterwards, about 2.3 times as much, plus storage in seven places.

Set a standard instead: add one Southeast Asia region (800,000 RU/s in total), make preferred regions part of the shared SDK configuration, collapse the four reads into one call, and prove locality from `CosmosDiagnostics`. Before card data is copied into Asia, get the data protection officer to confirm which jurisdictions allow it ([Q48](#perf-m01/h-q48-local-processing-rules-break-the-fraud-budget)).

</details>

## Check your understanding

1. **What saturates first when a creator with 48 million followers goes live on a follower container partitioned by `/creatorId`?**

<details><summary>Answer</summary>

The one logical partition holding that creator's edges. A logical partition, like a physical one, is capped at 10,000 RU/s, and provisioned throughput is split evenly across physical partitions, so the other 180 can't lend a single RU. At about 10 RU a write, that is about 1,000 follows a second. Prove it with `NormalizedRUConsumption` split by `PartitionKeyRangeId`: one range at 100%, the rest idle. See [Q1](#perf-m01/h-q1-celebrity-go-live-melts-one-follower-partition).

</details>

2. **An event store stamps every event from one identity column, and appends flatline at 18,000 a second while CPU sits at 40%. What saturates first?**

<details><summary>Answer</summary>

The last page of the clustered index. Every insert targets it, so threads queue on its latch (`PAGELATCH_EX` waits): they are waiting, not working, which is why the CPU looks idle. At about 50 µs per latch hold (illustrative), the page serialises at about 20,000 inserts a second. The same column also breaks correctness: identities are handed out at insert but become visible at commit, so projectors skip events. See [Q31](#perf-m01/h-q31-global-sequence-column-caps-event-appends).

</details>

3. **What happens if you scale a Cosmos DB container from 60,000 to 600,000 RU/s for a sale, then back down to 60,000?**

<details><summary>Answer</summary>

Beyond the instant ceiling, Cosmos DB must split to 60 physical partitions, which typically takes 4 to 6 hours. Scaling down is instant, but partitions don't merge, so 60,000 RU/s over 60 partitions leaves 1,000 RU/s each. A hot seller that had up to 10,000 RU/s of headroom now throttles at a tenth of the load, and the minimum you can set becomes 600,000 ÷ 100 = 6,000 RU/s. See [Q7](#perf-m01/h-q7-sale-morning-ru-scale-up-still-splitting-at-noon).

</details>

4. **What happens if you grow a Raft-based store from three to seven nodes to raise lease-write throughput?**

<details><summary>Answer</summary>

Throughput falls. Every write still goes through one leader, which now sends six copies instead of two, and the majority rises from 2 of 3 to 4 of 7, so each commit waits for a slower fourth-fastest replica. etcd's own guidance caps clusters at seven members and warns that larger ones write slower. Take the work off consensus instead: lease blocks of stock, or use a partitioned conditional decrement. See [Q18](#perf-m01/h-q18-consensus-store-caps-flash-sale-reservations).

</details>

5. **For timelines in a three-region Cassandra cluster with three replicas per region, would you choose QUORUM or LOCAL_QUORUM, and why? What about blocking a user?**

<details><summary>Answer</summary>

LOCAL_QUORUM for timelines: 2 of the 3 local replicas, a millisecond or two away. QUORUM needs 5 of all 9, so every request waits for remote replies, which is how p99 went from 9 ms to 160 ms. A second of cross-region staleness on a timeline is invisible to the reader. Blocks are different: write them with EACH_QUORUM, the only level that guarantees a majority in every region. See [Q14](#perf-m01/h-q14-cross-region-quorum-reads-wreck-timeline-latency).

</details>

6. **A follower taps a notification before the cross-region replica has the post. Would you gate the notification or send post reads to the primary, and why?**

<details><summary>Answer</summary>

Gate the notification. Carry the post's WAL LSN in the event, and release each region's notifications once that region's replica has replayed past it. Polling four replicas every 100 ms costs 40 queries a second; notifications arrive 1.5 to 3 seconds later, nobody notices, and primary load doesn't change. Sending reads to the primary grows its load with every follower. Keep a check-on-read with a short wait as the safety net. See [Q11](#perf-m01/h-q11-notification-opens-a-post-the-replica-lacks).

</details>

7. **Quick calculation: a feed gathers from 32 shards in parallel, and each shard answers within 10 ms 99% of the time. What share of feed requests waits on at least one shard's tail?**

<details><summary>Answer</summary>

A request is fast only if all 32 legs are, and 0.99^32 is about 0.725. So about 27.5% of requests, more than one in four, wait on at least one shard's p99; 10 ms is only the feed's p72 or so. Halving to 16 shards gives 0.99^16, about 0.85. The levers are fewer legs, hedged requests with a budget, or partial results. See [Q4](#perf-m01/h-q4-scatter-gather-across-64-shards-inflates-feed-p99).

</details>

8. **Quick calculation: a payments system runs 8,000 transfers a second with an 11 ms commit path. Synchronous replication adds 11 ms. If the number in flight can't grow, what throughput remains, and how many in flight would 6,500 a second need?**

<details><summary>Answer</summary>

Little's law: in flight = throughput × time. Today that is 8,000 × 0.011 = 88 transfers in flight. With 88 fixed and the time now 22 ms, throughput is 88 ÷ 0.022 = 4,000 a second: exactly the halving. Reaching 6,500 at 22 ms needs 6,500 × 0.022, about 143 in flight, which means removing the hot rows whose locks are held across the remote round trip. See [Q16](#perf-m01/h-q16-zero-data-loss-halves-instant-payment-throughput).

</details>

> **Module 1 is complete.** The answers continue in [Module 2 answers](#perf-m02).

## Sources

- [Cosmos DB partitioning and horizontal scaling](https://learn.microsoft.com/en-us/azure/cosmos-db/partitioning)
- [Cosmos DB hierarchical partition keys](https://learn.microsoft.com/en-us/azure/cosmos-db/hierarchical-partition-keys)
- [Cosmos DB global secondary indexes](https://learn.microsoft.com/en-us/azure/cosmos-db/global-secondary-indexes)
- [Cosmos DB global secondary indexes GA announcement (June 2026)](https://devblogs.microsoft.com/cosmosdb/announcing-general-availability-of-azure-cosmos-db-global-secondary-indexes/)
- [Cosmos DB best practices for scaling provisioned throughput](https://learn.microsoft.com/en-us/azure/cosmos-db/scaling-provisioned-throughput-best-practices)
- [Cosmos DB merge partitions (preview)](https://learn.microsoft.com/en-us/azure/cosmos-db/merge)
- [Cosmos DB redistribute throughput across partitions (preview)](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-redistribute-throughput-across-partitions)
- [Cosmos DB burst capacity](https://learn.microsoft.com/en-us/azure/cosmos-db/burst-capacity)
- [Cosmos DB consistency levels](https://learn.microsoft.com/en-us/azure/cosmos-db/consistency-levels)
- [Cosmos DB monitoring data reference](https://learn.microsoft.com/en-us/azure/cosmos-db/monitor-reference)
- [Azure network round-trip latency statistics](https://learn.microsoft.com/en-us/azure/networking/azure-network-latency)
- [Azure SQL Database resource management and log rate governance](https://learn.microsoft.com/en-us/azure/azure-sql/database/resource-limits-logical-server)
- [Azure SQL Database active geo-replication](https://learn.microsoft.com/en-us/azure/azure-sql/database/active-geo-replication-overview)
- [Azure SQL Database troubleshoot geo-replication redo lag](https://learn.microsoft.com/en-us/azure/azure-sql/database/troubleshoot-geo-replication-redo)
- [Azure SQL Database split-merge tool](https://learn.microsoft.com/en-us/azure/azure-sql/database/elastic-scale-overview-split-and-merge)
- [Cloud Services (classic) retirement, 31 August 2024](https://azure.microsoft.com/en-us/updates/cloud-services-retirement-announcement/)
- [Partitioned tables and indexes (SQL Server, Azure SQL)](https://learn.microsoft.com/en-us/sql/relational-databases/partitions/partitioned-tables-and-indexes)
- [Immutable storage for Azure Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview)
- [Elastic clusters in Azure Database for PostgreSQL](https://learn.microsoft.com/en-us/azure/postgresql/elastic-clusters/concepts-elastic-clusters)
- [Elastic clusters limitations FAQ](https://learn.microsoft.com/en-us/azure/postgresql/elastic-clusters/concepts-elastic-clusters-limitations)
- [Read replicas in Azure Database for PostgreSQL](https://learn.microsoft.com/en-us/azure/postgresql/read-replica/concepts-read-replicas)
- [PostgreSQL system administration functions (WAL LSN functions)](https://www.postgresql.org/docs/current/functions-admin.html)
- [The Tail at Scale, summary of hedged requests](https://blog.acolyer.org/2015/01/15/the-tail-at-scale/)
- [Azure Managed Instance for Apache Cassandra: introduction](https://learn.microsoft.com/en-us/azure/managed-instance-apache-cassandra/introduction)
- [Apache Cassandra: Dynamo architecture and consistency levels](https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html)
- [Azure Database for PostgreSQL: built-in PgBouncer](https://learn.microsoft.com/en-us/azure/postgresql/connectivity/concepts-pgbouncer)
- [Azure Database for MySQL: data-in replication](https://learn.microsoft.com/en-us/azure/mysql/flexible-server/concepts-data-in-replication)
- [Azure Database for MySQL: troubleshoot replication latency](https://learn.microsoft.com/en-us/azure/mysql/how-to-troubleshoot-replication-latency)
- [etcd FAQ: cluster size and write performance](https://etcd.io/docs/v3.6/faq/)
- [SQL Server and Azure SQL: optimized locking](https://learn.microsoft.com/en-us/sql/relational-databases/performance/optimized-locking)
- [SQL Server: transaction locking and row versioning guide (lock escalation)](https://learn.microsoft.com/en-us/sql/relational-databases/sql-server-transaction-locking-and-row-versioning-guide)
- [European Payments Council: SEPA Instant Credit Transfer](https://www.europeanpaymentscouncil.eu/what-we-do/sepa-instant-credit-transfer)
- [PostgreSQL: heap-only tuples (HOT)](https://www.postgresql.org/docs/current/storage-hot.html)
- [Azure Cosmos DB: partial document update (Patch API)](https://learn.microsoft.com/en-us/azure/cosmos-db/partial-document-update)
- [Azure Cosmos DB service quotas and limits](https://learn.microsoft.com/en-us/azure/cosmos-db/concepts-limits)
- [Azure Cosmos DB transactional batch](https://learn.microsoft.com/en-us/azure/cosmos-db/transactional-batch)
- [Azure Cosmos DB change feed](https://learn.microsoft.com/en-us/azure/cosmos-db/change-feed)
- [Azure Cosmos DB priority-based execution](https://learn.microsoft.com/en-us/azure/cosmos-db/priority-based-execution)
- [Azure Cosmos DB resilient SDK applications (429, 449, write timeouts)](https://learn.microsoft.com/en-us/azure/cosmos-db/nosql/conceptual-resilient-sdk-applications)
- [Azure Event Hubs quotas and limits](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-quotas)
- [Azure Event Hubs scalability: partitions and consumers](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-scalability)
- [Azure Event Hubs application groups (resource governance)](https://learn.microsoft.com/en-us/azure/event-hubs/resource-governance-overview)
- [Azure Event Hubs Capture](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-capture-overview)
- [CREATE INDEX: OPTIMIZE_FOR_SEQUENTIAL_KEY and last-page insert contention](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-index-transact-sql)
- [Azure SQL Database single database vCore resource limits (Hyperscale log rate)](https://learn.microsoft.com/en-us/azure/azure-sql/database/resource-limits-vcore-single-databases)
- [SQL ledger digest management](https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-digest-management)
- [Azure AI Search (Foundry IQ) service limits](https://learn.microsoft.com/en-us/azure/search/search-limits-quotas-capacity)
- [Azure AI Search indexer scheduling](https://learn.microsoft.com/en-us/azure/search/search-howto-schedule-indexers)
- [Azure AI Search Azure SQL indexer and change detection](https://learn.microsoft.com/en-us/azure/search/search-how-to-index-sql-database)
- [Azure Machine Learning managed feature store](https://learn.microsoft.com/en-us/azure/machine-learning/concept-what-is-managed-feature-store)
- [Kusto IngestionBatching policy](https://learn.microsoft.com/en-us/kusto/management/batching-policy)
- [Azure Data Explorer streaming ingestion](https://learn.microsoft.com/en-us/azure/data-explorer/ingest-data-streaming)
- [Azure Front Door cache purge](https://learn.microsoft.com/en-us/azure/frontdoor/cache-purge)
- [Azure Front Door caching](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-caching)
- [Regulation (EU) 2021/784 on terrorist content online (one-hour removal)](https://eur-lex.europa.eu/eli/reg/2021/784/oj)
- [ESMA Q&A: MiFID II record-keeping five years, up to seven on request](https://www.esma.europa.eu/node/204124)
- [Apache Kafka 3.9.0 release announcement (tiered storage production-ready)](https://kafka.apache.org/blog/2024/11/06/apache-kafka-3.9.0-release-announcement/)
- [MIN_ACTIVE_ROWVERSION (Transact-SQL)](https://learn.microsoft.com/en-us/sql/t-sql/functions/min-active-rowversion-transact-sql)
- [Cosmos DB: configure global distribution and preferred regions](https://learn.microsoft.com/en-us/azure/cosmos-db/tutorial-global-distribution)
- [Cosmos DB .NET SDK v3 connection configuration](https://learn.microsoft.com/en-us/azure/cosmos-db/tune-connection-configurations-net-sdk-v3)
- [Cosmos DB conflict resolution policies](https://learn.microsoft.com/en-us/azure/cosmos-db/conflict-resolution-policies)
- [Cosmos DB: optimise cost for multi-region deployments](https://learn.microsoft.com/en-us/azure/cosmos-db/optimize-cost-regions)
- [Reliability in Azure Cosmos DB (RPO, failover, PPAF)](https://learn.microsoft.com/en-us/azure/reliability/reliability-cosmos-db)
- [Cosmos DB change feed modes](https://learn.microsoft.com/en-us/azure/cosmos-db/change-feed-modes)
- [Cosmos DB pricing](https://azure.microsoft.com/pricing/details/cosmos-db/)
- [Managed Instance for Apache Cassandra versus Cosmos DB for Apache Cassandra](https://learn.microsoft.com/en-us/azure/cosmos-db/cassandra/choose-service)
- [Managed Instance for Apache Cassandra: hybrid cluster quickstart](https://learn.microsoft.com/en-us/azure/managed-instance-apache-cassandra/configure-hybrid-cluster)
- [Managed Instance for Apache Cassandra: dual-write proxy live migration](https://learn.microsoft.com/en-us/azure/managed-instance-apache-cassandra/dual-write-proxy-migration)
- [Cosmos DB for Apache Cassandra: live migration with a dual-write proxy and Spark](https://learn.microsoft.com/en-us/azure/cosmos-db/cassandra/migrate-data-dual-write-proxy)
- [Mirroring in Microsoft Fabric (sources, latency, cost)](https://learn.microsoft.com/en-us/fabric/mirroring/overview)
- [Azure Synapse Link for Cosmos DB (no longer supported for new projects)](https://learn.microsoft.com/en-us/azure/cosmos-db/synapse-link)
- [Azure SQL change event streaming overview (preview)](https://learn.microsoft.com/en-us/sql/relational-databases/track-changes/change-event-streaming/overview)
- [Services excluded from the EU Data Boundary (Front Door and CDN)](https://learn.microsoft.com/en-us/privacy/eudb/eu-data-boundary-excluded-services)
- [General Court dismisses the Latombe challenge to the EU-US Data Privacy Framework](https://iapp.org/news/a/european-general-court-dismisses-latombe-challenge-upholds-eu-us-data-privacy-framework)
- [SEC Rule 15c3-5 market access rule (17 CFR 240.15c3-5)](https://www.ecfr.gov/current/title-17/chapter-II/part-240/subject-group-ECFRc8401dcba174f73/section-240.15c3-5)
