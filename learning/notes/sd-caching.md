---
title: Chapter 6 · Distributed caching
track: System Design
date: 2026-12-01
summary: How caches make PulseStream fast, and how they almost broke it. Covers cache-aside to refresh-ahead, TTLs and invalidation, stampedes, penetration, avalanches, hot keys, eviction policies and Redis topology, with an Azure Managed Redis blueprint and .NET code.
---

Two minutes to eight in the Pune office. The big screen is green, a new trailer is ready, and Amit says, "We're fine." After this page, you know what to check before you say that. You can keep fast copies of your data, decide how old they may be, and protect the database behind them.

## Learning objectives

After reading this page, you'll be able to:

- Explain why a cache cuts database load, and where you can put one.
- Compare the five caching patterns and choose between them.
- Keep cached data fresh with TTLs, deletes and versions.
- Fix a stampede, penetration, an avalanche and hot keys.
- Size a Redis cache from simple assumptions.

## In short

A cache keeps a copy of data in a fast place. We do this for data that is slow or costly to get. Then most requests never reach the database.

It is the cheapest way to make a system faster. It is also one of the most dangerous. When a busy cache **misses all at once** (many requests do not find the data), the database gets all the traffic. The database was never sized for that much.

This chapter covers:

- where to cache;
- the five caching patterns;
- how to expire and invalidate (remove old copies);
- the four classic cache failures: **stampede, penetration, avalanche, hot keys**;
- how to survive each one on Azure.

> **Related tracks:** [Azure Services Field Guide: Ch 4 · Relational, NoSQL and caching databases](#azs-databases); [RAG and LLM Applications: Ch 11 · Multimodal RAG, latency engineering and production resilience](#rag-multimodal-latency).

## Words you need

| Word | Simple meaning |
|---|---|
| Cache | A small, fast copy of data that is stored somewhere slower |
| Hit / miss | Hit: the data is in the cache. Miss: it is not. |
| Hit ratio | Out of all reads, the share that the cache answers |
| TTL (time to live) | How long an entry stays before it deletes itself |
| Invalidation | Removing or updating a copy that is out of date |
| Stale | Old, not up to date |
| Expire | Reach the end of the TTL and stop being valid |
| Eviction | Removing entries to make space when memory is full |
| Hot key | One key that gets a very large number of requests |
| Stampede | Many requests rebuild the same missing key at the same time |
| Shard | One part of the data, held on one node |
| Replica | A copy of a node, ready to take over |
| L1 / L2 cache | L1 is inside the app's own memory. L2 is shared, such as Redis. |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |

## The scaling crisis

**Year 2, autumn. 6.5 million daily users.**

[Chapter 5](#sd-storage-engines) put PulseStream's data in the right stores. Now the problem is reads. The home feed, profile pages and post pages get about **200 times** more reads than writes.

Months ago, Amit (backend engineer #1) put **Azure Managed Redis** in front of Cosmos DB. He used the simplest pattern:

- Look in the cache.
- On a miss, read the database.
- Store the result for 60 seconds.

The hit ratio was 97%. Everyone was happy.

Then Thursday came.

**19:58.** The big screen in the Pune office shows the Redis dashboard. The hit ratio is **97.1%**. Cosmos DB is using only a fifth of its throughput (the work it can do).

Rajesh says from the door: "She posts at eight. The push notification goes to eight million phones." Amit does not look up. "The cache is warm (already full of data). We're fine." Meera has heard that before. She moves her chair closer.

**20:00:00.** Priya now has 8 million followers. She posts the trailer (a short preview video) for her biggest Drop. Push notifications go out. Within ten seconds, her post page gets **180,000 requests a second**.

**20:00:01.** The first request misses, because the post is not cached yet. It reads Cosmos DB (about 15 ms) and caches the result. The crowd is still small. During those 15 ms, about 200 other requests also miss and also go to the database. This is bad, but the system survives.

**20:01:01.** The cache entry **expires**. Now the crowd has its full size. In the next 15 ms, about 2,700 requests miss together, and they all ask Cosmos DB for the same document. It cannot answer that many, so no new copy arrives, and the next requests miss too.

- Cosmos DB returns **429 Too Many Requests** for the partition.
- The app tries again. The retries also miss.
- API latency (response time) goes from 40 ms to 8 seconds.

> **Nisha (database engineer), on the incident call:** "We don't have more traffic than a minute ago. We have the *same* traffic, but now the cache is not in front of it. For one key."

**20:03.** Ritu (network and edge engineer) finds a second problem. There are **30,000 requests a second** for post IDs that do not exist, such as `/posts/9999999999` and `/posts/abc123`. They come from a few thousand IP addresses.

These are scrapers (programs that copy data from a site), and they are guessing IDs. Every one misses the cache, because there is nothing to cache. So every one reaches the database.

**20:09.** Amit pins Priya's post in the cache, so it never expires. The database recovers. The team blocks the bots at the edge (the servers closest to users).

**00:00:00, that night.** An old nightly "cache warm-up" job (it fills the cache in advance) had loaded **2 million** popular posts at midnight the day before. Each had a **24-hour TTL**. At midnight they **all expire in the same second**.

A smaller wave of misses hits the database. The person on night duty gets an alert.

**Friday, 10:00.** The team meets to review what happened.

> **Meera (CTO):** "So the cache worked well 97% of the time, and the other 3% almost destroyed us."
>
> **You:** "In three different ways. A **stampede**: thousands of requests rebuild the same expired key at once. **Penetration**: requests for keys that can never be cached. And an **avalanche**: millions of keys expire together. One cache, three ways to fail."
>
> **Rajesh (CEO):** "Can we just buy a bigger Redis?"
>
> **Amit:** "A bigger Redis would not have helped at all. Each problem was the cache *missing* data, not the cache being slow."

> **Aha!** A cache does not reduce the traffic your system can get. It reduces the traffic your **database** usually gets. The important word is "usually". Design for the time when the cache is not there.

## The core mechanism in plain English

First comes the good part: why a cache helps, and where to put it. Then come the four ways in which the same help can go missing.

> [!IMPORTANT]
> A cache lowers your normal load, but not your worst-case risk. Always design for the moment when the cache is empty.

### 1. Why cache: the numbers

**In plain English:** a cache is a small, fast copy of data that lives somewhere slow. You pay for the slow read once. Then you use the answer many times.

**The everyday analogy:** a chef keeps chopped onions and stock (soup base) next to the stove. The chef does not walk to the cold room for every dish. The cold room never says no to a chef. But a database does, when every chef runs there at once.

These are rough numbers, from [Numbers every engineer should know](#sd-numbers):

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

> **Aha!** Every extra "nine" of hit ratio cuts database load by **ten times**. That is why caches are so attractive. It is also why a cache that suddenly drops from 99% to 0% makes database load **100** times bigger.

**Worked example: Thursday in numbers.** At 200,000 reads a second with 97% hits, Cosmos DB gets 6,000 reads a second. For the one key that expired at 20:01:01, the hit ratio was **0%** for a short time. The dashboard for all servers together hardly changed. But one partition got 180,000 requests a second.

Rajesh points at the screen. "But it says 97%. That's still green!"

"That's the average of all keys," Nisha says. "Everybody wants one key tonight, and that key is at zero."

> **Boundary check:** a cache only helps with reads that **repeat** within the TTL. Data that is read once only gets one extra network step.

**Edge cases and exceptions:**

- **Cold start (the cache is empty).** After a deploy, restart or failover (switching to a backup), `h` is 0 and the database gets everything. For example, Cosmos DB then gets 200,000 reads a second, not the usual 6,000. Load the most popular keys before you take traffic.

### 2. Where to cache: the layers

**The everyday analogy:** milk in your fridge, at the local shop, at the big market and at the dairy (milk factory). The fridge is fastest. But if the dairy takes back a bad batch, you hear about it last. But your fridge holds only your milk. A shared edge cache holds everyone's data. That is why personal data must never go there.

A request can get its answer at many points on the way to the database. The earlier it happens, the cheaper it is. For example, a thumbnail from the edge never touches the app or the database.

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
| App memory (L1) | Very hot, small, read-mostly data (Priya's post, feature flags) | One app instance | Short TTL, pub/sub invalidation |
| Distributed (L2, Redis) | Posts, profiles, feeds, sessions, counters | All instances | TTL, explicit delete, events |
| Database buffer pool | Recently used pages | The database | Automatic |

The rule: **cache as close to the user as privacy and freshness allow.** Public data that rarely changes goes to the edge. Data for one user cannot go to a shared edge cache (unless you are very careful with keys and headers). So it lives in Redis.

> **Watch out!** Caching a **personal** response in a shared layer is a classic data leak. One user's page is shown to another user. Never cache responses that depend on the caller at the edge or gateway, unless the cache key includes the user's identity. Even then, it is better not to.

**Worked example: Raju opens Priya's post.**

- The thumbnail (small preview image) comes from the Front Door edge near Pune.
- The post JSON comes from the L1 of his API instance, in microseconds.
- The comment count comes from Redis in about a millisecond.
- Only "have I liked this?" reaches Cosmos DB, because it belongs only to him.

> **Why Front Door for thumbnails, and not Redis?** A thumbnail is the same for everybody. At the edge near Pune, the request ends there and never reaches PulseStream's servers. Redis stands behind the servers, so each picture would still pass through them. But Front Door can't count, sort or lock. Counters stay in Redis. **I'd change when** the answer belongs to one user only. [Duel in detail](#why-redis/h-redis-or-a-cdn)

> **Boundary check:** old data **adds up** across layers. Say the edge keeps it 60 seconds, Redis 60 and L1 5. Then a caption edit can take about 125 seconds to reach everyone, unless invalidation reaches every layer. Each layer is one more place to clear.

**Edge cases and exceptions:**

- **A response with `Set-Cookie`** that is cached at the edge gives one user's cookie to the next user. Remove the header, or do not cache that route.
- **`Vary: User-Agent`** splits one page into thousands of cache entries. Use `Vary` only for things that really change the response.

### 3. The five caching patterns

**In plain English:** the five patterns answer two questions. Who loads the cache after a miss? And on a write, which copy changes first?

**The everyday analogy:** the pass in a restaurant (the counter between kitchen and waiters).

- **Cache-aside:** the waiter checks the pass. If the dish is not there, the waiter walks to the kitchen.
- **Read-through:** the waiter only talks to the pass, and the pass orders from the kitchen.
- **Write-through:** the chef updates the menu board and the recipe book before saying "done".
- **Write-behind:** orders are written on a notepad and taken to the kitchen in groups. If you lose the notepad, you lose the orders.
- **Refresh-ahead:** the baker starts the next tray before this one is empty.

#### Cache-aside (lazy loading)

The application manages the cache itself. It is the most common pattern, and PulseStream used it.

**Algorithm:**

1. Read: look up the key in the cache.
2. Hit: return it.
3. Miss: read from the database, **store it in the cache with a TTL**, and return it.
4. Write: write to the database, then **delete** the cache key. Do not update it (see section 12).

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

On a miss, the **cache** loads from the database. The application only talks to the cache. The flow is the same, but the loading code lives in a cache library or service. In .NET, `HybridCache.GetOrCreateAsync` gives you read-through behaviour inside your own process.

#### Write-through

Every write goes **to the cache and the database together**. Both finish before you confirm the write to the caller (synchronously).

**Algorithm:**

1. Write the new value to the database.
2. Write the same value to the cache.
3. Acknowledge.

Data you wrote recently is always ready to read. But there are costs:

- Every write is slower, because there are two writes.
- You cache data that may never be read. For example, a new bio on a profile that nobody visits this week.
- If step 2 fails after step 1, the cache is stale anyway.

#### Write-behind (write-back)

Writes go **to the cache first**, and you confirm them immediately. The cache (or a background worker) writes them to the database later, in groups.

**Algorithm:**

1. Write the new value to the cache, then confirm.
2. Mark the key as "dirty" (changed, not yet saved).
3. Every few seconds, a worker writes all dirty keys to the database in one group.

It can take a very high number of writes. The like counter in [Chapter 5](#sd-storage-engines) does exactly this. The cost: **if the cache dies before it saves to the database (the flush), those writes are lost.** Use it only for data where you can lose a few seconds, or rebuild it.

#### Refresh-ahead

The cache **reloads popular keys before they expire**, so readers never get a miss.

**Algorithm:**

1. Each entry has a TTL, say 60 seconds, and a refresh point, say 80% of the TTL.
2. When a read finds an entry past that point, return the cached value **and** start a reload in the background.
3. The reload replaces the entry and starts its TTL again.

It is very good for hot keys with demand you can predict. It is wasted work for keys that nobody reads again. For example, nobody needs a fresh page for a Drop that ended yesterday.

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
| Cache-aside | A miss costs one DB read | No change (plus a delete) | Old data up to the TTL. Race conditions possible. | Low | Reads go straight to the database |
| Read-through | Same as cache-aside | No change | Same as cache-aside | Low (the library does it) | Same, if the library can use the database instead |
| Write-through | Recently written keys are ready | Slower (two writes) | Better, but still not perfect | Medium | Writes may fail or slow down |
| Write-behind | Ready | Fastest | The database is behind the cache | High | **Writes not yet saved are lost** |
| Refresh-ahead | Hot keys rarely miss | No change | Newer data for hot keys | Medium | Works like cache-aside |

PulseStream uses a mix:

- **cache-aside** for most reads;
- **refresh-ahead** for the hottest keys;
- **write-behind** only for counters.

**Worked example: write-behind on Priya's likes.** Say likes arrive at 50,000 a second (illustrative). Redis takes each `INCR`, and a worker saves to the database every 2 seconds. That is one database write per post instead of 100,000.

Now say the main Redis node dies 1.5 seconds after a save, before the replica got the data. Then up to about 75,000 likes are lost. For likes, this is a small problem. For money, it is a disaster.

> **Boundary check:** write-through keeps the cache ready, but not **consistent** (always matching the database). Step 2 can still fail after step 1. Write-behind data is not safe until it is saved to the database. Refresh-ahead only helps when you can predict which keys will be read again.

**Edge cases and exceptions:**

- **Two write-behind workers running at once** can save the older total last. Use "set only if newer", or give each group of keys one worker.
- **Refresh-ahead on a deleted item** keeps reloading a 404 (not found). Stop refreshing when the loader says "not found".

> **Mini-challenge:** choose a pattern for each: (a) Drop stock shown on the product page, (b) Raju's home feed, (c) the like counter, (d) a payment's status.

<details><summary>Answer</summary>

(a) Cache-aside with a 1–5 second TTL, or no cache. The real check happens at checkout. (b) Cache-aside with a 30–120 second TTL. Add refresh-ahead for very active users. (c) Write-behind. There are very many writes, and losing a second of likes is fine. (d) No cache. The user takes action based on the answer.

</details>

### 4. TTLs: how long is "fresh enough"?

**The everyday analogy:** a use-by date on milk. Nobody tastes the bottle. You throw it away on that date. It is cheap and easy to predict. But sometimes you throw away good milk, or drink milk that is already bad.

A **TTL (time to live)** is the simplest way to invalidate. The entry deletes itself after N seconds. To choose N, ask: **"How old can this data be before a user notices or something breaks?"**

| Data | Reasonable TTL | Why |
|---|---|---|
| A video thumbnail URL with a content hash | Days to forever | The URL changes when the content changes |
| A creator's profile | 5–15 minutes | It rarely changes. A little old data is not noticed. |
| A post with its like count | 30–60 seconds | Counts change a little. Nobody cares. |
| A user's home feed | 30–120 seconds | New enough, and saves the costly work of building the feed |
| Drop stock level shown on the page | 1–5 seconds, or don't cache | Users act on it. The real check happens at checkout. |
| A payment status | Don't cache | Must be exact |

**TTL jitter** (a small random change). Never give a large group of keys the same TTL. Add a random spread:

```text
ttl = base_ttl x (1 + random(-0.1, +0.1))      // +/-10%
```

That one line would have stopped the midnight avalanche. The 2 million keys would have expired over about 4.8 hours, not in one second.

**Worked example: the maths of jitter.**

- 4.8 hours is 17,280 seconds.
- 2,000,000 ÷ 17,280 ≈ **116**.
- So about 116 keys expire each second, not 2 million in one second.

The database does not even notice.

> **Boundary check:** a TTL limits the age of the **copy**, not the age of the data. Say you load from a replica that is 5 seconds behind. Then a "new" 60-second entry can show data that is 65 seconds old. If users must see their own edit, also delete the key on write.

**Edge cases and exceptions:**

- **A jitter spread of 1.0 or more** can give a zero or negative TTL. Set a sensible minimum.
- **Sliding expiration** (restart the TTL on every read) keeps a popular, old entry alive forever. For anything that changes, use a fixed expiry time.

### Freshness budgets: how old may an answer be?

A **freshness budget** is the oldest that data may be at the moment a user sees it. The business sets it, for example "a like count may be 10 seconds old". It isn't the same as one TTL.

Think of a printed train timetable copied from a poster, which was copied from the office list. Each copy adds its own delay.

Every step between the source and the screen spends part of the budget. Add up the worst case for each step:

1. The delay until the change reaches the cache or read copy.
2. The longest time each cache layer may keep it, including serving stale data.
3. The gap between two requests from the app, if it polls (asks again and again).
4. The time to send and draw the answer.

This table shows a 10-second budget for a live score. The numbers are for illustration.

| Step | Worst case |
|---|---|
| Source to Redis, by event | 1 s |
| Edge TTL | 3 s |
| App polls | every 5 s |
| Network and drawing | 1 s |
| Total | 10 s |

The budget is now fully spent. If somebody adds a 5-second in-memory cache, you break the promise, although each setting looks small.

If the budget is very tight, remove steps before you shorten every TTL. You can push the change to the app, so there is no polling gap. You can keep one short edge TTL, so many users still share one answer. A TTL of one second still helps when thousands ask each second.

Measure it, too. Put the source time into the answer, and record the age when the app shows it. The common mistake is to check each layer alone and never the total.

### 5. Invalidation: the hard part

**In plain English:** invalidation means telling every copy "you are out of date". It is hard for these reasons:

- You must find every copy.
- You must reach it after the write is safely saved.
- You must cope when the message is late or lost.

**The everyday analogy:** a product recall (a company takes back a bad product).

| In the shop | In the cache |
|---|---|
| The use-by date | TTL |
| The shop removes the item | Explicit delete |
| A new version with a new barcode | Versioned key |
| The maker's letter to every shop | Event-driven invalidation |

A shop that misses the letter finds out next week. A cache that misses the event shows the old value until its TTL ends.

Phil Karlton made a well-known joke: there are only two hard things in computer science, cache invalidation and naming things. Here are the tools, from simplest to strongest.

| Strategy | How it works | Freshness | Cost | Use for |
|---|---|---|---|---|
| **TTL only** | Entries expire on their own | Old data up to the TTL | Free | Data where slightly old values are fine |
| **Explicit delete on write** | The code that writes the database also deletes the cache key | New after the write, except for race conditions | Every write path must remember to do it | Data used by one service |
| **Versioned keys** | The key includes a version (`profile:42:v7`). A write raises the version, so nobody reads old entries again. | New as soon as the version is read | Old versions stay until evicted | Data where it is cheap to know the version |
| **Event-driven invalidation** | The database changes. A change feed or outbox event goes out. A worker deletes or reloads keys in every cache. | New after the event delay | A pipeline to run | Data cached by many services |
| **Versioned values** | Store a version with each value. Only overwrite if the new version is higher. | Stops old data overwriting new data | A script on each write | Hot keys with several writers at once |

PulseStream uses event-driven invalidation to keep the caches of several services correct. Cosmos DB's **change feed** (a list of changes) publishes "post 42 changed". A transactional outbox from [Messaging Chapter 3](#messaging-outbox) can also do this. Then every service that caches post 42 deletes its copy.

**Worked example: Priya fixes a spelling mistake at 20:15.**

1. Cosmos DB saves the caption.
2. The change feed sends "post 42 changed" to the invalidation worker in about a second (illustrative).
3. The worker deletes `post:42` in Redis.
4. It sends a pub/sub message (one message to all listeners), so every instance drops its L1 copy.

Users see the old text for about a second, not for a 60-second TTL.

> **Boundary check:** event-driven invalidation is **at least once and a little late**, never instant. An event can arrive more than once, so deletes must be idempotent. For example, "post 42 changed" comes twice. The second delete finds nothing to delete, and that's fine. Keep the TTL as a safety net for the day the worker is down.

**Edge cases and exceptions:**

- **Deleting before the commit (final save).** If the transaction commits 50 ms after the delete, a reader can cache the old value in between. Delete after the commit, or from the change feed.
- **Copied data (denormalised).** If Priya's display name is stored inside 10,000 cached feed pages, one name change means 10,000 deletes. Cache only IDs in feeds, and get names from a profile cache.

### Source timestamps and versioned namespaces for bulk changes

**Carry the source time with the value.** A TTL counts from the moment you saved the copy. It doesn't know when the fact itself was made. Think of PulseStream's Drop page showing a stock count. If the feed that updates the count stops, the cache keeps saving the same old number, and it looks fresh. Sliding expiry makes it worse, because every read restarts the clock, so a popular key may never expire.

So store the time the source made the value, next to the value. When you read, compare that time with now. If the value is older than your limit, don't use it: load it again, or say it isn't available. Use absolute expiry for data with a hard age limit. To check that it works, chart the oldest age you served, and alert when it passes the limit. Then stop the update feed in a test and watch the alert fire.

**Change the namespace for bulk changes.** A namespace here is a version label that is part of every key, such as `price:v7:SKU123`. Deleting keys one by one is fine for one edit. For two million edits it takes a long time, so old and new values are mixed. Every delete also causes a miss, and the database gets a flood of single-row reads.

Instead, write the new data first. Then fill the `v8` keys in the background, at a speed the database can take. Finally, change one pointer from `v7` to `v8`. All readers switch at almost the same moment, and the old keys expire by their TTL. You need memory for both versions for a while. Check the hit ratio and database load during the switch: both should stay almost flat.

### 6. Failure mode 1: the cache stampede (thundering herd)

This is what happened at 20:01. A hot key expires. **Every request at that moment** finds the miss and tries to rebuild the key at the same time.

Analogy: a popular bakery makes one tray of bread at a time. The tray is empty. One baker should make the next batch while customers wait. Instead, **every customer in the queue walks into the kitchen and starts baking**.

Real customers would see the crowd and stop. Requests cannot see each other. So you must build the "someone is already baking" sign yourself.

There are five fixes. They work well together.

**Fix 1: request coalescing (single-flight, many requests share one load).** Inside one app instance, only the **first** request for a missing key loads it. Other requests for the same key wait for that result.

1. A request for key K misses.
2. Check a list of "loads in progress". If there is one for K, wait for it.
3. If not, record a new load for K. Do the load, cache the result, and give it to everyone who is waiting.

This changes "every waiting request reads the database" into "one read per app instance". With 60 instances, that is 60 reads. .NET's **HybridCache** does this for you inside the process.

**Fix 2: a distributed lock (a lock shared by all servers).** You want one load in total, not one per instance. The first instance takes a short Redis lock (`SET lock:K token NX PX 5000`), rebuilds the value, and frees the lock.

Others do not wait for the lock. They **return the old value** if they have one. If not, they wait a little and check the cache again. (Locks are tricky. See [Chapter 9](#sd-coordination).)

**Fix 3: stale-while-revalidate (return old data while loading new data).** Keep two times on each entry:

- a **soft** expiry: when the entry should be reloaded;
- a **hard** expiry: when the entry must not be used any more.

Between the two, return the old value at once and reload in the background. Users never wait.

This is the life of one hot entry with a soft and a hard expiry:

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

**Fix 4: probabilistic early expiration ("XFetch", reload early by chance).** Each reader makes a random choice. A reader is more likely to reload **early** when the entry is close to expiry, or when reloading takes a long time.

One lucky request reloads the key a little before it expires. So the key never expires while traffic is high.

```text
delta  = how long the last reload took (seconds)
beta   = a setting you can change, 1.0 by default
         (higher = reload earlier)
expiry = when the entry expires
reload early if:
  now - delta * beta * ln(random(0, 1]) >= expiry
```

`ln` of a number between 0 and 1 is negative. So the left side means "now plus a random amount of extra time". This comes from a paper by Vattani, Chierichetti and Lowenstein on the best way to prevent stampedes (see Sources).

**Fix 5: never let the hottest keys expire.** Do this for the few very popular items you can predict, such as Priya's Drop page during the Drop. Use refresh-ahead with no hard TTL. When the content really changes, invalidate it with an event.

**Worked example: all the fixes at 20:01:01.**

| Protection in place | Cosmos DB reads when `post:42` expires |
|---|---|
| None (Thursday) | \~2,700 in the first 15 ms, then retries as well |
| Request coalescing, 60 instances | 60 |
| Coalescing plus a Redis lock | 1, while the others return the old value |
| Stale-while-revalidate or XFetch | 1, **before** the expiry, so nobody waits |

> **Boundary check:** coalescing works only **inside one instance**. 400 instances mean 400 rebuilds. A lock is one more part that can fail: it can expire during the rebuild. Stale-while-revalidate only helps where a slightly old value is acceptable. It is not acceptable for stock or payment status.

**Edge cases and exceptions:**

- **The load fails with an error.** With coalescing, every waiting request gets the error at once. Return old data if you can. Also cache the failure for a second, so the next group of requests does not all retry at the same moment.
- **The lock expires before the rebuild ends** (5-second lock, 7-second rebuild), and a second rebuild starts. Make the lock time longer than the slowest rebuild. Also use the versioned set from section 12.

> **Mini-challenge:** Amit adds only request coalescing. In the next Drop, autoscale (adding servers automatically) takes the API from 60 to 400 instances, just as Priya's post expires. How many database reads does the expiry cause? What else does adding instances do?

<details><summary>Answer</summary>

Up to 400, one per instance. The system will probably survive that. The hidden cost is that the **340 new instances start with empty L1 caches**.

So every hot key misses L1 on each of them at once. That load goes to the busiest Redis shard. Add a lock or stale-while-revalidate for the hottest keys. Fill L1 before a new instance takes traffic.

</details>

### Stampede protection across many app instances

A stampede happens when many requests rebuild the same missing key together. Many libraries protect you by letting only one caller load the value while the others wait. But check how far that protection reaches.

HybridCache does this inside one instance. Microsoft's documentation says the coordination doesn't extend to other instances, even when they share the same second-level cache. So with 50 pods (for illustration), one expiry can still cause 50 database loads. The copies in the 50 local caches are then filled at the same second, so they also expire together next time.

You have three tools, and you can combine them:

- Give the local copy a much shorter life than the shared copy. Most pods then refill from Redis, not from the database.
- Refresh a popular key before it expires, from one background job. Readers never see it missing.
- For a very costly load, take a short lock in Redis. Only the pod that wins the lock loads, and the others wait briefly or use the old value. The lock needs an expiry, so a dead pod can't block everyone.

Add jitter (a small random extra time) so local copies don't stay in step. To prove it works, count loader calls for each expiry of one hot key. If the count equals the number of pods, sharing works inside each pod only. After the fix it should be close to one.

### 7. Failure mode 2: cache penetration

This is what the bots did at 20:03. They asked for keys that **do not exist**. The cache cannot help, because there is nothing to cache. So every request goes to the database.

Analogy: people phone a shop as a joke and ask for products the shop has never sold. The shop assistant checks the storeroom every single time.

Fixes:

1. **Check the input first.** A PulseStream post ID is a 64-bit number with a known format ([Chapter 9](#sd-coordination)). Reject `abc123` before any lookup.
2. **Cache the "not found".** Store a small marker called a tombstone (`post:9999999999 → NULL`) with a **short** TTL, say 30–60 seconds. Repeat lookups now get a cache hit. Keep the TTL short, in case the ID is created later.
3. **Put a Bloom filter in front.** A Bloom filter is a small structure that can say "definitely not there" or "maybe there". Keep one for every post ID that exists ([Chapter 5](#sd-storage-engines)). If it says "definitely not", return 404 without using the cache or the database. A false "maybe" only means one extra lookup.
4. **Limit request rates at the edge.** Thousands of misses a second from a few clients is abuse, not normal traffic. Block it with rate-limit rules in Front Door's WAF (web application firewall) ([Chapter 8](#sd-resilience)).

Here are the four defences in the order a request meets them:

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

> **Watch out!** If you cache "not found" for too long, you get a different bug. A creator publishes a post, and followers keep getting 404 for minutes. Use short TTLs, and delete the tombstone when the item is created.

**Worked example: Ritu's 30,000 fake requests a second** (the split is illustrative).

- Say a third have a wrong format, like `abc123`. Input checks drop 10,000 a second at no cost.
- A Bloom filter set for 1% false positives rejects about 19,800 of the other 20,000.
- The 200 that get through hit a tombstone after their first lookup.

> **Boundary check:** a Bloom filter must know an ID **before** anyone can ask for it. If a new post goes live before the filter is updated, followers get 404 for a real post. Add the ID to the filter as part of creating the post.

**Edge cases and exceptions:**

- **Deleted posts** stay in a standard Bloom filter, because you cannot remove from it. Requests for them go on to the tombstone cache. Rebuild the filter from time to time.
- **Tombstones use memory.** 30,000 **different** fake IDs a second with a 60-second TTL is 1.8 million tombstones. That is about 180 MB at 100 bytes each (illustrative). Keep the TTL short, and let the edge limit do most of the work.

### Cache only real answers, never failures

A cache can't judge an answer. It saves what you give it. Suppose a database call times out, and your code catches the error and returns an empty list with status 200. That looks like a real answer. The cache may keep "this category has no products" for hours, long after the database is healthy again.

Compare it with a shop assistant who can't reach the storeroom. "I can't check right now" is honest. "We have none" sends the customer away.

Keep these cases apart:

| What happened | Reply | Cache it? |
|---|---|---|
| Data found | 200 with data | Yes, normal TTL |
| Truly nothing there | 200 with an empty list, or 404 | Yes, short TTL |
| The source failed or was too slow | 503 or another error | No |

Do it like this:

1. Let the error travel up. Don't turn an exception into an empty result.
2. In the code that fills the cache, store only after a successful read. A `HybridCache` factory that throws stores nothing.
3. Send `Cache-Control: no-store` with error replies, so shared caches don't keep them.
4. If you have an older good copy, you may serve it for a limited time and record that you did.
5. Watch for sudden changes, such as the share of empty answers. Keep a way to purge one key or path.

Test it on purpose. Stop the database in a test environment, make requests, start it again, and check what users see. The common mistake is a friendly fallback value that quietly becomes the cached truth.

### 8. Failure mode 3: cache avalanche

This is what happened at midnight. **Many keys expire at the same moment**, or the **cache itself stops working**. Then a large part of all traffic hits the database at once.

Analogy: snow collects slowly on a mountain all winter. Then one warm morning it all falls at once.

"But 24 hours is a good TTL for a post," Amit says.

"For one post, yes," you say. "You gave the same alarm clock to 2 million of them, and they all rang at midnight."

Fixes:

1. **TTL jitter**, as in section 4. It spreads expiry times out.
2. **Fill the cache slowly.** If you load a cache in advance, spread the loading and the expiry times over hours, not one second.
3. **Caching at several levels.** An L1 cache in each app instance still works for its hottest keys when L2 (Redis) is down.
4. **Replicas and failover for the cache.** Use a main Redis node with replicas, in several availability zones (separate data centre buildings). Then one failed node does not empty the cache.
5. **Protect the database when the cache is down.** Use a **circuit breaker** (it stops calls to a failing service) around the cache. Use **load shedding** (reject some requests) and **request coalescing** in front of the database. Then an empty cache makes the service weaker, but does not destroy it ([Chapter 8](#sd-resilience)).
6. **Return old data when the load fails.** If the database is overloaded, a two-minute-old feed is far better than an error page.

**Worked example: one shard switches to its replica.** PulseStream's Redis has three shards. One main node dies. For a few seconds, until the replica takes over, a third of the keys cannot be reached.

- Reads are 200,000 a second, and the hit ratio is 99%.
- Cosmos DB jumps from about 2,000 reads a second to about **68,000**.
- That is 34 times the normal load.

L1 takes the hottest keys, and a circuit breaker returns old data. So users see a slightly older feed, not an error page.

> **Boundary check:** replicas protect you when a **node** dies, not when the cache is **emptied**. Some things leave every replica empty too. These are a `FLUSHALL` command, a change in how data is saved (see the war stories), or a restart with persistence (saving to disk) turned off.

**Edge cases and exceptions:**

- **The warm-up job can also cause an avalanche.** Loading 2 million keys in one minute puts heavy load on the database while loading. Slow the job down and add jitter to its TTLs.
- **Autoscaling the database** takes minutes. An avalanche takes seconds. Protect with load shedding and coalescing, not with adding capacity.

### 9. Failure mode 4: hot keys

**The everyday analogy:** a stadium has twenty entry gates, but every fan waits at Gate 7, because the ticket says Gate 7. You fix this by printing other gate numbers on the tickets, not by making Gate 7 bigger.

One key can be too popular even if it never expires. In a Redis cluster, every key lives on **one** shard. Say Priya's post gets 180,000 reads a second.

That one shard (and its network card) takes all of them, while the other shards do nothing. This is the cache version of the celebrity problem from [Chapter 4](#sd-replication-sharding).

Fixes:

1. **L1 cache inside each process with a short TTL (1–5 seconds).** With 60 app instances, the shard gets at most about 60 reads per reload period, not 180,000 a second.
2. **Copy the key.** Store N copies (`post:42:r0` … `post:42:r7`). Each one lands on a different shard. Readers pick one at random. Writers update or delete all N.
3. **Read from replicas.** If your Redis setup allows this, hot keys spread across the main node and its replicas. You must accept slightly old data.
4. **Find hot keys.** Measure the request rate of each key in your client. Redis also has tools for finding hot keys. You cannot fix a hot key you have not found.

**Worked example: spreading 180,000 reads a second.**

- With a 5-second L1 on 60 instances, Redis gets about 60 reads per 5 seconds for `post:42`. That is **12 a second**.
- With eight copies and no L1, each shard still gets about 22,500 a second.

Amit isn't happy with L1. "Then somebody sees an old caption for 5 seconds."

"Yes, that's the price," you say. "For it, Redis answers 12 questions a second and not 180,000." So L1 comes first, and copying keys is the backup plan.

> **Boundary check:** every fix gives up some freshness to spread the load. Each instance's L1 can be out of date by one TTL. Updating eight copies does not happen in one step (not atomic), so two readers can get different values for a short time.

**Edge cases and exceptions:**

- **Hash tags that cause harm.** If you start every key of a creator with `{creator:priya}`, they all go to one slot on one shard. You have built a hot shard yourself. Use hash tags only for keys that are read together.

### Big keys and large values slow down Redis

**Big keys block their shard.** A big key is one name that holds a huge amount, such as a set with tens of millions of followers. Redis runs commands on a shard mostly one at a time, so one slow command makes every other key on that shard wait. Deleting the whole set frees millions of items. A single key can't be split across shards, so moving it during scaling moves all of it as one block. Copying to the replica also becomes slow and may break.

The fix is in the data model. Give every collection a size limit, or split it into many keys, for example `followers:{id}:0` to `followers:{id}:63`. Delete large keys with `UNLINK`, which frees memory in the background. Find them before users do: scan for the largest keys and alert on their size.

**Large values fill the network.** A cache is limited by bytes as well as by requests. Bandwidth used is request rate multiplied by value size. For illustration, 10,000 reads a second of a 20 KB value is 200 MB a second. If the value grows to 200 KB, it becomes 2 GB a second, though the request rate is the same. Answers then queue behind each other, and small commands wait too.

So cache only what the screen needs. Store the first page of a timeline, not all of it. Keep IDs in the list and fetch details for the few you show. Compress large values if CPU allows. In .NET, objects of 85,000 bytes or more go on the large object heap, which adds costly memory clean-ups. Watch bytes per second against the limit of your cache size, not only operations per second.

### 10. Eviction: what to throw away when memory is full

**The everyday analogy:** a small office fridge. LRU throws away what nobody has touched for the longest time. LFU keeps the milk that everyone uses daily. `noeviction` is a note on the door: "Full. Take your lunch home."

A cache has limited memory. When it is full and a new entry arrives, something must be removed.

| Policy | Evicts | Good for | Bad for |
|---|---|---|---|
| **LRU** (least recently used) | The entry not used for the longest time | General use, where recent data is read again | One big read of many keys can push out the hot data |
| **LFU** (least frequently used) | The entry used least often | Popular "celebrity" keys that should stay | New keys find it hard to build up a use count |
| **FIFO** | The oldest entry | Very simple | Does not look at popularity at all |
| **TTL-based** | The entry closest to expiring | Data where the TTL shows how useful it is | Keys without TTLs are never removed |
| **Random** | Any entry | Very cheap, works better than you expect | Can remove hot keys |

Redis has a setting called `maxmemory-policy` with these choices:

- `noeviction` (reject writes when full);
- `allkeys-lru`, `allkeys-lfu`, `allkeys-random`;
- `volatile-lru`, `volatile-lfu`, `volatile-random` and `volatile-ttl`.

The `volatile-` choices only remove keys that have a TTL. Redis does LRU and LFU **approximately** (not exactly). It checks a few sample keys instead of tracking every use. This is fast and good enough.

> **Aha!** For a pure cache, `allkeys-lru` or `allkeys-lfu` is usually right. The same Redis may also hold data that **must not** be removed (sessions, rate-limit counters, locks). Then either give those keys no TTL and use a `volatile-*` policy, or, much better, **use a separate Redis database or instance** for them.

**Worked example: the analytics job.** A job runs every night and reads a million old posts through the cache.

- With `allkeys-lru`, each one counts as "recently used" and pushes out Priya's hot keys. In the morning, the hit ratio drops while those keys reload.
- With `allkeys-lfu`, posts read once never get a high enough use count to replace the hot data.
- Even better, the job does not use the cache at all.

> **Boundary check:** eviction only starts when memory reaches `maxmemory`. With `noeviction`, a full cache **rejects writes**. So an app that does not handle a failed `SET` starts to get errors. A `volatile-*` policy with no TTLs on any key has nothing to remove, and behaves the same way.

> **Mini-challenge:** a Redis with `allkeys-lru` holds cached posts and also the rate-limit counters for each IP address from [Chapter 8](#sd-resilience). During a bot attack, memory is at 98%. What happens to an attacker's counter?

<details><summary>Answer</summary>

If an attacker stops for a short time, the counter becomes "old". LRU may remove it. The next request then starts a new counting period, so the limit resets and nobody notices. Move the counters to their own Redis with `noeviction`, as in the sessions war story below.

</details>

**An LRU cache in C#, the classic way: a dictionary plus a doubly linked list** (a list you can walk in both directions).

**Algorithm:**

1. The dictionary links each key to its node in the list. This makes lookup O(1) (same speed at any size).
2. The list is ordered from most recently used (front) to least recently used (back).
3. **Get:** find the node, move it to the front, and return its value.
4. **Put:** if the key exists, update it and move it to the front. If not, add a new node at the front. If the cache is now too big, remove the back node and its dictionary entry.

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

**The everyday analogy:** a city library is split into three buildings by book number. Each building has a photocopy archive across town. Two books from different buildings mean two trips. But the copies are made a little after each book arrives. So a fire can destroy the newest books before they are copied.

One Redis node has a limit on memory, CPU and network. To go past it, you need more nodes. Then you must choose how keys are spread and copied.

**Replication (copies).** Each shard has a **primary** (main node) and one or more **replicas**. Writes go to the primary. They are copied to replicas a little later (asynchronously). A replica takes over if the primary fails, and may also answer reads. Replication keeps the service up and adds read capacity. It does not add memory.

**Sharding (splitting).** Keys are divided between shards. Redis Cluster does this with **16,384 hash slots** (numbered groups). Each key goes to a slot with `CRC16(key) mod 16384`, and each shard owns a range of slots.

A cluster grows by moving slots between shards. Some commands use several keys and need them on the same shard. For this, you wrap part of the key in a **hash tag**. `{post:42}:likes` and `{post:42}:meta` both hash only `post:42`.

**Consistent hashing.** Before Redis Cluster, many teams (and memcached clients) spread keys with **consistent hashing**. Nodes and keys sit on a circle (a ring). Each key belongs to the next node going clockwise.

Adding a node moves only about 1/N of the keys. You saw the ring in [Chapter 4](#sd-replication-sharding). Fixed hash slots are a similar idea that is easier to manage.

**Client-side caching.** Newer Redis versions can *track* which keys a client has read. When those keys change, Redis sends an **invalidation message**. So the client can safely keep a local L1 copy. It is powerful, but not all client libraries support it yet. Check yours before you depend on it.

**Worked example: three shards to four.** Each shard owns about 5,461 slots. Adding a fourth shard moves about 4,096 slots, a quarter of all keys. The cluster stays online, and clients follow the redirects.

Then Amit's `MGET post:41 post:42` fails with a `CROSSSLOT` error. "But it works on my laptop!"

"Your laptop has one shard," Nisha says. "Here, your two posts live in two different houses." In cluster mode, the keys must share a hash tag, or the client must split the call.

> **Boundary check:** replication is not instant. So a failover can lose the last writes that the old primary had confirmed. For a cache, you lose a few keys. For a lock or a counter, the result can be wrong ([Chapter 9](#sd-coordination)).

**Edge cases and exceptions:**

- **Lua scripts and transactions** can only use keys in one slot. Plan your key names before you write the script.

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

### More copies, emptier caches

A cache in the memory of each instance is very fast. But every instance fills its own. If you go from one copy to six, each one sees only a sixth of the requests, and so it finds the answer less often.

**The everyday analogy:** one shop assistant learns the prices quickly. With six assistants, each one has to look up every price once.

Take one item that's asked for 60 times a minute and may stay in the cache for one minute. The numbers are for illustration.

| Instances | Lookups in the database each minute | Hit ratio |
|---|---|---|
| 1 | 1 | 98% |
| 6 | 6 | 90% |
| 12 | 12 | 80% |

So a higher **minimum** number of instances, made for safety, can raise the load on the database. It costs most at night, when few requests are spread over many copies.

There's a second effect. Two instances can hold different ages of the same record. If both change it, one of them starts from an old version, and the write is refused or overwrites the other. So always read the record fresh before a change.

What helps:

1. **Add a shared cache behind the small ones.** The first instance fills it, and the other five find the answer there. .NET's `HybridCache` can work in this way, if you connect a shared store such as Redis.
2. **Use fewer, larger instances**, if you still have enough for a failure.
3. **Don't scale out for a slow database.** You'd add more misses to it.
4. **Measure the hit ratio per instance** before and after you change the number.

Sending the same user always to the same instance also helps, but then one busy user can overload one copy.

**The mistake:** you raise the minimum to be safe, and look only at the CPU of the app.

### 12. Keeping the cache consistent with the database

**The everyday analogy:** a reporter takes a photo of the notice board and then gets stuck in traffic. The notice is corrected. Later the reporter puts up the old photo in the news office. Now the office trusts the old notice. A cache is only a few milliseconds late, but this can happen thousands of times a day.

Cache-aside has a well-known race condition. Here it happens when Raju edits his bio while someone views his profile:

1. A reader misses the cache and reads Raju's profile from the database: **old bio**.
2. Before the reader stores it, Raju saves a **new bio**. The writer updates the database and **deletes** the cache key.
3. The reader is a few milliseconds slow. It now stores the **old bio** in the cache.
4. The cache returns the old bio until the TTL ends.

```mermaid
sequenceDiagram
  participant R as Reader
  participant C as Cache
  participant D as Database
  participant W as Writer
  R->>C: GET profile Raju
  C-->>R: miss
  R->>D: read profile
  D-->>R: old bio
  W->>D: UPDATE bio to new
  W->>C: DELETE profile Raju
  R->>C: SET profile Raju to old bio
  Note over C: stale until the TTL expires
```

Amit wants to save one step. "Why do we **delete** the key? I have the new bio in my hand. I can just write it into the cache."

"And if two people save at the same moment?" Nisha asks. "The *older* bio can arrive last, and it stays until the TTL ends. If you both delete, the order doesn't matter." So deleting is idempotent: the next reader loads the current value.

Ways to reduce or remove the race:

| Technique | How | Strength |
|---|---|---|
| **Short TTL** | Limit how long an old value can live | Always do this |
| **Delayed double delete** | Delete on write, then delete again after a short delay (longer than a normal read) | Cheap. Closes most of the time gap. |
| **Versioned set** | Store a version number with the value. A script only writes to the cache if the new version is higher than the cached one. | Fully stops old data overwriting new data, for writers that know the version |
| **Leases** | On a miss, the cache gives out a lease token (a permit). A write is only accepted with a valid token, and a delete cancels open leases. Facebook's memcache paper describes this. | Strong, but the cache must support it |
| **Invalidate after commit, from the change feed** | The database's own change stream starts the delete, after the write is safely saved | No write path can be forgotten |

PulseStream uses:

- short TTLs everywhere;
- versioned sets for posts and profiles (Cosmos DB documents already have an `_etag` and a timestamp);
- change-feed invalidation across services.

**Worked example: the race, millisecond by millisecond.**

| Time | What happens |
|---|---|
| 0 ms | The reader reads the old bio |
| 3 ms | Raju's write commits |
| 4 ms | The key is deleted |
| 9 ms | The reader, delayed by a garbage-collection pause (memory clean-up), stores the old bio |

- With only a 60-second TTL, the old bio lives for 60 seconds.
- With a delayed double delete at 500 ms, it lives for about half a second.
- A versioned set alone does not help here. The key is empty after the delete, so the script accepts version 6. It only stops an old value from replacing a **newer cached** one.
- Leases close this exact gap, because Raju's delete cancels the reader's lease.

> **Boundary check:** none of these make a cache **linearisable** (behaving like one single, always current copy). Sometimes a user must see their own change at once, such as Raju checking his new bio. Then read that one item from the database for a few seconds after the edit.

**Edge cases and exceptions:**

- **Loading from a replica that is behind** stores an old value, even without a race. Load hot, often edited keys from the primary.
- **The delete fails** (a Redis timeout) after the commit. Try it again, and let the change-feed worker delete again. Deletes are idempotent.

> **Mini-challenge:** find the bug. A new service saves a profile like this. First it runs `SET profile:42` with the new bio. Then it runs `UPDATE` in the database. The `UPDATE` fails a validation check and is rolled back (cancelled).

<details><summary>Answer</summary>

The cache now shows a bio that **never existed** in the database, until the TTL ends. Write to the database first, then delete the key.

</details>

### 13. Sizing: how big should the cache be?

Rajesh has an easy answer. "All of it!"

"Memory is expensive," Nisha says. "And most old posts are waiting for a reader who never comes."

You do not need to cache everything. Usually a small share of keys gets most of the traffic. The **80/20 rule** (20% of items get 80% of the use) is a rough guide. On social platforms it is often even more uneven.

**Sizing method:**

1. Estimate the **working set**: the items that will be read in a normal day (or in one TTL period).
2. Take the top 20% (or the share that covers \~80–95% of reads, using your real access logs).
3. Multiply by the average item size **in memory**. Include the key, the extra memory of the data structure, and the saved format.
4. Add spare space (25–50%) for growth, fragmentation (wasted gaps in memory) and replication buffers.
5. Multiply by the number of copies (primary plus replicas, plus geo-replicas in other regions).

You will do this with real numbers in the back-of-the-envelope section below.

> **Boundary check:** the uneven spread changes under load. On a normal day, the top 20% of posts may get 90% of reads. During a Drop, one creator can get half of all reads. Size for the normal day, then check the hottest shard for the Drop.

## Trade-offs and alternatives

No single choice is right for every feature. Read the hidden costs before the advantages. For example, likes may use write-behind, and a payment never may.

### Caching layers

| Layer | Why | When to use | When NOT to use | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|---|---|---|
| Edge (Front Door) | Answer near the user | Public, shared content: media, public pages | Personal or sensitive responses | Lowers latency and load on your servers across the world | Clearing the cache is quite slow. Old data until TTL. | A wrong cache key leaks data. Outgoing data billing changes. |
| Gateway (APIM) | Avoid repeating the same API calls | Public reference data APIs | Responses for one user | No code changes | Limited control | One more place to check for old data |
| L1 in-process | Reads in microseconds. Keeps working during short Redis problems. | Very small, hot data that is mostly read | Large data or data that changes often | Fastest. Takes the load of hot keys. | Each instance has its own copy, so instances can disagree | Memory on each instance. Invalidation must reach all instances. |
| L2 Redis | Shared, fast, large | Most cached data, sessions, counters | Data that must never be lost and must be exact | Shared by all instances. Many data types. | One network step. A system to run. | Memory is expensive. Hot shards. Failover behaviour. |

### Caching patterns

| Pattern | Why | When NOT to use | Hidden cost |
|---|---|---|---|
| Cache-aside | Simple and safe (cache down = slower, not broken) | Keys that are written often and read once | Every write path must invalidate. Race conditions. |
| Read-through | Keeps loading code in one place | When the loader needs data from the request | You depend on a cache library |
| Write-through | Data is ready to read after a write | Data that is written often and rarely read | Writes take twice as long. You cache data nobody reads. |
| Write-behind | Takes a very high number of writes | Anything you cannot lose | Lost writes on failure. You must run the saving pipeline. |
| Refresh-ahead | Hot keys never miss | Keys that are rarely used | Background loads for keys nobody reads |

### Stampede fixes

Start with the first row. It costs almost nothing, and you always need it.

| Fix | Strength | Cost | Use when |
|---|---|---|---|
| Request coalescing | Works per instance | Almost free (built into HybridCache) | Always |
| Distributed lock | One rebuild across all servers | Lock handling, timeouts | Rebuilds that are very expensive |
| Stale-while-revalidate | Users never wait | Must store soft and hard expiry | Data where a few seconds old is fine |
| Probabilistic early expiry | Spreads reloads naturally | A little extra reload work | Many hot keys with different rebuild times |
| No expiry + event invalidation | Hot keys never miss | An event pipeline | A few very popular items you can predict |

**How to choose, in one rule:** *Cache data when you can say in seconds how old it may be. Put it in the layer closest to the user that privacy allows. Design for the time when the cache is empty.*

> **Mini-challenge:** choose the layer: (a) the public Drop countdown page, (b) Raju's count of unread notifications, (c) the country codes used at checkout.

<details><summary>Answer</summary>

(a) The edge, with a short TTL and versioned files: millions of identical reads. (b) Redis, with one key per user, deleted on each new notification. Never a shared edge cache. (c) API Management caching, or L1 with a long TTL: very small, public, and almost never changes.

</details>

## The Azure blueprint and code

Every cache gets its place now, from the edge down to Redis. One rule goes with all of them:

> [!CAUTION]
> Never put personal data in a shared cache layer. Another user could receive it.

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

**Azure Managed Redis** is Microsoft's current managed Redis service (Microsoft runs it for you). It is built on Redis Enterprise software. It replaces Azure Cache for Redis, including its Enterprise tiers.

Azure Cache for Redis is being retired (shut down over time). So check the current dates and migration guidance before you choose it for anything new. These features matter here:

- **Tiers** (service levels) with different amounts of memory compared to compute. One option also keeps some data on flash storage for very large caches. Check the current tier names and limits.
- **Clustering policies.** One shows the cluster layout, so cluster-aware clients connect to each shard directly. The other hides it behind one address. Check which one your client supports.
- **High availability** with replicas across availability zones.
- **Active geo-replication** across regions. It merges writes made at the same time without conflicts. This keeps a multi-region cache usable when one region is down ([Chapter 11](#sd-multi-region)). Check tier support.
- **Persistence** (saving to disk), with snapshot and append-only file options, for data you do not want to lose on a restart. Check tier support.
- **Modules** such as JSON, search, time-series and Bloom filters, depending on tier. Check before you design around them.
- **Microsoft Entra ID authentication** (sign-in), so apps connect with managed identities (an identity Azure gives the app) instead of access keys.

> **Boundary check:** "managed" does not mean "never interrupted". Maintenance and zone failovers still drop connections for a short time. Your client's reconnect settings decide whether users notice.

Here is a Bicep sketch (Bicep is Azure's language for describing resources). It shows the shape only. Azure Managed Redis uses the `Microsoft.Cache/redisEnterprise` resource provider. SKU names, API versions and property names change, so check them before you deploy.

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

**HybridCache** (`Microsoft.Extensions.Caching.Hybrid`) was released with .NET 9 and also works on .NET 8 (check the package status). It gives you:

- an L1 cache in memory;
- an optional shared L2 (Redis through `IDistributedCache`);
- **built-in request coalescing** (stampede protection inside each instance);
- serialisation (turning objects into data you can store);
- **tag-based invalidation** (remove all entries with one label).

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

> **Watch out!** HybridCache's L1 lives in **each** instance. Removing a key clears your own L1 and the shared L2. Other instances keep their L1 copy until its (short) local expiry. That is why the L1 lifetime is 5 seconds, not 5 minutes. To reach other instances faster, send a message that tells every instance to drop the key (Redis pub/sub or a Service Bus topic).

**Edge cases and exceptions:**

- **A load function (factory) that returns `null`** is cached like any other value. This is what makes the "not found" tombstone work. To avoid caching misses, check the entry flags in your package version.
- **A factory that throws an error** is not cached, and all waiting requests get the same error. Wrap the database call in the protection patterns from [Chapter 8](#sd-resilience).

Watch instance B after the edit. It still shows the old caption, and it has no way to know:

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

For the hottest keys, PulseStream stores three things: the value, its **soft expiry**, and how long it took to build. Readers get the value at once, and sometimes start an early reload.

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

Front Door Standard/Premium caches each route separately. These settings matter:

- **Caching on or off for each route.** Cache media and public pages. Do not cache API routes (unless they are public).
- **Query string behaviour** (the part of the URL after `?`). You can ignore query strings, use all of them, or include or exclude some. A wrong choice either splits the cache into too many entries, or mixes responses that should be different.
- **Cache duration.** Follow the `Cache-Control` headers from your server, or replace them with rules.
- **Compression** of text responses at the edge.
- **Purge.** Remove content by path when it must disappear before its TTL ends:

```bash
az afd endpoint purge \
  --resource-group rg-pulsestream-edge \
  --profile-name afd-pulsestream \
  --endpoint-name pulsestream-www \
  --content-paths "/media/thumbnails/42/*"
```

Amit asks Ritu, "So do we purge after every new picture?"

"I'd like to purge never," Ritu says. "A new picture gets a new name. Then nobody can mix them up."

> **Aha!** The best invalidation is **no invalidation**. Put a content hash (a short code made from the file content) in the URL (`/media/42/thumb.a7f3c2.webp`) and cache it "forever". A new thumbnail gets a new URL, so there is nothing to clear.

> **Mini-challenge:** a creator uploads a new avatar (profile picture) to `/media/avatars/priya.webp` with `Cache-Control: max-age=3600`. Followers see the old one for an hour. What is the quick fix, and what is the real fix?

<details><summary>Answer</summary>

Quick fix: purge the path in Front Door. But browsers that already saved it keep it for up to an hour. Real fix: a URL with a content hash, cached "forever", and the profile points to the new URL. There is nothing to clear anywhere.

</details>

### Choose the cache key: who may share an answer?

A **cache key** is the label under which a reply is saved. Two requests with the same key get the same saved reply. So the key decides who shares an answer.

Picture a cloakroom that sorts coats only by colour. Two people with a black coat will sooner or later take each other's.

Ask one question for each route: what can change this reply? Every such thing must be in the key, or the server must ignore it.

| Input that changes the reply | What to do |
|---|---|
| The caller or their organisation | Put a verified ID in the key, or don't use a shared cache |
| A query parameter, such as image width | Include it in the key |
| A parameter that changes nothing, such as a tracking tag | Leave it out of the key |
| A request header the server reads | Stop reading it, remove it at the edge, or make it part of the key |

The last row is a security matter. Say the server builds links from a header that isn't in the key. One stranger sends a harmful value, and the saved page gives it to everyone. This is called **cache poisoning**. Front Door's key comes from the URL and your query string setting, not from your own headers.

Too much in the key costs money too. Each different key is a separate copy. If every phone asks for its exact screen width, one picture becomes hundreds of copies, and each is rarely reused. Offer a few fixed sizes, such as 320, 640 and 1280 pixels. Round each request to the nearest size, and refuse other values.

Test with two different callers, one after the other, and check that the second never sees the first one's data.

### API Management response caching

APIM can cache whole responses for public reference data, such as the list of Drop categories or country codes. It uses its built-in cache or an external Redis:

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

Some public pages are built by the app, such as a creator's public profile page. For these, **output caching** stores the whole response. It can use Redis so all instances share it, and it can remove entries by tag:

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

Rajesh asks for one point that he can check without a computer. Meera shows him the first one. "Ask us how old the number on the screen may be. If we don't know, we have work to do."

- [ ] Every cached item has a written answer to "how old can this be?", and its TTL matches.
- [ ] All TTLs have jitter. No bulk loads expire together.
- [ ] Writes **delete** cache keys (never update them), after the database write succeeds.
- [ ] Hot keys are protected by request coalescing plus stale-while-revalidate or refresh-ahead.
- [ ] "Not found" results are cached for a short time. IDs are checked before lookup. Abusive clients are rate-limited at the edge.
- [ ] The database is protected when the cache is empty: a circuit breaker, load shedding and coalescing.
- [ ] No personal response is cached in a shared layer without the user's identity in the key.
- [ ] Cache data and data that must not be removed (sessions, locks, rate limits) are in separate Redis databases or instances. Each has the right eviction policy.
- [ ] Redis runs with zone redundancy (copies in several zones). Clients handle failover and reconnect.
- [ ] Dashboards show hit ratio, evictions, memory, CPU per shard, and hot keys. Alerts fire when the hit ratio drops.
- [ ] Apps sign in to Redis with Microsoft Entra ID (managed identity), not access keys.

## Back-of-the-envelope

A **back-of-the-envelope** estimate is a quick, rough calculation from stated assumptions. Rajesh wants one number for the memory of the home feed. He gets two, and both are right.

**How much Redis memory does the home feed need at 10 million users?**

Assumptions (say these out loud in an interview):

```text
registered users:                     10,000,000
daily active users (40%):              4,000,000
feed entries cached per active user:   200 post IDs
post ID size:                          8 bytes (64-bit)
```

**Option 1: a Redis sorted set per user** (post IDs ordered by time). Sorted sets are easy to use, but each item uses extra memory. For planning, assume tens of bytes per item. Use 60 bytes:

```text
4,000,000 users x 200 entries x 60 B ~ 48 GB
```

**Option 2: one packed string per user** (200 IDs × 8 bytes = 1,600 bytes, plus about 100 bytes for the key and extra):

```text
4,000,000 x 1.7 KB ~ 6.8 GB
```

The information is the same, but it uses **seven times less memory**. This is because the data structure matches how the feed is really read (all at once, newest first).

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

**Hit ratio check:** there are 200,000 feed and post reads a second.

- At a 99% hit ratio, 2,000 a second reach Cosmos DB. This is easy.
- At 90%, 20,000 a second reach it. This needs ten times the database throughput.

So the next 10 GB of cache is often cheaper than the database capacity it saves. (Check both prices on the Azure pricing calculator. Never guess.)

> **Mini-challenge:** the product team wants 500 feed entries per user, and DAU (daily active users) rises to 50% of 10 million. Do the packed-string feed estimate again.

<details><summary>Answer</summary>

5,000,000 × (500 × 8 B + about 100 B) ≈ **20.5 GB**. That is three times the old 6.8 GB. Add 7.5 GB of posts, 30% spare space and a replica: (20.5 + 7.5) × 1.3 × 2 ≈ 73 GB.

</details>

## Production war stories

A new property name, a full memory and a small question about a number. All three began as a normal day.

> **Production war story: the deploy that emptied the cache.** A normal deploy changed how the cached `Post` object was saved (a property was renamed). The new code could not read the old entries, so every read was really a miss. The hit ratio fell from 97% to 0% in a minute, and Cosmos DB returned 429 errors.
>
> The fix:
>
> - Put a **version at the start of the key** (`post:v3:42`), so new code reads new keys while old entries expire.
> - **Fill** the new version slowly before the switch.
> - Alert on hit ratio, not only on latency.

> **Production war story: the cache removed sessions.** Early on, PulseStream kept login sessions in the same Redis as the cache, with `allkeys-lru`. During the Drop, cache data grew, and Redis removed the least recently used keys. These were the **sessions** of thousands of inactive users. They were logged out in the middle of buying. The fix: sessions moved to their own Redis database with `noeviction` and the right size. The cache kept `allkeys-lru`.

> **Production war story: the "harmless" KEYS command.** An engineer checking a problem in production ran `KEYS post:*` to count cached posts. Redis runs commands on one main thread. Reading millions of keys blocked it for seconds, and every request timed out. The fix: use `SCAN` (it reads a little at a time) to go through keys, and keep dangerous commands turned off in production. Many managed Redis services let you turn them off.

## Interview corner

Say your own answer aloud before you read ours. The first question is Thursday evening, one minute past eight.

**Q: What's a cache stampede and how do you prevent it?**
A hot key expires, and many requests rebuild it at the same time. This overloads the database. To prevent it:

- use request coalescing;
- use a short distributed lock;
- use stale-while-revalidate or probabilistic early refresh;
- never let known very popular keys expire under load.

More in [Tier 1](#sd-interview-tier1).

**Q: Cache-aside: on a write, do you update the cache or delete it? Why?**
Delete it. Updates from writers working at the same time can arrive in the wrong order and leave an older value in the cache. A delete is idempotent, and the next read loads the current value. Add short TTLs and versioned sets to close the last race.

**Q: Your hit ratio is 99%. Redis goes down. What happens?**
Database load jumps about 100×. To survive:

- have replicas in several zones;
- have an L1 cache in each instance;
- put a circuit breaker and load shedding in front of the database;
- return old data where that is acceptable.

More questions in [Tier 2](#sd-interview-tier2).

**Q: One key gets 200,000 reads a second. What do you do?**
Add a short-lived L1 cache inside each process. Copy the key across shards. Read from replicas. Find hot keys before they cause damage.

**Q: How do you choose a TTL?**
Ask the business "how old can this be?", then add jitter. Payments: no cache. Like counts: tens of seconds. Media with a content hash in the URL: almost forever.

## Check your understanding

**1. The hit ratio falls from 99% to 98%. What happens to database read load?**

<details><summary>Answer</summary>

It doubles, from 1% of reads to 2%.

</details>

**2. 2 million keys are loaded at once with the same TTL. Is this a stampede, penetration or avalanche?**

<details><summary>Answer</summary>

Avalanche. Add jitter to the TTLs and slow down the warm-up.

</details>

**3. In cache-aside, why do you delete the key on a write and not update it?**

<details><summary>Answer</summary>

Updates at the same time can arrive in the wrong order and leave the older value in the cache. A delete is idempotent, and the next reader loads the current value.

</details>

**4. Sessions and cache share one Redis with `allkeys-lru`. What goes wrong when memory is almost full?**

<details><summary>Answer</summary>

Redis removes the sessions of inactive users like any other key, so they are logged out. Keep them separate, with `noeviction` for sessions.

</details>

**5. One post gets 200,000 reads a second. What do you try first: a bigger Redis, an L1 cache or key copies?**

<details><summary>Answer</summary>

An L1 cache with a short TTL. A bigger Redis does not help, because one key still lives on one shard.

</details>

## Key takeaways

1. **A cache lowers normal load, not the worst-case risk.** Always design for the time when it is empty.
2. **Every extra nine of hit ratio cuts database load by 10×.** Losing it raises the load by 10×.
3. **Cache as close to the user as privacy allows.** Use the edge for public media and Redis for user data. Never put personal data in a shared layer.
4. **Delete on write, use short TTLs with jitter, and use versioned sets** to keep cache-aside correct.
5. **Stampede, penetration, avalanche and hot keys** each have clear, cheap fixes. Add them before you need them.
6. **Choose data structures that match how data is read.** The same feed can cost 48 GB or 7 GB.
7. **Keep data that must not be removed away from the cache**, and choose eviction policies carefully.
8. **URLs with a content hash are the best invalidation method**, because there is nothing to invalidate.

## Next steps

- [Chapter 7 · CAP, PACELC and consistency models](#sd-consistency)
- [Chapter 8 · Rate limiting and fault tolerance](#sd-resilience)
- [Chapter 5 · SQL vs NoSQL and storage engines](#sd-storage-engines)

## Sources

- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly).
- Alex Xu, *System Design Interview*, volumes 1 and 2.
- Rajesh Nishtala et al., "Scaling Memcache at Facebook", USENIX NSDI (2013): leases, thundering herds and stale sets.
- Andrea Vattani, Flavio Chierichetti and Keegan Lowenstein, "Optimal Probabilistic Cache Stampede Prevention", *Proceedings of the VLDB Endowment* (2015).
- Jeff Dean, "Numbers Everyone Should Know" (latency figures; see [Numbers every engineer should know](#sd-numbers)).
- Redis documentation: key eviction (`maxmemory-policy`), Redis Cluster specification (hash slots, hash tags), client-side caching, `SCAN`.
- Microsoft Learn: Azure Managed Redis — overview, architecture, clustering policies, active geo-replication, persistence, Microsoft Entra authentication.
- Microsoft Learn: HybridCache library in ASP.NET Core (https://learn.microsoft.com/aspnet/core/performance/caching/hybrid); distributed caching in ASP.NET Core; output caching middleware.
- Microsoft Learn: Azure Front Door caching and purge; API Management caching policies (`cache-lookup`, `cache-store`).
- Azure Architecture Center: Cache-Aside pattern; caching guidance.
