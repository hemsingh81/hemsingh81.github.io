---
title: Chapter 6 · Distributed caching
track: System Design
date: 2026-12-01
summary: How caches make PulseStream fast, and how they nearly took it down — cache-aside to refresh-ahead, TTLs and invalidation, stampedes, penetration, avalanches, hot keys, eviction policies and Redis topology, with an Azure Managed Redis blueprint and .NET code.
---

## In short

A cache keeps a copy of expensive-to-get data somewhere fast, so most requests never reach the database. It's the cheapest performance win in system design, and one of the most dangerous: when a busy cache **misses all at once**, the database behind it gets the full force of traffic it was never sized for. This chapter covers where to cache, the five caching patterns, how to expire and invalidate, the four classic cache failures (**stampede, penetration, avalanche, hot keys**) and how to survive each one on Azure.

> **Related tracks:** [Azure Services Field Guide: Ch 4 · Relational, NoSQL and caching databases](#azs-databases); [RAG and LLM Applications: Ch 11 · Multimodal RAG, latency engineering and production resilience](#rag-multimodal-latency).

## The scaling crisis

**Year 2, autumn. 6.5 million users.**

After [Chapter 5](#sd-storage-engines), PulseStream's data lives in the right stores. Reads are the problem now: the home feed, profile pages and post pages are read about **200 times** for every write. Sid (Siddharth Nair, backend engineer #1) put **Azure Managed Redis** in front of Cosmos DB months ago, using the simplest pattern there is: look in the cache, and on a miss, read the database and store the result for 60 seconds. Hit ratio: 97%. Everyone's happy.

Then came Thursday.

**19:58.** The big screen in the Pune office shows the Redis dashboard: hit ratio **97.1%**, Cosmos DB idling at a fifth of its throughput. Ishaan, from the doorway: "She posts at eight. Push goes to eight million phones." Sid doesn't look up. "Cache is warm. We're fine." Ira, who has heard that before, pulls her chair closer.

**20:00:00.** Anushka Rathore, now at 8 million followers, posts the trailer for her biggest Drop. Push notifications go out. Within ten seconds, her post page is being requested **180,000 times a second**.

**20:00:01.** The first request misses; the post isn't cached yet. It reads Cosmos DB (about 15 ms) and caches the result. In those 15 ms, about 2,700 other requests also missed and also went to the database. Ugly, but survivable.

**20:01:01.** The cache entry **expires**. All 180,000 requests in the next 15 ms window miss together. They all ask Cosmos DB for the same document at the same time. Cosmos DB returns **429 Too Many Requests** for the partition. The app retries. The retries miss too. API latency goes from 40 ms to 8 seconds.

> **Tanvi Reddy (database engineer), on the incident call:** "We're not getting more traffic than a minute ago. We're getting the *same* traffic, just without the cache in front of it. For one key."

**20:03.** Gauri Patil (network and edge engineer) spots a second fire: **30,000 requests a second** for post IDs that don't exist, like `/posts/9999999999` and `/posts/abc123`, all from a few thousand IPs. Scrapers guessing IDs. Every one misses the cache (there's nothing to cache), and every one hits the database.

**20:09.** Sid pins Anushka's post in the cache with no expiry. The database recovers. The bots are blocked at the edge.

**00:00:00, that night.** The nightly "cache warm-up" job, written months ago, had loaded **2 million** popular posts at midnight the day before with a **24-hour TTL**. At midnight they **all expire in the same second**. A smaller wave of misses hits the database, and night-shift on-call gets paged.

**Friday, 10:00.** The post-mortem.

> **Ira Deshpande (CTO):** "So the cache worked perfectly 97% of the time, and the other 3% nearly killed us."
>
> **You:** "Three different ways. A **stampede**: thousands of requests rebuilding the same expired key at once. **Penetration**: requests for keys that can never be cached. And an **avalanche**: millions of keys expiring together. Same cache, three failure modes."
>
> **Ishaan Kapoor (CEO):** "Can we just buy a bigger Redis?"
>
> **Sid:** "A bigger Redis wouldn't have helped once. Every one of these was the cache *missing*, not the cache being slow."

> **Aha!** A cache doesn't reduce the traffic your system can receive. It reduces the traffic your **database** usually receives. The danger is the word "usually". Design for the moment the cache isn't there.

## The core mechanism in plain English

### 1. Why cache: the numbers

**In plain English:** a cache is a small, fast copy of data that lives somewhere slow. You pay for the slow trip once and reuse the answer many times.

**The everyday analogy:** a chef keeps chopped onions and stock within arm's reach of the stove instead of walking to the cold store for every dish. Where the analogy breaks: the cold store never refuses a chef. A database does, the moment every chef runs there at once.

From [Numbers every engineer should know](#sd-numbers), roughly:

| Read from | Typical latency |
|---|---|
| Memory in the same process | \~100 nanoseconds |
| Redis in the same Azure region | well under 1 ms to a few ms, network included |
| A database point read, same region | a few ms to tens of ms |
| A database query with joins or scans | tens to hundreds of ms |
| Another region | tens to hundreds of ms of network alone |

The maths of a cache in front of a database:

```text
h  = hit ratio (fraction of reads served by the cache)
Tc = cache latency,  Td = database latency

average read latency = Tc + (1 - h) x Td
database read load   = total reads x (1 - h)

With Tc = 1 ms, Td = 20 ms, 200,000 reads/s:
  h = 0.90 -> avg 3.0 ms, database sees 20,000 reads/s
  h = 0.99 -> avg 1.2 ms, database sees  2,000 reads/s
  h = 0.999 -> avg 1.02 ms, database sees   200 reads/s
```

> **Aha!** Every extra "nine" of hit ratio cuts database load by **ten times**. That's why caches are addictive, and why a cache that suddenly drops from 99% to 0% multiplies database load by **100**.

**Worked example: Thursday in numbers.** At 200,000 reads a second and 97% hits, Cosmos DB sees 6,000 reads a second. For the one key that expired at 20:01:01, the hit ratio was briefly **0%**. The fleet-wide dashboard barely moved while one partition took 180,000 requests a second.

> **Boundary check:** a cache only helps reads that **repeat** within the TTL. Data read once gets nothing but an extra hop. And the average hides the danger: 97% across the fleet says nothing about the one key that matters right now.

**Edge cases and exceptions:**

- **Cold start.** After a deploy, restart or failover, `h` is 0 and the database takes everything. Warm the hottest keys before taking traffic.

### 2. Where to cache: the layers

**The everyday analogy:** milk in your fridge, at the corner shop, at the wholesale market and at the dairy. The fridge is fastest, but if the dairy recalls a batch, you hear last. Where the analogy breaks: your fridge holds only your milk. A shared edge cache holds everyone's, which is why personalised data must never land there.

A request can be answered at many points on its way to the database. The earlier, the cheaper.

```mermaid
flowchart TB
  B["Browser and app cache<br/>Cache-Control headers"]
  E["Edge: Azure Front Door<br/>cached responses near the user"]
  G["Gateway: API Management<br/>response caching policies"]
  L1["App memory: L1 cache<br/>per instance, microseconds"]
  L2["Distributed cache: L2<br/>Azure Managed Redis, shared"]
  DB["Database<br/>with its own buffer pool in memory"]
  B --> E --> G --> L1 --> L2 --> DB
```

| Layer | What to cache there | Shared by | Invalidation |
|---|---|---|---|
| Browser / app | Static assets, avatars, "my profile" for a few seconds | One user | `Cache-Control`, versioned URLs |
| Edge (Front Door) | Images, video thumbnails, public pages, public API GETs | Everyone near that edge | TTL, purge API, versioned URLs |
| Gateway (APIM) | Public, identical API responses | All callers of that API | TTL |
| App memory (L1) | Very hot, small, read-mostly data (Anushka's post, feature flags) | One app instance | Short TTL, pub/sub invalidation |
| Distributed (L2, Redis) | Posts, profiles, feeds, sessions, counters | All instances | TTL, explicit delete, events |
| Database buffer pool | Recently used pages | The database | Automatic |

The rule: **cache as close to the user as the data's privacy and freshness allow.** Public, rarely changing data goes to the edge. Per-user data can't go to a shared edge cache (unless you're very careful with keys and headers), so it lives in Redis.

> **Watch out!** Caching a **personalised** response at a shared layer is a classic data leak: one user's page served to another. Never cache responses that depend on the caller at the edge or gateway unless the cache key includes the identity (and even then, prefer not to).

**Worked example: Kunal opens Anushka's post.** The thumbnail comes from the Front Door edge near Pune. The post JSON comes from his API instance's L1 in microseconds. The comment count comes from Redis in about a millisecond. Only "have I liked this?", which is his alone, reaches Cosmos DB.

> **Boundary check:** staleness **adds up** across layers. With 60 seconds at the edge, 60 in Redis and 5 in L1, a caption edit can take about 125 seconds to reach everyone unless invalidation reaches every layer. Each layer is one more place to purge.

**Edge cases and exceptions:**

- **A response with `Set-Cookie`** cached at the edge hands one user's cookie to the next. Strip it, or don't cache that route.
- **`Vary: User-Agent`** splits one page into thousands of entries. Vary only on what really changes the response.

### 3. The five caching patterns

**In plain English:** the five patterns answer two questions. Who loads the cache on a miss? And on a write, which copy changes first?

**The everyday analogy:** a restaurant pass. In **cache-aside**, the waiter checks the pass and, if the dish isn't there, walks to the kitchen. In **read-through**, the waiter only talks to the pass, and the pass orders from the kitchen. **Write-through** is the chef updating the menu board and the recipe book before saying "done". **Write-behind** is orders jotted on a notepad and taken to the kitchen in batches: lose the notepad, lose the orders. **Refresh-ahead** is the baker starting the next tray before this one empties.

#### Cache-aside (lazy loading)

The application manages the cache itself. It's the most common pattern and the one PulseStream used.

**Algorithm:**

1. Read: look up the key in the cache.
2. Hit: return it.
3. Miss: read from the database, **store it in the cache with a TTL**, return it.
4. Write: write to the database, then **delete** the cache key (don't update it; see section 9).

```mermaid
sequenceDiagram
  participant A as App
  participant C as Cache
  participant D as Database
  A->>C: GET post 42
  C-->>A: miss
  A->>D: read post 42
  D-->>A: post data
  A->>C: SET post 42 with TTL 60s
  Note over A,C: next reads hit the cache until the TTL ends
```

#### Read-through

The **cache** loads from the database on a miss; the application only talks to the cache. Same flow, but the loading logic lives in a cache library or service (in .NET, `HybridCache.GetOrCreateAsync` gives you read-through semantics in your own process).

#### Write-through

Every write goes **to the cache and the database together**, synchronously, before the write is acknowledged.

**Algorithm:**

1. Write the new value to the database.
2. Write the same value to the cache.
3. Acknowledge.

Reads are always warm for recently written data. The costs: every write is slower (two writes), you cache data that may never be read, and if step 2 fails after step 1 you have a stale cache anyway.

#### Write-behind (write-back)

Writes go **to the cache first** and are acknowledged immediately. The cache (or a background worker) writes them to the database later, in batches.

**Algorithm:**

1. Write the new value to the cache; acknowledge.
2. Record the key as "dirty".
3. Every few seconds, a worker writes all dirty keys to the database in one batch.

It absorbs huge write rates, which is exactly what the like counter in [Chapter 5](#sd-storage-engines) does. The cost: **if the cache dies before the flush, those writes are lost.** Only use it for data you can afford to lose a few seconds of, or rebuild.

#### Refresh-ahead

The cache **refreshes popular keys before they expire**, so readers never see a miss.

**Algorithm:**

1. Each entry has a TTL, say 60 seconds, and a refresh threshold, say 80% of the TTL.
2. When a read hits an entry past the threshold, return the cached value **and** trigger a background reload.
3. The reload replaces the entry and resets its TTL.

Great for hot keys with predictable demand. Wasted work for keys nobody reads again.

```mermaid
sequenceDiagram
  participant A as App
  participant C as Cache
  participant W as Refresher
  participant D as Database
  A->>C: GET post 42 at second 50 of 60
  C-->>A: hit, old but valid value
  C->>W: past refresh threshold, reload in background
  W->>D: read post 42
  D-->>W: fresh data
  W->>C: SET post 42, TTL reset to 60s
```

#### The five patterns compared

| Pattern | Read latency | Write latency | Consistency with the database | Complexity | If the cache fails |
|---|---|---|---|---|---|
| Cache-aside | Miss costs one DB read | Unchanged (plus a delete) | Stale up to the TTL; races possible | Low | Reads fall through to the database |
| Read-through | Same as cache-aside | Unchanged | Same as cache-aside | Low (library does it) | Same, if the library falls back |
| Write-through | Recently written keys are warm | Slower (two writes) | Better, still not perfect | Medium | Writes may fail or slow down |
| Write-behind | Warm | Fastest | Database lags behind the cache | High | **Unflushed writes are lost** |
| Refresh-ahead | Hot keys rarely miss | Unchanged | Fresher for hot keys | Medium | Falls back to cache-aside behaviour |

PulseStream's mix: **cache-aside** for most reads, **refresh-ahead** for the hottest keys, **write-behind** only for counters.

**Worked example: write-behind on Anushka's likes.** Likes arrive at an illustrative 50,000 a second. Redis absorbs each `INCR`, and a worker flushes every 2 seconds: one database write per post instead of 100,000. If the Redis primary dies 1.5 seconds after a flush, before the replica caught up, up to about 75,000 likes vanish. For likes, a shrug. For money, a disaster.

> **Boundary check:** write-through makes the cache warmer, not **consistent**: step 2 can still fail after step 1. Write-behind isn't durable until the flush. Refresh-ahead pays only when you can predict which keys will be read again.

**Edge cases and exceptions:**

- **Two write-behind flushers racing** can land the older total last. Flush with "set if newer", or give each key range one flusher.
- **Refresh-ahead on a deleted item** keeps reloading a 404. Stop refreshing when the loader says "not found".

> **Mini-challenge:** pick a pattern for each: (a) Drop stock shown on the product page, (b) Kunal's home feed, (c) the like counter, (d) a payment's status.

<details><summary>Answer</summary>

(a) Cache-aside with a 1–5 second TTL, or no cache: the real check happens at checkout. (b) Cache-aside with a 30–120 second TTL, refresh-ahead for very active users. (c) Write-behind: a huge write rate, and losing a second of likes is fine. (d) No cache: the user acts on the answer.

</details>

### 4. TTLs: how long is "fresh enough"?

**The everyday analogy:** a use-by date on milk. Nobody tests the bottle; it's binned on the date. Cheap and predictable, and sometimes you bin good milk or drink yesterday's.

A **TTL (time to live)** is the simplest invalidation strategy there is: the entry deletes itself after N seconds. Choose N by asking, **"How stale can this be before a user notices or something breaks?"**

| Data | Reasonable TTL | Why |
|---|---|---|
| A video thumbnail URL with a content hash | Days to forever | The URL changes when the content changes |
| A creator's profile | 5–15 minutes | Changes rarely; small staleness is invisible |
| A post with its like count | 30–60 seconds | Counts drift a little; nobody minds |
| A user's home feed | 30–120 seconds | Fresh enough, saves expensive feed assembly |
| Drop stock level shown on the page | 1–5 seconds, or don't cache | Users act on it; the real check happens at checkout |
| A payment status | Don't cache | Must be exact |

**TTL jitter.** Never give a whole batch of keys the same TTL. Add a random spread:

```text
ttl = base_ttl x (1 + random(-0.1, +0.1))      // +/-10%
```

That one line would have prevented the midnight avalanche: 2 million keys would have expired spread over about 4.8 hours instead of in one second.

**Worked example: the arithmetic of jitter.** 4.8 hours is 17,280 seconds. 2,000,000 ÷ 17,280 ≈ **116 expiries a second**, instead of 2 million in one. The database never notices.

> **Boundary check:** a TTL caps the age of the **copy**, not of the data. Load from a replica 5 seconds behind, and a "fresh" 60-second entry can show data 65 seconds old. For "I must see my own edit", delete on write as well.

**Edge cases and exceptions:**

- **A jitter spread of 1.0 or more** can produce a zero or negative TTL. Clamp to a sensible minimum.
- **Sliding expiration** (reset the TTL on every read) keeps a hot, stale entry alive forever. Use absolute expiry for anything that changes.

### 5. Invalidation: the hard part

**In plain English:** invalidation is telling every copy "you're out of date". It's hard because you must find every copy, reach it after the write is durable, and cope when the message is late or lost.

**The everyday analogy:** a product recall. The use-by date is the TTL. The shop pulling the item is an explicit delete. A new edition with a new barcode is a versioned key. The manufacturer's letter to every shop is event-driven invalidation. Where the analogy breaks: a shop that misses the letter finds out next week; a cache that misses the event serves the old value until its TTL.

Phil Karlton's famous joke says there are only two hard things in computer science: cache invalidation and naming things. Here are the tools, from simplest to strongest.

| Strategy | How it works | Freshness | Cost | Use for |
|---|---|---|---|---|
| **TTL only** | Entries expire on their own | Stale up to the TTL | Free | Data where small staleness is fine |
| **Explicit delete on write** | The code that writes the database also deletes the cache key | Fresh after the write, except for races | Every write path must remember | Single-service data |
| **Versioned keys** | The key includes a version (`profile:42:v7`); a write bumps the version, so old entries are simply never read again | Fresh as soon as the version is read | Old versions linger until evicted | Data whose version you can cheaply know |
| **Event-driven invalidation** | Database change → change feed or outbox event → a worker deletes or refreshes keys in every cache | Fresh within the event delay | A pipeline to run | Data cached by many services |
| **Versioned values** | Store a version with each value; only overwrite if the new version is higher | Prevents stale overwrites | A script per write | Hot keys with racing writers |

Event-driven invalidation is how PulseStream keeps several services' caches honest: Cosmos DB's **change feed** (or a transactional outbox, from [Messaging Chapter 3](#messaging-outbox)) publishes "post 42 changed", and every service that caches post 42 deletes its copy.

**Worked example: Anushka fixes a typo at 20:15.** Cosmos DB commits the caption. The change feed delivers "post 42 changed" to the invalidation worker within a second or so (illustrative). The worker deletes `post:42` in Redis and publishes a pub/sub message so every instance drops its L1 copy. Visible staleness: about a second, not a 60-second TTL.

> **Boundary check:** event-driven invalidation is **at least once and a little late**, never instant. Deletes must be idempotent, and the TTL stays as the safety net for the day the worker is down.

**Edge cases and exceptions:**

- **Deleting before the commit.** If the transaction commits 50 ms after the delete, a reader can cache the old value in between. Delete after commit, or from the change feed.
- **Denormalised copies.** If Anushka's display name is baked into 10,000 cached feed pages, one rename means 10,000 deletes. Cache IDs in feeds and resolve names from a profile cache.

### 6. Failure mode 1: the cache stampede (thundering herd)

What happened at 20:01: a hot key expires, and **every concurrent request** discovers the miss and goes to rebuild it at the same time.

Analogy: a popular bakery puts out one tray of bread at a time. When the tray runs out, instead of one baker making the next batch while customers wait, **every customer in the queue walks into the kitchen and starts baking**.
Where the analogy breaks: customers would see the crowd and hang back. Requests can't see each other, so you build the "someone's already baking" sign yourself.

Five fixes, which stack well together:

**Fix 1: request coalescing (single-flight).** Inside one app instance, only the **first** request for a missing key loads it; others with the same key wait for that result.

1. Request for key K misses.
2. Check a dictionary of "loads in progress". If one exists for K, wait for it.
3. Otherwise, register a new load for K, perform it, cache the result, and complete everyone waiting.

This turns "180,000 database reads" into "one per app instance". With 60 instances, that's 60 reads. .NET's **HybridCache** does this for you in-process.

**Fix 2: a distributed lock.** To get from "one per instance" to "one in total", the first instance takes a short Redis lock (`SET lock:K token NX PX 5000`), rebuilds the value, and releases it. Others don't wait on the lock: they **serve the stale value** if they have one, or wait briefly and retry the cache. (Locks are subtle; see [Chapter 9](#sd-coordination).)

**Fix 3: stale-while-revalidate.** Keep two times on each entry: a **soft** expiry (when it should be refreshed) and a **hard** expiry (when it must not be served). Between the two, serve the old value immediately and refresh in the background. Users never wait.

One hot entry's life with a soft and a hard expiry:

```mermaid
stateDiagram-v2
  [*] --> Missing
  Missing --> Fresh: one request loads it while the others wait for that result
  Fresh --> Stale: soft expiry passes
  Stale --> Refreshing: a read gets the old value and starts a background refresh
  Refreshing --> Fresh: the refresh stores the new value
  Stale --> Missing: hard expiry passes with no refresh
  Fresh --> Missing: deleted after a write
```

**Fix 4: probabilistic early expiration ("XFetch").** Each reader rolls a weighted die: the closer the entry is to expiring, and the longer it takes to rebuild, the more likely that reader recomputes it **early**. One lucky request refreshes the key a little before it expires, so the expiry never happens under load.

```text
delta  = how long the last recompute took (seconds)
beta   = tuning knob, 1.0 by default
         (higher = refresh earlier)
expiry = when the entry expires
recompute early if:
  now - delta * beta * ln(random(0, 1]) >= expiry
```

Because `ln` of a number between 0 and 1 is negative, the left side is "now plus a random head start". This comes from Vattani, Chierichetti and Lowenstein's paper on optimal stampede prevention (see Sources).

**Fix 5: never let the hottest keys expire.** For a handful of predictable superstars (Anushka's Drop page during the Drop), use refresh-ahead with no hard TTL, and invalidate by event when the content actually changes.

**Worked example: the fixes stacked, at 20:01:01.**

| Protection in place | Cosmos DB reads when `post:42` expires |
|---|---|
| None (Thursday) | \~2,700 in the first 15 ms, then retries on top |
| Request coalescing, 60 instances | 60 |
| Coalescing plus a Redis lock | 1, while the others serve the stale value |
| Stale-while-revalidate or XFetch | 1, **before** the expiry, so nobody waits |

> **Boundary check:** coalescing works **inside one instance**: 400 instances mean 400 rebuilds. A lock is a moving part that can expire mid-rebuild. Stale-while-revalidate only helps where a slightly old value is acceptable, which stock and payment status are not.

**Edge cases and exceptions:**

- **The loader throws.** With coalescing, every waiter gets the exception at once. Serve stale if you can, and cache the failure for a second so the next wave doesn't retry in lockstep.
- **The lock expires before the rebuild finishes** (5-second lock, 7-second rebuild), and a second rebuilder starts. Size the lock above the slowest rebuild, and use the versioned set from section 12.

> **Mini-challenge:** Sid ships request coalescing only. During the next Drop, autoscale takes the API from 60 to 400 instances just as Anushka's post expires. How many database reads does the expiry cause, and what else does the scale-out do?

<details><summary>Answer</summary>

Up to 400, one per instance: probably survivable. The hidden cost is that the **340 new instances start with empty L1 caches**, so every hot key misses L1 on each of them at once, and that load lands on Redis's busiest shard. Add a lock or stale-while-revalidate for the hottest keys, and warm L1 before a new instance takes traffic.

</details>

### 7. Failure mode 2: cache penetration

What the bots did at 20:03: requests for keys that **don't exist**. The cache can't help, because there's nothing to cache, so every request goes to the database.

Analogy: pranksters ringing a shop to ask for products the shop has never stocked. The shop assistant checks the stockroom every single time.

Fixes:

1. **Validate input first.** A PulseStream post ID is a 64-bit number with a known structure ([Chapter 9](#sd-coordination)). `abc123` should be rejected before any lookup.
2. **Cache the "not found".** Store a small tombstone (`post:9999999999 → NULL`) with a **short** TTL, say 30–60 seconds. Repeat lookups now hit the cache. Keep the TTL short in case the ID is created later.
3. **Put a Bloom filter in front.** Keep a Bloom filter of every post ID that exists ([Chapter 5](#sd-storage-engines)). If it says "definitely not", return 404 without touching the cache or the database. False positives just mean an occasional extra lookup.
4. **Rate-limit at the edge.** Thousands of misses per second from a handful of clients is abuse, not traffic. Block it at Front Door's WAF with rate-limit rules ([Chapter 8](#sd-resilience)).

The four defences in the order a request meets them:

```mermaid
flowchart TB
  R["Request for a post ID"] --> E{"Edge: this client sending<br/>thousands of misses a second?"}
  E -->|"yes"| BLK["Blocked by a WAF rate-limit rule"]
  E -->|"no"| V{"A valid 64-bit post ID?"}
  V -->|"no, like abc123"| NF["404 with no lookup at all"]
  V -->|"yes"| BF{"Bloom filter: could this ID exist?"}
  BF -->|"definitely not"| NF
  BF -->|"maybe"| C{"In the cache?<br/>a post or a not-found tombstone"}
  C -->|"hit"| ANS["Answer from the cache"]
  C -->|"miss"| DB["Database"]
  DB -->|"cache the post, or a short-lived tombstone"| ANS
```

> **Watch out!** Caching "not found" for too long creates a different bug: a creator publishes a post and their followers keep getting 404s for minutes. Short TTLs, and delete the tombstone when the item is created.

**Worked example: Gauri's 30,000 bogus requests a second.** Say a third are malformed like `abc123`: validation drops 10,000 a second for free. A Bloom filter tuned for 1% false positives rejects about 19,800 of the remaining 20,000. The 200 that slip through hit a tombstone after their first lookup. (Illustrative split.)

> **Boundary check:** a Bloom filter must know an ID **before** anyone can request it. If a new post goes live before the filter is updated, followers get a 404 for a real post. Add the ID as part of creating the post.

**Edge cases and exceptions:**

- **Deleted posts** stay in a standard Bloom filter, because bits can't be removed. They fall through to the tombstone cache. Rebuild the filter periodically.
- **Tombstones cost memory.** 30,000 **unique** bogus IDs a second with a 60-second TTL is 1.8 million tombstones, roughly 180 MB at 100 bytes each (illustrative). Keep the TTL short and let the edge limit do most of the work.

### 8. Failure mode 3: cache avalanche

What happened at midnight: **many keys expire at the same moment**, or the **cache itself goes down**, so a large share of all traffic hits the database at once.

Analogy: snow builds up quietly on a mountainside all winter. Then one warm morning it all comes down together.

Fixes:

1. **TTL jitter**, as in section 4. It spreads expiries over time.
2. **Warm gradually.** If you pre-load a cache, spread the load and the expiries over hours, not one second.
3. **Multi-level caching.** An L1 cache in each app instance survives an L2 (Redis) outage for its hottest keys.
4. **Replicas and failover for the cache.** A Redis primary with replicas, in multiple availability zones, so one node failing doesn't empty the cache.
5. **Protect the database when the cache is down.** A **circuit breaker** around the cache, plus **load shedding** and **request coalescing** in front of the database, so a cold cache degrades service instead of destroying it ([Chapter 8](#sd-resilience)).
6. **Serve stale on cache-miss errors.** If the database is overloaded, a two-minute-old feed is far better than an error page.

**Worked example: one shard fails over.** PulseStream's Redis has three shards. One primary dies, and for the few seconds it takes to promote the replica, a third of the keys are unreachable. At 200,000 reads a second and a 99% hit ratio, Cosmos DB jumps from about 2,000 to about **68,000** reads a second: 34 times normal. With L1 absorbing the hottest keys and a breaker serving stale data, users see a slightly older feed, not an error page.

> **Boundary check:** replicas protect you from a **node** dying, not from the cache being **emptied**. A `FLUSHALL`, a serialisation change (see the war stories) or a restart with persistence off leaves every replica just as empty.

**Edge cases and exceptions:**

- **The warm-up job is an avalanche too.** Loading 2 million keys in a minute hammers the database on the way **in**. Throttle it and jitter its TTLs.
- **Autoscaling the database** takes minutes; an avalanche takes seconds. Protect with shedding and coalescing, not scaling.

### 9. Failure mode 4: hot keys

**The everyday analogy:** a stadium with twenty turnstiles, and every fan queuing at Gate 7 because that's what the ticket says. You fix it by printing more gates on the tickets, not by building a bigger Gate 7.

Even with no expiry at all, one key can be too popular. In a Redis cluster, every key lives on **one** shard. If Anushka's post gets 180,000 reads a second, that one shard (and its network card) carries all of them, while the other shards sit idle. That's the caching version of the celebrity problem from [Chapter 4](#sd-replication-sharding).

Fixes:

1. **L1 in-process cache with a short TTL (1–5 seconds).** With 60 app instances, the shard sees at most about 60 reads per refresh period instead of 180,000 a second.
2. **Key replication.** Store N copies (`post:42:r0` … `post:42:r7`), each landing on a different shard; readers pick one at random; writers update or delete all N.
3. **Read from replicas.** If your Redis setup allows reads from replica nodes, hot keys spread across primary and replicas (accepting slightly stale reads).
4. **Detect hot keys.** Measure per-key request rates in your client (Redis also has tooling for spotting hot keys); you can't fix a hot key you haven't found.

**Worked example: spreading 180,000 reads a second.** With a 5-second L1 on 60 instances, Redis sees about 60 reads per 5 seconds for `post:42`: **12 a second**. Eight replicated copies without L1 still leave each shard about 22,500 a second. L1 wins by a mile; replication is the backstop.

> **Boundary check:** every fix trades freshness for spread. L1 can be a TTL out of date on each instance, and updating eight copies isn't atomic, so two readers can briefly disagree.

**Edge cases and exceptions:**

- **Hash tags that backfire.** Prefixing every key of a creator with `{creator:anushka}` puts them all in one slot on one shard: a hot shard built on purpose. Use hash tags only for keys read together.

### 10. Eviction: what to throw away when memory is full

**The everyday analogy:** a small office fridge. LRU bins whatever nobody has touched longest. LFU keeps the milk everyone uses daily. `noeviction` is a note on the door: "full, take your lunch home".

A cache has finite memory. When it's full and a new entry arrives, something must go.

| Policy | Evicts | Good for | Bad for |
|---|---|---|---|
| **LRU** (least recently used) | The entry untouched for longest | General-purpose workloads with recency | A one-off scan of many keys can flush the hot set |
| **LFU** (least frequently used) | The entry used least often | Stable "celebrity" keys that should stay | New keys struggle to build up frequency |
| **FIFO** | The oldest entry | Simplicity | Ignores popularity entirely |
| **TTL-based** | The entry closest to expiring | Data where TTL reflects value | Keys without TTLs never go |
| **Random** | Any entry | Very cheap, surprisingly okay | Can evict hot keys |

Redis's `maxmemory-policy` setting names these choices: `noeviction` (refuse writes when full), `allkeys-lru`, `allkeys-lfu`, `allkeys-random`, `volatile-lru`, `volatile-lfu`, `volatile-random` and `volatile-ttl` (the `volatile-` ones only evict keys that have a TTL). Redis implements LRU and LFU **approximately**, by sampling a few keys rather than tracking every access exactly, which is fast and close enough.

> **Aha!** For a pure cache, `allkeys-lru` or `allkeys-lfu` is usually right. If the same Redis also holds data that **must not** be evicted (sessions, rate-limit counters, locks), either give those keys no TTL and use a `volatile-*` policy, or, much better, **use a separate Redis database or instance** for them.

**Worked example: the analytics scan.** A nightly job reads a million cold posts through the cache. Under `allkeys-lru`, each becomes "recently used" and pushes out Anushka's hot keys, and the morning hit ratio dips while they reload. Under `allkeys-lfu`, one-off reads never build enough frequency to displace the hot set. Better still, the job skips the cache.

> **Boundary check:** eviction only starts at `maxmemory`. Under `noeviction`, a full cache **rejects writes**, so an app that doesn't handle a failed `SET` starts throwing. A `volatile-*` policy with no TTLs on the keys has nothing to evict and behaves the same way.

> **Mini-challenge:** a Redis running `allkeys-lru` holds both cached posts and the per-IP rate-limit counters from [Chapter 8](#sd-resilience). It's at 98% memory during a bot attack. What happens to an attacker's counter?

<details><summary>Answer</summary>

An attacker who pauses briefly has an "old" counter, so LRU may evict it, and the next request starts a fresh window: the limit quietly resets. Move the counters to their own Redis with `noeviction`, as the sessions war story below did.

</details>

**An LRU cache in C#, the classic way: a dictionary plus a doubly linked list.**

**Algorithm:**

1. The dictionary maps each key to its node in the list, for O(1) lookup.
2. The list is ordered from most recently used (front) to least recently used (back).
3. **Get:** find the node; move it to the front; return its value.
4. **Put:** if the key exists, update and move to the front. Otherwise add a new node at the front; if over capacity, remove the node at the back and its dictionary entry.

```csharp
// Shape only — a single-threaded teaching version. Production code needs locking
// (or use MemoryCache / HybridCache, which handle concurrency and sizing for you).
public sealed class LruCache<TKey, TValue>(int capacity) where TKey : notnull
{
    private readonly Dictionary<TKey, LinkedListNode<(TKey Key, TValue Value)>> _map = new();
    private readonly LinkedList<(TKey Key, TValue Value)> _order = new();   // front = most recent

    public bool TryGet(TKey key, out TValue value)
    {
        if (_map.TryGetValue(key, out var node))
        {
            _order.Remove(node);          // O(1): we hold the node
            _order.AddFirst(node);        // now the most recently used
            value = node.Value.Value;
            return true;
        }
        value = default!;
        return false;
    }

    public void Put(TKey key, TValue value)
    {
        if (_map.TryGetValue(key, out var existing))
        {
            _order.Remove(existing);
        }
        else if (_map.Count >= capacity)
        {
            var lru = _order.Last!;       // least recently used
            _order.RemoveLast();
            _map.Remove(lru.Value.Key);
        }
        var node = new LinkedListNode<(TKey, TValue)>((key, value));
        _order.AddFirst(node);
        _map[key] = node;
    }
}
```

### 11. Distributed cache topology

**The everyday analogy:** a city library split across three buildings by call number, with a photocopied archive of each across town. Two books from different buildings means two trips. Where the analogy breaks: the copies are made a little after each book arrives, so a fire can lose the newest titles.

One Redis node has a ceiling on memory, CPU and network. Beyond it, you need more nodes, which means choosing how keys are spread and copied.

**Replication (copies).** Each shard has a **primary** and one or more **replicas**. Writes go to the primary and are copied asynchronously; replicas take over if the primary fails, and may serve reads. Replication gives availability and read capacity, not more memory.

**Sharding (splitting).** Keys are divided across shards. Redis Cluster does this with **16,384 hash slots**: each key maps to a slot with `CRC16(key) mod 16384`, and each shard owns a range of slots. Moving slots between shards is how a cluster grows. To keep related keys on the same shard (so multi-key commands work), you wrap part of the key in a **hash tag**: `{post:42}:likes` and `{post:42}:meta` both hash only `post:42`.

**Consistent hashing.** Before Redis Cluster, many teams (and memcached clients) spread keys with **consistent hashing**: nodes and keys sit on a ring, and each key belongs to the next node clockwise. Adding a node moves only about 1/N of the keys. You met the ring in [Chapter 4](#sd-replication-sharding); fixed hash slots are a close cousin that's easier to manage.

**Client-side caching.** Newer Redis versions can *track* which keys a client has read and push an **invalidation message** when they change, so clients can keep a local L1 copy safely. It's powerful and still not universally supported by client libraries, so check yours before relying on it.

**Worked example: three shards to four.** Each shard owns about 5,461 slots. Adding a fourth moves about 4,096 slots, a quarter of the keyspace, while the cluster stays online; clients follow the redirects. Meanwhile `MGET post:41 post:42` fails with a `CROSSSLOT` error in cluster mode unless the keys share a hash tag or the client splits the call.

> **Boundary check:** replication is asynchronous, so a failover can lose the last writes the old primary acknowledged. For a cache, a few missing keys. For a lock or a counter, a correctness gap ([Chapter 9](#sd-coordination)).

**Edge cases and exceptions:**

- **Lua scripts and transactions** must touch keys in one slot. Design key names before writing the script.

```mermaid
flowchart TB
  APP["App instances<br/>each with an L1 cache"]
  subgraph REDIS["Azure Managed Redis cluster"]
    S1["Shard 1 primary<br/>slots 0 to 5460"]
    S2["Shard 2 primary<br/>slots 5461 to 10922"]
    S3["Shard 3 primary<br/>slots 10923 to 16383"]
    R1["Replica of shard 1"]
    R2["Replica of shard 2"]
    R3["Replica of shard 3"]
  end
  APP --> S1
  APP --> S2
  APP --> S3
  S1 -.->|"async copy"| R1
  S2 -.->|"async copy"| R2
  S3 -.->|"async copy"| R3
```

### 12. Keeping the cache consistent with the database

**The everyday analogy:** a reporter photographs the noticeboard, gets stuck in traffic, and pins the photo up in the newsroom after the notice was corrected. The newsroom now trusts the old notice. Where the analogy breaks: the cache's reporter is a few milliseconds late, thousands of times a day.

Cache-aside has a famous race. Here it is with Kunal editing his bio while someone views his profile:

1. A reader misses the cache and reads Kunal's profile from the database: **old bio**.
2. Before the reader stores it, Kunal saves a **new bio**. The writer updates the database and **deletes** the cache key.
3. The reader, slow by a few milliseconds, now stores the **old bio** in the cache.
4. The cache serves the old bio until the TTL expires.

```mermaid
sequenceDiagram
  participant R as Reader
  participant C as Cache
  participant D as Database
  participant W as Writer
  R->>C: GET profile Kunal
  C-->>R: miss
  R->>D: read profile
  D-->>R: old bio
  W->>D: UPDATE bio to new
  W->>C: DELETE profile Kunal
  R->>C: SET profile Kunal to old bio
  Note over C: stale until the TTL expires
```

Why **delete** instead of **update** on write? Because two writers updating the cache in the wrong order leave the *older* value there permanently (well, until the TTL). Deleting is idempotent: the next reader loads whatever is current.

How to shrink or close the race:

| Technique | How | Strength |
|---|---|---|
| **Short TTL** | Bound how long a stale value can live | Always do this |
| **Delayed double delete** | Delete on write, then delete again after a short delay (longer than a typical read) | Cheap, closes most of the window |
| **Versioned set** | Store a version number with the value; a script only sets the cache if the new version is higher than the cached one | Prevents stale overwrites entirely for writers that know the version |
| **Leases** | On a miss, the cache hands out a lease token; a set is only accepted with a valid token, and a delete invalidates outstanding leases (Facebook's memcache paper describes this) | Strong, but needs cache support |
| **Invalidate after commit, from the change feed** | Deletes are driven by the database's own change stream, after the write is durable | No forgotten write paths |

PulseStream uses short TTLs everywhere, versioned sets for posts and profiles (Cosmos DB documents already carry an `_etag` and a timestamp), and change-feed invalidation across services.

**Worked example: the race on a stopwatch.** The reader reads the old bio at 0 ms. Kunal's write commits at 3 ms and deletes the key at 4 ms. The reader, held up by a garbage-collection pause, sets the old bio at 9 ms. With only a 60-second TTL, the stale bio lives 60 seconds; with a delayed double delete at 500 ms, about half a second. A versioned set alone doesn't help here: the key is empty after the delete, so the script accepts version 6. It only stops a stale value replacing a **newer cached** one. Leases close this exact gap, because Kunal's delete invalidates the reader's lease.

> **Boundary check:** none of these make a cache **linearisable**. When a user must see their own write at once (Kunal checking his new bio), read that one thing from the database for a few seconds after the edit.

**Edge cases and exceptions:**

- **Loading from a lagging replica** stores a stale value even without a race. Load hot, often-edited keys from the primary.
- **The delete fails** (a Redis timeout) after the commit. Retry it, and let the change-feed worker delete again; deletes are idempotent.

> **Mini-challenge:** spot the bug. A new service saves a profile by `SET profile:42` with the new bio, then `UPDATE` in the database. The `UPDATE` fails validation and rolls back.

<details><summary>Answer</summary>

The cache now shows a bio that **never existed** in the database, until the TTL ends. Write the database first, then delete the key.

</details>

### 13. Sizing: how big should the cache be?

You don't need to cache everything. Access patterns are usually skewed: a small share of keys gets most of the traffic (the **80/20 rule** is a rule of thumb, and social platforms are often even more skewed).

**Sizing method:**

1. Estimate the **working set**: the items that will be read in a typical day (or TTL window).
2. Take the top 20% (or whatever share covers \~80–95% of reads, from your real access logs).
3. Multiply by the average **in-memory** item size, including key, data-structure overhead and serialisation.
4. Add headroom (25–50%) for growth, fragmentation and replication buffers.
5. Multiply by the number of copies (primary plus replicas, plus geo-replicas).

You'll do this for real in the back-of-the-envelope section below.

> **Boundary check:** skew changes under load. On a normal day the top 20% of posts may cover 90% of reads; during a Drop one creator can be half of all reads. Size for the normal day, then check the hottest shard for the Drop.

## Trade-offs and alternatives

### Caching layers

| Layer | Why | When to use | When NOT to use | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|---|---|---|
| Edge (Front Door) | Answer near the user | Public, shared content: media, public pages | Personalised or sensitive responses | Cuts latency and origin load globally | Purges are slow-ish; stale until TTL | Cache-key mistakes leak data; egress billing patterns change |
| Gateway (APIM) | Offload repeated identical API calls | Public reference data APIs | Per-user responses | No code changes | Coarse control | Another place to debug staleness |
| L1 in-process | Microsecond reads, survive Redis blips | Tiny, hot, read-mostly data | Large or frequently changing data | Fastest; absorbs hot keys | Each instance has its own copy; inconsistent across instances | Memory per instance; invalidation fan-out |
| L2 Redis | Shared, fast, large | Most cached data, sessions, counters | Data that must be durable and exact | Shared by all instances; rich data types | A network hop; a system to run | Memory is expensive; hot shards; failover behaviour |

### Caching patterns

| Pattern | Why | When NOT to use | Hidden cost |
|---|---|---|---|
| Cache-aside | Simple, resilient (cache down = slower, not broken) | Write-heavy keys read once | Every write path must invalidate; race conditions |
| Read-through | Centralises loading logic | When the loader needs request context | Coupling to a cache library |
| Write-through | Warm reads after writes | Write-heavy data rarely read | Double write latency; caching unread data |
| Write-behind | Absorb massive write rates | Anything you can't lose | Lost writes on failure; a flush pipeline to own |
| Refresh-ahead | Hot keys never miss | Long-tail keys | Background load for keys nobody reads |

### Stampede fixes

| Fix | Strength | Cost | Use when |
|---|---|---|---|
| Request coalescing | Per instance | Almost free (built into HybridCache) | Always |
| Distributed lock | Global, one rebuild | Lock handling, timeouts | Very expensive rebuilds |
| Stale-while-revalidate | Users never wait | Must store soft and hard expiry | Data where seconds of staleness is fine |
| Probabilistic early expiry | Spreads refreshes naturally | Slight extra recomputation | Many hot keys with varied rebuild times |
| No expiry + event invalidation | Hot keys never miss | An event pipeline | A few predictable superstars |

**How to choose, in one rule:** *Cache the data whose staleness you can describe in seconds, at the layer closest to the user that its privacy allows, and design for the moment the cache is empty.*

> **Mini-challenge:** choose the layer: (a) the public Drop countdown page, (b) Kunal's unread-notification count, (c) the country codes used at checkout.

<details><summary>Answer</summary>

(a) The edge, short TTL, versioned assets: millions of identical reads. (b) Redis, keyed by user, deleted on each new notification; never a shared edge cache. (c) API Management caching or L1 with a long TTL: tiny, public, almost never changes.

</details>

## The Azure blueprint and code

### PulseStream's caching architecture

```mermaid
flowchart TB
  U["Users"] --> FD["Azure Front Door<br/>caches media and public pages, WAF rate limits"]
  FD --> APIM["API Management<br/>caches public reference APIs"]
  APIM --> APP["PulseStream API on Container Apps<br/>HybridCache: L1 in memory"]
  APP --> AMR["Azure Managed Redis<br/>L2: posts, profiles, feeds, counters"]
  APP --> COS["Cosmos DB<br/>source of truth"]
  COS -.->|"change feed"| INV["Invalidation worker<br/>deletes changed keys"]
  INV -.-> AMR
  INV -.->|"pub/sub message"| APP
```

### Azure Managed Redis

**Azure Managed Redis** is Microsoft's current managed Redis offering, built on Redis Enterprise software and the successor to Azure Cache for Redis, including its Enterprise tiers. Azure Cache for Redis is on a retirement path, so check the current dates and migration guidance before choosing it for anything new. The features that matter here:

- **Tiers** with different memory-to-compute balances, plus an option that keeps some data on flash for very large caches. Check the current tier names and limits.
- **Clustering policies.** One exposes the cluster topology so cluster-aware clients connect to each shard directly. The other hides it behind a single endpoint. Check which your client supports.
- **High availability** with replicas across availability zones.
- **Active geo-replication** across regions, with conflict-free merging of concurrent writes. This is how a multi-region cache stays usable during a regional outage ([Chapter 11](#sd-multi-region)). Check tier support.
- **Persistence**, using snapshot and append-only file options, for data you'd rather not lose on a restart. Check tier support.
- **Modules** such as JSON, search, time-series and Bloom filters, depending on tier. Check before designing around them.
- **Microsoft Entra ID authentication**, so apps connect with managed identities instead of access keys.

> **Boundary check:** "managed" doesn't mean "never interrupted". Maintenance and zone failovers still drop connections briefly, and your client's reconnect settings decide whether users notice.

A Bicep sketch. This is shape only: Azure Managed Redis uses the `Microsoft.Cache/redisEnterprise` resource provider, and SKU names, API versions and property names change, so check them before deploying.

```bicep
param location string = resourceGroup().location

resource redis 'Microsoft.Cache/redisEnterprise@2025-04-01' = {   // check the current API version
  name: 'amr-pulsestream-prod'
  location: location
  sku: {
    name: 'Balanced_B50'          // check current tier/size names
  }
  zones: [ '1', '2', '3' ]
  properties: {
    minimumTlsVersion: '1.2'
  }
}

resource db 'Microsoft.Cache/redisEnterprise/databases@2025-04-01' = {
  parent: redis
  name: 'default'
  properties: {
    clientProtocol: 'Encrypted'
    clusteringPolicy: 'OSSCluster'    // or 'EnterpriseCluster' for a single endpoint
    evictionPolicy: 'AllKeysLRU'      // a pure cache; keep must-not-evict data elsewhere
    persistence: {
      aofEnabled: false               // a cache: rebuildable, no AOF needed
      rdbEnabled: false
    }
  }
}
```

### .NET: HybridCache as the default

**HybridCache** (`Microsoft.Extensions.Caching.Hybrid`, released alongside .NET 9 and usable on .NET 8; check the package status) gives you an in-memory L1, an optional distributed L2 (Redis through `IDistributedCache`), **built-in request coalescing** (stampede protection within each instance), serialisation, and **tag-based invalidation**.

```csharp
// Shape only — check names against the package version you install.
// NuGet: Microsoft.Extensions.Caching.Hybrid, Microsoft.Extensions.Caching.StackExchangeRedis
var builder = WebApplication.CreateBuilder(args);

builder.Services.AddStackExchangeRedisCache(o =>
{
    o.Configuration = builder.Configuration["Redis:ConnectionString"];   // or Entra ID auth via configuration options
    o.InstanceName = "ps:";
});

builder.Services.AddHybridCache(o =>
{
    o.DefaultEntryOptions = new HybridCacheEntryOptions
    {
        Expiration = TimeSpan.FromSeconds(60),           // L2 (Redis) lifetime
        LocalCacheExpiration = TimeSpan.FromSeconds(5)   // L1 (in-process) lifetime: absorbs hot keys
    };
});

var app = builder.Build();

app.MapGet("/posts/{id:long}", async (long id, HybridCache cache, IPostStore store, CancellationToken ct) =>
{
    // Cache-aside / read-through in one call. Concurrent misses for the same key in this
    // instance share ONE call to the factory: request coalescing for free.
    var post = await cache.GetOrCreateAsync(
        $"post:{id}",
        async token => await store.GetAsync(id, token),
        tags: ["posts"],                                 // example tag: RemoveByTagAsync("posts") drops them all
        cancellationToken: ct);

    return post is null ? Results.NotFound() : Results.Ok(post);
});

app.Run();
```

Invalidation on write:

```csharp
public async Task UpdateCaptionAsync(long postId, string caption, HybridCache cache, CancellationToken ct)
{
    await _store.UpdateCaptionAsync(postId, caption, ct);   // 1) the database first
    await cache.RemoveAsync($"post:{postId}", ct);          // 2) then delete, never update, the cache
    // Other services' caches are cleaned up by the change-feed invalidation worker.
}
```

> **Watch out!** HybridCache's L1 lives in **each** instance. Removing a key clears your local L1 and the shared L2, but other instances keep their L1 copy until its (short) local expiry. That's why the L1 lifetime is 5 seconds, not 5 minutes. For faster cross-instance invalidation, broadcast a message (Redis pub/sub or a Service Bus topic) that tells every instance to drop the key.

**Edge cases and exceptions:**

- **A factory that returns `null`** is cached like any value, which is what makes the "not found" tombstone work. To skip caching misses, check the entry flags in your package version.
- **A factory that throws** isn't cached, and concurrent waiters share the failure. Wrap the database call in the resilience patterns from [Chapter 8](#sd-resilience).

Here's that caveat with two instances and one edit:

```mermaid
sequenceDiagram
  participant A as Instance A
  participant B as Instance B
  participant L2 as Redis, the L2
  participant DB as Cosmos DB
  A->>L2: GetOrCreate post 42, a miss in L1 and L2
  A->>DB: One factory call, shared by concurrent misses
  DB-->>A: Post 42
  A->>L2: Store for 60 s, and in A's own L1 for 5 s
  B->>L2: Read post 42, keep it in B's L1 for 5 s
  Note over A: The caption is edited, RemoveAsync post 42
  A->>L2: Remove from L2 and from A's L1
  Note over B: Still serves its L1 copy for up to 5 s
  Note over A,B: A pub/sub message can tell B to drop it sooner
```

### TTL jitter helper

```csharp
public static class Ttl
{
    // ±10% spread, so keys written together don't expire together (avalanche protection).
    public static TimeSpan WithJitter(TimeSpan baseTtl, double spread = 0.10) =>
        baseTtl * (1 + (Random.Shared.NextDouble() * 2 - 1) * spread);
}

// Usage:
var options = new HybridCacheEntryOptions { Expiration = Ttl.WithJitter(TimeSpan.FromMinutes(10)) };
```

### Stale-while-revalidate with probabilistic early refresh

For the hottest keys, PulseStream stores the value together with its **soft expiry** and how long it took to build. Readers serve it immediately and occasionally trigger an early refresh.

```csharp
// Shape only. Uses StackExchange.Redis directly for full control over the stored envelope.
public sealed record CacheEnvelope<T>(T Value, DateTimeOffset SoftExpiry, double RecomputeSeconds);

public sealed class HotKeyCache(IDatabase redis, ILogger<HotKeyCache> log)
{
    private const double Beta = 1.0;

    public async Task<T?> GetAsync<T>(string key, Func<CancellationToken, Task<T>> load,
                                      TimeSpan softTtl, TimeSpan hardTtl, CancellationToken ct)
    {
        var raw = await redis.StringGetAsync(key);
        if (raw.HasValue)
        {
            var env = JsonSerializer.Deserialize<CacheEnvelope<T>>(raw.ToString())!;
            var now = DateTimeOffset.UtcNow;

            // XFetch: now - delta * beta * ln(rand) >= expiry  → refresh early (ln(rand) is negative).
            double headStart = -env.RecomputeSeconds * Beta * Math.Log(1.0 - Random.Shared.NextDouble());
            if (now.AddSeconds(headStart) >= env.SoftExpiry)
            {
                _ = RefreshAsync(key, load, softTtl, hardTtl, CancellationToken.None);   // fire and forget
            }
            return env.Value;   // stale-while-revalidate: never make the user wait
        }

        return await RefreshAsync(key, load, softTtl, hardTtl, ct);   // a true miss
    }

    private async Task<T> RefreshAsync<T>(string key, Func<CancellationToken, Task<T>> load,
                                          TimeSpan softTtl, TimeSpan hardTtl, CancellationToken ct)
    {
        // Only one refresher across all instances: a short lock (see Chapter 9 for the caveats).
        string token = Guid.NewGuid().ToString("N");
        bool gotLock = await redis.StringSetAsync($"lock:{key}", token, TimeSpan.FromSeconds(10), When.NotExists);
        if (!gotLock)
        {
            var current = await redis.StringGetAsync(key);
            if (current.HasValue) return JsonSerializer.Deserialize<CacheEnvelope<T>>(current.ToString())!.Value;
            await Task.Delay(50, ct);                                   // someone else is loading it
            return await RefreshAsync(key, load, softTtl, hardTtl, ct); // (bound this retry in production)
        }

        try
        {
            var sw = Stopwatch.StartNew();
            T value = await load(ct);
            var env = new CacheEnvelope<T>(value, DateTimeOffset.UtcNow + softTtl, sw.Elapsed.TotalSeconds);
            await redis.StringSetAsync(key, JsonSerializer.Serialize(env), Ttl.WithJitter(hardTtl));
            return value;
        }
        finally
        {
            // Release only if we still own the lock (compare-and-delete in one script).
            await redis.ScriptEvaluateAsync(
                "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end",
                [new RedisKey($"lock:{key}")], [token]);
        }
    }
}
```

### Penetration defence: validate, Bloom-filter, cache the "not found"

```csharp
public async Task<Post?> GetPostAsync(string rawId, CancellationToken ct)
{
    // 1) Validate the shape: PulseStream IDs are positive 64-bit numbers (Chapter 9).
    if (!long.TryParse(rawId, out var id) || id <= 0) return null;

    // 2) Bloom filter of every post ID that exists: "definitely not" skips everything.
    //    (Kept in memory per instance and rebuilt periodically, or in Redis if the module is available.)
    if (!_existingPostIds.MightContain(id)) return null;      // the parsed ID: "042" and "42" are the same post

    // 3) Cache-aside, caching "not found" as a short-lived tombstone.
    return await _cache.GetOrCreateAsync<Post?>(
        $"post:{id}",
        async token => await _store.GetAsync(id, token),     // returns null if missing
        new HybridCacheEntryOptions { Expiration = TimeSpan.FromSeconds(30) },
        cancellationToken: ct);
    // Note: give real posts a longer TTL than misses in production; one way is two separate keys.
}
```

### Versioned set: never let an old value overwrite a newer one

```csharp
// Store "version|json". Only overwrite if the incoming version is newer.
private const string SetIfNewer = """
local cur = redis.call('GET', KEYS[1])
if cur then
  local curVer = tonumber(string.match(cur, '^(%d+)|'))
  if curVer and curVer >= tonumber(ARGV[1]) then return 0 end
end
redis.call('SET', KEYS[1], ARGV[1] .. '|' .. ARGV[2], 'PX', ARGV[3])
return 1
""";

public Task SetIfNewerAsync(string key, long version, string json, TimeSpan ttl) =>
    _redis.ScriptEvaluateAsync(SetIfNewer, [new RedisKey(key)],
        [version, json, (long)ttl.TotalMilliseconds]);
// Use the document's modification timestamp or a version counter from the database as the version.
```

### Front Door caching for media and public pages

Front Door Standard/Premium caches per route. The settings that matter:

- **Caching on/off per route**, so media and public pages are cached and API routes are not (unless they're public).
- **Query string behaviour.** Ignore query strings, use all of them, or include/exclude specific ones. Getting this wrong either fragments the cache or merges responses that should differ.
- **Cache duration.** Honour the origin's `Cache-Control` headers, or override them with rules.
- **Compression** of text responses at the edge.
- **Purge.** Remove content by path when it must disappear before its TTL:

```bash
az afd endpoint purge \
  --resource-group rg-pulsestream-edge \
  --profile-name afd-pulsestream \
  --endpoint-name pulsestream-www \
  --content-paths "/media/thumbnails/42/*"
```

> **Aha!** The best invalidation is **no invalidation**. Put a content hash in the URL (`/media/42/thumb.a7f3c2.webp`) and cache it "forever". A new thumbnail gets a new URL, so there's nothing to purge.

> **Mini-challenge:** a creator uploads a new avatar at `/media/avatars/anushka.webp` with `Cache-Control: max-age=3600`, and followers see the old one for an hour. Quick fix and real fix?

<details><summary>Answer</summary>

Quick fix: purge the path in Front Door, though browsers that already cached it keep it for up to an hour. Real fix: a content-hashed URL cached "forever", with the profile pointing at the new URL. Nothing to purge, anywhere.

</details>

### API Management response caching

For public reference data (the list of Drop categories, country codes), APIM can cache whole responses using its built-in cache or an external Redis:

```xml
<policies>
  <inbound>
    <base />
    <!-- Serve from cache if present. Vary only by what changes the response. -->
    <cache-lookup vary-by-developer="false" vary-by-developer-groups="false"
                  downstream-caching-type="public" caching-type="prefer-external">
      <vary-by-query-parameter>country</vary-by-query-parameter>
    </cache-lookup>
  </inbound>
  <outbound>
    <base />
    <cache-store duration="300" />
  </outbound>
</policies>
```

### ASP.NET Core output caching

For whole public pages rendered by the app (a creator's public profile page), **output caching** stores the full response, optionally in Redis so all instances share it, with tag-based eviction:

```csharp
builder.Services.AddStackExchangeRedisOutputCache(o =>
    o.Configuration = builder.Configuration["Redis:ConnectionString"]);   // check package name for your .NET version
builder.Services.AddOutputCache(o =>
    o.AddPolicy("public-profile", p => p.Expire(TimeSpan.FromSeconds(30)).Tag("profiles")));

app.UseOutputCache();
app.MapGet("/c/{handle}", RenderPublicProfile).CacheOutput("public-profile");

// When a creator edits their profile: await outputCacheStore.EvictByTagAsync("profiles", ct);
```

### Production guardrails

- [ ] Every cached item has a written answer to "how stale can this be?", and its TTL matches.
- [ ] All TTLs have jitter; no bulk loads expire together.
- [ ] Writes **delete** cache keys (never update them), after the database write succeeds.
- [ ] Hot keys are protected by request coalescing plus stale-while-revalidate or refresh-ahead.
- [ ] "Not found" results are cached briefly; IDs are validated before lookup; abusive clients are rate-limited at the edge.
- [ ] The database is protected when the cache is cold: a circuit breaker, load shedding and coalescing.
- [ ] No personalised response is cached at a shared layer without identity in the key.
- [ ] Cache and must-not-evict data (sessions, locks, rate limits) live in separate Redis databases or instances, each with the right eviction policy.
- [ ] Redis runs with zone redundancy; clients handle failover and reconnect.
- [ ] Dashboards show hit ratio, evictions, memory, CPU per shard, and per-key hot spots; alerts fire on a falling hit ratio.
- [ ] Apps authenticate to Redis with Microsoft Entra ID (managed identity), not access keys.

## Back-of-the-envelope

**How much Redis memory does the home feed need at 10 million users?**

Assumptions (state them out loud in an interview):

```text
registered users:                     10,000,000
daily active users (40%):              4,000,000
feed entries cached per active user:   200 post IDs
post ID size:                          8 bytes (64-bit)
```

**Option 1: a Redis sorted set per user** (post ID scored by time). Sorted sets are convenient, but each member carries data-structure overhead. A rough planning figure is tens of bytes per member; use 60 bytes:

```text
4,000,000 users x 200 entries x 60 B ~ 48 GB
```

**Option 2: one packed string per user** (200 × 8-byte IDs = 1,600 bytes, plus about 100 bytes of key and overhead):

```text
4,000,000 x 1.7 KB ~ 6.8 GB
```

Same information, **seven times less memory**, because the data structure was chosen for how the feed is actually read (all at once, newest first).

**The post objects themselves:**

```text
hot posts (seen in feeds today):       5,000,000
average serialised post (JSON):        1.5 KB
5,000,000 x 1.5 KB                     ~ 7.5 GB
```

**Total, with headroom and copies:**

```text
feed + posts                     ~ 14.3 GB
+ 30% headroom (growth, fragmentation, buffers)  ~ 18.6 GB
x 2 (primary + replica)   ~ 37 GB of provisioned memory
```

**Hit ratio check:** 200,000 feed and post reads a second at a 99% hit ratio leaves 2,000 a second for Cosmos DB, which is easy. At 90% it's 20,000 a second, which needs ten times the database throughput. That's why the next 10 GB of cache is often cheaper than the database capacity it saves. (Price both on the Azure pricing calculator; never guess.)

> **Mini-challenge:** product wants 500 feed entries per user, and DAU rises to 50% of 10 million. Redo the packed-string feed estimate.

<details><summary>Answer</summary>

5,000,000 × (500 × 8 B + about 100 B) ≈ **20.5 GB**, three times the old 6.8 GB. With 7.5 GB of posts, 30% headroom and a replica: (20.5 + 7.5) × 1.3 × 2 ≈ 73 GB.

</details>

## Production war stories

> **Production war story: the deploy that emptied the cache.** A routine deploy changed the serialisation of the cached `Post` object (a renamed property). The new code couldn't read the old entries, so every read was effectively a miss. The hit ratio fell from 97% to 0% in a minute, and Cosmos DB went to 429s. The fix: put a **version in the key prefix** (`post:v3:42`) so new code reads new keys while old entries age out, **pre-warm** the new version gradually before the switch, and alert on hit ratio, not only latency.

> **Production war story: sessions evicted by the cache.** Early on, PulseStream kept login sessions in the same Redis as the cache, with `allkeys-lru`. During the Drop, cache data grew and Redis evicted the least recently used keys: thousands of idle users' **sessions**. They were logged out mid-purchase. The fix: sessions moved to their own Redis database with `noeviction` and proper sizing; the cache kept `allkeys-lru`.

> **Production war story: the "harmless" KEYS command.** An engineer debugging production ran `KEYS post:*` to count cached posts. Redis runs commands on a single main thread; scanning millions of keys blocked it for seconds, and every request timed out. The fix: use `SCAN` (incremental) for any key iteration, and keep dangerous commands off in production. Many managed Redis offerings let you disable them.

## Interview corner

**Q: What's a cache stampede and how do you prevent it?**
A hot key expires and many concurrent requests rebuild it at once, overloading the database. Prevent it with request coalescing, a short distributed lock, stale-while-revalidate, probabilistic early refresh, and never letting known superstar keys expire under load. More in [Tier 1](#sd-interview-tier1).

**Q: Cache-aside: on a write, do you update the cache or delete it? Why?**
Delete. Updates from concurrent writers can arrive out of order and leave an older value cached; a delete is idempotent and the next read loads the current value. Add short TTLs and versioned sets to close the remaining race.

**Q: Your hit ratio is 99%. Redis goes down. What happens?**
Database load jumps about 100×. Survive it with replicas and zone redundancy, an L1 cache in each instance, a circuit breaker and load shedding in front of the database, and serving stale data where acceptable. Follow-ups in [Tier 2](#sd-interview-tier2).

**Q: One key gets 200,000 reads a second. What do you do?**
Add a short-lived in-process L1 cache, replicate the key across shards, read from replicas, and detect hot keys before they hurt.

**Q: How do you choose a TTL?**
From the business answer to "how stale can this be?", then add jitter. Payments: no cache. Like counts: tens of seconds. Content-hashed media: effectively forever.

## Check your understanding

**1. The hit ratio falls from 99% to 98%. What happens to database read load?**

<details><summary>Answer</summary>

It doubles, from 1% of reads to 2%.

</details>

**2. 2 million keys loaded at once with the same TTL: stampede, penetration or avalanche?**

<details><summary>Answer</summary>

Avalanche. Jitter the TTLs and throttle the warm-up.

</details>

**3. In cache-aside, why delete the key on a write rather than update it?**

<details><summary>Answer</summary>

Concurrent updates can land out of order and leave the older value cached. A delete is idempotent; the next reader loads what's current.

</details>

**4. Sessions and cache share one Redis with `allkeys-lru`. What goes wrong under memory pressure?**

<details><summary>Answer</summary>

Idle users' sessions are evicted like any other key, and they're logged out. Separate them, with `noeviction` for sessions.

</details>

**5. One post gets 200,000 reads a second. Bigger Redis, L1 cache or key replication first?**

<details><summary>Answer</summary>

L1 with a short TTL. A bigger Redis doesn't help: one key still lives on one shard.

</details>

## Key takeaways

1. **A cache reduces normal load, not peak risk.** Always design for the moment it's empty.
2. **Every nine of hit ratio is a 10× cut in database load**, and losing it is a 10× spike.
3. **Cache as close to the user as privacy allows**: edge for public media, Redis for per-user data, never personalised data at a shared layer.
4. **Delete on write, short TTLs with jitter, and versioned sets** keep cache-aside honest.
5. **Stampede, penetration, avalanche and hot keys** each have specific, cheap fixes. Use them before you need them.
6. **Choose data structures for how data is read.** The same feed can cost 48 GB or 7 GB.
7. **Keep must-not-evict data away from the cache** and pick eviction policies deliberately.
8. **Content-hashed URLs are the best invalidation strategy**: there's nothing to invalidate.

## Sources

- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly).
- Alex Xu, *System Design Interview*, volumes 1 and 2.
- Rajesh Nishtala et al., "Scaling Memcache at Facebook", USENIX NSDI (2013): leases, thundering herds and stale sets.
- Andrea Vattani, Flavio Chierichetti and Keegan Lowenstein, "Optimal Probabilistic Cache Stampede Prevention", *Proceedings of the VLDB Endowment* (2015).
- Jeff Dean, "Numbers Everyone Should Know" (latency figures; see [Numbers every engineer should know](#sd-numbers)).
- Redis documentation: key eviction (`maxmemory-policy`), Redis Cluster specification (hash slots, hash tags), client-side caching, `SCAN`.
- Microsoft Learn: Azure Managed Redis — overview, architecture, clustering policies, active geo-replication, persistence, Microsoft Entra authentication.
- Microsoft Learn: HybridCache library in ASP.NET Core; distributed caching in ASP.NET Core; output caching middleware.
- Microsoft Learn: Azure Front Door caching and purge; API Management caching policies (`cache-lookup`, `cache-store`).
- Azure Architecture Center: Cache-Aside pattern; caching guidance.
