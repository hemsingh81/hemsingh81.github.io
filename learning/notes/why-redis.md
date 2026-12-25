---
title: Ch 12 · Redis and caching
track: Why This Service?
date: 2026-12-25
summary: When a cache in Redis helps, and when a better query, the server's own memory or a CDN is the right answer. Hit rate with real sums, the caching patterns, stampede, penetration and avalanche, high availability, eviction and the questions interviewers ask.
---

A cache is the fastest way to make a slow system quick, and the fastest way to show wrong prices to everybody. After this page, you can say what belongs in Redis and what doesn't. You can also say what happens on the evening when Redis is gone.

## Learning objectives

After reading this page, you'll be able to:

- Decide between a better query, server memory, a CDN and Redis
- Calculate what a hit rate means for the database
- Explain the caching patterns, and why cache-aside is the usual one
- Prevent a stampede, penetration, an avalanche and a hot key
- Design Redis for high availability, security and full memory
- Say what your app does when Redis is down

## In short

**The choice:** take Redis when many servers need the same small answers, again and again, and an answer may be a few seconds old. On Azure the service is **Azure Managed Redis**. Its older name, Azure Cache for Redis, belongs to a service that is being retired.

**Not when:** the query is just badly written, nearly every request asks for something new, or the data may never be old or lost. Then Redis adds a system and hides the problem.

Redis also does four small jobs very well: sessions, counters, short locks and "where is the rider now?". For all of them, one rule stays: **the app must survive when Redis is empty.**

## The story

Two weeks ago, the product pages were slow each evening. Rohan put Redis in front of the database, and the database became quiet. Everybody was happy.

Today is Sunday, 19:05, and the database is at 100% again.

"Is Redis down?" asks Suresh.

"No," says Rohan. "Redis is fine. It's only ... empty?" The number of keys on the screen has fallen from 60,000 to 2,000.

Kavita pulls up a chair. "When did you fill it?"

"At 19:00, with a script, so that we're ready for the rush. All products. Each one lives for five minutes."

Suresh looks at the clock on the wall. "So at 19:05 ..."

"... all of them died together." Rohan puts the cup down. "Okay. I'll make it ten minutes."

"Then we meet here again at 19:10," says Suresh.

Rohan thinks, and then a new idea comes. "We have 12 servers, and each has free memory. Redis is one more thing that can break. Why don't we just keep the products in the memory of each server?"

Kavita doesn't answer. Kavita opens the shop on the big screen and refreshes the mango page three times. The price is 120, then 90, then 120 again. "I tried your idea on the test system this morning," says Kavita. "Which price does the customer pay?"

(Story numbers.)

## What it is

**Redis** is a store that keeps its data in memory and not on a disk. You give it a key, such as `product:4711`, and it gives you the value. All your servers can reach the same Redis. A **cache** is a copy of data in a faster place, and the original stays in the database.

Think of the spice box next to your stove. The big packets stay in the storeroom. You keep a little of the seven spices that you need daily close to your hand. If the box falls down, you walk to the storeroom and fill it again. The comparison stops fitting in one point: your cumin doesn't change in the storeroom while you cook. A price does.

This is **cache-aside**, the usual way to work with a cache.

```mermaid
sequenceDiagram
    participant A as Shop server
    participant R as Redis
    participant D as Database
    A->>R: GET product:4711
    alt Hit, the value is there
        R-->>A: Value
    else Miss, nothing there
        R-->>A: Nothing
        A->>D: Read product 4711
        D-->>A: Row
        A->>R: SET with a lifetime of 5 minutes
    end
    Note over A,D: When the price changes, write to the database, then delete the key
```

Your code asks Redis first. On a **miss**, it reads the database and puts the answer into Redis for the next reader.

## Words you need

You'll hear these words in every talk about caching.

| Word | Simple meaning |
|---|---|
| Hit / miss | The value was in the cache / was not there |
| Hit rate (hit ratio) | Hits divided by all reads |
| TTL | Time to live. After this time Redis deletes the key |
| Stale | Old: the database already has a newer value |
| Invalidation | Making an old copy disappear |
| Eviction | Redis throws keys away because its memory is full |
| Stampede | One popular key is gone, and hundreds rebuild it together |
| Penetration | Requests for things that don't exist, so the cache never helps |
| Avalanche | Very many keys disappear at the same time |
| Hot key | One key that gets a large part of all requests |
| Shard, hash slot | A part of the data / one of 16,384 numbered boxes that keys fall into |
| Jitter | A small random extra time |

## The parts and settings

These are the settings of Azure Managed Redis, as of December 2026. Limits and previews change, so check them again before you order.

| Setting | What it does | What I'd choose for Mango Basket and why |
|---|---|---|
| Tier | Memory Optimized (8 GB for each core), Balanced (4), Compute Optimized (2), Flash Optimized (memory plus fast disk) | Balanced. Products and sessions need neither much memory nor much computing |
| Size | 0.5 GB up to 4,500 GB. In-memory sizes over 350 GB and the two largest flash sizes are a preview | 3 GB. The sum is below |
| High availability | Two nodes, with a copy of each part, in two zones where the region has zones | On. It can't be switched off later, so test systems get their own small cache |
| Cluster policy | OSS: the client talks to each shard. Enterprise: one address for all. Non-clustered: up to 25 GB | OSS. It's the fastest, and our .NET client understands it |
| Eviction policy | Which keys go when memory is full | `allkeys-lru` for the cache |
| Persistence | Saves to a disk, as a snapshot (RDB) or a log of all writes (AOF) | Off for products. The database is the original |
| Access | Entra ID or keys | Entra ID with managed identity. Keys off |
| Network | Public, or private endpoint | Private endpoint, public access off |
| Active geo-replication | Up to five caches in several regions, all writable | Not now |

### How big must it be?

Do the sum before you choose a size. Redis needs about 50 to 100 bytes more for each key.

| Data | Sum | Memory |
|---|---|---|
| Products | 60,000 × 4.2 KB | about 250 MB |
| Sessions in the sale | 200,000 × 2.1 KB | about 420 MB |
| Riders' places | 9,000 × 0.3 KB | about 3 MB |
| Together | | about 0.7 GB |

(Story numbers.) 1 GB would be 70% full on the first day, and Microsoft advises to think about more memory from 75%. So 3 GB. You don't double the size for the copy, because the size on the price list already counts it. But the metric Used Memory shows both copies, so watch the **percentage**.

## The screens you should know

Look at the overview with the metrics for hits, misses and memory, the advanced settings and the access page.

<!-- shots:start -->

**Azure Cache for Redis, the older service.** Basics tab of the New Redis Cache form.

<img src="shots/redis-create.webp" width="654" height="717" loading="lazy" alt="Azure Cache for Redis, the older service: Basics tab of the New Redis Cache form.">

- **Cache SKU**: tier decides performance, features and price.
- **Cache size**: memory available for your keys.
- **DNS name**: host name the application connects to.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/083cf312090d9b805ebd9defb63b7422c0431bce/articles/azure-cache-for-redis/includes/media/managed-redis-create/managed-redis-new-cache-basics.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Azure Cache for Redis, the older service.** Scale page with cache tiers, sizes and prices.

<img src="shots/redis-scale.webp" width="1159" height="494" loading="lazy" alt="Azure Cache for Redis, the older service: Scale page with cache tiers, sizes and prices.">

- **Premium**: adds persistence, clustering and virtual network.
- **Standard**: two nodes with replication and an SLA.
- **Redis Cluster**: splits data over shards to grow further.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/083cf312090d9b805ebd9defb63b7422c0431bce/articles/azure-cache-for-redis/media/cache-how-to-scale/select-a-tier.png">source</a>, 2021, made smaller, price removed. The portal changes over time.</p>

**Azure Cache for Redis, the older service.** Networking tab of the New Redis Cache form.

<img src="shots/redis-private-endpoint.webp" width="1400" height="709" loading="lazy" alt="Azure Cache for Redis, the older service: Networking tab of the New Redis Cache form.">

- **Connectivity method**: public endpoint or private endpoint.
- **Private Endpoint**: the cache gets a private IP in your network.
- **Private DNS Zone**: makes the host name resolve to that IP.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/083cf312090d9b805ebd9defb63b7422c0431bce/articles/azure-cache-for-redis/media/cache-private-link/3-add-private-endpoint.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Azure Cache for Redis, the older service.** Overview of a cache with memory and server load charts.

<img src="shots/redis-metrics.webp" width="953" height="888" loading="lazy" alt="Azure Cache for Redis, the older service: Overview of a cache with memory and server load charts.">

- **Used Memory (Max)**: near the limit means keys get removed.
- **Server Load (Max)**: high load makes all commands slow.
- **Data persistence**: keeps data after a restart.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/083cf312090d9b805ebd9defb63b7422c0431bce/articles/azure-cache-for-redis/media/cache-insights-overview/cache-overview-metrics.png">source</a>, 2025, made smaller. The portal changes over time.</p>

<!-- shots:end -->

## What the hit rate does to the database

The festival sale brings 6,000 product reads a second. The chart shows how many still reach the database.

```mermaid
xychart-beta
  title "Reads that reach the database, out of 6,000 a second"
  x-axis ["0%", "50%", "80%", "90%", "95%", "99%"]
  y-axis "Reads a second" 0 --> 6000
  bar [6000, 3000, 1200, 600, 300, 60]
```

Look at the last steps. From 90% to 95% sounds small, but it **halves** the work of the database. And it works in the other direction too: a fall from 99% to 95% means five times more load.

The time for the customer gets better in the same way. Say Redis needs 1 ms and the query 40 ms. With 95% hits, the average is 3 ms. With only 2% hits, it's 40.2 ms, so the cache made everything slower and cost money.

**What is a good hit rate?** For product pages I want over 90%. But the better question is: does the database stay healthy when the rate falls? See [the evening without Redis](#why-redis/h-high-availability-and-the-evening-without-redis).

### What belongs in the cache?

Ask five questions about each kind of data.

| Question | Product text | Balance for a payment |
|---|---|---|
| Is it read much more than written? | Yes | No |
| Is it slow or expensive to get? | A bit | No, one row |
| May it be old? For how long? | 5 minutes | Never |
| Do many people share the answer? | All customers | One |
| Is it small and not secret? | Yes | Secret |

### Five patterns, and one more

The patterns answer two questions: who fills the cache, and what happens on a write?

| Pattern | How it works | Good for | The danger |
|---|---|---|---|
| **Cache-aside** | The app fills it on a miss, and deletes the key on a write | Nearly everything | The first reader waits |
| **Read-through** | The cache library loads the data itself | The same, with less code | You need such a library |
| **Write-through** | Each write goes to the cache and the database, before the answer | Data that's read right after writing | Slower writes, and the cache fills with things nobody reads |
| **Write-behind** (write-back) | Write to the cache, and to the database later | Counters, views, likes | **If Redis dies, the last writes are lost** |
| **Write-around** | Write only to the database | Data that's rarely read | The first read is a miss |
| **Refresh-ahead** | Renew popular keys before they die | The homepage | Work for keys that nobody wants |

"Why cache-aside and not write-through?" Because it's simple and it survives a dead Redis. The database is always written first, and the cache holds only what people really read.

In .NET, `HybridCache` gives you cache-aside in one call, with two levels: the server's memory first, then Redis.

```csharp
var product = await cache.GetOrCreateAsync(
    $"product:{id}",
    async ct => await LoadProductAsync(id, ct),
    new HybridCacheEntryOptions
    {
        Expiration = TimeSpan.FromMinutes(5),
        LocalCacheExpiration = TimeSpan.FromSeconds(10)
    });
```

The short local time has a reason. When you delete a key, it goes from this server and from Redis. The other 11 servers keep their own copy until it expires. With 10 seconds, that's a small problem.

### How to make old data disappear

Invalidation is the hard part of caching. You have four ways, and good systems combine two of them.

1. **TTL.** The copy dies after some time. Simple, and it always works in the end.
2. **Delete on write.** Save the new price in the database, then delete the key. **In this order.** If you delete first, another request can load the old price again before you've saved. A small gap stays: a reader that read the old row just before your save can store it after your delete. The TTL limits this to a few minutes.
3. **Update on write.** Put the new value in at once. Careful: two writers can arrive in the wrong order.
4. **By event.** The product service sends "price changed", and each owner of a cache deletes its copy. Good with many services. See [messages and events](#why-messaging).

For Mango Basket: delete on write, plus a TTL of 5 minutes as a safety net. And the checkout **reads the price from the database**, always.

**Absolute or sliding expiry?** Absolute: the key dies five minutes after writing. Sliding: each read gives it new time. Take sliding for sessions. For prices it's dangerous, because a popular price would never die.

> **Mini-challenge:** the search page of Mango Basket gets 5 million searches a day. The database is at 90% CPU. A colleague says: "5 million is a lot, so Redis at once, with cluster and replicas." What do you calculate first?

<details><summary>Answer</summary>

5 million a day are 58 a second on average. Even ten times more in the evening is 580. That isn't much for a database with good indexes.

So first look at the query: probably it's `LIKE '%mango%'`, which reads the whole table each time. Repair it with a full-text index or a search service. Then cache the most common search words for a minute, because many people type the same ones. Measure the hit rate. For many different words, it may stay low.

</details>

## Four ways a cache hurts you

Interviewers love these four. They sound alike, so learn the one word that separates them. The numbers are story numbers.

| Name | What happens | The key word | Repair |
|---|---|---|---|
| **Stampede** | One popular key expires. In the 200 ms until it's back, 120 requests all ask the database | One key, many readers | One request rebuilds, the others wait or get the old value |
| **Avalanche** | 60,000 keys expire in the same minute, or Redis restarts empty | Many keys, one moment | Jitter: 5 minutes plus a random 0 to 60 seconds. Warm up slowly |
| **Penetration** | Somebody asks for product 99999999, which doesn't exist. Never a hit | Not there at all | Check the ID first. Store "not found" for 30 seconds. A Bloom filter |
| **Hot key** | The mango offer gets 40% of all reads, all on one shard | One key, too popular | Keep it some seconds in server memory. Or copies: `offer:1` to `offer:8` |

A **Bloom filter** is a small structure that can answer "surely not there" or "perhaps there". So for "surely not", you never ask the database. Azure Managed Redis has it built in on its in-memory tiers.

`HybridCache` prevents a stampede inside one server: only one caller loads, and the others wait. With 12 servers, the worst case is 12 queries, and not 120.

**Cold cache and warming.** After a restart the cache is empty, or **cold**. Warming means loading the most wanted keys before customers come. For Mango Basket that's the 600 products that people look at most. Not all 60,000, and with jitter. Now you can repair the evening of 19:05.

## High availability, and the evening without Redis

First the design, from the cheap step to the expensive one.

1. **High availability on.** Each part of the data has a copy on a second node, in another zone. If a node dies, the copy takes over. Microsoft names typically 10 to 15 seconds.
2. **A client that expects breaks.** One shared connection object for each server, retries with growing pauses, a timeout of a few seconds or less.
3. **A plan for "Redis is gone".** This is the part that most people forget.
4. **A second region,** only if you need it: active geo-replication, or an empty cache there that fills itself. For a pure cache, the empty one is often enough.

**Know what the copy can't do.** Replication is asynchronous: Redis answers first and copies after that. So the last seconds of writes can be lost. For products, nobody notices. For an order, it would be a disaster.

### What Suresh does when Redis is unavailable at peak

- **The danger isn't Redis. It's the database** behind it, which suddenly gets 6,000 reads and not 300.
- A **circuit breaker** stops asking Redis after some failures, so nobody waits for timeouts. More in [resilience](#sd-resilience).
- The servers use their own memory for the hottest products.
- A limit protects the database: for example, only 100 product queries at a time. The rest get the page without extras, or a friendly "please try again".
- Orders and payments have the first right to the database.
- When Redis is back, fill it step by step.

Test this once before the sale: switch Redis off in the test system under load. If the shop falls, you don't have a cache. You have a second database without a backup.

### RDB or AOF?

**RDB** saves a snapshot every 1, 6 or 12 hours. **AOF** writes a log each second. With RDB you lose up to hours, with AOF about a second. Both need high availability, and neither works with active geo-replication. Take them when a refill would take too long, for example for sessions. Neither is a backup: a wrong value is saved too. For a real backup, use export.

## Which runs out first, memory or speed?

A cache can be too small in two ways. It can run out of **memory**, because it holds much data. Or it can run out of **processor and network**, because many callers ask for a small amount of data. The tiers of Azure Managed Redis differ in how much memory comes with each virtual processor.

This table shows which tier fits which shape of data:

| Data shape | Tier to test | Memory for each processor |
|---|---|---|
| Much data, not very busy | Memory Optimized | 8 to 1 |
| Ordinary mix | Balanced | 4 to 1 |
| Small data, very many calls | Compute Optimized | 2 to 1 |
| Very much data, small busy part | Flash Optimized | memory plus fast disk |

So two workloads may need two caches. A photo site could keep 300 GB of rarely read details and 10 GB of busy counters (numbers for illustration). One cache for both would be large and fast at once, and you'd pay for both.

Keep about a fifth of the memory free for the system's own work. Flash fits mostly reads and large values. It fits badly when you write a lot or read all keys equally often. Some sizes may be in preview, so check the current list. Then load test with real value sizes, and watch used memory, server load and delay.

## Moving clients to Azure Managed Redis safely

A new cache can be healthy while half of your services can't reach it. The server is only one side. Each client carries its own connection rules, and a move changes them.

These are the rules to check:

- **Host name.** It changes. Old names may hide in secrets, deployment files and code.
- **Port.** TLS moves from 6380 to 10000. With the OSS cluster policy, clients also need ports in the 85xx range. Firewall rules must allow them.
- **Plain or TLS.** A new cache serves one of the two, not both.
- **Sign-in.** Entra ID is on and access keys are off by default. A service that sends an old key is refused.
- **Cluster mode.** With the OSS policy, the client must follow the answer "this key is on another node". Some client settings can't.

Before the move, list every service that connects, with its owner. Watch the connections of the old cache to find the forgotten ones. Let each service connect to the new cache in a test, from its real network. Move a few services first.

Plan the way back too. Keep the old cache running until the new one has had a busy day. Keep the connection settings in one place, so that you can switch back quickly. Remember that data written to the new cache doesn't go back by itself.

## Data in Redis that must not vanish

A cache is allowed to forget. So trouble starts when something lives **only** in Redis and can't be built again.

**Eviction** means that Redis removes keys to free memory. A policy such as `allkeys-lru` sees every key as safe to remove. It picks those not used for a while. In ASP.NET Core, the **Data Protection key ring** can be stored in Redis. These keys encrypt sign-in cookies and form tokens. The application reads them rarely, so they look unused. If they're removed, a new ring is made, and everybody is signed out. Counters for failed sign-ins may vanish too, and then the limit starts again. Keep such data outside the cache, or in a separate cache that doesn't evict. For the key ring, use a lasting store and protect it with Key Vault.

**Copies aren't backups.** A replica repeats every write within moments. An AOF log records it. So a `FLUSHALL` (delete everything), run against the wrong cache, reaches them all. Only an exported copy, or the original data in a database, brings the values back. Prevent it too: give each service and script its own identity with only the commands it needs. Use separate identities for test and production. Then try it in test: empty the cache, and see what the application can rebuild.

## Moving a cache: is it a copy or the only record?

Before you plan a cache move, ask one question. If all the data vanished now, could you build it again?

- **It is a copy.** The real data is in a database. You can start the new cache empty or fill it ahead of time. The risk is load on the database while the new cache is cold.
- **It is the only record.** Sessions, counters or a search index that nothing else holds. Now you must move the data, and you must decide what you may lose.

For the second case, a short write stop sets a hard limit. For illustration, you have 60 seconds. A large export and import won't fit in it. So do the slow work before the stop.

1. Build the new cache and copy the old data while the app keeps running.
2. Send new writes to both places, or replay the changes.
3. Compare counts and sample keys. For a search index, also compare the results of real queries.
4. In the short stop, apply the last changes and switch the address.
5. Keep the old cache until you are sure.

Check the features too. Index types, modules and commands can differ between products and versions. Test your own queries, not only the data copy. Watch whether the new index has finished building before you send traffic to it.

Going back needs a plan as well. Writes made after the switch exist only in the new place.

## A fed copy can fall behind: show its age

Some caches are filled by a stream of changes from another system, for example balances copied out of an old core system. It saves load on that system. But the copy is only as fresh as the last change it applied.

If changes arrive faster than the copy can apply them, the delay grows. For illustration, 1,200 changes a second arrive and 1,000 are applied. After one minute, 12,000 changes are waiting, and it gets worse each minute. Averages can hide this until a month end or a sale.

So treat age as a first-class value.

- Store with each value the time of the change in the source system.
- Measure the delay from the source to the copy, and alert when it passes your limit.
- Show "as of 10:42" on the screen when the user should know.
- For a risky decision, such as paying out money, read the source or refuse.
- Say what happens when the feed stops. A silent old value looks just like a fresh one.

Don't use a time-to-live alone for this. It says how long the value stays, not how old the source change is.

Ask also whether the copy saves what you hope. Count which calls it can really serve. Calls that need the exact current value still go to the source system.

## Why this one, and not that one

Redis has five rivals, and the cheapest one is often right.

| | Redis | Memory of the server | CDN, Azure Front Door | Output cache of ASP.NET Core | Better query or index | Cosmos DB |
|---|---|---|---|---|---|---|
| Where it lives | One shared service | In each server | Near the customer, worldwide | Server memory, or in Redis | In the database | A database of its own |
| All servers see the same | Yes | No | Yes, for each location | Only with Redis behind it | Yes | Yes |
| Survives a new release | Yes | No | Yes | Only with Redis behind it | Yes | Yes |
| May lose data | Yes | Yes | Yes | Yes | No | No |
| For personal data | Yes, with care | Yes, with care | No | Not by default: it skips signed-in users | Yes | Yes |
| Structures | Counters, lists, sorted sets, places | Your own objects | Files and answers | Whole answers | Tables | Documents |
| Deleting one entry at once | Easy | Hard on 12 servers | Takes a while | Easy by tag | Not needed | Not needed |
| You pay for | Size of the cache, all day | Nothing extra | Traffic and requests | Nothing extra | A developer's day | Requests and storage |

### Redis or a better query?

"The database is overloaded. Do you introduce Redis at once?" **No.** First I look at the query, the indexes and the number of calls.

- A bad query stays slow at each miss, and at each restart all misses come together.
- An index costs an hour. Redis costs money each month, plus invalidation, plus one more alarm at night.
- The one time when it's right: the query is already good, and the same answers are read thousands of times.

**I'd change my mind when** the sale is tomorrow. Then I cache the three hottest answers for 30 seconds tonight, and write a ticket for the query. More in [SQL](#why-sql/h-repair-the-query-first).

### Redis or the memory of the server?

This is Rohan's question.

**The choice:** both, in two levels. Alone, server memory is right only for things that change with a release: country lists, settings, translations.

**The facts that decide:** server memory needs no network, and it's free. But 12 servers have 12 copies, and each becomes old at another moment. That's the price that jumped between 120 and 90. A new release also empties all of them.

**I'd change my mind when** there are one or two servers and the data may be a minute old. Then Redis is too much.

### Redis or a CDN?

**The choice:** photos, scripts and public pages go to Azure Front Door. Answers for the app's own work go to Redis.

**The facts that decide:** a CDN (content delivery network) keeps copies near the customer, so the request never reaches our servers. Redis stands behind our servers and only protects the database. But the CDN knows only whole answers. It can't count, sort or lock.

**Client-side caching** is one step nearer still: the browser keeps the logo, told by a `Cache-Control` header. It's the fastest and cheapest, but you can't delete it from outside. So give files a new name with each version.

**I'd change my mind when** the public product page is the same for everyone. Then the CDN alone may be enough, with 60 seconds.

### Redis or output caching?

**The choice:** Redis with single objects for the shop.

**The facts that decide:** output caching stores the whole answer of an endpoint with one line of code. By default it keeps it for one minute, and skips users who are signed in. Most of our customers are signed in, and the page shows their name. An object such as `product:4711` works on every page.

**I'd change my mind when** an API gives the same public answer to all, such as opening hours. Then output caching, stored in Redis if there are many servers.

### Redis or Cosmos DB?

**The choice:** carts in Cosmos DB, the copy of the product in Redis.

**The facts that decide:** Cosmos DB saves each write on disk with several copies before it says yes. Redis says yes and copies later. A lost product copy is nothing. A lost cart with 30 things is an angry customer.

**What you pay:** Cosmos DB costs per request, so the same popular item read a million times is paid a million times. In front of that, a cache makes sense again.

**I'd change my mind when** the carts are small and live for one hour only. Then Redis with AOF can carry them. See [Cosmos DB](#why-cosmos).

### Redis or Service Bus?

**The choice:** orders go through Service Bus. Redis can carry "the price has changed, refresh your screen".

**The facts that decide:** Redis Pub/Sub sends a message to whoever listens at that moment, and forgets it. Service Bus stores it, tries again, and puts broken messages aside. Event Grid tells many receivers that something has happened, and it also retries. Redis Streams store messages too, but you build the retry and the dead letters yourself.

**I'd change my mind when** losing one message is harmless and speed is everything, such as a live counter. See [messaging](#why-messaging).

> **Mini-challenge:** 9,000 riders send their place every 5 seconds. The customer wants to see the rider on the map, and the shop wants "the three nearest free riders". Where do you keep the current place, and where the history?

<details><summary>Answer</summary>

That's 1,800 writes a second, and each one replaces the last. Nobody needs the old value, and if it's lost, a new one comes in 5 seconds. This is perfect for Redis: `GEOADD riders:mumbai 72.87 19.07 rider:512`, and `GEOSEARCH` finds the nearest ones.

The history goes another way, over Event Hubs into cheap storage. One detail: single places in such a set can't expire, so also keep a time for each rider and ignore old ones.

</details>

### Redis or Memcached?

**The choice:** Redis. **The facts that decide:** Memcached stores only simple values. A normal Memcached cluster has no copies and no saving to disk. Redis has lists, sets, sorted sets, places and replication. **I'd change my mind when** an old AWS app already uses Memcached and only needs simple values.

## The same job on AWS

| Azure | AWS twin | Same | Different |
|---|---|---|---|
| Azure Managed Redis | ElastiCache | Managed, copies in several zones | ElastiCache offers Valkey, Redis OSS and Memcached |
| (you choose a size) | ElastiCache Serverless | | No size to choose. It grows by itself |
| Redis with AOF | MemoryDB | Redis commands | MemoryDB keeps each write in a log over several zones. It's made as a main database. ElastiCache offers durability too, from Valkey 9.0 |
| Cache in front of Cosmos DB | DynamoDB Accelerator (DAX) | Keeps hot items in memory | DAX speaks the DynamoDB language, so the code hardly changes |

**The surprise is the name Valkey.** Redis changed its licence in 2024, and a group around the Linux Foundation continued the open version as Valkey. Since version 8, Redis also offers an open-source licence again (AGPLv3). AWS puts Valkey first. Azure uses the Redis Enterprise software. The basic commands are the same, so an app can move between them.

And a trap: "Redis on Azure" in older articles means Azure Cache for Redis. Its Enterprise tiers end on 31 March 2027. Basic, Standard and Premium end on 30 September 2028. New systems start with Azure Managed Redis. It uses port 10000, is clustered by default, and uses Entra ID by default.

## When it breaks

| Situation | First look | First action | Lasting repair |
|---|---|---|---|
| The hit rate falls from 95% to 60% | New release? Other key names? Evicted keys? | Go back to the last release | Alarm on the hit rate |
| Memory is at 95% | Biggest keys, keys without a TTL | Delete what isn't needed, before you scale | TTL on every key, smaller values |
| Redis answers slowly | Server load, slow log, size of the values | Stop the `KEYS *` or the big report | `SCAN`, values under 100 KB, more shards |
| Timeouts, but Redis has little to do | The app's side: CPU, threads, connections | Restart one server and compare | One shared connection, no blocking code |
| Customers see an old price | Time of the last write against the TTL | Delete this key | Delete on write, shorter TTL, checkout reads the database |
| Redis is gone at peak | Load of the database, not of Redis | Circuit breaker, limit on product queries | Test it twice a year |
| One shard at 100%, others quiet | One key with most of the reads | Keep it 5 seconds in server memory | Copies of the hot key |
| A customer has lost the session | Was the session in one server's memory? | Move sessions to Redis | No state in the server |

### Redis is slow: the order in which I look

1. **Where is the time lost?** Compare the time that the app measures with the server load of Redis.
2. **Server load over 80%?** Look for slow commands. A shard works on one command after the other, so one slow command blocks all behind it.
3. **Big values?** 2 MB of JSON fills the connection, and small requests wait behind it.
4. **Too many connections?** A new connection for each request is a classic mistake.
5. **Another region?** App and cache must stand in the same region.
6. **Memory full?** Then Redis is busy throwing keys away.
7. Only now: a bigger size. Don't scale at 95% load, because moving the data needs power too.

## Questions they really ask

### The basics

**Why use Redis and not ask SQL directly?**

<details><summary>Answer</summary>

For one question, SQL is fine. The reason is repetition. If 6,000 customers a second want the same 600 products, the database does the same work again and again. It checks rights, plans, reads pages and joins. Redis gives the finished answer from memory. So the database keeps its power for work that only it can do, such as orders. If each question is different, Redis doesn't help.

</details>

**Why do we use caching?**
<details><summary>Answer</summary>

To give the same answer faster, and to take work away from the database. The finished answer lies in memory, so nobody has to calculate or read it again.

The second reason is often the bigger one. With 6,000 product reads a second and 95% hits, only 300 reach the database. So it has room for orders, and I don't need a larger and more expensive server.

The price is old data: a copy can be behind the original. So I cache what's read often, changes seldom and may be a few seconds old. A balance that decides about a payment isn't cached. And a slow query gets repaired first, because a cache only hides it.

</details>

**Is Redis a database?**

<details><summary>Answer</summary>

It can be used as one, but I treat it as a fast, forgetful helper. A database saves first and answers then, checks rules, and finds rows by any column. Redis answers from memory, copies later, and finds things by key. My test question is: "If it's empty in one minute, what have we lost?" If the answer is "only time", it's in the right place.

</details>

**When should Redis not be used?**
<details><summary>Answer</summary>

When the data must never be lost or old, or when people search by many fields. Also when nearly every request asks for something new. A database does these jobs better.

Redis answers from memory and copies later, so the last writes can disappear in a failure. Orders, payments and the stock count belong in a database. Joins and reports do too. For work that must be done, I take a real queue such as Service Bus.

I also don't add Redis to hide a slow query. An index is cheaper. My test: if Redis is empty in one minute, do we lose only time? If we lose data, it's the wrong place.

*Also asked as: "When would you not use Redis?"*

</details>

**Which data types do you know, and what are they for?**

<details><summary>Answer</summary>

- **String:** a product as JSON, a counter with `INCR`
- **Hash:** a session with fields
- **List:** the last ten viewed products
- **Set:** who has already used this voucher
- **Sorted set:** top sellers, ranking
- **Stream:** a log of events
- **Geo:** the nearest rider

Choosing the right one saves work. A ranking with a sorted set needs one command, not a load, sort and save.

*Also asked as: "What kind of data can Redis store?" · "Which data types does Redis have?"*

</details>

**What happens to a request when the key isn't there?**

<details><summary>Answer</summary>

It's a miss. The app reads the database, puts the result into Redis with a TTL and returns it. This request is a bit slower than without a cache. If the database doesn't have it either, I store a short "not found", so that the next hundred requests don't ask again.

</details>

**Can Redis be used for sessions?**
<details><summary>Answer</summary>

Yes, and it's one of the most common uses. All instances of the app read the same session, so a user can land on any of them.

Each session is one key with an end time, for example 30 minutes. Each request moves the end time forward. In ASP.NET Core, the session uses the distributed cache, and Redis sits behind it.

I keep sessions small, and I plan for a restart of Redis. A user who must sign in again is fine. A lost basket isn't, so the basket goes into the database too.

*Also asked as: "Can Redis be used for session management?" · "Can we store the user session in Redis?"*

</details>

**What is TTL in Redis?**
<details><summary>Answer</summary>

TTL means time to live: the lifetime of a key. After that, the key is gone, and the next request loads a fresh value.

I set it when I write the key, for example `EX 300` for five minutes. It's useful for two reasons. Old values disappear by themselves, even if my code forgets to delete them. And the memory doesn't fill up with things that nobody needs any more.

I choose the time by asking how old the value may be. Prices get minutes, a list of countries gets a day. The limit: until the time is over, a reader can still see the old value.

*Also asked as: "Why is a TTL useful in Redis?" · "Why is this useful for a cache?"*

</details>

**How do you handle cache expiration?**
<details><summary>Answer</summary>

Every key gets a TTL when it's written, and the length follows how old the value may be. I add a small random time, so that many keys don't expire together.

Then I choose the kind. With absolute expiry, the key ends after a fixed time, which is right for prices. With sliding expiry, each read gives it new time, which is right for sessions. A popular price with sliding expiry would never be renewed.

For a very popular key, only one request loads the new value. The others wait or get the old one. The limit: a TTL alone is slow to notice changes. So after a write I also delete the key.

*Also asked as: "How does cache expiration work in Redis?"*

</details>

**Cache-aside vs write-through: what's the difference?**
<details><summary>Answer</summary>

With cache-aside, the app fills the cache only when a read finds nothing. With write-through, every write updates the cache and the database together, before the user gets an answer.

Cache-aside keeps only what people really read, and it survives a dead Redis. Its price: the first reader waits, and after a write I must delete the key. Write-through has a fresh value right after each write. Its price: slower writes, and a cache full of things that nobody reads.

I take cache-aside for nearly everything. Write-through fits when a value is read directly after it's written, again and again. In both, the database stays the original.

*Also asked as: "What is cache-aside vs write-through?"*

</details>

**How can you prevent a cache stampede?**
<details><summary>Answer</summary>

Only one request may rebuild a missing key, and the others wait a moment or get the old value. In .NET, `HybridCache` does this inside each server.

A stampede happens when a popular key expires and hundreds of requests ask the database together. For all servers together, I use a short lock in Redis: `SET` with `NX` and an end time. I can also renew very popular keys before they expire. A random extra time in the TTL stops many keys from ending in the same minute.

The limit: a lock can fail too. So the database also gets a hard limit on how many of these queries run at the same time.

*Also asked as: "How can you prevent it, the stampede in Redis?"*

</details>

### Memory and scaling

**What causes memory pressure?**

<details><summary>Answer</summary>

Keys without a TTL, big values, too many different keys (for example a key for each user and each search), and sessions that live for weeks. Then data that nobody reads. I look at the used memory in percent and at evicted keys. My repair in this order: set TTLs, make values smaller, stop caching rare things, and only then buy more.

</details>

**LRU, LFU, FIFO: what's the difference?**

<details><summary>Answer</summary>

They decide who must go when memory is full. **LRU** removes what nobody has used for the longest time. **LFU** removes what is used least often, so a daily favourite survives a quiet hour. **FIFO** removes the oldest, even if it's popular. Redis doesn't offer it. With **noeviction**, writes fail when memory is full. LRU in Redis is an estimate from a few samples, and that's good enough.

</details>

**Which eviction policy do you choose?**

<details><summary>Answer</summary>

For a pure cache, `allkeys-lru`. The default on Azure is `volatile-lru`, which only removes keys that have a TTL. If no key has one, nothing can go, and writes fail. If sessions and products share one Redis, a flood of products can throw sessions out. At Mango Basket, 0.7 GB in a 3 GB cache leaves enough space, with an alarm at 75%. If it fills up, the sessions get their own cache.

</details>

**How do you scale Redis?**

<details><summary>Answer</summary>

Up: more memory, or a tier with more cores. Out: more shards. A cluster has 16,384 hash slots, and each shard owns some of them. The key's hash decides its slot. Two limits: one hot key still lives on one shard. And commands over several keys need them in the same slot, which I force with a hash tag, `cart:{42}:items`. In Azure Managed Redis, size and tier decide the number of shards.

</details>

**What is Redis clustering, or sharding?**
<details><summary>Answer</summary>

The keys are split over several shards, and each shard holds and serves only its own part. So the cache can hold more data and answer more requests than one shard could.

Redis calculates a number from the key, the hash slot. There are 16,384 slots, and each shard owns some of them. A client that knows the cluster goes directly to the right shard. Azure Managed Redis works this way inside by default.

Two limits. A command over several keys needs them in the same slot. I force that with a hash tag, such as `cart:{42}`. And one very popular key still lives on one shard. More shards don't help there.

*Also asked as: "What is sharding in Redis?" · "How does a Redis cluster work?"*

</details>

**Ten million users. How does Redis help?**

<details><summary>Answer</summary>

Users aren't requests, so I count first. If 5% are active at once and each asks every ten seconds, that's 50,000 requests a second.

Then layers: photos and public pages from the CDN, hot items for some seconds in server memory, the rest from a Redis cluster. With 95% hits, 2,500 reads a second reach the database, and read replicas can carry that. Sessions for 500,000 people at 2 KB are about 1 GB.

</details>

**How do you handle high read traffic with Redis?**
<details><summary>Answer</summary>

I use cache-aside, so repeated reads come from Redis and only misses go to the database. If one shard isn't enough, I add shards, because each one answers a part of the keys.

Then I stop requests even earlier. Photos and public pages come from a CDN. The few hottest products stay some seconds in the memory of each server. That also helps when one key gets most of the reads, because more shards don't.

The hit rate decides if it works. At 6,000 reads a second, 95% hits leave 300 for the database, and 99% leave 60. If the rate is low, more Redis isn't the repair. Then I look at the keys and the TTL.

*Also asked as: "Redis and high read traffic: what helps?"*

</details>

**Redis has too many connections. What do you do?**
<details><summary>Answer</summary>

I look for code that opens a new connection for each request. In .NET, the whole app should share one `ConnectionMultiplexer`, registered as a singleton.

One such object carries many requests at the same time, so one or a few are enough. The usual mistake is a `Connect` call inside a controller or a function. Under load, that opens thousands, and each one costs time and work on the Redis side.

Then I count: servers times connections for each server. The metric for connected clients must fit this number. If it grows and never falls, old connections aren't closed. Only when the code is right do I think about a bigger size.

*Also asked as: "Too many connections to Redis?"*

</details>

**Redis latency is high. What do you check?**
<details><summary>Answer</summary>

First I check which side is slow: Redis with its server load, or my app with its threads. If Redis is busy, `SLOWLOG` shows which commands take so long.

Each shard works on one command after the other. So one `KEYS *` makes all others wait, and I replace it with `SCAN`. Next I look for big values. Two megabytes of JSON fill the connection, so I keep values under 100 KB.

If Redis has little to do, the delay is outside. Perhaps the app has too few threads or opens a new connection for each request. Or the cache stands in another region. A bigger size comes last, because it doesn't repair any of these.

*Also asked as: "Is the latency of Redis high?"*

</details>

### Sessions, locks and services

**Three servers, and the login disappears now and then. Why?**

<details><summary>Answer</summary>

The session is in the memory of one server, and the load balancer sends the next request to another one. Fixing the customer to one server helps only until this server restarts. The right repair: keep no state in the servers. The session goes to Redis with a sliding TTL, or the browser carries a signed token. Then I can add, remove and update servers at any time.

</details>

**How do you build a lock with Redis, and when not?**

<details><summary>Answer</summary>

`SET lock:report <random value> NX PX 30000`. It works only if the key doesn't exist, and it ends after 30 seconds. To release it, a small script checks that the random value is mine.

It isn't a perfect lock. If my job stops for 40 seconds, somebody else has the lock, and I don't know it. So I use it to save double work. Where double work costs money, the database must decide, with a unique rule or a fencing token: a number that grows, so old holders are refused. More in [coordination](#sd-coordination).

</details>

**Why is Redis useful with microservices?**

<details><summary>Answer</summary>

Each service can hold short copies of what it often asks from others, so there are fewer calls and one slow service hurts less. All copies of a service share sessions, counters for rate limits, and keys that prevent double work.

One warning: services must not exchange data through a common Redis. Then all of them depend on one hidden format. Each service gets its own cache, or at least its own prefix and access rule.

</details>

**When is Redis the better choice instead of Azure Service Bus?**
<details><summary>Answer</summary>

Redis is for data that must be read very fast, such as a cache or a counter. Service Bus is for messages that must arrive and be worked on, such as an order.

Redis can send messages too. But Pub/Sub reaches only those who listen at that moment, and then the message is gone. Service Bus stores it, tries again after an error and puts broken messages aside.

So I use Redis for messages only if a lost one hurts nobody, such as "refresh the screen". One question decides: what happens if this message disappears? If a customer notices, it goes through Service Bus. Many systems use both.

*Also asked as: "When would you use Redis and not Service Bus?"*

</details>

**Cached data in Redis is stale. What do you do?**
<details><summary>Answer</summary>

Now, I delete the wrong key, and the next read loads the fresh value. For the future, the code deletes the key after each write, and a short TTL is the safety net.

Then I look for the reason. Did a writer forget the cache, for example an import job or a manual change in SQL? Did the code delete the key before it saved the new value? Or does each server keep its own copy? With several services, an event such as "price changed" tells all of them.

For files and pages, I put a version into the key. The limit: a small delay always stays. So the checkout reads the price from the database.

*Also asked as: "The cached data is stale. How do you repair it?"*

</details>

### Security and trust

**You start a new system. How do you plan the caching, from start to end?**

<details><summary>Answer</summary>

1. Measure first, and repair the queries.
2. Make a list: which answers are read often, and how old may each one be?
3. Choose the level: browser, CDN, server memory or Redis.
4. Cache-aside, delete on write, TTL with jitter.
5. High availability, private network, Entra ID.
6. Write down what the app does without Redis, and test it.
7. Watch the hit rate, memory and the database together.

</details>

**Should Redis be reachable from the internet?**

<details><summary>Answer</summary>

No. Only our own servers need it. So a private endpoint, and public access switched off. Then only encrypted connections, Entra ID with managed identity and no keys in files, and for each app only the rights that it needs (finer rights are still a preview). An open Redis is dangerous: whoever comes in can read sessions and act as our customers. Developers use a jump host or a test cache.

</details>

**How do you secure Azure Managed Redis?**
<details><summary>Answer</summary>

Apps sign in with Microsoft Entra ID and a managed identity, and the access keys are switched off. The cache has a private endpoint, public access is off, and all traffic is encrypted with TLS.

Without keys, there's no secret that could leak from a settings file. Without a public address, only our own network can reach the cache. A firewall controls who gets into this network.

Then I look at the data itself: no passwords, no card numbers, and a short TTL for everything personal. Each system gets its own cache, so one broken app can't read the sessions of another. I log the connections and set an alert on strange ones.

*Also asked as: "How would you secure Azure Redis?" · "How do you secure Azure Cache for Redis?"*

</details>

**What do you watch?**

<details><summary>Answer</summary>

Hits and misses, memory in percent, server load, evicted keys, connected clients and errors in the app. Alarms at 75% memory and 80% server load. The most useful picture shows the hit rate and the load of the database together. When the first falls and the second rises, I know the reason in five seconds.

</details>

**How would you use Redis in a bank?**

<details><summary>Answer</summary>

For everything around the money, and not for the money. Yes: branch list, exchange rates for display, limits for login attempts, short sessions. No: the balance that decides about a payment. That one comes from the database, inside the transaction.

A balance on the start page may come from a cache with some seconds, if the page shows the time. Then a private network, encryption, no card numbers, a short TTL, and a record of who has access.

</details>

**How do you design a highly available Redis for an application?**
<details><summary>Answer</summary>

Two nodes in two zones, so that a copy takes over when one fails. And an application that still works when Redis is gone, because that day will come.

In Azure Managed Redis, I switch on high availability. The change to the copy typically takes 10 to 15 seconds. The app shares one connection, uses short timeouts and tries again with growing pauses. If Redis stays away, a circuit breaker stops asking. Then a limit protects the database from all the reads.

For a lost region, there's active geo-replication, or an empty cache in the second region that fills itself. For a pure cache, the empty one is often enough. I test the failure before the big sale.

*Also asked as: "How would you design Redis for high availability?"*

</details>

**What is Redis replication?**
<details><summary>Answer</summary>

Redis copies the data of a primary to a second node, the replica. If the primary fails, the replica takes over, and the app continues after a short break.

The copy is asynchronous: Redis says "done" first and copies a moment later. So the last writes before a crash can be lost. For a cache, nobody notices. For an order, it would be a disaster.

In Azure Managed Redis, high availability switches this on. The two nodes stand in different zones, where the region has them. Active geo-replication is another thing: caches in several regions, and all of them accept writes. Neither is a backup, because a wrong delete is copied too.

</details>

**What is Redis persistence?**
<details><summary>Answer</summary>

Redis works in memory, and persistence also saves the data to a disk. RDB saves a snapshot from time to time, and AOF writes each change to a log.

After a crash of all nodes, Redis loads the data again and doesn't start empty. In Azure Managed Redis, a snapshot comes every 1, 6 or 12 hours, so I can lose hours. AOF writes every second, so I lose about one second, but it costs some speed.

For product pages I leave it off, because the database has the original. For sessions it can make sense. The limit: it isn't a backup. Wrong values are saved too, and for a real backup I use export.

</details>

**Redis is unavailable during peak traffic. What do you do?**
<details><summary>Answer</summary>

I protect the database first, because all the reads now go there. A circuit breaker stops asking Redis, and a limit lets through only what the database can take.

Orders and payments go first. The hottest products come from the memory of the servers, for some seconds each. Extras such as recommendations are switched off. Who is over the limit gets a simple page or "please try again", and not an endless wait.

When Redis is back, it may be empty. So I load the most wanted keys first and let the traffic back in steps. All this must be built and tested before the peak. In the middle of the outage, it's too late.

</details>

## Say it in an interview

**1. "The database is overloaded. Would you add Redis?"**

> "Not as the first step. I'd look at which queries use the most CPU and whether they read far more than they return. An index often solves it in an hour. If the queries are good and the same answers are read thousands of times, then I add Redis with cache-aside. I calculate it first: with 6,000 reads a second and 95% hits, 300 reach the database. I choose a lifetime for each kind of data, with a small random part, and I delete the key when the data changes. And I decide on the first day what the shop does when Redis is empty, because that evening will come."

**2. "Why Redis and not just the memory of your servers?"**

> "With one server, I'd take its memory. We have twelve, and then there are twelve copies that become old at different moments. A customer refreshes the page and sees two prices. Each release also empties all of them at once, and the database gets the full load. Redis is one shared copy, it survives a release, and I can delete a price in one place. I still use server memory as a first level for a few seconds, for the hottest products. For photos I'd use neither of them, but a CDN, since then the request never reaches us. So it's three levels, each for its own job."

**3. "Redis fails in the middle of the sale. What happens?"**

> "If I did my work, the shop gets slower and doesn't fall. First, there's a copy of each shard in another zone, and it typically takes over in 10 to 15 seconds. The app retries with short timeouts. If Redis stays away, a circuit breaker stops asking it. Hot products come from the server's own memory, and a limit protects the database, so checkout has free room. Customers may see a simpler page. When Redis is back, it's empty, so I fill the important keys first and not all together. I'd practise this in the test system, because the sale is the wrong day to try a plan for the first time."

## Check your understanding

**1. A news site stores each article for exactly 10 minutes. Every 10 minutes the database has a peak. What is it, and what do you change?**

<details><summary>Answer</summary>

An avalanche: many keys were loaded together, so they expire together. Add jitter, for example 10 minutes plus up to 2 random minutes. For the top article also prevent the stampede: one request rebuilds it while the others get the old text for a moment.

</details>

**2. Somebody calls your API with random product numbers, 2,000 a second. Redis is healthy, but the database suffers. Why?**

<details><summary>Answer</summary>

Penetration. The numbers don't exist, so there's never a hit. Check the format first, use a Bloom filter with all real numbers, and store "not found" for a short time. With random numbers, storing "not found" alone fills the memory. And limit the calls for each client at the gateway, because this looks like an attack.

</details>

**3. A team counts page views in Redis and writes them to SQL once a minute. Good or bad?**

<details><summary>Answer</summary>

Good, if a lost minute is acceptable. This is write-behind. Thousands of small updates become one, and nobody is hurt if a crash loses some views. The same pattern for payments would be a serious mistake, because the last writes are lost with Redis.

</details>

**4. A travel site caches search results. The key holds the user, both dates, the city and the number of guests. The hit rate is 3%. What do you do?**

<details><summary>Answer</summary>

Nearly every key is unique, so the cache only fills memory. First, take the user out of the key, since the result is the same for all. If the rate stays low, cache smaller pieces that many searches share: the list of hotels in a city, the text of a hotel. Prices come fresh. If that doesn't help either, remove the cache.

</details>

**5. Your company runs on Azure Cache for Redis, Premium. What do you tell your manager?**

<details><summary>Answer</summary>

It ends on 30 September 2028, and new work should start on Azure Managed Redis. The move isn't only a new name in the settings: another host name, port 10000, and clustering by default. So I check for commands over several keys. Because it's a cache, we can start with an empty new one, warm it, and switch in a quiet hour. No data is copied, except sessions perhaps.

</details>

## Key takeaways

- First the query, then the cache. **A cache hides a bad query until the first restart.**
- From 90% to 95% hits, the database load halves.
- Cache-aside: write to the database, then delete the key. A TTL with jitter is the safety net.
- Stampede: one key. Avalanche: many keys. Penetration: no such key. Hot key: one shard.
- Redis can lose the last seconds. Never keep the only copy of anything important there.
- Plan the evening without Redis, and protect the **database** in it.

## What next?

- The database behind the cache: [SQL or NoSQL](#why-sql).
- Photos and public pages near the customer: [the front door and the network](#why-network).
- More detail with code: [caching](#sd-caching) and [the flash sale](#sd-case-flash-sale).

## Sources

Checked in December 2026:

- Microsoft Learn, [What is Azure Managed Redis?](https://learn.microsoft.com/en-us/azure/redis/overview): tiers, sizes, previews, Bloom filter
- Microsoft Learn, [Architecture](https://learn.microsoft.com/en-us/azure/redis/architecture): cluster policies, shards, 25 GB for non-clustered, port 10000
- Microsoft Learn, [Retirement questions](https://learn.microsoft.com/en-us/azure/azure-cache-for-redis/retirement-faq): end dates of Azure Cache for Redis
- Microsoft Learn, [Reliability in Azure Managed Redis](https://learn.microsoft.com/en-us/azure/reliability/reliability-managed-redis): zones, 10 to 15 seconds, asynchronous copies
- Microsoft Learn, [Persistence](https://learn.microsoft.com/en-us/azure/redis/how-to-persistence) and [active geo-replication](https://learn.microsoft.com/en-us/azure/redis/how-to-active-geo-replication): RDB, AOF, five instances
- Microsoft Learn, [Memory management](https://learn.microsoft.com/en-us/azure/redis/best-practices-memory-management) and [server load](https://learn.microsoft.com/en-us/azure/redis/best-practices-server-load): 75%, 80%, 50 to 100 bytes, 100 KB, default eviction policy
- Microsoft Learn, [Scaling](https://learn.microsoft.com/en-us/azure/redis/how-to-scale) and [timeouts](https://learn.microsoft.com/en-us/azure/redis/troubleshoot-timeouts): when to scale, slow commands
- Microsoft Learn, [Entra ID](https://learn.microsoft.com/en-us/azure/redis/entra-for-authentication) and [Private Link](https://learn.microsoft.com/en-us/azure/redis/private-link): sign-in, public access
- Microsoft Learn, [Cache-aside pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside): order of steps, when it doesn't fit
- Microsoft Learn, [HybridCache](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/hybrid) and [output caching](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/output): two levels, one loader, default rules
- Redis, [Key eviction](https://redis.io/docs/latest/develop/reference/eviction/), [cluster specification](https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/) and [distributed locks](https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/): LRU and LFU, 16,384 slots, lock command
- AWS, [What is ElastiCache?](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/WhatIs.html) and [comparing the engines](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/SelectEngine.html): Valkey, Memcached, serverless
- Linux Foundation, [Valkey](https://www.linuxfoundation.org/press/linux-foundation-launches-open-source-valkey-community): the open version after the licence change in 2024
- Redis, [Licences](https://redis.io/legal/licenses/): AGPLv3 from Redis 8
- AWS, [What is MemoryDB?](https://docs.aws.amazon.com/memorydb/latest/devguide/what-is-memorydb.html) and [DAX](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DAX.html): durable log, cache for DynamoDB
- Microsoft Learn, [Moving to Azure Managed Redis](https://learn.microsoft.com/en-us/azure/redis/migrate/migrate-basic-standard-premium-understand): ports, TLS or plain, clustering
