---
title: Interview bank · Tier 2, scaling and distributed edge cases
track: System Design
date: 2026-12-01
summary: Twenty-two scaling, storage and distributed-systems questions, from consistent hashing hotspots and resharding to fencing tokens, vector clocks and RPO vs RTO, each with a PulseStream answer, red flags and hard follow-ups.
---

## In short

This is part 2 of the System Design interview bank: **Q19–Q40**. Tier 1 asked "do you know the building blocks?" Tier 2 asks "do you know where they **break**?" Every question here has a well-known failure mode hiding inside it: the celebrity on one shard, the stale read after a write, the lock holder that froze for 30 seconds, the retry that multiplied traffic by 27. Interviewers love these because there's no memorised answer that survives the second follow-up.

> **Aha!** A senior answer names the mechanism. A staff answer names the mechanism, **then the way it fails**, then the fix, then the cost of the fix. Practise saying all four.

## How to use this bank

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Precision** | "Read-your-writes, per session" rather than "eventual consistency is fine". |
| **Mechanism under stress** | You can say what happens at the bad moment: during the failover, the GC pause, the hot key. |
| **Trade-offs with numbers** | "This adds one Redis round trip, about 1 ms, to every request" rather than "it's slower". |
| **Failure thinking** | You raise the edge case before the interviewer does. |
| **Azure mapping** | You can name the service and the setting: session tokens, user delegation SAS, failover groups. |

### The answer framework

Same five beats as Tier 1: **clarify → mechanism → trade-offs → failure modes → Azure mapping**. Timing and the full method are in [The 45-minute system design interview](#sd-interview-framework).

```mermaid
flowchart TB
  C["1 · Clarify<br/>Which data? What scale? What must never happen?"]
  M["2 · Mechanism<br/>How it works, step by step"]
  T["3 · Trade-offs<br/>Latency, cost, complexity, consistency"]
  F["4 · Failure modes<br/>Hot keys, lag, pauses, partitions"]
  A["5 · Azure mapping<br/>Service, setting, guardrail"]
  C --> M --> T --> F --> A
```

### Where this sits

| Part | Questions | Level |
|---|---|---|
| [Tier 1](#sd-interview-tier1) | Q1–Q18 | Core building blocks |
| **Tier 2 (this page)** | Q19–Q40 | Scaling, storage and distributed edge cases |
| [Tier 3](#sd-interview-tier3) | Q41–Q58 | Staff and principal architecture and failure scenarios |

> **Try this yourself:** pick any question, answer it, then answer each follow-up **without** reading the answer first. The follow-ups are where the interview is decided.

---

## Partitioning and hotspots

### Q19. How does consistent hashing work, and why do we need virtual nodes?

**Short answer:** Consistent hashing places both servers and keys on the same circular hash space (a ring); each key belongs to the next server clockwise. When a server joins or leaves, only the keys in its slice move, roughly 1/N of them, instead of almost all keys as with `hash(key) % N`. **Virtual nodes** give each physical server many positions on the ring, which evens out the load and lets bigger servers take bigger shares.

**Full answer:**

**Why plain modulo hashing fails.** With `server = hash(key) % N`, going from 10 to 11 cache servers changes the answer for about 90% of keys. Every one of those is a cache miss at the same moment: a self-inflicted stampede.

**The ring, in plain words:**
1. Hash each server's name to a number on a ring (say 0 to 2³² − 1).
2. To place a key, hash it to the same ring.
3. Walk clockwise from the key's position; the first server you meet owns it.
4. To replicate, keep walking and store copies on the next R − 1 **distinct** physical servers.
5. When a server leaves, only its keys move, to the next server clockwise. When one joins, it takes over a slice from its clockwise neighbour.

**Why virtual nodes.** With only a few points on the ring, slices are uneven: one server might own 40% of the ring by bad luck. Giving each server 100–200 virtual points spreads its ownership into many small slices, so load evens out, and a departing server's keys spread across **many** servers instead of dumping onto one neighbour. A server with twice the capacity gets twice the virtual nodes.

```mermaid
flowchart TB
  K["Key: profile of user 8812"] --> H["Hash to a position on the ring"]
  H --> W["Walk clockwise to the next virtual node"]
  W --> V["Virtual node C-17"]
  V --> P["Physical server C owns the key"]
  P --> REP["Replicas on the next two distinct servers"]
```

```csharp
// A minimal ring with virtual nodes (shape only)
public sealed class HashRing
{
    private readonly SortedList<uint, string> _ring = new();
    private readonly int _virtualNodes;

    public HashRing(IEnumerable<string> servers, int virtualNodes = 150)
    {
        _virtualNodes = virtualNodes;
        foreach (var s in servers) Add(s);
    }

    public void Add(string server)
    {
        for (int i = 0; i < _virtualNodes; i++)
            _ring[Hash($"{server}#{i}")] = server;
    }

    public string Owner(string key)
    {
        uint h = Hash(key);
        var keys = _ring.Keys;
        int lo = 0, hi = keys.Count - 1, idx = 0;   // first ring position >= h, else wrap to 0
        while (lo <= hi) { int mid = (lo + hi) / 2; if (keys[mid] >= h) { idx = mid; hi = mid - 1; } else lo = mid + 1; }
        if (lo == keys.Count) idx = 0;
        return _ring.Values[idx];
    }

    private static uint Hash(string s) =>
        BitConverter.ToUInt32(System.Security.Cryptography.MD5.HashData(System.Text.Encoding.UTF8.GetBytes(s)), 0);
}
```

**In real systems:** Dynamo-style databases and many client-side cache libraries use rings. **Redis Cluster** uses a close cousin: 16,384 fixed **hash slots**, assigned to nodes, moved slot by slot when you rebalance. **Cosmos DB** hashes the partition key into ranges owned by physical partitions and splits them automatically as you grow.

**What great candidates add:**
- Consistent hashing balances **keys**, not **traffic**. One hot key is still one hot key.
- Rebalancing still moves data; plan to throttle the migration so it doesn't starve live traffic.

**Red flags:**
- Thinking consistent hashing solves hotspots.
- Using `hash % N` for a cache cluster that scales up and down.

**Follow-up:** *Your consistent hashing ring works great, until one celebrity user accounts for 40% of traffic on a single shard. How do you fix the hotspot without resharding the whole cluster?*

**Answer:** First, separate reads from writes, because the fixes differ, and remember that no ring layout can split **one key**.
- **Hot reads** (2 million people opening Anushka's profile): put copies closer to readers. An in-process L1 cache on every app instance with a short TTL (even 1–5 seconds removes most traffic), edge caching for her public data, and **hot-key replication**: store the value under `anushka#0 … anushka#7` across different nodes and have readers pick a random suffix. Writes update all copies (or delete them all and let them refill).
- **Hot writes** (millions of likes on her video): **split the key**. A sharded counter keeps `likes:video123:0` to `:31` on different shards; each like increments a random sub-counter, and reads sum them (cached for a second). Or buffer increments in memory on each instance and flush aggregated deltas every second.
- **Isolate the tenant**: add a small **override directory** in front of the ring ("user anushka → dedicated shard celeb-1") and move only her data there. Everyone else stays put; no global reshard.
- **Detect it automatically**: sample per-key traffic (Redis's LFU-based hot-key reporting, or app-side counters) so the next celebrity is handled before an outage.
In Cosmos DB, the equivalent tools are a **synthetic or hierarchical partition key** (for example `creatorId` plus a bucket number) for her write-heavy containers, and an integrated or Redis cache in front of reads.

**Follow-up:** *You add a new cache node to the ring. What happens to traffic in the first minute, and how do you make it gentle?*

**Answer:** About 1/N of keys now map to the new node, which starts empty, so those reads miss and fall through to the database. Make it gentle: add nodes one at a time during quiet periods, give the new node a gradually increasing number of virtual nodes, or pre-warm it by copying its future keys before switching routing. Request coalescing on misses limits the database burst.

**Follow-up:** *What does a virtual node cost you?*

**Answer:** Memory and lookup time for the ring metadata (thousands of entries instead of tens, still tiny), and more complex replica placement, since the "next R nodes" must be distinct **physical** servers, ideally in different zones. Those costs are small compared with the balance you gain.

---

### Q20. A user posts something, refreshes, and it's gone. Explain replication lag and how you'd give read-your-writes consistency.

**Short answer:** The write went to the primary, but the read went to an asynchronous replica that hadn't caught up yet. Fix it by routing a user's reads of **their own recent writes** to the primary (or to a replica known to have caught up), using a session token or a "last write" marker, while everyone else keeps reading from replicas.

**Full answer:**

**What happened to Kunal (Chapter 4's crisis):** his comment was written to the primary at 12:00:00.000. The page refresh at 12:00:00.400 read from a replica that was 900 ms behind. The comment "disappeared" for under a second, but users don't measure in milliseconds; they post again, and now there are duplicates.

The same refresh with and without read-your-writes:

```mermaid
sequenceDiagram
  participant K as Kunal's app
  participant API as Comment API
  participant P as Primary
  participant R as Replica 900 ms behind
  K->>API: post a comment at 12.00.00.000
  API->>P: write
  P--)R: replicate, arrives about 900 ms later
  API-->>K: posted
  K->>API: refresh at 12.00.00.400
  alt no read-your-writes
    API->>R: read comments
    R-->>API: list without the new comment
    API-->>K: the comment has vanished
  else recent writer reads from the primary
    API->>P: read comments, Kunal wrote in the last 5 s
    P-->>API: list with the new comment
    API-->>K: the comment is there
  end
```

**The consistency guarantees you actually want here:**

| Guarantee | Plain meaning | Fixes |
|---|---|---|
| Read-your-writes | You always see your own writes | The disappearing comment |
| Monotonic reads | Once you've seen something, you never see an older state | Comment appears, then vanishes on the next refresh |
| Consistent prefix | You see writes in the order they happened | A reply showing before its parent |

**Techniques:**
1. **Read from the primary for your own data**: for N seconds after a user writes (longer than typical lag), route their reads of that data to the primary.
2. **Track a position**: after the write, store the commit position (log sequence number or timestamp) in the user's session. Read from any replica whose replay position is at least that far; otherwise use the primary.
3. **Sticky replica**: pin a user to one replica for monotonic reads.
4. **Let the database do it**: Cosmos DB's **session consistency** (the default) gives read-your-writes and monotonic reads within a session by passing a **session token**. The SDK handles it within one client; across processes you pass the token along.

```csharp
// Azure SQL: decide primary vs read-only replica per request (shape only)
public SqlConnection OpenFor(UserContext user)
{
    bool recentWriter = _cache.TryGetValue($"lastwrite:{user.Id}", out DateTimeOffset at)
                        && DateTimeOffset.UtcNow - at < TimeSpan.FromSeconds(5);
    var cs = recentWriter ? _primary : _primary + ";ApplicationIntent=ReadOnly";
    return new SqlConnection(cs);
}
```

**What great candidates add:**
- Read-your-writes is usually needed **per user**, not globally. Strong consistency for everyone is expensive overkill.
- Optimistic UI (showing the comment locally immediately) hides lag but doesn't fix it; the next device or refresh still needs the server-side guarantee.

**Red flags:**
- "Just make replication synchronous" with no mention of the latency and availability cost.
- "Users won't notice."

**Follow-up:** *Kunal posts from his phone and checks on his laptop. The session token lives on the phone. Now what?*

**Answer:** A per-device session can't help across devices. Store the "last write position" (or timestamp) **per user** in a shared fast store (Redis), and have any device's request check it. Or route all of that user's reads to the primary for a short window after any write. Cross-device read-your-writes is a per-user concern, so the marker must be per-user.

**Follow-up:** *Routing recent writers to the primary is overloading the primary. What next?*

**Answer:** Narrow the window (only the specific data they wrote, not their whole session), use position-based routing so caught-up replicas can serve them, and reduce lag itself (replica resources, avoiding long queries on replicas). If lag is routinely seconds, the replicas are undersized.

**Follow-up:** *One replica falls 10 minutes behind. What happens, and what should happen?*

**Answer:** Without guardrails, users routed there see very stale data and monotonic reads break when they bounce between replicas. With guardrails, health checks watch replica lag and pull a replica out of the read pool above a threshold (say 30 seconds), alerting the team. The read load shifts to the others, so make sure they can absorb it.

---

### Q21. How do you choose a good shard (partition) key?

**Short answer:** Pick a key with **high cardinality**, that spreads **both data and traffic** evenly, that keeps the data a common query needs **together**, and that **never changes**. Test it against your top queries and your worst-case tenant or user.

**Full answer:**

**The checklist:**

| Property | Why | PulseStream example |
|---|---|---|
| High cardinality | Many distinct values to spread over | `userId`, not `country` |
| Even traffic | Data balance isn't enough; traffic must balance too | Celebrities break `creatorId` for likes |
| Query locality | The main query should hit one shard | Comments by `postId`: one post's comments together |
| Immutable | Changing it means moving data | Never shard by `city` |
| Room to grow | A single key's data must stay under per-partition limits | A chat with years of messages |

**PulseStream's choices:**

| Data | Key | Why |
|---|---|---|
| User profiles | `userId` | Read by ID, evenly spread |
| Posts | `authorId` | "A creator's posts" stays on one shard; feeds are built separately |
| Comments | `postId` | Show a post's comments from one partition |
| Likes counters | `postId` plus bucket | Celebrities' posts would be hot otherwise |
| DMs | `conversationId` | A conversation's messages together, in order |
| Drop orders | `orderId` | Spreads writes during a Drop; per-user history via a secondary index |

**On Azure Cosmos DB:** the partition key decides everything: throughput is spread across physical partitions, each with its own throughput and storage limits, and each logical partition (one key value) has a storage limit (check the current numbers). **Hierarchical partition keys** (up to three levels, like `tenantId → userId → sessionId`) let a big tenant spread across physical partitions while queries scoped to the tenant stay efficient. **Synthetic keys** (`postId-bucket7`) are the manual version.

**What great candidates add:**
- Write down the **top five queries** first; the key should make the most frequent one single-partition.
- Monotonically increasing keys (timestamps, auto-increment IDs) under **range** partitioning send every new write to the last shard.

**Red flags:**
- Choosing a key by "what's the primary key" without checking the queries.
- Low-cardinality keys ("status", "region").

**Follow-up:** *You partitioned events by `createdDate` and today's partition is on fire. Why?*

**Answer:** All of today's writes go to one partition: a moving hotspot. Use a hash of a high-cardinality field (`userId`) as the key, keep the date as a field for filtering, or combine (`date + hash bucket`) so today's writes spread across N partitions.

**Follow-up:** *Multi-tenant SaaS: one tenant is 30% of all data. What key?*

**Answer:** `tenantId` alone makes that tenant one giant partition. Use hierarchical keys (`tenantId`, then `userId`) so the big tenant spreads across physical partitions while small tenants stay compact. Or give the whale a dedicated container or database (the "noisy tenant" pattern).

**Follow-up:** *You need to query posts by author **and** by hashtag. One key can't serve both. What do you do?*

**Answer:** Keep the primary store partitioned for the main access path (author), and maintain a **second copy** for the other path: a hashtag-partitioned read model updated from the change feed, or a search index. Accept eventual consistency between them. That's the standard pattern: one write model, several read models.

---

### Q22. How do you reshard a live database without downtime?

**Short answer:** Avoid it by design (start with many small **logical** shards mapped to fewer physical servers, so you move logical shards rather than re-hashing). When you must move data: copy a snapshot, stream ongoing changes, verify, then cut over shard by shard with a very short write pause or a fencing switch, keeping the old copy for rollback.

**Full answer:**

**Design so resharding is boring:**
- **Pre-split**: hash keys into, say, 4,096 logical shards from day one, and map them to 16 physical databases through a directory. Growing to 32 databases means moving whole logical shards, with no re-hashing.
- **Use a managed system that splits for you**: Cosmos DB splits physical partitions automatically; Redis Cluster moves hash slots between nodes while clients follow `MOVED`/`ASK` redirects.

**The online migration, step by step (for one logical shard):**
1. **Snapshot copy** the shard's data to the new database, throttled so live traffic isn't hurt.
2. **Stream changes** made since the snapshot (change data capture, the change feed, or an outbox) and apply them continuously.
3. **Verify**: row counts, checksums per key range, sample comparisons.
4. **Cut over**: briefly block writes for that shard (milliseconds to seconds), apply the final changes, flip the directory entry, unblock. Readers follow the directory.
5. **Watch and keep the old copy** read-only for a rollback window.
6. **Clean up** the old data after the window.

```mermaid
flowchart TB
  A["1 · Snapshot copy<br/>throttled"] --> B["2 · Stream changes<br/>CDC or change feed"]
  B --> C["3 · Verify<br/>counts and checksums"]
  C --> D["4 · Short write pause<br/>apply final changes"]
  D --> E["5 · Flip directory entry"]
  E --> F["6 · Keep old copy<br/>for rollback window"]
```

**Avoid dual writes from the application** (writing to both old and new databases in the request path): when one write succeeds and the other fails, the copies silently diverge. Stream from one source of truth instead.

**What great candidates add:**
- Move one small shard first as a rehearsal, and automate the procedure.
- Fencing: during cut-over, the old location must reject writes, or a delayed writer can land data in the wrong place.

**Red flags:**
- "Take the site down for the weekend."
- App-level dual writes with no reconciliation.

**Follow-up:** *What happens to writes that arrive during the copy?*

**Answer:** They go to the old location as usual, and the change stream carries them to the new one. At cut-over, you pause writes just long enough for the stream to drain to zero lag, flip routing, and resume. The pause is the only "downtime", and it's per shard, not global.

**Follow-up:** *The new shard has a bug after cut-over. How do you roll back?*

**Answer:** Flip the directory back. That only works if you kept the old copy **and** streamed writes made on the new location back to it (reverse replication) during the rollback window. Otherwise rolling back loses those writes. Decide before starting which you'll do.

**Follow-up:** *How do you keep the migration from hurting production?*

**Answer:** Throttle the copy (rows per second, or pause when the source's CPU or replica lag crosses a threshold), run the heavy copy off-peak, read the snapshot from a replica, and watch the live latency SLO, stopping automatically if it degrades.

---

## Storage internals

### Q23. Compare B-trees and LSM-trees. When does each win?

**Short answer:** **B-trees** keep data in sorted, fixed-size pages and update them in place (with a write-ahead log for safety): reads are fast and predictable, writes cost random page updates. **LSM-trees** buffer writes in memory, flush them as sorted immutable files and merge them in the background (compaction): writes are fast and sequential, reads may check several files, and compaction uses background I/O. B-trees suit read-heavy transactional data; LSM-trees suit write-heavy streams.

**Full answer:**

**B-tree, step by step (a write):**
1. Append the change to the **write-ahead log** (WAL), so it survives a crash.
2. Find the right leaf page by walking from the root (a few page reads).
3. Change the page in memory; if it's full, split it and update the parent.
4. Flush dirty pages to disk later.

**LSM-tree, step by step (a write):**
1. Append to the WAL.
2. Insert into an in-memory sorted table (the **memtable**).
3. When the memtable is full, write it out as a sorted, immutable file (an **SSTable**).
4. In the background, **compact**: merge SSTables, dropping overwritten and deleted values.

**A read on an LSM-tree** checks the memtable, then SSTables from newest to oldest, skipping files that can't contain the key thanks to **Bloom filters** ([Q24](#sd-interview-tier2)) and key-range metadata.

Both LSM paths side by side:

```mermaid
flowchart LR
  subgraph WP["Write path"]
    w1["Write"] --> wal["Append to the WAL"]
    wal --> mem["Memtable<br/>sorted, in memory"]
    mem -->|"when full"| sst["New SSTable<br/>sorted, immutable"]
    sst -->|"in the background"| comp["Compaction<br/>merge, drop old versions"]
  end
  subgraph RP["Read path"]
    r1["Read a key"] --> rm["Check the memtable"]
    rm -->|"not there"| bf{"Bloom filter: might<br/>this SSTable have it?"}
    bf -->|"no, skip the file"| nxt["Next older SSTable"]
    nxt --> bf
    bf -->|"maybe"| rd["Read the SSTable"]
  end
```

| | B-tree | LSM-tree |
|---|---|---|
| Write cost | Random page writes, page splits | Sequential appends, later compaction |
| Read cost | One path from root to leaf | Memtable plus possibly several files |
| Write amplification | Moderate | Can be high (data rewritten by compaction) |
| Space amplification | Fragmentation | Old versions until compaction |
| Latency profile | Steady | Occasional spikes during heavy compaction |
| Typical engines | SQL Server and Azure SQL, PostgreSQL, MySQL InnoDB | RocksDB, LevelDB, Cassandra, HBase |

**PulseStream:** Drop orders and payments (read-modify-write, transactions) sit happily on Azure SQL's B-trees. The firehose of view and like events, billions per day and rarely updated, is a classic LSM-friendly workload (a wide-column store or an analytics store).

**What great candidates add:**
- Compaction strategy matters: **size-tiered** favours write speed; **leveled** favours read speed and space.
- Both rely on a WAL for durability; the WAL is also what replication often ships.

**Red flags:**
- "LSM is faster" without saying "for writes" and naming the read and compaction cost.

**Follow-up:** *Why does an LSM-based store show periodic p99 latency spikes?*

**Answer:** Compaction competes for disk and CPU with foreground reads and writes; if writes outpace compaction, files pile up, reads check more files, and the engine may slow writes on purpose (write stalls). Fixes: throttle compaction, provision more I/O headroom, tune the compaction strategy, and keep an eye on "pending compaction bytes".

**Follow-up:** *What is write amplification and why does it matter on SSDs?*

**Answer:** It's the ratio of bytes physically written to bytes the application wrote. Compaction rewrites data several times; B-trees rewrite whole pages for small changes. On SSDs, extra writes consume drive endurance and I/O bandwidth that foreground traffic needs. It's a cost you budget for.

**Follow-up:** *Where does the write-ahead log fit in recovery?*

**Answer:** On restart, the engine replays the WAL from the last checkpoint to rebuild any changes that were acknowledged but not yet written to the main structures. That's why a write can be acknowledged after the WAL append, before the data pages or SSTables are updated.

---

### Q24. What is a Bloom filter, and where would you use one?

**Short answer:** A Bloom filter is a compact bit array plus a few hash functions that answers "is this item **possibly** in the set?" It can say "definitely not" or "maybe yes": no false negatives, some false positives. It saves expensive lookups for things that aren't there.

**Full answer:**

**How it works:**
1. Start with m bits, all zero, and k hash functions.
2. **Add** an item: hash it k ways and set those k bits to 1.
3. **Check** an item: hash it k ways. If **any** of those bits is 0, it's definitely not in the set. If all are 1, it **might** be (or those bits were set by other items).

**Sizing rule of thumb:** about **10 bits per item** with 7 hash functions gives roughly a **1%** false-positive rate. 100 million items × 10 bits ≈ 125 MB. The standard formula for the false-positive rate is approximately (1 − e^(−k·n/m))^k for n items.

**Uses at PulseStream:**

| Use | What the filter holds | What it saves |
|---|---|---|
| Cache penetration protection | All valid video IDs | Database lookups for made-up IDs from bots |
| Inside LSM storage | Keys in each SSTable | Reading files that don't contain the key |
| "Already shown" in the feed | Videos a user has seen recently | Re-showing the same video |
| Username availability | Taken usernames | A database query for most "is it free?" checks |

```csharp
// Minimal Bloom filter (shape only)
public sealed class BloomFilter(int bits, int hashes)
{
    private readonly System.Collections.BitArray _bits = new(bits);

    public void Add(string item) { foreach (var i in Positions(item)) _bits[i] = true; }
    public bool MightContain(string item) => Positions(item).All(i => _bits[i]);

    private IEnumerable<int> Positions(string item)
    {
        // Double hashing: h1 + i*h2 gives k positions from two hashes
        var bytes = System.Text.Encoding.UTF8.GetBytes(item);
        uint h1 = (uint)System.IO.Hashing.XxHash32.HashToUInt32(bytes, 1);
        uint h2 = (uint)System.IO.Hashing.XxHash32.HashToUInt32(bytes, 2);
        for (int i = 0; i < hashes; i++) yield return (int)((h1 + (uint)i * h2) % (uint)bits);
    }
}
```

**On Azure:** you can keep a filter in each app instance (rebuilt from a snapshot), or use Redis's Bloom filter commands where the module is available in your Azure Managed Redis configuration (check current module support).

**What great candidates add:**
- Standard Bloom filters can't delete items; **counting Bloom filters** or **cuckoo filters** can.
- Overfilling a filter destroys it: past its planned size, the false-positive rate climbs fast. Scalable variants add layers as it grows.

**Red flags:**
- Thinking a Bloom filter can confirm membership.

**Follow-up:** *The filter says "maybe yes" but the item isn't there. What's the consequence?*

**Answer:** You do the expensive lookup you were trying to avoid, and find nothing. That's fine: a false positive costs one wasted lookup. A false **negative** would be a correctness bug, which is why the "no false negatives" property is the one that matters.

**Follow-up:** *Videos get deleted. How do you remove them from the filter?*

**Answer:** You can't from a plain Bloom filter. Options: a counting Bloom filter or cuckoo filter (supports deletion at more memory), or periodic rebuilds from the source of truth (nightly), accepting that deleted IDs pass the filter until then (they'll just miss in the cache and database).

**Follow-up:** *You sized the filter for 100 million videos and now there are 400 million. What happens?*

**Answer:** The false-positive rate rises sharply, so the filter stops filtering. Rebuild with a bigger size (planning for growth), or use a scalable Bloom filter that adds new layers with tighter error targets as it fills. Alert on estimated fill ratio.

---

## Caching under pressure

### Q25. Explain cache stampede, cache penetration and cache avalanche, and how you prevent each.

**Short answer:** A **stampede** is many requests missing the same hot key at once and all hitting the database. **Penetration** is requests for keys that don't exist anywhere, so the cache never helps. An **avalanche** is many keys expiring together (or the whole cache failing), dumping all traffic on the database. Fixes: single-flight loading and early refresh for stampedes; negative caching and Bloom filters for penetration; TTL jitter, layered caches and highly available Redis for avalanches.

**Full answer:**

| Problem | PulseStream trigger | Fixes |
|---|---|---|
| **Stampede** (thundering herd) | Anushka posts; her profile key expires; 200,000 requests miss in one second | Single-flight per key; probabilistic early refresh; serve stale while refreshing; never-expire plus background refresh for the hottest keys |
| **Penetration** | Bots request `video/999999999` for IDs that don't exist | Cache "not found" with a short TTL; Bloom filter of valid IDs; validate ID format; rate-limit |
| **Avalanche** | Midnight warm-up job set every key's TTL to exactly 24 hours; at midnight they all expire. Or Redis fails over empty | Random TTL jitter; multi-level cache (in-process L1); replicas and zone redundancy; gradual warm-up; circuit breaker on database fall-through |

**Single-flight, in plain words:**
1. On a miss, try to become the **loader** for that key (an in-process lock per key, or a short Redis lock across instances).
2. The loader reads the database and fills the cache.
3. Everyone else waits briefly for the loader's result, or gets the stale value if you kept one.

Single-flight on one app instance:

```mermaid
sequenceDiagram
  participant A as First request
  participant B as Other requests on this instance
  participant I as App instance
  participant C as Redis
  participant D as Database
  A->>I: get Anushka's profile
  I->>C: read the key
  C-->>I: miss, it just expired
  I->>I: the first request becomes the loader
  B->>I: same key
  Note over B,I: They wait for the loader, or get the stale copy
  I->>D: one database read
  D-->>I: profile
  I->>C: fill the cache
  I-->>A: profile
  I-->>B: the same profile
```

In .NET, `HybridCache` coalesces concurrent loads for the same key within an instance out of the box. Across 300 instances that means at most ~300 database loads, not 200,000, which is usually enough.

**Probabilistic early refresh** ("XFetch"): each read near expiry has a small, rising chance of refreshing early, so one lucky request refreshes before the crowd arrives.

**What great candidates add:**
- Keep a stale copy (a second, longer TTL) to serve during refresh.
- Monitor database "fall-through" rate as a first-class metric.

**Red flags:**
- Only knowing one of the three.
- "Increase the TTL" as the fix for everything.

**Follow-up:** *Single-flight with a distributed Redis lock adds a round trip to every miss. Is it worth it?*

**Answer:** Often not. Per-instance coalescing already cuts load from "every request" to "one per instance". Use a distributed lock only for the very hottest, most expensive keys, or where even 300 parallel loads would hurt (a slow aggregation). Measure the fall-through rate first.

**Follow-up:** *Two million requests per second for one key. Redis itself becomes the bottleneck. Now what?*

**Answer:** One key lives on one Redis shard, so it can saturate that node. Add an in-process L1 cache on every app instance (even a 1-second TTL collapses millions of reads into a few per instance per second), replicate the hot key under several suffixes across shards ([Q19](#sd-interview-tier2)), and serve public data from the edge.

**Follow-up:** *Negative caching cached "video not found", then the creator published it a second later. Now it's invisible. Fix?*

**Answer:** Keep negative-cache TTLs short (seconds), and **delete** the negative entry when the item is created (the publish path deletes `video:{id}` from the cache). Also avoid negative-caching IDs that are "reserved but not yet published" by checking that state explicitly.

---

### Q26. How do you keep a cache consistent with the database?

**Short answer:** You can't make them perfectly consistent cheaply; you bound the staleness. The default is **write to the database, then delete the cache key**, with a TTL as a safety net. For stronger guarantees, add versioning, delayed double deletes, or change-data-capture-driven invalidation, and don't cache data that must never be stale.

**Full answer:**

**The classic race with cache-aside:**

```mermaid
sequenceDiagram
  participant R as Reader
  participant C as Cache
  participant D as Database
  participant W as Writer
  R->>C: Get bio, miss
  R->>D: Read bio, gets OLD
  W->>D: Write NEW bio
  W->>C: Delete bio key
  R->>C: Set bio = OLD
  Note over C: Cache now holds OLD until TTL
```

The reader was slow; it read the old value, then wrote it into the cache **after** the writer's delete.

**Options, from cheap to strong:**

| Technique | How it works | Cost |
|---|---|---|
| TTL only | Staleness bounded by TTL | Simplest; stale up to TTL |
| Write DB, then delete key | Next reader loads fresh | Race above still possible |
| Delayed double delete | Delete, then delete again after ~1 s | Closes most race windows |
| Versioned values | Store a version; only set if newer (compare-and-set) | Needs version on every row |
| CDC-driven invalidation | Database change feed deletes or updates keys | Extra pipeline; reliable and decoupled |
| Leases | Cache hands out a token on miss; a set is rejected if the key was invalidated since | Needs cache support (the Facebook memcache approach) |
| Write-through | Cache updated with the database in one path | Write latency; partial failure handling |

**Why delete rather than update?** Two concurrent writers updating the cache can apply in the wrong order and leave the older value. Deleting is idempotent and order-safe; the next read loads the truth.

**At PulseStream:** profile and post caches use "write, then delete" plus a **Cosmos DB change feed** processor that deletes affected keys (catching writes from any service), plus 10-minute TTLs as the backstop.

**What great candidates add:**
- Decide per data type how stale is acceptable; that decides the technique.
- Invalidation messages can be lost, so TTL is not optional.

**Red flags:**
- "Update the cache and the database in a transaction" (they're different systems).

**Follow-up:** *Your invalidation events sometimes get lost. What protects you?*

**Answer:** TTL caps how long a stale value lives. A change feed (rather than ad hoc messages) is replayable from a checkpoint, so a crashed processor catches up instead of losing events. And alerting on processor lag tells you when invalidation is falling behind.

**Follow-up:** *Caches exist in three regions. How do you invalidate?*

**Answer:** Each region's cache needs the invalidation. Drive it from the replicated database's change feed **in each region** (each region processes its own feed), so invalidations follow data replication naturally. Accept per-region staleness equal to replication lag plus processing time.

**Follow-up:** *A product owner wants the cache to be "always correct". What do you say?*

**Answer:** Then that data shouldn't be served from a cache, or must be read-through with version checks against the source on every read, which removes most of the benefit. Ask what "correct" protects: if it's money or permissions, read from the source. If it's display data, agree on a staleness bound (for example, 5 seconds).

---

## Consistency and quorums

### Q27. Walk me through consistency models and how quorums (R + W > N) work.

**Short answer:** Consistency models range from **linearizable** (it behaves like one copy) through **sequential**, **causal**, **read-your-writes**, **monotonic reads** and **consistent prefix** to **eventual** (copies converge some time later). In replicated stores with N copies, a write waits for W acknowledgements and a read asks R replicas; if R + W > N, every read set overlaps every write set, so a read can see the latest acknowledged write.

**Full answer:**

**The spectrum, strongest first:**

| Model | Promise | PulseStream example where it's needed |
|---|---|---|
| Linearizable | Every read sees the latest completed write, in real-time order | Drop stock: only 1,000 pairs exist |
| Sequential | Everyone sees the same order, not necessarily real time | Moderation decisions log |
| Causal | Cause before effect for everyone | A reply never appears before the comment it replies to |
| Read-your-writes | You see your own writes | Kunal's new comment |
| Monotonic reads | No going back in time | Like counts don't jump backwards on refresh |
| Consistent prefix | Writes seen in order, maybe late | Chat messages in order |
| Eventual | Converges eventually | View counts |

**Cosmos DB's five levels** map onto this: **strong** (linearizable), **bounded staleness** (stale by at most K versions or T time), **session** (read-your-writes and monotonic within a session, the default), **consistent prefix** and **eventual**.

**Quorums, in plain words.** With N = 3 replicas:
- W = 2, R = 2: any read of 2 replicas overlaps any write's 2 replicas in at least one node, so the read sees the newest version (choosing the highest version number).
- W = 1, R = 1: fast, but a read may hit the replica that didn't get the write.
- W = 3, R = 1: reads fast and fresh; writes fail if any replica is down.

```text
N = 3, W = 2, R = 2   →   R + W = 4 > 3   overlap guaranteed
Write lands on: A, B        Read asks: B, C   → B has the new version
```

The same overlap, drawn:

```mermaid
flowchart LR
  w["Write v2<br/>W = 2"] --> A["Replica A<br/>v2"]
  w --> B["Replica B<br/>v2"]
  C["Replica C<br/>still v1"]
  r["Read<br/>R = 2"] --> B
  r --> C
  B -->|"highest version wins"| res["The reader sees v2"]
```

**What great candidates add:**
- Quorum overlap alone doesn't give linearizability: with concurrent writes, "sloppy quorums" during failures, or partially failed writes, readers can still disagree. Read repair and anti-entropy fix replicas over time.
- Choosing W and R is a dial between write latency, read latency and availability.

**Red flags:**
- Treating "eventual consistency" as one thing, with no idea of the useful guarantees in between.

**Follow-up:** *R + W > N, yet a client read stale data. How?*

**Answer:** Several ways: a **sloppy quorum** accepted the write on fallback nodes outside the usual N during a failure (hinted handoff), so the overlap guarantee didn't hold; a write failed after reaching some replicas, leaving partial state; concurrent writes resolved by last-writer-wins with skewed clocks discarded the newer write; or the read used a replica set that changed during membership changes.

**Follow-up:** *Pick N, R and W for like counts and for Drop stock.*

**Answer:** Like counts: N = 3, W = 1, R = 1 (or a counter service with eventual merges); fast and cheap, slightly stale is fine. Drop stock: don't use eventual quorums at all; use a single-leader, strongly consistent store (an Azure SQL row with an atomic conditional decrement, or Cosmos DB with strong consistency in a single write region) so two buyers can't both get the last pair.

**Follow-up:** *Why is causal consistency useful, concretely?*

**Answer:** It's the cheapest model that keeps conversations sane: a reply never shows up before its parent comment, and "Kunal unfollowed, then posted" is never seen in the reverse order by others. It's achievable without global coordination by tracking dependencies (for example with version vectors).

---

### Q28. Explain PACELC and how it changes design decisions.

**Short answer:** PACELC says: if there's a **P**artition, choose **A**vailability or **C**onsistency; **E**lse (normal operation), choose **L**atency or **C**onsistency. It matters because partitions are rare but the latency cost of strong consistency is paid on **every request**.

**Full answer:**

**The everyday trade-off.** Strong consistency across regions means a write must be acknowledged by replicas far away before it's confirmed. If the round trip from Central India to West Europe is on the order of 100+ ms, every strongly consistent write pays that, partition or not. Weaker consistency confirms locally in a few milliseconds and replicates in the background.

**Typical classifications:**

| System style | During partition | Normal operation |
|---|---|---|
| Dynamo-style stores (eventual) | Available | Low latency |
| Single-leader SQL with sync replicas | Consistent | Consistent, pays latency |
| Cosmos DB | Depends on chosen level | Depends on chosen level |
| Spanner-style globally consistent DBs | Consistent | Consistent, pays a small commit wait |

**PulseStream decisions:**
- **Profiles, posts, feeds**: PA/EL. Session consistency, multi-region, fast local reads.
- **Drop inventory and payments**: PC/EC. One authoritative write region per Drop, strongly consistent, and we accept the latency for the few hundred thousand checkout writes.
- **Creator earnings dashboard**: bounded staleness, a middle ground: "never more than 30 seconds behind".

**What great candidates add:**
- You can put the **leader near the users** for each partition (EU Drops led from an EU region) to cut the latency cost of strong consistency.
- PACELC is applied **per data type**, not per company.

**Red flags:**
- Only talking about the partition case.

**Follow-up:** *Can you have strong consistency and low latency globally?*

**Answer:** Not both at once for writes coordinated across distant regions; physics sets the floor. You can reduce the pain: keep each item's authoritative copy in the region nearest its users, use strongly consistent reads only where needed, and serve everything else from local, weaker replicas. Systems that offer global strong consistency still pay coordination latency on writes.

**Follow-up:** *Explain this trade-off to a product manager in one sentence.*

**Answer:** "We can make every screen 100% up to date everywhere instantly, but every tap would be noticeably slower; or we can make it fast and let a like count be a second behind, and we'll only pay the slow-but-exact price for buying limited stock."

**Follow-up:** *When is bounded staleness better than session or strong?*

**Answer:** When many readers in other regions need a **guaranteed** freshness bound but not real-time exactness: dashboards, leaderboards, read-heavy global data with an SLA like "never more than 5 seconds old". It costs more than session but much less latency than strong across regions.

---

## Traffic shaping and fault tolerance

### Q29. Compare token bucket, leaky bucket, fixed window and sliding window rate limiting.

**Short answer:** **Fixed window** counts per clock window: simple, but allows double bursts at window edges. **Sliding window log** stores each request's timestamp: exact but memory-hungry. **Sliding window counter** blends the current and previous windows: accurate enough and cheap. **Token bucket** refills tokens steadily and allows bursts up to the bucket size. **Leaky bucket** queues requests and drains them at a constant rate, smoothing bursts.

**Full answer:**

| Algorithm | Memory per key | Bursts | Accuracy | Best for |
|---|---|---|---|---|
| Fixed window | One counter | Up to 2x at the boundary | Rough | Simple quotas (per day) |
| Sliding window log | One timestamp per request | No boundary burst | Exact | Low-volume, strict limits |
| Sliding window counter | Two counters | Small | Approximate, good | General API limits |
| Token bucket | Tokens plus last refill time | Yes, up to bucket size | Good | APIs that allow short bursts |
| Leaky bucket | A queue | Smoothed out | Good | Protecting a fixed-rate downstream |

**The fixed window boundary problem.** Limit: 100 per minute. A client sends 100 at 12:00:59 and 100 at 12:01:00. Both windows say "fine", but the server took 200 in two seconds.

**Sliding window counter, in plain words:**
1. Keep counts for the current minute and the previous minute.
2. Estimate the last 60 seconds as: current count + previous count × (fraction of the previous window still inside the last 60 seconds).
3. Allow if the estimate is under the limit.

**Token bucket, in plain words:**
1. Each key has a bucket holding up to B tokens, refilled at r tokens per second.
2. On a request, add tokens for the time elapsed since the last refill (capped at B).
3. If at least one token is available, take it and allow; otherwise reject with 429.

**What great candidates add:**
- **Cost-weighted** limits: a search request might cost 5 tokens and a profile read 1.
- Combine limits: per second (burst) and per day (quota).

**Red flags:**
- Not knowing the fixed-window boundary issue.

**Follow-up:** *Which algorithm for the Drop checkout endpoint?*

**Answer:** A token bucket per user with a **small** bucket (no bursts worth exploiting), plus a global **concurrency** limit or leaky bucket in front of the inventory service so it only ever sees a rate it can handle. Bots get rejected per user; the inventory service gets a smooth, safe flow.

**Follow-up:** *The mobile app syncs 50 requests at once on launch and gets 429s. Fix?*

**Answer:** That's a legitimate burst. Use a token bucket with a bucket size that covers the launch burst and a modest refill rate, or better, give the app a single batched sync endpoint. Limits should shape abuse, not punish normal client behaviour.

**Follow-up:** *How do you limit by cost instead of count?*

**Answer:** Assign a token cost per endpoint (or compute it: per result returned, per KB, per model token for AI endpoints) and subtract that cost from the bucket. API Management and custom limiters can both do weighted counts; the response headers should tell clients their remaining budget.

---

### Q30. How do you build a distributed rate limiter with Redis?

**Short answer:** Keep each key's counter (or bucket state) in Redis and update it **atomically** with a Lua script, so every app instance shares one view of the limit. Use hash tags so a key's data lands on one cluster slot, set TTLs so idle keys disappear, decide in advance whether to fail open or closed, and add local token caching when the Redis round trip becomes the bottleneck.

**Full answer:**

**Why Redis:** in-memory, single-threaded per shard (so scripts are atomic), sub-millisecond operations, and TTLs to clean up.

**A token bucket in one atomic script:**

```lua
-- KEYS[1] = bucket key, ARGV: capacity, refill_per_sec, now_ms, cost
local b = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local cap, rate, now, cost = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3]), tonumber(ARGV[4])
local tokens = tonumber(b[1]) or cap
local ts = tonumber(b[2]) or now
tokens = math.min(cap, tokens + (now - ts) / 1000 * rate)
local allowed = 0
if tokens >= cost then tokens = tokens - cost; allowed = 1 end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', now)
redis.call('PEXPIRE', KEYS[1], math.ceil(cap / rate * 1000) + 1000)
return { allowed, math.floor(tokens) }
```

```csharp
// Calling it from .NET (shape only — check names against the package version you install)
var result = (RedisResult[])await _redis.ScriptEvaluateAsync(TokenBucketLua,
    keys: [new RedisKey($"rl:{{{userId}}}:checkout")],      // {userId} hash tag → one cluster slot
    values: [20, 10, DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), 1]);
bool allowed = (int)result![0] == 1;
```

**Design decisions:**

| Decision | Choice at PulseStream |
|---|---|
| Time source | Pass the app's time, or use Redis `TIME` inside the script to avoid client clock skew |
| Key layout | `rl:{userId}:{endpoint}` with a hash tag so multi-key scripts stay on one slot |
| Failure | Fail open with a strict local in-process limit, except Drop checkout (fail closed) |
| Multi-region | Per-region limits sized to each region's share, rather than one global counter across oceans |
| Gateway option | API Management `rate-limit-by-key` and `quota-by-key` for partner APIs (check how counters are shared across units and regions for your tier) |

**What great candidates add:**
- Redis adds a round trip (~1 ms) to every limited request; at very high rates, **lease tokens locally**: each instance takes a batch of 100 tokens from Redis and spends them locally.
- One very busy API key becomes a hot key in Redis; shard its bucket across sub-keys.

**Red flags:**
- Read-then-write from the app without atomicity (two instances both see "1 left" and both allow).

**Follow-up:** *At 500,000 requests per second, the extra Redis round trip is too expensive. What do you do?*

**Answer:** Hybrid limiting: each instance holds a local token bucket, refilled in batches from the global Redis budget every few hundred milliseconds. Most decisions are local and free; Redis is touched a few times per second per instance. You trade a little accuracy (a burst can overshoot by up to one batch per instance) for a big latency and load win.

**Follow-up:** *Ishaan wants one global limit of 1,000 Drop checkouts per second across three regions. How?*

**Answer:** A truly global counter across regions adds cross-region latency to every checkout. Instead, allocate the budget per region (say 500/300/200 by expected traffic), rebalance allocations every few seconds from a coordinator based on actual demand, and enforce locally. Strict global exactness isn't worth 100+ ms on every request; the inventory system remains the true guard against overselling.

**Follow-up:** *The Redis node holding a popular partner's key is at 100% CPU. Why and what now?*

**Answer:** All of that partner's requests hit one key on one shard. Split the bucket into N sub-buckets (`partner:{id}:0..7`), each with capacity/N, and pick one at random per request. Or use local leasing so that partner's traffic doesn't hit Redis on every call.

---

### Q31. How should retries work, and how do retries cause outages?

**Short answer:** Retry only **transient** failures of **idempotent** operations, with **exponential backoff plus jitter**, a small maximum number of attempts and an overall time budget. Retries cause outages by multiplying load on a struggling dependency (a retry storm), especially when several layers each retry, so cap them with retry budgets, retry at one layer only, and let overloaded services shed load.

**Full answer:**

**What to retry:**

| Retry | Don't retry |
|---|---|
| Timeouts, connection resets | 400 Bad Request, validation errors |
| 429 (after `Retry-After`) | 401 / 403 |
| 503, 502, some 500s | 404 (usually) |
| Throttling exceptions | Non-idempotent operations without an idempotency key |

**Backoff with "full jitter":**
```text
delay = random(0, min(cap, base × 2^attempt))
attempt 1: 0–200 ms, attempt 2: 0–400 ms, attempt 3: 0–800 ms (cap at, say, 5 s)
```
The randomness stops thousands of clients from retrying in lockstep.

**How retries amplify.** A request passes through gateway → feed service → profile service → database. If each layer retries 3 times, a database blip can turn one user request into 3 × 3 × 3 = **27** database calls, exactly when the database is weakest.

How one request becomes 27 database calls:

```mermaid
flowchart LR
  u["1 user request"] --> g["Gateway<br/>up to 3 tries"]
  g -->|"3 calls"| f["Feed service<br/>3 tries each"]
  f -->|"9 calls"| p["Profile service<br/>3 tries each"]
  p -->|"27 calls"| d[("Database<br/>having a blip")]
```

**Guards:**
1. **Retry at one layer**: usually the caller closest to the failing dependency.
2. **Retry budgets**: retries may not exceed, say, 10% of normal requests over a window.
3. **Deadline propagation**: pass the remaining time budget down; don't retry if there isn't time to finish.
4. **Server-side load shedding**: an overloaded service returns 503 quickly instead of timing out slowly.

```csharp
// .NET standard resilience handler (shape only — check names against the package version you install)
builder.Services.AddHttpClient<ProfileClient>()
    .AddStandardResilienceHandler(o =>
    {
        o.Retry.MaxRetryAttempts = 2;
        o.Retry.BackoffType = DelayBackoffType.Exponential;
        o.Retry.UseJitter = true;
        o.AttemptTimeout.Timeout = TimeSpan.FromMilliseconds(800);
        o.TotalRequestTimeout.Timeout = TimeSpan.FromSeconds(3);
    });
```

**What great candidates add:**
- Timeouts must be shorter than the caller's timeout, or retries happen after the user has already given up.
- Hedged requests (send a second request after the p95 latency, take the first answer) are a cousin of retries for tail latency, with the same amplification risk.

**Red flags:**
- Retrying non-idempotent payment calls without idempotency keys.
- Retries with fixed delays and no jitter.

**Follow-up:** *Can you retry a payment request?*

**Answer:** Only with an **idempotency key**: the client generates a unique key per payment attempt and sends it with every retry; the payment service stores the result against the key and returns the same result for duplicates instead of charging again. Without that, a timeout leaves you not knowing whether the charge happened, and retrying can double-charge. See [Idempotency, retries and sagas](#services-resilience).

**Follow-up:** *The database recovers after a 2-minute outage and immediately falls over again. Why?*

**Answer:** Every client and queue retried at once when it came back: a synchronised retry storm plus a backlog. Jitter spreads the retries; capped backoff stops clients hammering; and the recovering service should ramp up admission (shed a portion of load at first) while circuit breakers on callers let traffic back gradually in their half-open state.

**Follow-up:** *Three services each have retries configured. Which one should keep them?*

**Answer:** Generally the one directly calling the unreliable dependency, where it knows whether an error is transient. Upstream services should **not** retry the same failure again; they should fail fast and pass an error (or a degraded response) upward. Make it a platform default so teams don't stack retries by accident.

---

### Q32. Explain circuit breakers and bulkheads.

**Short answer:** A **circuit breaker** watches calls to a dependency and, when failures cross a threshold, "opens" to fail fast for a while instead of waiting on a broken service, then lets a few trial calls through to test recovery. A **bulkhead** isolates resources (connection pools, threads, instances) per dependency or workload, so one slow dependency can't consume everything.

**Full answer:**

**Circuit breaker states:**

```mermaid
flowchart TB
  CL["Closed<br/>calls flow, failures counted"] -->|"failure rate over threshold"| OP["Open<br/>fail fast, no calls"]
  OP -->|"after break duration"| HO["Half-open<br/>a few trial calls"]
  HO -->|"trials succeed"| CL
  HO -->|"trials fail"| OP
```

**Typical settings:** open when more than 50% of at least 20 calls in a 30-second window fail; stay open 15 seconds; then half-open.

**Why it helps:** in Chapter 8's crisis, the payments provider slowed to 30-second responses. Without a breaker, every checkout thread waited 30 seconds, the thread pool and connection pool filled, and the whole API (including browsing, which doesn't need payments) went down. With a breaker, checkouts fail fast with "payments are busy, try again shortly", and everything else stays healthy.

**Bulkheads, in plain words:** a ship's hull is split into compartments so one leak doesn't sink the ship. In software:
- Separate **connection pools** (or `HttpClient` concurrency limits) per dependency.
- Separate **instances** or **node pools** for critical and non-critical work (checkout vs recommendations).
- Separate **queues** per priority.

| Pattern | Protects against | Failure mode if missing |
|---|---|---|
| Timeout | Slow calls | Threads tied up forever |
| Circuit breaker | Repeated calls to a broken dependency | Wasted time, cascading failure |
| Bulkhead | One dependency hogging shared resources | One slow service takes down everything |
| Load shedding | More work than capacity | Everything gets slow instead of some requests failing fast |

**What great candidates add:**
- A breaker needs a **fallback decision**: cached data, a degraded response, a queued action, or a clear error.
- Breakers are per dependency (and sometimes per endpoint), not one global switch.

**Red flags:**
- Circuit breaker with no timeouts (a breaker can't count failures that never return).

**Follow-up:** *The breaker keeps flapping open and closed every few seconds. What's wrong?*

**Answer:** Thresholds too sensitive for the traffic level (a few failures in a small sample trip it), a half-open phase that sends too much traffic at a still-sick dependency, or a dependency that fails intermittently. Use a minimum throughput before evaluating, longer sampling windows, fewer half-open trial calls, and fix the dependency's underlying instability.

**Follow-up:** *Should each instance have its own breaker, or should they share state?*

**Answer:** Per-instance breakers are the norm: simple, no shared dependency, and each instance's view reflects its own network path. Shared state adds a dependency and latency. With hundreds of instances, the dependency still sees reduced load quickly because each instance trips on its own failures.

**Follow-up:** *What's the fallback for the payments breaker?*

**Answer:** There's no safe fake payment. Fail fast with a clear message and keep the cart reserved for a short time, or, for Drops, accept the order into a queue as "payment pending" if the business agrees, and process it when payments recover, notifying the user. The breaker's job is to protect the rest of the system and give users a fast, honest answer.

---

## Coordination, IDs and time

### Q33. How would you generate unique IDs at scale? Compare auto-increment, UUIDs, Snowflake and UUIDv7.

**Short answer:** Database auto-increment is simple but needs one coordinator and leaks counts. Random UUIDs (v4) need no coordination but are 128-bit and random, which hurts index locality. **Snowflake** IDs pack a timestamp, a machine ID and a sequence into 64 bits: compact and time-sortable, but you must assign machine IDs and handle clock problems. **UUIDv7** puts a millisecond timestamp in front of random bits: time-sortable, no coordination, standard, 128-bit.

**Full answer:**

| Scheme | Size | Sortable by time | Coordination | Watch out |
|---|---|---|---|---|
| Auto-increment | 32/64-bit | Yes | Central database | Single writer, breaks with sharding, leaks business volume |
| UUIDv4 | 128-bit | No | None | Random inserts fragment B-tree indexes |
| Snowflake | 64-bit | Yes (ms) | Machine IDs must be unique | Clock moving backwards |
| ULID | 128-bit | Yes (ms) | None | Not an RFC UUID version (string format) |
| UUIDv7 | 128-bit | Yes (ms) | None | Database-specific sort order quirks |

**Snowflake layout (the classic 64-bit version):**
```text
| 1 bit unused | 41 bits ms since custom epoch | 10 bits machine id | 12 bits sequence |
41 bits of ms ≈ 69 years · 1,024 machines · 4,096 ids per ms per machine
```

**The algorithm in plain words:**
1. Read the current time in milliseconds.
2. If it's the same millisecond as the last ID, increment the sequence; if the sequence overflows, wait for the next millisecond.
3. If time moved backwards, refuse (or wait) rather than risk duplicates.
4. Combine time, machine ID and sequence into one 64-bit number.

**PulseStream's choice:** posts and comments use **Snowflake-style 64-bit IDs** (compact keys in billions of rows, and IDs sort by creation time for feeds). Machine IDs come from a lease table at startup. Other services use **UUIDv7** (`Guid.CreateVersion7()` in .NET 9 and later) where 128 bits is fine and coordination-free matters more.

**What great candidates add:**
- Sortable IDs make "newest first" pagination cheap (`WHERE id < @cursor ORDER BY id DESC`).
- SQL Server's `uniqueidentifier` sorts by a different byte order than UUIDv7's timestamp layout, so UUIDv7 stored as `uniqueidentifier` isn't sequential in SQL Server's index; test before assuming locality (or store as `binary(16)`, or use `NEWSEQUENTIALID()`-style sequential GUIDs where that fits).

**Red flags:**
- Auto-increment IDs across shards (collisions).
- Ignoring clock skew in time-based schemes.

**Follow-up:** *NTP steps a Snowflake node's clock back by 2 seconds. What happens?*

**Answer:** A naive generator might reissue timestamps it already used, and with a reset sequence, produce **duplicate IDs**. Guard: remember the last timestamp; if the clock goes backwards, wait until it catches up (for small skews) or refuse and alert (for large ones). Prefer clock slewing over stepping on these hosts.

**Follow-up:** *Your JavaScript web client shows corrupted Snowflake IDs. Why?*

**Answer:** JavaScript numbers are 64-bit floats and can only represent integers exactly up to 2⁵³. A 64-bit Snowflake ID loses its last digits when parsed as a number. Always send 64-bit IDs as **strings** in JSON.

**Follow-up:** *Competitors estimate PulseStream's daily orders from order IDs. How do you stop that?*

**Answer:** Sequential IDs leak volume. Use non-guessable public IDs for external exposure (random, or an encrypted/obfuscated form of the internal ID) while keeping sortable IDs internally. UUIDv7 still reveals creation time, so decide whether that matters.

---

### Q34. How do distributed locks work, and what are fencing tokens?

**Short answer:** A distributed lock is a **lease**: a client holds it for a limited time, recorded in a shared store, and must renew it. Leases can't fully protect you, because the holder can pause (GC, VM freeze) past its lease and wake up still believing it holds the lock. **Fencing tokens** fix that: each lock grant carries an increasing number, and the protected resource rejects writes carrying an older number.

**Full answer:**

**Why "lock with a timeout" isn't enough:**

```mermaid
sequenceDiagram
  participant A as Worker A
  participant L as Lock service
  participant B as Worker B
  participant S as Storage
  A->>L: Acquire lock
  L-->>A: Granted, token 33
  Note over A: Long GC pause, lease expires
  B->>L: Acquire lock
  L-->>B: Granted, token 34
  B->>S: Write with token 34
  S-->>B: OK, highest token now 34
  A->>S: Write with token 33 after waking
  S-->>A: Rejected, token too old
```

Without the token check, Worker A's late write would silently overwrite B's work.

**Options on Azure:**

| Mechanism | How | Fencing |
|---|---|---|
| Blob lease | Acquire a lease on a blob (15–60 s, or infinite), renew periodically | Use conditional writes with the blob's ETag, or keep a token counter |
| Cosmos DB document | A lock document with owner and expiry, updated with ETag optimistic concurrency | The document's version or a counter field serves as a token |
| Azure SQL `sp_getapplock` | Session-scoped application lock in the database | Natural if the protected data lives in the same database |
| Redis `SET key value NX PX` | Simple lease in Redis | Needs a separate token; single-node Redis failover can lose locks |

**The Redlock debate.** Redlock acquires a lock on a majority of independent Redis nodes. Critics (notably Martin Kleppmann) argue it relies on timing assumptions (bounded pauses and clock drift) and still needs fencing for correctness; its author argues it's safe under its stated assumptions. The practical takeaway: for **efficiency** (avoid duplicate work), a simple lease is fine; for **correctness** (never corrupt data), you need fencing at the resource, or a consensus-based coordinator.

**The best lock is no lock:** partition the work so each item has one owner (Service Bus sessions, Event Hubs partitions), or make the operation idempotent with conditional writes.

**What great candidates add:**
- Distinguish locks for efficiency vs correctness.
- Lock renewals must happen well before expiry, and work must stop if renewal fails.

**Red flags:**
- "Use Redis SETNX" with no expiry, no fencing, no failure story.

**Follow-up:** *The lock holder freezes for 30 seconds in garbage collection. Walk me through what happens with and without fencing.*

**Answer:** Its lease expires; another worker takes the lock and starts writing. Without fencing, the frozen worker wakes up, still believes it owns the lock, and writes stale results over the new owner's work. With fencing, its writes carry an older token and the storage rejects them; the worker sees the rejection and stops.

**Follow-up:** *Your single Redis primary fails over to a replica. What happens to locks?*

**Answer:** Replication is asynchronous, so a lock written to the old primary may not have reached the replica. After failover, another client can acquire the "same" lock: two holders. That's why Redis locks are fine for efficiency but need fencing (or a different coordinator) for correctness.

**Follow-up:** *How would you avoid the lock entirely for the creator-payout job?*

**Answer:** Make the job's effect idempotent and conditional: each payout row has a state (`Pending → Paid`) updated with a conditional write (`WHERE state = 'Pending'`), and the payment call uses an idempotency key per payout. Two concurrent runs can't both move a row from Pending, and duplicate payment calls are absorbed by the key. The lock becomes an optimisation, not the safety mechanism.

---

### Q35. How does leader election work, and how do you avoid split brain?

**Short answer:** Leader election makes one node responsible for a job (a scheduler, a single writer). Nodes compete for a **lease** in a strongly consistent store, or run a consensus protocol like **Raft** where a leader needs votes from a **majority**. Split brain (two leaders) is prevented by majorities, lease expiry with safety margins, and fencing tokens on everything the leader touches.

**Full answer:**

**PulseStream's crisis (Chapter 9):** two instances of the payout scheduler both believed they were leader during a network blip, and both started the nightly creator payouts. Idempotency keys stopped double payments, but it was close.

**Approaches:**

| Approach | How | Notes |
|---|---|---|
| Lease in a shared store | Whoever holds and renews the lease is leader | Blob lease, Cosmos DB document with ETag, Kubernetes `Lease` objects |
| Consensus service | Raft/ZAB-based (etcd, ZooKeeper) elect leaders by majority vote | The backbone of Kubernetes and many databases |
| Database row | `UPDATE leader SET owner=@me, expires=@t WHERE expires < now()` | Simple; the database must be strongly consistent |
| Avoid it | Partition the work so each partition has a natural single owner | Often the best answer |

**Raft in plain words:**
1. Nodes start as followers. If a follower hears no heartbeat from a leader for a random timeout, it becomes a **candidate** for a new **term**.
2. It votes for itself and asks others for votes. Each node votes once per term.
3. A candidate with votes from a **majority** becomes leader and sends heartbeats.
4. The leader appends client commands to its log and replicates them; an entry is **committed** once a majority stores it.
5. A node that sees a higher term steps down. Because two majorities always overlap, two leaders can't both be confirmed in the same term.

The three roles a Raft node moves between:

```mermaid
stateDiagram-v2
  [*] --> Follower
  Follower --> Candidate: no heartbeat before a random timeout
  Candidate --> Candidate: split vote, new timeout and term
  Candidate --> Leader: votes from a majority
  Candidate --> Follower: hears a leader or a higher term
  Leader --> Follower: sees a higher term and steps down
```

**What great candidates add:**
- An old leader may still **act** after a new one is elected (it doesn't know yet); fencing tokens (the term number) stop its actions from taking effect.
- Election speed vs stability: short timeouts fail over fast but cause needless elections under load.

**Red flags:**
- "The first node to start is the leader."

**Follow-up:** *A partition isolates the current leader. It still thinks it's leader. What happens?*

**Answer:** The majority side elects a new leader in a higher term. The old leader can't get a majority to commit anything, so its writes don't commit in a Raft system. In a lease-based system, it must stop acting when its lease expires (and should stop a safety margin **before** expiry), and fencing tokens reject anything it tries after that.

**Follow-up:** *Why can't you run a majority-based election with two nodes?*

**Answer:** If they lose contact, neither side has a majority (1 of 2), so neither can safely become leader; or, if you let either side win, both might. Use three nodes (or two plus a lightweight witness in a third failure domain).

**Follow-up:** *How long should the lease be?*

**Answer:** Long enough that normal pauses and network blips don't cause false failovers (several heartbeat intervals), short enough that a real failure doesn't stall the job for too long. For a nightly payout scheduler, 30–60 seconds is fine; for a database leader, much shorter, with tuned timeouts. Either way, the leader stops work before the lease would expire.

---

### Q36. Why can't we just use timestamps to order events? Explain Lamport clocks and vector clocks.

**Short answer:** Machine clocks drift and get corrected (NTP), so timestamps from different machines can't reliably order events that happen close together. **Lamport clocks** are counters that give an order consistent with cause and effect, but can't tell you whether two events were concurrent. **Vector clocks** keep a counter per node and **can** detect concurrency, at the cost of size.

**Full answer:**

**PulseStream's crisis:** a reply appeared above the comment it replied to, because the reply's server clock was 300 ms behind the parent comment's server.

**Lamport clock, step by step:**
1. Each node keeps a counter, starting at 0.
2. Before each local event, increment it.
3. Attach the counter to every message sent.
4. On receiving a message, set your counter to max(yours, received) + 1.

Guarantee: if A **caused** B (happened-before), then L(A) < L(B). The reverse isn't true: L(A) < L(B) doesn't mean A caused B; they may be unrelated.

**Vector clock, step by step:**
1. Each node keeps a vector with one counter per node.
2. On a local event, increment your own entry.
3. Send the whole vector with messages.
4. On receive, take the element-wise maximum, then increment your own entry.

Compare two vectors: if every entry of V1 ≤ V2 (and one is smaller), V1 happened before V2. If neither dominates, the events were **concurrent**: a real conflict to resolve.

```text
Node A: [A:1, B:0]  — Kunal edits his bio on his phone (via region A)
Node B: [A:0, B:1]  — Kunal edits his bio on his laptop (via region B)
Neither dominates → concurrent edits → conflict to resolve (or merge)
```

| | Wall clock | Lamport | Vector clock |
|---|---|---|---|
| Size | One number | One number | One number per node |
| Orders causal events | Not reliably | Yes | Yes |
| Detects concurrency | No | No | Yes |
| Used for | Display, rough ordering | Total ordering, logs | Conflict detection in replicated data |

**In practice:** many systems use **hybrid logical clocks** (physical time plus a logical counter) to stay close to real time while respecting causality. For PulseStream's comments, the fix was simpler: replies carry their parent's ID, and the UI orders replies after their parent regardless of timestamps (causal ordering by structure).

**What great candidates add:**
- Last-writer-wins with wall clocks silently drops concurrent updates; that's fine for "last seen" timestamps, dangerous for carts.

**Red flags:**
- "NTP keeps clocks in sync, so timestamps are fine."

**Follow-up:** *Why isn't NTP good enough?*

**Answer:** NTP keeps clocks within milliseconds on a good day, but drift, network delay asymmetry, VM pauses and corrections (including stepping backwards) mean two events a few milliseconds apart on different machines can't be reliably ordered. For causality, you need logical ordering, not wall time.

**Follow-up:** *Vector clocks with 100 million clients would be enormous. How do real systems cope?*

**Answer:** They track per **replica**, not per client (version vectors with a handful of entries, one per replica or region), prune old entries, or use dotted version vectors. Clients carry a small context, not a 100-million-entry vector.

**Follow-up:** *How does last-writer-wins lose data?*

**Answer:** Two concurrent writes, Kunal adding item X to his cart on his phone and item Y on his laptop, arrive at different replicas. LWW keeps whichever has the later timestamp and discards the other completely. A merge (a set union, or a CRDT) would keep both. Use LWW only where losing a concurrent update is acceptable.

---

## Blobs, search and pipelines

### Q37. How do you design large file uploads? Why upload directly to blob storage with SAS?

**Short answer:** Don't stream large files through your API servers. The API authorises the upload and hands the client a short-lived, narrowly scoped **SAS URL** for one blob; the client uploads **directly** to Blob Storage in chunks (blocks) that can resume after failures; a **blob-created event** then triggers processing (scanning, transcoding), and the item is marked ready.

**Full answer:**

**PulseStream's crisis (Chapter 10):** creators uploaded 2 GB videos through the API. Each upload held an API instance's connection and bandwidth for minutes; a few hundred concurrent uploads starved everything else.

```mermaid
sequenceDiagram
  participant P as Creator app
  participant API as Upload API
  participant B as Blob Storage
  participant EG as Event Grid
  participant T as Processing jobs
  P->>API: Request upload, size and type
  API->>API: Check auth, quota, create upload record
  API-->>P: SAS URL for one blob, write only, 1 hour
  P->>B: Put Block 1..N in parallel
  P->>B: Put Block List to commit
  B-->>EG: BlobCreated event
  EG->>T: Start scan and transcode
  T->>API: Mark video ready
```

**The algorithm in plain words:**
1. The client asks the API for permission, sending size and content type.
2. The API checks the user, quota and type, creates an upload record (`Pending`) and issues a **user delegation SAS** (signed with Entra ID credentials, not account keys) for **one blob path**, with **create/write only**, expiring soon.
3. The client splits the file into blocks (say 8 MB), uploads them in parallel with **Put Block**, retrying failed blocks individually.
4. The client commits with **Put Block List**. Until commit, the blob doesn't exist; uncommitted blocks are discarded automatically after a while.
5. **Event Grid** fires `BlobCreated`; the pipeline validates size and type, scans for malware (Defender for Storage can scan uploads), transcodes (FFmpeg on Container Apps jobs or Batch, since Azure Media Services was retired) and marks the record `Ready`.
6. Delivery goes through **Front Door** from the processed outputs, never the raw upload.

**What great candidates add:**
- A SAS can't enforce a maximum size, so validate after upload and delete violations; quotas live in the API's upload record.
- Lifecycle management policies clean up abandoned and raw files.

**Red flags:**
- Proxying uploads through app servers "for security".
- Account-key SAS with long expiry and wide permissions.

**Follow-up:** *A user uploads 50 GB of junk using a valid SAS. How do you limit abuse?*

**Answer:** Keep SAS lifetimes short and scoped to one path, issue them only after quota checks, validate the committed blob's size and type on the `BlobCreated` event (delete and flag the account if it's over the limit), rate-limit SAS issuance per user, and bill storage against the user's quota. Abandoned uncommitted blocks expire on their own.

**Follow-up:** *The upload fails at 70% on a train. How does the client resume?*

**Answer:** The client keeps its list of block IDs. It asks the service (or the blob's uncommitted block list) which blocks already exist, uploads only the missing ones, then commits the full list. If the SAS expired, it requests a fresh one for the same blob path.

**Follow-up:** *A SAS URL leaks in a screenshot. What's the damage, and how do you limit it?*

**Answer:** Anyone with it can write to that one blob until it expires. Damage is limited by scope (one path, write only), short expiry, and processing that rejects anything unexpected. With user delegation SAS, you can also revoke by revoking the user delegation key. Never issue read-list-delete SAS tokens to clients.

---

### Q38. How does full-text search work? What is an inverted index?

**Short answer:** An inverted index maps each **term** to the list of documents containing it (a posting list), the way a book's index maps words to page numbers. Queries look up each term's list and intersect or merge them, then rank results (commonly with BM25). That's why search engines answer in milliseconds where `LIKE '%word%'` scans every row.

**Full answer:**

**Building the index:**
1. **Tokenise**: split text into words ("Limited-edition sneakers!" → "limited", "edition", "sneakers").
2. **Normalise**: lowercase, remove accents, maybe stem ("sneakers" → "sneaker") and drop stop words.
3. **Index**: for each term, store the IDs of documents that contain it, often with positions (for phrase queries) and frequencies (for ranking).

```text
"sneaker"  → [doc 12, doc 98, doc 451, …]
"limited"  → [doc 12, doc 77, doc 451, …]
Query "limited sneaker" → intersect → [doc 12, doc 451, …] → rank by BM25
```

Indexing and querying, end to end:

```mermaid
flowchart LR
  subgraph IDX["Indexing"]
    t["Limited-edition sneakers!"] --> tok["Tokenise<br/>limited, edition, sneakers"]
    tok --> norm["Normalise<br/>lowercase, stem to sneaker"]
    norm --> post["Posting lists<br/>term to document IDs"]
  end
  subgraph QRY["Query"]
    q["limited sneaker"] --> look["Look up each term's list"]
    look --> inter["Intersect<br/>doc 12, doc 451"]
    inter --> bm["Rank by BM25"]
  end
  post -.-> look
```

**Why `LIKE '%sneaker%'` is slow:** a B-tree index is sorted by the beginning of the value, so a leading wildcard can't use it; the database reads every row.

**Ranking, in plain words (BM25):** a document scores higher when the query term appears often in it, when the term is rare across all documents, and less so when the document is very long.

**On Azure AI Search:** you define an index with analyzers per field (language analyzers for stemming), scoring profiles to boost fields or freshness, **partitions** to split the index for size and throughput, and **replicas** for query capacity and availability. Data flows in through push APIs or indexers (from Cosmos DB, SQL, Blob). PulseStream indexes video titles, descriptions, hashtags and creator names, updated from the Cosmos DB change feed. For semantic and vector search, see [Semantic search and vector stores](#azure-semantic-search).

**What great candidates add:**
- Search indexes are **eventually consistent** read models; design the UI for a short delay between posting and being searchable.
- Typo tolerance (fuzzy queries) and autocomplete (edge n-grams or suggesters) are separate features with their own cost.

**Red flags:**
- Using the primary database for full-text search at scale.

**Follow-up:** *A creator posts a video and can't find it in search for 30 seconds. Bug?*

**Answer:** Expected behaviour of an asynchronous index pipeline (change feed → indexer → index refresh). Reduce the delay with push indexing for new posts, show "your post is being processed" in the UI, and never use search as the source of truth for "does this exist". If delay grows to minutes, check indexer backlog.

**Follow-up:** *How do you support "sneakrs" finding "sneakers"?*

**Answer:** Fuzzy matching (edit-distance queries, which cost more), plus a spelling suggestion layer for common typos, plus synonym maps for brand nicknames. Apply fuzziness selectively (only when exact search returns few results) to control cost.

**Follow-up:** *In Azure AI Search, when do you add partitions vs replicas?*

**Answer:** **Partitions** when the index is too big or indexing throughput is too low (they split the data). **Replicas** when query volume or latency is the problem, and for availability (multiple replicas are needed for a read SLA; check current requirements). Both multiply cost (search units = partitions × replicas).

---

### Q39. Batch vs stream processing: how do you choose?

**Short answer:** **Batch** processes a bounded dataset on a schedule: simple, complete and cheap per record, but results arrive late. **Stream** processes unbounded events continuously: results in seconds, but you must handle event time, late data, state and exactly-once concerns. Choose by how fresh the answer must be, and usually use both.

**Full answer:**

| | Batch | Stream |
|---|---|---|
| Input | Bounded (yesterday's events) | Unbounded (events as they arrive) |
| Latency | Minutes to hours | Milliseconds to seconds |
| Correctness | Easy to recompute | Harder: late and out-of-order events |
| Cost model | Burst compute, then nothing | Always-on |
| PulseStream use | Nightly creator payouts, monthly reports, model training | Trending videos, live view counts, fraud signals during Drops |
| Azure | Data Factory, Databricks jobs, Fabric pipelines | Event Hubs + Stream Analytics, Databricks Structured Streaming, Fabric Real-Time Intelligence |

**Core streaming ideas:**
- **Windows**: tumbling (fixed, non-overlapping: views per minute), hopping (overlapping: views in the last 5 minutes, every minute), sliding, session (activity bursts per user).
- **Event time vs processing time**: a phone offline in a tunnel sends events late; group by when it happened, not when it arrived.
- **Watermarks**: "we believe all events up to 12:04 have arrived", which decides when a window can close.
- **State and checkpoints**: counts in progress are stored and checkpointed so a restart doesn't lose or double-count.

**Architectures:** **lambda** (separate batch and speed layers, merged) vs **kappa** (one streaming pipeline; reprocess history by replaying the log). With Event Hubs Capture writing raw events to the data lake, PulseStream can both stream live metrics and recompute history in batch.

**What great candidates add:**
- Streaming results are often **approximate first, corrected later** by a batch job.
- Keep raw events (data lake) so any derived result can be recomputed after a bug.

**Red flags:**
- "Stream everything" without the state, late-data and cost story.

**Follow-up:** *Events arrive after their window has closed. What happens?*

**Answer:** Depending on configuration, they're dropped, adjusted into the window if within an allowed lateness period, or emitted as corrections (updating the earlier result). Pick an allowed lateness that covers most late events (from measuring device delays), and let the nightly batch produce the authoritative numbers.

**Follow-up:** *A bug miscounted trending for three days. How do you fix the history?*

**Answer:** Fix the code, then replay: either from the event log's retention (Kafka or Event Hubs, if it still holds three days) into a new output, or batch-recompute from the raw events Capture wrote to the data lake. Swap the corrected output in. That's why raw immutable events are kept.

**Follow-up:** *Do you need both batch and streaming?*

**Answer:** Often yes, for different questions: streaming for "what's happening now", batch for "what's exactly right" (money, reports). If one pipeline can serve both with replayable logs (kappa), that's simpler; but payouts usually still deserve a separate, audited batch job.

---

## Disaster recovery

### Q40. What's the difference between RPO and RTO, and how do they drive your DR design?

**Short answer:** **RPO** (recovery point objective) is how much data you can afford to lose, measured in time ("up to 5 seconds of writes"). **RTO** (recovery time objective) is how long you can afford to be down ("back within 15 minutes"). Lower RPO needs more synchronous replication; lower RTO needs more standby capacity and automation. Both cost money, so set them per system, not per company.

**Full answer:**

**The strategies:**

| Strategy | How | Typical RPO | Typical RTO | Cost |
|---|---|---|---|---|
| Backup and restore | Restore from backups in another region | Hours | Hours to a day | Lowest |
| Pilot light | Data replicated; minimal compute ready | Seconds to minutes | Tens of minutes to hours | Low |
| Warm standby | Scaled-down full stack running in region 2 | Seconds | Minutes | Medium |
| Active-active | Full traffic in several regions | Near zero for local writes | Seconds (routing shift) | Highest, plus conflict handling |

The four strategies placed by cost and recovery speed (judgement placements, not measurements):

```mermaid
quadrantChart
  title DR strategies by cost and recovery speed
  x-axis Low cost --> High cost
  y-axis Slow recovery --> Fast recovery
  quadrant-1 Fast and expensive
  quadrant-2 Fast and cheap, rare
  quadrant-3 Slow and cheap
  quadrant-4 Slow and expensive, avoid
  Backup and restore: [0.15, 0.12]
  Pilot light: [0.35, 0.38]
  Warm standby: [0.6, 0.68]
  Active active: [0.82, 0.88]
```

**PulseStream's tiers:**

| System | RPO | RTO | Design |
|---|---|---|---|
| Drop checkout and payments | ~0 for confirmed orders | Minutes | Azure SQL with zone redundancy and a failover group to a second region; orders confirmed only after durable commit |
| Feeds, profiles, posts | Seconds | Seconds | Cosmos DB multi-region; Front Door routes around a failed region |
| Video files | Minutes | Minutes | Geo-redundant storage (read access to the secondary), plus outputs cached at the edge |
| Analytics | Hours | A day | Rebuild from the data lake |

**On Azure:** availability zones protect against a datacenter failure inside a region (often the most common case); region pairs and geo-replication protect against a regional disaster. SQL **failover groups** give a stable listener endpoint across regions; Cosmos DB offers service-managed or manual failover; GRS/RA-GRS/GZRS replicate storage; Azure Site Recovery replicates VMs. See [Multi-region and disaster recovery](#sd-multi-region).

**What great candidates add:**
- An untested DR plan is a hope, not a plan: run regular failover drills.
- Cross-region replication is usually asynchronous, so the true RPO is the replication lag at the moment of failure.

**Red flags:**
- "RPO zero and RTO zero for everything."
- No mention of testing.

**Follow-up:** *Can you get RPO zero across regions?*

**Answer:** Only with synchronous cross-region replication, which adds the cross-region round trip to every write and can hurt availability if the other region is unreachable. Most teams accept a few seconds of RPO for most data and reserve synchronous approaches (or business-level reconciliation, like re-requesting payment status from the provider) for the few things where loss is unacceptable.

**Follow-up:** *Who decides to fail over, a script or a human?*

**Answer:** For stateless routing (Front Door moving traffic away from an unhealthy region), automatic. For a database failover that might lose recent writes, often a human decision with a runbook and a time limit, because a false failover costs data and a split-brain risk. Automate the mechanics; decide the policy in advance.

**Follow-up:** *After failover, the old region comes back with writes that never replicated. What now?*

**Answer:** Don't let it rejoin as a writer. Treat it as a new secondary, and extract its unreplicated writes for reconciliation: replay them if they're safe and still relevant, or review them (orders, payments) with the business. That's why every write should carry IDs and timestamps that make reconciliation possible.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| What does a virtual node fix? | Uneven ring slices and lumpy redistribution |
| Cosmos DB's default consistency level? | Session |
| Why delete a cache key instead of updating it? | Deletes are order-safe; concurrent updates aren't |
| Bloom filter: false negatives possible? | No, only false positives |
| What does `R + W > N` guarantee? | Read and write sets overlap in at least one replica |
| Why add jitter to backoff? | So clients don't retry in lockstep |
| Half-open breaker state? | A few trial calls to test recovery |
| Snowflake IDs in JSON? | Send them as strings |
| What makes a lock safe against a paused holder? | Fencing tokens checked by the resource |
| RPO vs RTO in five words? | Data you lose; time you're down |

## Sources

- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly): replication, partitioning, storage engines, consistency, distributed locks and clocks.
- Martin Kleppmann, "How to do distributed locking" (2016), and Salvatore Sanfilippo's response, "Is Redlock safe?".
- Alex Xu, *System Design Interview – An Insider's Guide*, volumes 1 and 2: consistent hashing, rate limiters, unique ID generators.
- David Karger et al., "Consistent Hashing and Random Trees" (1997); DeCandia et al., "Dynamo: Amazon's Highly Available Key-value Store" (2007).
- Patrick O'Neil et al., "The Log-Structured Merge-Tree (LSM-Tree)" (1996); Burton Bloom, "Space/Time Trade-offs in Hash Coding with Allowable Errors" (1970).
- Leslie Lamport, "Time, Clocks, and the Ordering of Events in a Distributed System" (1978); Diego Ongaro and John Ousterhout, "In Search of an Understandable Consensus Algorithm" (Raft, 2014).
- Daniel Abadi, "Consistency Tradeoffs in Modern Distributed Database System Design" (PACELC, 2012).
- Marc Brooker, "Exponential Backoff and Jitter" (AWS Architecture Blog); Google, *Site Reliability Engineering*, chapters on handling overload and cascading failures.
- RFC 9562 (UUID versions including UUIDv7).
- Microsoft Learn: Cosmos DB partitioning, hierarchical partition keys and consistency levels; Azure SQL read scale-out and failover groups; Azure Managed Redis; Blob Storage leases, user delegation SAS and block blobs; Event Grid blob events; Defender for Storage malware scanning; Azure AI Search partitions, replicas and analyzers; Event Hubs Capture; Azure Stream Analytics windowing; .NET resilience (`Microsoft.Extensions.Http.Resilience`) and `HybridCache`.

**Next:** [Interview bank · Tier 3, staff and principal](#sd-interview-tier3) (Q41–Q58).
