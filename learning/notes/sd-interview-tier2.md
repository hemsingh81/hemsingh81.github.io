---
title: Interview bank · Tier 2, scaling and distributed edge cases
track: System Design
date: 2026-12-01
summary: Twenty-two questions on scaling, storage and distributed systems, from hot spots and resharding to fencing tokens, vector clocks and RPO vs RTO. Each has a PulseStream answer, red flags and hard follow-ups.
---

It's a lock, but one day it opens by itself. It's a copy, but it's older than the original. It's a second try, and it makes everything worse. What are they?

You find the three answers in Q34, Q20 and Q31. After this page, you can say where a design breaks, how you repair it, and what the repair costs.

## Learning objectives

After reading this page, you'll be able to:

- Explain how to split data and move it without downtime.
- Protect a cache and a database when traffic is high.
- Choose consistency, rate limiting and fault tolerance methods.
- Compare ways to create IDs, take locks and order events.
- Set recovery targets and match them to a design.

## In short

This is part 2 of the System Design interview bank: **Q19–Q40**. Tier 1 asked "do you know the building blocks?" Tier 2 asks "do you know where they **break**?"

Every question here has a well-known way to fail hidden inside it:
- the famous user whose data sits on one shard;
- the old data read just after a write;
- the lock holder that froze for 30 seconds;
- the retry that multiplied traffic by 27.

Interviewers like these questions. A memorised answer does not survive the second follow-up.

> **Aha!** A senior answer names how it works. A staff answer says how it works, **then how it fails**, then the fix, then the cost of the fix. Practise saying all four.

## How to use this bank

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Precision** | "Read-your-writes, per session" instead of "eventual consistency is fine". |
| **Behaviour under stress** | You can say what happens at the bad moment: during the failover, the GC pause (the runtime stops to clean memory), the hot key. |
| **Trade-offs with numbers** | "This adds one Redis round trip, about 1 ms, to every request" instead of "it is slower". |
| **Failure thinking** | You raise the unusual case before the interviewer does. |
| **Azure mapping** | You can name the service and the setting: session tokens, user delegation SAS, failover groups. |

"Two workers want to write the same file," says the interviewer. "What do you do?"

"One gets a lock, the other one waits."

"And if the one with the lock falls asleep?"

Here, the second question is the interview.

### The answer framework

The same five steps as Tier 1: **clarify → mechanism → trade-offs → failure modes → Azure mapping**. Timing and the full method are in [The 45-minute system design interview](#sd-interview-framework).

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

Copies and shards are new for you? Then read Q14 and Q15 first.

| Part | Questions | Level |
|---|---|---|
| [Tier 1](#sd-interview-tier1) | Q1–Q18 | Core building blocks |
| **Tier 2 (this page)** | Q19–Q40 | Scaling, storage and unusual cases in distributed systems |
| [Tier 3](#sd-interview-tier3) | Q41–Q58 | Staff and principal level: architecture and failure cases |

> **Try this yourself:** pick any question and answer it. Then answer each follow-up **before** you read its answer. The follow-ups decide the interview.

---

## Partitioning and hotspots

### Q19. How does consistent hashing work, and why do we need virtual nodes?

> **The idea:** You need a rule that says which server holds each key. Consistent hashing is a rule where adding a server moves only a small share of keys.

**Short answer:** Consistent hashing puts both servers and keys on the same circle of hash values (a ring). Each key belongs to the next server clockwise. When a server joins or leaves, only the keys in its part move.

That is about 1/N of the keys. With `hash(key) % N`, almost all keys move. **Virtual nodes** give each real server many positions on the ring.

This spreads load evenly and lets bigger servers take bigger shares.

**Full answer:**

**Why simple modulo hashing fails.** Take `server = hash(key) % N`. If you go from 10 to 11 cache servers, the answer changes for about 90% of keys. All of them miss the cache at the same moment. You create your own stampede.

For example, you have 10 million cached profiles. With `% N`, about 9 million of them belong to another server now. With the ring, it's less than 1 million.

**The ring, in plain words:**
1. Hash each server's name to a number on a ring (say 0 to 2³² − 1).
2. To place a key, hash it onto the same ring.
3. Move clockwise from the key's position. The first server you meet owns it.
4. To make copies, keep moving and store them on the next R − 1 **different** real servers.
5. When a server leaves, only its keys move, to the next server clockwise. When one joins, it takes a part from its clockwise neighbour.

**Why virtual nodes.** With only a few points on the ring, the parts are uneven. By bad luck, one server might own 40% of the ring. Give each server 100–200 virtual points. Then:
- it owns many small parts, so load becomes even;
- when a server leaves, its keys spread over **many** servers, not onto one neighbour;
- a server with twice the capacity gets twice the virtual nodes.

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

**In real systems:**
- Dynamo-style databases and many client-side cache libraries use rings.
- **Redis Cluster** uses a similar idea: 16,384 fixed **hash slots**. Nodes own the slots, and slots move one by one when you rebalance.
- **Cosmos DB** hashes the partition key into ranges. Physical partitions own the ranges, and Cosmos DB splits them automatically as you grow.

**What great candidates add:**
- Consistent hashing balances **keys**, not **traffic**. One very busy key is still one very busy key.
- Rebalancing still moves data. Plan to limit the speed, so live traffic is not slowed too much.

**Red flags:**
- Thinking consistent hashing solves hotspots (one overloaded place).
- Using `hash % N` for a cache cluster that grows and shrinks.

**Follow-up:** *Your consistent hashing ring works well, until one famous user takes 40% of the traffic on one shard. How do you fix this hotspot without resharding the whole cluster?*

**Answer:** First, treat reads and writes separately, because the fixes are different. Remember that no ring design can split **one key**.

**Hot reads** (2 million people opening Priya's profile): put copies closer to the readers.
- A small in-memory (L1) cache on every app instance with a short TTL. Even 1–5 seconds removes most traffic.
- Edge caching for her public data.
- **Hot-key replication**: store the value under `priya#0 … priya#7` on different nodes. Each reader picks one at random. Writes update all copies (or delete them all and let them fill again).

**Hot writes** (millions of likes on her video): **split the key**.
- A sharded counter keeps `likes:video123:0` to `:31` on different shards.
- Each like adds one to a random sub-counter. Reads add them up (cached for a second).
- Or each instance collects likes in memory and sends the totals every second.

**Separate the heavy user**: add a small **override list** in front of the ring ("user priya → dedicated shard celeb-1"). Move only her data there. Everyone else stays, and there is no global reshard.

**Find hot keys automatically**: sample the traffic per key (Redis's LFU-based hot-key report, or counters in the app). Then you handle the next famous user before an outage.

In Cosmos DB, the matching tools are:
- a **synthetic or hierarchical partition key** (for example `creatorId` plus a bucket number) for her write-heavy containers;
- an integrated cache or Redis in front of reads.

**Follow-up:** *You add a new cache node to the ring. What happens to traffic in the first minute, and how do you make it gentle?*

**Answer:** About 1/N of the keys now belong to the new node, which is empty. So those reads miss and go to the database. To make it gentle:
- add one node at a time, in quiet periods;
- give the new node more virtual nodes little by little;
- or copy its future keys into it before you send traffic there.

Also let only one request load each missing key. This limits the burst on the database.

**Follow-up:** *What does a virtual node cost you?*

**Answer:** Some memory and lookup time for the ring data: thousands of entries instead of tens, which is still very small. Placing copies is also harder, because the "next R nodes" must be different **real** servers, ideally in different zones. These costs are small compared with the better balance.

---

### Q20. A user posts something, refreshes, and it's gone. Explain replication lag and how you'd give read-your-writes consistency.

> **The idea:** A copy of the database can be a little behind the main one. If a user reads from that copy right after writing, their change seems to be missing.

**Short answer:** The write went to the primary (main database). The read went to an asynchronous replica (copy) that was still behind. Fix: when a user reads **their own recent writes**, send the read to the primary, or to a replica that has caught up.

Use a session token or a "last write" mark for this. Everyone else keeps reading from replicas.

**Full answer:**

**What happened to Raju (the Chapter 4 crisis):**
- His comment was written to the primary at 12:00:00.000.
- He refreshed at 12:00:00.400. The read went to a replica that was 900 ms behind.
- The comment "disappeared" for less than a second.

But users do not count milliseconds. They post again, and now there are two copies.

The same refresh with and without read-your-writes:

```mermaid
sequenceDiagram
  participant K as Raju's app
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
    API->>P: read comments, Raju wrote in the last 5 s
    P-->>API: list with the new comment
    API-->>K: the comment is there
  end
```

**The consistency promises you want here:**

| Guarantee | Plain meaning | Fixes |
|---|---|---|
| Read-your-writes | You always see your own writes | The disappearing comment |
| Monotonic reads | After you see something, you never see an older state | A comment appears, then disappears on the next refresh |
| Consistent prefix | You see writes in the order they happened | A reply showing before the comment it answers |

**Ways to do it:**
1. **Read your own data from the primary:** for N seconds after a user writes (longer than the normal lag), send their reads of that data to the primary.
2. **Remember a position:** after the write, save the commit position (log sequence number or timestamp) in the user's session. Read from any replica that has reached at least that position. Otherwise use the primary.
3. **Sticky replica:** keep one user on one replica, so reads never go back in time.
4. **Let the database do it:** Cosmos DB's **session consistency** (the default) gives read-your-writes and monotonic reads inside a session, using a **session token**. The SDK handles it inside one client. Across processes, you must pass the token on.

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
- Read-your-writes is usually needed **per user**, not for everyone. Strong consistency for all users costs too much and is not needed.
- Optimistic UI (showing the comment on screen at once) hides the lag but does not fix it. Another device or a refresh still needs the server to guarantee it.

**Red flags:**
- "Just make replication synchronous", without saying the cost in delay and availability.
- "Users will not notice."

**Follow-up:** *Raju posts from his phone and checks on his laptop. The session token lives on the phone. Now what?*

**Answer:** A session on one device cannot help another device. Save the "last write position" (or time) **per user** in a shared fast store (Redis). Any request from any device checks it.

Or send all of that user's reads to the primary for a short time after any write. Read-your-writes across devices is about the user, so the mark must be per user.

**Follow-up:** *Routing recent writers to the primary is overloading the primary. What next?*

**Answer:**
- Make the rule narrower: only the data they wrote, not their whole session.
- Route by position, so replicas that have caught up can serve them.
- Reduce the lag itself (more replica resources, no long queries on replicas).

If lag is often several seconds, the replicas are too small.

**Follow-up:** *One replica falls 10 minutes behind. What happens, and what should happen?*

**Answer:** Without protection, users sent to that replica see very old data. Their view can also jump back and forth between replicas. With protection, health checks watch replica lag.

They remove a replica from the read pool when lag passes a limit (say 30 seconds) and alert the team. The other replicas then take its reads, so make sure they can handle them.

---

### Q21. How do you choose a good shard (partition) key?

> **The idea:** The shard key decides where each row lives. A good key spreads the data and the traffic, and keeps data that you read together in one place.

**Short answer:** Choose a key that:
- has **high cardinality** (many different values);
- spreads **both data and traffic** evenly;
- keeps data for a common query **together**;
- **never changes**.

Test it with your most common queries and your biggest user or tenant (customer).

**Full answer:**

**The checklist:**

| Property | Why | PulseStream example |
|---|---|---|
| High cardinality | Many different values to spread over | `userId`, not `country` |
| Even traffic | Equal data is not enough; traffic must be equal too | With `creatorId`, famous users overload likes |
| Query locality | The main query should reach one shard | Comments by `postId`: one post's comments stay together |
| Immutable (never changes) | Changing it means moving data | Never shard by `city` |
| Room to grow | One key's data must stay under the per-partition limit | A chat with years of messages |

Why not by country? That's how Rajesh sees the customers on his map.

"Then all of India sits on one machine," says Nisha, our data engineer. "And the machine next to it looks after an island with nine users."

**PulseStream's choices:**

| Data | Key | Why |
|---|---|---|
| User profiles | `userId` | Read by ID, spread evenly |
| Posts | `authorId` | "A creator's posts" stays on one shard; feeds are built separately |
| Comments | `postId` | A post's comments are read from one partition |
| Likes counters | `postId` plus bucket | Without the bucket, famous users' posts would overload one place |
| DMs | `conversationId` | A conversation's messages stay together, in order |
| Drop orders | `orderId` | Spreads writes during a Drop; each user's history uses a secondary index |

**On Azure Cosmos DB:** the partition key decides everything.
- Throughput is spread across physical partitions. Each has its own throughput and storage limits.
- Each logical partition (one key value) has a storage limit (check the current numbers).
- **Hierarchical partition keys** (up to three levels, such as `tenantId → userId → sessionId`) let a big tenant spread over several physical partitions. Queries for one tenant stay efficient.
- **Synthetic keys** (`postId-bucket7`) are the version you build by hand.

**What great candidates add:**
- Write down the **top five queries** first. The key should let the most common one use a single partition.
- With **range** partitioning, keys that only increase (timestamps, auto-increment IDs) send every new write to the last shard.

**Red flags:**
- Choosing the primary key as the shard key without checking the queries.
- Keys with few values ("status", "region").

**Follow-up:** *You partitioned events by `createdDate` and today's partition is on fire. Why?*

**Answer:** All of today's writes go to one partition. The hot spot moves each day. Use a hash of a field with many values (`userId`) as the key, and keep the date as a normal field for filtering. Or combine them (`date + hash bucket`), so today's writes spread over N partitions.

**Follow-up:** *Multi-tenant SaaS (one app used by many customers): one tenant has 30% of all data. What key?*

**Answer:** With `tenantId` alone, that tenant becomes one giant partition. Use hierarchical keys (`tenantId`, then `userId`). The big tenant then spreads over physical partitions, and small tenants stay compact. Or give the very large tenant its own container or database (the "noisy tenant" pattern).

**Follow-up:** *You need to query posts by author **and** by hashtag. One key can't serve both. What do you do?*

**Answer:** Keep the main store split by the main access path (author). Keep a **second copy** for the other path: a read model split by hashtag and updated from the change feed, or a search index.

Accept that the two match only after a short delay (eventual consistency). This is the standard pattern: one write model, several read models.

---

### Q22. How do you reshard a live database without downtime?

> **The idea:** **Resharding** means changing how data is split across databases. It is easier when you move whole small groups of keys, and check each copy before you switch.

**Short answer:** Try to design so you never need it. Start with many small **logical** shards on fewer real servers. Then you move whole logical shards and never re-hash. When you must move data:
1. copy a snapshot;
2. keep sending new changes;
3. check the copy;
4. switch one shard at a time, with a very short pause in writes (or a fencing switch that blocks old writers);
5. keep the old copy in case you must go back.

**Full answer:**

**Design so that resharding is easy:**
- **Split in advance:** hash keys into, say, 4,096 logical shards from day one. Map them to 16 physical databases using a directory. To grow to 32 databases, you move whole logical shards, with no re-hashing.
- **Use a managed system that splits for you:** Cosmos DB splits physical partitions automatically. Redis Cluster moves hash slots between nodes, and clients follow `MOVED`/`ASK` redirects.

**Moving data while the system runs, step by step (for one logical shard):**
1. **Snapshot copy:** copy the shard's data to the new database, slowly enough that live traffic is not hurt.
2. **Stream changes:** apply all changes made since the snapshot (change data capture, the change feed, or an outbox), without stopping.
3. **Check:** row counts, checksums for each key range, and sample comparisons.
4. **Switch:** block writes for that shard very briefly (milliseconds to seconds). Apply the last changes, change the directory entry, and allow writes again. Readers follow the directory.
5. **Watch, and keep the old copy** read-only for a while, in case you must go back.
6. **Clean up:** delete the old data after that time.

```mermaid
flowchart TB
  A["1 · Snapshot copy<br/>throttled"] --> B["2 · Stream changes<br/>CDC or change feed"]
  B --> C["3 · Verify<br/>counts and checksums"]
  C --> D["4 · Short write pause<br/>apply final changes"]
  D --> E["5 · Flip directory entry"]
  E --> F["6 · Keep old copy<br/>for rollback window"]
```

**Do not let the application write to both places** (old and new databases in the same request). If one write works and the other fails, the copies become different without anyone knowing. Stream from one source of truth instead.

**What great candidates add:**
- Move one small shard first as a practice run, then automate the steps.
- Fencing: during the switch, the old location must reject writes. Otherwise a late writer can put data in the wrong place.

**Red flags:**
- "Take the site down for the weekend."
- The app writes to both places, with no check that they match.

**Follow-up:** *What happens to writes that arrive during the copy?*

**Answer:** They go to the old location as usual. The change stream copies them to the new one. At the switch, you pause writes only until the stream has nothing left to copy. Then you change routing and continue. This pause is the only "downtime", and it affects one shard at a time.

**Follow-up:** *The new shard has a bug after cut-over. How do you roll back?*

**Answer:** Point the directory back to the old place. This works only if you kept the old copy **and** sent writes from the new location back to it (reverse replication) during the rollback period. Otherwise you lose those writes. Decide which you will do before you start.

**Follow-up:** *How do you keep the migration from hurting production?*

**Answer:**
- Limit the copy speed (rows per second), or pause when the source's CPU or replica lag passes a limit.
- Do the heavy copy in quiet hours.
- Read the snapshot from a replica.
- Watch the live delay target (SLO), and stop automatically if it gets worse.

---

## Storage internals

### Q23. Compare B-trees and LSM-trees. When does each win?

> **The idea:** These are two ways to store data on disk. A B-tree updates data where it is. An LSM-tree only adds new files and merges them later.

**Short answer:**
- **B-trees** keep data sorted in fixed-size pages and change them in place (with a write-ahead log for safety). Reads are fast and steady. Writes must update pages in random places.
- **LSM-trees** collect writes in memory and save them as sorted files that never change. They merge the files in the background (compaction). Writes are fast and in order. Reads may check several files. Compaction uses disk time in the background.

B-trees fit data that is mostly read, with transactions. LSM-trees fit streams with very many writes.

**Full answer:**

**B-tree write, step by step:**
1. Add the change to the **write-ahead log** (WAL), so it survives a crash.
2. Find the right leaf page, starting from the root (a few page reads).
3. Change the page in memory. If it is full, split it and update the parent.
4. Save changed pages to disk later.

**LSM-tree write, step by step:**
1. Add to the WAL.
2. Insert into a sorted table in memory (the **memtable**).
3. When the memtable is full, write it to disk as a sorted file that never changes (an **SSTable**).
4. In the background, **compact**: merge SSTables and throw away old and deleted values.

**A read on an LSM-tree** checks the memtable first, then SSTables from newest to oldest. It skips files that cannot hold the key, using **Bloom filters** ([Q24](#sd-interview-tier2)) and key range information.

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
| Write cost | Writes to random pages, page splits | Adds in order, merging later |
| Read cost | One path from root to leaf | Memtable plus maybe several files |
| Write amplification (extra disk writes) | Medium | Can be high (compaction rewrites data) |
| Space amplification (extra disk space) | Gaps in pages | Old versions stay until compaction |
| Delay pattern | Steady | Sometimes spikes during heavy compaction |
| Typical engines | SQL Server and Azure SQL, PostgreSQL, MySQL InnoDB | RocksDB, LevelDB, Cassandra, HBase |

**PulseStream:**
- Drop orders and payments (read, change, write, with transactions) work well on Azure SQL's B-trees.
- View and like events come in huge numbers, billions per day, and are rarely changed. That is a typical job for LSM storage (a wide-column store or an analytics store).

**What great candidates add:**
- The compaction method matters: **size-tiered** is better for write speed. **Leveled** is better for read speed and disk space.
- Both use a WAL to keep data safe. Replication often sends the WAL too.

**Red flags:**
- Saying "LSM is faster" without adding "for writes" and naming the cost for reads and compaction.

**Follow-up:** *Why does an LSM-based store show periodic p99 latency spikes?*

**Answer:** Compaction uses the same disk and CPU as normal reads and writes. If writes come faster than compaction can work, files pile up. Then reads must check more files, and the engine may slow writes on purpose (write stalls).

Fixes:
- limit the compaction speed;
- add spare disk speed (I/O);
- tune the compaction method;
- watch "pending compaction bytes".

**Follow-up:** *What is write amplification and why does it matter on SSDs?*

**Answer:** It is the bytes really written to disk compared with the bytes the app wrote. Compaction rewrites data several times. B-trees rewrite whole pages for small changes. On SSDs, extra writes wear out the drive faster. They also use disk speed that normal traffic needs. You must plan for this cost.

**Follow-up:** *Where does the write-ahead log fit in recovery?*

**Answer:** After a restart, the engine reads the WAL again from the last checkpoint (saved point). It rebuilds changes that were confirmed but not yet written to the main files. So a write can be confirmed after it is added to the WAL, before the data pages or SSTables are updated.

---

### Q24. What is a Bloom filter, and where would you use one?

> **The idea:** A **Bloom filter** is a small memory structure that answers if an item might exist. A "no" is always true, so you can skip a costly lookup.

**Short answer:** A Bloom filter is a small array of bits plus a few hash functions. It answers "is this item **possibly** in the set?" It can say "definitely not" or "maybe yes". It never wrongly says no, but it sometimes wrongly says yes. It saves costly lookups for things that are not there.

**Full answer:**

**How it works:**
1. Start with m bits, all zero, and k hash functions.
2. **Add** an item: hash it k ways and set those k bits to 1.
3. **Check** an item: hash it k ways. If **any** of those bits is 0, it is definitely not in the set. If all are 1, it **might** be there (or other items set those bits).

**A simple rule for size:**
- About **10 bits per item** with 7 hash functions gives about a **1%** false-positive rate (wrong "maybe yes").
- 100 million items × 10 bits ≈ 125 MB.
- The usual formula for the false-positive rate with n items is about (1 − e^(−k·n/m))^k.

**Uses at PulseStream:**

| Use | What the filter holds | What it saves |
|---|---|---|
| Stop lookups for items that do not exist (cache penetration) | All real video IDs | Database lookups for invented IDs sent by bots |
| Inside LSM storage | Keys in each SSTable | Reading files that do not hold the key |
| "Already shown" in the feed | Videos a user has seen recently | Showing the same video again |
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

**On Azure:** you can keep a filter in each app instance (rebuilt from a snapshot). Or use Redis's Bloom filter commands, if your Azure Managed Redis setup has the module (check current module support).

**What great candidates add:**
- A standard Bloom filter cannot delete items. **Counting Bloom filters** or **cuckoo filters** can.
- A filter that is too full stops working. Past its planned size, wrong "yes" answers rise fast. Scalable versions add layers as they grow.

**Red flags:**
- Thinking a Bloom filter can prove an item is in the set.

**Follow-up:** *The filter says "maybe yes" but the item isn't there. What's the consequence?*

**Answer:** You do the costly lookup you wanted to avoid, and you find nothing. That is fine: a false positive costs one wasted lookup. A false **negative** (wrong "no") would be a real bug. So the promise "no false negatives" is the important one.

**Follow-up:** *Videos get deleted. How do you remove them from the filter?*

**Answer:** You cannot remove items from a plain Bloom filter. Choices:
- a counting Bloom filter or cuckoo filter (they allow delete, but use more memory);
- rebuild it from the source of truth, for example each night.

Until the rebuild, deleted IDs still pass the filter. They will then just miss in the cache and database.

**Follow-up:** *You sized the filter for 100 million videos and now there are 400 million. What happens?*

**Answer:** The false-positive rate rises sharply, so the filter no longer filters much. Rebuild it bigger (with room to grow). Or use a scalable Bloom filter, which adds new, stricter layers as it fills. Alert on the estimated fill level.

---

## Caching under pressure

### Q25. Explain cache stampede, cache penetration and cache avalanche, and how you prevent each.

> **The idea:** All three problems send too much traffic to the database. They differ in the cause: one busy key, keys that don't exist, or many keys expiring together.

**Short answer:**
- A **stampede** is many requests missing the same popular key at once, and all of them going to the database.
- **Penetration** is requests for keys that do not exist anywhere, so the cache never helps.
- An **avalanche** is many keys expiring together (or the whole cache failing), so all traffic goes to the database.

Fixes:
- stampede: single-flight loading (only one loader) and early refresh;
- penetration: negative caching (cache "not found") and Bloom filters;
- avalanche: TTL jitter (random extra time), layers of cache and highly available Redis.

**Full answer:**

| Problem | PulseStream trigger | Fixes |
|---|---|---|
| **Stampede** (thundering herd) | Priya posts. Her profile key expires. 200,000 requests miss in one second | Only one loader per key; refresh early at random; serve old data while refreshing; for the busiest keys, no expiry plus background refresh |
| **Penetration** | Bots ask for `video/999999999` and other IDs that do not exist | Cache "not found" with a short TTL; Bloom filter of real IDs; check the ID format; rate-limit |
| **Avalanche** | A midnight warm-up job gave every key a TTL of exactly 24 hours. At midnight they all expire. Or Redis fails over and comes back empty | Random TTL jitter; cache in several levels (in-process L1); replicas and zone redundancy; slow warm-up; circuit breaker to limit requests reaching the database |

**Single-flight, in plain words:**
1. On a miss, try to become the **loader** for that key (a lock per key inside the process, or a short Redis lock across instances).
2. The loader reads the database and fills the cache.
3. Everyone else waits a moment for the loader's result, or gets the old value if you kept one.

Single-flight on one app instance:

```mermaid
sequenceDiagram
  participant A as First request
  participant B as Other requests on this instance
  participant I as App instance
  participant C as Redis
  participant D as Database
  A->>I: get Priya's profile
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

In .NET, `HybridCache` already joins loads of the same key at the same time, inside one instance. With 300 instances, that means at most about 300 database loads, not 200,000. That is usually enough.

**Probabilistic early refresh** ("XFetch"): each read close to expiry has a small chance to refresh early. The chance grows as expiry gets nearer. So one request refreshes before the crowd arrives.

**What great candidates add:**
- Keep an old copy (with a second, longer TTL) to serve while refreshing.
- Treat the rate of requests that reach the database ("fall-through") as an important metric.

**Red flags:**
- Knowing only one of the three.
- "Make the TTL longer" as the fix for everything.

**Follow-up:** *Single-flight with a distributed Redis lock adds a round trip to every miss. Is it worth it?*

**Answer:** Often not. Joining requests inside each instance already cuts load from "every request" to "one per instance". Use a distributed lock only for the busiest and most costly keys, or where even 300 loads at once would hurt (a slow summary query). Measure how many requests reach the database first.

**Follow-up:** *Two million requests per second for one key. Redis itself becomes the bottleneck. Now what?*

**Answer:** One key lives on one Redis shard, so it can overload that node.
- Add an in-process L1 cache on every app instance. Even a 1-second TTL turns millions of reads into a few per instance per second.
- Copy the busy key under several suffixes on different shards ([Q19](#sd-interview-tier2)).
- Serve public data from the edge.

**Follow-up:** *Negative caching cached "video not found", then the creator published it a second later. Now it's invisible. Fix?*

**Answer:**
- Keep the TTL of "not found" entries short (seconds).
- **Delete** that entry when the item is created (the publish step deletes `video:{id}` from the cache).
- For IDs that are "reserved but not yet published", check that state and do not cache "not found" for them.

---

### Q26. How do you keep a cache consistent with the database?

> **The idea:** The cache is a copy, so it can be out of date. You can't make it perfect cheaply. Instead, you decide how old it may be and remove it after writes.

**Short answer:** You cannot make them match perfectly at low cost. Instead, you limit how old the cache can be. The default is **write to the database, then delete the cache key**, with a TTL as a safety net.

For stronger promises, add versions, a second delayed delete, or deletes driven by change data capture (the database's stream of changes). And do not cache data that must never be old.

**Full answer:**

**The classic race with cache-aside** (a problem that depends on timing):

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

The reader was slow. It read the old value, then saved it in the cache **after** the writer had already deleted the key.

**Options, from cheap to strong:**

| Technique | How it works | Cost |
|---|---|---|
| TTL only | The TTL limits how old data can be | Simplest; old until the TTL ends |
| Write DB, then delete key | The next reader loads fresh data | The race above can still happen |
| Delayed double delete | Delete, then delete again after about 1 s | Closes most timing gaps |
| Versioned values | Store a version; set the value only if newer (compare-and-set) | Every row needs a version |
| CDC-driven invalidation (deletes from the change stream) | The database change feed deletes or updates keys | An extra pipeline; reliable and separate from the app |
| Leases | The cache gives a token on a miss; it refuses the save if the key was deleted since then | Needs cache support (the Facebook memcache method) |
| Write-through | The cache is updated with the database in one step | Slower writes; must handle one side failing |

**Why delete and not update?** Two writers may update the cache in the wrong order and leave the older value. Deleting is safe to repeat and safe in any order. The next read loads the true value.

**At PulseStream:** profile and post caches use:
- "write, then delete";
- a **Cosmos DB change feed** processor that deletes the affected keys (so it catches writes from any service);
- 10-minute TTLs as a last safety net.

**What great candidates add:**
- Decide for each kind of data how old is acceptable. That decides the technique.
- Delete messages can be lost, so you must have a TTL.

**Red flags:**
- "Update the cache and the database in one transaction" (they are different systems).

**Follow-up:** *Your invalidation events sometimes get lost. What protects you?*

**Answer:**
- The TTL limits how long an old value lives.
- A change feed (unlike single messages) can be read again from a checkpoint. So a crashed processor catches up and loses no events.
- An alert on processor lag tells you when deletes are falling behind.

**Follow-up:** *Caches exist in three regions. How do you invalidate?*

**Answer:** Each region's cache must get the delete. Drive it from the replicated database's change feed **in each region**: each region processes its own feed. So deletes follow the data copying naturally. In each region, data can be old for the replication lag plus processing time.

**Follow-up:** *A product owner wants the cache to be "always correct". What do you say?*

**Answer:** Then that data should not come from a cache. Or every read must check the version with the source, which removes most of the benefit. Ask what "correct" protects:
- money or permissions: read from the source;
- data only for display: agree a limit on how old it can be (for example, 5 seconds).

---

## Consistency and quorums

### Q27. Walk me through consistency models and how quorums (R + W > N) work.

> **The idea:** A **consistency model** is a promise about what readers see. A **quorum** is the number of copies that must answer. Overlapping quorums let a read meet the latest write.

**Short answer:** Consistency models go from strongest to weakest:
- **linearizable** (it behaves like one copy);
- **sequential**, **causal**, **read-your-writes**, **monotonic reads**, **consistent prefix**;
- **eventual** (copies become the same some time later).

In a replicated store with N copies, a write waits for W confirmations, and a read asks R replicas. If R + W > N, every group you read shares at least one copy with every group you wrote. So a read can see the latest confirmed write.

**Full answer:**

**The models, strongest first:**

| Model | Promise | Where PulseStream needs it |
|---|---|---|
| Linearizable | Every read sees the latest finished write, in real time order | Drop stock: only 1,000 pairs exist |
| Sequential | Everyone sees the same order, but maybe not in real time | Log of moderation decisions |
| Causal | Cause comes before effect for everyone | A reply never appears before the comment it answers |
| Read-your-writes | You see your own writes | Raju's new comment |
| Monotonic reads | No going back in time | Like counts do not jump backwards on refresh |
| Consistent prefix | Writes are seen in order, maybe late | Chat messages in order |
| Eventual | Copies match in the end | View counts |

**Cosmos DB's five levels** match these:
- **strong** (linearizable);
- **bounded staleness** (old by at most K versions or T time);
- **session** (read-your-writes and monotonic inside a session; the default);
- **consistent prefix**;
- **eventual**.

**Quorums, in plain words.** With N = 3 replicas:
- W = 2, R = 2: the 2 replicas you read share at least one with the 2 replicas that were written. So the read sees the newest version (pick the highest version number).
- W = 1, R = 1: fast, but a read may reach a replica that did not get the write.
- W = 3, R = 1: reads are fast and fresh. Writes fail if any replica is down.

```text
N = 3, W = 2, R = 2   →   R + W = 4 > 3   overlap guaranteed
Write lands on: A, B        Read asks: B, C   → B has the new version
```

The same overlap, as a picture:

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
- Quorum overlap alone does not make it linearizable. Readers can still disagree with concurrent writes, with "sloppy quorums" (stand-in servers) during failures, or with writes that partly failed. Read repair and anti-entropy (background comparing) fix replicas over time.
- W and R are a setting that trades write delay, read delay and availability.

**Red flags:**
- Treating "eventual consistency" as one thing, and not knowing the useful promises in between.

**Follow-up:** *R + W > N, yet a client read stale data. How?*

**Answer:** There are several ways:
- During a failure, a **sloppy quorum** saved the write on backup servers outside the usual N (hinted handoff). So the overlap promise did not hold.
- A write failed after reaching some replicas, and left a partial state.
- Two writes at once were solved by "last writer wins", but clocks were wrong, so the newer write was thrown away.
- The set of replicas changed while servers were joining or leaving.

**Follow-up:** *Pick N, R and W for like counts and for Drop stock.*

**Answer:**
- Like counts: N = 3, W = 1, R = 1 (or a counter service that merges later). It is fast and cheap, and slightly old is fine.
- Drop stock: do not use eventual quorums at all. Use a strongly consistent store with a single leader, so two buyers cannot both get the last pair. For example, an Azure SQL row with one atomic "subtract only if enough" step, or Cosmos DB with strong consistency and one write region.

**Follow-up:** *Why is causal consistency useful, concretely?*

**Answer:** It is the cheapest model that keeps conversations sensible. A reply never shows before the comment it answers. If "Raju unfollowed, then posted", others never see it the other way round. You can get it without global agreement, by tracking which event depends on which (for example with version vectors).

---

### Q28. Explain PACELC and how it changes design decisions.

> **The idea:** CAP only talks about a network split. **PACELC** adds that on normal days you still choose between a fast answer and the newest answer.

**Short answer:** PACELC says: if there is a **P**artition, choose **A**vailability or **C**onsistency. **E**lse (normal running), choose **L**atency or **C**onsistency. It matters because partitions are rare, but you pay the delay of strong consistency on **every request**.

**Full answer:**

**The daily trade-off.** Strong consistency across regions means far replicas must confirm a write before you confirm it. Say the round trip from Central India to West Europe is about 100+ ms. Every strongly consistent write pays that, partition or not. Weaker consistency confirms locally in a few milliseconds and copies in the background.

For example, Raju taps the heart on a video. Should he wait for a machine in West Europe before the heart turns red? No. But for the last pair of sneakers, the wait is right.

**Common types:**

| System style | During partition | Normal operation |
|---|---|---|
| Dynamo-style stores (eventual) | Available | Low delay |
| Single-leader SQL with sync replicas | Consistent | Consistent, pays delay |
| Cosmos DB | Depends on chosen level | Depends on chosen level |
| Spanner-style globally consistent databases | Consistent | Consistent, pays a small commit wait |

**PulseStream decisions:**
- **Profiles, posts, feeds:** PA/EL. Session consistency, many regions, fast local reads.
- **Drop stock and payments:** PC/EC. One official write region per Drop, strongly consistent. We accept the delay for a few hundred thousand checkout writes.
- **Creator earnings dashboard:** bounded staleness, a middle choice: "never more than 30 seconds behind".

**What great candidates add:**
- For each partition, you can put the **leader near its users** (EU Drops run from an EU region). This reduces the delay cost of strong consistency.
- PACELC is applied **to each kind of data**, not to the whole company.

**Red flags:**
- Talking only about the partition case.

**Follow-up:** *Can you have strong consistency and low latency globally?*

**Answer:** Not both at once for writes that need agreement between far regions. Physics sets a minimum delay. You can reduce the pain:
- keep each item's official copy in the region nearest its users;
- use strongly consistent reads only where needed;
- serve everything else from local, weaker replicas.

Systems with global strong consistency still pay agreement delay on writes.

**Follow-up:** *Explain this trade-off to a product manager in one sentence.*

**Answer:** "We can make every screen fully up to date everywhere at once, but every tap would be clearly slower. Or we can make it fast and let a like count be a second behind. Then we pay the slow but exact price only when someone buys limited stock."

**Follow-up:** *When is bounded staleness better than session or strong?*

**Answer:** When many readers in other regions need a **promised** limit on how old data is, but not exact real time. Examples: dashboards, leaderboards, global data that is read a lot, with a promise like "never more than 5 seconds old". It costs more than session, but has much less delay than strong across regions.

---

## Traffic shaping and fault tolerance

### Q29. Compare token bucket, leaky bucket, fixed window and sliding window rate limiting.

> **The idea:** Every rate limiter counts requests over time. The methods differ in how much memory they use and how they treat a sudden burst.

**Short answer:**
- **Fixed window** counts in each clock period. It is simple, but allows double bursts at the edges.
- **Sliding window log** saves the time of each request. It is exact but uses much memory.
- **Sliding window counter** mixes the current and last periods. It is accurate enough and cheap.
- **Token bucket** adds tokens at a steady rate and allows bursts up to the bucket size.
- **Leaky bucket** queues requests and releases them at a fixed rate, which smooths bursts.

**Full answer:**

| Algorithm | Memory per key | Bursts | Accuracy | Best for |
|---|---|---|---|---|
| Fixed window | One counter | Up to 2x at the edge | Rough | Simple quotas (per day) |
| Sliding window log | One timestamp per request | No burst at edges | Exact | Low traffic, strict limits |
| Sliding window counter | Two counters | Small | Close, good | General API limits |
| Token bucket | Tokens plus last refill time | Yes, up to bucket size | Good | APIs that allow short bursts |
| Leaky bucket | A queue | Made smooth | Good | Protecting a service that handles a fixed rate |

**The fixed window edge problem.** The limit is 100 per minute. A client sends 100 at 12:00:59 and 100 at 12:01:00. Both windows say "fine". But the server got 200 requests in two seconds.

"Each minute is correct," says Amit, backend engineer. "And the server still got double."

"The client doesn't care when our minute starts," says Suresh, SRE lead.

**Sliding window counter, in plain words:**
1. Keep counts for the current minute and the previous minute.
2. Estimate the last 60 seconds: current count + previous count × (the part of the previous window that is still inside the last 60 seconds).
3. Allow the request if the estimate is under the limit.

**Token bucket, in plain words:**
1. Each key has a bucket that holds up to B tokens. It gets r new tokens per second.
2. On a request, add the tokens for the time passed since the last refill (never more than B).
3. If there is at least one token, take it and allow the request. Otherwise reject it with 429.

**What great candidates add:**
- **Limits weighted by cost:** a search might cost 5 tokens and a profile read 1.
- Combine limits: per second (bursts) and per day (quota).

**Red flags:**
- Not knowing the fixed window edge problem.

**Follow-up:** *Which algorithm for the Drop checkout endpoint?*

**Answer:** A token bucket per user with a **small** bucket, so bursts are not worth abusing. Plus a global **concurrency** limit (how many run at once) or a leaky bucket in front of the stock service.

Then it only ever gets a rate it can handle. Bots are rejected per user, and the stock service gets a smooth, safe flow.

**Follow-up:** *The mobile app syncs 50 requests at once on launch and gets 429s. Fix?*

**Answer:** That burst is normal behaviour. Use a token bucket big enough for the launch burst, with a modest refill rate. Even better, give the app one batched sync endpoint. Limits should stop abuse, not punish normal clients.

**Follow-up:** *How do you limit by cost instead of count?*

**Answer:** Give each endpoint a cost in tokens. Or work it out: per result returned, per KB, or per model token for AI endpoints. Subtract that cost from the bucket. API Management and custom limiters can both count with weights. The response headers should tell clients how much budget is left.

---

### Q30. How do you build a distributed rate limiter with Redis?

> **The idea:** When many servers enforce one limit, they need one shared counter. The check and the update must happen as a single step, or two servers can both say yes.

**Short answer:**
- Keep each key's counter (or bucket state) in Redis.
- Update it **atomically** (in one unbreakable step) with a Lua script, so all app instances see the same limit.
- Use hash tags so one key's data lands on one cluster slot.
- Set TTLs so unused keys disappear.
- Decide in advance whether to fail open or closed.
- Keep some tokens locally when the Redis round trip becomes too slow.

**Full answer:**

**Why Redis:** it keeps data in memory and runs one command at a time per shard (so scripts are atomic). It answers in under a millisecond, and uses TTLs to clean up.

Two servers look at the same counter. "One request is left," reads the first. "One request is left," reads the second, at the same moment. Both say yes. So the look and the change must be one step.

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
| Time source | Pass the app's time, or use Redis `TIME` inside the script, so different client clocks cause no problem |
| Key layout | `rl:{userId}:{endpoint}` with a hash tag, so scripts with several keys stay on one slot |
| Failure | Fail open with a strict limit inside each process, except Drop checkout (fail closed) |
| Multi-region | A limit per region, sized to its share, instead of one global counter across oceans |
| Gateway option | API Management `rate-limit-by-key` and `quota-by-key` for partner APIs (check how your tier shares counters across units and regions) |

**What great candidates add:**
- Redis adds a round trip (~1 ms) to every limited request. At very high rates, **lease tokens locally**: each instance takes 100 tokens from Redis at once and uses them itself.
- One very busy API key becomes a hot key in Redis. Split its bucket into several sub-keys.

**Red flags:**
- The app reads and then writes, without an atomic step. Two instances both see "1 left" and both allow.

**Follow-up:** *At 500,000 requests per second, the extra Redis round trip is too expensive. What do you do?*

**Answer:** Use two levels. Each instance has its own local token bucket. It refills in batches from the global Redis budget every few hundred milliseconds.

Most decisions are local and free. Each instance calls Redis only a few times per second. You lose a little accuracy (a burst can go over by up to one batch per instance), but you save much delay and load.

**Follow-up:** *Rajesh wants one global limit of 1,000 Drop checkouts per second across three regions. How?*

**Answer:** One true global counter across regions adds cross-region delay to every checkout. Instead:
- give each region its own budget (say 500/300/200, based on expected traffic);
- a coordinator changes the shares every few seconds, based on real demand;
- each region enforces its own limit.

An exact global limit is not worth 100+ ms on every request. The stock system is still the real protection against overselling.

**Follow-up:** *The Redis node holding a popular partner's key is at 100% CPU. Why and what now?*

**Answer:** All of that partner's requests use one key on one shard. Split the bucket into N sub-buckets (`partner:{id}:0..7`), each with capacity/N, and pick one at random for each request. Or lease tokens locally, so this partner's traffic does not call Redis every time.

---

### Q31. How should retries work, and how do retries cause outages?

> **The idea:** A retry can fix a short fault. But when a service is already struggling, many retries add load and make it worse.

**Short answer:** Retry only **temporary** failures of **idempotent** operations (safe to repeat). Wait longer each time, with a random extra (**exponential backoff plus jitter**). Use a small maximum number of tries and a total time limit.

Retries cause outages because they add load to a service that is already in trouble (a retry storm). It is worst when several layers each retry. So set a retry budget, retry in one layer only, and let overloaded services refuse work (shed load).

**Full answer:**

**What to retry:**

| Retry | Do not retry |
|---|---|
| Timeouts, connection resets | 400 Bad Request, validation errors |
| 429 (after `Retry-After`) | 401 / 403 |
| 503, 502, some 500s | 404 (usually) |
| Throttling errors | Operations that are not safe to repeat and have no idempotency key |

**Backoff with "full jitter"** (a fully random wait):
```text
delay = random(0, min(cap, base × 2^attempt))
attempt 1: 0–200 ms, attempt 2: 0–400 ms, attempt 3: 0–800 ms (cap at, say, 5 s)
```
The randomness stops thousands of clients from retrying at the same moment.

**How retries multiply.** A request goes gateway → feed service → profile service → database. Say each layer retries 3 times. A short database problem can turn one user request into 3 × 3 × 3 = **27** database calls, just when the database is weakest.

How one request becomes 27 database calls:

```mermaid
flowchart LR
  u["1 user request"] --> g["Gateway<br/>up to 3 tries"]
  g -->|"3 calls"| f["Feed service<br/>3 tries each"]
  f -->|"9 calls"| p["Profile service<br/>3 tries each"]
  p -->|"27 calls"| d[("Database<br/>having a blip")]
```

Suresh sees the load on the database. "Who is attacking us?"

"We are," says Amit. "Three services, and each one only wanted to help."

**Protections:**
1. **Retry in one layer only:** usually the caller closest to the failing service.
2. **Retry budgets:** retries may not be more than, say, 10% of normal requests in a period.
3. **Pass the deadline down:** pass the time left to the next service. Do not retry if there is not enough time to finish.
4. **Server-side load shedding:** an overloaded service returns 503 quickly instead of timing out slowly.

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
- A timeout must be shorter than the caller's timeout. Otherwise retries happen after the user has given up.
- Hedged requests are similar to retries: send a second request after the p95 delay and take the first answer. They help slow tail requests, with the same risk of multiplying load.

**Red flags:**
- Retrying payment calls that are not safe to repeat, without idempotency keys.
- Retries with fixed delays and no jitter.

**Follow-up:** *Can you retry a payment request?*

**Answer:** Only with an **idempotency key**. The client creates a unique key for each payment attempt and sends it with every retry. The payment service saves the result under the key.

For repeats, it returns the same result and does not charge again. Without this, after a timeout you do not know if the charge happened, and a retry can charge twice. See [Idempotency, retries and sagas](#services-resilience).

**Follow-up:** *The database recovers after a 2-minute outage and immediately falls over again. Why?*

**Answer:** When it came back, every client and queue retried at once. That is a retry storm at the same moment, plus a backlog of waiting work.
- Jitter spreads the retries over time.
- A maximum backoff stops clients from hitting it too hard.
- The recovering service should accept traffic slowly (refuse part of it at first).
- Circuit breakers in callers let traffic back little by little in their half-open state.

**Follow-up:** *Three services each have retries configured. Which one should keep them?*

**Answer:** Usually the one that calls the failing service directly, because it knows if the error is temporary. Services above it should **not** retry the same failure. They should fail fast and pass an error (or a reduced response) upwards. Make this a platform default, so teams do not stack retries by accident.

---

### Q32. Explain circuit breakers and bulkheads.

> **The idea:** Both protect you from a slow service. A circuit breaker stops calling it for a while. A bulkhead keeps it from using all your resources.

**Short answer:**
- A **circuit breaker** watches calls to another service. When too many fail, it "opens" and fails at once for a while, instead of waiting for a broken service. Then it lets a few test calls through to see if the service is back.
- A **bulkhead** keeps resources (connection pools, threads, instances) separate for each service or type of work. So one slow service cannot use everything.

**Full answer:**

**Circuit breaker states:**

```mermaid
flowchart TB
  CL["Closed<br/>calls flow, failures counted"] -->|"failure rate over threshold"| OP["Open<br/>fail fast, no calls"]
  OP -->|"after break duration"| HO["Half-open<br/>a few trial calls"]
  HO -->|"trials succeed"| CL
  HO -->|"trials fail"| OP
```

**Typical settings:** open when more than 50% of at least 20 calls fail in a 30-second window. Stay open for 15 seconds. Then go half-open.

**Why it helps:** in the Chapter 8 crisis, the payment company slowed to 30-second responses.
- Without a breaker, every checkout thread waited 30 seconds. The thread pool and connection pool filled up. The whole API went down, even browsing, which does not need payments.
- With a breaker, checkouts fail fast with "payments are busy, try again shortly". Everything else stays healthy.

**Bulkheads, in plain words:** a ship's body is split into sections, so one leak does not sink the whole ship. In software:
- Separate **connection pools** (or `HttpClient` concurrency limits) for each service.
- Separate **instances** or **node pools** for critical and less important work (checkout and recommendations).
- Separate **queues** for each priority.

| Pattern | Protects against | What happens without it |
|---|---|---|
| Timeout | Slow calls | Threads wait for ever |
| Circuit breaker | Calling a broken service again and again | Wasted time, failure spreading |
| Bulkhead | One service using all shared resources | One slow service takes down everything |
| Load shedding | More work than the system can do | Everything gets slow, instead of some requests failing fast |

**What great candidates add:**
- A breaker needs a **backup plan**: cached data, a reduced response, a queued action or a clear error.
- There is one breaker per service (sometimes per endpoint), not one switch for everything.

**Red flags:**
- A circuit breaker with no timeouts. A breaker cannot count failures that never return.

**Follow-up:** *The breaker keeps flapping open and closed every few seconds. What's wrong?*

**Answer:** Possible causes:
- the limits are too sensitive for this traffic (a few failures in a small sample open it);
- half-open sends too much traffic to a service that is still sick;
- the service fails now and then.

Fixes: require a minimum number of calls before judging, use longer windows, send fewer test calls when half-open, and fix the service that is unstable.

**Follow-up:** *Should each instance have its own breaker, or should they share state?*

**Answer:** Usually each instance has its own breaker. It is simple, needs no shared service, and reflects that instance's own network path. Shared state adds another dependency and delay. With hundreds of instances, the load on the failing service still drops quickly, because each one opens on its own failures.

**Follow-up:** *What's the fallback for the payments breaker?*

**Answer:** There is no safe fake payment. Fail fast with a clear message and keep the cart reserved for a short time. For Drops, if the business agrees, you can put the order in a queue as "payment pending".

Process it when payments return and tell the user. The breaker's job is to protect the rest of the system and give users a fast, honest answer.

---

## Coordination, IDs and time

### Q33. How would you generate unique IDs at scale? Compare auto-increment, UUIDs, Snowflake and UUIDv7.

> **The idea:** Many servers must create IDs that never clash. The choice depends on size, sort order and whether the servers must coordinate.

**Short answer:**
- **Database auto-increment** is simple, but needs one central place and shows how much business you do.
- **Random UUIDs** (v4) need no coordination. But they are 128-bit and random, which is bad for index order.
- **Snowflake** IDs put a timestamp, a machine ID and a sequence number into 64 bits. They are small and sort by time. But you must give out machine IDs and handle clock problems.
- **UUIDv7** puts a millisecond timestamp before random bits. It sorts by time, needs no coordination, is a standard, and is 128-bit.

**Full answer:**

| Scheme | Size | Sortable by time | Coordination | Watch out |
|---|---|---|---|---|
| Auto-increment | 32/64-bit | Yes | Central database | Only one writer, breaks with sharding, shows business volume |
| UUIDv4 | 128-bit | No | None | Random inserts make B-tree indexes untidy (fragmented) |
| Snowflake | 64-bit | Yes (ms) | Machine IDs must be unique | Clock moving backwards |
| ULID | 128-bit | Yes (ms) | None | Not an RFC UUID version (string format) |
| UUIDv7 | 128-bit | Yes (ms) | None | Some databases sort it in unusual ways |

**Snowflake layout (the classic 64-bit version):**
```text
| 1 bit unused | 41 bits ms since custom epoch | 10 bits machine id | 12 bits sequence |
41 bits of ms ≈ 69 years · 1,024 machines · 4,096 ids per ms per machine
```

**The algorithm in plain words:**
1. Read the current time in milliseconds.
2. If it is the same millisecond as the last ID, add one to the sequence. If the sequence is full, wait for the next millisecond.
3. If time went backwards, refuse (or wait). Do not risk duplicates.
4. Join time, machine ID and sequence into one 64-bit number.

**PulseStream's choice:**
- Posts and comments use **Snowflake-style 64-bit IDs**. Keys stay small across billions of rows, and IDs sort by creation time for feeds.
- Machine IDs come from a lease table (a table that lends numbers) at startup.
- Other services use **UUIDv7** (`Guid.CreateVersion7()` in .NET 9 and later), where 128 bits is fine and needing no coordination matters more.

**What great candidates add:**
- Sortable IDs make "newest first" paging cheap (`WHERE id < @cursor ORDER BY id DESC`).
- SQL Server sorts `uniqueidentifier` in a different byte order from UUIDv7's timestamp layout. So UUIDv7 stored as `uniqueidentifier` is not in order in the SQL Server index. Test before you assume it. Or store it as `binary(16)`, or use `NEWSEQUENTIALID()`-style sequential GUIDs where they fit.

**Red flags:**
- Auto-increment IDs across shards (the same ID appears twice).
- Ignoring clock differences in time-based schemes.

**Follow-up:** *NTP steps a Snowflake node's clock back by 2 seconds. What happens?*

**Answer:** A simple generator might use old timestamps again. With the sequence reset, it can create **duplicate IDs**. Protection:
- remember the last timestamp;
- if the clock goes back a little, wait until it catches up;
- if it goes back a lot, refuse and alert.

On these servers, correct the clock slowly (slewing) rather than in one jump (stepping).

**Follow-up:** *Your JavaScript web client shows corrupted Snowflake IDs. Why?*

**Answer:** JavaScript numbers are 64-bit floating point. They can hold whole numbers exactly only up to 2⁵³. A 64-bit Snowflake ID loses its last digits when read as a number. Always send 64-bit IDs as **strings** in JSON.

**Follow-up:** *Competitors estimate PulseStream's daily orders from order IDs. How do you stop that?*

**Answer:** IDs in sequence show how much business you do. For public use, give out IDs that cannot be guessed (random, or an encrypted or hidden form of the internal ID). Keep sortable IDs inside. UUIDv7 still shows the creation time, so decide if that matters.

---

### Q34. How do distributed locks work, and what are fencing tokens?

> **The idea:** A distributed lock is a turn with a time limit. A paused holder may not know its turn has ended. A **fencing token** is a rising number that blocks its late writes.

**Short answer:** A distributed lock is a **lease**: a client holds it for a limited time, saved in a shared store, and must renew it. A lease cannot fully protect you. The holder can freeze (GC, or a paused VM) past the end of its lease.

It then wakes up and still thinks it holds the lock.

**Fencing tokens** fix this. Each new lock gets a bigger number. The protected resource rejects writes that carry an older number.

**Full answer:**

**Why "a lock with a timeout" is not enough:**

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

Without the token check, Worker A's late write would replace B's work without anyone knowing.

**Options on Azure:**

| Mechanism | How | Fencing |
|---|---|---|
| Blob lease | Take a lease on a blob (15–60 s, or with no end) and renew it often | Write only if the blob's ETag (version mark) still matches, or keep a token counter |
| Cosmos DB document | A lock document with owner and expiry, updated only if the ETag is unchanged | The document's version or a counter field works as the token |
| Azure SQL `sp_getapplock` | A lock in the database, tied to the session | Easy if the protected data is in the same database |
| Redis `SET key value NX PX` | Simple lease in Redis | Needs a separate token; a failover of a single Redis server can lose locks |

**The Redlock debate.** Redlock takes a lock on most of several separate Redis servers.
- Critics (especially Martin Kleppmann) say it depends on timing guesses (limited pauses and clock errors) and still needs fencing to be correct.
- Its author says it is safe under its stated assumptions.

The practical lesson: for **efficiency** (avoiding the same work twice), a simple lease is fine. For **correctness** (never damage data), you need fencing at the resource, or a coordinator based on consensus.

For example, two workers make the same preview picture. You lose a minute of work and nothing else. But if two workers write the same result file, the older result can win, and nobody notices.

**The best lock is no lock.** Split the work so each item has one owner (Service Bus sessions, Event Hubs partitions). Or make the operation safe to repeat, using writes that happen only if a condition is true.

**What great candidates add:**
- Say whether the lock is for efficiency or for correctness.
- Renew the lock well before it ends, and stop the work if renewal fails.

**Red flags:**
- "Use Redis SETNX" with no expiry, no fencing and no plan for failure.

**Follow-up:** *The lock holder freezes for 30 seconds in garbage collection. Walk me through what happens with and without fencing.*

**Answer:** Its lease ends. Another worker takes the lock and starts writing.
- **Without fencing:** the frozen worker wakes up, still thinks it owns the lock, and writes old results over the new owner's work.
- **With fencing:** its writes carry an older token, so storage rejects them. The worker sees this and stops.

**Follow-up:** *Your single Redis primary fails over to a replica. What happens to locks?*

**Answer:** Replication is asynchronous. So a lock written to the old primary may not have reached the replica. After failover, another client can take the "same" lock, and now there are two holders. That is why Redis locks are fine for efficiency but need fencing (or a different coordinator) for correctness.

**Follow-up:** *How would you avoid the lock entirely for the creator-payout job?*

**Answer:** Make the job safe to repeat and conditional.
- Each payout row has a state (`Pending → Paid`), updated only if `WHERE state = 'Pending'`.
- The payment call uses one idempotency key for each payout.

Two runs at the same time cannot both move a row from Pending. A repeated payment call is stopped by the key. The lock then only saves work; it is not what keeps you safe.

---

### Q35. How does leader election work, and how do you avoid split brain?

> **The idea:** Some jobs need exactly one server in charge. Election picks that server. You must also stop an old leader from acting when it still thinks it leads.

**Short answer:** Leader election makes one server responsible for a job (a scheduler, a single writer). Servers compete for a **lease** in a strongly consistent store. Or they run a consensus protocol (a way to agree) such as **Raft**, where a leader needs votes from a **majority**.

Split brain (two leaders) is prevented by majorities, lease expiry with a safety margin, and fencing tokens on everything the leader changes.

**Full answer:**

**PulseStream's crisis (Chapter 9):** during a short network problem, two instances of the payout scheduler both thought they were leader. Both started the nightly creator payouts. Idempotency keys stopped double payments, but it was close.

**Approaches:**

| Approach | How | Notes |
|---|---|---|
| Lease in a shared store | Whoever holds and renews the lease is leader | Blob lease, Cosmos DB document with ETag, Kubernetes `Lease` objects |
| Consensus service | Raft/ZAB-based services (etcd, ZooKeeper) choose leaders by majority vote | Kubernetes and many databases are built on this |
| Database row | `UPDATE leader SET owner=@me, expires=@t WHERE expires < now()` | Simple; the database must be strongly consistent |
| Avoid it | Split the work so each part has one natural owner | Often the best answer |

**Raft in plain words:**
1. Servers start as followers. If a follower hears no heartbeat (regular "I am alive" message) from a leader for a random time, it becomes a **candidate** in a new **term** (election round).
2. It votes for itself and asks the others for votes. Each server votes once per term.
3. A candidate with votes from a **majority** becomes leader and sends heartbeats.
4. The leader adds client commands to its log and copies them. An entry is **committed** (final) once a majority has saved it.
5. A server that sees a higher term steps down. Two majorities always share a server, so two leaders cannot both be confirmed in one term.

A Raft server moves between three roles:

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
- An old leader may still **act** after a new one is elected, because it does not know yet. Fencing tokens (the term number) stop its actions from working.
- Fast elections against stability: short timeouts switch quickly, but cause useless elections under heavy load.

**Red flags:**
- "The first node to start is the leader."

**Follow-up:** *A partition isolates the current leader. It still thinks it's leader. What happens?*

**Answer:** The side with the majority elects a new leader in a higher term.
- In a Raft system, the old leader cannot get a majority, so its writes are not committed.
- In a lease-based system, it must stop when its lease ends (and should stop a safety margin **before** that).
- Fencing tokens reject anything it tries later.

**Follow-up:** *Why can't you run a majority-based election with two nodes?*

**Answer:** If they lose contact, neither side has a majority (1 of 2). So neither can safely become leader. If you let either side win, both might. Use three servers (or two plus a small "witness" server in a third failure area).

**Follow-up:** *How long should the lease be?*

**Answer:** Long enough that normal pauses and short network problems do not cause false switches (several heartbeat intervals). Short enough that a real failure does not stop the job for too long. For a nightly payout scheduler, 30–60 seconds is fine.

For a database leader, much shorter, with tuned timeouts. In both cases, the leader stops working before the lease would end.

---

### Q36. Why can't we just use timestamps to order events? Explain Lamport clocks and vector clocks.

> **The idea:** Each machine has its own clock, and clocks disagree a little. Logical clocks count events instead, so a cause comes before its effect.

**Short answer:** Clocks on machines drift and get corrected (by NTP, the time sync service). So timestamps from different machines cannot reliably order events that happen close together.
- **Lamport clocks** are counters. They give an order that respects cause and effect, but cannot tell if two events happened independently (concurrently).
- **Vector clocks** keep one counter per server. They **can** find concurrent events, but they are bigger.

**Full answer:**

**PulseStream's crisis:** a reply appeared above the comment it answered. The reply's server clock was 300 ms behind the clock of the comment's server.

So the screen said "Yes, in blue too!", and under it "Do you have them in blue?" Priya looked like somebody who can read minds.

**Lamport clock, step by step:**
1. Each server keeps a counter that starts at 0.
2. Before each local event, add one.
3. Send the counter with every message.
4. When you receive a message, set your counter to max(yours, received) + 1.

The promise: if A **caused** B (A happened before B), then L(A) < L(B). The other way is not true. L(A) < L(B) does not mean A caused B; they may be unrelated.

**Vector clock, step by step:**
1. Each server keeps a list (vector) with one counter per server.
2. On a local event, add one to your own counter.
3. Send the whole list with each message.
4. On receiving, take the larger value in each position, then add one to your own counter.

To compare two vectors: if every number in V1 ≤ the number in V2 (and at least one is smaller), then V1 happened before V2. If neither is bigger in every position, the events were **concurrent**. This is a real conflict that you must solve.

```text
Node A: [A:1, B:0]  — Raju edits his bio on his phone (via region A)
Node B: [A:0, B:1]  — Raju edits his bio on his laptop (via region B)
Neither dominates → concurrent edits → conflict to resolve (or merge)
```

| | Wall clock | Lamport | Vector clock |
|---|---|---|---|
| Size | One number | One number | One number per server |
| Orders cause and effect | Not reliably | Yes | Yes |
| Detects concurrency | No | No | Yes |
| Used for | Display, rough order | One order for everything, logs | Finding conflicts in copied data |

**In practice:** many systems use **hybrid logical clocks** (real time plus a logical counter). They stay close to real time and still respect cause and effect. For PulseStream's comments, the fix was simpler. Each reply carries its parent's ID. The screen puts replies after their parent, whatever the timestamps say (the structure gives the order).

**What great candidates add:**
- "Last writer wins" using real clocks silently drops one of two concurrent updates. That is fine for a "last seen" time, and dangerous for a cart.

**Red flags:**
- "NTP keeps clocks in sync, so timestamps are fine."

**Follow-up:** *Why isn't NTP good enough?*

**Answer:** On a good day, NTP keeps clocks within a few milliseconds. But clocks drift, network delays differ in each direction, VMs pause and clocks get corrected (even backwards). So you cannot reliably order two events a few milliseconds apart on different machines. For cause and effect, you need logical order, not clock time.

**Follow-up:** *Vector clocks with 100 million clients would be enormous. How do real systems cope?*

**Answer:** They count per **replica**, not per client (version vectors with a few entries, one per replica or region). They also remove old entries, or use dotted version vectors. Clients carry a small piece of context, not a list of 100 million numbers.

**Follow-up:** *How does last-writer-wins lose data?*

**Answer:** Two writes happen at the same time: Raju adds item X to his cart on his phone and item Y on his laptop. They reach different replicas. Last-writer-wins keeps the one with the later timestamp and throws the other away.

A merge (joining both sets, or a CRDT, a data type made to merge) keeps both. Use last-writer-wins only when losing one update is acceptable.

---

## Blobs, search and pipelines

### Q37. How do you design large file uploads? Why upload directly to blob storage with SAS?

> **The idea:** Large files would use up your API servers. So the API only gives permission, and the file goes straight to storage.

**Short answer:** Do not send large files through your API servers.
1. The API checks that the upload is allowed and gives the client a short-lived, limited **SAS URL** (a signed link) for one blob (file in cloud storage).
2. The client uploads **directly** to Blob Storage in pieces (blocks), and can continue after failures.
3. A **blob-created event** starts processing (virus scan, converting the video).
4. The item is then marked ready.

**Full answer:**

**PulseStream's crisis (Chapter 10):** creators uploaded 2 GB videos through the API. Each upload used an API instance's connection and bandwidth for minutes. A few hundred uploads at the same time left nothing for other work.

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

**The steps in plain words:**
1. The client asks the API for permission and sends the file size and content type.
2. The API checks the user, quota and type. It creates an upload record (`Pending`). It gives a **user delegation SAS** (signed with Entra ID sign-in details, not account keys) for **one blob path**, with **create/write only**, that expires soon.
3. The client splits the file into blocks (say 8 MB). It uploads them at the same time with **Put Block**, and retries each failed block by itself.
4. The client finishes with **Put Block List**. Before that, the blob does not exist. Unfinished blocks are deleted automatically after a while.
5. **Event Grid** sends `BlobCreated`. The pipeline checks size and type and scans for malware (Defender for Storage can scan uploads). It converts the video and marks the record `Ready`. It uses FFmpeg on Container Apps jobs or Batch, because Azure Media Services was retired.
6. Users get the processed files through **Front Door**, never the raw upload.

**What great candidates add:**
- A SAS cannot set a maximum size. So check after upload and delete files that break the rules. Keep quotas in the API's upload record.
- Lifecycle rules delete abandoned and raw files.

**Red flags:**
- Sending uploads through app servers "for security".
- A SAS signed with the account key, with a long life and wide permissions.

**Follow-up:** *A user uploads 50 GB of junk using a valid SAS. How do you limit abuse?*

**Answer:**
- Keep SAS lifetimes short and limited to one path.
- Give them only after quota checks.
- Check the size and type of the finished blob on the `BlobCreated` event. If it is over the limit, delete it and flag the account.
- Limit how many SAS links each user can get.
- Count storage against the user's quota.

Unfinished blocks expire on their own.

**Follow-up:** *The upload fails at 70% on a train. How does the client resume?*

**Answer:** The client keeps its list of block IDs. It asks the service (or reads the blob's uncommitted block list) which blocks are already there. It uploads only the missing ones, then finishes with the full list. If the SAS expired, it asks for a new one for the same blob path.

**Follow-up:** *A SAS URL leaks in a screenshot. What's the damage, and how do you limit it?*

**Answer:** Anyone with it can write to that one blob until it expires. The damage is limited because:
- it covers one path only, and only writing;
- it expires soon;
- processing rejects anything unexpected.

With a user delegation SAS, you can also cancel it by revoking the user delegation key. Never give clients SAS tokens that can read, list or delete.

---

### Q38. How does full-text search work? What is an inverted index?

> **The idea:** A search engine builds a list of words and the documents that contain each one. Then it looks up words instead of reading every row.

**Short answer:** An inverted index links each **term** (word) to the list of documents that contain it (a posting list). It is like the index at the back of a book, which links words to page numbers.

A query looks up the list for each term and combines them. Then it ranks the results (often with BM25). That is why search engines answer in milliseconds, while `LIKE '%word%'` reads every row.

**Full answer:**

**Building the index:**
1. **Tokenise:** split text into words ("Limited-edition sneakers!" → "limited", "edition", "sneakers").
2. **Normalise:** make lowercase, remove accents, maybe stem (cut to the root word: "sneakers" → "sneaker") and drop stop words (very common words).
3. **Index:** for each term, save the IDs of documents that contain it. Often also save positions (for phrase searches) and counts (for ranking).

```text
"sneaker"  → [doc 12, doc 98, doc 451, …]
"limited"  → [doc 12, doc 77, doc 451, …]
Query "limited sneaker" → intersect → [doc 12, doc 451, …] → rank by BM25
```

Indexing and searching, from start to end:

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

**Why `LIKE '%sneaker%'` is slow:** a B-tree index is sorted by the start of the value. A wildcard at the start means the index cannot be used, so the database reads every row.

**Ranking, in plain words (BM25):** a document scores higher when:
- the search word appears often in it;
- the word is rare across all documents.

A very long document gets a little less.

**On Azure AI Search:**
- You define an index with an analyzer for each field (language analyzers handle stemming).
- Scoring profiles give more weight to some fields or to newer items.
- **Partitions** split the index, for size and speed of adding data.
- **Replicas** add query capacity and availability.
- Data arrives through push APIs or indexers (from Cosmos DB, SQL, Blob).

PulseStream indexes video titles, descriptions, hashtags and creator names, updated from the Cosmos DB change feed. For search by meaning (semantic and vector search), see [Semantic search and vector stores](#azure-semantic-search).

**What great candidates add:**
- Search indexes are **eventually consistent** read copies. Design the screen for a short delay between posting and being searchable.
- Forgiving spelling mistakes (fuzzy queries) and autocomplete (edge n-grams or suggesters) are separate features, each with its own cost.

**Red flags:**
- Using the main database for full-text search at large scale.

**Follow-up:** *A creator posts a video and can't find it in search for 30 seconds. Bug?*

**Answer:** This is expected. The index is filled later, in steps (change feed → indexer → index refresh). To reduce the delay, push new posts directly into the index.

Show "your post is being processed" on screen. Never use search as the true source for "does this exist". If the delay grows to minutes, check the indexer's backlog.

**Follow-up:** *How do you support "sneakrs" finding "sneakers"?*

**Answer:** Use fuzzy matching (allow a few letter changes; it costs more). Add spelling suggestions for common mistakes, and synonym lists for brand nicknames. Use fuzzy search only when the exact search finds little, to control cost.

**Follow-up:** *In Azure AI Search, when do you add partitions vs replicas?*

**Answer:** Add **partitions** when the index is too big or adding data is too slow (they split the data). Add **replicas** when there are too many queries or they are slow, and for availability (you need several replicas for a read SLA; check current requirements). Both multiply the cost (search units = partitions × replicas).

---

### Q39. Batch vs stream processing: how do you choose?

> **The idea:** **Batch** processing waits and handles a large set at once. **Stream** processing handles events as they arrive. Choose by how fresh the answer must be.

**Short answer:**
- **Batch** processes a fixed set of data on a schedule. It is simple, complete and cheap per record, but results are late.
- **Stream** processes events all the time, as they arrive. Results come in seconds. But you must handle event time, late data, stored state and "exactly once" problems.

Choose by how fresh the answer must be. Usually you use both.

**Full answer:**

| | Batch | Stream |
|---|---|---|
| Input | Fixed set (yesterday's events) | Never ends (events as they arrive) |
| Delay | Minutes to hours | Milliseconds to seconds |
| Correctness | Easy to calculate again | Harder: late and out-of-order events |
| Cost model | Heavy compute for a while, then nothing | Always running |
| PulseStream use | Nightly creator payouts, monthly reports, model training | Trending videos, live view counts, fraud signals during Drops |
| Azure | Data Factory, Databricks jobs, Fabric pipelines | Event Hubs + Stream Analytics, Databricks Structured Streaming, Fabric Real-Time Intelligence |

For example, Priya wants to see her viewers now, and a number that's a little wrong is fine. Her payout can wait until the night, but then it must be exact.

**Main streaming ideas:**
- **Windows** (time groups): tumbling (fixed, no overlap: views per minute) and hopping (overlap: views in the last 5 minutes, updated every minute). Also sliding, and session (a burst of activity by one user).
- **Event time and processing time:** a phone with no signal in a tunnel sends events late. Group by when the event happened, not when it arrived.
- **Watermarks:** "we believe all events up to 12:04 have arrived". This decides when a window can close.
- **State and checkpoints:** counts in progress are saved at checkpoints, so a restart does not lose them or count them twice.

**Architectures:** **lambda** has separate batch and fast layers, and merges them. **Kappa** has one streaming pipeline, and recalculates history by reading the log again. Event Hubs Capture writes raw events to the data lake. So PulseStream can stream live numbers and also recalculate history in batch.

**What great candidates add:**
- Streaming results are often **roughly right first, and corrected later** by a batch job.
- Keep the raw events (data lake), so you can rebuild any result after a bug.

**Red flags:**
- "Stream everything", with no answer for state, late data and cost.

**Follow-up:** *Events arrive after their window has closed. What happens?*

**Answer:** It depends on the settings. They are dropped, or added to the window if they are inside the allowed lateness, or sent as corrections (updating the earlier result). Choose an allowed lateness that covers most late events (measure how late devices are). Let the nightly batch produce the official numbers.

**Follow-up:** *A bug miscounted trending for three days. How do you fix the history?*

**Answer:** Fix the code, then process the events again. Either read them from the event log (Kafka or Event Hubs, if it still keeps three days) into a new output. Or recalculate in batch from the raw events that Capture wrote to the data lake.

Then switch to the corrected output. That is why you keep raw events that never change.

**Follow-up:** *Do you need both batch and streaming?*

**Answer:** Often yes, because they answer different questions. Streaming answers "what is happening now". Batch answers "what is exactly right" (money, reports). If one pipeline with a replayable log (kappa) can do both, that is simpler. But payouts usually still deserve a separate batch job that can be audited.

---

## Disaster recovery

### Q40. What's the difference between RPO and RTO, and how do they drive your DR design?

> **The idea:** These two targets answer two questions. How much recent data can you lose? How long can you be down? Lower targets cost more.

**Short answer:**
- **RPO** (recovery point objective) is how much data you can afford to lose, measured in time ("up to 5 seconds of writes").
- **RTO** (recovery time objective) is how long you can afford to be down ("back within 15 minutes").

A lower RPO needs more synchronous copying. A lower RTO needs more standby capacity and automation. Both cost money, so set them for each system, not for the whole company.

**Full answer:**

**The strategies:**

| Strategy | How | Typical RPO | Typical RTO | Cost |
|---|---|---|---|---|
| Backup and restore | Restore from backups in another region | Hours | Hours to a day | Lowest |
| Pilot light | Data copied; very little compute ready | Seconds to minutes | Tens of minutes to hours | Low |
| Warm standby | A smaller full system running in region 2 | Seconds | Minutes | Medium |
| Active-active | All regions serve traffic | Near zero for local writes | Seconds (change routing) | Highest, plus conflict handling |

"Nothing lost and never down," says Rajesh. "For everything, please."

"Then we pay the last line of this table for the analytics too," says Suresh. "Who needs those at three in the night?"

The four strategies placed by cost and speed of recovery (our judgement, not measurements):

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
| Drop checkout and payments | ~0 for confirmed orders | Minutes | Azure SQL with zone redundancy and a failover group to a second region; orders are confirmed only after they are safely saved |
| Feeds, profiles, posts | Seconds | Seconds | Cosmos DB in many regions; Front Door sends traffic around a failed region |
| Video files | Minutes | Minutes | Geo-redundant storage (copied to another region, with read access there), plus files cached at the edge |
| Analytics | Hours | A day | Rebuild from the data lake |

**On Azure:**
- Availability zones protect against the failure of one data centre inside a region (often the most common case).
- Region pairs and geo-replication protect against a disaster in a whole region.
- SQL **failover groups** give one stable address across regions.
- Cosmos DB offers failover managed by the service or by you.
- GRS/RA-GRS/GZRS copy storage.
- Azure Site Recovery copies VMs.

See [Multi-region and disaster recovery](#sd-multi-region).

**What great candidates add:**
- A disaster recovery (DR) plan that was never tested is only a hope. Practise failover regularly.
- Copying across regions is usually asynchronous. So the real RPO is the replication lag at the moment of failure.

**Red flags:**
- "RPO zero and RTO zero for everything."
- Not mentioning testing.

**Follow-up:** *Can you get RPO zero across regions?*

**Answer:** Only with synchronous copying across regions. This adds the round trip between regions to every write. It can also hurt availability if the other region cannot be reached.

Most teams accept a few seconds of RPO for most data. They use synchronous methods (or business checks, such as asking the payment company for the status again) only for the few things that must never be lost.

**Follow-up:** *Who decides to fail over, a script or a human?*

**Answer:** For stateless routing (Front Door moving traffic away from a sick region), make it automatic. For a database failover that might lose recent writes, a person often decides, with a written guide and a time limit. A wrong failover costs data and risks split brain. Automate the steps, and decide the rules in advance.

**Follow-up:** *After failover, the old region comes back with writes that never replicated. What now?*

**Answer:** Do not let it come back as a writer. Make it a new secondary (backup copy). Take out its writes that were never copied and check them.

Replay them if they are safe and still useful, or review them with the business (orders, payments). That is why every write should carry IDs and timestamps that make this possible.

---

## Rapid-fire round

Say each answer aloud and add one sentence that starts with "because".

| Question | One-line answer |
|---|---|
| What does a virtual node fix? | Uneven parts of the ring and uneven movement of keys |
| Cosmos DB's default consistency level? | Session |
| Why delete a cache key instead of updating it? | Deletes are safe in any order; updates at the same time are not |
| Bloom filter: false negatives possible? | No, only false positives |
| What does `R + W > N` guarantee? | Read and write groups share at least one replica |
| Why add jitter to backoff? | So clients do not all retry at the same moment |
| Half-open breaker state? | A few test calls to check recovery |
| Snowflake IDs in JSON? | Send them as strings |
| What keeps a lock safe if the holder freezes? | The resource checks fencing tokens |
| RPO vs RTO in five words? | Lost data; time being down |

## Summary

- Say where a design breaks, not only how it works.
- Choose shard keys and splitting rules early, because moving data is hard.
- Protect the database from cache misses, retries and slow services.
- Pick consistency for each feature, and remember it affects speed.
- A lock or a leader needs a way to block old holders.

## Next steps

- [Interview bank · Tier 3, staff and principal](#sd-interview-tier3)
- [Interview bank · Tier 1, core building blocks](#sd-interview-tier1)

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
- Microsoft Learn:
  Cosmos DB partitioning, hierarchical partition keys and consistency levels; Azure SQL read scale-out and failover groups;
  Azure Managed Redis; Blob Storage leases, user delegation SAS and block blobs;
  Event Grid blob events; Defender for Storage malware scanning;
  Azure AI Search partitions, replicas and analyzers; Event Hubs Capture; Azure Stream Analytics windowing;
  .NET resilience (`Microsoft.Extensions.Http.Resilience`) and `HybridCache`.

**Next:** [Interview bank · Tier 3, staff and principal](#sd-interview-tier3) (Q41–Q58).
