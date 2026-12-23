---
title: Module 1 answers · Database and data architecture performance (Q1–Q52)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full architectural answers to the Module 1 performance engineering scenarios at Solution Architect and Enterprise Architect level, covering sharding and partitioning, replication lag and consensus, hot accounts and contended stock, CQRS and projection lag, polyglot persistence, and global read and write locality, each with the root cause, the production fix, the trade-offs and where the fix stops working, and a bar-raiser follow-up.
---

This page answers 52 questions about making databases fast when load is very high. Most of the problems start with one busy key, row, partition or copy. Learn to find that limit first, and the fix becomes much clearer.

## Learning objectives

After reading this page, you'll be able to:

- Find the part of a data system that fills up first, such as a partition, row or log.
- Choose partition keys, counters and read copies that suit how data is read and written.
- Explain the cost of replication, consistency levels and writing in more than one region.
- Compare production fixes and say where each one stops working.

## In short

This page has the full answers to Module 1 of the performance engineering interview bank. The questions cover:

- sharding and partitioning (splitting data over many servers);
- replication lag (copies being behind) and consensus (copies agreeing);
- busy accounts and busy stock rows;
- CQRS (separate models for writing and reading) and read copies that lag;
- using several kinds of database together;
- keeping reads and writes close to users worldwide.

The examples come from banking, e-commerce and social networks.

**All 52 answers are here: Q1–Q52.** 30 are for Solution Architect level and 22 for Enterprise Architect level. Each answer says which. The next module continues in [Module 2 answers](#perf-m02). The titles are also listed in the [master index](#perf-index/h-module-1-database-and-data-architecture-performance-q1-q52).

Product behaviour, defaults, limits, versions and dates were checked in December 2026. They were checked against Microsoft Learn and other official documents, and those pages are listed under Sources.

- Where a question assumes something the documents do not confirm, the answer says so.
- Anything that could not be confirmed is marked "check the current docs".
- Code marked "shape only" shows the idea. It is not a tested script.
- Times, volumes and ratios that are not in a question are illustrative (examples).
- No prices are given, apart from the figures in the questions.
- All companies and numbers in the questions are made up.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production problem, word for word from the index. |
| **Level and domain** | Solution Architect or Enterprise Architect, and the industry. |
| **In plain English and analogy** | The problem without technical words. Then an everyday scene that works the same way, and where that comparison stops working. |
| **1. Root cause / core challenge** | The part that fills up first and the hidden limit or link. How to prove it with a metric, trace, query or load test. |
| **2. Production architectural fix** | First reduce the harm, then the lasting fix, then the safety rule. Enterprise Architect answers add the standard, funding or control that makes it last across teams. |
| **3. Key trade-offs** | What the fix costs, ending with where it stops working. |
| **Edge cases and exceptions** | Unusual inputs, races and platform exceptions that change the answer, and what to do about each. |
| **Follow-up** | The interviewer's next question, with a 2–3 sentence answer. |

Some root-cause parts end with a **worked example** that uses the question's numbers. Each section ends with a **mini-challenge**, and the page ends with a quiz of eight questions.

> **Interview tip:** Say your answer out loud before you read. Spend 30 seconds naming the part that fills up first, with a number. Spend two minutes on the fix, in order, and 30 seconds on trade-offs. Interviewers notice when you ask for a bigger SKU (server size) before you name the real limit.

## Sharding and partitioning strategy (Q1–Q9)

### Q1. Celebrity go-live melts one follower partition

> **Scenario.** A short-video social app stores follower edges (who follows whom) in Azure Cosmos DB. The partition key (the field that decides where data lives) is `/creatorId`. A creator with 48 million followers goes live. All follow writes and follower-count reads now hit one logical partition (the data for one key value). One logical partition cannot go above 10,000 RU/s (request units per second). Follow p99 rises from 12 ms to 2.4 s, and 40% of requests are throttled (refused for now). The other 180 physical partitions do nothing. How do you re-key the edge store for both writes and reads? How much fan-out (extra calls) does each option cost?

> **The idea:** A partition key decides which part of the database does the work. If all traffic shares one key value, adding capacity elsewhere doesn't help.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** one very popular creator goes live. Every "follow" tap for that creator waits at one small part of the database, while the rest does nothing. Fans see a spinning button and give up. The creator's biggest moment, which should bring new users, looks broken.

**The everyday analogy:** a cricket ground has 181 entry gates. But the ticket rule sends every fan of the star batter through Gate 7. On match day, Gate 7 has a very long queue while 180 gates are empty. More staff for the ground does not help, because they stand at other gates. The fix is to send fans by their own seat number, which spreads them over every gate.

Where the comparison stops working: a real worker can walk over to Gate 7. But Cosmos DB can never give one logical partition more than 10,000 RU/s, however much you pay.

#### Architectural answer

**1. Root cause / core challenge**

The key suits only one kind of read ("list this creator's followers") and nothing else. Microsoft Learn is clear:

- a physical partition (one server's share) serves at most 10,000 RU/s;
- a logical partition lives on exactly one physical partition;
- so **a logical partition has the same 10,000 RU/s limit**.

The throughput you buy is split equally over physical partitions. So the budget of the other 180 partitions can never help this creator.

Do the maths (illustrative; measure the real cost of each request).

- A small indexed write of one follow costs about 10 RU.
- So the limit is about 1,000 follows a second for one creator.
- A go-live burst of 4,000 follows a second needs 40,000 RU/s. That is four times the limit.

Also, the follower count is probably a `COUNT` over the same partition. Each one reads millions of follow records in the very partition that the writes need. The 2.4 s p99 comes from the SDK (client library) retrying again and again after 429 (too many requests) errors.

One trap: **hierarchical partition keys alone do not fix this.** Hierarchical partition keys (HPK) are keys with levels. Learn says HPK keeps all items with the same first-level key on one physical partition, until size forces a split at 50 GB.

Forty-eight million records of about 300 bytes are about 14 GB. So `/creatorId` then `/followerId` would still be on one 10,000 RU/s partition.

**How to prove it:** split the `NormalizedRUConsumption` metric by `PartitionKeyRangeId`. One range is at 100% and the rest are near zero. `CDBPartitionKeyRUConsumption` names the busy key.

**2. Production architectural fix**

Separate the three ways the data is used. Each one gets the key that suits it.

1. **Reduce the harm first.** Serve the count from a cache with a 5-second TTL (lifetime). Remove every `COUNT` query from the request path.
2. **Writes: use the follower as the key.** Partition `follows` by `/followerId`, and set `id` to the `creatorId`. A go-live burst comes from millions of different followers, so it spreads over all 181 partitions by itself. "Am I following this creator?" becomes a point read (one item by key) of about 1 RU.
3. **Follower list: a second copy in buckets.** Store a field `creatorBucket = creatorId + "-" + (hash(followerId) mod 64)` on each record. Build a global secondary index (a second copy with another key, GA since June 2026) partitioned on `/creatorBucket`. You write only to the source container. The platform updates the index from the change feed (stream of changes). To list all followers for notifications, you run 64 targeted queries. That is fine, because this is a background job.
4. **Counts: split counters.** A change feed processor adds up follows and unfollows. Every second it adds the change to one of 16 counter items per creator (`count-{creatorId}-{k}`). Reading the total is 16 point reads, about 16 RU. Cache the result for a few seconds. Show "48.2M", which is what the screen wants anyway.
5. **Safety rule.** Alert when any partition key range stays above 80% normalised RU for 5 minutes. Load-test a go-live with 48 million followers.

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

Use a stable hash. Never use `string.GetHashCode()`, which gives different results in different processes.

**3. Key trade-offs**

| Path | Option | Fan-out cost | What you give up |
|---|---|---|---|
| Write | Key by `followerId` | 1 write plus index update | Follower list is only correct after a short delay |
| Follower list | GSI with 64 buckets | 64 queries per full list | Index RU and storage; 50-100% extra cost on replaces and deletes |
| Count | 16 split counters | 16 point reads, cached | Count is about 1-5 s behind |
| Count | One counter item | 1 read | Creates the busy spot again at 10,000 RU/s |

The number of buckets is a trade-off. With 64 buckets, the busiest creator's limit is about 640,000 RU/s. But every small creator also pays 64 queries for each list. Some teams use buckets only for creators above a set number of followers.

**Where this stops working:** one follower may write at a very high rate (bots that follow thousands of accounts a second). Then the follower key becomes the busy spot. At that point, you need limits on who gets in and rate limits at the API, not new keys.

**Edge cases and exceptions:**

- **Unfollows that never arrive.** In latest-version mode, the change feed does not show deletes. So a fully deleted follow record never reaches the counter, and the count only goes up. Mark unfollows as soft deletes (flagged, with a short TTL), or read the feed in "all versions and deletes" mode.
- **Changing the number of buckets later.** Going from 64 to 128 buckets changes `hash mod n` for about half the records. Write a second field next to the first and build a second index from it. Move readers when it has caught up. Never recalculate buckets in place.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep `/creatorId` and just raise RU/s or turn on burst capacity?
>
> **Quick answer:** Extra RU/s goes to the other physical partitions, never above 10,000 RU/s for one logical partition. Burst capacity only works for partitions set below 3,000 RU/s. It bursts to 3,000 RU/s at most and is not guaranteed. Neither changes the limit. Only the key does.

> 🔗 **Go deeper:** [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem) · [Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys) · [Q658. One votes document throttles a live quiz](#sa-m14/h-q658-one-votes-document-throttles-a-live-quiz)

### Q2. Resharding orders from 16 to 64 before peak

> **Scenario.** A fashion marketplace stores orders in 16 Azure SQL databases, split by hash. The client uses a shard map (a list of which database holds what). The Black Friday forecast is nine times today's 4,000 orders a second. The busiest shard already peaks at 78% of its log write rate. The team must reach 64 shards in six weeks. No write freeze may be longer than 30 seconds. How do you plan the split, the dual-routing period and the cut-over? How do you prove there is enough spare capacity before the event?

> **The idea:** Resharding means moving live data to more databases while the system keeps running. First check that the new shard count is really enough for the peak.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the order system is about to get nine times busier. Its busiest database is already close to its write limit. If the team misses the date, checkout will be very slow on the biggest day of the year. Adding databases is not the hard part. Moving live orders while people keep buying is.

**The everyday analogy:** a busy library moves into a building four times bigger. It cannot close for a month. So it moves one group of shelves each night, and the catalogue says which building holds each group. The old building refuses returns for moved books and sends you across the road.

Where the comparison stops working: books do not change in the van, but your orders do. So each range must receive the latest changes before the switch.

#### Architectural answer

**1. Root cause / core challenge**

First, check whether 64 shards are enough. On their own, they are not.

- Peak: 9 × 4,000 = **36,000 orders a second**.
- Load per shard rises 9 ÷ 4 = **2.25 times** (nine times the traffic over four times the shards).
- The busiest shard is at 78% of its log rate today. So it reaches 0.78 × 2.25 = **about 176%**. Azure SQL limits the log rate by slowing log writing (the wait type is `LOG_RATE_GOVERNOR`). So orders queue and p99 jumps long before the CPU looks busy.

To finish at 60% log rate with some spare room, the busiest shard needs 0.78 × 9 ÷ 0.6 = **11.7 times** today's log capacity per shard. The split gives only 4 times. The rest must come from:

- bigger shards (a higher log rate per database; Hyperscale, for example, publishes 100 or 150 MiB/s, depending on hardware);
- fewer log bytes per order;
- or fixing uneven load.

First find out why one shard is busier than average. A very popular seller, or a badly spread hash range, will move with the split.

**How to prove it:** check `avg_log_write_percent` in `sys.dm_db_resource_stats` for each shard, and `LOG_RATE_GOVERNOR` waits at peak.

**2. Production architectural fix**

1. **Split each hash range into four.** For example, old shard 3 feeds new shards 3, 19, 35 and 51. One quarter stays where it is, so only three quarters move. Now also move to about 4,096 virtual buckets (small logical slices) in the shard map. Then the next reshard only changes the map and needs no new hashing.
2. **Do not rely on the split-merge tool.** Learn still describes it. But it runs as Azure Cloud Services web and worker roles, and the Cloud Services (classic) model was retired on 31 August 2024. So check whether you can still install it. Build your own tool that copies and then catches up:
   - copy each moving range to its new shard in bulk;
   - stream changes with change tracking or CDC (change data capture) until the target is only seconds behind.
3. **Block writes to the wrong owner.** Each shard holds a small `range_ownership` table. The insert procedure refuses writes for ranges it does not own. A client with an old map gets a "moved" error, reloads the map and retries. This makes the changeover safe, because only one owner can ever accept writes.
4. **Switch one range at a time**, at night:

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

   Forty-eight ranges move, four to eight a night, which takes about two weeks. Each move can be undone with one command, until the old copy is deleted a week later.

5. **Close the rest of the gap.** Move every shard to the size with the log rate your sums need. Write fewer log bytes per order: drop unused indexes, compress rows and move the order event audit record to a store that only adds rows.
6. **Prove the spare capacity (week 5).** Replay traffic shaped like production, with real uneven sellers and customers, at 1.2 × 36,000 = 43,200 orders a second. To pass:
   - every shard stays below 70% log write;
   - order write p99 stays within budget;
   - `LOG_RATE_GOVERNOR` waits stay below a set level.

   Stop one shard's primary during the test and record the recovery. Week 6 is a change freeze (no changes allowed).

Some reports may use elastic query against the shard map manager (`SHARD_MAP_MANAGER` data sources). If so, plan a replacement: Learn says support for that mode ends on 31 March 2027.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Switch one range at a time | Each range is frozen under 30 s | Two weeks of night work |
| Ownership table in each shard | Old clients cannot damage data | One extra lookup per write |
| Bigger shards as well as more shards | Reaches 11.7 times capacity | Higher cost per shard |
| 128 shards instead | Smaller units | Twice the work, and more calls for reports across shards |

**Where this stops working:** one seller or key alone may need more log rate than one shard has. Then more splitting does not help. That key needs its own smaller shards, or a write path that only adds rows.

**Edge cases and exceptions:**

- **Transactions that cross the change of owner.** A batch job may open a transaction before ownership is removed and try to commit after. "Drain" must mean waiting for, or stopping, open transactions on that range before the new shard gets ownership.
- **ID numbers per shard.** If order IDs come from each shard's own `IDENTITY` column, copied rows can clash with new rows on the target. Change to globally unique IDs, or sequences with separate ranges, before the first move.

#### Follow-up question and quick answer

> **Follow-up:** Why not write to both old and new shards during the move instead of blocking writes?
>
> **Quick answer:** Writing twice without one shared transaction makes the two copies differ when one write fails. You would have to fix the differences while preparing for the peak. One owner per range, streaming changes and a short blocked switch give the same availability with one correct copy.

> 🔗 **Go deeper:** [Resharding without downtime](#sd-replication-sharding/h-resharding-without-downtime) · [Azure SQL sharding: the shard map](#sd-replication-sharding/h-azure-sql-sharding-the-shard-map) · [Q561. Log rate ceiling throttles a call-record loader](#sa-m12/h-q561-log-rate-ceiling-throttles-a-call-record-loader)

### Q3. Account history query fans out to 32 shards

> **Scenario.** An instant-payments processor spreads its payments table by `payment_id` on an Elastic cluster in Azure Database for PostgreSQL. A lookup of one payment takes 3 ms. But one query asks for "all payments for this account in the last 90 days". It fans out to all 32 shards, runs 6,000 times a second and has a p99 of 1.8 s. It takes so many connections that the authorisation path has too few. Do you spread the data by account, keep it next to the accounts table, or keep a second copy spread differently? What does each choice do to the busiest accounts?

> **The idea:** A sharded table is fast only when the query includes the distribution key. Any other query must ask every shard, and that uses work and connections on all of them.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a customer asks for the last 90 days of payments, and the database must search all 32 of its parts. These searches take the connections that card payments need. So a payment in a shop gets slow because someone else opened a statement screen.

**The everyday analogy:** a post office at Diwali sorts every parcel by tracking number into 32 bins. A customer asks for "everything for me", so a clerk walks to all 32 bins. When many clerks do this at once, nobody is left to serve the express counter.

Where the comparison stops working: the database searches the 32 bins at the same time, not one by one. So the cost shows as held connections and a slow bin, not as walking time.

#### Architectural answer

**1. Root cause / core challenge**

Elastic clusters are managed Citus (a tool that spreads PostgreSQL over many nodes). A query that filters on the distribution column goes to one shard. Any other query runs on all shards at once. So 6,000 history queries a second become **6,000 × 32 = 192,000 shard tasks a second**.

Little's law (work in progress = arrivals per second × time each takes) explains why other work waits.

- Say the average history query takes 0.4 s (illustrative, compared with the 1.8 s p99).
- Then about 2,400 history queries are running at once.
- Each can hold connections to several worker nodes.

Authorisation uses the same nodes, pooler and connection limits, so it waits behind them. On every query, the slowest of 32 shards sets the time (see Q4 for the maths).

The real mistake is a key chosen for writes (`payment_id` spreads inserts very well) without asking which reads matter.

**How to prove it:** look at `pg_stat_activity` on the coordinator and workers, grouped by `application_name` and query. Compare the connections held by history with those held by authorisation. Run `EXPLAIN` on the history query: it shows one task per shard.

**2. Production architectural fix**

1. **Put a wall around history now.** Give history its own database role and a pool with a fixed limit. For example, allow 200 connections through the PgBouncer (connection pooler) endpoint on port 8432, and keep a reserved pool for authorisation. Add a statement timeout. Return only the first page (`LIMIT 50` with keyset pagination, which continues from the last item). Authorisation recovers within the hour, even while history stays slow.
2. **Skip old months.** Partition the distributed payments table by month. Then the 90-day query reads three monthly parts per shard, not seven years.
3. **Phase 1: a second copy keyed by account.** Create `payments_by_account`, spread by `account_id` and stored next to `accounts` (co-located). Fill it from the outbox or logical replication. History now uses one shard: 32 times fewer tasks. Authorisation code does not change. You can separate it further on the cluster's read replica (Learn: one replica is supported today).
4. **Phase 2: keep the main table next to accounts.** Authorisation may need the account balance and the payment in one transaction. If so, spread `payments` by `account_id`, co-located with `accounts`. Then:
   - a debit and its payment row are saved in one shard transaction;
   - put the account's hash bucket inside the payment reference. A lookup by `payment_id` then still goes to one shard: 3 ms becomes about 3 to 4 ms, not a search of all shards.

   Moving a large live table to a new key is heavy work. Practise on a copy. Check the current docs for which Citus functions (such as `alter_distributed_table`) work online on elastic clusters.

```sql
-- shape only - check the current docs
SELECT create_distributed_table('payments_by_account',
       'account_id', colocate_with => 'accounts');
SELECT payment_id, amount, created_at
FROM payments_by_account
WHERE account_id = $1 AND created_at >= now() - interval '90 days'
ORDER BY created_at DESC LIMIT 50;
```

5. **Safety rule.** Track the share of queries that go to many shards. Alert if any query type above 100 queries a second uses more than one shard.

**What happens to the busiest accounts.** Say a payment company's settlement account has 3% of all payments (illustrative). With an account key, 3% of traffic goes to one shard, plus everything else that hashes there. The rebalancer (the tool that evens out load) moves whole shards, not rows, so it cannot split one account. Options:

- move that shard to a quieter node;
- put the account on its own shard, if the tenant isolation function is supported (check the current docs);
- serve huge accounts' history from a separate read copy with another key, such as `(account_id, day)`.

**3. Key trade-offs**

| Option | History query | Hot accounts | Cost |
|---|---|---|---|
| Keep `payment_id`, only limit history | Still goes to all 32 | Spread very well | Cheapest; p99 stays high |
| Second copy by account | 1 shard | One shard per huge account | Every write twice, seconds of delay, storage |
| Re-spread and co-locate | 1 shard, local joins | A huge account stays on one shard for everything | Risky move; best in the long term |

The copy is slightly behind, so a customer who just paid may not see the payment. Add the session's own recent payment IDs from the main path.

**Where this stops working:** one account's write rate may get close to a single node's limit. Then keeping data together by account fails for that account. It needs sub-accounts or a separate ledger design (see Q19).

**Edge cases and exceptions:**

- **Back-dated payments.** Chargebacks and corrections can carry an old `created_at`. They may fall in a monthly partition you have already removed for archiving. Keep partitions attached for the whole correction period, and alert on inserts into closed months.
- **"Last 90 days" at midnight.** `now() - interval '90 days'` is a moving moment, not 90 calendar days. So a customer just after midnight in their own time zone sees only part of the first day. If the product means calendar days, find the start of that day in the customer's zone and turn it into a timestamp. Skipping of old partitions then still works.

#### Follow-up question and quick answer

> **Follow-up:** Elastic clusters can grow to 20 nodes from the portal. Why not add nodes?
>
> **Quick answer:** Queries that search everywhere still touch every shard. So more nodes add capacity but do not reduce tasks per query, and the slowest shard still sets the time. Learn also says you cannot shrink an elastic cluster today, so the cost cannot be undone.

> 🔗 **Go deeper:** [Cross-shard queries and transactions](#sd-replication-sharding/h-cross-shard-queries-and-transactions) · [Q649. Whale tenant pins one node despite rebalancing](#sa-m13/h-q649-whale-tenant-pins-one-node-despite-rebalancing) · [Q648. Scale up, replicas or Elastic clusters for 2,000 tenants](#sa-m13/h-q648-scale-up-replicas-or-elastic-clusters-for-2-000-tenants)

### Q4. Scatter-gather across 64 shards inflates feed p99

> **Scenario.** A social network ranks each user's feed. On every feed request, it collects candidate posts from 64 shards of its feature store. Each shard answers with a p99 of 15 ms. Yet building the feed has a p99 of 140 ms, because every request waits for the slowest shard. The team added shards to store less on each node, and it got worse. Explain the tail-amplification maths (why more calls make slow requests more common). Then choose: fewer larger shards, hedged requests (send a second copy of a slow call), splitting by viewer, or returning partial results.

> **The idea:** A request that asks many shards is as slow as the slowest one. So the more shards you ask, the more often a user sees a slow answer.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** each feed is built from 64 small answers, and it cannot be shown until the slowest one arrives. Each piece is fast on its own. But with 64 of them, something is almost always slow. So users stare at a loading screen and leave.

**The everyday analogy:** a restaurant kitchen on a busy Friday serves a table of 64. The waiter carries nothing out until every plate is ready, so one late dessert delays everyone. Hedging is asking a second chef to start the same dish when the first is late. Partial results means serving 60 plates now and the rest when ready.

Where the comparison stops working: you can see a late dish, but a shard's pause is random and hidden on its own dashboard. Also, the maths assumes the 64 calls are independent. A shared clean-up schedule silently breaks that.

#### Architectural answer

**1. Root cause / core challenge**

A request that asks all shards is as slow as its slowest answer. Suppose each shard answers in under 15 ms 99% of the time, and shards do not affect each other:

- the chance that **all 64** answer under 15 ms is 0.99^64 = **0.53**;
- so **47% of feed requests** wait for at least one shard's slow case. The shard's p99 is now about the feed's **median**;
- for the feed's p99 to be 15 ms, each shard would need 0.99^(1/64) = 0.99984, so a **p99.984** of 15 ms.

The 140 ms feed p99 is the shard's p99.98. It comes from garbage collection pauses, compactions (file clean-ups) and noisy neighbours. No dashboard for one shard shows this.

More shards make it worse. With 128 shards, only 0.99^128 = **28%** of requests avoid every shard's slow case. With 16 shards, 85% do. Less data per node gained nothing, because the number of calls sets the delay, not the size of each shard.

**How to prove it:** trace one feed request with one span (timed step) per shard call. Plot the feed delay against the slowest child span: they move together. Compare a shard's p99.98 with the feed's p99.

**2. Production architectural fix**

1. **Set a time limit and accept partial results (at once).** Give the collection step a 25 ms limit and rank whatever has arrived. Feeds can miss some posts; money cannot. Record which shards were missed. Compare the posts found and user engagement with the full set, so the product team owns the quality cost.
2. **Send a backup request for slow shards (hedging).** Each shard needs at least two copies. Send the backup to another copy only when the first has waited longer than the shard's p95, about 8 ms here. Dean and Barroso's "The Tail at Scale" suggests exactly this wait, which limits extra load to about 5%. Cancel the slower one. Never hedge calls that are not safe to repeat.
3. **Fix the shard's slow cases at the source.** Common causes are garbage collection (move to server GC with tuning), background compaction at peak and very large replies. Each p99.9 millisecond you remove at a shard removes much more from the feed.
4. **Call fewer shards (the lasting fix).** Do not ask 64 shards on every request. Prepare candidate posts for each viewer in advance:
   - for normal authors, copy the post to each follower's candidate store when it is written (one shard read per feed);
   - for celebrity authors, collect their posts at read time from a small cache.

   This is the hybrid feed model. It turns 64 calls into 1 to 3 reads.
5. **Use fewer, bigger shards only if you cannot change the key.** Going from 64 to 16 raises the chance that all are fast from 53% to 85%. But each shard does four times the work per request. That helps only if the shard's p99 does not grow.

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
| Partial results at a time limit | p99 cannot pass the limit | Some posts missed; needs quality measures |
| Hedging at p95 | Removes most slow cases | About 5% more load; needs copies and safe repeats |
| Split by viewer instead | Removes the many calls | Many more writes; special logic for celebrities; storage |
| Fewer bigger shards | Fewer calls | More harm if one fails; each shard's p99 may rise |

**Where this stops working:** hedging fails when slowness happens everywhere together. For example, all copies pause on the same clean-up schedule or are all overloaded. Then extra requests make the overload worse. Drop some work and fix the shared cause.

**Edge cases and exceptions:**

- **A time limit below a cold shard's p99.** Just after a release, caches are empty and most shards miss 25 ms, so most feeds are almost empty. Link the limit to the share of posts found. Below a set share, allow more time or serve the last cached feed.
- **Cancel that does not cancel.** The slower shard may ignore the cancel and finish anyway. Then hedging adds load and saves none. Check that the shard stops work when the caller leaves.

#### Follow-up question and quick answer

> **Follow-up:** Hedging doubles requests to slow shards during an overload. How do you stop it making things worse?
>
> **Quick answer:** Give it a budget. Limit hedges to a fixed share of traffic, such as 5%, with a token bucket. Turn hedging off when shard load or queue length passes a limit. Send the hedge only to a different copy, and cancel the other as soon as one answer arrives.

> 🔗 **Go deeper:** [Hedged requests: taming tail latency](#sd-resilience/h-hedged-requests-taming-tail-latency) · [Fan-out on write vs fan-out on read vs hybrid](#sd-case-news-feed/h-deep-dive-1-fan-out-on-write-vs-fan-out-on-read-vs-hybrid) · [Q192. Eighty-shard fan-out turns p99 into p50](#perf-m04/h-q192-eighty-shard-fan-out-turns-p99-into-p50)

### Q5. One shard key for a decade of core banking

> **Scenario.** A retail bank is moving its mainframe core to Azure. It must pick one shard key for 40 million accounts. 30 product teams will build on this key for ten years. The mainframe splits data by branch. The platform team suggests customer ID, and payments wants account ID. Also, 7% of customers share joint accounts across branches. Every night, interest must be added to every account within four hours. How do you choose the key and control its use across the company? What performance evidence ends the argument?

> **The idea:** A shard key decides which rules one database transaction can protect. Choose it around the rule that must never break, and build other views as copies.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank must decide once how to split 40 million accounts across many databases, and 30 teams will build on that choice for ten years. A bad choice makes the nightly interest run late and payments slow. Every fix would then be a move lasting many years.

**The everyday analogy:** a hospital chooses how to file patient records: by ward, by family or by patient number. Filed by ward, the folder must follow the patient each time they change bed. Filed by family, a child of separated parents belongs in two drawers. Filed by patient number, each folder has one home, and a family card points to it.

Where the comparison stops working: a hospital can copy a folder. A ledger cannot keep two copies of one balance that both accept changes. That is why the key must follow the rule that must never break.

#### Architectural answer

**1. Root cause / core challenge**

A shard key decides **which rule can be enforced inside one database transaction**. In a core ledger, the rules that must never break are for each **account**. An entry and its balance change are saved together, and the account does not go below its overdraft limit.

Everything else, such as customer views and branch reports, can be a read model (a copy built for reading).

Test each choice against that:

- **Branch.** It copies the mainframe, but it is uneven: a city-centre branch can be 50 times a village branch. Branches merge and close, and customers move. The 7% of joint accounts across branches have no single home. The interest run finishes only when the biggest branch finishes.
- **Customer ID.** Good for "my accounts" screens. But a joint account has two or more owners, so someone must pick a "main owner". In business banking, one company with thousands of accounts becomes a huge customer (a "whale").
- **Account ID.** Every entry and balance change stays on one shard. Hashing spreads accounts evenly. Joint accounts are no problem, because the account has one home and its owners do not matter. Customer views need many shards, unless you serve them from a read model.

Interest maths:

- 40 million accounts in 4 hours is 40,000,000 ÷ 14,400 s = **about 2,800 accounts a second**.
- With 64 shards split by account hash, that is about 45 a second each. This is very easy, and all finish at about the same time.
- With a branch key, the biggest branch sets the finish time, not the average.

**2. Production architectural fix**

1. **Decide the principle, then the key.** Write an architecture decision: *the ledger is sharded by a hash of account ID; customer, branch and product views are built as read models.* A customer service (party service) holds the link between customers and accounts. It is keyed by customer, with a list of account IDs. That is where you model the 7% of joint accounts correctly, as many-to-many.
2. **Make the key ready for the future:**
   - hash into a fixed number of logical buckets, for example 4,096, and map buckets to real shards. Ten years of growth means moving buckets, not re-hashing 40 million accounts;
   - make the account ID unchangeable and globally unique; never work out the shard from a branch code;
   - for huge business customers, allow sub-accounts under one parent, so no single account carries a company's whole flow.
3. **Measure how often work crosses shards.** A transfer between two accounts on different shards cannot use a distributed transaction. It needs a saga (a chain of steps with undo actions) or an internal clearing account. Count them: if internal transfers are 15% of entries (illustrative), that is the price of the account key. Design the saga once, in the shared platform, not 30 times.
4. **End the argument with evidence.** Build a test tool in 2 weeks that replays a made-up day shaped like production, at 2 times peak, against each key. Use real patterns of account activity, joint ownership and branch size:

| Measure | Pass rule (illustrative) |
|---|---|
| Entry p99 at 2 times peak | Within the entry time budget |
| Shard unevenness (busiest ÷ average) | Below 1.3 |
| Share of transactions across shards | Below 20%, with saga p99 measured |
| Interest run time | Below 2 hours, half the window |
| Customer 360 (full customer view) read p99 from read model | Within budget at a stated data age |

5. **Manage it as a platform agreement:**
   - the design authority approves the decision record once (the chief architect leads, with payments, platform, risk and the data owner);
   - teams use the key through the platform's data library and cannot pick their own;
   - exceptions go to the same group, with a benchmark;
   - success is checked every three months and shown on one dashboard: unevenness, cross-shard share, interest run time and entry p99.
6. **Involve the regulator early.** Operational resilience rules expect a limit on disruption (impact tolerance) for each important service. Show that losing one shard affects 1 ÷ 64 of accounts, and that the interest run can be repeated per shard.

**3. Key trade-offs**

| Key | Wins | Loses |
|---|---|---|
| Account ID | Entries on one shard; even load; joint accounts are simple | Customer views need read models; transfers can cross shards |
| Customer ID | Customer screens use one shard | Joint accounts; huge customers; entries cross shards |
| Branch | Familiar from the mainframe | Uneven load, reorganisations, joint accounts across branches |

**Where this stops working:** most money movement may become transfers between a customer's own accounts (round-ups, savings pots, automatic moves). Then cross-shard work rises. Keeping a customer's or household's accounts together starts to be better.

**Edge cases and exceptions:**

- **Even accounts, uneven work.** Hashing spreads accounts evenly, but one shard can still get many large business accounts with thousands of entries. Measure interest work per shard in entries, not accounts. Let workers that finish early take buckets from slow shards.
- **Reused account numbers.** Some old core systems reuse closed account numbers. If the key comes from the visible number, a new customer can get an old customer's history on the same shard. Shard on an internal ID that never changes, and map the visible number to it.

#### Follow-up question and quick answer

> **Follow-up:** The mainframe team says splitting by branch has worked for 40 years. What do you tell them?
>
> **Quick answer:** It worked because the mainframe grew inside one machine, where a "partition" was a file, not a network border. On a platform that grows by adding machines, uneven load and reorganisations become outages. Show them the replay: with a branch key, the interest run ends only when the biggest branch ends.

> 🔗 **Go deeper:** [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) · [Shard key strategies](#sd-replication-sharding/h-shard-key-strategies) · [Q45. Orders partitioned by buyer, resharded without downtime](#dp-interview-principal/h-q45-orders-are-partitioned-by-buyer-supplier-queries-fan-out-and-the-biggest-buyer-runs-hot-design-the-sharding-strategy-and-reshard-without-downtime)

### Q6. Cross-partition queries drive 38 percent of RU spend

> **Scenario.** A global retail group has 120 microservices. They spend 3.4 million a year on Azure Cosmos DB throughput. A FinOps (cloud cost) review finds two problems. 38% of used RU comes from cross-partition queries (queries that must ask every partition). And 12% of containers use a key with very few values, such as `/country` or `/status`. How do you set and enforce one company standard for partition keys, with a design review step and monitoring? How do you decide which containers to re-key first for the best return on effort?

> **The idea:** A query without the partition key has to check every physical partition. That costs extra money each time, so key choice needs a company standard and checks.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the group pays a lot for its database. More than a third of that goes on searches that check every storage section, because the query never said where to look. No team chose this. 120 small, sensible choices added up to it.

**The everyday analogy:** a railway station's luggage office has hundreds of lockers, and opening each one costs a small fee. A passenger with the locker number on their ticket opens one locker. A passenger who only remembers "a blue suitcase" makes the worker open every locker, and pays for each.

Where the comparison stops working: the station does not add lockers as bags pile up. But Cosmos DB splits partitions as data grows, so the same unclear query gets more costly every year.

#### Architectural answer

**1. Root cause / core challenge**

38% of 3.4 million is about **1.3 million a year**. It is spent on queries that did not fully need to visit every partition. Learn gives the extra cost: a query without the partition key pays **2 to 3 RU per physical partition** it checks, before doing any useful work.

Take a container with 100 physical partitions. A lookup that could cost 1 RU as a point read costs 200 to 300 RU. At 500 such queries a second, that is 100,000 to 150,000 RU/s of pure waste. It is a hidden tax that grows as the container grows.

Keys with very few values are the opposite problem. `/status` may have 6 values, so there are at most 6 logical partitions, each limited to 10,000 RU/s and 20 GB. These containers are throttled, so teams buy too much capacity to make up for it, which is also spending.

Nobody decided this. 120 teams each made their own choice, with no standard, no review and no feedback on cost.

**2. Production architectural fix**

1. **Collect data first (weeks 1 to 4).** Send each account's diagnostics to Log Analytics in resource-specific mode (`CDBDataPlaneRequests`, `CDBQueryRuntimeStatistics`, `CDBPartitionKeyRUConsumption`). Build one report (workbook) per container showing:
   - RU by type of operation;
   - the share of query RU from cross-partition queries;
   - the query types that use the most RU;
   - the busiest keys and their share.
2. **Publish the standard.** A partition key must:
   - appear as an "equals" filter in the queries that use at least 80% of the container's read RU;
   - have at least 10 times more different values than the expected number of physical partitions;
   - keep every forecast logical partition below 10 GB and 5,000 RU/s at peak (half the hard limits);
   - never be a field with few values (`/country`, `/status`, `/type`, dates). The only exception is as the first level of a layered key that ends in a field with many values.
3. **Check it in the release pipeline, not in a meeting.** Code that creates a container (infrastructure as code) must include a short sheet. It lists top queries, expected requests per second and the key. A pipeline rule rejects banned keys. The platform team reviews exceptions within 48 hours.
4. **Show the money.** Each month, show each team its Cosmos DB cost per business transaction and its cross-partition RU share. Teams fix what they can see.
5. **Offer teams cheap fixes, easiest first:**
   - add the partition key to queries that already know it (days);
   - add a **global secondary index** (GA since June 2026) with a different key for the second way of reading. Writes to the source do not change. But the index costs its own RU and storage, and replaces and deletes on the source cost 50 to 100% extra;
   - move to a new container with a new key, using container copy jobs or a change feed migration (weeks).

**Ordering by return.** For each container, estimate:

```text
annual waste W = container RU cost x waste share
waste share    = cross-partition RU share x 0.8
                 (or throttling over-provision share)
effort E       = engineer-weeks, x2 if data migration
score          = W / E, then sort; break ties by risk
```

Illustrative order:

| Container | W per year | Fix | E | Score |
|---|---|---|---|---|
| Catalogue by `/country` | 220,000 | GSI by `productId` | 2 | 110,000 |
| Reviews by `/id` | 40,000 | Add key to two queries | 0.5 | 80,000 |
| Orders by `/status` | 180,000 | Re-key to `/customerId` | 6 | 30,000 |

The top 15 containers usually hold most of the waste. Pay for them as one programme with a target, for example cutting cross-partition RU share from 38% to 15% in two quarters. Report the saving against the starting figure.

**3. Key trade-offs**

- A GSI is the fastest fix. But it is only correct after a short delay and adds a second bill. It is wrong where users must see their own writes at once.
- Changing the key removes the cost for good but needs a migration and a switch for each container.
- A strict pipeline check slows new services a little. A check that only warns is ignored by 120 teams.
- Some queries across partitions are fine: admin search, or small containers of five partitions or fewer, where Learn says the key barely matters. Exempt them clearly.

**Where this stops working:** when a container's queries are truly unplanned (analysts exploring), no key fits. Move that work to an analytics copy or a search index instead of forcing a key.

**Edge cases and exceptions:**

- **Queries that look targeted but are not.** A filter may wrap the key in a function, such as `LOWER(c.customerId) = @id`. This can hide the value from routing, so the query goes everywhere. Check the query metrics for partitions visited, not just the text of the `WHERE` clause.
- **Change feed readers after a key change.** Services downstream read the old container's change feed with their own leases. At the switch, they must start on the new container. So make readers safe to repeat, and replay from a known point rather than risk missing data.

#### Follow-up question and quick answer

> **Follow-up:** A team says their `/status` container is tiny and the rule is just paperwork. Do you allow an exception?
>
> **Quick answer:** Yes, with numbers. If it stays on one physical partition, under about 1 GB and far below 10,000 RU/s at forecast peak, the key does not matter. Write these limits into the exception and alert when they are passed. Then the exception ends by itself.

> 🔗 **Go deeper:** [Cross-partition fan-out in detail](#db-cosmos-partitioning/h-cross-partition-fan-out-in-detail) · [8. KQL: name the hot key](#db-cosmos-partitioning/h-8-kql-name-the-hot-key) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q7. Sale-morning RU scale-up still splitting at noon

> **Scenario.** A fashion online shop raises its Cosmos DB orders container from 60,000 to 600,000 RU/s on the morning of a 10x sale. The change needs new physical partitions. It is still running when the sale opens at noon, and 30% of checkouts are throttled. Afterwards the team lowers RU/s. But now busy sellers are throttled sooner than before the sale. How should the team have set up capacity in advance? What did the partition splits leave behind for the rest of the year?

> **The idea:** Raising throughput a lot can make the database split partitions, which takes time. Lowering it later does not join them again, so each one gets a smaller share.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** on the morning of a big sale, the team asked the database for ten times more capacity. But building it takes hours, so checkout failed when the sale opened. Worse, the change cut the data into many smaller pieces. So popular sellers now hit their limit sooner, all year.

**The everyday analogy:** a family invites ten times more guests to a wedding meal and orders extra tents on the wedding morning. Tents take hours to put up, so at noon half the guests stand in the rain. Afterwards the caterer returns to the old budget but keeps all 60 tents. So each tent gets a tenth of the waiters, and the busiest table waits longest.

Where the comparison stops working: real tents come down in an afternoon. Cosmos DB partitions never join again by themselves, and merge is a preview feature with strict conditions.

#### Architectural answer

**1. Root cause / core challenge**

Two Cosmos DB rules, both on Learn, explain both halves.

**Scaling up is not always instant.** A container can jump at once to `physical partitions × 10,000 RU/s`. Above that, Cosmos DB must split partitions until there are `ROUNDUP(600,000 ÷ 10,000) = 60` of them.

Learn says this background scale-up **typically takes 4 to 6 hours**. A request in the morning for a noon sale was a gamble. Until the splits finished, the container could not serve 600,000 RU/s. So 30% of checkouts were throttled.

**Splits do not undo themselves.** Scaling down is instant. But partitions are not merged, and throughput is divided equally between them.

- Before the sale: say 6 partitions (illustrative) with 10,000 RU/s each.
- After lowering back to 60,000 RU/s over 60 partitions: **1,000 RU/s per partition**.
- A busy seller's logical partition used to have room up to 10,000 RU/s on its physical partition. Now it has 1,000.
- It is throttled at **one tenth** of the load it handled before.

There is also a lowest value. The smallest RU/s you can set is now at least the highest RU/s ever set ÷ 100: 600,000 ÷ 100 = 6,000 RU/s.

**How to prove it:** the Activity Log shows when the throughput change started and ended. The `instantMaximumThroughput` property (on the container's Scale and Settings page) shows what would have been instant. The `NormalizedRUConsumption` metric split by `PartitionKeyRangeId` shows the busy seller's range at 100% while others do nothing.

**2. Production architectural fix**

**What should have happened:**

1. **Check the instant limit a week before.** If the target is above `instantMaximumThroughput`, raise RU/s at least **two days early**, so the splits have time and some spare. Paying for 600,000 RU/s for two extra days is the price of a safe peak.
2. **Split evenly.** Learn gives a formula that avoids uneven splits. Going from P partitions to a target S, first set `10,000 × P × 2^ROUNDUP(log2(S ÷ (10,000 × P)))`. From 6 partitions to 600,000, that is 960,000 RU/s (96 partitions). Then lower to 600,000. Otherwise some new partitions hold twice the key range of others.
3. **Load-test on the real layout.** A test on a container that already has 60 partitions measures the sale. A test on 6 partitions, after a scale-up on the same day, measures only luck.

**What to do about what is left behind:**

4. **Fix the key.** Seller should not be the partition key for orders. Key orders by `orderId` or `customerId`. Serve seller screens from a global secondary index or a view built from the change feed. Then no single seller can fill one partition.
5. **Join partitions again, carefully.** Partition merge is still a **preview** feature.
   - It is advised when RU/s per partition is 5,000 or less and average storage is under 20 GB per partition.
   - It is not allowed for accounts with continuous backup (point-in-time restore), customer-managed keys, multi-region writes and some other features.
   - Every client needs an SDK that supports merge.
   - Allow 5 to 6 hours.

   If you qualify, merge after the sale.
6. **Or move throughput between partitions.** Redistributing throughput (preview) can give busy sellers' partitions more than an equal share. Use it only until the key is fixed.
7. **Do not count on burst capacity.** Partitions under 3,000 RU/s now qualify. They can save up to 5 minutes of unused capacity and spend it at up to 3,000 RU/s. Learn says it is not guaranteed. So it smooths small bumps, but it is not capacity.
8. **Safety rule.** Peak-day instructions must read `instantMaximumThroughput` and refuse a same-day scale-up above it. Alert when RU/s per partition falls below the busiest key's measured peak.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Scale up two days early | Peak capacity is certain | Two extra days at peak RU/s |
| Even split to 96 partitions | No uneven new partitions | Even more partitions to shrink later |
| Merge after peak (preview) | Gets RU per partition back | Feature limits; SDK limits; takes hours |
| Change the orders key | Busy sellers stop mattering | Migration; seller screens are only correct after a short delay |
| Keep RU/s high all year | Simple | You pay for capacity that only a few keys use |

**Where this stops working:** if the account needs continuous backup or multi-region writes, merge is not available. Then the clean way back to fewer partitions is to copy into a new container sized for normal days.

**Edge cases and exceptions:**

- **Splits you did not ask for.** Physical partitions also split when storage grows above 50 GB. So a container that takes in a lot of data during the sale can gain partitions without any RU/s change. Check RU/s per partition again after large loads, not only after throughput changes.
- **A merge that stops silently.** Learn says changing TTL, indexing policy or unique keys, or raising RU/s, cancels a running merge. Freeze container settings and throughput during the merge. Confirm in the Activity Log that it finished.

#### Follow-up question and quick answer

> **Follow-up:** Would autoscale have avoided this?
>
> **Quick answer:** No. Raising the autoscale maximum above the instant limit starts the same background splits. Autoscale also divides its current RU/s equally between partitions. It handles small swings inside a layout you have already built. It does not build the layout for you.

> 🔗 **Go deeper:** [Q657. Black Friday scale-up fragments throughput](#sa-m14/h-q657-black-friday-scale-up-fragments-throughput) · [Burst capacity](#db-cosmos-partitioning/h-burst-capacity) · [Q664. Per-partition autoscale cannot borrow RU/s](#sa-m14/h-q664-per-partition-autoscale-cannot-borrow-ru-s)

### Q8. Shard directory bottleneck after a cross-cloud merger

> **Scenario.** A social media group bought a rival. It now runs 14 user shards: 10 on Azure Cosmos DB and four on another cloud's database. A shard-directory service tells each request where to go. At 900,000 requests a second, the directory adds 18 ms at p99 across the link between the clouds. It has failed twice this quarter, and each time every shard went down with it. How do you redesign routing for the joined systems? What platform standard do you set for teams that create new shards?

> **The idea:** A lookup service on every request adds delay and becomes one point of failure. A small routing table that rarely changes can be sent to the callers instead.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** every request first asks one central service "which database holds this user?". That service is across a link in another cloud. It slows everything down. When it fails, the whole app fails, even though every database is healthy.

**The everyday analogy:** imagine every taxi driver in a city phoning the central office before each trip to ask which street a postcode is on. The calls slow every trip, and when the phone line fails, all taxis stop. Instead, give each driver a printed map with a version number. Put a "this road has moved" sign on any street that changed.

Where the comparison stops working: a driver can see that a map looks old. A client only learns its map is old when a shard refuses it. So the shard must be able to refuse (fencing).

#### Architectural answer

**1. Root cause / core challenge**

The directory is on the **request path** when it should be on the **management path**. The routing table for 14 shards is tiny and changes a few times a year. Yet it is read 900,000 times a second.

So it can only be as available as one service, with the delay of a step between clouds.

Two results:

- **Delay.** Every request first pays a trip to the directory. Across the link between clouds, that is 18 ms at p99.
- **Availability.** The whole system can now be *at most* as available as the directory. Two failures this quarter took 14 healthy shards down. They all shared one fate.

Little's law shows the waste. 900,000 lookups a second × 18 ms means that in the slow case, about 16,000 requests are waiting for the directory at any moment. A local cache with a 99.99% hit rate would cut directory calls to about 90 a second.

**2. Production architectural fix**

1. **Reduce the harm now.** Keep a copy of the shard map in memory in every service, with a TTL of minutes. Use *fail-static* behaviour: if the directory is down, keep using the last good map. This alone removes the outage and most of the delay.
2. **Make routing a calculation, not a lookup.** Hash users into a fixed number of logical buckets, say 16,384. A versioned map gives ranges of buckets to the 14 real shards. It is about 2 KB of data. Every client library keeps it in memory. Routing becomes a hash and a list lookup, which takes microseconds.
3. **Send the map out; do not fetch it for every request.**
   - The directory becomes a management service. It publishes a new map version (epoch) to a settings store that is copied into **both clouds**.
   - Clients check or subscribe, and accept a new version only if it is newer.
   - Each shard knows the bucket ranges it owns in the current version. It refuses others with a "wrong shard, epoch N" error. A client with an old map refreshes and retries once. Being correct never depends on all clients being up to date.
4. **Run the compute next to the data.** Requests for users whose home is in the other cloud should run in that cloud. Send them there at the edge by user home. Then only real cross-shard work uses the link between clouds (such as one user following a user in the other cloud), not every request.
5. **Plan the merging.** In the long term, move the four shards into the main platform by moving bucket ranges. The version and refusal system used for routing is the same one that moves data safely.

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

- No lookup calls on the request path. Routing must be calculated locally, from a map smaller than 1 MB.
- Every shard checks ownership by version and returns one standard "moved" error.
- Maps are published only through the platform API. A new shard is registered, load-tested and then filled by moving buckets, never by hand edits.
- Fail-static is required: a client must keep working if the management service is down for 24 hours.
- Targets published per shard: routing adds under 1 ms at p99. A new map reaches everyone in under 60 s. Single-shard requests make no request-path calls between clouds.
- The platform architecture board owns the standard. Success is measured as directory calls per request (target near zero), shared-fate incidents (target zero) and bytes sent between clouds per request.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Fail-static cache | Ends full outages at once | Map can be minutes old; needs refusal at shards to be safe |
| Map in a client library | Routing in microseconds | Library rollout to all teams, in every language |
| Version checks at shards | Safe even with old clients | Change to every shard's write path |
| Route at the edge by home | Less traffic between clouds | Edge must know each user's home; cross-shard features still cross |

**Where this stops working:** the map may need to change per user all the time (for example, moving millions of users a day based on behaviour). Then a bucket map cannot describe it. You need a real directory per key.

It must be a copied store that is read locally, with its own target, never one single service.

**Edge cases and exceptions:**

- **Undoing a bad map.** If you publish the old map again with its old version number, clients that already took the newer version ignore it. Undo by publishing the old content with a new, higher version number.
- **Clients that never refresh.** A batch job may start before a bucket move and run for days. If it keeps the map and never refreshes, every write gets a "wrong shard" error. Build refresh-on-moved into the library, and alert when one client gets many "moved" errors.

#### Follow-up question and quick answer

> **Follow-up:** Why not just run three copies of the directory in each cloud behind a load balancer?
>
> **Quick answer:** That makes it more available. But every request still waits for a network step, and a bad release of the directory still takes everything down at once. The aim is to remove the directory from the request path. Then its failure makes data older, not the system unavailable.

> 🔗 **Go deeper:** [Consistent hashing, step by step](#sd-replication-sharding/h-consistent-hashing-step-by-step) · [Rebalancing strategies](#sd-replication-sharding/h-rebalancing-strategies)

### Q9. Seven years of trades slow the intraday path

> **Scenario.** A global investment bank keeps seven years of trades and orders, 380 billion rows, in its live trading database. This is because regulators can ask it to rebuild past events at any time. Insert p99 during the day has slowly risen from 3 ms to 19 ms, as indexes, statistics and maintenance times grow. How do you split the data into hot, warm and archive tiers across all systems? The trading path must get its speed back, and rebuilds must still meet the regulator's deadline. Who owns that standard?

> **The idea:** A large table makes every insert slower, even if old rows are never read. Keep recent data in the fast path and move old data to cheaper tiers.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the trading system keeps seven years of history in the same place where it records today's trades. So every new trade pays a little for all that old data. Traders see slower orders. The regulator still needs the history, just not on the fast path.

**The everyday analogy:** a busy pharmacy keeps seven years of prescriptions in the drawers behind the counter. Every new one means searching past folders nobody will open again, and the nightly tidy-up runs into the morning queue. Move old folders to a sealed, indexed store room, and practise fetching any folder an inspector asks for.

Where the comparison stops working: nobody may write on a sealed folder. So corrections must arrive as new records, not edits.

#### Architectural answer

**1. Root cause / core challenge**

The trading path pays, on every insert, for data it will never touch again. Three costs grow with total history, not with today's volume:

- **Index depth and working set.** Each extra index over 380 billion rows is a deep B-tree (the index structure). Inserts into indexes that are not in order (by client, by instrument) go to random pages that no longer fit in memory. So an insert waits for reads.
- **Statistics.** Automatic statistics updates on huge tables take longer. If an update runs while a query waits (synchronous), the query stalls.
- **Maintenance.** Index rebuilds and data checks that once fitted overnight now run into Asian or US trading hours.

The regulator's need is about **keeping data and being able to get it back**. It is not about keeping everything in the live transaction database (OLTP). Mixing up these two is the design mistake.

**How to prove it:** compare insert wait statistics (waits for page reads, waits for statistics updates) and memory hit ratios for the busy indexes. Then replay an hour of inserts against a copy with only 30 days of data. The p99 difference is the cost of history.

**Worked example:** how much of the cost comes from history (row counts from the question; entry size and memory are illustrative).

- Recent share: 30 days ÷ (7 × 365 days) = 30 ÷ 2,555 = about 1.2%. That is about 4.5 billion of the 380 billion rows.
- One extra index at 40 bytes per entry: 380 billion × 40 bytes = about 15 TB. 4.5 billion × 40 bytes = about 180 GB.
- With 1 TB of memory (buffer pool), a random insert into the 15 TB index usually misses memory and waits for a page read. The 180 GB recent index fits fully in memory, so the same insert stays in memory.

**2. Production architectural fix**

1. **Split the table by trade date.** Use one partition per day for the current month, and one per month before that. **Align** every index to the same split. Then moving a whole partition (switching) only changes metadata. Learn limits SQL Server and Azure SQL to 15,000 partitions per table. It warns against many hundreds or thousands without testing. So seven years by month (84) plus days for the open month is safe.
2. **Store by age (tiering):**

| Tier | Age | Store | Shape |
|---|---|---|---|
| Hot | 0 to 30 days | Trading database | Row store, few indexes |
| Warm | 30 days to 2 years | Separate reporting database or replica | Columnstore (column format), compressed |
| Archive | 2 to 7 years | Immutable (unchangeable) Blob Storage | Parquet files by date, with a list of contents |

   The daytime trading path now sees 30 days. Its indexes, statistics and maintenance become about one hundred times smaller.

3. **Move data by switching, not deleting.**
   - Each night, switch the oldest hot partition into a staging table, copy it to warm, check row counts and hashes, then empty it.
   - Each month, export warm partitions older than two years to Parquet, into a container with a **locked time-based retention policy** (nobody can delete before the date).
   - Learn says immutable Blob Storage with a locked policy was assessed as meeting the storage rules of SEC 17a-4(f), FINRA 4511 and CFTC 1.31(c)-(d). Ask compliance which rules apply in each country.
4. **Make rebuilding the past a tested service.** Query archive files by date and instrument with a serverless SQL or lakehouse engine. Show them together with warm and hot data in one view. Measure it: every three months, rebuild one random day's trades for a random client. Time it against the regulator's deadline and keep the result as proof.
5. **Manage it across the company.** The same storage levels apply to every trading, order and market price store, not only one database:
   - the **chief data officer** owns the retention standard with the records team and compliance;
   - the **platform team** provides the archive level, the switch and export tools and the rebuild service for everyone;
   - each **trading technology owner** owns the hot level's target (insert p99 back under 5 ms is an illustrative target).

   The architecture board measures use: the share of history outside the live database, hot-level p99 and the drill pass rate.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| 30-day hot level | Insert p99 recovers; small maintenance | Queries older than 30 days use another store |
| Columnstore warm level | Cheap, fast scans | Poor for single-row updates; corrections need a process |
| Unchangeable archive | Changes can be detected; cheap | Bad data cannot be fixed in place; corrections are new records |
| Drills every three months | Proof for the regulator | Engineering time each time |

**Where this stops working:** corrections may often arrive months later. Then a strict rule by age forces updates into warm or archive levels. In that case, record corrections as new, linked records and rebuild by replaying them, instead of splitting only by trade date.

**Edge cases and exceptions:**

- **Late entries across the hot limit.** A trade entered today with a trade date 31 days ago belongs in a partition already switched out. Keep a short overlap beyond 30 days, or wait to switch out until late entries have closed.
- **Legal holds last longer than retention.** A court case or investigation can freeze some records after seven years, and a time rule alone would let them expire. Put a legal hold on those containers before they expire, and record who removed it.
- **Seven years of format changes.** The archive will contain several data formats (schema versions). Record the version in each contents list, and run the drill on the oldest files too, not only last month's.

#### Follow-up question and quick answer

> **Follow-up:** Compliance asks for proof that archived trades were not changed after export. What do you give them?
>
> **Quick answer:** The locked retention policy and its audit log, plus a hash (fingerprint) list for every file, written at export and compared with the source rows. The list is also stored so it cannot change. Every three months, a drill recalculates hashes for a sample.

> 🔗 **Go deeper:** [Q631. Online monthly partitioning with a global payment reference](#sa-m13/h-q631-online-monthly-partitioning-with-a-global-payment-reference) · [Q590. New index breaks the monthly partition switch](#sa-m12/h-q590-new-index-breaks-the-monthly-partition-switch)

> **Mini-challenge:** *(Solution Architect)* A marketplace stores product reviews in Azure Cosmos DB, partitioned by `/productId`. A top phone launch will bring 3,000 review writes a second at about 12 RU each (illustrative). The container has 10 physical partitions at 100,000 RU/s. Plan A: raise it to 400,000 RU/s on launch morning. Plan B: split each product over 32 buckets, and the product page asks all 32, each answering within 10 ms at p99. What happens with each plan, and what would you release?

<details><summary>Answer</summary>

The launch needs 3,000 × 12 = 36,000 RU/s on one logical partition. A logical partition is limited to 10,000 RU/s, however big the container is ([Q1](#perf-m01/h-q1-celebrity-go-live-melts-one-follower-partition)). So **Plan A gains nothing for the phone**.

It is also worse. 400,000 RU/s needs 40 physical partitions, and splits typically take 4 to 6 hours, so launch morning is too late. If you scale back to 100,000 RU/s afterwards, the 40 partitions stay.

Each gets 2,500 RU/s instead of 10,000. So every other busy product is throttled at a quarter of its old load ([Q7](#perf-m01/h-q7-sale-morning-ru-scale-up-still-splitting-at-noon)).

**Plan B fixes writes** (36,000 ÷ 32 = 1,125 RU/s per bucket). But every read pays for it: 0.99^32 is about 0.72. So about 28% of page views wait for some bucket's p99 ([Q4](#perf-m01/h-q4-scatter-gather-across-64-shards-inflates-feed-p99)).

Release the middle option. Use 8 buckets for writes (4,500 RU/s each, under half the limit). Serve the page from one prepared review summary, updated from the change feed. Then the page does one point read, not many calls.

</details>

## Replication lag, consensus and read-your-writes (Q10–Q18)

### Q10. Raft commit latency across three regions

> **Scenario.** A card-payments switch is testing a distributed SQL database based on Raft (a way for copies to agree) for its authorisation ledger. Across three availability zones, commit p99 is 4 ms. Spread across three UK and EU regions, to survive the loss of one region, it is 38 ms. The database budget is only 15 ms, inside a 100 ms authorisation target (SLO). Which choices of replica placement, leader location and quorum (number of copies that must agree) close the gap? Which failure do you accept with each?

> **The idea:** A commit finishes when most copies have saved it. So the distance between the leader and its nearest majority sets the delay.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the card switch wants its ledger to survive losing a whole region. But that means waiting for another region to confirm every write, and that round trip breaks the time budget. Shoppers see slower card approvals. The business must choose between speed and what it accepts losing in a disaster.

**The everyday analogy:** a company cheque needs three of five signatures. The clerk who writes cheques sits in London, but the signers are in Paris and Amsterdam, so every cheque crosses the sea twice. Put the clerk in London with one London co-signer. Then the cheque is ready as soon as the fastest of the three abroad signs.

Where the comparison stops working: a person can approve many cheques in advance. A Raft follower must save each entry safely before it confirms. Also, the leader itself can move to another city during the day.

#### Architectural answer

**1. Root cause / core challenge**

A Raft commit is finished when the **leader** has the entry saved on a **majority** of copies. So commit time is about:

```text
client to leader hop
+ leader to the fastest follower(s) completing
  the majority, round trip
+ fsync and queueing
x number of consensus rounds per transaction
```

Use Learn's published typical (median) round trips between Azure regions (30 days to July 2026):

- UK South to France Central: about 10 ms.
- UK South to West Europe: about 11 ms.
- West Europe to France Central: about 13 ms.

So one round trip between regions is about 10 to 13 ms at the median. **That is the lowest possible cost for surviving a region with no data loss.** Another region must confirm before you answer.

38 ms means the test pays this two or three times. The usual causes:

1. **Leaders are in different places.** The switch runs in UK South, but a data range's leader may be in France Central. That adds a full extra step before copying even starts.
2. **More than one agreement round.** A transaction may write the ledger row and also an index, or a second table, on a different range. Then the ranges need their own commit steps: at least two rounds.
3. **Slow cases.** The p99 of "the slowest member of the majority" across long links varies on its own.

**How to prove it:** trace one authorisation commit and split the time into: the step to the leader, waiting for copies, and the number of ranges written. The database's own query diagnostics usually show all three.

**2. Production architectural fix**

1. **Keep leaders in the switch's region.** Set a leader preference for the ledger's ranges to UK South. This removes the first step and usually saves 10 to 15 ms by itself.
2. **One range and one round for each authorisation.** Design the data so the money hold and balance change are in one row. Or use rows that the database keeps on the same range. Keep extra indexes off the busy write path. Test that each authorisation uses the engine's fast single-range commit.
3. **Place five copies as 2-2-1.** Two in UK South (separate zones), two in France Central and one in West Europe. A majority is 3: the leader, its UK South partner (about 1 to 2 ms) and the **fastest of three remote copies**. A commit then needs one round trip between regions, and the p99 is the best of three paths, not one.

| Placement | Expected commit p99 (illustrative) | Region loss | Failure you accept |
|---|---|---|---|
| 3 zones, UK South only | 4 ms | Data loss or outage | Losing UK South stops the ledger |
| 3 regions, 1 each, leader not fixed | 38 ms (measured) | Survives | Budget is broken |
| 3 regions, leader in UK South | 13 to 18 ms | Survives | A few seconds offline while leaders move |
| 5 copies 2-2-1, leader fixed | 12 to 15 ms | Survives | Same, plus the storage and write cost of 5 copies |
| 3 zones plus a delayed copy | 4 ms | Seconds of data lost (RPO) | Recent authorisations lost if the region fails |

4. **Decide the last 2 to 3 ms openly.** Even 2-2-1 is at the edge of 15 ms at p99. Two honest choices:
   - Share the 100 ms budget differently: give the database 20 ms by shortening another step, such as a fraud call that could run in parallel.
   - Or keep copies only in zones with a delayed copy elsewhere, and recover lost authorisations from the card scheme's clearing records after a disaster. That is a business decision with a written matching process, not an engineering default.
5. **Prove it.** Run a 24-hour test at peak authorisation rate and chart commit p99 and p99.9. Then fail each region in turn with Azure Chaos Studio or a network fault. Record the time to get a new leader and p99 after failover.

**3. Key trade-offs**

- Five copies cost 67% more storage and write traffic than three. In return, the slow cases are better and any one region can be lost.
- If UK South is lost, leaders move to France Central. The switch must move with them, or every call pays the trip between regions.

**Where this stops working:** you may need live authorisation in two regions at once, each writing locally. One Raft group cannot give both regions local commits. Then you give each account a home region (each region leads its own accounts), or accept the round trip between regions.

**Edge cases and exceptions:**

- **A leader that is sick but not dead.** Slow disks or a busy host in UK South may not move the leader. So commits queue behind a slow leader while health checks stay green. Alert on commit time per leader, and keep written steps to move leadership by hand.
- **Clock differences stop nodes.** Many Raft-based databases use time-limited leader rights and stop a node whose clock drifts too far. Watch clock differences between regions. A time-sync fault can look like a region outage.

#### Follow-up question and quick answer

> **Follow-up:** Why not add a seventh copy in a closer region to get a majority faster?
>
> **Quick answer:** A bigger group raises the majority from 3 to 4, so the leader needs more confirmations, not fewer. Speed comes from where the fastest *majority* is compared with the leader. Add non-voting copies if you need local reads elsewhere.

> 🔗 **Go deeper:** [What does strong consistency cost in latency?](#sd-consistency/h-what-does-strong-consistency-cost-in-latency) · [Q677. Transatlantic Strong consistency for a remittance ledger](#sa-m14/h-q677-transatlantic-strong-consistency-for-a-remittance-ledger) · [Q287. Synchronous or asynchronous geo-replication for authorisations](#sa-m06/h-q287-synchronous-or-asynchronous-geo-replication-for-authorisations)

### Q11. Notification opens a post the replica lacks

> **Scenario.** A photo-sharing app writes posts to a PostgreSQL flexible server primary in one region. It reads from four read replicas (read-only copies) in other regions. A notification reaches followers within 200 ms of a post. But at the evening peak, replicas are 1.5 to 3 seconds behind. So 6% of tapped notifications open a "post not found" page. How do you make sure readers see the post after the notification, without sending every read to the primary?

> **The idea:** A read replica is updated a little later than the primary. A message can reach the user before the data reaches the copy they read from.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** followers get a "new post" alert before the post has reached the database copy they read from. If they tap quickly, the app says "post not found". It looks broken and teaches people to ignore alerts.

**The everyday analogy:** a courier texts "your parcel is in locker 14" while the van is still on the road. You walk down, open the locker and find it empty. The fix is to send the text only when the locker confirms it has the parcel, or to have the locker say "arriving soon" and wait a moment.

Where the comparison stops working: a locker holds one parcel. A replica that has replayed past a log position also has everything saved before it. So one number is a complete cause-and-effect check.

#### Architectural answer

**1. Root cause / core challenge**

The alert travels faster than the data. It leaves within 200 ms. The post reaches a copy in another region only after 1.5 to 3 seconds at peak.

Learn says read replicas are updated **asynchronously** (later, in the background) by physical replication, with lag that "typically ranges from a few seconds to minutes". A follower who taps quickly reads a copy that does not have the post yet.

This breaks **causality** (cause and effect). The post caused the alert, so any read caused by the alert must see the post. The two services share no value that says "at least up to this point".

PostgreSQL already has that value: the **WAL position (LSN)**, the place in the change log. One primary puts every change in order. So "has this replica replayed past LSN X?" is an exact test.

**How to prove it:** take the replica metric `Read Replica Lag` (seconds since the last replayed transaction) at evening peak. In traces, match it to "post not found" replies by replica name. The two should line up.

**Worked example:** the unsafe time window, with the question's timings (the number of taps is illustrative).

| Time after the post commits | What has happened |
|---|---|
| 0.2 s | The push alert arrives |
| 1.5 to 3 s | The regional copy replays the post |
| From 0.2 s until 1.5 to 3 s | Any tap reads a copy without the post: a window of 1.3 to 2.8 s |

With 2 million alert taps an evening, 6% is about 120,000 "post not found" pages a night.

**2. Production architectural fix**

1. **Carry the LSN.** When the post is saved, the write service reads `pg_current_wal_lsn()` in the same session and stores it with the post event. The alert carries `postId` and `minLsn`.
2. **Option A: hold the alert (preferred).** The alert service keeps each region's batch until that region's replica has replayed `minLsn`. It checks `pg_last_wal_replay_lsn()` on each replica every 100 ms, which is 40 queries a second across four replicas. At peak, alerts arrive 1.5 to 3 seconds later. Nobody notices, and **every** tap finds the post. Read load on the primary does not change.
3. **Option B: check when reading (the backup safety check).** The read service compares the replica's replay LSN with the value in the alert's link:

```sql
-- shape only; run on the replica
SELECT pg_last_wal_replay_lsn() >= $1::pg_lsn AS caught_up,
       pg_wal_lsn_diff($1::pg_lsn,
                       pg_last_wal_replay_lsn()) AS bytes_behind;
```

   If the replica is behind, wait up to 300 ms and check again. Then read **only that post** from the primary, through a rate-limited pool. Expect this for a small part of the 6%, because the wait closes most gaps.

4. **Draw from the alert itself.** Put the small image URL and caption in the alert, so the screen appears at once. Comments load when the replica catches up.
5. **Reduce the lag itself.**
   - Make replicas at least as big as the primary; Learn requires replica compute and key settings to be at least the primary's.
   - Look for evening bursts in the change log, such as batch updates of view counts that belong in a counter store.
   - Check that long report queries are not slowing replay on the replicas.
   - Alert when `Read Replica Lag` is above 2 seconds for 5 minutes.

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
| Hold alerts by LSN | Every tap sees the post | Alerts up to about 3 s later at peak |
| Check on read, then use primary | Every tap sees the post | Some primary reads; a wait up to 300 ms |
| Draw from the alert | First screen always works | Bigger alert; comments may be behind |
| Send all reads to the primary | Simply correct | Loses read scale and local speed |

**Where this stops working:** with several writable primaries (several primaries or a sharded write layer), one LSN no longer orders everything. You would need one value per shard, or a hybrid logical clock (time plus a counter). The comparison then covers a list of values.

**Edge cases and exceptions:**

- **A replica paused by a long query.** PostgreSQL can delay replay up to `max_standby_streaming_delay` while a clashing query runs on the replica. Then the gate holds that whole region's alerts. Limit the wait to a few seconds and send anyway, with the read check as the safety net.
- **Posts that are really gone.** The gate proves the post existed. But the author may delete it or make it private before the tap. Show "no longer available" instead. Keep these out of the lag measure, so it measures lag, not deletes.

#### Follow-up question and quick answer

> **Follow-up:** The read service sits behind a connection pooler and a virtual endpoint. Can it still trust the replay LSN it reads?
>
> **Quick answer:** Yes, if the check and the post read use the same connection to the same replica, ideally in one round trip. The endpoint might move you to another server during a request. In that case, read the LSN and the post in one statement, so both come from one server.

> 🔗 **Go deeper:** [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them) · [C#: read-your-writes routing](#sd-replication-sharding/h-c-read-your-writes-routing) · [Q226. Monotonic reads across two lagging replicas](#sa-m05/h-q226-monotonic-reads-across-two-lagging-replicas)

### Q12. Nightly repricing transaction stalls the geo-secondary

> **Scenario.** A home-improvement shop reads its catalogue in its second region from an Azure SQL geo-secondary (a copy in another region). Checkout reads the primary. A nightly job changes prices in 14 million rows in one transaction. For 25 minutes afterwards, the copy shows old prices and checkout charges new ones. Twice as many shoppers leave their baskets. Why does one large transaction create a sudden delay? How do you change the price job and the read path?

> **The idea:** One huge transaction reaches the copy as one huge block of log to replay. Small, paced batches let the copy keep up.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a nightly job changes 14 million prices in one huge step, and the database copy in the second region takes 25 minutes to catch up. During that time, shoppers there see old prices but pay new ones, and many leave their baskets.

**The everyday analogy:** a supermarket changes every shelf label overnight behind a curtain that lifts only when the last label is on. The shop across town gets its labels by van 25 minutes later, while its tills already charge the new prices. Better: print new labels early, put them behind the old ones, and turn one "today's prices" sign in both shops at the same moment.

Where the comparison stops working: the second shop never sees half-finished shelves. The copy shows none of the transaction until it replays the final commit record. So the delay appears as one sudden jump, not a slow change.

#### Architectural answer

**1. Root cause / core challenge**

Active geo-replication sends the **transaction log** to the copy in the background, and the copy **redoes** it. Learn describes two measures:

- the **redo queue**: log received but not yet applied;
- **redo lag**: time from commit on the primary to replay on the copy.

Learn also says redo lag does not make the primary wait. That is why checkout on the primary never noticed.

One update of 14 million rows has three effects:

1. **A burst of log.** Every changed row, and every index that contains the price column, writes log records. At an illustrative 500 to 800 bytes a row, that is 7 to 11 GB of log at once. The primary creates it as fast as log rate limits allow, and the copy must replay all of it.
2. **All or nothing.** Readers on the copy see only committed data. Until the copy replays the **commit record** at the very end, every catalogue read shows the old prices. The copy does not slowly drift; it is simply 25 minutes behind.
3. **Competing work on the copy.** Catalogue queries in the second region compete with redo for CPU and disk. Learn notes that actions that lock the table structure, such as index rebuilds, can block the redo thread.

So the fault is not "there is lag". The fault is that **the two regions price from two different moments**, and the job makes that gap very big once a night.

**How to prove it:** on the copy, read `redo_queue_size` and `secondary_lag_seconds` from `sys.dm_database_replica_states` during the job. On the primary, read `replication_lag_sec` in `sys.dm_geo_replication_link_status`. Check that the copy's size (service objective) matches the primary's. A smaller copy makes all of this worse.

**2. Production architectural fix**

1. **Run the job in small, paced batches.** Update 20,000 to 50,000 rows at a time (tune by measuring), each as its own transaction. Change only rows whose price really changes; price changes often touch 5 to 10% of rows, not all 14 million. Between batches, read `secondary_lag_seconds` and pause while it is above, say, 10 seconds. Lag then stays in seconds, not 25 minutes.
2. **Keep price versions instead of overwriting.** Better still, let the job insert `PriceVersion` rows, keyed by product and version, without changing live rows. Wait until the load is complete *and* the copy has replayed it (`last_commit` on the copy is at or past the job's last commit). Then change one row: `ActivePriceVersion = 812`. That tiny transaction copies in milliseconds, so both regions switch together.
3. **Make reads understand versions.**
   - Catalogue replies carry `priceVersion`, and the basket saves the version the shopper saw.
   - Checkout uses the basket's price version if it is still within a promise period (for example 30 minutes, a business choice). Otherwise it shows "price updated" **before** payment, never after.
   - For basket and checkout pages only, read prices from the primary. That is a small, limited read load.
4. **Size and protect the copy.** Keep it at the same size as the primary, as Learn advises. Schedule index maintenance away from the price job.
5. **Safety rule.** Alert when `secondary_lag_seconds` is above 60 for 5 minutes. Make the release pipeline refuse jobs that change more than a set number of rows in one transaction.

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
| Small paced batches | Lag stays in seconds | Prices change slowly during the job; old and new mixed for a while |
| Price versions plus one switch | Both regions switch together | Table change; old versions to delete later |
| Price promise at checkout | Shopper pays what they saw | Lost margin when prices rise within the period |
| Basket and checkout read the primary | Exact prices where it matters | Reads across regions for that region's checkout |

Batching alone still leaves a period where some products show new prices and some old. For offers that must start all at once, versions are the real fix.

**Where this stops working:** if prices change all the time (every few seconds), one nightly switch does not fit. You then need a pricing service that both regions call, or a copied price cache with a clear version on every price.

**Edge cases and exceptions:**

- **Failover during the job.** The copying is in the background, so after a forced failover, batches the copy had not received are gone. Make the job able to restart from a saved point (the last product ID done) and safe to repeat, so it continues on the new primary.
- **Prices that must start at midnight.** Pacing cannot promise a start time. Load the version early and switch at 00:00, but only after `last_commit_time` on the copy has passed the load's last commit.

#### Follow-up question and quick answer

> **Follow-up:** Why not call `sp_wait_for_database_copy_sync` after the job, so the copy catches up before the morning?
>
> **Quick answer:** It only makes the caller wait until committed transactions reach the copy and are confirmed. Learn does not promise they have been replayed, and replay does not get faster. The copy can still show old prices. So switch the version only based on the copy's `last_commit_time` (step 2), with this call as a helper. It does not fix the big transaction.

> 🔗 **Go deeper:** [Q594. Half-size geo-secondary throttles the primary](#sa-m12/h-q594-half-size-geo-secondary-throttles-the-primary) · [Q562. Finance report blocks redo on the readable replica](#sa-m12/h-q562-finance-report-blocks-redo-on-the-readable-replica) · [Azure SQL: isolation and replication](#sd-consistency/h-azure-sql-isolation-and-replication)

### Q13. Bounded staleness throttles wallet writes

> **Scenario.** A digital wallet's Azure Cosmos DB account uses Bounded staleness (reads may be behind, but only by a set limit). It writes in West Europe and reads in Southeast Asia. During a cash-back offer, writes to two physical partitions are suddenly throttled. Yet normalised RU use is only 55%. Top-up p99 jumps from 9 ms to 1.1 s. What is throttling the writes? For balance checks, how do you choose between Bounded staleness, Session consistency with shared tokens, and reading from the write region?

> **The idea:** Bounded staleness promises that copies are never too far behind. To keep that promise, the database slows down writes when a copy falls behind.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the wallet makes a promise: its copy in Asia is never too far behind Europe. During a promotion, many writes hit a few accounts, and Asia falls behind. To keep its promise, the database slows down the writes themselves. So top-ups take more than a second, just when marketing is paying to bring people in.

**The everyday analogy:** a teacher reads notes aloud to a class in another place. There is one rule: never get more than 100 lines ahead of the slowest student. On a normal day nobody notices. When the teacher suddenly reads very fast, the far class falls behind, and the teacher must stop. The teacher's voice (like the RU budget) is perfectly fine.

Where the comparison stops working: Cosmos DB applies the rule to each physical partition (one server's share) on its own. So only the desks getting the burst pause. All other partitions continue at full speed.

#### Architectural answer

**1. Root cause / core challenge**

The problem is not RU (request units, the Cosmos DB cost of work). It is the staleness bound (the limit on how far behind a copy may be). Microsoft Learn says this about Bounded staleness:

- the delay in a region is measured for each physical partition;
- if that delay goes past the limit you set, writes to that partition are throttled (slowed or refused);
- throttling continues until the delay is back inside the limit.

For an account with more than one region, the smallest limit you can set is **100,000 write operations or 300 seconds**. Now do the maths for a promotion that sends most top-ups to two partitions.

- Say each of those partitions takes 5,000 writes a second (illustrative).
- Then 100,000 waiting operations is only **20 seconds** of copy delay to Southeast Asia.
- West Europe to Southeast Asia takes about 169 ms there and back at the median (from Learn's latency table). So a burst that is faster than copying for 20 seconds can easily happen.
- Only the partitions whose copy fell behind are throttled. That is why the other partitions, and the 55% RU figure, look healthy.

Reads also cost double. A Bounded staleness read asks two copies (a local minority quorum, a small group of copies). So **read RU is twice** that of Session consistency.

**How to prove it:**

- the `ReplicationLatency` metric (source West Europe, target Southeast Asia) rises during the promotion;
- writes are throttled on exactly the two partition key ranges, while `NormalizedRUConsumption` stays below 100%;
- check the throttle's substatus (detail code) in `CDBDataPlaneRequests` against the current docs. It is different from throttling caused by the RU budget.

**2. Production architectural fix**

1. **Reduce the harm now.** Raise K (the operation limit) and T (the time limit) towards the largest values the RPO allows. RPO (recovery point objective) is how much data you can afford to lose. This gives more room, but it does not change the design.
2. **Decide what each read needs:**

| Read | Who | How fresh it must be | Path |
|---|---|---|---|
| Balance for a spend or withdrawal | Payment service | Must be exactly right | Checked at the moment of writing, in West Europe |
| Balance shown after my top-up | The same user | Must include my own write | Session token |
| Balance on the app home screen | Any user | A few seconds old is fine | Local Southeast Asia copy |
| Statements, history | Any user | Minutes old is fine | Local copy or read model |

3. **Move the account to Session consistency** (you always see your own writes). Writes are no longer throttled by copy delay, and each read asks only one copy. To let users see their own writes across services that keep no memory:
   - each top-up returns a **session token** (a marker for "how new my data must be"). Keep it with the user's session, for example in a signed cookie or in the API gateway's session store;
   - send it with reads to the Southeast Asia region. The SDK tries other copies, then other regions, until it finds data as new as the token.

   A token belongs to one partition, and you cannot read what is inside it. So store one per wallet and never change it. Learn also says to restart applications after you change the default consistency level, so the SDK picks up the change.
4. **Never decide about money on a copy.** A spend is a conditional write (a write that only happens if a condition is true) in the write region. Use a patch with an ETag (version tag) condition, or a transactional batch that checks `balance >= amount`. The write itself is the balance check. An old read can then only lead to "please retry", never to spending more than the balance.
5. **Check the data-loss trade-off with the risk team.** This is for an account with one write region, when a region is lost. Learn says Session can lose under 15 minutes of data (RPO). Bounded staleness can lose no more than the K and T limits. The wallet may depend on that limit. If so, keep Bounded staleness for the account that holds the ledger container. Move display reads, which do not need it, to a read model in a separate account with Session consistency.

**3. Key trade-offs**

| Option | Write speed during bursts | Read cost | What you accept |
|---|---|---|---|
| Bounded staleness | Throttled when delay passes K or T | 2 times read RU | Writes stop to keep far copies fresh |
| Session plus shared tokens | Not affected by far delay | 1 times read RU | Other users may see old balances for a short time |
| Read balances from the write region | Not affected | Southeast Asia users wait about 170 ms | Slower for far users |
| Conditional write as the check | Not affected | Nothing extra | Retries when two writes clash |

**Where this stops working:** the business may need every region to show the exact balance at all times. Then no weak level works. You need Strong consistency (every region always agrees).

Each write then costs about two round trips to the farthest region. Learn blocks this by default beyond 8,000 km. In practice, you keep the important balance reads in the write region.

**Edge cases and exceptions:**

- **Two writes race on one wallet.** A cash-back credit and a spend arrive together. One ETag condition then fails with `412 Precondition Failed`. Read again and retry, after a short random wait, only a few times. If one wallet stays busy, put its writes in a queue with a single writer.
- **Region failover with Session.** After West Europe is lost, the latest top-ups inside the RPO window may disappear. The payment provider still shows them as paid. After any failover, compare with the provider's records, before customers notice missing money.
- **A missing token looks like a bug.** A user who changes phone has no session token. So their first read may show the old balance. For "balance just changed" screens, read from the write region. Log every read made without a token, so you can see how often it happens.

#### Follow-up question and quick answer

> **Follow-up:** A top-up is written in West Europe. The user's next request goes to a different app server in Southeast Asia with no token. What does the user see?
>
> **Quick answer:** Without the token, the read behaves like Eventual consistency (no promise about freshness) and may show the old balance. Store the latest token for each wallet in a session that every server reads. Or send the first read after a top-up to the write region.

> 🔗 **Go deeper:** [Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers) · [Consistency levels in depth](#db-cosmos-modeling/h-consistency-levels-in-depth) · [Q675. Stale address reads across 12 instances](#sa-m14/h-q675-stale-address-reads-across-12-instances)

### Q14. Cross-region quorum reads wreck timeline latency

> **Scenario.** A social network's timeline store runs Azure Managed Instance for Apache Cassandra in three regions, with three copies in each. A setting change moved reads and writes from LOCAL_QUORUM to QUORUM. Timeline p99 jumped from 9 ms to 160 ms. Explain why. Then design a table that sets the consistency level for each operation: timelines, follower counts and blocking a user. A block must work in every region within two seconds.

> **The idea:** A quorum is the number of copies that must answer. If that number includes far-away copies, every request waits for the network between regions.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** one settings change made every timeline request wait for answers from servers on other continents. Timelines that used to load at once now visibly hang, and people leave. The extra safety you get in return is mostly safety that nobody needed.

**The everyday analogy:** a large family lives in three cities, with three elders in each house. To decide tonight's dinner, two of the three elders at home were enough. Then someone changed the rule to "five of all nine". Now every decision waits for a phone call to another city. One elder with a bad phone line slows all three houses.

Where the comparison stops working: elders argue, but replicas (copies) do not. Waiting for more copies gets you a fresher answer, never a better decision.

#### Architectural answer

**1. Root cause / core challenge**

A quorum is the number of copies that must answer. QUORUM counts copies across the whole cluster, not per region. Cassandra defines it as a majority (n/2 + 1) of all copies. LOCAL_QUORUM is a majority of the copies in the local datacentre of the coordinator (the node that receives the request).

Do the maths. Three datacentres with three copies each gives **nine copies** of each row.

- LOCAL_QUORUM needs 2 of the 3 local copies, all a millisecond or two away.
- QUORUM needs 5 of the 9. The local datacentre has only 3. So **every** request must wait for at least two answers from another region.

So the change made every timeline read and write cross regions. The jump from 9 ms to 160 ms is the travel time between regions, plus the delay of the slowest of five copies. Travel times depend on which regions you use, so measure yours.

The change also tied the regions together: one slow region now slows all three.

And it gained almost nothing. A timeline belongs to one user, and mostly new items are added to it. If someone else's post is one second late in another region, the reader does not notice.

**How to prove it:**

- In the driver's metrics for each statement, split request time by consistency level. All of the slowdown is in the QUORUM requests.
- Compare coordinator time (`ClientRequest` read and write) with local read time per table. The local number stays flat while the coordinator number jumps. So the time is spent on the network. Managed Instance sends node metrics to Azure Monitor and Prometheus.
- Trace one read in cqlsh (the Cassandra command tool) with `TRACING ON`. The trace shows messages sent to copies in another datacentre.

**2. Production architectural fix**

1. **Undo the change now.** Set the default execution profile (a named group of driver settings) back to LOCAL_QUORUM. Fix the local datacentre in the driver's load-balancing policy, so the coordinator is always local.
2. **Choose consistency for each operation, not one default for all.** Give each operation its own named execution profile:

| Operation | Write | Read | Why |
|---|---|---|---|
| Add a post to timelines (fan-out) | LOCAL_QUORUM | n/a | Safe in the local region. Other regions catch up later. |
| Read my own timeline after posting | n/a | LOCAL_QUORUM | 2 + 2 > 3 in the region, so you see your own write |
| Timeline read | n/a | LOCAL_ONE, speculative retry | Cheapest. The table's `speculative_retry` setting asks a second copy when the first is slow. |
| Follower count | Event stream, then one stored total at LOCAL_ONE | LOCAL_ONE | Roughly right on purpose |
| Block a user | **EACH_QUORUM** | LOCAL_QUORUM | A majority in every region before the "done" reply |
| Unblock | LOCAL_QUORUM | LOCAL_QUORUM | If an unblock arrives late, nothing bad happens |

3. **Why EACH_QUORUM meets the two-second rule.** EACH_QUORUM replies "done" only after 2 of 3 copies **in every datacentre** have the block. A LOCAL_QUORUM read in any region asks 2 of 3 local copies. So at least one of them has the block. The block is visible as soon as the call returns. You pay this cost once, on a rare action that the user starts: about one round trip to the farthest region (100 to 200 ms, illustrative).
4. **Plan for a region that cannot answer.** Then EACH_QUORUM fails. Do not silently use a weaker level.
   - Write the block at LOCAL_QUORUM.
   - Publish a block event. The feed, messaging and comment services in every region read it, and they apply it when they read data.
   - Alert the on-call engineer.
   - Any cache of block lists must be cleared by that event. A cache lifetime (TTL) longer than two seconds breaks the rule.
5. **Do not use Cassandra counters for follower counts on the busy path.** Adding to a counter is not safe to repeat. So if an add times out, you cannot safely retry it. Instead, add up follow events in a stream processor and write the total every few seconds.
6. **Prove the target is met.** In each region, a test program blocks a test account every minute. It then reads the block back from the other two regions. Alert if the time until visible is above one second at p99.
7. **Safety rule.** The data-access library refuses QUORUM, ALL and EACH_QUORUM on keyspaces in several datacentres, unless the statement is on a reviewed list. Changes to driver settings go through code review, not a config map.

**3. Key trade-offs**

- **EACH_QUORUM for blocks:** correct as soon as it replies, but a block now needs every region to be up. The backup path uses events, so it becomes correct a little later and needs an alert.
- **LOCAL_ONE timeline reads:** fastest, but a slow local copy can return a slightly old timeline. Use LOCAL_QUORUM where users must see their own post.
- **Speculative retry:** lowers p99, but adds some read load.
- **Stored totals for counts:** cheap and safe to retry, but a few seconds old.

**Where this stops working:** some features need every action to be seen at once in all regions, for example shared editing across continents. Then choosing a level for each operation cannot hide the travel time. Give each object one home region, and send its writers there.

**Edge cases and exceptions:**

- **"Local" means local to the coordinator, not to your app.** The driver may have the wrong local datacentre name. Then a LOCAL_QUORUM request can run fully in a far region, while the settings look fine in review. After every release, check the coordinator's datacentre from each region, using traces or driver metrics for each node.
- **Block, then unblock, from two devices in two regions.** Cassandra keeps the write with the later time stamp. If the app servers' clocks differ, the older action can win. Send both actions through the blocker's home region, or store a version number and keep the higher one.

#### Follow-up question and quick answer

> **Follow-up:** Why not use plain QUORUM for blocks only? It is simpler than EACH_QUORUM.
>
> **Quick answer:** QUORUM's 5 of 9 can be the 3 local copies plus 2 in one other region. Then the third region has no copy when the reply is sent. A LOCAL_QUORUM read there misses the block. Only EACH_QUORUM promises a majority in every region.

> 🔗 **Go deeper:** [Quorums: N, R and W](#sd-consistency/h-quorums-n-r-and-w) · [Q246. Quorum placement for a two-region lock cluster](#sa-m05/h-q246-quorum-placement-for-a-two-region-lock-cluster)

### Q15. Enterprise staleness budget for 60 teams

> **Scenario.** A global shop group has 60 teams. They read from copies on Azure SQL, PostgreSQL and Cosmos DB, and each has its own view of how old data may be. Last year had nine checkout incidents. Reviews link four of them to replica lag of 5 to 90 seconds that nobody had an alert for. How do you set a limit on data age for each type of data? How do you build a shared read-routing library so users see their own writes? Which lag targets (SLOs) must every platform team publish and meet?

> **The idea:** Every delayed copy shows old data for a while. Teams need an agreed age limit for each kind of data, and one shared way to measure it.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** many teams read copies of the database that are behind the original, by a few seconds up to a minute and a half. Nobody agreed how old a copy may be. So a shopper can be charged a price, or promised stock, that changed a minute ago. The result is four checkout incidents in a year.

**The everyday analogy:** a big railway station where each platform has its own clerk who updates the departure board. Some clerks update every few seconds, some every minute and a half. No board says how old it is. So passengers run for trains that have already left. The fix: write the age on every board, set a maximum age, and send anyone who just bought a ticket to the booking office.

Where the comparison stops working: an old paper board at least looks old. A copy that is behind answers with the same confidence as a fresh one. So you need a heartbeat (a regular time signal) to see how far behind it is.

#### Architectural answer

**1. Root cause / core challenge**

Lag (a copy being behind) is not a bug. Every copy that is updated in the background has it. And it is at its worst exactly when checkout matters most: at peak write rate. Three gaps let it cause incidents:

- **No agreement.** Each team decided for itself which reads may be old. So a checkout service read stock or price from a copy that nobody had promised was fresh.
- **No shared measure.** Each database reports lag in its own way:
  - Azure SQL's `replication_lag_sec` measures from commit until the data is **saved on disk** on the geo-secondary (the copy in another region), not until readers can see it. Learn says to compare `last_commit` times on the two databases to measure the gap that readers see.
  - PostgreSQL's Read Replica Lag (`physical_replication_delay_in_seconds`) is the time since the last change that was replayed. So it goes up when the primary is idle.
  - Cosmos DB shows replication delay in the Consistency metrics in the portal.

  Nobody compared the same things, so nobody alerted.
- **No backup plan.** When lag grew, the code kept reading the copy.

**How to prove it:** put the four incidents, replica lag and checkout errors on one timeline. Then use the connection strings in the configuration to count how many services read copies during checkout.

**Worked example:** a price change is saved on the primary at 12:00:00, and a copy is running 90 s behind.

| Lag | Copy shows the old price until | Checkouts at the old price (illustrative 50 a second for that item) |
|---|---|---|
| 5 s | 12:00:05 | 250 |
| 90 s | 12:01:30 | 4,500 |

Lag does not create a new kind of error. It makes every error bigger, in line with how long it lasts.

**2. Production architectural fix**

1. **Define data classes and budgets.** A budget here is the maximum age allowed. Enterprise architecture owns the classes. Each product owner signs off the class for their data:

| Class | Examples | Maximum age | Read a copy? |
|---|---|---|---|
| 0 Decision | Stock reserve, payment, price charged | 0 | No: use the primary or the owning service |
| 1 Own writes | Basket, address, order status | You see your own writes; others 5 s | Yes, with a fence (a check marker) |
| 2 Shared reference | Catalogue, browse prices, reviews | 30 s p99, never above 5 min | Yes |
| 3 Analytical | Reports, extracts | 15 min | Yes, or the analytics platform |

2. **Measure lag the same way everywhere with a heartbeat.** Each relational primary writes a time stamp row every second. Lag is the current time minus the heartbeat that you read on the copy. This measures what readers really see. It works the same on SQL, PostgreSQL and MySQL, and it does not go up when the primary is idle. Keep the built-in metrics as a second signal.
3. **Give every team one read-routing library** (shape only):
   - The caller states a class: `Read(DataClass.OwnWrites, …)`.
   - After a write, the library stores a fence in the user's session. A fence is a marker that says "the copy must be at least this new":
     - PostgreSQL: the commit LSN (position in the change log, from `pg_current_wal_lsn()`), compared with `pg_last_wal_replay_lsn()` on the copy;
     - Cosmos DB: the session token. Learn says you can pass it between clients as it is;
     - Azure SQL: a time stamp compared with the copy's heartbeat.
   - It uses a copy only if the copy has passed the fence **and** its heartbeat age is inside the class budget. Otherwise it reads the primary.
   - A circuit breaker (an automatic stop switch) limits this fallback. If more than 20% (illustrative) of reads fall back, Class 2 reads are served from cache. This stops them all from hitting the primary at once.
4. **Platform teams publish lag targets (SLOs).** For example, p99 heartbeat lag of 2 s or less up to a stated write rate, and 10 s during announced batch times. Each team finds that write-rate limit with a load test, and alerts at half the budget. A missed target uses up the error budget (the allowed amount of failure). This works like any availability target.
5. **Set the rules:**
   - The architecture review asks for a data class on every new read path.
   - Connection strings for copies are given out only through the library's configuration. So a direct connection to a copy is reported as a rule breach.
   - The checkout reliability forum reviews the lag target reports every month.
6. **Roll it out in steps:**
   - Weeks 1 to 4: heartbeats and alerts on every copy.
   - Weeks 5 to 12: the library in the checkout and payment teams.
   - Next two quarters: the other teams, starting with those that had the most incident risk.

   Success means **zero checkout incidents caused by lag**, the same or a bigger share of reads on copies, and fallback to the primary under 5% (illustrative).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Fences and fallback | Users get correct reads | More primary load when lag jumps |
| Heartbeat measure | You can compare all database types | One write a second per primary, and a table to look after |
| Class 0 may not read copies | Removes this type of incident | The primary must be big enough for decision reads |

**Where this stops working:** writes may stay faster than a copy can apply them for long periods. Then lag grows without limit. Routing then pushes everything onto the primary. That needs sharding or a specially built read model, not a smarter library.

**Edge cases and exceptions:**

- **Fences after a failover.** A stored LSN or time stamp from the old primary may be newer than anything the new primary ever received. Then those sessions always fall back to the primary. Or worse, they compare numbers that mean nothing. Mark every fence with a primary epoch (a number that goes up at each failover). Throw away fences from an older epoch.
- **Seeing your own writes on another device.** A fence kept in the browser does not follow the user to their phone. So the new address can seem to disappear there, for up to the Class 1 budget. Keep the fence on the server, stored by user.

#### Follow-up question and quick answer

> **Follow-up:** A team says it is enough to send reads to the primary for 10 seconds after a write. Is it?
>
> **Quick answer:** Only while lag stays under 10 seconds, and this retailer saw 90. A fence, such as an LSN or a session token, is exact. A timer is a guess, and it fails without warning at peak. Allow timers only for Azure SQL, and only with the heartbeat check as well.

> 🔗 **Go deeper:** [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them) · [C#: read-your-writes routing](#sd-replication-sharding/h-c-read-your-writes-routing) · [Q226. Monotonic reads across two lagging replicas](#sa-m05/h-q226-monotonic-reads-across-two-lagging-replicas)

### Q16. Zero data loss halves instant-payment throughput

> **Scenario.** A pan-European instant-payments processor is told by its supervisor to show zero data loss if a region fails. Its two regions are 900 km apart. Synchronous replication (wait for the other region before saving) adds 11 ms to every commit. It cuts peak throughput from 8,000 to 4,000 transfers a second. The payment scheme needs 6,500 at peak. Which design meets both needs? How do you explain the choice between speed, throughput and recovery to the regulator and the board?

> **The idea:** Waiting for a far region makes each write take longer. Throughput depends on how many writes are in progress, divided by the time each one takes.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the regulator wants proof that no confirmed payment can disappear if a whole region fails. The simple way is to wait for the far region on every payment. But that halves the number of payments the system can handle, and peak demand is higher than half.

**The everyday analogy:** a notary office must send a copy of every signed document to a second office 900 km away before the customer may leave. If the clerk keeps the record book locked while waiting for each phone call back, the office serves half as many people. A smarter clerk records the document and frees the book for the next customer. Finished customers wait in a lounge until one phone call confirms the whole pile.

Where the comparison stops working: a pile of envelopes can arrive with one missing. But a transaction log is strictly in order. So a confirmation for the last entry really does cover every earlier one.

#### Architectural answer

**1. Root cause / core challenge**

The 11 ms is physics. Light in fibre travels about 200 km in a millisecond. So 900 km is about 9 ms there and back, before anything is saved to disk. What you can fix is the **halving**. That comes from Little's law (a simple queue rule), not from network bandwidth.

- Throughput = work in progress ÷ time for each item.
- At 8,000 transfers a second, with a commit taking about 11 ms, about 88 commits are in progress (8,000 × 0.011).
- Add 11 ms and keep that number the same: 88 ÷ 0.022 s is **4,000 a second**. That is exactly what you saw.
- So something limits how many commits can run at once. The usual cause is **row locks held while waiting for the far region**: on the scheme settlement account, on internal fee accounts, on the sequence row. A lock held for 22 ms allows at most about 45 commits a second on that row.

To reach 6,500 at 22 ms, you need about 143 transfers in progress, with no busy row forcing them into a single line.

**How to prove it:** run the load test with added delay of 0, 5, 11 and 20 ms. Chart throughput against delay, next to lock-wait time for each resource. If throughput falls as 1 ÷ delay, and lock waits are on only a few rows, then the number of commits at once is the limit.

**2. Production architectural fix**

Separate **safe saving** from **locking**. Commit locally and release the locks. But hold back the "done" reply until the commit is safe in the second region.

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

1. **Zone loss: lose nothing (RPO 0) inside the region.** RPO (recovery point objective) is how much data you can afford to lose. Run the primary zone-redundant. It copies to other zones (separate data centre buildings) at the same time as it commits, over a link under 2 ms.
2. **Region loss: reply "done" only after the far copy has saved it.** Azure SQL active geo-replication copies in the background. But Learn documents `sp_wait_for_database_copy_sync`. Call it after a commit. It waits until the last committed transaction is saved on disk **and replayed** on the geo-secondary.
   - Do not call it once for each transfer. A separate "barrier" service calls it every few milliseconds. It then releases every transfer that committed before that call started.
   - The locks are already gone, so the number of commits at once is no longer limited. Each transfer's reply takes about 11 ms longer. That is well inside the scheme's ten-second limit. Peak throughput goes back to what local commits can do.
   - Learn warns that the wait grows when there is a lot of unsent log. So alert on the barrier's wait time.
3. **Why nothing important is lost.** The log is in order, so one saved barrier covers every earlier commit. A transfer committed locally but not yet saved in the far region was **never confirmed**. If the region dies then, the scheme's request times out, and the payer is never told that it succeeded. Keep a log of instructions that is safe to repeat. Then operations can check those unclear items after a forced failover.
4. **Remove the busy rows too.** Split settlement and fee accounts into sub-accounts, chosen by transfer ID, and add them up every second ([Q21](#perf-m01/h-q21-shared-fee-and-suspense-accounts-cap-the-ledger)). Hand out sequence numbers in ranges, instead of using one sequence row.
5. **Options you rejected. Write down why:**
   - **Fully synchronous database copying** (wait for the far copy before every commit): this is today's design, and it fails on throughput.
   - **Cosmos DB with strong consistency:** this level allows only one write region for a multi-region account. Learn gives write time at p99 as twice the round trip between the two farthest regions, plus 10 ms. It only works with a third region that is closer.
   - **Synchronous journal plus background database copy:** copy a small journal of instructions synchronously, and replay it after failover. Event Hubs geo-replication has a synchronous mode (check the current docs). This has more moving parts.
6. **Present it as a decision table.** For each option show measured p99 commit time and peak transfers a second at 1.3x load. Also show RPO for **confirmed** payments, tested RTO (time to recover), running cost, and the failure you accept. The regulator gets the drill results and the steps for checking unclear items. The board signs what risk it accepts: "RPO 0 for confirmed payments; unclear items checked within N minutes."

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Commit, then barrier, then reply | Throughput is back; nothing confirmed is lost | +11 ms reply time; the barrier is a critical part |
| Sub-account sharding | No busy rows | Add-up jobs and matching checks |
| Synchronous journal | Only a small amount copied synchronously | Replay logic, data stored twice |

**Where this stops working:** the supervisor may define loss as any **locally committed** transaction, not any confirmed one. Then the barrier is not enough. You are back to synchronous commit. You must win throughput by removing every busy row and running more commits at once.

**Edge cases and exceptions:**

- **The barrier service restarts during a batch.** The transfers it was holding are committed but not confirmed. A new copy of the service must make a fresh `sp_wait_for_database_copy_sync` call before it releases them. That call covers every earlier commit.
- **Saved in both regions, but too late for the scheme.** A transfer can commit, be saved in the far region, and then miss the scheme's time limit. The scheme treats it as failed, while your ledger has moved the money. Put these on the unclear list with the ones never saved. Reverse or report them by the scheme's rules.

#### Follow-up question and quick answer

> **Follow-up:** The second region is unhealthy and the barrier wait grows to 2 seconds. What happens?
>
> **Quick answer:** Replies slow down. When the queue of waiting transfers is full, you refuse new ones, rather than confirm unprotected ones. The board decides this in advance: either keep RPO 0 and lose throughput, or switch to a reduced mode with a stated RPO for a limited time. Either way, it is a written, agreed switch. The on-call engineer does not invent it.

> 🔗 **Go deeper:** [Q287. Synchronous or asynchronous geo-replication for authorisations](#sa-m06/h-q287-synchronous-or-asynchronous-geo-replication-for-authorisations) · [Little's Law: the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [RPO and RTO: the two numbers that design everything](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything)

### Q17. On-premises primary leaves cloud replicas 40 seconds behind

> **Scenario.** A social platform is leaving its own data centres. Its MySQL user-graph primary is still on-premises (in its own building). Reads come from Azure Database for MySQL replicas over ExpressRoute. At the evening peak, replication lag reaches 40 seconds, and unfollowed accounts come back into feeds. Moving the primary is nine months away, and 25 teams depend on it. How do you find the cause: the network link, the speed the replica applies changes, or bursts of writes? What temporary design keeps feeds correct?

> **The idea:** Lag can come from the network, from a slow copy applying changes, or from bursts of writes. Measure each part before you choose a fix.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the main copy of who-follows-whom still lives in the old data centre. Feeds read from cloud copies, which run up to 40 seconds behind at the evening peak. So when someone unfollows an account, it keeps coming back into their feed. Users think "the app ignores me".

**The everyday analogy:** a newspaper is printed in one city and taken by truck to another. Late news can be slow for three reasons. The truck is stuck in traffic (the link). The local depot cannot sort the bundles fast enough (apply). Or tonight's special edition is three times thicker (a burst). The temporary fix is a small note attached to each copy at the shop: "these readers changed their minds today".

Where the comparison stops working: a shop can phone the printing press for the latest news. A replica cannot. So the feed service has to do the asking, through the GTID wait or the overlay (both explained below).

#### Architectural answer

**1. Root cause / core challenge**

The Azure replicas use **data-in replication**. This means binlog replication (copying MySQL's change log) from an outside source into flexible server, by file position or GTID (a unique ID for each transaction). Learn notes that it works with private access (VNet integration).

It does not work when the server can be reached only through a private endpoint.

Like every asynchronous (background) replica, lag has three possible sources. Each needs a different fix:

1. **Receive lag** (the link or the source). The replica's I/O thread (the worker that fetches the log) cannot pull the binlog as fast as the source writes it. The cause is ExpressRoute bandwidth, delay, or a busy source.
2. **Apply lag** (the replica). The binlog has arrived, but the replica cannot replay it fast enough. Causes: too few parallel workers, tables without primary keys, a long DDL (change to table structure), or a replica smaller than the source.
3. **Bursts** (the workload). Evening fan-out jobs, or large rewrites of the graph, produce more binlog than either stage can take. The queue then takes minutes to empty.

The returning accounts are the visible sign. An unfollow is committed on-premises. But the feed reads an Azure replica that has not applied it yet.

**How to prove which one.** Learn's troubleshooting page gives the signs to look for in `SHOW REPLICA STATUS`:

- **Receive lag:** the source's current binlog file is ahead of the file the replica has received. The I/O state is "Waiting for source to send event". Check source CPU. Then compare ExpressRoute `BitsInPerSecond` and `BitsOutPerSecond` with the circuit bandwidth, in one-minute steps over the peak.
- **Apply lag:** it is the same file, but the executed position (`Exec_Source_Log_Pos`) is behind the read position (`Read_Source_Log_Pos`). Check `performance_schema.replication_applier_status_by_worker`, and replica CPU and IOPS (disk operations each second).
- **Bursts:** the I/O state reads "waiting for the SQL thread to free enough relay log space". The slow query log on the source names the large transactions.

Draw three lines on one time chart, for three evenings: source binlog bytes a second, received position and executed position. The gap that grows shows you the cause.

**Worked example** (illustrative evening peak): the source writes binlog at 12 MB a second. The replica applies 10 MB a second.

- Each second of peak adds 2 MB of backlog (waiting work).
- That is 1/6 of a second of lag (2 ÷ 12).
- After 240 seconds of peak, there are 480 MB of backlog and 40 seconds of lag. That is the figure you see.
- After the peak, writes drop to 4 MB a second.
- So the replica has 6 MB a second spare, and clears the 480 MB in 80 seconds.

So a replica that is only 17% too slow builds tens of seconds of lag, because the shortfall adds up over the whole peak.

**2. Production architectural fix**

**A temporary design for correct feeds. It does not wait for the lag fix.**

1. **Lay recent graph changes over the replica data.** On every follow, unfollow and block, the graph service also writes a small change record. It goes to an overlay store (a small store of recent changes) in the same Azure region. This can be Azure Managed Redis, or a Cosmos DB container with TTL (automatic expiry).
   - Keep each record for longer than the worst lag: 10 minutes (illustrative).
   - The feed builder reads the replica, then applies the overlay for the viewer.
   - For each pair of users, the newest overlay record wins over the replica. So an unfollow hides the post at once, and a refollow shows it again.
2. **Read-your-writes for the person who acted** (they see their own change). For the user who just unfollowed, the feed service can wait for the replica to apply that write's GTID (`WAIT_FOR_EXECUTED_GTID_SET` with a 200 ms timeout). If it times out, use the overlay. This needs GTID mode on the replication link.
3. **Ship the overlay as a library, not a request to teams.** Put it in the shared graph-client package that the 25 teams already use. They get it with a version upgrade. Find the teams that read the graph tables directly from query logs, and move them first.

**Reducing the lag, by cause:**

- **Link:** size the ExpressRoute circuit for peak binlog traffic plus some spare. Compress replication traffic only if the MySQL version supports it (check the current docs).
- **Apply rate:** Learn says flexible server replicas apply in parallel by default. Help them:
  - Add primary keys to every replicated table.
  - Make the replica at least as large as the source.
  - Set `binlog_group_commit_sync_delay` on the on-premises source, about 1,000 µs as Learn suggests. This makes bigger commit groups that apply in parallel. Keep it at 0 on the replica.
- **Bursts:** slow down bulk graph jobs at the source, cut them into small transactions, and move DDL outside the peak.

**Rules for the nine months:**

- Publish a lag target (SLO), for example p99 of 5 s at evening peak (illustrative). p99 means the time that 99% are under.
- Graph-platform owners review it every week.
- Stop any new direct users of the replica.

Success means zero reports of unfollowed accounts coming back, and overlay hits that fall as lag falls.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Overlay store | Correct feeds, whatever the lag | Another store, a TTL to tune, a library to own |
| GTID wait | Exact for the person who acted | Up to 200 ms extra on that read |
| Bigger circuit | Removes receive lag | Running cost until the primary moves |
| Group-commit delay | Faster parallel apply | Small added commit time on-premises |

**Where this stops working:** the overlay covers single changes (unfollows, blocks). A bulk change, such as removing a mass of accounts, may be too big for the overlay or last longer than its TTL. Then feeds must read the primary, or pause that group of users, until the replica catches up.

**Edge cases and exceptions:**

- **Unfollow, then follow again inside the TTL.** If the overlay rule is "unfollow wins", a refollow stays hidden for up to 10 minutes. Store the latest action for each pair of users with its commit time at the source. Let the latest action win.
- **The lag figure is wrong during receive lag.** `Seconds_Behind_Source` compares the replay with what the replica has **already received**. So it can show near zero while the link is minutes behind. For your lag target, measure with a heartbeat table (a timestamp written on the source every second or so).

#### Follow-up question and quick answer

> **Follow-up:** Why not just reverse the direction now: primary in Azure, with on-premises replicas?
>
> **Quick answer:** That **is** the primary move. It is nine months of dependency work for 25 teams. Doing it early means every on-premises writer must cross ExpressRoute on each commit. The overlay makes feeds correct this week. The lag work lowers the risk of the final switch later.

> 🔗 **Go deeper:** [Azure Database for MySQL flexible server](#azs-databases/h-azure-database-for-mysql-flexible-server) · [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them)

### Q18. Consensus store caps flash-sale reservations

> **Scenario.** A flash-sale platform holds stock using leases (time-limited locks) in a three-node key-value store based on Raft. At 30 times normal traffic, all 12,000 lease writes a second go through the single leader. Lease p99 rises to 900 ms and checkouts time out. Someone suggests growing the cluster to seven nodes. Why will more nodes not raise write throughput? How do you split the coordination work, or remove it from the busy request path?

> **The idea:** In Raft, one leader handles every write and waits for most nodes to save it. More nodes add work, not write capacity.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** one single machine must approve every stock reservation in the flash sale. At 30 times normal traffic, that machine has far too much work. Checkouts time out and sales are lost. The easy-looking fix, adding more machines, gives that one machine even more work.

**The everyday analogy:** a restaurant kitchen is very busy on Friday night. One head chef must stamp every order ticket, read it out to each other chef, and wait for most of them to answer before cooking can start. Four more chefs means more reading out for each ticket, not more tickets. The fix is to give each waiter a pad of 100 tickets that are already stamped. Then the chef stamps pads, not orders.

Where the comparison stops working: extra chefs can at least cook. Extra Raft followers only copy the leader's log. They add safety and cost, but never capacity.

#### Architectural answer

**1. Root cause / core challenge**

Raft has a leader. The etcd FAQ says it clearly: the leader handles every request that needs consensus (agreement between nodes). The other nodes, the followers, pass writes on to it. For each lease write, the leader must:

- add one entry to its log and fsync it (force it to disk);
- send it to every follower;
- wait for a majority to fsync and confirm.

So write throughput is limited by **one machine's** disk and network, however many nodes there are.

**Seven nodes make it worse, not better:**

- The majority rises from 2 of 3 to 4 of 7. So each commit waits for a slower node, the fourth-fastest.
- The leader sends 6 copies of every entry instead of 2. That triples its network and CPU cost for each write.
- etcd's own advice: no more than seven members. Larger clusters write **slower**, because data must be copied to more machines.

Simple queue maths explains the 900 ms. By Little's law:

- 12,000 writes a second × 0.9 s is about **10,800 writes waiting or in progress**.
- A delay like that means writes arrive faster than the leader can handle them.
- The leader is 100% busy, and the queue grows until clients time out.

The design mistake comes earlier. **Stock reservation does not need one consensus log entry for each unit.** It needs a safe, all-or-nothing decrease of the count for each SKU (product code). Consensus is for rare, important decisions, such as cluster membership, configuration and leader election.

**How to prove it:** the store's metrics show the leader's proposal rate flat at its maximum, pending proposals growing, and WAL (write-ahead log) fsync time rising. Follower CPU is low. A load test at 3, 5 and 7 nodes shows the peak write rate falling as members are added.

**2. Production architectural fix**

1. **Say no to seven nodes.** Keep three nodes, or five if you need to survive two failures. Choose a leader disk with fast fsync, because that is the limit.
2. **Lease blocks of stock, not single units.** A checkout node asks the store for a **block** of, say, 100 units of a SKU, as one write. Then it gives out units from memory.
   - 12,000 reservations a second become about 120 consensus writes a second.
   - Unused units go back when the block lease ends, or when the sale ends.
   - Make blocks smaller as stock runs low. For the last few hundred, give single units, so stock is not left stuck on one node.
3. **Or move the decrease to a partitioned store** (one split into many parts). Keep stock for each SKU in Azure SQL or Cosmos DB, and decrease it only if some is left:
   - Azure SQL: `UPDATE … SET stock = stock - 1 WHERE stock > 0`.
   - Cosmos DB: a Patch `incr` of -1 with a filter condition. Learn documents conditional patch.

   Many SKUs are spread across partitions. A very busy SKU is split into buckets ([Q22](#perf-m01/h-q22-sneaker-drop-outruns-a-single-stock-row)).
4. **If you must keep consensus for leases, split it.** Run N separate Raft groups (multi-Raft). Each owns a hash range of SKUs. Throughput grows with the number of leaders. This does not help one viral SKU, so combine it with step 2.
5. **Control entry before reserving.** Put a waiting room before checkout. It lets shoppers in at the rate the reservation layer handled in testing, with 30% spare (illustrative). The consensus layer never sees 30x.
6. **Prove it.** Load-test at 30x with real production SKU popularity, for example the top SKU getting 20% of traffic. To pass: reservation p99 under 50 ms (illustrative), zero items oversold in the matching check, and leader proposal rate under 50% of its measured maximum.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Block leasing | 100x fewer consensus writes | Stock can stay stuck on a crashed node until the lease ends |
| Partitioned store, conditional decrease | Grows with more partitions | Very busy SKUs still need buckets |
| Multi-Raft | Keeps the store you know | More clusters to run; does not fix one busy SKU |
| Waiting room | Protects every layer | Shoppers wait, and the queue needs fair ordering rules |

**Where this stops working:** block leasing fails when stock is very small compared with the number of nodes. An example is 500 units across 200 checkout pods (app instances). Blocks of 2 or 3 leave too much stock stuck.

Use one conditional decrease in one main store for each unit. Put it behind a waiting room that lets in only slightly more people than the stock count.

**Edge cases and exceptions:**

- **A leader election during the sale.** While a new leader is chosen (limited by the election timeout), no consensus write succeeds. With block leasing, pods keep selling from the blocks they hold. So make blocks big enough to cover at least one election at peak rate.
- **A paused pod lives longer than its lease.** A long garbage-collection (memory clean-up) pause or VM freeze can let a block lease end. The pod still believes it owns the units, but the store has already taken them back. The result is oversell. So save each order with the block's lease ID (a fencing token, which proves the lease is current). Reject the order if that lease is gone.

#### Follow-up question and quick answer

> **Follow-up:** A checkout pod holding a block of 100 crashes. What happens to those units?
>
> **Quick answer:** They stay reserved until the block lease ends. So keep the lease short (30 seconds, illustrative), and have healthy pods renew it. When it ends, the store takes back the unused count. Each sold unit was already saved with its order. So the matching check adds up orders, not the pod's memory.

> 🔗 **Go deeper:** [Consensus](#sd-coordination/h-consensus) · [etcd: the cluster's memory, kept by Raft](#k8s-control-plane/h-etcd-the-cluster-s-memory-kept-by-raft) · [Admission and inventory](#sd-case-flash-sale/h-admission-and-inventory)

> **Mini-challenge:** *(Enterprise Architect)* A retail group's platform board must approve two standards for 40 teams. Standard 1: every Cassandra keyspace (a database), with three copies in each of three regions, uses QUORUM (a majority of all copies) "to be safe". Standard 2: after any write to a PostgreSQL primary, the app reads from the primary for 10 seconds, then goes back to the replicas. Last Black Friday, replica lag peaked at 25 seconds. Which flaws do you raise, and what do you approve instead?

<details><summary>Answer</summary>

**Standard 1 makes every request cross regions.** Three regions with three copies each is nine replicas. QUORUM needs 5 of 9, and the local region holds only 3. So every read and write waits for at least two answers from far away.

That is how a timeline went from 9 ms to 160 ms ([Q14](#perf-m01/h-q14-cross-region-quorum-reads-wreck-timeline-latency)). This standard would spread that problem to every system. Approve LOCAL_QUORUM (2 of 3 local copies) as the default.

Use EACH_QUORUM only for the small class of data that must be visible in every region, such as blocks.

**Standard 2 is a timer, and timers fail with no warning at peak.** With lag at 25 seconds, any read between 10 and 25 seconds after a write can return old data. Approve a fence instead. Keep the write's LSN (its position in the log). Read a replica only after it has replayed past that position ([Q11](#perf-m01/h-q11-notification-opens-a-post-the-replica-lacks), [Q15](#perf-m01/h-q15-enterprise-staleness-budget-for-60-teams)).

Then make each platform publish a lag target for each class of data, with an alert.

</details>

## Hot accounts, high-contention locking and inventory counters (Q19–Q27)

### Q19. Marketplace merchant balance row serialises captures

> **Scenario.** A payment company adds every card capture to the merchant's balance row in Azure SQL. One marketplace merchant now gets 3,500 captures a second at peak. All of them wait in line for the lock on that row. Posting p99 reaches 1.9 s, and there are 40 deadlocks a minute with the payout job. Compare three options: split into sub-accounts, add entries only and total them from time to time, or net them in batches. Explain what each does to real-time balance checks.

> **The idea:** A row lock lets only one transaction change the row at a time. The row's top speed is set by how long each transaction holds that lock.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** one very busy merchant's balance is a single row in the database. Every card payment queues to change it. Payments to that merchant now take nearly two seconds to post, and the payout job keeps blocking against them. The merchant's success is jamming the system.

**The everyday analogy:** at a wedding there is one gift book and one pen. Every guest must write their gift amount and update the running total before leaving. A better table has a box. Guests drop envelopes into it, and someone adds them up every few minutes. The family, who are the only ones spending, read "last total plus envelopes since then".

Where the comparison stops working: at a wedding, you would notice a guest putting in the same envelope twice. A retried capture is not so easy to notice. That is why every posting carries an idempotency key (a unique ID that stops it counting twice).

#### Architectural answer

**1. Root cause / core challenge**

Every capture runs `UPDATE balance SET amount = amount + @x` on the same row. It is inside a transaction that also inserts the posting (the record of the payment). The exclusive lock is held until commit. So the row's maximum rate is 1 ÷ the time the lock is held.

- At an illustrative 0.4 ms held, including writing the log to disk, one row handles about 2,500 updates a second.
- 3,500 arrive each second but only 2,500 can be served. So the row is over 100% busy, and the queue grows until the burst ends. That is your 1.9 s p99.

Azure SQL's optimized locking is always on. It releases row locks early and avoids lock escalation (swapping many small locks for one big one). But it cannot let two writers share **one** row. The second one waits for the first transaction's TID lock (the lock on its transaction ID).

The deadlocks come from **lock order**:

- A capture locks the balance, then inserts the posting.
- The payout job reads postings, then locks the balance to take money out.

Two things are locked in opposite order, 3,500 times a second. That gives you 40 deadlocks a minute.

The key point: **captures are credits** (money in). A credit can never overdraw the account. Only payouts, refunds and chargebacks take money out (debits). So only they need a live check of the available balance.

**How to prove it:**

- `sys.dm_exec_requests` shows `LCK_M_X` or `LCK_M_S_XACT_MODIFY` waits, all on one key.
- Deadlock graphs recorded through Extended Events show the capture and the payout as the two sides. The balance key and the postings index are the two locked things.

**2. Production architectural fix**

1. **Today:** make the payout job take locks in the same order as captures (balance first), and run it in small batches. Deadlocks drop to near zero. The busy row is still there.
2. **Lasting fix: add-only postings with a roll-up** (a job that totals them). This suits a merchant with mostly credits best.
   - A capture becomes **insert-only**: one posting row with an idempotency key. No balance row is touched.
   - Use a clustered key that does not grow in order, such as (merchant, capture ID), or use `OPTIMIZE_FOR_SEQUENTIAL_KEY`. Then inserts do not all crowd the last page.
   - A roll-up job, one for each merchant every second, writes `balance_snapshot(asof_posting_id, amount)`.
   - Available balance = latest snapshot + `SUM(postings after asof)`. That reads only a few rows, because it covers at most about a second of postings.
3. **Check debits against the exact balance.** A payout or refund locks the merchant's **debit gate** row. No capture ever uses this row. Then it works out the exact available balance (snapshot + newer postings − pending debits), inserts the debit posting and commits. Debits run at tens a minute, so this row never gets busy.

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

4. **Safety rule.** Alert when any single key goes above 50% of its measured maximum update rate (illustrative). Every quarter, load-test the top 10 merchants at 2x their peak.

**How the three options compare on available balance:**

| Option | Write path | Available-balance check | Cost |
|---|---|---|---|
| Sub-account sharding (N rows) | Credit a random one of N; capacity × N | Must add up N rows; a debit locks all N, or one with enough money | Debits get harder as N grows |
| Add-only plus roll-up | Insert only; no busy row | Exact: snapshot plus the last second | Roll-up job and snapshot table |
| Batched netting | Collect for 100 ms, then one total posting | Behind by the batch time | The buffer must survive crashes; added delay |

Batched netting is the right answer when the burst comes from a **single source**, such as a settlement file. For live captures, the buffer (waiting area) becomes a new place to lose money, unless it is a queue that survives crashes.

**3. Key trade-offs**

- **Add-only:** the best throughput and exact balances. Reads need a small sum, and postings keep growing, so partition (split) them by month.
- **Sub-accounts:** simple for credits. But every debit and every report becomes more complex.
- **Netting:** the cheapest writes, but the balance is always one batch behind. That is not acceptable when instant payouts read it.

**Where this stops working:** suppose a merchant had mostly **debits**, with thousands of refunds or payouts a second. Then the single debit gate would become the busy row. You would need to split the spendable balance into sub-accounts, and move money between them from time to time ([Q20](#perf-m01/h-q20-payroll-funding-account-locks-up-salary-day)).

**Edge cases and exceptions:**

- **Commits out of order confuse the roll-up.** Posting IDs are given out at insert time, but transactions can commit in any order. 1001 can commit before 1000. A snapshot taken "as of 1001" then misses 1000 for ever, because later reads only look at IDs above 1001. So total only up to a point that is older than your longest transaction (a few seconds), and let the newer rows cover the rest.
- **A retry after a timeout hits the unique key.** The first insert was saved, but the reply was lost. Treat a duplicate-key error on the idempotency key as success, and return the first posting.

#### Follow-up question and quick answer

> **Follow-up:** A chargeback arrives that would make the merchant's balance negative. Does your design allow it?
>
> **Quick answer:** Yes, on purpose. The card scheme forces chargebacks on you. So they go through the debit gate without the funds check, and can make the balance negative. Payouts are then blocked until it recovers. The rule lives in the gate, so it is applied in exactly one place.

> 🔗 **Go deeper:** [Balance as a projection, and snapshots](#fin-ledger/h-balance-as-a-projection-and-snapshots) · [A systematic method for eliminating deadlocks](#db-concurrency/h-a-systematic-method-for-eliminating-deadlocks) · [Optimized locking: TID locking and lock after qualification](#db-concurrency/h-optimized-locking-tid-locking-and-lock-after-qualification)

### Q20. Payroll funding account locks up salary day

> **Scenario.** On salary day, a payroll company's funding account at a neobank (online-only bank) gets 1,200 debits a second. Each runs `SELECT ... FOR UPDATE` on one row in Azure Database for PostgreSQL flexible server. Waiting for the lock pushes debit p99 to 3 s. Connections pile up to the pool limit, and other customers' transfers time out. How do you still stop overdrafts while removing the one-row queue? How do you limit the damage until the new design ships?

> **The idea:** If a lock is held across several network trips, the queue for that row grows quickly. Waiting requests then fill the connection pool and hurt other customers.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** on salary day a payroll company pays out from one shared account. Each payment locks that account while the system checks the balance. Payments queue for seconds. While they wait, they hold all the database connections. So ordinary customers' transfers start failing too. One client's busy day becomes everyone's outage.

**The everyday analogy:** a bank branch has one cashier on salary day. A factory's 1,200 workers queue for the same account. For each one, the cashier walks to the safe, checks the balance, walks back and writes the slip. Worse, the factory queue takes every seat in the waiting room, so other customers cannot even get a queue ticket.

Where the comparison stops working: a cashier gets tired, but a row never does. A row just cannot be in two transactions at once. So the only thing you can change is how long each one holds it.

#### Architectural answer

**1. Root cause / core challenge**

The code runs `SELECT ... FOR UPDATE`, then application logic, then `UPDATE`, then `COMMIT`. So the row lock is held across **several network round trips**.

- At an illustrative 1.5 ms held, one row serves at most about 650 debits a second.
- 1,200 arrive each second, so the queue grows for as long as the payroll run lasts.

Little's law (a simple queue rule) shows the damage:

- 1,200 a second × 3 s is about **3,600 debits waiting**.
- Each one holds a server connection from the pool while it waits.
- So the pool fills with sessions blocked on one row, and every other customer's transfer queues behind them.

One busy account became everyone's problem because they **share the connection pool**.

**How to prove it:**

- `pg_stat_activity` shows hundreds of sessions with `wait_event_type = 'Lock'` and `wait_event = 'transactionid'` or `'tuple'`. Follow the `pg_blocking_pids()` chains: they all lead back to the funding account's row.
- PgBouncer's (the connection pooler's) count of waiting client connections rises at the same moment.

**2. Production architectural fix**

**Limit the damage first (days):**

1. **Give the busy work its own pool.** The built-in PgBouncer's `pgbouncer.default_pool_size` applies **to each user and database pair** (default 50). Run payroll bureau debits under their own database role. Then they get their own limited pool, and cannot use up connections meant for normal customers' transfers.
2. **Fail fast instead of piling up.** Set `ALTER ROLE bureau_debits SET lock_timeout = '200ms'` and a `statement_timeout`. The service retries with jitter (a random delay), or tells the bureau "queued".
3. **Add a limit in the app** (a bulkhead, a wall that stops one problem spreading). Allow at most 32 debits in progress for each funding account (illustrative). All others wait in an in-memory queue with a deadline. So connections never queue at the database.

**Remove the one-at-a-time queue (weeks):**

4. **Hold the lock for one statement only.** Move the no-overdraft check into SQL:

```sql
-- shape only - check the current docs
UPDATE funding_account
SET balance = balance - $1
WHERE account_id = $2 AND balance >= $1
RETURNING balance;
-- 0 rows returned means insufficient funds: reject
```

   One round trip instead of three usually makes the hold time several times shorter. Measure it.

5. **Use batches, with a single writer for each account.** Send the bureau's debits to one writer for each funding account, through a queue partitioned by account. Each loop:
   - takes up to 200 debits;
   - locks the row once;
   - applies them in order against a running balance;
   - rejects any debit that would overdraw;
   - inserts the ledger rows and commits.

   1,200 debits a second become about 6 to 12 transactions a second. Each debit waits at most one batch window, for example 20 ms. No overdraft is possible, because one writer sees every debit in order.
6. **Split the balance into parts, if one writer is not enough.** When the bureau pays money in, split the funding balance into N sub-balance rows. Each debit takes from a part with enough money, using the conditional update above. Every part stays at zero or more, so the total does too: **overdraft is impossible by design**. A background job moves money into parts that run low. This stops money being stuck in one part while another rejects.
7. **Keep payroll off the busy path, if the product allows it.** Payroll files arrive hours early. So reserve the whole run's total with one debit when the file is accepted. Then pay each worker from that reserved amount, with no balance check for each item.

**Safety rule:** alert on any row whose lock waits are above 100 ms at p99. Make salary-day load tests part of the checklist for every new bureau.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Own pool and timeouts | Protects other customers within days | Bureau debits are rejected or queued at peak |
| Single-statement update | Several times more capacity | Still one busy row |
| Single-writer batching | About ten times more | Up to one batch window of extra delay; the writer must fail over cleanly |
| Split sub-balances | Grows with N | Rebalancing; it can say "not enough money" while money sits in another part |
| Reserve whole run | No check for each item | Needs the payroll file in advance |

**Where this stops working:** splitting and batching assume the account's total balance changes slowly compared with the debits. Some shared accounts receive and pay out thousands of times a second. They need a real ledger design: add-only postings with a debit gate ([Q19](#perf-m01/h-q19-marketplace-merchant-balance-row-serialises-captures)).

**Edge cases and exceptions:**

- **Session settings under transaction pooling.** A plain `SET lock_timeout` from the app stays on the server connection. The next client that borrows it gets the same value. Use the role-level setting shown above, or `SET LOCAL` inside the transaction.
- **A debit larger than any single part.** A salary of 50,000 is rejected when every part holds 40,000, even though the total is 400,000 (illustrative). Send large debits down a separate path that locks several parts in a fixed order. Or keep one part for large items.

#### Follow-up question and quick answer

> **Follow-up:** The single writer for the funding account crashes in the middle of a batch. Do you take the money twice when it restarts?
>
> **Quick answer:** No. Each debit carries the bureau's instruction ID as a unique key on the ledger table. The whole batch commits or nothing does. On restart, the writer reads the unfinished queue messages again. Duplicates fail the unique rule, and the writer marks them as already done.

> 🔗 **Go deeper:** [Pending, held and available balances](#fin-ledger/h-pending-held-and-available-balances) · [Formula: Little's Law for any pool](#sre-pillars/h-formula-little-s-law-for-any-pool) · [Idempotent transfers](#fin-ledger/h-idempotent-transfers)

### Q21. Shared fee and suspense accounts cap the ledger

> **Scenario.** A bank is moving 14 product ledgers onto one shared cloud general-ledger platform. Every product posts fees to the same 40 internal income and suspense (holding) accounts. These take 22% of all postings. Load tests run at twice today's 15,000 postings a second, but these accounts limit throughput to 9,000. How do you change the chart of accounts, the posting model and the platform contract across product teams? What must finance controllers and auditors agree to?

> **The idea:** A list of accounts made for reports can also decide what may be written at the same time. A few shared accounts then limit the whole ledger.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** every product in the bank books its fees into the same few dozen internal accounts. So a fifth of all postings queue for the same few records. Load tests stop well short of the bank's target. The accounting layout sets the limit, not the hardware.

**The everyday analogy:** a toll area has fourteen lanes. Every car must also stop at one central booth to have its toll written in one book. The fix is a count sheet in each lane, and a supervisor who adds the sheets into the book every minute.

Where the comparison stops working: nobody checks a toll count line by line. But a bank's auditor must trace each summary entry back to the single postings. So your "count sheets" are detail rows that can never change, not just running totals.

#### Architectural answer

**1. Root cause / core challenge**

The chart of accounts (the list of accounts) was designed for reports. But the platform treats it as a **concurrency model** (it decides what can be written at the same time).

- Today, 22% of 15,000 postings a second is 3,300 on 40 accounts.
- That is 80 a second on average. But fees are uneven: card fee income alone may take a large share (illustrative).
- At the 30,000 target, 6,600 postings a second must go to those 40 rows.

Each posting is a balanced journal entry (two sides that add to zero) in one transaction. So the customer side waits for the internal side's lock. At the observed limit, 9,000 × 22% is about **1,980 a second on internal accounts**. Above that, the busiest few are full, and every product's postings queue behind them.

No product team caused this. The platform offered "post to GL 4010" (general ledger account 4010) as one row, and 14 teams did the sensible thing.

**How to prove it:** in the load test, rank lock wait time by account. Expect the top five internal accounts to hold most of it, and customer accounts to show almost none. Then run the test again with the internal sides replaced by dummies.

Throughput should rise towards the target. That proves the limit is the internal accounts, not the platform in general.

**2. Production architectural fix**

1. **Chart of accounts: add a sub-account level.** GL 4010 (fee income) becomes 4010-[product]-[shard 00..31]. A shard is one part of a split. Financial statements add up by the GL code, so **the published accounts do not change**. Only the level of detail for postings changes. Treat suspense accounts the same way for each product. This also makes their age and owner clear.
2. **Posting model: two classes of account.**
   - **Balance-checked** accounts (customer accounts) post at once, with the funds check.
   - **Aggregating** (collect-then-total) accounts (income, suspense, clearing) receive the other side of the customer entry on a **split clearing sub-account**, chosen by transaction ID. There is no busy row, and each entry still balances.
   - A sweep job (a regular collection job) posts one summary entry for each product every minute, from the clearing shards to the GL income account. Every summary lists the detail IDs it covers.

   This spreads 6,600 internal postings a second over about 32 shards × 14 products × 2 (debit and credit). So a few hundred rows share the load. The GL account itself gets only a few entries a minute.
3. **Platform contract.** Product teams post through an API where they state the account **class**, not the physical row:
   - The platform owns the splitting, sweep timing and matching checks.
   - The contract states how fresh each class is. Balance-checked is live. Aggregating is "as of last sweep, at most 60 s".
   - A design review rejects any new internal account marked balance-checked without a business reason.
4. **What controllers and auditors must agree to:**
   - **Internal balances during the day are as of the last sweep.** Customer account balances stay live and exact.
   - **Completeness and accuracy:** detail postings never change and are kept. An automatic control proves two things for every sweep: the details add up to the summary, and the clearing shards add to zero after the sweep. Any difference raises an alert within minutes.
   - **Period end:** a final sweep runs at the cut-off time before the books close. The close checklist checks that all clearing shards are zero.
   - **Audit trail:** you can trace any GL summary line down to the transactions. The external auditor walks through this before go-live, and internal audit approves the control design.
5. **Rollout:** start with the two products that post the most fees. Run old and new side by side for one month-end. Then move the other products one by one. The finance architecture board decides (the CFO's representative, the head of internal audit, the platform owner). Success means 30,000 postings a second held in load tests, zero unmatched sweeps, and the same close timetable.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Split clearing plus sweep | Removes the limit | Internal balances up to a minute old during the day |
| Sub-account level | Same statements, clearer ownership | A change process for the chart of accounts, mapping tables |
| Account classes in the contract | The platform owns concurrency | Teams lose the freedom to "post anywhere" |

**Where this stops working:** a regulator or a treasury process may need a **live** balance on an internal account (for example, a cash buffer watched during the day). That account cannot collect and total later. Keep it balance-checked, and split its balance into parts as in [Q20](#perf-m01/h-q20-payroll-funding-account-locks-up-salary-day).

**Edge cases and exceptions:**

- **A posting crosses the period-end cut-off.** One stamped 23:59:59 may be saved after the final sweep and fall in the wrong period. Give every posting an accounting date when it is created. Sweep by accounting date. Make the final sweep wait until no older posting is still in progress.
- **Reversals of swept postings.** A reversal posted straight to the GL account breaks the "details equal summary" control. Send reversals through a clearing shard like any other posting, with a link to the original.

#### Follow-up question and quick answer

> **Follow-up:** The sweep job fails for 20 minutes during peak. What breaks?
>
> **Quick answer:** Nothing that customers see. Postings keep arriving in clearing shards. Only the general ledger's view of income during the day goes out of date. An alert fires once the last sweep is older than twice the interval. The job can catch up safely, because each summary records which details it covered.

> 🔗 **Go deeper:** [The chart of accounts](#fin-ledger/h-the-chart-of-accounts) · [Every money movement as balanced entries](#fin-ledger/h-every-money-movement-as-balanced-entries) · [Journal vs ledger](#fin-ledger/h-journal-vs-ledger)

### Q22. Sneaker drop outruns a single stock row

> **Scenario.** A sneaker marketplace releases 20,000 pairs of one shoe to 1.5 million waiting shoppers. It runs a conditional `UPDATE ... WHERE stock > 0` on one Azure SQL row. In tests, this handled 2,000 stock reductions a second. The release will bring 60,000 attempts in the first 10 seconds. How do you split stock into buckets or tokens, control who reaches the database, and check the leftovers? You must not oversell, and no pairs may be stuck in buckets while others look empty.

> **The idea:** A single stock row serves one buyer at a time. Limit who reaches it, and split the stock so buyers don't all wait in one line.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a famous shoe goes on sale. 1.5 million people try to buy 20,000 pairs in the same few seconds. The database row that holds the stock count can change only about 2,000 times a second, so it jams. Buyers who could have got a pair time out instead.

**The everyday analogy:** a cricket ground on final day has 20,000 seats, 1.5 million fans outside and one entry gate.

- Before the gates open, you hold a draw, so only ticket holders come (the waiting room).
- You open twenty entry gates (buckets).
- When the stands are nearly full, you close all gates but one. Then the last few seats are not left stuck behind closed gates.

Where the comparison stops working: a guard can see empty seats. From outside, an empty bucket looks the same as a busy one. So the router (the part that picks a bucket) needs its own map of buckets with stock. It also needs a final `SUM(qty)` check before it says "sold out".

#### Architectural answer

**1. Root cause / core challenge**

First the numbers:

- 60,000 attempts in 10 seconds is **6,000 a second**. That is three times the row's limit of 2,000.
- Only 20,000 pairs exist. So 1.48 million of the 1.5 million shoppers will leave without a pair.
- Most of the load comes from people who **cannot** succeed.

The conditional update is correct: it never oversells. It just handles one buyer at a time. 6,000 arrive each second and 2,000 are served. So the queue grows by 4,000 a second, timeouts start, and retries add more load.

So there are two problems:

- **Entry control:** stop 1.5 million people hitting a row that can satisfy only 20,000.
- **Parallel work:** let the 20,000 who can succeed do so at the same time.

**How to prove it:** run a load test with arrival patterns like production. Watch `LCK_M_*` (lock) waits on the stock row. Expect the decrease rate flat at about 2,000 a second, and client timeouts rising from the third second.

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

1. **Control entry before the database.** A virtual waiting room puts everyone who arrived before the release time into random order. Then it gives out signed, single-use **purchase tokens** in that order.
   - Give out about 22,000 tokens (illustrative, about 1.1 × stock) to cover people who drop out.
   - Give them out at a rate the database can handle.
   - Everyone else gets an honest "sold out, join the restock list" within seconds, instead of a loading spinner.
2. **Split stock into buckets.** Use 20 rows of 1,000 pairs, on separate pages, or in a memory-optimized table if the tier supports it. At about 2,000 decreases a second for each row, capacity is about 40,000 a second. That is far above the rate you let in. Each purchase does:
   - `UPDATE stock_bucket SET qty = qty - 1 WHERE sku = @s AND bucket = @b AND qty > 0`
   - plus an order row with the token as a unique key, in one transaction.

   **No oversell:** each bucket is decreased only if it has stock, and buckets do not share stock.
3. **Avoid a false "sold out".** The router keeps a small bitmap (a list of on/off flags) of buckets that still have stock. It is updated from the row count of each update.
   - If an update changes 0 rows, mark that bucket empty and try another non-empty one, up to three tries.
   - The router says sold out only when the bitmap is empty **and** a direct check of `SUM(qty)` returns 0.
4. **Gather the last pairs.** When total stock left drops below about 5% (1,000 pairs), the reconciler (a clean-up process) moves all leftovers into one bucket, in one transaction. The last pairs then sell through one row. Contention (fighting for the row) no longer matters, because little demand is left. This stops pairs being stuck in buckets while others look empty.
5. **Check what is left.** Tokens expire after 10 minutes (illustrative). Paid orders are final. Unpaid reservations go back to the merged bucket, and the waiting room gives out new tokens for them. At the end of the sale, check that `initial − SUM(qty) = count(paid orders)`.
6. **Fairness and bots.** Allow one token for each verified account and device. Tokens are signed and tied to the account, so they cannot be shared.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Waiting room plus tokens | The database sees about 22,000 buyers, not 1.5 million | A queue to build, fairness rules to publish |
| 20 buckets | 20x write capacity | Router and merge logic |
| Merge leftovers at 5% | No stuck pairs | A short single-row stage, fine when demand is low |
| Giving out extra tokens | Fewer unsold pairs | Some token holders find it sold out |

**Where this stops working:** one release may have many busy SKUs (product codes), such as 15 sizes of a shoe. Then you have more buckets, and one bitmap for each SKU. That is still fine.

But if stock is in millions and demand is spread out, buckets are extra work you do not need. One conditional decrease for each SKU, spread across partitions, is simpler.

**Edge cases and exceptions:**

- **The leftover merge races with buyers.** If the merge reads the leftovers and then writes the total, a purchase in between is counted twice. Move stock in one transaction that empties each source bucket with a condition, and adds exactly what it removed to the target.
- **Payment takes longer than the token.** A 3-D Secure check (the bank's extra verification) or a bank app can take longer than 10 minutes. Then the pair goes back to the bucket while the shopper is still paying. Extend the reservation when payment starts, and check it is still held before you take the money.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep stock in Redis (an in-memory store) with an atomic decrease, and skip the database?
>
> **Quick answer:** It is fine as a fast **gate** that rejects most attempts early. It must not be the main record of paid stock. A failover (switch to a spare) can lose recent decreases and cause oversell. Use it in front of the buckets. Let the database's conditional update and order row decide.

> 🔗 **Go deeper:** [Deep dive 3: the inventory gate and the slot claim](#sd-case-flash-sale/h-deep-dive-3-the-inventory-gate-and-the-slot-claim) · [Deep dive 2: the virtual waiting room and the lottery](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery) · [Q30. Sharding a hot seat-inventory entity](#sa-m01/h-q30-sharding-a-hot-seat-inventory-entity)

### Q23. Basket holds strand a third of sale stock

> **Scenario.** A homeware flash-sale site holds stock for 15 minutes when a shopper adds an item to the basket. During a 50x spike, 31% of stock sits in holds that never become sales. The clean-up job deletes expired holds in bulk, and this blocks new holds for four seconds at a time. The site shows "sold out" while items remain. How do you redesign hold length, expiry and release, so that both lock waiting and stuck stock go down?

> **The idea:** Held stock equals the rate of holds multiplied by how long each one lasts. Hold later and for a shorter time, and less stock gets stuck.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the site holds an item for 15 minutes as soon as someone puts it in their basket. Most of those people never buy. So a third of the stock is locked up. The clean-up job freezes new reservations while it runs. The shop says "sold out" while the items are still in the warehouse.

**The everyday analogy:** a cinema on the opening night of a popular film. It holds a seat for anyone who points at the seat map. Every few minutes, one worker walks round the hall to clear expired holds, and ticket sales stop while they walk. A better cinema holds seats only at the payment counter. It writes the end time on each hold, and lets any clerk sell a seat whose hold has ended.

Where the comparison stops working: cinema seats are all different. But your stock slots are all the same, so a buyer can take any free or expired one. That is why `SKIP LOCKED` can step past busy rows.

#### Architectural answer

**1. Root cause / core challenge**

Two design choices make each other worse.

**Holds start too early and last too long.** Little's law applies to stock just as it does to requests: units held = hold rate × hold length. If you hold when an item goes into the basket, every shopper who adds "just in case" locks a unit for 15 minutes.

- Illustrative peak: 2,000 adds a minute × 15 minutes = **30,000 units held**.
- If most never buy, you get the 31% of stuck stock you see.
- A 50x spike raises the hold rate, but purchases do not rise with it.

**Expiry depends on a sweeper** (a background clean-up job). A unit counts as held until the job deletes its row.

- A bulk `DELETE … WHERE expires_at < now()` touches thousands of rows for the same SKUs that new reservations are updating. So new reservations wait behind it.
- In SQL Server, a statement that takes more than about 5,000 locks can escalate to a table lock (lock the whole table). Azure SQL's optimized locking makes that much less likely, but a large delete still competes for locks.
- Worse, a hold that **has** expired still blocks sales until the sweeper reaches it. The site shows "sold out" while units are in fact free.

**How to prove it:**

- Draw held units, holds that became sales, and available units over the sale.
- Compare the sweeper's run times with reservation p99 spikes and blocking-chain records. Each four-second freeze should match a sweeper batch.

**2. Production architectural fix**

1. **Hold later and for less time.** Adding to basket shows live availability but holds nothing. The real hold starts at **checkout start**, for 5 minutes. A heartbeat (a regular "still here" signal) extends it in 2-minute steps while the payment page is open, up to 10 minutes.
   - Illustrative result: if 40% of baskets reach checkout, the hold rate is 800 a minute. 800 × 5 minutes = **4,000 units held**, down from 30,000.
2. **Make expiry lazy** (checked when needed), so availability never waits for a sweeper. Store stock as one row for each unit (a "slot") or for each small lot. Each row has a `status` and `expires_at`. Reserving takes **any slot that is free or whose hold has expired**, in one statement, and skips locked rows:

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

   An expired hold can be used again the moment it expires. Availability = slots that are free or expired. Keep it as a count for each SKU, or calculate it from an index on (sku, status, expires_at).

3. **Give the sweeper a smaller job.** It now only tidies rows for reports:
   - Delete in batches of 500 or fewer, with a short pause between batches.
   - Skip locked rows.
   - Run for one range of SKUs at a time, and never in the first minutes of a sale.

   Correct results no longer depend on it, so its speed does not matter.
4. **Release early on clear signals.** Release the hold when the shopper removes the item, the payment fails, or the session ends. Send a release event, so the unit returns at once, not at expiry.
5. **Be honest on screen.** When free stock is 0 but slots are held, do not say "sold out". Show "All remaining items are in shoppers' baskets: check back in a few minutes", and offer a notify-me option.
6. **Safety rule.** Alert when held stock stays above 15% for five minutes (illustrative). Hold length becomes a setting for each sale. The sales team owns it and sets it from purchase data.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Hold at checkout start | Much less stuck stock | A shopper can lose an item between basket and checkout |
| Lazy expiry on slots | No sweeper on the busy path | One row per unit or lot; more rows to index |
| Heartbeat extension | Fair to slow payers | Client and server timers must agree |
| Early release events | Stock returns faster | Another event path to test |

**Where this stops working:** slot rows suit thousands up to a few million units. Some SKUs have huge stock and little contention. For them, keep one count of held and free units for each SKU, with lazy expiry from a small holds table. One row for each unit is wasted there.

**Edge cases and exceptions:**

- **Background tabs miss heartbeats.** Browsers slow down timers in background tabs. So a shopper approving payment in their bank's app can lose the hold. Extend the hold on the server when the payment is created with the payment provider, not only on the client heartbeat.
- **Payment succeeds for a slot someone else took.** The hold expired, and another shopper took the unit seconds before the money was taken. Check who holds it at that moment. If it changed, take another free slot or refund automatically, and count these cases.

#### Follow-up question and quick answer

> **Follow-up:** The product team insists on holding when an item goes into the basket, because shoppers hate losing items at checkout. What do you offer?
>
> **Quick answer:** A short basket hold of 2 to 3 minutes. It becomes the 5-minute checkout hold only when the shopper moves on. Limit the number of active holds for each shopper. Then show the product team the stuck-stock and purchase figures from one sale run each way, and let the data decide.

> 🔗 **Go deeper:** [Inventory slots (Azure SQL Database), the source of truth](#sd-case-flash-sale/h-inventory-slots-azure-sql-database-the-source-of-truth) · [7. The atomic reserve and the batched expiry](#db-concurrency/h-7-the-atomic-reserve-and-the-batched-expiry) · [Q418. Locking choices for 20,000 seat holds a second](#sa-m09/h-q418-locking-choices-for-20-000-seat-holds-a-second)

### Q24. Central available-to-promise service times out tills

> **Scenario.** A shop chain with 900 stores and three online shops runs one central available-to-promise service (it says what can still be sold). Every sales channel calls it and waits. At holiday peak it gets 85,000 stock checks a second, p99 reaches 700 ms and store tills time out. Channel teams want their own stock copies. Finance fears losses from overselling of 0.4% of revenue. How do you divide stock between channels and set one company rule for how fresh it must be? How do you compare the speed gain with the cost of overselling?

> **The idea:** When every channel waits on one stock service, its slowness becomes everyone's slowness. Different questions need different levels of freshness.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** before each sale, every till in 900 stores and every online shop asks one central system "is this in stock?". At holiday peak it cannot answer fast enough. Tills freeze while customers stand waiting. Giving each channel its own stock copy is faster. But finance fears selling things that are not there.

**The everyday analogy:** in a hospital, every ward must phone the central pharmacy before giving any tablet, even the paracetamol already on its own trolley. A better way: each ward keeps a stocked trolley and reports what it used afterwards. Only controlled drugs need the phone call. The pharmacy moves stock between wards as needs change.

Where the comparison stops working: wards rarely give tablets back. But the rebalancer (the job that moves stock) can take unsold stock back from a channel. That keeps stuck stock low.

#### Architectural answer

**1. Root cause / core challenge**

Every sale in the company now waits on one service. Its p99 is now everyone's p99.

**Most of the 85,000 checks ask the wrong question.**

- A shopper at a till is holding the item. Store stock is a physical fact. So the till needs to decrease the count **after** the sale, not get a promise **before** it.
- Browse pages ask "roughly in stock?". An answer a few minutes old is fine.
- Only a few calls need a real promise: online checkout, click-and-collect and ship-from-store.

**One shared pool.** Each check calculates availability across all channels and places. So the last units of popular SKUs become busy keys.

**Finance's fear has a clear pattern.** Oversell happens only when a channel sells from old data **when stock is near zero**.

- With copies but no allocation (a share of stock for each channel), two channels can sell the same last unit.
- With allocation, each channel sells only stock it owns. So oversell is zero by design.
- The cost moves to **stuck stock**: units given to a channel that does not sell them.

**How to prove it:**

- Group one day of ATP calls by who called and why. Expect tills and browsing to be most of them.
- Compare past oversell losses with the SKU's stock level at the time of sale. Expect almost all of them to be below a few units.

**Worked example:** an illustrative split of the 85,000 checks a second.

| Caller | Checks a second | Needs an immediate promise? |
|---|---|---|
| Store tills | 45,000 | No: decrease after the sale |
| Browse and search | 32,000 | No: 60 s old is fine |
| Checkout, collect, ship-from-store | 8,000 | Yes, but mostly from allocation |
| Of those, SKU-locations under 5 units (10%) | 800 | Yes, central |

About 1% of today's calls need the central service at all.

**2. Production architectural fix**

1. **Set one company rule for freshness, in three tiers (levels).** Every channel states which tier each call uses:

| Tier | Use | Read from | How old it can be | Who owns oversell risk |
|---|---|---|---|---|
| Advisory | Browse, search, store-stock labels | Regional copy or cache | 60 s or less | Nobody: display only |
| Allocated promise | Online checkout, click-and-collect | The channel's own allocation, decreased locally | Exact within the channel | The channel, inside its allocation |
| Scarce | SKU-location under a limit, for example 5 units | Central reserve, 50 ms time limit | Exact | Central ATP |

2. **Tills stop waiting on the service.** A till records the sale locally and publishes a decrease event. It never waits for ATP, and tills with no network keep selling. Store stock is built from those events.
3. **Allocate stock to channels.** Online shops get allocations from warehouse stock, and from stores that allow ship-from-store. Each has a safety stock (a small reserve).
   - A rebalancer moves unsold allocation between channels every 15 minutes (illustrative), based on how fast each channel sells.
   - When a SKU-location drops below the scarce limit, its remaining units go back to central ATP. Then every channel must call ATP and wait for them. That is a tiny share of traffic.
4. **Size the central service for what is left.** That is scarce checks plus checkout promises. Partition it by SKU, use conditional reserve operations, and give it its own target (SLO): for example, p99 50 ms at 3x the scarce-tier peak.
5. **Compare speed with oversell using one model** that finance owns with you:
   - Expected oversell cost = number of sales made on old data near zero stock × average cost of a write-off (loss). Allocation pushes this towards zero.
   - Stuck-stock cost = units allocated but unsold at the end of the period × the cost of cutting their price.
   - Speed value = change in sales per 100 ms. **Measure it** with an A/B test (two versions compared) on one online shop. Do not assume it.

   Adjust the safety stock and the scarce limit until the total of all three is lowest. Report the result each month against the 0.4% fear.
6. **Govern it:**
   - A retail operations council (sales, finance, channel heads) owns allocation rules and limits.
   - The architecture board owns the tier rule. No new caller may wait on ATP without a Scarce-tier reason.
   - Move tills first, because that cuts the most load and needs no allocation. Then browsing, then online allocation.

   Success means no till timeouts, ATP traffic about ten times lower, and oversell losses below the agreed limit.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Tills send events only | Removes the biggest load, works offline | The store stock view is seconds behind |
| Channel allocation | No oversell between channels | Stuck stock; a rebalancer to run |
| Scarce tier central | Exact where it matters | The last units depend on a live call |

**Where this stops working:** some SKUs are scarce everywhere, such as a limited release. Then the scarce tier gets all the traffic again. Treat those as special releases, with a waiting room and stock in buckets ([Q22](#perf-m01/h-q22-sneaker-drop-outruns-a-single-stock-row)), not ATP.

**Edge cases and exceptions:**

- **An offline till reconnects.** It sends hours of sales at once, and the store's stock can go negative. Read negative stock as a sign that the shelf held more than the system knew. Slow down the replay, and mark the SKU-location for a count.
- **Stock moves back and forth across the scarce limit.** A return lifts a SKU-location from 4 to 5 units, a sale drops it back, and it changes tier every minute. Use two different limits (hysteresis). Enter the scarce tier at 5, and leave it only at 8 (illustrative).

#### Follow-up question and quick answer

> **Follow-up:** A store's physical count does not match the system, and its allocation was already promised online. Who wins?
>
> **Quick answer:** The physical count wins: you cannot ship what is not there. Freeze the store's ship-from-store allocation until the count is fixed. Send affected orders from the nearest other allocation, or tell the customer within the promised time (SLA). Track stock losses (theft, damage) separately from oversell, so the model stays honest.

> 🔗 **Go deeper:** [Deep dive 7: one global inventory, or one per region?](#sd-case-flash-sale/h-deep-dive-7-one-global-inventory-or-one-per-region) · [Q250. Strong global inventory versus 50 ms writes](#sa-m05/h-q250-strong-global-inventory-versus-50-ms-writes)

### Q25. Viral clip counters bloat one PostgreSQL row

> **Scenario.** A social video app stores view and like counts as columns on each post's row in Azure Database for PostgreSQL flexible server. A viral clip gets 40,000 increases a second. The row creates old row versions faster than autovacuum (the clean-up process) can remove them. Read p99 for that post rises to 600 ms. How do you redesign counting, for example by writing later in groups, using split counters or approximate counts? How fresh do you promise the creator the numbers will be?

> **The idea:** PostgreSQL keeps an old row version after each update. Very frequent updates to one row create dead versions faster than clean-up can remove them.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every view and like of a post rewrites the post's own record in the database. When one clip goes viral, that record is rewritten 40,000 times a second, and the database cannot clean up fast enough. Just opening that post becomes slow, at the very moment most people want to see it.

**The everyday analogy:** a village notice board where nothing may be erased. Every new count is a new sheet pinned on top. The caretaker may remove only sheets that nobody is still reading. During a big match the board becomes a thick pile, and every reader must search through it. The fix is a counter clerk who counts clicks for a second and pins one sheet.

Where the comparison stops working: paper sheets do not slow down other notices. But once a database page is full, each new row version also adds index entries. So the mess spreads beyond the one post.

#### Architectural answer

**1. Root cause / core challenge**

PostgreSQL uses MVCC, which keeps old versions of rows instead of changing them in place. Each `UPDATE posts SET views = views + 1` writes a **new row version** and leaves a dead one. At 40,000 increases a second, that one post makes 40,000 dead versions a second. Three things follow:

- **Version chains.** Sometimes no indexed column changes and the page has free space. Then the update is a HOT update (a cheap update that skips the indexes). Old versions can be removed during normal access, but only when no snapshot (a transaction's view of the data) can still see them. Any long-running transaction, or a replica with `hot_standby_feedback`, delays this. So readers of that post walk through longer and longer chains of dead versions.
- **Page overflow.** When the page is full, updates stop being HOT. Every index then gets a new entry, and the table bloats (grows with waste).
- **One at a time.** Every increase takes the row lock. The post's **read** also uses the same page, which many sessions are fighting over in memory.

The 600 ms read p99 comes from the busy page and the chain walk, not from slow SQL. Autovacuum cannot fix a write pattern that makes rubbish faster than any cleaner can sweep.

**How to prove it:**

- `pg_stat_user_tables` for `posts` shows `n_dead_tup` rising, and `n_tup_hot_upd` falling as a share of `n_tup_upd`.
- `pg_stat_activity` shows `Lock: tuple` and `LWLock: BufferContent` waits on that post.
- `EXPLAIN (ANALYZE, BUFFERS)` on the post read shows far more buffers (memory pages) than one row needs.

**Worked example:** illustrative sizes. A posts row of about 200 bytes means about 40 versions fit on an 8 KB page.

- At 40,000 updates a second, the page's free space is used up in about 1 ms, if clean-up cannot keep up.
- A 60-second report query holds back the xmin horizon (the oldest version still needed).
- That keeps 40,000 × 60 = **2.4 million** dead versions of that one post, and vacuum may not remove any of them.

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

1. **Move counters off the post row today.** Create `post_counts(post_id, views, likes)` with a low `fillfactor` (spare space on each page, 70, illustrative), so updates stay HOT. The post's content row stops changing. So reading the post is fast again, even before the new counting design is ready.
2. **Write later in groups (write-behind) for views.** Clients send view events to Event Hubs, keyed by post ID.
   - An aggregator (adding-up service) adds them up for each post each second.
   - Then it runs one `UPDATE post_counts SET views = views + $delta`.
   - 40,000 writes a second become **one** a second for that post.
   - Move the consumer checkpoint (its saved reading position) only after the database commit. Store the last applied event-batch ID with the count. Then a replay after a crash does not add the amount twice.
3. **Show a live number from split counters.** For the rising number on screen, increase one of 16 Azure Managed Redis keys for the post (`views:{id}:0..15`). Add them up when reading, and cache the result for a second. Redis is for display; PostgreSQL is the safe store. If Redis loses data, the next aggregator write corrects the screen.
4. **Likes are different: they are facts about each user.** A like must be safe to repeat and possible to undo.
   - Store `(post_id, user_id)` in a likes table with a unique key. That is insert-only, with no busy row.
   - Work out the count with the same adding-up process.
   - The user's own like shows at once on their device, and the server confirms it through the unique key.
5. **Use approximate counts where you do not promise exact ones.** Count unique viewers with HyperLogLog sketches, about 1% error (illustrative, depends on settings). A sketch is a tiny summary that estimates distinct items. Displays round the number ("1.2M"), which also hides small delays.
6. **Promise the creator this:**
   - The live counter updates within about 2 s, and is approximate while live.
   - Analytics totals are exact and final within 5 minutes.
   - Paid view counts (if creators are paid) are checked against the event store every day.

   Write it down. Creators complain about numbers that disagree, not about delay.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Separate counts table | Quick relief for post reads | Still one busy row for each viral post |
| Write later in groups | 40,000x fewer writes | Seconds of delay; writes must be safe to replay |
| Split Redis counters | Smooth live display | A second store; not the official record |
| HyperLogLog | Tiny memory for unique counts | Approximate by design |

**Where this stops working:** writing later suits counts that nobody spends. Gift balances and paid credits move money. They need a ledger with postings that are safe to repeat ([Q27](#perf-m01/h-q27-live-stream-gifts-flood-one-streamer-wallet)), not an aggregator that might replay.

**Edge cases and exceptions:**

- **All of the viral post's events go to one partition.** Say you key by post ID. Then every view of the busy clip goes to a single Event Hubs partition, which has its own throughput limit (check the current docs). For views, add a small random part (salt) to the key. Then the aggregator adds up across partitions for each post.
- **An unlike arrives before its like is counted.** The count drops to -1 for a second. Work out likes from added and removed rows in the likes table, and never show less than 0.

#### Follow-up question and quick answer

> **Follow-up:** Can't you just tune autovacuum to run all the time on the posts table?
>
> **Quick answer:** It helps a quieter table. But it cannot remove versions that an open snapshot still needs, and it cannot remove the one-at-a-time row lock. Tune it as good practice, with settings for each table, but change the write pattern. A cleaner cannot keep up with such a heavy flow.

> 🔗 **Go deeper:** [HOT updates and fillfactor: the update that skips the indexes](#db-postgres-mvcc/h-hot-updates-and-fillfactor-the-update-that-skips-the-indexes) · [The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back) · [C#: a sharded like counter](#sd-replication-sharding/h-c-a-sharded-like-counter)

### Q26. Twelve apps reinvent counters and balances

> **Scenario.** A social media group has 12 apps. Each built its own tables for likes, views, gift balances and rate limits, on four different database engines. Five of the last eight peak-traffic incidents came from one busy row in one of these tables. Each time, a different team invented the fix again. Do you build a shared counter-and-balance platform, publish a set of standard patterns, or both? What levels of throughput, freshness and correctness should the platform offer?

> **The idea:** Likes, balances and rate limits share one problem: many writers change one value. Solving it once, as a shared pattern, stops each team learning it in an incident.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** twelve apps each built their own way of counting likes, views, gifts and rate limits. Most of their busiest-day outages were the same jam in a different place. Each team fixed it alone, in a different way. So the group keeps paying for the same lesson.

**The everyday analogy:** a housing estate has twelve buildings. Each built its own water tank, pump and meter. Five of the last eight summer water shortages were the same kind of burst pipe. The estate then lays one shared water supply with grades (garden water, drinking water). The treasurer's cash box stays with the treasurer, under audited rules.

Where the comparison stops working: all water is the same. But a like is a fact about one user. So the shared service must remember who did what, not just how much.

#### Architectural answer

**1. Root cause / core challenge**

These look like four features, but they are one problem: **many writers aiming at one single value**. Each team met the busy row the first time something went viral. Each solved it in a rush during an incident, on its own database, from nothing.

Five of eight peak incidents means the group pays for the same lesson again and again. It also fixes it in different ways: one app's like count is exact, another's slowly goes wrong, and a third's gift balance can add twice on a retry.

The deeper problem is that the four needs require **different levels of correctness**, but teams used one tool for all of them:

| Need | Correctness | Freshness | Write rate for each key |
|---|---|---|---|
| Views | Approximate is fine | Seconds | Very high |
| Likes, follows | Exact after a short time; safe to repeat for each user | Seconds | High |
| Rate limits | Best effort; allow or block on failure, by rule | Milliseconds | Very high |
| Gift and coin balances | Exact, no loss, no double credit, can be audited | Spending side live | Moderate for each payer, extreme for each creator |

**How to prove it:** label the eight incident reviews by pattern and database. List every counter and balance table across the 12 apps, with peak writes a second for each key. The overlap makes the case.

**Worked example:**

- 12 apps × 4 needs = 48 separate builds on 4 database engines.
- 5 of 8 peak incidents is 62%.
- Illustrative live stream: 200,000 viewers, 1 in 100 sending a gift every 10 seconds, puts 200 credits a second on one creator's balance.
- One like per viewer per minute puts about 3,300 increases a second on one like count.

Both are one busy key. One needs an audit trail and the other does not.

**2. Production architectural fix**

Do **both**, with a clear line between them. Build a platform for the three common levels. Publish an approved pattern for money, because ledgers have business rules that the platform should not own alone.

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

1. **Platform tiers (levels), each with a published promise** (numbers illustrative; prove them in load tests):
   - **Tier A, approximate:** split counters and HyperLogLog sketches. Over 1 million increases a second for each key, readable within 2 s, with the error stated for each counter type.
   - **Tier B, exact after a short time:** events carry an idempotency key (a unique ID that stops double counting) into Event Hubs. An aggregator applies changes for each key to Cosmos DB with Patch `incr`. Exact within 30 s, no double counts on replay, and who liked what is kept as unique facts.
   - **Tier C, rate limits:** token buckets (each caller gets a refilling supply of permits) in Azure Managed Redis. Decision p99 under 2 ms. Each limit states whether to allow or block on failure (fail-open or fail-closed).
   - **Tier D, money:** not a platform API. An **approved ledger pattern**: double-entry, postings safe to repeat, an all-or-nothing check on the spending side, and a background path for the busy receiver that catches up ([Q27](#perf-m01/h-q27-live-stream-gifts-flood-one-streamer-wallet)). It ships as a sample implementation with tests. Finance and audit review each team that adopts it.
2. **The pattern library covers the rest.** It explains the thinking behind each tier and the bad patterns. Examples are counter columns on content rows, read-change-write balances, and increases that are not safe to repeat. It also has notes for each of the four databases in use, for teams that cannot move yet.
3. **Funding and return.** Pay for the platform centrally for a year. Then charge per million operations for each tier, with Tier A cheapest. Build the case from incident cost: five incidents × (lost revenue + engineering hours + creator trust). Add the repeated build work across 12 apps. Compare with a platform team of about six engineers (illustrative).
4. **Governance:**
   - The architecture review asks one question of every new design: "Is this a counter or a balance? Which tier?"
   - A custom build needs a written exception.
   - The platform publishes targets (SLOs) for each tier.
5. **Roll out in stages.** First the two apps behind the latest incidents. Then views and likes everywhere (easy moves). Then rate limits. Balances move only at each app's next ledger change.

   Success means **zero busy-row peak incidents** in counters within two quarters, growing platform use counted by keys, and a falling cost per million operations as volume grows.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Platform tiers A to C | One proven fix for most incidents | A central team, migration work, a shared dependency |
| Money as a pattern, not a service | Business rules stay with their owners | Less reuse; approval work for each app |
| Charging per operation | Honest usage signals | Teams may build their own to save money |

**Where this stops working:** the apps' balances may later join into one shared wallet (a coin used across the group). Then money no longer belongs to each app. Tier D must become a platform ledger service, with finance as joint owner.

**Edge cases and exceptions:**

- **A team picks the cheaper tier.** A gift count that is used for payouts is declared Tier A to save cost. Now money is quietly approximate. Refuse Tier A and B for any value used for a payout or invoice, and check this in the review.
- **Double counting during migration.** While both the old table and the platform count, totals double. Fix the old count as a starting number at a chosen switch point, and have the platform count only events after that point.

#### Follow-up question and quick answer

> **Follow-up:** The platform's Redis cluster goes down. What happens to likes, views and rate limits?
>
> **Quick answer:**
> - **Views:** the live display freezes, but saved counts still flow through Event Hubs and catch up.
> - **Likes (Tier B):** do not depend on Redis, so they keep working.
> - **Rate limits:** follow their stated rule. Fail-open limits let traffic through, with an alert. Fail-closed limits, such as for sign-ups, reject.
>
> The tiers mean that one outage has three predictable results, not twelve surprises.

> 🔗 **Go deeper:** [The like counter, three ways](#sd-storage-engines/h-the-like-counter-three-ways) · [A G-Counter in C#](#sd-multi-region/h-a-g-counter-in-c) · [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem)

### Q27. Live-stream gifts flood one streamer wallet

> **Scenario.** Two million people watch a live stream. Viewers send paid virtual gifts at 25,000 a second. Every gift adds to the streamer's coin wallet, which is one Azure Cosmos DB item. Throttling on that item loses gifts, and some viewers pay but their gift does not appear. How do you split the debit and credit steps? The viewer side must stay atomic (all or nothing) and fast, and the streamer's balance must catch up. How do you make sure nothing is lost or added twice?

> **The idea:** One database item has a fixed write limit. Save each gift as its own safe record, and let the total catch up later.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** during a huge live stream, every paid gift tries to add coins to one streamer's balance at the same moment. That one record cannot keep up. Gifts fail, some viewers pay but their gift never arrives, and the support queue grows very long.

**The everyday analogy:** at a wedding, every guest must hand their gift envelope to one uncle, who records each one before taking the next. The fix: guests write their own slips at their own tables. 64 helpers collect the slips into 64 boxes, which are added up at the end.

Where the comparison stops working: a helper can drop a slip. Here, the gift item is safely stored, and an hourly check proves every one was counted.

#### Architectural answer

**1. Root cause / core challenge**

Two separate faults cause one visible problem.

**The busy item.** Learn limits every logical partition (all items with the same key), and every physical partition (one server's share), to **10,000 RU/s**. RU (request unit) is Cosmos DB's measure of cost. Every gift writes the same item.

- At an illustrative 10 RU for each small update, 25,000 gifts a second need about 250,000 RU/s.
- That is **25 times the limit**, however much the whole container has.
- Many writes to one document at once also cause HTTP 449 ("retry with"). Learn says this means too many concurrent operations on the same object.

**The split write.** The code takes coins from the viewer, then adds them to the streamer, as two writes in two partitions. The credit may be throttled (HTTP 429) more times than the SDK retries.

Then the app gets an error, but the debit is already saved. Learn also notes that the SDKs do **not** retry write timeouts, because writes are not safe to repeat. Nothing records what is owed, so the gift disappears.

**How to prove it:**

- Normalised RU consumption, split by `PartitionKeyRangeId`, shows one range at 100% while the others are idle.
- `CDBPartitionKeyRUConsumption` names the wallet's partition key.
- A matching query finds viewer debits with no matching credit.

**2. Production architectural fix**

1. **Stop the loss today.** Write only the viewer side in the request. Credit the streamer later, in the background (step 3). Join fast repeated taps into one combined gift on the client ("x10").
2. **Make the viewer side one all-or-nothing write.** Store each gift as an item in the **viewer's** logical partition, next to their wallet. One transactional batch:
   - reduces the wallet with `Increment`, with a filter condition that blocks overdraft;
   - creates the gift item. Its `id` is a `giftId` that the client created when the viewer tapped.

   Learn's batch is all-or-nothing within one partition key. A retry with the same `giftId` gets 409 (already exists) on the create, which you treat as "already done". The 25,000 writes a second are now spread across hundreds of thousands of viewer partitions.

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

3. **Credit through the change feed (a stream of saved changes), into buckets.** A change feed processor reads gift items and writes to a credit ledger. The ledger is partitioned by a **flat made-up key**, `streamerId-bNN`, where the bucket is `hash(giftId) mod 64`. Do not use a hierarchical key (a key with levels) here. Learn says items that share a first-level key are kept on one physical partition until it passes 50 GB. That would bring the busy spot back.
4. **Make each credit safe to repeat, and cheap.** For each bucket in a change-feed batch, run one transactional batch:
   - up to 99 `Create` operations (one credit entry for each gift, `id = giftId`);
   - plus one `Increment` on the bucket's subtotal item (the limit is 100 operations).

   A gift delivered twice returns 409 on create. The whole batch is then undone, and you replay that group one gift at a time, skipping the 409s. Each bucket takes about 25,000 ÷ 64 ≈ 390 gifts a second. At an illustrative 6 RU per create, that is about 2,500 RU/s, a quarter of its limit.
5. **Read the balance as a sum.** Streamer balance = the 64 subtotals, read with `ReadMany` and cached for one second. Promise "credited within 5 seconds" (illustrative), and alert when the change feed lag goes above it.
6. **Prove nothing is lost.** An hourly check compares the total of gift items for each streamer with the total of credit entries. A stopped processor delays credits; it never drops them.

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
| Batch in the viewer's partition | Debit and gift are all or nothing; grows with viewers | Gift history is stored with viewers; streamer queries go to the ledger |
| 64 flat buckets | 25,000 writes spread across partitions | A balance read is 64 single-item reads |
| Background credit | No busy item on the request path | The streamer sees seconds of delay |

**Where this stops working:** the streamer may need to spend coins the moment they arrive (to send gifts on, or withdraw at once). A summed, delayed balance cannot approve spending. You then need a spending allowance for each bucket, as in [Q19](#perf-m01/h-q19-marketplace-merchant-balance-row-serialises-captures).

**Edge cases and exceptions:**

- **A repeated `giftId`.** If a bug in the client sends one ID for two taps, the second gets 409. The viewer pays once for two gifts, which is the safe direction. Use UUIDs (unique IDs), and alert on the rate of 409s. A sudden rise means a client bug.
- **Refunds.** Never delete a gift item to reverse it. The default latest-version change feed does not show deletes, so the credit stays. Write a reversal item that goes through the same path as a negative credit.
- **Adding more buckets.** Moving from 64 to 128 buckets changes `hash(giftId) mod N`. Store a version of the bucket count for each streamer, and add up both sets until the old buckets are merged in.

#### Follow-up question and quick answer

> **Follow-up:** The change feed processor falls ten minutes behind at peak. What does the streamer see, and how do you catch up?
>
> **Quick answer:** Credits arrive late, but none are lost, because the gift items are safely stored. Show a "pending" figure from a fast, unofficial counter fed by the gift API. Add processor instances, up to the number of leases (work shares). That number follows the physical partitions of the wallets container.

> 🔗 **Go deeper:** [Synthetic partition keys](#db-cosmos-partitioning/h-synthetic-partition-keys) · [Pending, held and available balances](#fin-ledger/h-pending-held-and-available-balances) · [Q19. Marketplace merchant balance row serialises captures](#perf-m01/h-q19-marketplace-merchant-balance-row-serialises-captures)

> **Mini-challenge:** *(Solution Architect)* On a televised charity appeal night, a bank's appeal account takes 4,000 donations a second. Each runs an `UPDATE` on one balance row in Azure Database for PostgreSQL flexible server, and holds the row lock for about 0.5 ms (illustrative). The connection pool has 400 connections, shared with everyday card payments. The on-call engineer suggests raising the pool to 1,600. Say what happens in the first second, and what you would do instead.

<details><summary>Answer</summary>

One row handles at most 1 ÷ 0.0005 = 2,000 updates a second. With 4,000 arriving, the row has twice the work it can do (utilisation 2), and the queue grows by 2,000 a second without end.

Every waiting donation holds a pool connection. So 400 connections are full of blocked donations in 0.2 seconds, and card payments queue behind a row they never touch ([Q20](#perf-m01/h-q20-payroll-funding-account-locks-up-salary-day)). With 1,600, the pool fills in 0.8 seconds instead.

You have gained 0.6 seconds, and four times as many sessions are stuck on one lock. More connections never raise a row's limit.

Start from the rule that must stay true. Donations are **credits** (money in), and a credit can never overdraw ([Q19](#perf-m01/h-q19-marketplace-merchant-balance-row-serialises-captures)). So stop updating a balance.

Insert each donation as an add-only record, with no busy row, and total them every second for the on-screen figure. Give the appeal its own small pool, so it cannot take connections from card payments.

Keep the balance-checked debit path only for the single transfer out to the charity.

</details>

## CQRS, event sourcing and projection lag (Q28–Q35)

### Q28. Day-trader streams of 400,000 events

> **Scenario.** A brokerage platform uses event sourcing (it stores every change as an event). Before it accepts an order, it rebuilds the account from its full event list. Busy day-traders now have 400,000 events, so checking their order takes 1.2 s against a 50 ms budget. Normal accounts take 4 ms. How do you design snapshots (saved current state), stream archiving or closing-the-books events to meet the budget again? How do you keep the audit record that regulators expect?

> **The idea:** With event sourcing, current state is built by replaying events. The longer the stream, the slower that is, so save snapshots and end streams regularly.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** before accepting a trade, the system reads the customer's whole trading history again to work out what they own. For the busiest traders that takes over a second for each order. These are the clients who trade most and notice first.

**The everyday analogy:** a bank clerk reads your passbook from page one before every withdrawal. That is instant for a retired person. For a market trader on their fortieth passbook, the queue goes out of the door. A snapshot is the "balance brought forward" line. The daily close is a new passbook each morning.

Where the comparison stops working: the clerk trusts the printed line. But your system must check it every night, because a bug in snapshots quietly makes every later decision wrong.

#### Architectural answer

**1. Root cause / core challenge**

Rehydration (rebuilding state from events) takes longer as the stream gets longer. This design pays that cost on **every order**.

- 1.2 s for 400,000 events is about 3 µs to read and apply each event.
- A typical account with about 1,300 events takes 4 ms.
- The busiest clients also send the most orders. So the slowest path runs most often.

The deeper mistake: checking an order needs only a small state (cash, buying power, positions, open orders). But the aggregate (the account object built from events) rebuilds years of trades to get it. The audit record and the decision state have been joined into one.

**How to prove it:**

- Add a trace span (a timed step) around "load aggregate", with the event count as an attribute. Chart time against count: it should be close to a straight line.
- Chart how long the streams are. Usually a fraction of a per cent of accounts hold most of the events.

**2. Production architectural fix**

1. **Snapshots now.** After every N appends (start with 1,000), write a snapshot in the background. It holds the state, the stream version it covers, and a schema version.
   - Rebuilding becomes one single read, plus at most 1,000 newer events: about 3 ms to apply them, plus one or two page reads.
   - Snapshot writes are never on the order path. If one fails, the next append tries again.
2. **Keep busy accounts in memory.** Give each account a single writer (an actor, or a worker that owns a partition). Then it rebuilds only when it starts or takes over after a failure. Each order still appends with an expected-version check. If the check fails, another writer changed the stream, so reload the newer events and check again. Normal p99 is now the append time, not the replay time.
3. **Close the books each trading day.** At the end of the day, append `DayClosed`, with positions, cash, unsettled trades and the hash (fingerprint) of the last event. The next day's stream (for example `acct-42:2026-12-15`) starts with `BalancesCarriedForward`. A day trader's busiest stream is now thousands of events, not hundreds of thousands. Snapshots become a second line of defence.
4. **Archive closed streams without losing them.** Keep recent days in fast storage for as long as you need quick rebuilding (say 90 days, illustrative). Then copy closed day streams to Blob Storage with a **locked** time-based retention policy. WORM means "write once, read many".
   - Learn says locked WORM was assessed against SEC 17a-4(f), CFTC 1.31(c)-(d) and FINRA 4511.
   - For MiFID II (an EU trading law), ESMA's Q&A sets record keeping at five years, and the regulator can ask for up to seven.
   - Set retention to the longest rule that applies.
5. **Keep the audit record provable.** Snapshots and `DayClosed` events are calculated from the record. They are never the record itself. A nightly control replays the closed day from its starting balances and compares the result with `DayClosed`, field by field. A difference stops the next snapshot and pages the ledger team.
6. **Version snapshots on purpose.** When the account's data shape changes, build snapshots of the new version offline before you deploy. Never fall back to a full replay on the busy path.
7. **Safety rules.** Alert when events since the last snapshot are more than 2,000, or a snapshot is older than one trading day. Keep a load test with made-up 400,000-event accounts as a release check.

```text
Order path, before and after (illustrative)
before: read 400,000 events + apply  ~1,200 ms
after:  in-memory state, append only     ~5 ms
cold:   snapshot read + <=1,000 events  ~10 ms
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Snapshots | Quick, no model change | Versions to manage; storage still grows without limit |
| In-memory single writer | p99 close to the append time | Placement, failover and warm-up to run |
| Daily close | Streams stay short by design | End-of-day logic must be exactly right |
| WORM archive | Meets legal retention, cheap storage | Rebuilding old state takes minutes, not milliseconds |

**Where this stops working:** checking an order may need state from many accounts, such as a credit limit for a household or the whole firm. Then the aggregate boundary is wrong. Put the limit in its own small aggregate, or a pre-trade risk service, as in [Q46](#perf-m01/h-q46-pre-trade-credit-check-pays-a-transatlantic-trip).

**Edge cases and exceptions:**

- **Late corrections to a closed day.** A cancelled trade from yesterday cannot reopen a stream that is sealed in WORM storage. Append a correcting event to today's stream that points to the original, and have the nightly control include it.
- **Company actions between sessions.** A share split recorded after `DayClosed` belongs in the new day's stream, after `BalancesCarriedForward`. Never edit it into the closed day.
- **No quiet midnight.** Some markets trade almost all day and night. Then close on a business-date cut-off. The single writer holds new orders for the few milliseconds it takes to append `DayClosed`.

#### Follow-up question and quick answer

> **Follow-up:** The regulator asks for the account's exact state at 14:32:07 on a day three years ago. How long does that take?
>
> **Quick answer:** Get that day's archived stream and the previous `DayClosed`. Check the hash chain (each record's fingerprint includes the one before). Then replay up to that time. That takes minutes, which meets any deadline for requests, and it never touches the trading path.

> 🔗 **Go deeper:** [Q222. Unbounded account stream hits the partition ceiling](#sa-m05/h-q222-unbounded-account-stream-hits-the-partition-ceiling) · [Balance as a projection, and snapshots](#fin-ledger/h-balance-as-a-projection-and-snapshots)

### Q29. Celebrity post stalls one projector partition

> **Scenario.** A social network sends post, like and comment events from Azure Event Hubs into a feed view for each user. The events are split by author. When a celebrity posts, one partition gets 30 times its normal rate. The process that builds the view falls nine minutes behind, while the other 31 partitions stay up to date. Why will adding consumers not help? How do you re-key, split busy authors or give events priority, so that delay stays under five seconds for everyone?

> **The idea:** Events with the same partition key go to one partition, read by one consumer at a time. More consumers can't share the work of one busy key.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** when a celebrity posts, millions of reactions go into one lane of the event pipeline. The one worker reading that lane falls minutes behind. Fans see old feeds while everyone else is fine, which makes the problem very hard to find.

**The everyday analogy:** a cricket ground has 32 gates. Your gate is chosen by the star you came to watch. When the biggest star plays, gate 7 has a queue back to the station, while 31 gate staff stand idle. More staff do not help, because only one can work gate 7. The fix is to give out gates by seat number (a new key).

Where the comparison stops working: fans do not care about entry order. But an edit must come after its create. So only events that do not need order get spread out.

#### Architectural answer

**1. Root cause / core challenge**

The partition key sends every event about the celebrity's post to one partition, through a fixed hash. Learn is clear about consumers: within a consumer group, **one epoch consumer (an exclusive reader) owns a partition at a time**.

Processor instances beyond the number of partitions do nothing. So the limit for that celebrity is the speed of one projector, whatever you deploy.

Two kinds of work pile onto that one owner:

- **Uneven volume.** Likes and comments from millions of fans are keyed by the author, not by the fan.
- **Uneven work.** If the projector copies each new post into followers' feeds (fan-out), one event becomes millions of feed writes on one consumer.

Lag is waiting work divided by the rate of clearing it. With illustrative numbers:

- 500 events a second become 15,000 at 30 times.
- A projector that clears 2,000 a second gains waiting work at 13,000 a second.
- About 85 seconds of peak builds about 1.1 million events, which take nine minutes to clear.

**How to prove it:** measure lag for each partition: now minus the `EnqueuedTime` of the last processed event. One partition keeps climbing. Group that partition's events by key: one author is most of them.

**2. Production architectural fix**

1. **Choose keys by what needs order, not by author.**
   - Post events (create, edit, delete) need order for each post: key by `postId`.
   - Like and view counts give the same result in any order. So they need no order. Key them by `postId` plus a shard (part number), `hash(userId) mod 16`. Then one viral post spreads over 16 partitions.
   - Comments need order only for display. Key them by `commentId` and sort by time when reading.
2. **Stop copying posts of very popular authors.** Above a follower limit (say one million, illustrative), do not write the post into followers' feeds. Write one record to that author's "recent posts" list. The feed builder merges those lists when the feed is read. All large feeds use this mix, and it removes millions of writes for each celebrity post.
3. **Make normal fan-out parallel.** For other authors, the projector sends fan-out tasks of, say, 5,000 followers each to a second event hub with no key (round-robin, in turn). Now all 32 partitions and all consumers share the work.
4. **Combine counters.** Each counter consumer adds up changes for each post each second, and writes one increase, not one write for each like.
5. **Give feed-visible events their own lane.** Post creates and deletes go to a small priority hub with its own consumers. A burst of likes can then never hold up a post or a removal.
6. **Plan the partition change.** Learn says Standard tier partition counts cannot change after creation. Premium and Dedicated can add partitions, but that changes which key goes to which partition. Either way, create a new hub and switch over at a quiet time.
7. **Set the target on the worst partition.** Alert when the highest lag of any partition is above 5 seconds, not the average. Load-test a celebrity post at 30 times normal. Require every partition to clear at least twice the peak arrival rate.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Split counters by user hash | A viral post spreads over 16 partitions | The count is a sum; order is gone, which counters do not need |
| Read celebrity posts at read time | Removes the biggest fan-out | The feed read merges one more list |
| Fan-out tasks, round-robin | All consumers share busy work | Two hops, more events |
| Priority lane | Posts never wait behind likes | Another hub and consumer to run |

**Where this stops working:** one post's comment thread may need one strict order at a rate above one partition's limit. Then either order the comments when reading and accept small changes in order, or split the thread into pages, each with its own order.

**Edge cases and exceptions:**

- **Like then unlike.** Because the shard is `hash(userId)`, one fan's like and unlike go to one partition, in order. With a random shard, the unlike could be applied first and make a count negative.
- **An author crossing the limit.** Older posts were copied into feeds, newer ones are read from the list, so a feed can hold both. Remove duplicates by `postId` when building the feed. Use two different limits (switch at one million, back at 800,000, illustrative), so authors do not move back and forth.
- **A lag figure that misleads.** "Now minus `EnqueuedTime`" shows ten minutes on a partition that simply received nothing for ten minutes. Report time lag only when the last added sequence number is ahead of the last processed one.

#### Follow-up question and quick answer

> **Follow-up:** Why not remove the partition key completely and publish round-robin?
>
> **Quick answer:** Then an edit or delete can be processed before its create, and a deleted post comes back. Round-robin is safe only when the projector can handle any order: put a version on every event, and let the newest version win.

> 🔗 **Go deeper:** [The whale customer problem](#messaging-delivery/h-the-whale-customer-problem) · [Q277. Hot site key pins 60 percent to one partition](#sa-m06/h-q277-hot-site-key-pins-60-percent-to-one-partition)

### Q30. Stock change fans out to 11 read models

> **Scenario.** A marketplace uses CQRS (separate models for writing and reading). It copies price, stock and seller rating into 11 read models, such as search, category pages and recommendations. During a 20x flash sale, each stock change causes 11 writes. These writes use 70% of the Cosmos DB RU budget. Search still shows "in stock" 40 seconds after an item sells out. How do you reduce the extra writes? How do you decide which read models need fresh stock and which can be behind?

> **The idea:** With read models, one change can cause many writes. Copy a fast-changing value only to the views that really need it.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** every sale rewrites the item's stock level in eleven places. So a flash sale becomes a flood of record keeping that uses up the database budget that checkout needs. Meanwhile search shows sold-out items as available. Shoppers tap, find nothing and leave.

**The everyday analogy:** in a supermarket sale, each tin of beans sold sends a worker to update eleven signs around the shop. The workers block the aisles and shoppers cannot reach the tills. Change a sign only when the shelf changes state ("plenty", "few left", "gone"), and let the till check the shelf itself.

Where the comparison stops working: a printed sign cannot be queried. But a check at read time can, so search can show nearly live state with no worker at all.

#### Architectural answer

**1. Root cause / core challenge**

Stock was designed like price: a field copied everywhere. But stock changes on every sale, and in a flash sale that is thousands of times a second. Each decrease now costs 11 writes. Each write usually replaces the whole document, and its RU cost grows with document size.

With illustrative numbers:

- 3,000 decreases a second at 20 times become 33,000 read-model writes a second.
- At about 15 RU each, that is roughly 500,000 RU/s.
- It competes with checkout in the same account. That is why the projectors take 70% of the budget.

The 40-second delay has the same cause. Search is the 11th consumer in a queue that is busy with ten others. Then its index writes the update in batches.

**How to prove it:** split RU use by operation and by caller. Projector writes are most of it. For each read model, chart the time from the `StockChanged` event to the visible update.

**2. Production architectural fix**

1. **Sort every read model by what it really needs.**

| Read model | Needs | How fresh |
|---|---|---|
| Basket, checkout | Exact count when deciding | Read the inventory service, never a copy |
| Search, category, product label | State only: in stock, low, sold out | Seconds |
| Recommendations, email, feeds, sitemap | Leave out sold-out items | Minutes |

2. **Send state changes, not every decrease.** The inventory service sends `AvailabilityChanged` only when a SKU (product code) crosses a limit: in stock, low, sold out, back in stock. A SKU that sells 10,000 units in the sale sends about three events, not 10,000. This one change removes almost all the extra writes.
3. **Add availability at read time for search.** The search index keeps the slowly changing fields. The search API takes the top 48 results. It gets their availability state in one call from a small, fast store. This can be a Redis hash, or Cosmos DB `ReadMany` on an availability container. What the shopper sees is now about a second old, however far behind the index is. The index still gets the sold-out change as a small update. So the "in stock only" filter catches up within seconds.
4. **Write less for each update.** Use patch operations on the one field that changed, not full replaces. Combine changes for each SKU within a second, so only the last value is written.
5. **Protect checkout's capacity.** Move read models to their own container or account with their own RU/s. Where they must share, turn on priority-based execution and mark projector writes as low priority. Learn says it is best effort with no SLA (promise). So treat it as a soft protection, not a guarantee.
6. **Publish a freshness target (SLO) for each read model** (for example, label state p99 under 5 seconds). Measure it from the event time to the visible time.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| State-change events | Writes fall to a tiny fraction | Read models lose exact counts, which they do not need |
| Add availability at read time | Display fresh within a second | One more lookup for each search page |
| Separate capacity | Checkout never runs short | More capacity to own |
| Checkout reads the real source | No oversell from an old copy | The inventory service is on the critical path |

**Where this stops working:** with many small sellers whose SKUs hold one or two units, almost every sale changes the state. Then state-change events save little. The read-time check and the real basket check carry the whole load.

**Edge cases and exceptions:**

- **Moving back and forth at a limit.** Returns and abandoned baskets push a SKU above and below "low" again and again. Use two different limits (low at 10, back in stock at 15, illustrative) and a minimum time in each state.
- **Reservations that expire.** As basket holds end after the sale, "sold out" turns back into "in stock" in a burst. Calculate the state from stock on hand minus reserved. Send those changes in batches to read models that only need minutes.
- **State changes out of order.** An older "in stock" that took a slower path can overwrite a newer "sold out". Put a version on each SKU, and update only when it is newer.

#### Follow-up question and quick answer

> **Follow-up:** Search says "in stock", the shopper taps the item, and it is sold out. Is that acceptable?
>
> **Quick answer:** Yes, if the agreed rule says so: search may be a few seconds old, and the basket is the truth. Track "sold out on tap" as a measure, and keep it below an agreed rate. If it rises, shorten the read-time cache before you add more copy writes.

> 🔗 **Go deeper:** [Pattern: Materialized View](#dp-cqrs-event-sourcing/h-pattern-materialized-view) · [Q22. Sneaker drop outruns a single stock row](#perf-m01/h-q22-sneaker-drop-outruns-a-single-stock-row)

### Q31. Global sequence column caps event appends

> **Scenario.** A payments firm built its own event store on Azure SQL. Every event gets a global sequence number from one identity column, so readers can read in order. At 18,000 writes a second, inserts fight for the last page. Throughput stops growing at 40% CPU. Readers still miss events, because transactions commit in a different order from the numbers. How do you redesign ordering, with a version per stream, positions per partition, or a log such as Event Hubs? Writes must scale and readers must stay correct.

> **The idea:** One global sequence number makes every insert compete for the same place. Order is usually needed only within one stream or partition.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** every payment event takes a number from one shared counter. So all writers crowd one spot in the database, and throughput stops while the CPU is half idle. Worse, the numbers do not match the order in which events become visible. So readers sometimes skip one. In payments, that is a missing transaction.

**The everyday analogy:** a busy post office at festival time, where every clerk must write on one ledger page with one pen. A customer with ticket 1001 is still filling in the form, and ticket 1002 goes ahead. The courier collects "everything up to 1002" and leaves 1001 on the counter.

Where the comparison stops working: a courier would notice the gap. A projector (the process that builds read models) only sees a checkpoint number. So the system must have a safe lower limit built in.

#### Architectural answer

**1. Root cause / core challenge**

One column is doing two jobs, and fails at both.

**Throughput.** An identity clustered key sends every insert to the same last page. Learn calls this last-page insert contention. Threads queue for a page latch (a short internal lock), seen as `PAGELATCH_EX` waits.

The CPU stays at 40% because threads are waiting, not working. If each insert holds the latch for about 50 µs (illustrative), the page can take about 20,000 inserts a second. That is where you are.

**Correctness.** Identity numbers are given out at insert time, but rows become visible at commit time. So:

- transaction A can take 1001,
- transaction B takes 1002,
- and B commits first.

A projector reads up to 1002, saves that as its checkpoint, and never sees 1001.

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
- For skipped events, compare each stream's highest version in the store with the version each projector has applied.

**2. Production architectural fix**

1. **Ease the latch now.** Set `OPTIMIZE_FOR_SEQUENTIAL_KEY = ON` on the clustered index. Learn says it improves throughput for many concurrent inserts into keys that grow in order. Expect relief, not real scale.
2. **Stop the skips now.** Add a `rowversion` column, and have projectors read only below the safe lower limit (low-water mark):

```sql
-- shape only - check the current docs
SELECT EventId, StreamId, Version, Body, Rv
FROM dbo.Events
WHERE Rv > @lastRv AND Rv < MIN_ACTIVE_ROWVERSION()
ORDER BY Rv;
```

   `MIN_ACTIVE_ROWVERSION()` returns the lowest row version still in an open transaction. So everything below it is committed. Learn's Azure AI Search docs use the same function, and note that it is not supported on read-only replicas. So these projectors read the primary.

3. **Order within each stream, not globally.** Make the key `(StreamId, Version)` with a unique rule. The writer appends with an expected version. This gives optimistic concurrency (check at save time that nobody else changed it) for each account at no extra cost. Inserts now spread across the B-tree (index) by stream, so there is no single busy page. Set a fill factor (spare space in each page) to reduce page splits.
4. **Give projectors a position for each partition.** Most projectors need order within a stream and a saved position to restart from, not one total order. Publish committed events to Event Hubs, keyed by `StreamId`, using an outbox relay (a process that forwards saved events) or change data capture. Each partition's sequence number becomes a position. 32 partitions give 32 separate checkpoints. Because the relay reads only after commit, events are no longer skipped.
5. **Keep a total order only where it is truly needed.** A regulatory journal can read one combined stream at a lower rate, away from the payment path.
6. **Safety rules.** Run a nightly check that compares the number of events for each stream with the versions applied in every projector. Alert when `PAGELATCH_EX` is above a limit.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Sequential-key option | One setting, quick relief | The limit moves but does not go away |
| Low-water mark read | No skips, no redesign | Projectors wait behind long transactions |
| Versions for each stream | Concurrency control, no busy page | Page splits; no global position |
| Event Hubs positions | Parallel projectors, only committed events | A relay to run; one more step of delay |

**Where this stops working:** when a consumer really needs one total order across all streams at full rate. A single ordered log is one partition. Learn's starting guidance is about 1 MB/s of incoming data for each partition on Standard. So you give up throughput to get total order.

**Edge cases and exceptions:**

- **One stuck transaction freezes everyone.** A hung session keeps `MIN_ACTIVE_ROWVERSION()` low, and every projector stops behind it. Alert on the age of the oldest active transaction, and give writers a short command timeout.
- **Gaps in identity numbers are normal.** Numbers jump after a restart or failover (because of the identity cache), and cancelled inserts use up numbers. A projector waiting for "the missing number" waits for ever. Never judge completeness from gaps.
- **Updating an event moves it.** `rowversion` changes on every update. So removing personal data from an old event moves it to the end, and projectors apply it again. Never change events. Skip any `(StreamId, Version)` already applied.

#### Follow-up question and quick answer

> **Follow-up:** Why not run appends as SERIALIZABLE (the strictest isolation level), so commit order matches the sequence?
>
> **Quick answer:** That makes every append wait behind one lock. It is the same limit in a worse form. The fix is to stop needing a global commit order, not to force it.

> 🔗 **Go deeper:** [Ordering through the outbox](#messaging-outbox/h-ordering-through-the-outbox) · [Q212. Outbox relay polling a 90-million-row table](#sa-m05/h-q212-outbox-relay-polling-a-90-million-row-table)

### Q32. Simultaneous replays starve live payment projections

> **Scenario.** A bank's company-wide event backbone keeps three years of ledger events, so any of 45 teams can rebuild its read models. Last quarter, three teams replayed old events at the same time. They filled the shared cluster's outgoing capacity, and live payment-status views fell 14 minutes behind across the bank. How do you run replay as a shared platform feature, with tiered storage, replay limits, snapshot exports and priority for live readers? Who pays for it?

> **The idea:** Replaying old events uses the same brokers, network and cache as live reading. Replay needs limits and booking, so live work stays first.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** any team can rebuild its data by reading three years of history again from the shared pipeline. Three teams did it at once and used up its capacity. Live payment-status screens fell 14 minutes behind. That is an outage customers see, caused by maintenance work.

**The everyday analogy:** a town water main also feeds the fire hydrants. Three factories refill their water tanks on one afternoon, and the hospital's taps run dry. Factories should instead fill from a separate depot (the data lake), book times on the main, and be slowed by a valve when the hospital's pressure drops.

Where the comparison stops working: a factory cannot start from "my tank as it was on the first of the month". A team can. That is why snapshots make the problem smaller, not just later.

#### Architectural answer

**1. Root cause / core challenge**

A replay reads a huge amount of data. It shares outgoing capacity, network and cache with live consumers on the same brokers (the servers of the event system).

- Live consumers read the newest events, usually from memory.
- A replay reads old history. It pulls old segments from disk or a remote tier, and pushes recent data out of the cache.
- So live reads become slow too.

The numbers show the size (illustrative). Three years at an average of 2 MB/s of events is about 190 TB. Three teams reading that at full speed is like a denial-of-service attack on your own payment-status page.

Two product facts shape the fix:

- On Azure Event Hubs, Learn limits retention (how long data is kept) to **90 days** on Premium and Dedicated (seven on Standard). So three years must already be in a data lake through Capture. Or the backbone is Kafka with tiered storage (ready for production since Kafka 3.9). Kafka's tiered reads still go through the brokers.
- On Standard, Learn sets outgoing data at 2 MB/s for each throughput unit. Premium and Dedicated have no fixed limit for each unit, but capacity is still limited.

So no team should replay three years from the live cluster.

**2. Production architectural fix**

1. **Protect live consumers this week.** Limit (throttle) the replay clients.
   - On Event Hubs Premium or Dedicated, create application groups keyed by each replay client's Entra application ID, with an `OutgoingBytes` throttling policy. Learn notes that these policies act over minutes, not seconds.
   - On Kafka, set a fetch byte-rate quota for each client identity.

   Do not limit the payment-status consumers.
2. **Store history in tiers.** Keep 7 to 30 days on the brokers for live use and short replays. Everything older goes to the data lake. Event Hubs Capture writes Avro files to ADLS. Learn says Capture reads from internal storage and **does not use outgoing quota**. Convert the files into Delta or Parquet, split by day and entity.
3. **Publish snapshot exports.** Each month the platform writes the state of every entity (for example every account) as of month end, with the source offsets (positions). A team rebuilds from the latest snapshot plus at most 30 days of newer events. That cuts replay volume by 30 to 100 times.
4. **Make replay a booked service.** A self-service request picks the source (lake or brokers), the date range and a speed level. The rule: at most one broker replay for each cluster at a time. Lake replays are unlimited, on the team's own compute.
5. **Add an automatic brake.** If live view lag goes above 30 seconds (illustrative), replay limits are halved automatically until the lag recovers.

**Who decides and who pays:**

- **Event platform team:** owns the standard, the snapshot exports and the limits.
- **Architecture review board:** approves any consumer that asks for more than 30 days on the brokers.
- **Operational resilience team** (keeps important services running): payment status is an important business service. So the delay the bank can accept for it sets the live-lag target.
- **Money:** the hot tier and snapshot exports are shared platform costs, split by events produced. Replays are charged back per TB read plus compute. Show teams the cost for one quarter before you bill them (showback). The price makes snapshots the cheap, normal choice.

**Rollout:**

| Phase | Weeks | What you deliver |
|---|---|---|
| 1 | 0 to 4 | Limits, lag screens for each consumer |
| 2 | 4 to 12 | Lake tier, first monthly snapshot |
| 3 | 12 to 20 | Replay portal, chargeback, broker retention cut to 30 days |

**Measures of success:** no live-lag breaches caused by replay; typical rebuild time for each team; cost per TB replayed; less broker storage.

**3. Key trade-offs**

- **Limited replays take longer.** A rebuild may take days. Snapshots make that acceptable.
- **Lake replays need Spark or similar skills.** Some of the 45 teams will need a rebuild job that the platform provides.
- **Charging causes arguments.** It is also the only signal that stops "replay three years" being the normal choice.

**Where this stops working:** during an incident, a team may need a replay at full speed to repair a broken view. Give them an emergency path that operations approves. It removes the limit for one client and pauses the others.

**Edge cases and exceptions:**

- **The join between snapshot and newer events.** A snapshot taken while events are flowing covers a different offset in each partition. Start the newer events from those recorded offsets, not from one time. Otherwise some events are applied twice and others are skipped.
- **Three years of data formats.** A replay can fail on a two-year-old event that the current code cannot read. Keep every schema version in the registry. Test the rebuild on lake data before you book broker time.
- **The newest data is not in the lake yet.** Capture writes by time or size window, so the last few minutes exist only on the brokers. Read a little overlap from the brokers, and remove duplicates.

#### Follow-up question and quick answer

> **Follow-up:** A team says snapshots break their rebuild, because their logic needs every event in between. Do you make an exception?
>
> **Quick answer:** Yes, but they replay from the lake, not the brokers, on their own compute. The exception is about which data they read, never about sharing live capacity.

> 🔗 **Go deeper:** [Retention, compaction and tiered storage](#messaging-kafka/h-retention-compaction-and-tiered-storage) · [Q286. Replaying one consumer after a scoring bug](#sa-m06/h-q286-replaying-one-consumer-after-a-scoring-bug)

### Q33. Twenty-three catalogue read models cost four times more

> **Scenario.** A global shop group moved to CQRS. Its product catalogue now has 23 read models across Cosmos DB, Azure AI Search, Redis and three warehouses, owned by 17 teams. Each price change causes 23 updates. Catalogue data now costs four times what the old single system did. Data freshness ranges from two seconds to six hours. How do you cut down read models based on how they are used and how fresh they must be? How do you show that combining them saves cost without losing speed?

> **The idea:** Each read model adds a fixed cost and one more write for every change. Keep the ones that serve a real reading need.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** 17 teams built 23 copies of the product catalogue. So every price change is written 23 times, the bill is four times the old single system's (the monolith's), and some copies are six hours behind. The website and the app can show different prices for the same product.

**The everyday analogy:** in a school, every department keeps its own copy of the pupil list. One change of address means 23 updates, a few are missed, and the bus calls at the old house. Keep one register in the office, and a few printed views. Each view is copied from the register, never from another view.

Where the comparison stops working: a school can sort this out in a chat. 17 teams need a written agreement: one versioned stream of changes.

#### Architectural answer

**1. Root cause / core challenge**

CQRS let every team build the read model it wanted, and nobody owned the total. Each read model has:

- a fixed cost (capacity, a data pipeline, on-call support, data format drift);
- a variable cost (one write for each catalogue change).

With 23 copies, a price change costs 23 writes. The fixed costs also repeat across 17 teams.

The spread in freshness is the clue. From two seconds to six hours means each team built its pipeline differently. It does not mean the business needs 23 freshness levels. Most of the 23 serve one of four or five access patterns (ways of reading).

**How to prove it:**

- List every read model with five fields: query shape, peak QPS (queries a second), freshness needed and delivered, owner, and monthly cost from tags.
- Get 30 days of query logs. In an estate this size, you usually find read models that almost nobody reads.

**Worked example:** an illustrative promotion night with 2 million price changes.

- With 23 read models: 46 million update writes. With about 6: 12 million. That is the 74% cut below.
- Say variable writes are half of today's fourfold bill (illustrative). Then this cut alone takes the bill to about 2.5 times the monolith. Removing the fixed costs of 17 models closes most of the rest.

**2. Production architectural fix**

1. **Group by access pattern.** Typical types:

| Type | Serves | Shared store | Freshness target |
|---|---|---|---|
| Key lookup | Product page, basket, apps | Cosmos DB by SKU, plus cache | Seconds |
| Search and browse | Search, category, filters | One Azure AI Search index for each locale (language and country) | Seconds |
| Analytical | Sales and pricing analysis | One lakehouse table fed by change data | Minutes |
| Feeds | Marketplaces, ads, email | Made from the lakehouse | Hourly |
| Special | Recommendation data, vector search | Owned by the team that needs it | As justified |

2. **The catalogue team publishes one contract.** One `ProductChanged` stream with a versioned data format. Every read model reads it. No read model may copy from another.
3. **Run the shared read models as a product.** A catalogue platform team owns the first four types, with published targets (SLOs) for freshness and p99. Sales channel teams become users of it. A field they need is added to the shared model, not built as a new copy.
4. **Control new read models.** The architecture review asks two questions. "Why can't an existing type serve this?" And "what is the cost per 1,000 catalogue changes and per million reads?" Record every approved read model with its owner, target and cost tag.

**The case for cost against speed:**

- **Cost for each catalogue change** = the total write cost across read models. Going from 23 to about 6 cuts update writes by about 74% (illustrative).
- **Fixed running cost of each read model** = capacity plus a share of on-call work. In most estates, removing 17 of them saves even more.
- **Better freshness.** One well-built pipeline delivers in seconds to every model that needs it. So the six-hour delay disappears.
- **Risk.** Fewer copies mean fewer price-mismatch incidents. Count last year's and put a price on them.

Show it as "cost per SKU per month" and "price change delay p99", before and after, so finance and product teams read the same chart.

**Who decides:** the CTO's architecture board, with the catalogue product owner and a finance partner. The board ranks the merges by money saved for each week of engineering work.

**Rollout:**

1. **Weeks 0 to 6:** list, tag, and remove unread models.
2. **Next quarter:** one search index for each locale.
3. **Following quarter:** the shared key lookup view; the warehouses merge into one lakehouse.
4. **Special models:** they stay, but must read the shared stream.

**Measures of success:** number of read models, cost per SKU, how often freshness targets are met, and the time needed to add a new catalogue field.

**3. Key trade-offs**

- **Shared models tie teams together.** A data format change now needs agreement. Versioned contracts, and changes that only add fields, limit this.
- **A shared index affects more when it fails.** Deploy it per locale, and keep a blue-green index swap (switch between an old and a new copy).
- **The platform team costs money.** The cost is real. It must be less than the 17 repeated pipelines it replaces. Show both.

**Where this stops working:** when a team's query shape really is different. Examples are vector similarity for recommendations, or a graph for product bundles. Forcing it into a shared store hurts its p99. Keep it separate, but fed from the same stream.

**Edge cases and exceptions:**

- **Unread does not mean unneeded.** An auditor's quarterly feed, or a scheduled partner export, shows almost no reads in 30 days. Confirm with the owner. Then pause it (no updates, data kept) for a quarter before you delete it.
- **Locales multiply writes.** One index for each locale turns one price change into a dozen writes. Include locales in the cost figure, or add prices when the page is built.
- **Cost rises before it falls.** During each switch, old and new models both read the stream. Budget for the overlap and set firm removal dates. Otherwise the "temporary" copy becomes model 24.

#### Follow-up question and quick answer

> **Follow-up:** A channel team refuses to move because the shared index adds 20 ms to its p99. What do you do?
>
> **Quick answer:** Ask whether 20 ms breaks their target or just their usual figure. If it breaks the target, pay for a separate replica set, or an index alias for that channel, inside the shared service. That keeps one pipeline and one contract.

> 🔗 **Go deeper:** [Pattern: Materialized View](#dp-cqrs-event-sourcing/h-pattern-materialized-view) · [Q30. Stock change fans out to 11 read models](#perf-m01/h-q30-stock-change-fans-out-to-11-read-models)

### Q34. Per-event dedupe cuts projector throughput fourfold

> **Scenario.** A social app counts comments from events that arrive at least once (so some arrive twice). After a consumer rebalance, 0.3% of events were counted twice and the counts became wrong. The team added a check against a processed-events table before every update. Throughput fell from 40,000 to 9,000 events a second. How do you make the count idempotent (safe to repeat) without a read for every event? What does each method cost?

> **The idea:** Events can arrive more than once, so handling must be safe to repeat. Remembering a position and writing once per batch avoids a lookup for every event.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** after a restart, the messaging system delivers a few events again, so some comments were counted twice. The fix, asking "have I seen this?" before every update, made the counter four times slower. So busy posts now lag behind.

**The everyday analogy:** at a toll gate, after a shift change, the new worker may charge some cars twice. Today's fix is to phone head office before every car. A better fix is a board in each lane that shows the last ticket handled. Any car with a lower number goes straight through.

Where the comparison stops working: ticket numbers have meaning only within one lane. If a car can arrive through two lanes, the board is useless. That is the limit in section 3.

#### Architectural answer

**1. Root cause / core challenge**

The duplicates are normal. "At-least-once" delivery means that after a rebalance, the new owner starts from the last checkpoint (saved position) and handles again whatever came after it. The 0.3% is about the share of events between the checkpoint and the handover.

The slowdown is simple maths. A partition is processed in order, one event at a time. So its throughput is about 1 ÷ (time for each event).

- A write takes about 1 ms (illustrative).
- Adding a read of about 2 ms before it, while waiting, makes each event take about 3 ms or more.
- Only one event runs at a time. So when time goes up three or four times, throughput falls by the same amount: from 40,000 to 9,000.

The fix is to make the **write itself** reject a repeat, so you never need to ask first.

**How to prove it:** trace one projector (read-model builder) batch. The lookup in the processed-events table is on the critical path (the steps that decide total time) for every event. That table's read delay decides projector throughput.

**2. Production architectural fix**

1. **Choose the key so one owner sees all of a post's events in order.** Partition the source stream by `postId`. Then each post's events arrive on one partition, in sequence-number order.
2. **Store a watermark (the highest position applied) on the count document, and write with a condition.** The count document holds `count` and `lastSeq`, the highest source sequence number applied. Apply each change with a patch. Its filter condition says `lastSeq` is below the event's sequence number. A replayed event fails the condition. It costs one cheap rejected write and is skipped. One write, no read.
3. **Add up each batch.** The processor receives events in batches.
   - Group by post, add up the changes, and apply one conditional patch for each post.
   - The patch increases the count by the total and sets `lastSeq` to the highest number in the batch.
   - The condition is that `lastSeq` is below the lowest number in the batch.
   - A viral post with 5,000 comments in a batch becomes one write.
   - Sometimes a batch partly overlaps an earlier one, so the condition fails. This is rare, because checkpoints match batches. Then, for that post only, read `lastSeq` and apply just the newer events.
4. **For exact counts you can audit, make the comment the unit.** The comment read model stores one item for each comment, `id = commentId`, in the post's partition. A transactional batch does `Create(comment)` plus `Increment(count)`. A duplicate gets 409 (already exists) and the whole batch is undone, so the count can never double. You already pay for the comment write, so the count costs almost nothing.
5. **Also reduce duplicates at the source.** Checkpoint after every batch. On a planned shutdown, finish work in progress before giving up ownership. This makes the 0.3% smaller; it cannot make it zero.
6. **Safety rule.** Run a nightly check that counts the comments again for a sample of posts, and alert on any difference.

**Cost of each method:**

| Approach | Extra reads | Extra writes | Limit |
|---|---|---|---|
| Lookup for every event (today) | One for each event | One for each event to the duplicate table | 4x slower, table grows without end |
| Watermark plus conditional patch | None | None; rejected writes are cheap | All of a post's events on one partition |
| Batch totals with watermark | None in the normal case | One for each post in each batch | A rare fallback path to code and test |
| Comment-as-unit batch | None | The comment write you already need | Count and comments share a partition |
| Cache of seen IDs with a TTL (expiry time) | Batched, pipelined | One insert for each event | The window must be longer than the worst redelivery delay |

**3. Key trade-offs**

- **Watermarks depend on the key.** If you later change the stream's key, you cannot compare sequence numbers from different partitions.
- **Batch totals give up some speed of update for more throughput.** The count updates once per batch, usually in under a second. That is fine for a comment label.
- **Exactness costs storage.** The comment-as-unit method is exact by design, but only because the comment item exists.

**Where this stops working:** one post's events may arrive on several partitions, or from several senders without a shared sequence. Then a single watermark means nothing. You need a limited duplicate window (a cache of recent event IDs with a TTL, read in batches), or the comment-as-unit design.

**Edge cases and exceptions:**

- **The first event for a new post.** A conditional patch on a document that does not exist yet fails with 404. The first time, create it with `lastSeq` at minus one (a 409 there is fine), then patch.
- **A full replay after the checkpoint store is lost.** Rejected writes still cost request units. So one patch per event over the whole kept history can get the container throttled. Batch totals make it one rejected write for each post in each batch. Limit the replay speed anyway.
- **Deletes.** With comment-as-unit, a delete that arrives before its create lets the later create be counted. Store a tombstone (a "deleted" marker) with the same `id`, so the create gets 409.

#### Follow-up question and quick answer

> **Follow-up:** You move to a new event hub, and sequence numbers start again at zero. What happens to the watermarks?
>
> **Quick answer:** Every new event looks like a duplicate and is dropped. Make the watermark a pair, (epoch, sequence), where epoch is a generation number. Compare in that order. Raise the epoch at the switch, from a known clean point.

> 🔗 **Go deeper:** [Where to store "already processed"](#messaging-delivery/h-where-to-store-already-processed) · [8. Kafka into a database: effectively-once, done properly](#messaging-delivery/h-8-kafka-into-a-database-effectively-once-done-properly) · [Q27. Live-stream gifts flood one streamer wallet](#perf-m01/h-q27-live-stream-gifts-flood-one-streamer-wallet)

### Q35. One-hour takedown across 14 read models

> **Scenario.** A new online-safety law says a social network must remove flagged content from everywhere within one hour. Removal events wait in the same queues as two million normal events a second. So they sit behind backlogs. p99 time to reach 14 read models, search and the CDN is five hours. How do you design a priority lane and a company-wide target for removal time across the owning teams? How do you prove to the regulator that you meet it?

> **The idea:** Urgent work stuck behind normal work is as slow as the whole queue. Removal events need their own lane and a proof that every surface finished.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** flagged content must disappear from every screen within an hour. But removal instructions queue behind millions of likes and views a second, so the worst cases take five hours. That means fines from the regulator, and real harm while the content stays up.

**The everyday analogy:** a chain of chemists recalls a bad batch of cough syrup. It does not wait for every branch to clear its shelves. Head office blocks the barcode at every till within minutes, and staff remove the stock when they can. So: hide first, delete second.

Where the comparison stops working: the block works only because every till checks the same list. A cached page or partner feed that skips the block list is like a till outside the chain.

#### Architectural answer

**1. Root cause / core challenge**

This is priority inversion (urgent work waits behind unimportant work). A removal event is rare and urgent. But it sits in first-in, first-out queues behind millions of likes and views.

- By Little's law, waiting time is waiting work divided by the rate of clearing it.
- So any backlog anywhere in 14 pipelines becomes removal delay.
- The p99 is decided by the slowest of 16 surfaces (places where content appears). So one slow team breaks the whole promise.

The CDN adds a second delay. A cached copy is served until its TTL ends, or until a purge (forced removal) reaches every location. Learn says a Front Door purge can take **up to 10 minutes** to spread.

One-hour duties exist already. For example, the EU law on terrorist content, 2021/784, requires removal within one hour of a removal order. So aim for a target well inside the hour, with proof.

**Worked example:** illustrative, except the 16 surfaces.

- Say each surface meets one hour for 99% of removals, independently of the others.
- All 16 meet it together only 0.99 to the power of 16, about 85% of the time.
- So one removal in seven misses somewhere.
- A pipeline with 1.8 billion events waiting, clearing 100,000 a second, makes a removal at the back wait 18,000 seconds: five hours.

**2. Production architectural fix**

1. **Hide first, delete second.** Build a suppression (hiding) service. It keeps a copied list of hidden content IDs, written once for each decision. Every serving path reads it: feed API, search API, profile, and media token service.
   - Each path removes hidden IDs before returning results. A feed page of 50 items is one batched lookup, about a millisecond.
   - Content disappears from every surface within seconds, even while read models still hold it.
   - Physical deletion from the 14 read models follows later.
2. **Give removals their own lane.** A small separate event hub (or topic) for visibility events, with its own consumer group and compute in every team involved. It never shares partitions or workers with bulk traffic, so its lag is near zero.
3. **Close the CDN gap.** Serve user media through short-lived signed URLs (valid for minutes), and have the token service refuse hidden IDs. Limit how long edge servers cache user content, using a rules-engine setting. Purge the paths too. With short TTLs, the purge is only a backup, not the main path.
4. **Set one company target for removal time, in stages** (illustrative):

| Stage | p99 target |
|---|---|
| Decision to hidden on all serving paths | 2 minutes |
| CDN purge confirmed | 15 minutes |
| Physical removal from all read models and search | 30 minutes |

5. **Make every surface confirm.** Each owning team sends `RemovalApplied` (content ID, surface, region, time) when done. A tracker matches confirmations to decisions, and pages the owning team when any surface passes its target.
6. **Prove it all the time.** Every five minutes, a separate test tool posts a test item (a canary) in each region. It orders its removal and checks all 16 surfaces. That gives a measured result even on quiet days.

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

**Proof for the regulator:**

- **Removal record.** For each order: received, decided, hidden, and each surface's confirmation. Store it as add-only records in Blob Storage with a locked retention policy.
- **Monthly report.** p50, p99 and maximum for each surface, every miss with its cause, and test item results.
- **On request.** The full timeline for any single order within minutes.

**Governance:**

- **Trust and safety team:** owns the policy and the decision.
- **Platform team:** owns the lane, the suppression service and the tracker, paid for centrally as a legal compliance service.
- **The 14 surface owners:** each signs the removal contract. A new surface cannot launch until it reads the lane, filters through suppression and passes the test item check.
- **The risk committee:** reviews the target every quarter.
- **Success:** no removals over one hour, and test item p99 inside the target.

**3. Key trade-offs**

- **Filtering at serve time adds a lookup to every read.** Batching keeps it to about a millisecond. But it is on the busy path, so the suppression store needs its own target.
- **A second lane is more to run.** It is tiny compared with the fines and trust at risk.
- **Short-lived media URLs reduce caching.** Keep the token separate from the content key, so the files can still be cached.

**Where this stops working:** copies outside your serving paths, such as partner feeds already sent, or files users downloaded. Filtering cannot reach them. You need removal terms in partner contracts, and confirmations from each partner.

**Edge cases and exceptions:**

- **Uploaded again.** The same video under a new ID gets past ID-based hiding. Compare uploads with hashes (fingerprints) of removed content, including perceptual hashes (which match similar media).
- **Restored on appeal.** Restored content must come back everywhere, after read models deleted it. Keep a locked-away copy until the appeal period ends, and restore it through the same lane with its own target.
- **Orders for one country only.** Put the region in the suppression key, and make the CDN cache differ by region for that content. Otherwise you serve it where it is banned, or remove it everywhere.

#### Follow-up question and quick answer

> **Follow-up:** The suppression service is down. Do the serving paths allow content (fail open) or block it (fail closed)?
>
> **Quick answer:** Serve from a local copy of the hidden list, refreshed every few seconds, so a short outage changes nothing. If the copy gets older than the target allows, block content flagged in the last hour, allow the rest, and alert.

> 🔗 **Go deeper:** [Deep dive 6 · Deletes, edits, privacy and blocks](#sd-case-news-feed/h-deep-dive-6-deletes-edits-privacy-and-blocks) · [Deep dive 9 · Priority queues, retries and the DLQ](#sd-case-news-feed/h-deep-dive-9-priority-queues-retries-and-the-dlq) · [Q32. Simultaneous replays starve live payment projections](#perf-m01/h-q32-simultaneous-replays-starve-live-payment-projections)

> **Mini-challenge:** *(Enterprise Architect)* A social group's shared event hub has 32 partitions. After a celebrity's post, one partition holds a backlog of 600,000 events. Its projector clears 2,500 a second while 1,500 a second keep arriving (illustrative). A content removal event joins the back of that partition, and the safety team must reach every read model within five minutes. The feed team wants 64 more projector instances. The data team wants to start a 30-day replay on the same hub tonight. What do you tell each team?

<details><summary>Answer</summary>

**To the feed team:** within a consumer group, one consumer owns a partition at a time. So instances beyond 32 do nothing, and the busy partition clears no faster ([Q29](#perf-m01/h-q29-celebrity-post-stalls-one-projector-partition)). The removal waits behind 600,000 events at 2,500 a second: 240 seconds, four minutes, before it even reaches the read models.

The backlog itself takes 10 minutes to clear, at a net 1,000 a second.

**To the data team:** a replay competes for the same brokers, outgoing capacity and cache as live consumers ([Q32](#perf-m01/h-q32-simultaneous-replays-starve-live-payment-projections)). If it halves the clearing rate to 1,250 a second, that is below the 1,500 arriving. So the backlog keeps growing, and the removal waits 600,000 ÷ 1,250 = 480 seconds, and rising.

**The fix:** removals get their own priority lane with their own consumers ([Q35](#perf-m01/h-q35-one-hour-takedown-across-14-read-models)). Replays run from the data lake copy under a limit. Likes on busy posts are keyed by post plus a shard (part number), so one celebrity spreads across partitions.

</details>

## Polyglot persistence and data-store fit under load (Q36–Q43)

### Q36. Faceted search on the checkout database

> **Scenario.** A DIY shop runs catalogue search with filters directly on Azure SQL. It uses `LIKE` conditions and 14 filter-count queries on each page. At 3,000 searches a second during a sale, the database runs at 95% CPU. Checkout uses the same database and slows to two seconds. Do you move search to Azure AI Search, fed by change tracking, add a read replica, or both? How do you size freshness, indexing speed and the cost of a second data store?

> **The idea:** A transaction database is not a search engine. Text matching and filter counts that scan many rows should not share CPU with checkout.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** product search runs on the same database that takes payments. During a sale, search uses almost all its power, checkout slows to two seconds, and customers leave their baskets.

**The everyday analogy:** a restaurant kitchen is very busy on Friday night. The head chef must also answer every "what is vegetarian and gluten-free?" by walking round the cold store. Main dishes go out late. A read replica hires a second chef to do the same walks. A search index is a printed menu with symbols, which anyone can read.

Where the comparison stops working: menus must be printed again when dishes change, and an old one still leads to wrong orders. That is why you need a freshness target and a matching check.

#### Architectural answer

**1. Root cause / core challenge**

The database is doing a search engine's job badly. A `LIKE '%drill%'` with a wildcard at the start cannot use an index to jump to matches, so each search scans (reads everything). Each page then runs 14 `GROUP BY` counts over the matching rows.

- That is 3,000 searches plus 42,000 facet (filter count) queries a second.
- All of them scan, on the same CPUs as checkout.
- At 95% CPU, queue theory says waiting time grows very fast (it follows ρ ÷ (1 − ρ), where ρ is how busy the server is).
- So checkout's small, fast queries wait behind scans and reach two seconds.

A read replica would separate the two kinds of work, which is good. But it does not make search cheaper. The replica needs the same compute to run the same scans, and it hits the same limit at the next sale.

**How to prove it:** Query Store's top queries by CPU will be the search and filter count statements. Checkout statements will show their waits rising, not their CPU time.

**2. Production architectural fix**

Do both, in order. The replica stops the harm quickly; search is the real fix.

1. **This week: separate the two kinds of work.** Point search at a readable secondary with `ApplicationIntent=ReadOnly`, where your tier offers one. (Check the current docs for your service tier.) Cache filter counts for the 1,000 most common queries for 60 seconds. Checkout recovers at once.
2. **Move search to Azure AI Search.** An inverted index (a map from each word to the products with it) does the text match. One request returns all 14 filter counts through the `facets` setting:

```json
// shape only - check the current docs
POST /indexes/products/docs/search?api-version=2026-10-01
{ "search": "cordless drill",
  "filter": "availability ne 'soldout'",
  "facets": ["brand,count:20", "voltage", "price,interval:50"],
  "top": 24, "select": "sku,name,price,rating" }
```

3. **Feed it by push, not by the indexer** (the built-in pull job). Learn says the Azure SQL indexer runs at most every **5 minutes**. Its built-in change tracking policy also needs a table that is not clustered, and you will not change checkout tables like that.
   - Instead, publish product changes through an outbox or change data capture.
   - An indexing worker pushes `mergeOrUpload` batches of up to **1,000 documents** (16 MB per request).
   - Price changes reach search in seconds.
4. **Keep stock off the index's critical path.** Put an availability state in the index, updated only when the state changes. Add live availability for the 24 results when the page is built (see [Q30](#perf-m01/h-q30-stock-change-fans-out-to-11-read-models)).
5. **Size from a load test, not from a table.** Learn does not publish queries per second for each replica, because it depends on the shape of the query.
   - **Replicas handle query load.** Say a test shows about 400 faceted queries a second for each replica at p95 under 100 ms (illustrative). Then 3,000 at peak needs 8, so run 10 for spare room. Learn's limit is 12 replicas on S1 to S3.
   - **Partitions handle storage and indexing speed.**
   - **SLA (promised uptime).** Learn's SLA needs at least two replicas for queries, and three for queries plus indexing.
6. **Size freshness and indexing speed.** On sale morning, 2 million price changes at 10 batches of 1,000 a second are indexed in about 200 seconds (illustrative). Publish a freshness target (price p99 under 30 seconds), and measure from event to searchable.

**The cost case:** compare two options.

- (a) The Business Critical vCores needed to run scans at 3,000 a second with spare room, plus a replica.
- (b) The search units from step 5, plus a small indexing worker.

Show both as cost per 1,000 searches at peak. At this size, the second store usually wins. It also protects checkout income, which should be on the same slide.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Replica only | Fast, no new skills | Same scans; cost grows in line with searches |
| Search service | Filter counts in one call, under 100 ms at scale | A second store, a sync pipeline, result ranking to tune |
| Push pipeline | Freshness in seconds | You own retries, order and replays |

**Where this stops working:** with contract prices for each business customer. If every account sees a different price, filtering by price in the index needs one field for each price list. Then search in the index, and set prices for the 24 results when the page is built.

**Edge cases and exceptions:**

- **Pushes out of order.** Two workers updating one SKU can finish in the wrong order, and `mergeOrUpload` keeps whichever arrives last. Key the relay by SKU, so one worker owns each SKU.
- **Removed products that stay.** An outbox that sends only inserts and updates never removes a withdrawn product. Send clear delete messages, and include deletes in the matching check.
- **Filter counts that are slightly wrong.** Learn notes that counts can be inaccurate when `count` is below the number of different values. This is because each shard (part of the index) reports only its top N. Ask for more values than you show, and accept a little extra delay.

#### Follow-up question and quick answer

> **Follow-up:** The push pipeline loses an update during the sale. How do you notice and repair it?
>
> **Quick answer:** Every 15 minutes, compare a hash (fingerprint) of each recently changed product's indexed fields with the source, and push again where they differ. Every week, build a full new index behind an alias (a name you can point elsewhere).

> 🔗 **Go deeper:** [Pushing changes from the outbox to the index](#sd-data-pipelines/h-pushing-changes-from-the-outbox-to-the-index) · [Q568. Catch-all search with twelve optional filters](#sa-m12/h-q568-catch-all-search-with-twelve-optional-filters)

### Q37. Fraud features spread across three stores

> **Scenario.** A card company's real-time fraud model needs 180 features (input values) for each authorisation, within 25 ms. Customer profile values live in Cosmos DB, 30-day totals in Azure SQL and recent-activity counters in Azure Managed Redis. Calling all of them puts p99.9 at 41 ms. Do you combine them into one feature store, prepare one set of values per card in advance, or call in parallel with hedging? How do you keep the values fresh?

> **The idea:** A request that needs several stores is fast only when all of them are fast. Preparing the values together means fewer slow calls can happen.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** to judge a card payment, the fraud model needs 180 facts from three databases. Waiting for the slowest one pushes the worst cases to 41 ms, against a 25 ms limit. Those payments either miss their deadline or are scored with less information.

**The everyday analogy:** in a car race pit stop, the crew waits for three runners from three store rooms: tyres, fuel and a new wing. The stop lasts as long as the slowest runner. Preparing everything in advance puts it all out on the pit lane before the car arrives.

Where the comparison stops working: the crew knows which car is coming. Fraud scoring must be ready for any card at any moment. So you prepare for every card, and pay for it in freshness and memory.

#### Architectural answer

**1. Root cause / core challenge**

The slow tail comes from three tails combined. If the three calls run in parallel, the request is fast only when **all three** are fast. For the combined call to meet a p99.9, each store must meet about its p99.97.

That is because 0.999 to the power of one-third is about 0.99967. If any call runs one after another, the delays also add up.

41 ms against a 25 ms limit usually means both:

- a path that is partly one after another (check this first, because it gives the keys for the other calls);
- and at least one slow store.

Here the slow store is the 30-day totals, calculated by a query at authorisation time.

**How to prove it:** record a distributed trace for each authorisation, with one span (timed step) for each store. Work out the critical path (the steps that decide total time) for the slowest 0.1%. You will usually find the SQL totals step and the step that waits for another.

**2. Production architectural fix**

Group the features by how fast they change. Then fetch each group in the cheap way.

| Group | Example features | Changes | Serve from |
|---|---|---|---|
| Profile | Card age, home country, limits | Days | Prepared vector (packed list of values) |
| Totals | 30-day spend by type of shop | Hours to minutes | Prepared vector, updated from a stream |
| Velocity (recent counts) | Payments in the last 1 or 10 minutes | Every authorisation | Counters next to the vector |

1. **Prepare one feature vector for each card.** Pack the roughly 170 slow-changing features into one small binary value, keyed by card token, in Azure Managed Redis. Now it is one `GET`, instead of a Cosmos DB read plus a SQL query.
2. **Keep the velocity counters next to it.** Store the counters in the same cache under the same hash tag, for example `{card123}:vec` and `{card123}:vel`. (A hash tag forces keys onto one slot.) Then one pipelined round trip gets both.
3. **Keep features fresh with streams, and correct them with batches.**
   - Profile changes arrive through change data capture within minutes.
   - Totals are updated bit by bit from the authorisation stream within seconds. A nightly batch calculates them again from the ledger and overwrites any differences.
   - Velocity counters are updated after each decision.
   - Learn's managed feature store can copy features into an online store on Redis. That keeps training and live features defined once. Check whether its schedule is fresh enough for your totals.
4. **Plan the 25 ms clearly** (illustrative):

| Step | p99.9 |
|---|---|
| Network in and out | 3 ms |
| Feature fetch, one pipelined call | 4 ms |
| Model | 10 ms |
| Rules and decision | 3 ms |
| Spare | 5 ms |

5. **Hedge the one remaining call.** The fetch may not return by its p95 time. Then send the same request to a second copy, such as a cache in another zone, and take the first answer. This adds a few per cent of load and shortens the slow tail. Check whether your tier allows reads from replicas (copies).
6. **Reduce, never stall.** Give the fetch a strict 8 ms timeout. If it fails, score with average values for all customers plus stricter rules, and mark the decision for review. Never let slow features hold up the authorisation.

**3. Key trade-offs**

| Option | Effect on p99.9 | Cost |
|---|---|---|
| Call three stores in parallel, with hedging | Better, but still three tails | Least change; extra load from hedges |
| One online feature store | One tail | Migration; freshness depends on how often data is copied in |
| Prepared vector plus counters | One round trip | A stream pipeline and nightly correction to own |

The prepared vector wins because it removes the many calls instead of managing them.

**Where this stops working:** when the model adds features about other things, such as the device, the merchant or devices shared between accounts. Each one adds a key, and the many calls come back. Prepare values for each thing, store related ones together where you can, and keep the number of lookups for each authorisation fixed and small.

**Edge cases and exceptions:**

- **Brand new cards and tokens.** A card issued minutes ago has no vector. That miss is expected. Score it with averages for similar new cards plus "new card" features, and do not count it in the old-data alert.
- **Payments at the same moment.** In card-testing attacks, criminals try stolen cards. Two authorisations can read the counter before either updates it, and both see "first in a minute". Increase the counter in one step when the request arrives, and score with the returned value.
- **Training and serving differ.** Stream totals and the nightly batch can disagree at the edges (late transactions, reversals). Record the vector used with each decision, and train the model on those records.

#### Follow-up question and quick answer

> **Follow-up:** A card's vector is 20 minutes old after a stream outage. Is the decision still safe?
>
> **Quick answer:** The velocity counters are still current, and they catch most fast fraud. Give the vector's age to the model as a feature, so the model and rules can take it into account. Alert when the share of old vectors passes a limit.

> 🔗 **Go deeper:** [Hedged requests: taming tail latency](#sd-resilience/h-hedged-requests-taming-tail-latency) · [Q72. Hedging search requests against a 900 ms tail](#perf-m02/h-q72-hedging-search-requests-against-a-900-ms-tail) · [Q192. Eighty-shard fan-out turns p99 into p50](#perf-m04/h-q192-eighty-shard-fan-out-turns-p99-into-p50)

### Q38. Recursive SQL for people-you-may-know times out

> **Scenario.** A professional social network suggests "people you may know". It runs a recursive SQL query over three billion connections on its main database. Looking two steps away takes 800 ms on average. Three steps times out, and it slows down profile writes. Compare a graph database, a table of candidates prepared by a batch job, and sampled search. Compare speed, freshness and cost, and say which one can run while the user waits.

> **The idea:** Following connections grows very fast with each step. Work that large is better prepared before the user asks.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** "people you may know" is calculated live by following billions of connections on the main database. Two steps takes almost a second, three fails. Members updating their profiles feel the slowdown too.

**The everyday analogy:** think of a railway enquiry desk. For every "where can I get with one change?", the clerk goes through the national timetable by hand. Meanwhile the ticket queue grows. A better way is to print "connections from here" leaflets overnight. You update one when a new service starts.

Where the comparison stops working: timetables change rarely, and for everyone. A social network's connections change all the time, for each person. So overnight leaflets are most out of date for the most active members.

#### Architectural answer

**1. Root cause / core challenge**

The cost of following connections grows very fast with each step (degree to the power of steps; degree means number of connections).

- With an illustrative average of 150 connections, two steps touch about 22,500 links (150 × 150).
- Three steps touch about 3.4 million.
- The numbers are also uneven. One "super-connector" with 30,000 connections in the first step adds 30,000 rows alone. So the slowest users are far worse than the average.

On the primary, each recursive step is a join that jumps around the index. The middle results spill into `tempdb` or work memory. The pages it loads push busy profile pages out of the buffer pool (memory cache).

So profile writes slow down because they now miss the cache and compete for disk. This is not lock contention.

The real problem is where the work runs: a batch-style calculation runs on the request path, on the main database.

**How to prove it:** compare the actual rows at each recursion level in the query plan with the user's number of connections. Chart buffer cache hit rate and page reads against query volume. Profile write time follows them.

**2. Production architectural fix**

1. **Today:** take the query off the primary. Serve the last good result from a cache. If you must calculate live, do it on a replica with a statement timeout and a two-step limit.
2. **Compare the three options:**

| Option | Request latency | Freshness | Cost |
|---|---|---|---|
| Graph database | Tens of ms at two steps; three steps still explodes at very connected people | Seconds behind the source through change data | A second store, a sync pipeline and new skills |
| Candidates prepared in advance (batch) | One point read, a few ms | Hours to a day | A large daily job, cheap to serve |
| Sampled search (random walks) | Limited, tens of ms | Live | An in-memory list of who connects to whom |

   - **Graph database.** Following links is cheap, and Learn says Cosmos DB for Apache Gremlin can store billions of points and links. But the maths does not change. You still list friends of friends and count shared connections, and very connected people still dominate.
   - **Prepared candidates.** A Spark job joins the list of links with itself. It limits each user's input, so a few busy users do not slow the job. It scores candidates on shared connections, shared employers and schools, and keeps the top 500 for each user. It writes one document per user to a key-value store.
   - **Sampled search.** Run a few thousand random walks (random paths through connections) that keep restarting from the user. Rank the people visited most. The work is limited however connected someone is, and the result is approximate but fresh. Three billion links at 8 to 16 bytes each is 24 to 48 GB. That fits in an in-memory service split over several servers.

3. **On the request path, use a prepared read plus recent changes.**
   - The page reads the user's candidate document: one point read.
   - When the user adds a connection, an event starts a small job. It takes the new contact's own connections (one step, limited by their number) and adds them to the candidate document within seconds. This covers "I just connected and expect new suggestions".
   - New users have no batch result yet. Run a sampled search in the background on their first visit and cache it. Show general suggestions until it is ready.
4. **Keep the graph database off the request path**, unless you already run one. If you do, it is a good engine for the small update job.
5. **Safety rules.**
   - Forbid recursive CTEs (a SQL query form that repeats) on the links table on the primary. Check this in code review and with a Query Store alert.
   - Track the age of candidates, and how often each user group accepts them.

**3. Key trade-offs**

- **Batch freshness.** Daily candidates miss yesterday's changes. The small update job covers the user's own actions, not their friends'.
- **Sampling is approximate.** Rankings change a little between runs. Users rarely notice, and A/B tests (comparing two versions) can measure it.
- **The batch job is big.** Joining three billion links with themselves is the most expensive part. Run it in steps where you can, and recalculate only users whose circle of connections changed.

**Where this stops working:** when ranking needs signals beyond two steps, such as similar careers in other companies. Counting neighbours is no longer enough. Instead, train graph embeddings (number lists that describe each person) offline, and find candidates with approximate nearest-neighbour search.

**Edge cases and exceptions:**

- **Blocks and privacy changes.** Yesterday's batch can suggest someone who was blocked this morning. Filter candidates at read time against blocks, visibility, existing connections and pending invitations. Never rely on the batch for safety rules.
- **Super-connectors dominate.** A recruiter with 30,000 connections is a shared contact of everyone. Give each middle person less weight if they have more connections, for example with Adamic-Adar (one divided by the log of their number of connections).
- **A walk with nowhere to go.** With two inactive connections, a random walk keeps returning to the same few people. Notice when it covers very few, and fall back to suggestions from the same employer or school.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add the third step to the batch job?
>
> **Quick answer:** Three steps is about 150 times the work of two for an average user, and very connected people make it worse. The extra suggestions are rarely worth it. Sampled walks reach third-step contacts with limited work, so use them for those rare cases.

> 🔗 **Go deeper:** [Part C: batch versus stream processing](#sd-data-pipelines/h-part-c-batch-versus-stream-processing) · [The four Spark killers](#de-cheatsheet/h-the-four-spark-killers)

### Q39. Audit records eat a third of Hyperscale

> **Scenario.** A shared API platform serves retail, banking and media clients. For every request, it writes a 6 KB audit record into its Azure SQL Hyperscale transaction database. That is 4,000 rows a second at peak, about 9 TB a month. Index upkeep and log writing for audit now use 35% of the database's capacity. Audit queries also compete with business work. Where should audit data be stored instead? How do you keep it safe from changes and searchable within minutes?

> **The idea:** Audit records are written for every request but read rarely. Keeping them in the transaction database spends its limited log and index capacity.

**Level:** Solution Architect · **Domain:** Cross-industry

**In plain English:** every API call writes a detailed audit record into the main business database. That is 9 TB a month of data that is mostly written and rarely read, using a third of the database's capacity. Business transactions slow down, and the database will reach its size limit in about a year.

**The everyday analogy:** a library desk puts a photocopy of every loan slip on the reading room shelves. Each copy takes a librarian away from the desk, pushes books off the shelves, and fills the room within a year. The slips belong in a sealed archive room, with one line in the desk's record book.

Where the comparison stops working: a seal proves nothing until someone checks it, and it cannot show that a slip never arrived. The digest chain job and the count comparisons are those checks.

#### Architectural answer

**1. Root cause / core challenge**

Start with the maths.

- 4,000 rows × 6 KB is about **24 MB a second** of row data at peak, before index and log extra cost.
- Learn lists Hyperscale's maximum log rate (how fast it can write its change log) as 100 MiB/s on standard-series and 150 MiB/s on premium-series.
- So audit alone takes a large share of the log limit at every peak. That fits the 35% the team measured.
- 9 TB a month is about 3.5 MB a second on average, or roughly 580 audit rows a second. So peaks are about seven times the average.
- Plan capacity for the peak, and storage for the average.

Either way, audit data has the wrong shape for this database:

- **It is written, only added to, and in time order.** Every row pays for log writing, index upkeep and page splits. Log rate is the resource the business transactions need most.
- **It grows without end.** Learn's maximum Hyperscale data size is 128 TB. At 9 TB a month, audit alone reaches it in about 14 months.
- **Its queries read large ranges.** They compete for the same memory cache as checkout and payments.

**How to prove it:** split log writing by table. Compare the audit table's share of log bytes and page writes with its share of business value.

**2. Production architectural fix**

1. **Send audit data as a stream.** The API layer publishes each audit record to Event Hubs, keyed by client, with the request ID as the event ID. A small local buffer covers short broker problems. Size it from a load test: Learn's example gives about 5 to 10 MB/s of incoming data per Premium processing unit. So the 24 MB/s peak needs only a few units, with spare room proven by the load test.
2. **Keep a small record in the database where the contract needs it.** Banking clients may require the audit fact to be saved together with the business change. In the same transaction, write a small stub (request ID, actor, action, hash of the full record) into a ledger table (a tamper-evident table). Send the 6 KB body to the stream. The database keeps under 100 bytes per request instead of 6 KB.
3. **Make it searchable within minutes.** Load from Event Hubs into Azure Data Explorer, or a Fabric Eventhouse, which uses the same engine.
   - Use queued ingestion (loading through a queue). Learn advises it above about 4 GB an hour per table, and a 24 MB/s peak is about 86 GB an hour.
   - Reduce the batching wait from the 5-minute default to Learn's low-delay setting of 20 to 30 seconds. Records are then searchable within about a minute.
   - Keep 30 to 90 days in fast (hot) cache and the rest in long-term retention.
4. **Make changes easy to detect (tamper-evident).**
   - Save the same stream to a storage container with a **locked** time-based retention policy. WORM means "write once, read many". Learn says locked WORM was assessed for SEC 17a-4(f), CFTC and FINRA rules.
   - For each saved file, calculate a digest (fingerprint) and link it to the previous one. Record the digests in an Azure SQL **ledger** table. Learn says automatic digest storage writes the database digest every 30 seconds to storage that cannot be changed, or to Azure Confidential Ledger.
   - A daily job calculates the chain again from the files, and fails clearly on any gap.
5. **Move over.** Turn on writing to the stream, run both paths for two weeks, and compare counts per client per hour. Export the history to the data lake, then switch out and remove old partitions of the audit table.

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
| Stream plus analytics store | Frees log capacity and storage; fast searches | Two more services; arrives a little later, not in the same transaction |
| Ledger stub | Transaction-level proof where contracts need it | Small writes stay in the database |
| WORM plus digest chain | Proof of no changes that an auditor can check | Deleting under privacy law needs crypto-shredding (destroying the key) |
| 20 to 30 second batching | Minutes become about one | More loading overhead than the default |

**Where this stops working:** when a client needs audit search in under a second, such as a live security screen. Then use streaming ingestion on a smaller table for that client only, within Learn's size advice, or serve that screen straight from the stream.

**Edge cases and exceptions:**

- **The stream is down but the API is not.** Say Event Hubs cannot be reached and the local buffer is full. Then you must block requests or lose audit records. Decide for each client. Banking may require blocking. Media may accept saving to disk and sending later with the original request IDs.
- **Duplicates on replay.** Retries can send a record twice, and loading will not always remove it. Query with "one per request ID", and compare the number of different request IDs during the move.
- **Clock differences between API servers.** Records from different machines arrive out of time order. Store both the sending time and the arrival time, and search a slightly wider window than asked.

#### Follow-up question and quick answer

> **Follow-up:** A media client uses the right to erasure for a user whose records are in locked WORM storage. What do you do?
>
> **Quick answer:** Encrypt personal fields with a separate key for each person before they reach the stream, and keep the keys outside the WORM store. Erasing means deleting the key. The records stay complete and checkable, but the personal data cannot be read. Agree this design with each client's data protection officer at the start.

> 🔗 **Go deeper:** [Q599. Ledger tables for prize-payout integrity](#sa-m12/h-q599-ledger-tables-for-prize-payout-integrity) · [Q698. Barcode search scans two billion audit events](#sa-m14/h-q698-barcode-search-scans-two-billion-audit-events) · [Capturing everything to the lake](#sd-data-pipelines/h-capturing-everything-to-the-lake)

### Q40. Fourteen database engines and too few experts

> **Scenario.** A universal bank runs 2,300 database instances on 14 engines, in its own data centres and two clouds. Its database teams cannot tune them all. Last year had five payment-slowness incidents. Three of them were in engines that only one engineer understood. How do you set an approved list of engines with speed patterns and an exception process? How do you decide which workloads move first, and estimate the cost and speed gain from having fewer engines?

> **The idea:** Every extra database engine needs people who understand it deeply. When that knowledge is thin, incidents take longer to fix.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank runs fourteen kinds of database. For several of them, only one person knows how to find out why they are slow. When that person is asleep or on leave, a payment outage lasts as long as it takes to reach them. Customers see failed card payments. The bank counts minutes outside its targets, and the regulator asks questions.

**The everyday analogy:** a village garage repairs fourteen makes of car, but only one mechanic understands the old diesel. When it breaks down on a Saturday, it waits in the yard until he is back from a family wedding. The approved list is the garage deciding which makes it will repair. The pattern pack is the repair manual on the wall for each make.

Where the comparison stops working: a customer can buy a new car and drive it away. But you move a database while it is still carrying payments.

#### Architectural answer

**1. Root cause / core challenge**

The scarce resource is not compute. It is **expert knowledge for each engine**. A slowness incident is solved by someone who can quickly read that engine's waits, locks, clean-up (vacuum) or redo behaviour.

With 14 engines, that knowledge is spread so thin that some engines have a "bus factor" of one (only one person knows them). Three of five payment incidents happened there. That is the pattern: the time to find the cause, not the time to fix it, decided how long each outage lasted.

Estates like this usually have a long tail. Three or four engines hold most instances. The other ten carry far more risk than their size suggests.

**How to prove it:**

- Build a list of all databases from Azure Resource Graph, the other cloud's asset list and the on-premises CMDB (asset database).
- Join it to 24 months of incident records. For each engine, work out the number of instances and the number that are critical to payments. Also work out incidents, the typical (median) time to find the cause, and the number of engineers who closed an incident on it.
- Put a chart of **time to find the cause for each engine** next to **engineers for each engine**. That is the slide for the board.

**Worked example:** say (illustrative) four engines hold 2,000 of the 2,300 instances, and the other ten hold 300. The three engines with one expert are among those ten. Last year's five payment incidents then split two and three:

- Big four: 2 incidents ÷ 2,000 instances = 1 per 1,000 instances.
- Long tail: 3 incidents ÷ 300 instances = 10 per 1,000 instances.

For each instance, the long tail is about ten times riskier, yet it is only about 13% of the estate.

**2. Production architectural fix**

1. **Reduce the risk now.** For every engine on the payment path with a bus factor below three:
   - train a second and third engineer;
   - write runbooks for the top ten waits and locks;
   - send its measurements into the bank's standard monitoring tools;
   - buy or renew vendor support with a named person to escalate to.
2. **Publish the list of approved engines,** owned by the data platform design authority (the group that decides standards):

| Tier | Meaning | Example placement |
|---|---|---|
| Strategic | The default for new work; run by the platform team | Azure SQL / SQL Managed Instance, PostgreSQL flexible server, Cosmos DB, a managed cache |
| Contained | Runs today; no new workloads | Older commercial engines, self-run NoSQL |
| Retire | A paid-for end date | Engines with no vendor support or only one expert |

3. **Give a performance pattern pack with every strategic engine,** so a team that adopts it gets the knowledge instead of building it again. The pack holds:
   - a reference configuration and rules for sizing connection pools;
   - advice on partitioning and replicas;
   - a standard dashboard (waits, log rate, replica lag, p99 for each query);
   - a load test tool, known limits, and a p99 target (SLO) template.

   That pack lets a central team of the same size tune four engines.
4. **Run a strict exception process.** A team may use a non-strategic engine only if it:
   - shows a measured speed (p99) or cost gap that no strategic engine can close;
   - names at least three engineers;
   - pays for support;
   - sends the standard monitoring data;
   - and has a date to review the choice.

   The design authority approves. Exceptions are reviewed again every year.
5. **Rank the moves.** Score each workload on how critical it is to payments, incident history, bus factor, licence and support cost, and migration effort. Move first where risk is high and effort is moderate. Where effort is very high (for example the main ledger on a mainframe engine), choose "contain" now, and plan the exit in the modernisation plan.
6. **Estimate the return** for each workload you move, using illustrative inputs:
   - **Costs:** migration engineering, running both at once, retraining.
   - **Returns:** licences and support removed, repeated database admin work for each instance (hours per month), and incident cost. Incident cost is minutes of missed target on the payment path × business cost per minute.
   - **Speed:** p99 before and after, measured in a load test shaped like peak traffic. This gives **cost per millisecond of p99 saved**. Many mergers pay back in lower risk and less manual work, not raw speed. Say so.

**Who decides, and how you measure:** the CIO or CTO sponsors it. The design authority, chaired by the chief data architect, owns the list. Each product line pays for its own moves. Track:

- the share of payment-critical instances on strategic engines;
- the lowest bus factor on payment engines;
- the typical time to find the cause of database incidents;
- the percentage of instances with standard monitoring.

**3. Key trade-offs**

- **Fewer engines** puts skills in one place, but also puts risk in one place. One engine bug or bad patch can hit many services at once. So patch in stages, and keep two strategic relational engines, not one.
- **Migration work is real and can be seen. The risk it removes cannot be seen** until there is an incident. Present it as risk reduction, priced in minutes of missed target.
- **Special needs**, such as time-series, graph or in-memory trading stores, may still deserve an exception.

**Where this stops working:** a workload's p99 may depend on the inner design of a special engine. An example is a very fast in-memory store for pricing, working in microseconds. No strategic engine may meet the target in a load test. Then a paid-for, well-staffed exception is better than merging.

**Edge cases and exceptions:**

- **Versions count as engines too.** Two major versions of one engine can behave differently in query planning, clean-up or redo. So "four strategic engines" may really be nine. Set minimum versions in the list, and count version families when you measure bus factor.
- **Bought software brings its own database.** A vendor's core banking or trading package may include an engine you cannot move. Class it as contained by contract. Demand vendor monitoring and a named escalation, and leave it out of the migration ranking.

#### Follow-up question and quick answer

> **Follow-up:** A product team wants a 15th engine for vector search (finding similar items) next quarter. What do you say?
>
> **Quick answer:** Run a two-week trial of the strategic engines' vector features against the team's real targets for recall (how many right results are found) and p99. If one meets them, it goes there. If not, approve a time-limited exception with three named owners, standard monitoring and a review date. Then the list grows by decision, not by accident.

> 🔗 **Go deeper:** [The tech radar: choices you can see](#ea-tech-strategy/h-the-tech-radar-choices-you-can-see) · [Architecture review boards: unblock, don't gatekeep](#ea-adr-rfc/h-architecture-review-boards-unblock-don-t-gatekeep) · [FinOps and cloud economics](#ea-cheatsheet/h-finops-and-cloud-economics)

### Q41. Dual writes to four stores in one handler

> **Scenario.** In one request handler, a marketplace group's order service writes to Azure SQL, Cosmos DB, Azure AI Search and Redis. Order-creation p99 is 650 ms. After partial failures, 0.2% of orders are missing from at least one store. 30 teams are now copying this pattern. How do you set one company standard for passing writes to other stores: an outbox (messages saved with the data), change data capture, or the change feed? What does each cost in write speed, consistency and money?

> **The idea:** Writing to several stores in one request adds up the delays and the chances to fail. Write one main record, then pass the change on safely.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** when a customer places an order, the code tries to save it in four places, one after another. That makes checkout slow. When one save fails, the order is missing from that place, so search, the cache or reports never see it. Two in every thousand orders become support tickets or lost sales.

**The everyday analogy:** a wedding host changes the hall and phones four relatives one after another. Each call takes minutes, and if the line drops on the third call, an aunt goes to the old hall. The outbox is like writing the change once in a family notebook, then giving a cousin one job: tell everyone, and keep calling until each says "got it".

Where the comparison stops working: a relative told twice may get confused. But a projector (copy builder) that upserts (inserts or updates) by order version is not harmed by repeats.

#### Architectural answer

**1. Root cause / core challenge**

Four writes in one handler give you the **total of four delays, and four separate chances to fail**, with no transaction across them.

- **Delay.** Writes one after another add up. Slow moments add up even worse, because each store's slow moments now sit on the order path. A 650 ms p99 is what four stores' p99s, plus retries, look like when stacked.
- **Correctness.** Say each write succeeds 99.95% of the time (illustrative). The chance that at least one of four fails is 1 − 0.9995⁴, about 0.2%. That matches the missing orders exactly. A retry after a partial failure can also create duplicates in the stores that did succeed.
- **Spread.** Thirty teams copying the pattern turn one bug into a company-wide data quality problem.

**How to prove it:** distributed traces of order creation show four dependency spans (timed calls) one after another. A nightly matching query (order IDs in SQL but not in Cosmos DB, Search or Redis) gives the true miss rate for each store.

**2. Production architectural fix**

1. **Name one main record (system of record).** For orders, Azure SQL. The handler saves the order **and an outbox row in the same transaction**, then returns. Every other store holds a copy built from it.
2. **Forward the outbox** to Event Hubs or Service Bus with a relay (a forwarding process). Projectors update Cosmos DB, AI Search and Redis. Each update is safe to repeat (upsert by order ID with a version check), so delivering twice does no harm.
3. **Choose the feed by source, as a company standard:**

| Method | Use when | Extra cost on write | Consistency | Running cost |
|---|---|---|---|---|
| Transactional outbox | The main record is a relational database; you want business events with a designed format | One extra insert in the same transaction, a few ms | Copies are behind by the relay interval, usually under a second up to a few seconds | Relay compute, message broker, outbox clean-up |
| Change data capture | You cannot change the writing code, or need copies table by table | None on the request path; reading the log adds load on the source | Consumers see table rows, tied to the database design | Capture tools and their load on the source |
| Cosmos DB change feed | Cosmos DB is the main record | None | Latest version mode leaves out deletes; all versions and deletes mode needs continuous backup | RU and compute to read the feed |

   On Azure SQL, change event streaming to Event Hubs is still in preview. Check the current docs before you make it a standard.

4. **Push to search; do not wait for it to pull.** The AI Search Azure SQL indexer can run at most every five minutes. For order lookups that must appear in seconds, the projector sends documents through the indexing API.
5. **Let users see their own changes where they would notice.** The confirmation page reads from SQL, or from a copy that carries the order version. Never from a copy that may be behind.
6. **Make the standard enforceable:**
   - A shared relay library or platform part, so teams do not build their own.
   - A design review question: "does any handler write to more than one store?"
   - A delay target (SLO) for each copy (illustrative: Redis under 1 s, search under 5 s at p99), on a shared dashboard.
   - A daily matching job for each copy that alerts on any gap.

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

**Expected effect:** order creation p99 falls to about the SQL write plus the outbox insert (illustrative: tens of ms). "Missing in one store" becomes "late in one store, then repaired by replay".

**3. Key trade-offs**

- **Eventual consistency** (copies catch up later) for the other stores: search can show an order a second or two late. State that as part of the agreement.
- **Double writing on SQL** (order plus outbox row): more log and more clean-up work.
- **CDC** avoids code changes, but shows your table design to consumers. Every column rename becomes a change across teams.
- **More moving parts:** relay, broker, projectors and delay dashboards, run by a platform team.

**Where this stops working:** sometimes the decision itself needs another store in the same transaction, for example reserving stock held somewhere else. Then move that data into the main record's transaction. Or run a saga (a chain of local steps) with compensations (undo steps). Passing writes on cannot make them all-or-nothing.

**Edge cases and exceptions:**

- **Commit order is not ID order.** A relay that reads "outbox rows with an ID above the last one I sent" can skip a row. A slow transaction takes ID 101, a fast one commits 102 first, and the relay moves past 101 for good. Read again a window of recent rows, or mark rows as sent.
- **Deletes need events too.** A projector that only upserts never removes a cancelled or erased order. Publish clear delete events. Make the matching check look both ways: missing from a copy, and still in a copy but gone from SQL.

#### Follow-up question and quick answer

> **Follow-up:** Why not wrap the four writes in one distributed transaction?
>
> **Quick answer:** These services share no common coordinator for two-phase commit (a method to commit across systems). Even where one exists, holding locks across four stores raises p99, and any store's outage becomes an order outage. The outbox gives one local commit and copying that can be repaired.

> 🔗 **Go deeper:** [The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) · [Change data capture options on Azure](#messaging-outbox/h-change-data-capture-options-on-azure) · [Pushing changes from the outbox to the index](#sd-data-pipelines/h-pushing-changes-from-the-outbox-to-the-index)

### Q42. Moving 1,400 Cassandra nodes to Azure

> **Scenario.** A social platform runs 1,400 Cassandra nodes in its own data centres for messages and timelines, at four million writes a second. For the move to Azure, one group wants Azure Managed Instance for Apache Cassandra. Another wants Azure Cosmos DB for Apache Cassandra. A third wants a redesign on Cosmos DB for NoSQL. How do you compare them on peak p99, throughput cost, migration risk and team skills? What proof of concept decides it?

> **The idea:** A migration can change who runs the database, the engine or the data model. The more you change at once, the more risk you take.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the platform must move the database that holds every message and timeline into the cloud, without users noticing slower feeds. The wrong choice means years of rework, or a cloud bill and delays that nobody planned for.

**The everyday analogy:** you are moving house. You can hire movers and take all your own furniture (Managed Instance). You can rent a furnished flat laid out like your old one, with a strict limit on how much each room holds (Cosmos DB for Apache Cassandra). Or you can build a new house to a new plan (Cosmos DB for NoSQL).

Where the comparison stops working: an overfull room in a flat just feels tight. An overfull Cosmos DB partition refuses the next write.

#### Architectural answer

**1. Root cause / core challenge**

The three groups are not really choosing a product. They are choosing **how much to change at once**: who runs it, the storage engine, or the data model.

- **Managed Instance for Apache Cassandra** runs real open-source Cassandra (Learn says up to version 5.0) on groups of virtual machines. You pay per instance, with no licence fee. It is the same engine, with the same adjustable consistency, compaction (merging data files) and repair. Your team's Cassandra skills still apply, and so do your p99 problems.
- **Cosmos DB for Apache Cassandra** is a layer over Cosmos DB that speaks Cassandra's protocol. Learn's comparison says it suits workloads whose data is spread fairly evenly across partition keys, and where a read consistency of ONE or ALL is enough. You pay in request units (RU). Busy partitions now **throttle** (refuse requests) instead of slowing down, because a physical partition serves at most 10,000 RU/s.
- **Cosmos DB for NoSQL** is a rewrite: new model, new SDK, new ways to read and write. It has the biggest possible gain and the biggest risk.

At four million writes a second, the deciding numbers are:

- how uneven messages and timelines are (celebrity timelines, huge group chats);
- which consistency levels are used;
- the cost per million operations at peak.

**How to prove it:** from today's cluster, get write and read rates for each table. Also get the sizes of partitions (especially the top 0.01%), the consistency level each query uses, and current p99 and p99.9 for each operation.

**Worked example:**

- 4,000,000 writes a second over 1,400 nodes is about 2,860 writes a second per node on average.
- Say a message write costs 6 RU (illustrative; measure your own item size and indexing). Then one physical partition's 10,000 RU/s limits it to about 1,670 writes a second.
- A celebrity timeline or busy group chat that needs more than that on one partition key is throttled, however much capacity the account has.

**2. Production architectural fix**

1. **Agree the decision criteria before the proof of concept,** so nobody marks their own work:

| Criterion | Managed Instance | Cosmos DB for Cassandra | Cosmos DB for NoSQL |
|---|---|---|---|
| Peak p99 risk | Spikes from compaction, memory clean-up (GC) and repair, as today | Throttling on busy partitions | Same, plus unknowns from the new model |
| How you pay for throughput | Nodes and disks; you size for peak | RU/s per region; autoscale possible | RU/s per region |
| Consistency | All of Cassandra's adjustable levels | Mapped levels | Cosmos levels |
| Migration risk | Lowest: same engine | Medium: same drivers, but behaves differently | Highest: rewrite |
| Team skills | Uses Cassandra skills | Needs RU capacity planning | Needs new skills and code |

2. **Build the proof of concept on the real traffic shape, not on averages:**
   - Copy 1 to 2% of production writes, plus a recorded mix of reads, with the real pattern of busy keys.
   - Run at 1x and 3x the load for each node (or partition) for at least 24 hours, so compaction and repair happen during the test.
   - Measure p99 and p99.9 for each operation, the throttling rate, and **cost per million writes at peak**, all at the same consistency.
   - Cause failures on purpose: lose a node, a zone and a region, and measure p99 during each.
3. **Practise the migration on one keyspace** (database). Learn documents a dual-write proxy (writes to old and new at once) plus a Spark bulk copy for both targets. It now advises the dual-write proxy over the older hybrid-ring method for Managed Instance. Measure the proxy's effect on source delay, and how long copying old data takes for each terabyte.
4. **Decide for each workload, not for the whole estate.** A likely result: messages and timelines move to Managed Instance first (same engine, lowest risk at this size). New features are built on Cosmos DB for NoSQL. Cosmos DB for Cassandra wins only for tables that are evenly spread and fine with ONE or ALL.
5. **Safety rules after the move:** p99 targets for each table, alerts on partition size, and a capacity model based on writes per node or RU per write.

**Who decides:** the CTO, on advice from the platform architecture board. The messaging product owners and reliability (SRE) leads vote on the board. Success means p99 as good as today or better at peak, cost per million operations inside an agreed range, and no data lost during the switch.

**3. Key trade-offs**

- **Managed Instance** removes patching and node replacement, but tuning work stays. You still own the compaction settings and data model.
- **Cosmos DB options** remove server tuning, but have strict limits for each partition. A group chat of 50,000 members on one partition key gets throttled.
- **The rewrite** can fix bad data models (partitions that grow without limit, many deletes that leave markers, called tombstones), but doubles the migration time.

**Where this stops working:** the team may be unable to hire enough Cassandra experts at this size, even with managed operations. Then the "lowest-risk" engine becomes the riskiest. In that case the redesign on Cosmos DB for NoSQL wins, done one feature at a time.

**Edge cases and exceptions:**

- **A 1 to 2% copy hides busy keys.** Sampling writes thins out a celebrity partition's load. So a key that would be throttled at full size looks healthy in the test. Replay the busiest keys at their full rate each, and sample only the rest.
- **Timestamps in the old-data copy decide who wins.** Cassandra settles conflicts by write timestamp. A bulk copy that writes rows with the current time can overwrite newer data that the dual-write proxy already wrote. Dropping TTLs (expiry times) brings expired messages back. Copy each value with its original write time and remaining TTL.

#### Follow-up question and quick answer

> **Follow-up:** The Cosmos DB group says its RU bill is predictable and the node bill is not. Is that true?
>
> **Quick answer:** RU/s is predictable for each operation. But you buy it in every region, and indexing and item size change the RU for each write. Nodes have a predictable price each, but you buy spare capacity for compaction and failures. Compare cost per million operations at the same p99 and consistency, as measured in the proof of concept.

> 🔗 **Go deeper:** [Partition keys, hot partitions and hierarchical keys](#sa-m14/h-partition-keys-hot-partitions-and-hierarchical-keys-q651-q659) · [Q664. Per-partition autoscale cannot borrow RU/s](#sa-m14/h-q664-per-partition-autoscale-cannot-borrow-ru-s)

### Q43. Analytics reads breach transactional latency

> **Scenario.** A large group has banking, retail and media divisions. 40% of the load on its transaction databases now comes from reports, data-science exports and analytics APIs. Four divisions trace slow peak hours to these. How do you set a company rule to keep analytics reads away from transaction stores, using replicas, mirroring into an analytics platform or change-data streams? How do you charge teams for it and control it?

> **The idea:** Reports read huge numbers of rows, while payments read a few. When they share one database, the big reads slow the small ones.

**Level:** Enterprise Architect · **Domain:** Cross-industry

**In plain English:** people running reports and data science jobs query the same databases that take payments and orders. At the busiest hour, those big queries take over the machine. So checkouts and payments slow down or time out. Customers wait, and four divisions have missed their speed promises.

**The everyday analogy:** a restaurant kitchen is very busy on Friday night, and the accountant walks in to count every jar in the store cupboard. Every plate leaves a little later, though no recipe changed. A replica is like a photo of the cupboard that he counts from in the back office. Mirroring is like a full copy of the store room in another building.

Where the comparison stops working: you cannot copy a cupboard in seconds, but data copies all the time. So the real question is how far behind the copy may be.

#### Architectural answer

**1. Root cause / core challenge**

Analytics queries and transactions want opposite things from the same database. A report reads millions of rows, fills the memory cache with old pages, spills to temporary storage and uses up CPU and disk. A payment or checkout reads ten rows and wants them in milliseconds.

When both share a primary, the big read wins the resources, and the transaction pays in p99.

Queue theory shows that how busy the server is drives the slow tail. If analytics takes the primary from 50% to 85% busy at peak, the queue delay for every short query rises several times, though no transaction query changed.

In MVCC engines (which keep old row versions), long reads also hold on to old versions. That slows clean-up and grows the version store or bloat (wasted space).

**How to prove it:** tag every connection with an application name. Then group load by type of user with Query Store (Azure SQL) or `pg_stat_statements` (PostgreSQL), and lay it over the periods when p99 targets were missed. If the misses match report schedules and export jobs, you have the evidence.

**Worked example:**

- Say transaction work keeps the primary 51% busy, and analytics is 40% of the total load.
- Then total busy is 0.51 ÷ 0.60, about 85%.
- In a simple single-queue model (illustrative; many cores make it milder), average wait follows busy ÷ (1 − busy).
- 0.51 ÷ 0.49 is about 1.0, while 0.85 ÷ 0.15 is about 5.7.
- So the same ten-row payment query now waits nearly six times longer.

**2. Production architectural fix**

1. **Set the company rule:** "No analytics work on a transaction primary." Then offer three routes, by how fresh the data must be:

| Route | Freshness | Fits | Watch out for |
|---|---|---|---|
| Readable replica: Azure SQL read scale-out, Hyperscale named replicas, PostgreSQL read replicas | Seconds | Operational reports on the same tables | Long queries can delay updates on the replica, or cause bloat on the primary through feedback settings |
| Mirroring into Microsoft Fabric | Near real time; Learn says changes can publish as often as every 15 seconds | Business reports, data science, joining sources | A second platform to secure and govern |
| Change data streams into Event Hubs or Kafka | Seconds | Live analytics APIs, data products, alerts | Someone must own the data format contract |

2. **Prefer mirroring for heavy analytics.** Fabric mirroring supports Azure SQL Database, SQL Managed Instance, Cosmos DB and PostgreSQL, among others. Learn says the background replication compute is free, and mirrored storage is free up to 1 TB per capacity unit. Query compute is billed as normal. For Cosmos DB, Synapse Link is no longer supported for new projects, so mirroring is the route.
3. **Enforce by identity, not by email.** Analytics service accounts get access only to replicas or mirrors. Remove their access to primaries. Divisions see a list of temporary exceptions, each with an end date.
4. **Move in waves.** List the top 20 analytics users in each division by load. Move the biggest first, and measure primary CPU and p99 before and after each wave.
5. **Charge for it.** The team that uses the data pays for replicas, named replicas and analytics capacity, first as showback (showing the cost), then as chargeback (billing it). Publish a unit cost for each data product (for example cost per refreshed table per day), so teams see what freshness costs.
6. **Govern it.** A data platform board owns the rule, the exception list and the freshness levels. The group chief data officer chairs it, with each division's CTO. Success measures:
   - Analytics share of primary load, from 40% to under 5% (illustrative target).
   - No missed p99 targets caused by analytics.
   - Freshness targets met for each route.

**3. Key trade-offs**

- **Replicas** are easy to adopt and keep the same tables. But they share the engine and still need limits on long queries.
- **Mirroring** separates compute fully, but adds a platform, its security setup and its own cost.
- **Streams** give the freshest data and the most freedom, but cost the most engineering, and data format changes become events.
- **Chargeback** changes behaviour but causes arguments. Start with showback for a quarter.

**Where this stops working:** some regulatory reports need an exact cut-off time (for example "all balances as at 23:59:59"). A copy that is behind cannot serve them, unless it records the source position it reflects.

For these, take a consistent snapshot, use a replica with a known log position, or run the query on a database copy from a fixed point in time.

**Edge cases and exceptions:**

- **Some "reads" write.** Data science exports often create temporary tables or run `SELECT INTO`. So they fail on a read-only replica the first time. Give them a separate scratch database, or shape the data on the analytics platform, before the wave that moves them.
- **Identity alone cannot enforce read scale-out.** On Azure SQL read scale-out, the replica is the same database with the same users. A session goes there only if its connection asks for read-only intent. A reporting tool that drops that setting silently goes to the primary. Where identity must enforce it, use named replicas, which can have their own logical server and logins.

#### Follow-up question and quick answer

> **Follow-up:** A division says its dashboards need data that is one second old, so only the primary will do. Do you allow an exception?
>
> **Quick answer:** Ask what decision changes between one second and fifteen. Usually none, and a readable replica gives seconds anyway. If there is a real one-second need, serve it from a view built for it from a stream, not from free queries on the primary.

> 🔗 **Go deeper:** [Q564. Named replicas or Fabric mirroring per team](#sa-m12/h-q564-named-replicas-or-fabric-mirroring-per-team) · [Q562. Finance report blocks redo on the readable replica](#sa-m12/h-q562-finance-report-blocks-redo-on-the-readable-replica) · [Fabric mirroring: zero-ETL replication](#de-oltp-ingestion/h-fabric-mirroring-zero-etl-replication)

> **Mini-challenge:** *(Solution Architect)* A neobank's "search my transactions" box runs `LIKE '%coffee%'` queries on its payments database in Azure SQL. The database is at 90% CPU at payday peak, and search is about half of that load. Plan A: add a read replica and point search at it. Plan B: index transactions in Azure AI Search, written by the payment API straight after its SQL commit. Each index write succeeds 99.95% of the time (illustrative), across 2 million payments a day. Which do you choose, and what would you change?

<details><summary>Answer</summary>

**Plan A separates the work but not the cost.** A `LIKE` with a wildcard at the start reads everything on whichever copy runs it. So the replica needs the same compute and hits the same limit next payday ([Q36](#perf-m01/h-q36-faceted-search-on-the-checkout-database)).

**Plan B picks the right store but the wrong way to feed it.** Writing the index from the payment code is a dual write ([Q41](#perf-m01/h-q41-dual-writes-to-four-stores-in-one-handler)). 0.05% of 2 million is about 1,000 payments a day missing from search. And the index's slow tail now sits on the payment path.

The real gain is shorter queues on the primary. Waiting time follows ρ ÷ (1 − ρ), where ρ is how busy it is. At 90% busy that is 9.

Move half the load away and you are at 45%: 0.45 ÷ 0.55 is about 0.8. That is roughly an eleventh of the queue delay for every payment ([Q43](#perf-m01/h-q43-analytics-reads-breach-transactional-latency)).

Ship Plan B's store with a background feed. Change tracking or an outbox drives the indexer, freshness is a few seconds, and a nightly matching check catches any gap.

</details>

## Global read/write locality and data residency (Q44–Q52)

### Q44. Home-region writes slow travelling messengers

> **Scenario.** A global messaging app gives each user's data a home in one of five regions, and all that user's writes go there. Travellers, and users with contacts on other continents, see send delays of 250 to 400 ms. 18% of messages cross regions. Do you write in many regions, move users' home based on where they and their contacts are, or write locally and forward? How does each choice affect message order and conflicts?

> **The idea:** Order matters inside a conversation, not inside one person's account. So give each conversation a home region, close to the people using it.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every message is sent to a data centre chosen for its sender, which may be on the other side of the world. Travellers, and people chatting across continents, wait a third of a second for each send, so the app feels slow. Nearly one message in five makes the long trip.

**The everyday analogy:** you post a letter at your local post office, and the clerk gives you a receipt at once: that is your "sent" tick. The sorting office at the other end then stamps each letter for a home with the next number in its book. So the family reads them in one agreed order.

Where the comparison stops working: real post promises no order at all. And no family waits for letter 41 before opening letter 42. Your apps do, for a short time.

#### Architectural answer

**1. Root cause / core challenge**

The design gives a home to the wrong thing. A message does not belong to its sender; it belongs to a **conversation**. Order only matters within a conversation. Giving each user a home means:

- A traveller pays the round trip home on every send. Learn's figures show why: Australia East to North Europe is about 263 ms typical (median) round trip, before TLS setup, waiting and retries. That is the 250–400 ms range.
- A conversation between users homed on two continents has no natural home. So one side always pays, and the two homes must agree on order.

So the real question is: **where is each conversation put in order, and how fast can a sender get a safe "saved" reply?**

**How to prove it:** trace a send from start to end. Split it into client to entry point, entry point to sequencer (the part that gives order numbers), sequencer save, and delivery to receivers. Tag each with the sender's current region, home region and the conversation's home.

The 18% that cross regions should show almost all their time in the entry point to sequencer step.

**Worked example:** take 1,000 sends.

- 820 stay local (illustrative: 30 ms).
- 180 cross regions at 250 to 400 ms.
- The slowest 18% are all cross-region. So p85, p90 and p99 all fall in the 250 to 400 ms range.

When the slow share is bigger than the tail you watch, only removing the long trip changes it.

**2. Production architectural fix**

Compare the three options on order and conflicts first, because that is where they differ most.

| Option | Sender delay | Order | Conflicts |
|---|---|---|---|
| Writes in every region | Local | No single order: each region stamps its own time, and copies may show different orders until they agree | Adds with unique IDs rarely conflict; edits and deletes are settled by "last writer wins" on `_ts` (timestamp) by default |
| Move users' home based on contacts | Better for most; travellers still pay | One sequencer for each user's data | No new ones |
| Write locally, forward to the conversation's sequencer | Local "saved" reply | One sequencer for each conversation: one total order | None: one writer for each conversation |

I advise combining the last two:

1. **Give homes to conversations, not users.** Each conversation gets a sequencer region. For one-to-one chats, it is the region of the more active person. For groups, it is the region with most members. Move a conversation in the background when its members move for good. Moving it shifts only a little data.
2. **Receive locally, confirm safely.** The sender's nearest region writes the message to a local zone-redundant log (Event Hubs, partitioned by conversation ID). It returns "sent" within a local round trip (illustrative: 20–40 ms). That is one tick on the screen.
3. **Forward and order.** A forwarder sends the message to the conversation's sequencer. It gives the next sequence number and saves. Receivers see messages in number order. The message ID is the idempotency key, so a retried forward never creates a duplicate.
4. **Show order honestly.** The sender sees their message at once, marked delivered when it has a number. A receiver never sees a gap: their app shows messages in number order and waits briefly for missing numbers.
5. **Keep writes in many regions for data where "last writer wins" is fine,** such as online status, read receipts and profile settings.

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

**Failure handling:** if the sequencer region is down, messages wait in the senders' local logs. The conversation switches to a backup sequencer region, starting from the last saved sequence number. A message confirmed locally is never lost; it may arrive late.

**How to prove it worked:** measure p99 time to the first tick for each sender region and p99 from send to delivered. Also measure the share of ordering that crosses regions. Expect this to be well below 18% after conversations have homes. A duplicate counter should stay at zero.

**3. Key trade-offs**

- **Two delays, not one:** "sent" is fast, but "delivered" still crosses the ocean for some conversations. The product team must accept two ticks.
- **Homes for conversations** need a lookup table and a moving job.
- **Writes in every region** look simplest but give up one single order for each conversation. Users notice this as messages changing places.
- **Local logs in five regions** cost broker capacity and storage.

**Where this stops working:** large group chats with members spread evenly across continents have no good home, so someone always waits for ordering. There, accept order per sender, with a hybrid logical clock (clock time plus a counter) merged on the app, and stop promising one global order.

**Edge cases and exceptions:**

- **Edits and deletes race the original.** An edit from a fast region can reach the sequencer before the message it edits. Send edits and deletes through the same sequencer. Hold an action for an unknown message ID for a short time instead of dropping it.
- **Moving a conversation can create two sequencers.** If it moves while forwards are on the way, the old and new homes may both give out number 501. Fence it with an epoch (a generation number). The old home passes on its last number and stops. Forwarders that reach it get "moved" and try again at the new home.

#### Follow-up question and quick answer

> **Follow-up:** Why not let each region order messages by server time and merge?
>
> **Quick answer:** Clocks in different regions differ by milliseconds. Messages sent within that difference can sort differently in each region. Users then see a reply above its question. One sequencer per conversation, or a hybrid logical clock with a fixed rule for ties, gives every device the same order.

> 🔗 **Go deeper:** [Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree) · [Q678. Out-of-order live blog posts and the cheapest fix](#sa-m14/h-q678-out-of-order-live-blog-posts-and-the-cheapest-fix)

### Q45. New read regions leave Sydney at 310 ms

> **Scenario.** A cross-border marketplace adds Azure Cosmos DB read regions in Australia and Brazil. Yet catalogue p99 in Sydney stays at 310 ms. Traces show reads still go to the write region in North Europe. The Sydney app tier also makes three catalogue calls, one after another, for each page. Why did the new region not help? How do you check and fix this at every level: SDK region preference, app tier, caches and call patterns?

> **The idea:** Adding a read region does not move any reads by itself. The client must be told which region to use.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the marketplace paid for copies of its product data in Australia and Brazil. Yet Sydney shoppers still wait about a third of a second for each lookup, three times per page. The business pays twice: for the extra regions and for the slow pages.

**The everyday analogy:** the council opens a library branch at the end of your street. But your library app still sends every request to the central library across town, and you make three separate trips for three books.

Where the comparison stops working: a real branch holds only some books. A read region holds every item, only a moment behind the original.

#### Architectural answer

**1. Root cause / core challenge**

Adding a region to the account moves no traffic. The **client** (the calling code) chooses where to read. Learn is clear: if the preferred regions list is not set, the SDK sends all requests to the current write region. So the Sydney app servers still read from North Europe.

The numbers agree. Learn's typical round trip between Australia East and North Europe is about 263 ms. Add processing and slow cases, and each catalogue call takes around 300 ms.

So 310 ms at p99 per call is what you would expect. With three calls **one after another**, a page pays that three times, around 900 ms, before it can be drawn.

Check three other suspects too, because fixing one may leave another:

- **A cache in the wrong region.** If the Sydney app servers use a Redis instance in North Europe, every cache hit still crosses the world.
- **Session tokens from writes.** The same client may also write (baskets, wish lists). Session consistency means you see your own writes. Then reads in Australia may wait for, or fall back to, the write region when the local copy has not caught up. Check the SDK diagnostics before you assume.
- **Brazil:** the same wrong setting almost certainly applies there.

**How to prove it:** log `CosmosDiagnostics` for slow requests. They list the regions contacted. Also split Cosmos DB's total requests metric by region; Australia East will show almost no reads.

**2. Production architectural fix**

1. **Set the region preference for each deployment.** Each region's app servers set `ApplicationRegion` from their own environment. The SDK then orders the other regions by distance, for failover (switching when one fails).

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

2. **Remove the one-after-another calls.** If the three calls do not depend on each other, run them at the same time; the page pays only for the slowest. Better, combine them: single reads by ID and partition key with `ReadManyItemsAsync`, or one query that returns what the page needs.
3. **Put the cache next to the users.** A Redis instance in Australia East and one in Brazil South, filled from the local Cosmos DB copy. For catalogue pages without a signed-in user, also cache at the network edge, with a short TTL and a purge (forced removal) on price change.
4. **Use separate read and write clients** if session tokens are pulling reads back to the write region. Or accept the Session fallback only for the user's own basket.
5. **Safety rules:**
   - At start-up, each pod (app instance) logs the read address the SDK chose, and fails its readiness check if it is not the local region.
   - A test call in each region checks that catalogue reads contact only the local region.
   - A code review rule: no `CosmosClient` without a region setting.

**Expected maths:** local reads take a few milliseconds, plus the app server's own time. Three calls combined into one local call turn about 900 ms into tens of milliseconds at p99. Prove it in a load test from Sydney before you claim it.

**3. Key trade-offs**

- **Local reads are reads of a copy.** Under Session, Consistent Prefix or Eventual consistency, Sydney may show a price a moment behind North Europe. For browsing, that is fine. For the price charged at checkout, read the official price (or carry a price version) in the checkout call.
- **Caches in each region** make clearing harder: a price change must purge three regions.
- **Calls at the same time** make more requests at once and RU (request unit) spikes. Combining calls is cheaper than running them side by side.
- **Each read region** is billed for RU/s and storage.

**Where this stops working:** the page may need data that is only current in the write region. Examples are live stock for the last unit, or an account with Strong consistency. Local copies cannot serve that. Keep that one call remote and make it the only remote call.

**Edge cases and exceptions:**

- **The region check can cause an outage.** A readiness check that fails when reads leave the local region is right at start-up. But during a real Australia East outage, the SDK correctly switches region. Then the check removes every pod from service. Check at start-up only, and alert instead of failing once the pod is serving.
- **A price purge in three regions causes a rush.** Every pod misses the cache at the same moment and hits the local copy together. Join requests that miss for the same key, or overwrite the entry with the new price instead of deleting it.

#### Follow-up question and quick answer

> **Follow-up:** The team set `ApplicationPreferredRegions` with North Europe first "for safety". What happens?
>
> **Quick answer:** The SDK reads from the first available region in the list. So every read still goes to North Europe, and nothing improves. Put the local region first, or use `ApplicationRegion` and let the SDK order the rest by distance.

> 🔗 **Go deeper:** [2. The client: one per process, direct mode, preferred regions](#db-cosmos-partitioning/h-2-the-client-one-per-process-direct-mode-preferred-regions) · [Q675. Stale address reads across 12 instances](#sa-m14/h-q675-stale-address-reads-across-12-instances)

### Q46. Pre-trade credit check pays a transatlantic trip

> **Scenario.** A broker has a smart order router in UK South. It must check each client's position and credit limit before it sends orders to markets in London, Frankfurt and New York. The position store exists only in UK South. So every New York order pays an extra 75 ms round trip and misses trades. Do you copy positions, give each market its own slice of credit, or move the checks next to the markets? How do you stop a client going over their total limit?

> **The idea:** A limit checked in one far place makes every order pay the distance. Giving each market a slice of the limit lets it check locally.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** before every trade, the broker must check that the client has not gone over their credit limit. But that check lives in London. Orders going to New York wait for a round trip across the Atlantic, and by the time they arrive the price has moved. The client gets a worse price or no trade at all.

**The everyday analogy:** a school trip splits into three groups in three cities. The head teacher gives each group leader an envelope of cash from a fixed budget and keeps the rest. Leaders spend from their envelope without phoning home. The trip can never overspend, because all the envelopes together equal the budget.

Where the comparison stops working: cash cannot be spent twice. A slice in software can, unless every spend is all or nothing and a matching check proves the total.

#### Architectural answer

**1. Root cause / core challenge**

The credit check is a **global rule that must always hold, enforced by one far-away counter**: "this client's total exposure (money at risk) must never pass their limit". Every order must ask that counter and wait. So the order path pays for the distance to it.

Learn's typical round trip between UK South and East US is about 78 ms, which matches the 75 ms you see. In fast markets, 75 ms is long enough for the price to move and the trade to go elsewhere.

The check itself is not optional. For US market access, SEC Rule 15c3-5 requires checks before trading that stop orders going over set credit limits, added up per customer. European and UK algorithmic trading rules also expect limits checked before trading.

So the real problem is: **how do you check locally and still keep the total guarantee?**

**How to prove it:** trace the New York order path (router decision, credit check, send to market) and compare missed trades with the time from signal to market.

**Worked example:** an illustrative New York order path:

- router decision: 1 ms;
- credit check: 75 ms;
- send to market: 2 ms.

The credit check is about 96% of the time from signal to market. Halving the router's time saves half a millisecond. Moving the check saves about 75 ms.

**2. Production architectural fix**

Compare the options by what they do to the rule:

| Option | New York check delay | Can the total limit be passed? |
|---|---|---|
| Copy positions read-only to New York | Local | **Yes.** Two regions can approve against the same old spare credit while the copy is behind |
| A credit slice for each market | Local | **No,** if slices are taken from the limit in one safe step |
| Move the check next to the market | Local | Depends on the data the check uses: copies break the rule, slices keep it |

While a copy is behind, orders can use up credit. The most they can add is delay × order rate × largest order size. Copies work only when spare credit is far bigger than that. This is rarely true for active clients near their limits. So use **slices**, and run the check next to the markets:

1. **Split each client's limit into slices,** one for each market region plus a spare central pool, held in UK South. The rule that always holds: London slice + Frankfurt slice + New York slice + pool = total limit.
2. **Check locally, in one safe step.** A risk check service sits next to each market gateway. It keeps its slices in memory and records them in a local durable log. An order takes from the local slice in microseconds to a few milliseconds. If the slice cannot cover it, the order is rejected or waits for a top-up.
3. **Top up before you need it.** A slice may fall below a low mark (illustrative: 20% of its amount). Then the local service asks the UK South allocator for more, in the background. The allocator moves credit from the pool or from unused slices. It divides credit according to each client's recent mix of markets.
4. **Borrow while waiting only when you must.** An order may be bigger than the local slice, while the client still has enough total credit. Then the order waits for one borrow from UK South: 75 ms, but only for rare large orders.
5. **Send trade results back.** Completed trades (fills) and cancels release or use up credit in the local slice first. Then they are sent to UK South, where the official position is rebuilt.

**Failure behaviour:** if the link across the Atlantic fails, New York keeps trading within its slice, so the risk is limited to that slice. If New York is lost, treat its slice as fully used until it is checked against the market's own trade copies. Never give it out again without checking.

**How to prove it:**

- p99 of the credit check for each market region; aim for a few milliseconds (illustrative).
- The false rejection rate (rejections while total credit remained) and the borrow rate.
- A constant check that the slices plus the pool equal the limit for every client, with an alert on any difference.
- A kill switch for each client that sets all slices to zero at once.

**3. Key trade-offs**

- **Slices split up the spare credit.** A client can be rejected in New York while London holds unused credit. Predicting where credit is needed, and borrowing, keep this rare, but not zero.
- **More parts to run:** the allocator, logs and matching checks are themselves controls that auditors will test.
- **Copying positions** is simpler, but cannot keep the total guarantee near the limit.

**Where this stops working:** a client's usual order may be close to their total limit. Then slicing forces most orders to borrow while waiting, so you are back to 75 ms. For those clients, a central check is the honest choice (or give the whole limit to one market for the trading day).

**Edge cases and exceptions:**

- **Changes and fills race each other.** Changing an order to a bigger size must take only the difference, in one safe step. A fill arriving during a cancel can release credit twice. Keep credit records by order ID with a small set of states, and release only when the order reaches a final state.
- **Large orders split across markets.** A large order can cover London and New York. You might approve it part by part, then stop halfway when one slice runs out. That leaves half an order done. Reserve credit for the whole order first, then split it. Use the pool if no single slice covers it.

#### Follow-up question and quick answer

> **Follow-up:** The risk team wants a new limit to apply everywhere within one second when a client's credit is cut. How?
>
> **Quick answer:** UK South pushes the cut out, shrinking every slice, and local services apply it as soon as it arrives. Until a region confirms, the allocator counts that region's slice as fully used. So the total risk can never pass the new limit, even if one region hears late.

> 🔗 **Go deeper:** [Q677. Transatlantic Strong consistency for a remittance ledger](#sa-m14/h-q677-transatlantic-strong-consistency-for-a-remittance-ledger) · [Q22. Sneaker drop outruns a single stock row](#perf-m01/h-q22-sneaker-drop-outruns-a-single-stock-row)

### Q47. Active-active checkout with one write region

> **Scenario.** A grocery marketplace runs checkout active-active (both serve traffic) in West Europe and North Europe. But both regions reduce stock in one Cosmos DB account that can only write in West Europe. North Europe checkouts pay about 30 ms extra on each of six database calls. Do you give each warehouse's stock to its nearest region, turn on writes in many regions with reservations, or group the calls? How do you handle losing a region in the middle of an order?

> **The idea:** Running the app in two regions does not help much if only one region can write. Each call across the regions adds delay.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** checkout runs in two regions, but stock lives in only one. So every checkout in the second region keeps calling the first. Worse, if the first region goes down, neither region can sell anything.

**The everyday analogy:** two branches of a sweet shop share one stock book, kept in the first shop. Staff in the second shop phone the first six times for every box they sell. If the first shop's phone stops working, both shops stop selling. Giving each shop its own shelves and its own book fixes both problems.

Where the comparison stops working: sweets sit physically in one shop, but data can be read anywhere. Only writes must have one home.

#### Architectural answer

**1. Root cause / core challenge**

The compute is active-active, but the **data is active-passive** (one side writes, the other waits). Every stock write from North Europe crosses to West Europe. Learn's typical round trip between the two is about 17 ms.

With connection work and slow cases, 30 ms per call is believable. Six calls one after another add about 180 ms to every North Europe checkout.

The bigger issue is surviving failure. If West Europe fails, **both** regions lose stock writes until a failover (switch to another region). Learn says a failover managed by the service can take an hour or more.

A forced failover may lose writes not yet copied (Learn gives an RPO, meaning possible data loss window, under 15 minutes for Session and weaker consistency). So the "active-active" name hides a single point of failure.

**How to prove it:** trace a North Europe checkout and count the remote Cosmos DB calls. Then run a game day (a planned failure drill) that blocks West Europe, and watch what checkout does.

**2. Production architectural fix**

1. **Group the calls first; it is the quickest win.** Six calls usually mean: read item, check stock, reserve, write order lines and so on.
   - Put the stock items for one warehouse (fulfilment centre) in one logical partition, and do the reservation as one `TransactionalBatch`.
   - Or move the six steps into a small stock service in West Europe and call it once.
   - One 30 ms trip instead of six saves about 150 ms at once.
2. **Then give stock an owner region.** Grocery delivery is local: a basket is picked from one warehouse, chosen by the delivery address. So split stock ownership by warehouse:
   - North Europe (Ireland) owns the warehouses it serves; West Europe owns those in the Netherlands.
   - Use **two accounts, each with one write region**. Each writes in its owner region and copies to the other as a read region.
   - The checkout router sends each order to the region that owns its warehouse.

   Every stock write is now local, and losing one region stops only the warehouses it owns.
3. **Use writes in many regions only with escrow** (a set share held for each region). If one warehouse must sell from both regions at once, "last writer wins" on a shared stock counter loses decreases. Instead, split each SKU's stock into a quota document for each region. Each region writes only its own quota. So no document is written in two regions, and there is no conflict. A rebalancer moves quota between regions. It works, but has a different throughput price and more complexity. Use it only where ownership cannot be split.

**Losing a region in the middle of an order.** Treat checkout as a saga (a chain of steps), with steps that are safe to repeat:

| Step | If the owner region fails here |
|---|---|
| Reservation written, payment not yet approved | The reservation expires by TTL; the customer retries after failover |
| Payment approved, order not confirmed | The order is held as pending; the approval is cancelled or the money taken after checking |
| Order confirmed | Not affected; the warehouse gets the order from the copied log |

- Every step carries the order ID as an idempotency key (a unique ID that stops repeats). So a replay after failover never takes stock twice.
- After a forced failover, match reservations against the payment provider and the warehouse's picking system, to find writes lost in the RPO window.
- Consider per-partition automatic failover (PPAF) for single-write accounts. Learn describes it as failing over single partitions. Check the current docs for availability.

**How to prove it:** measure North Europe checkout p99 before and after grouping. Count remote calls per checkout (target: zero after ownership). Run a game day showing that losing West Europe stops only the warehouses West Europe owns.

**3. Key trade-offs**

- **Ownership by warehouse** needs orders sent by delivery address, and two accounts to run.
- **Escrow with writes in many regions** keeps sales open everywhere. But one region can show "out of stock" while quota sits in the other.
- **Grouping calls** keeps the single point of failure. It fixes delay, not survival.

**Where this stops working:** if most stock sits in a few national warehouses that sell into both regions, ownership sends half the traffic across the sea again. Then escrow quotas with writes in many regions are better. Simply accepting one remote call per checkout is also better than splitting.

**Edge cases and exceptions:**

- **A basket that needs two warehouses.** A substitute item picked from another warehouse puts one order across two owner regions. Either send the whole basket to one warehouse, or run the second reservation as its own saga step. Never make it a write to another region inside the first step.
- **The reservation expires as payment arrives.** If the TTL ends just as payment is approved, the stock is sold twice. Extend the reservation when payment starts. At confirmation, check it still exists. If not, reserve again or cancel the payment approval.

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn on writes in many regions and keep one stock document per SKU?
>
> **Quick answer:** Two regions decreasing the same document at the same moment conflict. "Last writer wins" keeps one decrease and drops the other, so you oversell. Writes in many regions are safe only when each document has one writing region, which is what escrow quotas give you.

> 🔗 **Go deeper:** [Q679. Last-writer-wins loses concurrent stock decrements](#sa-m14/h-q679-last-writer-wins-loses-concurrent-stock-decrements) · [Cosmos DB: multi-region writes and conflict resolution](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution)

### Q48. Local-processing rules break the fraud budget

> **Scenario.** A global card network's fraud scoring uses features about how cards behave across borders. But three countries it works in require payment data to be stored and processed locally. Scoring those markets in a central place added 140 ms and broke the 50 ms budget. So today they run a weaker check based only on rules. How do you design scoring in each region with shared grouped or anonymised features? How do you keep models and features the same across countries?

> **The idea:** The law can require payment data to stay in one country. Scoring can run locally and share only safe, combined signals.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** in three countries, the law says card payment data must stay in the country. So the fraud model that relies on worldwide signals cannot run there fast enough. Those markets fell back to simple rules, which catch less fraud and block more honest shoppers. The cost shows up as fraud losses and annoyed cardholders.

**The everyday analogy:** a hospital's first-check desk cannot send patient records abroad. But it can receive the world outbreak news and a care guide written by experts elsewhere. The nurse decides locally, using knowledge that crossed the border, although no patient file did.

Where the comparison stops working: outbreak news is about diseases, not people. Some fraud signals are about specific cards. So even information coming in may need legal approval.

#### Architectural answer

**1. Root cause / core challenge**

Two limits clash. The model's best signals are **global**: "this card was used in another country ten minutes ago", or "this shop's fraud rate is jumping worldwide". The law says those markets' **payment data must be stored and processed inside the country**.

- Central scoring breaks the time limit (140 ms is two long round trips plus waiting, against 50 ms).
- Rules-only scoring keeps the law and the time limit, but costs fraud losses.

The way out is to notice that the law limits **which data leaves**, not which knowledge arrives. Most cross-country signals can reach the local scorer as features calculated elsewhere, with no local raw data leaving. The exact rules differ by country, so every data flow below needs that country's legal approval.

**How to prove the cost of today's gap:** compare the fraud loss rate and the false alarm rate in the three markets with similar markets on the full model. The loss rate is in basis points of volume (100 basis points = 1%). That gap, in money, pays for the local systems.

**Worked example:** the limit is 50 ms for everything. Central scoring adds 140 ms of travel before a single feature is read. That is 2.8 times the whole limit. Even a model that answered in no time would miss by 90 ms. Only moving the scoring closes that gap.

**2. Production architectural fix**

1. **Put a scoring system in each country:** the model service, an online feature store and the raw payment data, all inside the country. Scoring is local, so the 50 ms limit is easy (illustrative: 5–15 ms to look up features and run the model).
2. **Sort every feature by what it needs to cross a border:**

| Feature type | Example | How it reaches the local scorer |
|---|---|---|
| Local | The card's recent local activity, device history | Calculated inside the country |
| Global, coming in | Shop fraud rate worldwide, lists of stolen cards from other markets | Sent in from the global platform |
| Shared totals | Fraud rate by shop type and country pair | Calculated locally, sent out only as totals, with a minimum group size |
| Not available | Raw local transactions used abroad | Never sent out; the model has no feature for it |

3. **Handle cards used across countries with care.** When a locally issued card is used abroad, that authorisation happens elsewhere. Its signal (a stand-in card token, country, time) can be sent into the local feature store if the foreign country allows it. When a foreign card is used locally, send only what that market's law permits: often nothing about the card, sometimes a keyed-hash token (a scrambled ID). Data with stand-in IDs is usually still personal data, so treat it that way.
4. **Train the model without moving data.** Options, simplest first:
   - Train a global model on allowed data. Then adjust and test it inside the country on local data.
   - Federated training: each country trains locally and shares only model updates. Legal must confirm that updates do not count as exported data.
5. **Fall back safely.** If incoming global features are old or missing, the local model scores with default values and marks the decision. Rules remain as a safety net for high-risk patterns.

**Keep countries equal (parity):**

- **Feature table:** for each feature and each country, marked available, totals only, or unavailable. Keep versions.
- **Model:** the same model family and release schedule in every region. Release in stages (rings), and test a new model against the current one locally.
- **Results:** detection rate and false alarm rate for each market, with an agreed largest gap from the global model (illustrative: recall within a few points). A bigger gap triggers a review.
- **Who decides:** the model risk committee, chaired by the chief risk officer, with the data protection officer (DPO) and each country's compliance lead. The platform team owns the standard design of the local system. So a fourth country is a deployment, not a project.

**3. Key trade-offs**

- **Three local systems** are a fixed cost for small markets. Compare it with today's fraud losses, not with zero.
- **Incoming features** arrive with a delay: global signals may be minutes old locally.
- **Totals and minimum group sizes** lose card-level detail for rare cross-country patterns.
- **Federated training** adds complexity, and a legal review for every model release.

**Where this stops working:** a country may forbid even incoming features, or models trained abroad. Or a market may be too small to train or test a model locally. Then the local model becomes little better than rules. A strong rules engine with locally calculated behaviour features may then beat a model starved of data.

**Edge cases and exceptions:**

- **Tokens that do not match.** If each country hashes card numbers with its own key, the same card has different tokens in two markets. Then cross-country features silently match nothing. Whether a shared key is allowed is a legal question. Decide it with the DPO, and watch how often tokens match.
- **Fraud results arrive weeks late.** Fraud is confirmed when a cardholder disputes it, often weeks after scoring. So in-country testing measures last month's fraud. Track early signals, such as blocked payments that the cardholder confirms were genuine. Wait to judge parity until the fraud results are complete.

#### Follow-up question and quick answer

> **Follow-up:** The regulator asks how you know the local model is as good as the global one. What do you show?
>
> **Quick answer:** A monthly comparison report. For each market, it shows detection rate, false alarm rate and fraud basis points against the global model. It adds the feature table for that release and the test run inside the country. Where the agreed gap was passed, show the action taken and its date.

> 🔗 **Go deeper:** [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [Q37. Fraud features spread across three stores](#perf-m01/h-q37-fraud-features-spread-across-three-stores)

### Q49. EU residency versus one global social graph

> **Scenario.** A social network with 400 million users must keep EU users' personal data in the EU. But anyone can follow anyone in its single global graph. Building a feed for EU users who follow US creators reads from three regions, and its p99 is 900 ms. How do you split the graph and content by data residency (where data must stay) while keeping public posts fast everywhere? What do you tell the data protection officer about copies cached at the edge?

> **The idea:** Not all data in a social network has the same rules. Keep personal data at home, and copy public content closer to readers.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** European users' personal data must stay in Europe. But their feeds include posts from American creators stored in America. Building one feed takes several trips across the Atlantic, so it takes almost a second. Slow feeds mean less scrolling, fewer adverts seen and less income.

**The everyday analogy:** a world newspaper prints each country's edition locally from the same plates. So the front page travels once and is printed near the reader. Readers' names and addresses stay with the local delivery office and never go to head office.

Where the comparison stops working: a newspaper is the same for every reader, but a feed is personal. That is exactly why it must be built inside the reader's region.

#### Architectural answer

**1. Root cause / core challenge**

Building a feed crosses the Atlantic several times, one step after another: graph links in one region, US creators' posts in another, media details in a third. Learn's typical round trip between West Europe and East US is about 85 ms.

Three or four remote reads one after another, with their slow cases, reach 900 ms at p99.

The design mistake is treating "the graph" as one kind of data for residency. Split it by **whose personal data each item is**:

- An EU user's profile, private posts, messages and **the fact that they follow someone** are that EU user's personal data. They stay in the EU.
- A US creator's **public post** is the US creator's data, published to the world. Copying it into the EU region needs no EU residency exception.
- An EU creator's public post is still EU personal data, even though it is public. Showing it to US viewers from a US copy is a transfer under GDPR (the EU data protection law), which needs a legal basis for transfers. The EU-US Data Privacy Framework survived its first court challenge at the General Court in September 2025. Standard contractual clauses (approved contract terms) are the fallback. That is a decision for the DPO, not an architecture default.

**How to prove it:** count the calls that cross regions for each EU feed request. Label every stored item with its owner's residency and whether it is public.

**2. Production architectural fix**

1. **Store personal data where the person lives.** EU users' profiles, follow links, private content and activity history live in EU regions. Other users live in their home regions.
2. **Copy public content to every region.** Public posts from creators outside the EU are copied into a public content store in each region. Celebrity posts are pushed in advance (written into a regional cache). Posts from less popular creators are read when needed, from the local copy.
3. **Build each feed in one region.** An EU feed needs: the EU user's links (EU), public posts of those they follow (EU copy), and ranking features (EU). Nothing crosses the Atlantic during the request. So p99 falls to single-region figures (illustrative: 100–150 ms including ranking).
4. **Decide EU public content with the DPO.** One option is to copy EU creators' public posts to other regions under the approved transfer basis, with a transfer impact assessment (a risk review). The other is to show them to non-EU viewers from the EU, and accept the extra delay for those views.
5. **Edge caching rules:**
   - Cache only public content that is the same for everyone (public post media, small preview images, fixed files).
   - Personal feeds, profiles of private accounts and anything after sign-in carry `Cache-Control: private, no-store`, on routes with caching turned off.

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

- **What is cached:** only public content that the author chose to publish, never personal responses. Route settings enforce it, and a CI check (automatic build check) fails any personal route that can be cached.
- **Where:** Front Door and Azure CDN cache at edge locations around the world. Microsoft lists them as outside the EU Data Boundary. No setting can limit a profile's cache to EU edge locations. So public EU content can sit in caches abroad.
- **How long, and how it is removed:** you can set the cache time. Deletion and takedown (removal) start a purge (forced removal), and the purge time is measured.
- **Logs:** edge access logs (client IP address, URL) go to an EU Log Analytics workspace.

**Who decides:** the DPO and legal team own the transfer position. The chief architect owns the standard for where data is placed. Success means EU feed p99 on target, no personal data outside its residency class in quarterly audits, and a good purge time.

**3. Key trade-offs**

- **Copying all public content everywhere** costs storage and data transfer. For less popular content, copy only what is popular enough.
- **Services that respect residency** need a lookup of each user's home region, and follow notices between regions become background events.

**Where this stops working:** the legal position may change, for example if the transfer framework is cancelled on appeal. Then EU public content can no longer be copied out freely. Fall back to standard contractual clauses, or serve it only from the EU and accept slower views abroad.

**Edge cases and exceptions:**

- **Users move.** An EU user who moves to the US changes residency class. Decide what triggers this (the declared country, not the IP address). Then move the profile, links and history with a job and a planned switch, not row by row during requests.
- **Public can become private.** When an account turns private, its posts in regional public copies and edge caches are suddenly in the wrong class. Treat the change like a deletion in every copy, and purge the edge, exactly as for a deleted post.

#### Follow-up question and quick answer

> **Follow-up:** An EU user deletes a public post that is now in six regional copies and many edge caches. How fast is it gone?
>
> **Quick answer:** A deletion is an event that every regional copy reads, with a target time (illustrative: under a minute at p99). Then the edge is purged of that post's URLs. Measure both and report them. Short edge TTLs on user content limit the worst case if a purge fails.

> 🔗 **Go deeper:** [Q549. UK-only personal data behind a global edge](#sa-m11/h-q549-uk-only-personal-data-behind-a-global-edge) · [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [Q204. Residency split erodes ranking economies of scale](#perf-m04/h-q204-residency-split-erodes-ranking-economies-of-scale)

### Q50. Sovereign-cloud market gets prices four hours late

> **Scenario.** A shop chain is entering a market whose rules require a cloud run by a local operator. It runs a separate commerce system there. Catalogue and prices are copied from Azure in a batch every four hours, over a link with 200 ms round trips. So offers start late and local prices do not match the global site. How do you design copying between clouds within the residency rules? How fresh must each type of data be, and what standard do you set for future markets like this?

> **The idea:** Data copied in batches is as old as the time between batches. Events with start and end dates keep prices correct on time.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the retailer has a shop in a country with strict local cloud rules. That shop gets its products and prices from head office only every four hours, over a slow link. So sales offers start hours late, and the local site shows different prices from the global one. Customers notice and complain.

**The everyday analogy:** a railway timetable is printed weeks before it starts. At midnight, every station switches to it using its own clock. Nobody phones head office to ask if the 07:15 runs today.

Where the comparison stops working: timetables rarely change at short notice. But a wrong price must sometimes be fixed within a minute, and that fix still travels at the speed of the link.

#### Architectural answer

**1. Root cause / core challenge**

A four-hour batch means data can be up to four hours old, plus the batch's own run time. A sales offer that starts at 09:00 worldwide can start after 13:00 locally. Two other things make it worse:

- **Too many round trips at 200 ms.** A sync that asks row by row pays 200 ms for each round trip. A thousand requests one after another take more than three minutes, however fast the link.
- **Reading the rules wrongly.** Sovereign cloud rules usually limit personal and operational data leaving the country, and who runs the platform. Catalogue and prices flowing **in** are rarely the problem. Confirm with local lawyers, but do not design for limits that do not exist.

The deeper fix is not faster copying. **Most price changes are known in advance.** If prices travel early and switch on locally by the clock, link speed hardly matters.

**How to prove it:** for each price change, measure the time from approval in the global pricing system to when it shows on the local site. Also record the batch's number of requests and run time.

**2. Production architectural fix**

1. **Give prices start and end dates.** Every price and offer carries `effectiveFrom` and `effectiveTo`. The global pricing system publishes changes as soon as they are approved, often days early. The local system switches them on by its own clock. Offers start on time even if the link was down for an hour before.
2. **Replace the batch with an event stream:**
   - The global side publishes catalogue and price events to Event Hubs (Kafka endpoint).
   - The sovereign side **pulls** them into its own broker, using a copying tool it runs (for example MirrorMaker 2). Connections start from inside the sovereign cloud, which suits local operation rules.
   - Set it up for a fast link with long delay: large batches, several requests in progress at once and large TCP windows. At 1 Gbps and 200 ms, about 25 MB must be on the way to fill the link (speed × delay).
3. **Set a freshness target for each type of data:**

| Data type | Direction | Freshness target (illustrative) |
|---|---|---|
| Planned prices and offers | In | Arrive at least 1 hour before start time |
| Urgent price corrections | In | Under 1 minute at p99 |
| Catalogue text and details | In | Minutes |
| Images and media | In | Hours; served from a local server and CDN |
| Stock, orders, customers, payments | Stay local | Never leave |
| Sales totals for group reports | Out, if approved | Daily, with no personal details |

4. **Check all the time.** Every hour, both sides calculate a checksum (a number that changes if data changes) of live prices for each range of SKUs. Any difference raises an alert and a resend of just that range. Differences become a measured figure, not a customer complaint.
5. **Fail safely.** If the stream stops, the local site keeps selling at the last confirmed prices. Urgent corrections can be typed in locally through a logged override.

**The standard for future sovereign markets,** owned by the enterprise architecture board with legal and the regional business:

- A data list that marks each type as coming in, staying local, or going out with approval.
- An event contract: versioned data formats, start and end dates, and consumers that handle repeats safely.
- A pull-based copying design run from the sovereign side.
- Freshness targets for each type, shown on a dashboard.
- A set of tests, run before go-live, covering lag, matching checks and behaviour when the link fails.

Measure success by offer start delay (target: zero for planned ones), rate of price differences, and time needed to open the next sovereign market.

**3. Key trade-offs**

- **Start dates** need discipline in the global pricing process. Late approvals still travel at link speed.
- **A second broker and copying tool** in the sovereign cloud cost money and local operations staff.
- **Local overrides** create differences on purpose. They must be logged and matched back.
- **Streams** are more complex than a batch file. But the batch was hiding four hours of risk.

**Where this stops working:** the market may require prices to be set locally, for example regulated prices, or a local company setting them. Then copying global prices is the wrong design. The global side sends suggestions, and local pricing decides.

**Edge cases and exceptions:**

- **Whose 09:00?** Store `effectiveFrom` as an exact UTC time, together with the market's time zone. An offer typed as "09:00" with no zone, or one that crosses a summer time change, starts an hour early or late.
- **Clocks disagree.** If every pod switches prices by its own clock, a few seconds of difference shows two prices for one SKU at once. Monitor time sync, and let one activation service switch the market's live price version.

#### Follow-up question and quick answer

> **Follow-up:** Why not just call the global pricing API live from the sovereign system?
>
> **Quick answer:** Every page would pay a 200 ms round trip plus the global API's slow tail. A link failure would stop local sales. It may also break the local operation rule, because the market would depend on a foreign platform while running. Copied data with start dates keeps the market fast and independent.

> 🔗 **Go deeper:** [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [Q736. Delivering datasets to 120 customers across clouds](#sa-m15/h-q736-delivering-datasets-to-120-customers-across-clouds) · [Q200. Inter-cloud hop dominates product page tail](#perf-m04/h-q200-inter-cloud-hop-dominates-product-page-tail)

### Q51. Every mobile screen crosses ExpressRoute twelve times

> **Scenario.** A UK bank keeps its mainframe core, the official record, in its own data centre. 90 new digital services run in two Azure regions. Each mobile-app screen makes 12 balance and transaction calls over ExpressRoute, and each adds 8 to 11 ms. Mainframe processing charges go up with every read. How do you design a read copy in the cloud, fed by change data capture? How old may the data be for each user journey, and how do you build the cost case?

> **The idea:** Every call to a faraway system adds network time and load. A local read copy, updated from changes, serves screens without asking the core each time.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** every time a customer opens a screen in the banking app, the cloud services ask the old mainframe a dozen questions over a private line. That is slow, and the bank pays the mainframe more for every question. Balance checks, the thing customers do most, have become some of the most expensive.

**The everyday analogy:** at a cricket ground, the official scorer keeps the score book, and the big scoreboard copies it a few seconds later. Thousands of people read the board. Nobody walks up to the scorer to ask the total.

Where the comparison stops working: a scoreboard cannot show runs that are still being checked. But your read copy can show them as pending items, and it must remove them if the check goes the other way.

#### Architectural answer

**1. Root cause / core challenge**

Each screen pays twelve network trips plus twelve mainframe transactions.

- If the calls run one after another, that is 96 to 132 ms of network alone, before mainframe time and waiting.
- If they run at the same time, the screen waits for the slowest of twelve. So its p99 comes close to each call's p99.9.

The cost problem is separate. Mainframe charges usually follow peak use. Digital reads (balance checks when the app opens, pull to refresh) are often the biggest share of that peak. Every new digital service adds reads to the most expensive compute the bank owns.

**How to prove it:** trace one screen through the app's backend service, the integration layer and the mainframe transactions. Then take the mainframe capacity reports for the peak period and split use by transaction type. That shows what share of the peak is digital reads.

**2. Production architectural fix**

1. **Capture changes at the source.** Change data capture that reads the core's database logs sends postings and balance changes to Event Hubs (Kafka endpoint) in Azure. The core is not changed; the capture tool only reads its logs.
2. **Build read copies shaped for the screens.** A projector (copy builder) keeps one account summary document for each customer (balances, last 50 transactions, pending items). It stores it in Cosmos DB, copied to both Azure regions. One screen becomes one or two local reads.
3. **Keep writes on the mainframe.** Payments and transfers still go to the core and wait for its answer. After a write, the digital service adds the transaction to the read copy as **pending**. So users see their payment at once (they read their own writes). The change event later replaces it with the posted version.
4. **Set how old data may be for each journey, and show it:**

| Journey | Allowed age (illustrative) | Source |
|---|---|---|
| Home screen balances | Up to 5 s at p99, with an "as at" time | Read copy |
| Transaction list | Up to 30 s | Read copy |
| Pending payment just made | Immediate | Write response plus pending items added on top |
| Can I afford this payment? | None | Mainframe, inside the payment itself |
| Statements and documents | Hours | Read copy or archive |

5. **Watch the batch period.** End-of-day posting can make millions of changes in minutes, and capture lag grows. Publish the lag as a measure. When it is above what a journey allows, show the "as at" time clearly, or send that journey back to the core.
6. **Check daily.** Compare the read copy's balances with the core's end-of-day balances for every account. Any difference raises an alert and rebuilds the account from the event history.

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

**The cost case,** per 1,000 screen views, before and after:

- **Mainframe:** read transactions removed from the peak period, priced at the bank's internal rate. The saving is real only if digital reads drive the peak. The capacity reports prove that.
- **Network and delay:** for reads, twelve crossings become zero. Screen p99 falls to the level of local reads (illustrative: from over 150 ms to under 30 ms).
- **Added cost:** capture tools, Event Hubs, Cosmos DB RU/s in two regions, projector compute and the daily check job.

**Who decides:** the CIO and CFO together, because cost moves from the mainframe budget to the cloud budget. The owners of operational resilience (keeping services running) and outsourcing rules must agree the copy's role: it is a read copy, and the core stays the official record.

**3. Key trade-offs**

- **Data age becomes a product decision:** "as at" times and pending items must be designed in, not added later.
- **Change capture on a mainframe** is specialist work (record formats, order across files, first full load). Budget for it.
- **Mainframe savings** depend on how you are charged. Some savings appear only when the peak itself falls.

**Where this stops working:** journeys that decide something about money, such as overdraft decisions or approving payments, need the official balance. They must stay on the core. Also, if most screens show data that changes in large batch runs, the copy's lag at those times may be more than users accept.

**Edge cases and exceptions:**

- **Pending items can appear twice.** The posted change event must replace the pending entry. If the core gives it a new ID and no shared reference survives, the customer sees the payment twice. Carry one reference from the app to the core and into the change event.
- **The first load and the stream overlap.** The snapshot (copy at one moment) and the change stream cover some of the same postings. Record the log position before the snapshot, replay from there, and apply changes safely by posting sequence number. Then nothing is counted twice or missed.

#### Follow-up question and quick answer

> **Follow-up:** A customer sees a balance in the app that does not match the cash machine. What do you do?
>
> **Quick answer:** The app shows an "as at" time and pending items, so most cases explain themselves. Check the capture lag at that moment and the daily check result for that account. If the read copy is wrong, not just late, rebuild that account from the event stream and fix the projector. A wrong balance is an incident.

> 🔗 **Go deeper:** [Q88. Balance cache meant to cut mainframe MIPS](#perf-m02/h-q88-balance-cache-meant-to-cut-mainframe-mips) · [Q199. Balance check crosses six teams and mainframe](#perf-m04/h-q199-balance-check-crosses-six-teams-and-mainframe) · [Services, messaging and change data capture](#db-story/h-services-messaging-and-change-data-capture)

### Q52. Writing every clip to seven regions

> **Scenario.** A short-video group runs one global Azure Cosmos DB account for all user content, with writes in all seven regions. Copying every write everywhere now costs more than the compute. Yet 85% of content is only watched in the region where it was made. Two new markets also require storage inside the country. Do you move to one account per region and copy only popular content worldwide? How do you redesign global trending and duets between regions?

> **The idea:** Copying everything to every region means paying for it in every region. Copy only what people elsewhere actually use.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** every clip and every like is saved in seven data centres around the world. But most clips are only watched where they were made. The copying now costs more than the computers running the app. And two new countries want their users' clips kept inside the country.

**The everyday analogy:** a regional film is released in every state's cinemas at once, though most such films sell tickets only at home. A smarter studio opens at home first, and releases widely when a film becomes a hit. Each state reports its takings every night, and the national chart adds them up.

Where the comparison stops working: widening a film release takes weeks, but promotion here happens in minutes. Still, the first viewers abroad pay the slow path.

#### Architectural answer

**1. Root cause / core challenge**

In Cosmos DB, the throughput you buy (provision) is reserved **in every region**. Learn's cost guide gives total provisioned throughput as T × N, where N is the number of regions. Storage is billed in each region too.

Throughput with writes in many regions also has a different price from single-write throughput (check the pricing page). So with seven regions, every clip's details and every like and comment is stored seven times and written seven times.

Now use the usage figure. If 85% of content is watched only where it was made, then about 85% of the six remote copies serve nobody. The account pays global prices for local data.

Residency makes it urgent. One global account copies everything to every region. So by design it cannot keep "this market's content inside the country".

**How to prove it:** split cost by billing item (RU/s per region, storage per region, data transfer between regions). Join view logs to where content was made. That gives, for each region, the share of reads for content made somewhere else.

**2. Production architectural fix**

1. **Keep content where it was made.** Each user's content lives in an account for their home region or country. It has one write region, plus one paired read region for disaster recovery. The two new markets get accounts inside the country, with no copies outside it.
2. **Keep a small global index.** A global container maps each content ID to its home region, with a popularity score. It is tiny compared with the content, so copying it everywhere is cheap.
3. **Copy popular content only, not all of it.** A clip may pass a limit of views from other regions (illustrative: 1,000 views from outside the home region in 10 minutes). Then a promoter service copies its details into a global "popular" container that is copied to all regions. The video files themselves already go through the CDN. Leave out markets that must keep data inside the country, unless local law allows it.
4. **Redesign trending around totals.** Each region counts views and reactions locally. Every 10 to 30 seconds it sends **totals**, such as top-K lists (the top items) and count sketches (small approximate counters), to a global trending service. That service merges them and sends the global trending list back to every region. View counts are not personal data, so they can move where content cannot.
5. **Make duets point to the original, not copy it.** A duet stores a reference to the original (content ID and home region) in the duet maker's home account. Creating a duet fetches the original once from the other region (illustrative: 100–250 ms, fine while creating). If the duet becomes popular, promotion carries both pieces. The original creator is told through an event between regions.
6. **Move in stages:**
   - Stage 1: new markets start on accounts inside the country.
   - Stage 2: create regional accounts. Copy each region's content from the global account with the change feed, reading from both during the switch.
   - Stage 3: send writes by home region, then remove regions from the global account.

**Illustrative maths:**

- Today every write goes to 7 regions.
- With content kept at home, there is 1 write region plus 1 disaster copy.
- 15% of content is then promoted to all 7 regions.
- So the average write is stored in about 2 + 0.15 × 5 regions, about 2.75 copies instead of 7.
- That is roughly 60% less copied write and storage cost, before the cost of the global index and promotion.

Check it with a cost model on real traffic.

**Who decides, and how you measure:** the CTO and CFO approve. The data platform board owns the standard "home by default, global by promotion". Track cost per thousand uploads, the share of reads served from local copies, trending freshness and residency audit results.

**3. Key trade-offs**

- **Delay when something goes viral:** the first viewers abroad pay a read from another region until promotion happens. Copy in advance for creators with known world audiences.
- **More accounts** mean more routing, capacity planning and failover runbooks.
- **Single-write regional accounts** give up local writes for travellers; their uploads go home.
- **Totalled trending** is a few seconds old, not live.

**Where this stops working:** the product may change to a worldwide following model, so much content is watched abroad. Then promotion becomes normal. A global account with writes in many regions for public content, splitting out only markets with residency rules, is then cheaper to run.

**Edge cases and exceptions:**

- **Count sketches can count too high.** A count-min sketch never counts too low, but it can count too high. So a quiet clip that shares counters with popular ones can slip into trending. Use the sketch to make a short list, then confirm the top items with exact counts from the regions before you publish.
- **Duets can live longer than originals.** If the original is deleted, made private or blocked in a market, the duet points at nothing. Look up references in the global index when showing the duet, and show a placeholder, not an error.

#### Follow-up question and quick answer

> **Follow-up:** A clip from a market that keeps data inside the country goes viral worldwide. What happens?
>
> **Quick answer:** If local law allows public content to be served abroad, the CDN serves it from the server inside the country. Only the copying of the clip's details is blocked or allowed, according to that market's rules. If the law does not allow it, viewers abroad stream from the server inside the country and accept the delay. Either way, the market's data policy in the promoter decides, not whoever is on call.

> 🔗 **Go deeper:** [Q683. A portal region add moves patient notes to Asia](#sa-m14/h-q683-a-portal-region-add-moves-patient-notes-to-asia) · [Q682. Multi-region writes or failover for an EU CRM](#sa-m14/h-q682-multi-region-writes-or-failover-for-an-eu-crm)

> **Mini-challenge:** *(Enterprise Architect)* A banking group's single Azure Cosmos DB account writes in West Europe, with read regions in North Europe and UK South, at 200,000 RU/s. Its card spending screen in Singapore takes about 700 ms and makes four reads one after another. Traces show every one going to West Europe. The platform board suggests adding four Asian read regions "to be safe". Say what happens to delay and to provisioned throughput, and what standard you would set instead.

<details><summary>Answer</summary>

Learn's typical round trip from West Europe to Southeast Asia is about 169 ms. So four reads one after another cost about 676 ms: the 700 ms is almost all distance. Adding regions moves no traffic by itself.

The SDK reads from the write region unless the app sets its preferred regions ([Q45](#perf-m01/h-q45-new-read-regions-leave-sydney-at-310-ms)). So the screen may well stay at 700 ms.

The bill changes at once. Provisioned throughput is reserved in every region, T × N ([Q52](#perf-m01/h-q52-writing-every-clip-to-seven-regions)). That is 200,000 × 3 = 600,000 RU/s today, and 200,000 × 7 = 1.4 million afterwards, about 2.3 times as much, plus storage in seven places.

Set a standard instead:

- add one Southeast Asia region (800,000 RU/s in total);
- make preferred regions part of the shared SDK settings;
- combine the four reads into one call;
- prove the reads are local from `CosmosDiagnostics`.

Before card data is copied into Asia, have the data protection officer confirm which countries' rules allow it ([Q48](#perf-m01/h-q48-local-processing-rules-break-the-fraud-budget)).

</details>

## Check your understanding

1. **What fills up first when a creator with 48 million followers goes live, on a follower container partitioned by `/creatorId`?**

<details><summary>Answer</summary>

The one logical partition (all items with the same key) that holds that creator's follower links. A logical partition, like a physical one, is limited to 10,000 RU/s. Provisioned throughput is split evenly across physical partitions, so the other 180 cannot lend even one RU.

At about 10 RU a write, that is about 1,000 follows a second. Prove it with `NormalizedRUConsumption` split by `PartitionKeyRangeId`: one range is at 100% and the rest are idle. See [Q1](#perf-m01/h-q1-celebrity-go-live-melts-one-follower-partition).

</details>

2. **An event store stamps every event from one identity column, and appends stop growing at 18,000 a second while CPU is at 40%. What fills up first?**

<details><summary>Answer</summary>

The last page of the clustered index. Every insert goes to it, so threads queue for its latch (short lock), shown as `PAGELATCH_EX` waits. They are waiting, not working, which is why the CPU looks idle.

At about 50 µs per latch hold (illustrative), the page takes about 20,000 inserts a second. The same column also breaks correctness: identity numbers are given out at insert but become visible at commit, so projectors skip events. See [Q31](#perf-m01/h-q31-global-sequence-column-caps-event-appends).

</details>

3. **What happens if you raise a Cosmos DB container from 60,000 to 600,000 RU/s for a sale, then lower it back to 60,000?**

<details><summary>Answer</summary>

Above the limit for instant scaling, Cosmos DB must split to 60 physical partitions, which usually takes 4 to 6 hours. Scaling down is instant, but partitions do not merge. So 60,000 RU/s over 60 partitions leaves 1,000 RU/s each.

A busy seller that could use up to 10,000 RU/s is now throttled at a tenth of that load. The lowest value you can set also becomes 600,000 ÷ 100 = 6,000 RU/s. See [Q7](#perf-m01/h-q7-sale-morning-ru-scale-up-still-splitting-at-noon).

</details>

4. **What happens if you grow a Raft-based store from three to seven nodes to raise lease write throughput?**

<details><summary>Answer</summary>

Throughput falls. Every write still goes through one leader, which now sends six copies instead of two. The majority rises from 2 of 3 to 4 of 7, so each commit waits for a slower node, the fourth-fastest. etcd's own advice limits clusters to seven members and warns that larger ones write more slowly.

Take the work away from consensus instead: lease blocks of stock, or use a conditional decrease in a partitioned store. See [Q18](#perf-m01/h-q18-consensus-store-caps-flash-sale-reservations).

</details>

5. **For timelines in a three-region Cassandra cluster with three copies per region, would you choose QUORUM or LOCAL_QUORUM, and why? What about blocking a user?**

<details><summary>Answer</summary>

LOCAL_QUORUM for timelines: 2 of the 3 local copies, a millisecond or two away. QUORUM needs 5 of all 9, so every request waits for answers from far away. That is how p99 went from 9 ms to 160 ms.

A second of old data between regions on a timeline is not noticed by the reader. Blocks are different: write them with EACH_QUORUM, the only level that guarantees a majority in every region. See [Q14](#perf-m01/h-q14-cross-region-quorum-reads-wreck-timeline-latency).

</details>

6. **A follower taps a notification before the copy in another region has the post. Would you delay the notification or send post reads to the primary, and why?**

<details><summary>Answer</summary>

Delay the notification. Put the post's WAL LSN (its position in the database log) in the event. Release each region's notifications once that region's replica (copy) has replayed past it.

Checking four replicas every 100 ms costs 40 queries a second. Notifications arrive 1.5 to 3 seconds later, nobody notices, and load on the primary does not change. Sending reads to the primary adds more load with every follower.

Keep a check when reading, with a short wait, as a safety net. See [Q11](#perf-m01/h-q11-notification-opens-a-post-the-replica-lacks).

</details>

7. **Quick maths: a feed collects from 32 shards at the same time, and each shard answers within 10 ms 99% of the time. What share of feed requests waits for at least one slow shard?**

<details><summary>Answer</summary>

A request is fast only if all 32 calls are fast, and 0.99^32 is about 0.725. So about 27.5% of requests, more than one in four, wait for at least one shard's slow 1%. So 10 ms is only about the feed's p72.

With half as many shards (16), 0.99^16 is about 0.85. The tools are fewer calls, hedged requests with a limit, or partial results. See [Q4](#perf-m01/h-q4-scatter-gather-across-64-shards-inflates-feed-p99).

</details>

8. **Quick maths: a payments system runs 8,000 transfers a second with an 11 ms commit path. Synchronous copying adds 11 ms. If the number in progress cannot grow, what throughput is left, and how many must be in progress for 6,500 a second?**

<details><summary>Answer</summary>

Little's law: number in progress = throughput × time.

- Today that is 8,000 × 0.011 = 88 transfers in progress.
- With 88 fixed and the time now 22 ms, throughput is 88 ÷ 0.022 = 4,000 a second: exactly half.
- To reach 6,500 at 22 ms you need 6,500 × 0.022, about 143 in progress.

That means removing the busy rows whose locks are held during the round trip to the far region. See [Q16](#perf-m01/h-q16-zero-data-loss-halves-instant-payment-throughput).

</details>

> **Module 1 is complete.** The answers continue in [Module 2 answers](#perf-m02).

## Summary

- Name the limit first, such as one partition, one row lock or one log, and prove it with a measurement.
- A busy key or row needs the work split up. More capacity elsewhere doesn't help.
- Copies are behind by some amount. Agree how old each kind of data may be.
- Distance costs time. Keep writes, reads and checks close together where the rules allow.
- Every extra copy, store or read model adds cost and one more way to fail.

## Next steps

- [Module 2 · Application and distributed systems](#perf-m02)
- [Master index · Performance engineering](#perf-index)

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
