---
title: Haat · Ch 4 · Twenty-seven times
track: The Scale Chronicles
date: 2026-12-15
summary: Haat goes global for a Black Friday Bazaar at 310,000 gateway requests a second, and one featured product key plus three layers of polite retries turns a hot Redis shard into a 22-minute checkout brownout.
---

## In short

Haat now has 11.5 million users, and its first Black Friday Bazaar opens at midnight in New York. Every page shows one featured product, the Golden Runner sneaker, so every request reads the same Redis key. One key lives on one shard, and that shard runs out of CPU in 12 seconds. That alone would have been a slowdown. What made it an outage was kindness: the app, the backend-for-frontend layer and the catalog service each retried three times, with no jitter and no shared budget. Three layers of three tries is up to 27 calls per user action. Shard 7 was offered 2 million operations a second against a ceiling of about 140,000, and checkout success fell to 22% for 22 minutes. The fix: retry at one layer only, with jitter, deadlines and a budget; cache hot keys inside each process; and shard carts and orders by user, with an outbox feeding Kafka and a checkout saga.

| Scale card | Value |
|---|---|
| Users | 11.5M registered, 4.2M DAU on Bazaar day |
| Peak RPS | about 1.9M at the edge; 310,000 at the gateway (organic) |
| Data | orders 58M rows / 760 GB; Kafka 2.1 TB a day; OpenSearch 1.4 TB |
| Latency target | API p50 25 / p95 120 / p99 300 ms; checkout p99 800 ms |
| Monthly cost | about $540,000 (illustrative); Bazaar month about $810,000 (illustrative) |

**You'll learn:**

- why one popular key heats exactly one Redis shard, and why adding shards does not help;
- how retries multiply across layers, and how to do the arithmetic before an incident does it for you;
- retry budgets, jitter, deadline propagation and "retry at one layer only";
- sharding carts and orders by user, with order IDs that carry their own shard;
- the outbox, Kafka partitions, an orchestrated saga, and a written consistency map.

> **Related tracks:** [Retries done right](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) · [Hot keys](#sd-caching/h-9-failure-mode-4-hot-keys) · [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) · [The outbox insight](#messaging-outbox/h-the-insight-make-it-one-write)

## Previously on Haat

Diwali "Mahotsav" broke Haat for 14 minutes: a midnight cache `DEL` started a stampede, elastic pods blew through `max_connections`, and one inventory row serialised every diya checkout. Nobody was oversold. The cure was PgBouncer, single-flight rebuilds, a Redis gate in front of 16 stock buckets, a waiting room, and four services split from the monolith.

Then, on 8 March 2027, Ajay pinned a panel to the channel. One Redis shard of six was at 91% CPU, serving 151,000 operations a second, driven by a single key, `prod:v5:120077`, the Golden Runner, "featured on every page". Shyam did not see the panel. He was announcing that Haat was going global, with a Black Friday Bazaar opening at midnight in New York and a target of 10 million users.

## 1 · The scene and the scale numbers

**Friday 26 November 2027, 10:15 IST. Haat's Bengaluru office, fourth floor.**

The floor is quiet the way a railway platform is quiet five minutes before the Rajdhani arrives. On the big screen, Bhavani Menon, now SRE lead, has built a wall of 14 panels. On a laptop beside her, a video bridge shows the new US-hours on-call engineer, making tea in New Jersey at a quarter to midnight.

At 10:30 IST it will be 05:00 UTC and **exactly midnight in New York**. The Bazaar opens: 22,000 products from 140 cooperatives, and the hero item, **Yuvan Malhotra's "Golden Runner", Bazaar edition**: sku **120077**, 60,000 pairs, ₹8,999 in India and $119 abroad (illustrative).

Shyam wears a Haat hoodie over a shirt and tie, because he is on a creators' livestream at 10:45. "Sixty thousand pairs. Ten million people. Midnight in New York."

"Eleven and a half million," Janaki says, not looking up. "Registered. Four point two expected today."

Ajay Nair, now mid-level, is reading page 10 of his notebook, *Things That Will Bite Us*, the page Prabhu told him to start in March: *featured widget → one key → one shard*. Under it, in different ink: *cluster doubled to 12 shards in June. Fixed?* The question mark is very small.

Prabhu Rao sips water; he has stopped drinking coffee on sale days. "Waiting room, buckets, a gate, sixty load tests," he says. "What we've never tested is everyone being polite at the same time."

| Metric | Value |
|---|---|
| Registered users | **11.5M** (India 78%, diaspora 22%) |
| DAU | normal about 900,000; Bazaar day **4.2M** |
| Peak concurrent shoppers | **1.6M** |
| Edge RPS | about **1.9M**, including assets |
| Gateway RPS (organic, before retries) | **310,000** = catalog/product 150,000 + search 48,000 + cart 62,000 (reads 40,000, writes 22,000) + inventory availability 30,000 + reserve/checkout 12,000 + payments, webhooks and order status 8,000 |
| Orders committed, peak | **6,500/s** |
| Read/write ratio | writes about 40,000/s (cart 22,000 + reserve 12,000 + order and payment writes about 6,000); reads about 270,000/s; so about **7:1** |
| Hot key | `prod:v7:120077`: **180,000 GETs/s** = 150,000 from catalog requests + 12,000 checkout price checks + 18,000 cart renders |
| Redis shard ceiling | about **140,000 GETs/s** per shard on Haat's node size. This is Haat's own benchmark (illustrative); measure your own |
| Data | orders 58M rows / 760 GB in one core Postgres cluster; carts in the same cluster; Kafka 2.1 TB a day; OpenSearch 1.4 TB |
| Payloads | product JSON 11 KB; featured widget 3 KB; cart 2 KB |
| Bandwidth | CDN: 22,000 full page loads/s × 1.7 MB = 37.4 GB/s ≈ **300 Gbit/s** (about 310 with API traffic). Origin: 310,000 × about 5 KB ≈ 1.55 GB/s ≈ **12 Gbit/s** |
| Latency SLO | API p50 25 / p95 120 / p99 300 ms. Checkout p99 800 ms |
| Availability SLO | checkout 99.95%, browse 99.9% |
| Team | 85 engineers in 11 teams; on-call rotation of 14 |
| Monthly cost | about $540,000 (illustrative); Bazaar month about $810,000 (illustrative) |

**The business goal.** Prove Haat can sell to the diaspora at the diaspora's own midnight. Two US department-store buyers are watching before they agree to stock cooperative goods in 40 stores.

**The spike that is coming.** The waiting room for sku 120077 already holds 380,000 people at 10:15, and they all see the same featured widget on every page they touch while they wait.

## 2 · The architecture before it breaks

The monolith now owns only accounts, orders, carts, the admin and the cooperative portal. Everything hot lives in its own service.

```mermaid
flowchart LR
  shopper["Shoppers, web and app<br/>client retries: 3 tries, 1 s fixed"]
  subgraph edge["Edge"]
    cdn["CDN and WAF<br/>SWR on anonymous HTML"]
    wr["Edge waiting room<br/>sku 120077 only"]
  end
  subgraph api["API layer"]
    gw["API gateway"]
    bff["bff-web and bff-mobile<br/>3 tries, 250 ms, 50 ms backoff"]
  end
  subgraph svc["Services"]
    cat["catalog-svc, Go<br/>3 tries to Redis, 50 ms"]
    inv["inventory-svc<br/>gate plus 16 buckets"]
    chk["checkout-svc"]
    core["core: orders, carts, users"]
  end
  redis["Redis Cluster, 12 shards<br/>hot key on shard 7"]
  pg["core Postgres, 64 vCPU<br/>3 replicas, PgBouncer"]
  kafka["Kafka, 9 brokers<br/>catalog.cdc, clickstream"]
  os["OpenSearch via search-indexer"]
  shopper --> cdn --> gw
  shopper --> wr --> gw
  gw --> bff --> cat --> redis
  bff --> chk --> inv
  chk --> core --> pg
  pg --> kafka --> os
```

**The hot path for one product page view, step by step:**

1. The app calls `GET /v2/products/{id}`. With no answer in 2 s, or a 5xx, it waits exactly 1 s and tries again, up to 3 tries.
2. The gateway forwards to `bff-mobile`, which fans out to `catalog-svc`, `cart-svc` and `inventory-svc`.
3. `bff-mobile` gives `catalog-svc` 250 ms, then waits 50 ms and tries again, up to 3 tries. Ajay added this in August, after a noisy neighbour made `catalog-svc` drop about 0.2% of calls for a week.
4. `catalog-svc` reads the product from Redis, and **also reads the featured widget**, `prod:v7:120077`, because design wants the Golden Runner on every page. Each Redis read gets 50 ms and up to 3 tries, no backoff.
5. On a miss, `catalog-svc` rebuilds from the catalog Postgres with C3's single-flight lock.
6. Every product, listing and home request touches the hot key once.

**The retry configuration, as each team set it:**

| Layer | Attempts | Timeout | Backoff | Set by |
|---|---|---|---|---|
| Mobile app and web client → gateway | 3 | 2 s | fixed 1 s, **no jitter** | the app team, in 2026 |
| `bff-mobile` / `bff-web` → `catalog-svc` | 3 | 250 ms | 50 ms | Ajay, August 2027 |
| `catalog-svc` → Redis | 3 | 50 ms | none | the catalog team, from a library default |

Each row was a good decision by itself. Nobody owned the product of the three rows: **3 × 3 × 3 = 27 attempts** in the worst case for one user action. Amazon's Builders' Library describes the same arithmetic for a five-deep stack with three tries at each layer, which is 3^5 = 243 times the load on the database at the bottom.

The code Ajay wrote in August was clean, tested and well-meant:

```go
// bff/internal/catalog/client.go (August 2027)
func (c *Client) GetProduct(ctx context.Context, id int64) (*Product, error) {
    var lastErr error
    for attempt := 1; attempt <= 3; attempt++ {
        cctx, cancel := context.WithTimeout(ctx, 250*time.Millisecond)
        p, err := c.call(cctx, id, attempt) // sets header x-attempt
        cancel()
        if err == nil {
            return p, nil
        }
        lastErr = err
        time.Sleep(50 * time.Millisecond) // fixed, same for every caller
    }
    return nil, lastErr
}
```

One layer down, the catalog team's Redis client had the library default of 2 retries. Read the two together and the shape is obvious. Read them in two repositories, owned by two teams, eight months apart, and it isn't.

**Why the June shard doubling didn't help.** Redis Cluster splits the key space into 16,384 hash slots, `HASH_SLOT = CRC16(key) mod 16384`, and every key lives in exactly one slot on one master. Doubling from 6 to 12 shards moved slots around; it cannot split a key. The cache version was bumped twice that summer, so the hot key is now `prod:v7:120077`, in slot 13,843, which the resharding gave to shard 7. The heat simply moved house.

```text
  one user action, worst case

  client   try1 ------ try2 ------ try3
             |           |           |
  bff      t1 t2 t3    t1 t2 t3    t1 t2 t3
           |  |  |     |  |  |     |  |  |
  redis    3  3  3     3  3  3     3  3  3

  3 x 3 x 3 = 27 GETs on shard 7
```

## 3 · The mistake and the war room

### The mistake

The system allowed three teams to each add "a few retries for resilience", with no jitter, no shared budget and no owner of the end-to-end policy. On a normal day those retries paper over a dropped packet. On a day when the thing being retried is slow *because it is overloaded*, every retry is more load on the thing that is drowning.

The trigger looked harmless: put the hero product on every page. That sent the whole site through one key, one slot, one shard. Redis serves requests on one main thread, in sequence, so when that shard's CPU is full every client waits. Its p99 went from 0.3 ms to 120 ms, past `catalog-svc`'s 50 ms timeout. So `catalog-svc` retried, which blew the BFF's 250 ms deadline. So the BFF retried, which blew the client's 2 s timeout. So 1.6 million phones retried, exactly 1 s later, all together.

Nobody was careless. Ajay's August retry fixed a real problem; the Redis client used a library default; the app's retry came from a style guide. Each choice was locally reasonable, and that is the point.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 10:25:00 | Pre-flight checks green. Waiting room ready for sku 120077, holding 410,000 people. Bhavani pours her fourth tumbler of filter coffee. |
| 10:30:00 | The Bazaar opens. It is midnight in New York. The waiting room starts admitting 1,000 users a second to the Golden Runner. |
| 10:30:12 | Redis shard 7 CPU hits **100%**. GET p99 on shard 7 goes from 0.3 ms to **120 ms**. The other 11 shards sit at about 25%. |
| 10:30:40 | `catalog-svc` calls start missing the BFF's 250 ms deadline. Retries begin at every layer. |
| 10:31:30 | Gateway RPS climbs from 310,000 to **450,000**. Waiting-room admissions are flat at 1,000/s. |
| 10:31:50 | Kafka `search-indexer` consumer lag passes **1M** messages. (The red herring starts here.) |
| 10:32:10 | PagerDuty fires `CheckoutSuccessRate < 90%`, burn rate 36x, SEV-1. |
| 10:33:00 | `@nyc_sneaks`: "midnight drop and haat.shop is a spinner. a very ethnic, very handmade spinner" |
| 10:33:40 | Gateway at **600,000 RPS**. Error rate **41%**. Checkout success **22%**. Shard 7 is being offered **2.0M ops/s**. |
| 10:34:00 | **Shyam, in the channel:** US creators are livestreaming the error page. |
| 10:36:00 | Bhavani takes incident command. Ajay posts the Kafka lag graph. |
| 10:41:00 | Prabhu posts the per-layer `x-attempt` histogram. The retry hypothesis. |
| 10:44:00 | Client retries cut to 1 through remote config. |
| 10:45:00 | BFF retries switched off with the flag `bff.retry.catalog=0`. |
| 10:47:00 | An L1 in-process cache for keys flagged hot goes live in `catalog-svc`. |
| 10:49:00 | The featured widget is served as a static `featured.json` from the CDN with `max-age=5`. |
| 10:52:00 | Checkout success **98.7%**. The brownout is over after 22 minutes. |
| 11:20:00 | Kafka `search-indexer` lag back to zero. |
| 12:00:00 | 41,000 abandoned holds have expired automatically. C1's reservation design still works. |

### The war room

```plaintext
#incident-bazaar-2027 (created 10:32)

[TRIGGERED] CheckoutSuccessRate < 90% · burn rate 36x (5m/1h) · SEV-1
Service: checkout-svc · Urgency: high · 10:32:10 IST · Assigned: bhavani.menon
Runbook: rb/checkout-success · Dashboards: bazaar-wall

bhavani.menon   10:32  ack. checkout success 61% and falling. gateway 470k rps. nobody deploy anything
ajay.nair       10:33  redis shard-7 cpu 100%, the other eleven are at 25. it's the featured key
                       isn't it. page 10 of the notebook
bhavani.menon   10:33  noted. hold that thought, show me a graph not a page number
prabhu.rao      10:33  Rule one: no theories without a graph.
shyam.k         10:34  US creators are livestreaming our error page. At midnight. Their time.
                       Fix it or I'm going on camera to apologise in my pyjamas.
janaki.iyer     10:34  you're already wearing a tie under a hoodie. please don't add pyjamas
bhavani.menon   10:35  shyam, I need this channel for the people fixing it. updates every 5 min
                       in #bazaar-status. you'll get the first one at 10:40
bhavani.menon   10:36  I'm IC. prabhu = ops lead, janaki = comms + catalog, ajay = data.
                       coffee #5. go
ajay.nair       10:37  posting this too: kafka search-indexer lag 1.9M and climbing 40k/s.
                       could orders be stuck behind it?
bhavani.menon   10:38  checking. that's my own dashboard so I'm biased
janaki.iyer     10:40  web and app v8.3 error rates are identical to app v8.4. not the release
ajay.nair       10:41  "We built a machine that turns one slow key into twenty-seven slow keys."
bhavani.menon   10:41  twenty-seven is still a small number. ask me about redis shard 7's feelings
prabhu.rao      10:41  x-attempt histogram at bff -> catalog, last 60 s:
                         attempt 1   162k/s
                         attempt 2   309k/s
                         attempt 3   309k/s
                       79% of calls to catalog are retries. we are DDoSing ourselves, politely
bhavani.menon   10:42  plan: (1) client retries to 1 via remote config, (2) bff retries off,
                       (3) L1 on catalog for the hot key, (4) featured widget static at the CDN.
                       in that order. objections? 30 seconds
janaki.iyer     10:42  none. app team is on it, remote config push takes about 90 s to land
ajay.nair       10:43  bff flag is bff.retry.catalog. I wrote it, I'll flip it
bhavani.menon   10:44  do it
```

## 4 · Live debugging

### Step 1 · Is this new users or the same users asking again? (Bhavani)

The first question in any surge: did demand change, or behaviour?

```plaintext
Panel: gateway vs waiting room, 10:28-10:36 IST

time      gateway rps   waiting-room admits/s   active sessions   rps per session
10:28     292,000       0 (pre-open)            1.52M             0.19
10:30     310,000       1,000                   1.58M             0.20
10:31     450,000       1,000                   1.59M             0.28
10:32     540,000       1,000                   1.60M             0.34
10:33     600,000       1,000                   1.60M             0.38
10:34     598,000       1,000                   1.60M             0.37
```

Sessions and admissions are flat. Requests per session nearly doubled. "Same people, more requests," Bhavani says. "Either they're all pressing refresh, or something is pressing it for them."

### Step 2 · What is shard 7 doing? (Ajay)

The cache runs `maxmemory-policy allkeys-lfu`, so the CLI's hot-key sampler works; it only works under an LFU policy.

```bash
$ redis-cli -c -h shard-7.cache.haat.internal --hotkeys
...
-------- summary -------
Sampled 3,412,877 keys in the keyspace!
hot key found with counter: 255	keyname: "prod:v7:120077"
hot key found with counter: 31	keyname: "prod:v7:118540"

$ redis-cli -h shard-7.cache.haat.internal INFO commandstats | grep cmdstat_get
cmdstat_get:calls=118204410331,usec=...,usec_per_call=0.61,rejected_calls=0,failed_calls=0
# exporter, two samples 1 s apart:
offered GET rate (client side)    2,004,000 /s
served GET rate (server side)       139,800 /s
```

255 is the LFU counter's ceiling; the next key down is barely warm. The shard serves about 140,000 GETs a second, flat, its ceiling on this node size. Clients *offer* 2 million. The other 1.86 million queue in client buffers, time out at 50 ms, and come back.

Then the check every Redis session should include:

```bash
$ redis-cli -h shard-7.cache.haat.internal SLOWLOG GET 10
(empty array)

$ redis-cli -h shard-7.cache.haat.internal --latency
min: 0, max: 214, avg: 61.42 (1830 samples)
```

The slow log is **empty**. No command is slow; each GET takes about 0.6 µs of server time. The shard isn't stuck on anything. It is just being asked the same question two million times a second, one at a time.

> **Wait, why this?** *"The fix is obvious, isn't it? Add more Redis shards. We have a 12-shard cluster, make it 24."* — Ajay
>
> **Reasoning and trade-offs:** That's exactly what the team did in June, and it's why the key moved from shard 4 to shard 7 rather than cooling down.
> - **One key, one slot, one master.** Redis Cluster maps every key to one of 16,384 slots with CRC16, and each slot lives on exactly one master. Resharding moves whole slots between masters. No number of shards splits a key.
> - **Read replicas are a partial answer.** Reading from replicas spreads one key over a primary and its replicas, but cluster clients don't do it by default, the replica is asynchronous, and two nodes (shard 7's primary and its one replica) still aren't 2 million GETs a second.
> - **The real fixes are elsewhere.** Stop asking (an L1 cache in each process), ask different keys (key replicas with a suffix), or stop asking Redis at all (a static file at the CDN). And stop multiplying the asks with retries.
> - **When more shards win:** when the load is spread over many keys and the whole cluster is uniformly busy. Then 24 shards really are twice 12. Shard CPU skew is the tell: if one shard is at 100% and the median is at 25%, you have a key problem, not a capacity problem.

### Step 3 · Where are the extra calls coming from? (Prabhu)

Every internal call carries an `x-attempt` header. Prabhu groups the last minute of BFF-to-catalog calls by it:

```sql
-- traces warehouse, BFF -> catalog-svc spans, 10:40:00-10:41:00 IST
SELECT attempt_bucket, round(count(*) / 60.0) AS calls_per_s
FROM   spans
WHERE  service IN ('bff-mobile', 'bff-web') AND peer = 'catalog-svc'
  AND  ts >= '2027-11-26 10:40:00+05:30' AND ts < '2027-11-26 10:41:00+05:30'
GROUP  BY attempt_bucket ORDER BY attempt_bucket;

 attempt_bucket                      | calls_per_s
-------------------------------------+-------------
 1  (organic first try)              |     162,000
 2  (a retry at the client or BFF)   |     309,000
 3+ (third try at either layer)      |     309,000
```

780,000 calls a second reach `catalog-svc`; only 162,000 are first tries. **618,000 a second, 79%, are retries.** The edge logs show their shape in time:

```plaintext
Panel: client requests by x-client-attempt, 1 s buckets, 10:33:10-10:33:16

second    attempt 1    attempt 2    attempt 3
:10       104k         98k          88k
:11       101k         212k         31k
:12       99k          41k          201k
:13       103k         214k         29k
:14       100k         39k          198k
:15       102k         209k         33k
```

A staircase: synchronised waves, one second apart, because every client waits *exactly* 1 s. "No jitter," Prabhu says. "1.6 million phones are a marching band."

### Step 4 · Why is one key on every request? (Janaki)

The featured widget is not cached in the process; every request reads it from Redis.

```go
// catalog-svc/internal/http/product.go
func (h *Handler) Product(w http.ResponseWriter, r *http.Request) {
    p, err := h.cache.GetProduct(r.Context(), productID(r))
    ...
    featured, _ := h.cache.Get(r.Context(), "prod:v7:"+h.cfg.FeaturedSKU) // every request
    render(w, p, featured)
}
```

150,000 catalog requests a second read it once each. Checkout re-checks the Golden Runner's price for every cart holding it: 12,000 a second. Cart renders show it as a tile: 18,000 a second. **180,000 GETs a second for one key**, before a single retry. Shard 7 was overloaded at 10:30:00 by design. The retries turned "slow" into "down".

### Red herring: Kafka consumer lag

This one is Bhavani's own dashboard, and she says so:

```bash
$ kafka-consumer-groups.sh --bootstrap-server kafka-1:9092 \
    --describe --group search-indexer | head -6
GROUP           TOPIC        PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG
search-indexer  catalog.cdc  0          88120411        88170302        49891
search-indexer  catalog.cdc  1          87990210        88041987        51777
search-indexer  catalog.cdc  2          88233456        88282101        48645
...
# 48 partitions, total lag 2,401,880 and growing about 40,000/s
```

Ajay asks the reasonable question: "Could orders be stuck behind it?" Bhavani checks three things.

1. **Is Kafka on the checkout path?** Checkout traces for 10:33 have **0 Kafka spans**. Nothing on the request path waits for Kafka.
2. **Is Kafka unhealthy?** Producer p99 is a flat **9 ms**. Broker CPU 31%. Under-replicated partitions: 0.
3. **Why is the consumer slow?** The indexer's logs are full of 429s from OpenSearch bulk calls, because the *search* path is also retrying, client × BFF × `search-svc`, and the search thread pools are full.

```plaintext
search-indexer-7f9c  10:31:48  bulk POST /_bulk 500 docs  -> 429 es_rejected_execution_exception
search-indexer-7f9c  10:31:48  backing off 2 s (attempt 3 of 10)
```

The lag is a **symptom** of the same storm, one floor down. Each partition is read by one consumer in the group, so a slow consumer means lag on its partitions, and it drains once OpenSearch stops rejecting: zero by 11:20. **Ruled out.**

### Red herring: "Roll back this morning's app release" (Shyam)

App v8.4 went out at 08:00. "It's the release," Shyam says. "Roll it back." Janaki splits the error rate by client:

```plaintext
error rate 10:35-10:36   web     app v8.3   app v8.4
gateway 5xx + timeout    41.2%   40.8%      41.1%
```

Identical everywhere. **Ruled out.**

### The root cause

Prabhu writes the proof as a table, in calls per second at 10:33:40.

| Layer | Organic | Retries | Total offered | × organic |
|---|---|---|---|---|
| Clients → gateway | 310,000 | 290,000 | **600,000** | 1.9× |
| BFF → `catalog-svc` | 162,000 | 618,000 | **780,000** | 4.8× |
| `catalog-svc` → Redis shard 7 | 180,000 | 1,820,000 | **2,000,000** | 11.1× |
| Theoretical worst case at shard 7 | 180,000 × 27 | | **4,860,000** | 27× |

- Shard 7 was **already over its ceiling before any retry**: 180,000 GETs a second against about 140,000.
- Retries were **1,820,000 of shard 7's 2,000,000 offered GETs: 91%**.
- It is 11.1×, not 27×, because some tries succeeded early and some clients gave up.

**Contributing factors:** a hot key on every request with no in-process cache; retries at three layers; fixed backoff that synchronised 1.6 million clients; no retry budget; and no deadline propagation, so inner layers kept working on requests already abandoned.

"We didn't have a hot key," Prabhu says. "We had a hot key and an echo chamber."

## 5 · The two-phase fix

### Phase A · Stop the bleeding

Bhavani's principle: **remove multiplication first, then remove load**. Cutting retries is a config change that lands in seconds; neither step needs hardware.

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 10:44 | Client retries set to 1 (no retry) through remote config | Transient errors now reach users: about 0.4% extra visible errors. |
| 10:45 | BFF retries off with `bff.retry.catalog=0` | The same, for internal blips. |
| 10:47 | L1 in-process cache in `catalog-svc` for keys flagged `hot`, TTL 1 s. With 220 pods that is about 220 GETs a second to Redis for the featured key, instead of 180,000. | A price change can take up to 1 s to show. Stock badges can be up to 1 s stale. |
| 10:49 | The featured widget is served as a static `featured.json` from the CDN with `Cache-Control: public, max-age=5` | Up to 5 s stale. A special case baked into the deploy pipeline, which nobody likes. |
| 11:10 | Recommendations shed for one hour: the BFF stops calling them, tagged SHEDDABLE in the spirit of Google SRE's criticality classes | Conversion dips slightly. The "you might like" row is empty for an hour. |
| 12:00 | 41,000 abandoned holds expire through C1's jobs; gates rebuilt from the Postgres buckets | None: old machinery working as designed. |

The 10:47 hotfix, reviewed in the channel in four minutes:

```go
// catalog-svc/internal/cache/l1.go (hotfix, 26 Nov 2027)
func (c *L1) Get(ctx context.Context, key string, load Loader) ([]byte, error) {
    if !c.hot(key) {
        return load(ctx)
    }
    e, ok := c.lookup(key)
    if ok && time.Now().Before(e.expires) {
        return e.val, nil
    }
    v, err, _ := c.sf.Do(key, func() (interface{}, error) { // one Redis call per key per pod
        b, err := load(ctx)
        if err != nil && ok {
            return e.val, nil // serve the stale copy rather than fail
        }
        if err == nil {
            c.store(key, b, time.Second)
        }
        return b, err
    })
    if err != nil {
        return nil, err
    }
    return v.([]byte), nil
}
```

The `singleflight` group makes 500 goroutines that miss at once share **one** Redis call: C3's coalescing, inside a process. On a load error it serves the stale copy, so it degrades towards "slightly old", not "error".

At 10:52 checkout success is 98.7%. Bhavani sits down. "Coffee number nine. Nobody tell my cardiologist."

### Phase B · The permanent fix

Phase B ran from December 2027 to March 2028, with these design goals:

1. **Retries are a system property, owned in one place.** Amplification on any call path is at most 2× by construction.
2. **No key may carry more than 25% of one shard's ceiling.** Hot keys are handled by design, not heroics.
3. **The core database stops being one box.** Carts and orders are sharded by user.
4. **Services learn about orders through events, not shared tables.**
5. **Checkout is one state machine with compensations.**
6. **Every piece of data has a written consistency level.**

#### 1. Retry policy: one layer, jitter, budget, deadline

The rule on a card above Bhavani's desk: **retry at the edge client only, with full jitter, inside a 10% budget, never past the deadline.**

- **Edge client.** Up to 3 tries, waiting a random time between zero and an exponentially growing cap. The AWS Architecture blog's "Exponential Backoff and Jitter" compares this "full jitter" approach with others; check it for the exact results.
- **Retry budget.** Retry only while retries are under 10% of requests, the per-client budget in Google's SRE book.
- **Internal hops do not retry.** One exception: an idempotent read may send one **hedged** request to a second replica at the hop's p95.
- **Deadline propagation.** The gateway stamps an absolute `x-deadline-ms`. Every hop refuses to start work it can't finish in time.
- **Circuit breakers** per dependency, and a local **token bucket** for retries.

```go
// platform/retry/budget.go (shape only)
type Budget struct {
    requests atomic.Int64 // decays every 10 s
    retries  atomic.Int64
    ratio    float64      // 0.10
}

func (b *Budget) AllowRetry() bool {
    req, ret := b.requests.Load(), b.retries.Load()
    if req == 0 || float64(ret+1)/float64(req) > b.ratio {
        return false
    }
    b.retries.Add(1)
    return true
}

func FullJitter(attempt int, base, cap time.Duration) time.Duration {
    max := base << attempt          // base * 2^attempt
    if max > cap || max <= 0 {
        max = cap
    }
    return time.Duration(rand.Int63n(int64(max)))
}
```

Ajay deletes the BFF's August retry loop himself, in a pull request titled "remove my retry (sorry, shard 7)".

#### 2. Hot keys, handled by design

- **L1 in-process cache** for the top 100 keys by LFU frequency, TTL 1 s, with single-flight.
- **Key replicas.** A hot key is written to 16 copies, `prod:v7:120077:r0` to `:r15`. The suffix changes the CRC16, so the copies land in different slots (r0 in 9,860, r1 in 13,989, r2 in 1,734 and so on) across most of the 12 shards. Readers pick a copy at random; writers update all 16.
- **Static featured JSON at the CDN** for the key that is on every page.
- **An alert** when any shard is above 60% CPU while the median is below 30%: the fingerprint of a key problem, not a capacity problem.

```go
func (c *Cache) GetHot(ctx context.Context, key string) ([]byte, error) {
    r := rand.Intn(16)
    return c.l1.Get(ctx, key, func(ctx context.Context) ([]byte, error) {
        return c.rdb.Get(ctx, fmt.Sprintf("%s:r%d", key, r)).Bytes()
    })
}
```

The cost: 16 writes per update, and for a moment after a write, readers of different copies see different versions. Fine for a description; not for a price, which is why checkout never takes price from the cache.

#### 3. Sharding carts and orders by user

The 64-vCPU core primary was writing 22,000 cart changes and 6,500 orders a second, and the orders table had reached 58 million rows and 760 GB, growing 9% a month. There was no bigger box left to buy. The team chose the **user** as the shard key, because carts and orders are read and written per user.

```sql
-- logical shard: 1,024 slots, mapped onto 16 physical clusters (64 each)
--   logical_shard = murmur3_32(user_id) mod 1024
CREATE TABLE shard_map (
  logical_shard smallint PRIMARY KEY CHECK (logical_shard BETWEEN 0 AND 1023),
  cluster       text     NOT NULL,           -- 'orders-01' .. 'orders-16'
  state         text     NOT NULL DEFAULT 'active'   -- 'active' | 'moving' | 'readonly'
);
```

Why 1,024 logical shards on 16 clusters? Moving one logical shard is a small, rehearsable job; moving a whole cluster's users is not.

**Order IDs carry their own shard.** An order ID is a 64-bit, Snowflake-style integer:

```text
  bit 63    62 .............. 22   21 ...... 12   11 .... 0
  +------+------------------------+-------------+----------+
  |  0   |  41 bits: ms since     |  10 bits:   | 12 bits: |
  | sign |  2026-01-01 epoch      |  logical    | sequence |
  |      |                        |  shard      |          |
  +------+------------------------+-------------+----------+
```

Given any order ID, a service reads bits 12 to 21, looks up `shard_map`, and goes straight there. The query that doesn't fit, "all orders for my cooperative", becomes a Kafka-fed **read model**, seconds behind.

#### 4. The transactional outbox and Kafka

Three services used to poll the core database for orders. With 16 clusters that stops working. Each cluster gets an outbox table, and the order change and its event commit in **one transaction**:

```sql
CREATE TABLE outbox (
  id            bigserial   PRIMARY KEY,
  aggregatetype text        NOT NULL,   -- 'order'
  aggregateid   text        NOT NULL,   -- order_id, becomes the Kafka message key
  type          text        NOT NULL,   -- 'OrderPlaced' | 'OrderPaid' | 'OrderCancelled'
  payload       jsonb       NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

BEGIN;
UPDATE orders SET state = 'PAID', paid_at = now()
 WHERE order_id = :oid AND state = 'PAYMENT_PENDING';
INSERT INTO outbox (aggregatetype, aggregateid, type, payload)
VALUES ('order', :oid::text, 'OrderPaid',
        jsonb_build_object('order_id', :oid, 'user_id', :uid, 'sku', :sku, 'qty', :qty));
COMMIT;
```

Debezium's **Outbox Event Router** turns each row into a Kafka message. By default it routes on `aggregatetype` to `outbox.event.order` and uses `aggregateid` as the key; Haat routes them all to `orders.events` (shape only; check the current Debezium docs), with **96 partitions**. The key is the order ID, so each order's events land on one partition and are read in the order written. Producer idempotence has been on by default since Kafka 3.0. Consumers keep an **inbox** of processed event IDs: C1's `processed_events`, twenty months older.

#### 5. The checkout saga, orchestrated

Checkout crosses `inventory-svc` (reserve), the payment provider (charge) and `orders-svc` on the user's shard (confirm). No database transaction covers all three, so `checkout-svc` runs a **saga**: local transactions, each with a compensation.

```mermaid
stateDiagram-v2
  [*] --> RESERVED: reserve stock in inventory-svc
  RESERVED --> PAYMENT_PENDING: redirect to hosted payment page
  PAYMENT_PENDING --> PAID: payment webhook, deduped by event id
  PAID --> CONFIRMED: order confirmed on the user shard, outbox event
  RESERVED --> RELEASED: shopper cancels or hold expires
  PAYMENT_PENDING --> RELEASED: payment failed or hold expires
  PAID --> REFUNDED: confirm failed, refund with key saga_id refund
  RELEASED --> [*]
  REFUNDED --> [*]
  CONFIRMED --> [*]
```

- Every step carries an idempotency key derived from the saga ID. For example, one major provider documents client-generated keys and returns the first result on a retry.
- Compensations: `release(saga_id)` and `refund(idempotency_key = saga_id + ":refund")`.
- Saga state is one row per checkout, so "where is this order stuck?" is one query.

#### 6. The consistency map

Janaki drew this on the whiteboard and refused to rub it out. It is now page one of every design review.

| Data | Consistency | Why |
|---|---|---|
| Inventory (stock, holds) | **strong**: Postgres buckets plus the Redis gate | a wrong answer costs a refund and trust |
| Cart | read-your-writes per user, on the user's shard primary | a shopper must see the item they just added |
| Orders (state) | strong on the user's shard | money |
| Order history page | eventual, at most 2 s, with primary reads for 30 s after checkout (C2's rule) | C2 taught them what happens otherwise |
| Catalog and search | **eventual**, at most 5 s | a stale description costs a click |
| Cooperative dashboard | eventual, Kafka read model | reports, not decisions |

> **Wait, why this?** *"Why can search be five seconds behind but stock can't be one? Customers see both."* — Shyam
>
> **Reasoning and trade-offs:** The cost of being wrong is wildly different, and so is the price of being right.
> - **Cost of a stale answer.** A 5 s-old search result shows a product that just sold out: one annoyed click. A 1 s-old stock decision sells a pair that doesn't exist: a refund, an apology, and a cooperative short of four months of weaving. Ask Kanchana about the first 63.
> - **Price of being right.** Strong consistency needs one writer and coordination. That costs latency and caps throughput, which is why the hot SKU needs 16 buckets and a gate. Paying that for search results buys nothing.
> - **Operations.** Eventual paths can be rebuilt from the log. Strong paths need careful failover.
> - **When strong everywhere wins:** a small system with one database, where it's free. That was Haat in Chapter 1.

### The architecture after the fix

```mermaid
flowchart LR
  client["Clients<br/>retry here only: jitter, 10 pct budget"]
  cdn["CDN<br/>featured.json, max-age 5"]
  gw["API gateway<br/>stamps x-deadline-ms"]
  bff["bff-web, bff-mobile<br/>no retries, breakers"]
  subgraph cat["catalog-svc pods"]
    l1["L1 cache, TTL 1 s<br/>top 100 hot keys"]
  end
  redis["Redis Cluster, 12 shards<br/>16 key replicas for hot keys"]
  chk["checkout-svc<br/>saga orchestrator"]
  inv["inventory-svc<br/>strong: gate plus buckets"]
  orders["orders-svc<br/>16 clusters by user"]
  pay["Payment provider<br/>hosted page, webhooks"]
  kafka["Kafka orders.events<br/>96 partitions"]
  readm["Read models<br/>cooperative dashboard, search"]
  client --> cdn
  client --> gw --> bff --> l1 --> redis
  bff --> chk --> inv
  chk --> pay
  chk --> orders --> kafka --> readm
```

And the retry rule, drawn as the life of one slow call after Phase B:

```mermaid
sequenceDiagram
  participant C as App client
  participant G as Gateway
  participant B as BFF
  participant K as catalog-svc
  participant R as Redis shard
  C->>G: GET product, deadline now plus 2000 ms
  G->>B: forward with x-deadline-ms
  B->>K: call, no retry, breaker closed
  K->>K: L1 hit for hot key, no Redis call
  K->>R: GET product key, 50 ms budget
  R-->>K: slow, timeout
  K-->>B: 503
  B-->>G: 503, no retry here
  G-->>C: 503 with Retry-After
  Note over C: budget allows one retry, random sleep 0 to 400 ms
  C->>G: retry, same deadline
  G->>B: forward
  B->>K: call
  K-->>C: 200 via BFF and gateway
```

**Results.** On Saturday 15 January 2028 the team replayed the Bazaar at **2×**: 620,000 gateway RPS, **300 ms** of latency injected on shard 7, and the hot key read 360,000 times a second.

- The L1 absorbed **99.3%** of hot-key reads.
- Retry amplification at shard 7: **1.08×**.
- Checkout success **99.2%**; checkout p99 **640 ms**.
- Outbox to Kafka, end-to-end lag p99 **1.4 s**.
- Order shards, max CPU **38%**.

"One point oh eight," Bhavani says. "That's a number I can take home to my mother."

## 6 · Wait, why this? Rapid-fire questions

### Q1. "Why retry only at the edge? Retrying close to the failure is faster." (Bhavani)

**Reasoning and trade-offs:** Faster for one request, catastrophic for the system. Retries multiply across layers: three layers of three tries is 27 calls at the bottom, and the Builders' Library shows five layers giving 243×. Google's SRE book says to retry only at the layer immediately above the one that is rejecting, to avoid a combinatorial explosion. The layer nearest the user also knows the real deadline, whether the user has gone, and whether the budget is spent. **Retrying close in wins** for a single hop with a strict budget and an idempotent call, such as one hedged read at p95: the one exception Haat allows.

### Q2. "Why shard carts and orders by user, not by cooperative or by product?" (Ajay)

**Reasoning and trade-offs:** Pick the shard key from the queries you must make fast. Carts and orders are per user, so most queries touch one shard. Sharding by product would make the Golden Runner a hot shard on its own: the hot-key problem moved into Postgres. Sharding by cooperative skews too: Kanchana's cooperative alone is 4% of orders, and the top 10 are 31%. The cost of the user key is that "per cooperative" and "per product" views become read models. **Sharding by cooperative wins** for the cooperative dashboard, which is why that view is a Kafka-fed read model with its own key.

### Q3. "Debezium can already tail the orders table. Why an outbox?" (Prabhu, devil's advocate)

**Reasoning and trade-offs:** Tailing raw tables publishes your schema as an API: every column rename breaks consumers you've never met. An outbox publishes **deliberate domain events** in the same transaction as the change, so an event exists if and only if the change committed, and you choose the key, so per-order ordering holds. The cost is a table to prune and a little extra write volume. **Raw CDC wins** for replication and search indexing, where the consumer genuinely wants the row: that's why `catalog.cdc` still feeds OpenSearch.

### Q4. "Why orchestration, not choreography, for checkout?" (Janaki)

**Reasoning and trade-offs:** Checkout has a strict order, hard timeouts and compensations that run in reverse. In choreography the workflow exists only as the sum of four services' subscriptions, and "where is order X stuck?" means reading four sets of logs. An orchestrator keeps one state machine, one row per checkout, one scheduler for timeouts. The cost is a central service that must be highly available. **Choreography wins** for loose fan-out where order doesn't matter: the email, analytics and loyalty points that follow `OrderPaid`.

## 7 · The cliffhanger

**Tuesday 7 March 2028, 09:30.** The quarterly review. The Bazaar post-mortem hangs on the wall next to C1's, with a sticker of a cartoon Redis shard wearing a bandage. Bhavani shares a panel for the board pack. It's meant to show success. Ajay reads it twice.

```plaintext
Bazaar 2027 · by buyer region     share   checkout p95   payment-page abandonment
  India                           71%     410 ms         6%
  UK / EU                         12%     1,180 ms       14%
  US                              14%     1,460 ms       19%
  Gulf / Singapore                 3%     690 ms         9%
Single-region dependency          in-west (Mumbai): gateway, inventory, order shards
Region health, last quarter       in-west degraded 47 min (12 Feb 2028): 31% of checkouts failed
```

A US shopper waits more than three times as long as an Indian one, and abandons the payment page three times as often, because every checkout crosses an ocean to Mumbai and back. And one degraded region took a third of all checkouts with it for 47 minutes. Ajay writes on page 11: *one region = one blast radius. diaspora pays a 1 s tax.*

The door opens. Shyam holds up a laptop like a tray; on it, on video from a training ground, is Yuvan Malhotra.

"Utsav Global," Shyam says. "Friday 24 November. Four regions, every timezone. **A hundred million users.** And Yuvan's World Capsule: two hundred and fifty thousand pairs."

"And I want my mum in Leicester to get hers as fast as my cousin in Pune," Yuvan says.

Shyam reads from his phone. "The board has one condition. 'No single region can take us down.'"

Everyone does the same arithmetic: four regions, one stock number per pair, and the speed of light.

"Then we need inventory in every region," Prabhu says slowly, "and one truth about how many pairs exist. Those two sentences don't like each other."

**→ Next: [Chapter 5 · Two Leaders, One Warehouse](#sc-s1-c5)**

## The maths, step by step

**1. Gateway RPS.** 150,000 + 48,000 + 62,000 + 30,000 + 12,000 + 8,000 = **310,000/s**. Check: 150 + 48 = 198; + 62 = 260; + 30 = 290; + 12 = 302; + 8 = 310 thousand.

**2. Read/write.** Writes = 22,000 + 12,000 + 6,000 = 40,000/s. Reads = 310,000 − 40,000 = 270,000/s. 270,000 ÷ 40,000 = 6.75, about **7:1**.

**3. The hot key.** 150,000 + 12,000 + 18,000 = **180,000 GETs/s**. Against about 140,000 (illustrative): 180,000 ÷ 140,000 = **1.29**, so shard 7 is 29% over capacity before any retry.

**4. Worst case.** 3 × 3 × 3 = **27**. 180,000 × 27 = **4,860,000 GETs/s**. Compare 3^5 = 243 for five layers.

**5. Observed amplification.**
- Clients: 600,000 ÷ 310,000 = **1.94×**; retries 290,000.
- BFF to catalog: 780,000 ÷ 162,000 = **4.81×**; retries 618,000 = 309,000 + 309,000; share 618 ÷ 780 = **79%**.
- Catalog to shard 7: 2,000,000 ÷ 180,000 = **11.1×**; retries 1,820,000; share 1,820,000 ÷ 2,000,000 = **91%**.

**6. Why latency exploded.** Served about 140,000/s, offered 2,000,000/s: 140,000 ÷ 2,000,000 = **7%** served. When arrivals exceed service, Little's law (L = λW) has no steady state: the queue grows every second until timeouts cut it off.

**7. The L1.** 220 pods × 1 refresh/s = about **220 GETs/s**; 180,000 ÷ 220 = about **818×** fewer.

**8. Retry budget.** 10% × 310,000 = **31,000 retries/s** at most, against 290,000 observed. Client amplification at most (310,000 + 31,000) ÷ 310,000 = **1.1×**.

**9. Bandwidth.** CDN: 22,000 × 1.7 MB = 37.4 GB/s × 8 = **299.2 Gbit/s**. Origin: 310,000 × 5 KB = 1.55 GB/s × 8 = **12.4 Gbit/s**.

**10. Sharding.** 1,024 ÷ 16 = **64** logical shards per cluster. 6,500 orders/s ÷ 16 = about **406/s** per cluster. 760 GB ÷ 16 = **47.5 GB** per cluster at cut-over.

**11. Order IDs.** 1 + 41 + 10 + 12 = **64 bits**. 2^41 ms = 2,199,023,255,552 ms ÷ 31,557,600,000 ms per year = about **69.7 years**. 2^12 = **4,096** IDs per ms per logical shard.

**12. Kafka.** 2.1 TB/day ÷ 86,400 s = about **24.3 MB/s** (194 Mbit/s) before replication; × 3 replicas ÷ 9 brokers = about **8 MB/s** written per broker.

**13. Cost (illustrative).** $810,000 ÷ $540,000 = **1.5×** for the Bazaar month (illustrative), from pre-scaled capacity and CDN egress.

## In plain English

Picture the enquiry counter at Howrah during the Puja rush. One clerk holds the only platform chart for the Rajdhani. A passenger asks a junior clerk, who can't get an answer, so he asks the senior clerk three times; the senior clerk phones the station master three times for each; the passenger, hearing nothing, asks again three times. One question becomes 27 calls on the station master's only phone. The fix: pin a copy of the chart on the wall (the L1 and the CDN file), and let only the passenger ask again, after a random pause (one layer, with jitter).

Where it breaks: tired humans give up and naturally pause for different times. Software never tires, and without jitter it pauses for exactly as long as every other copy of itself. And a wall chart can be stale without anyone noticing, which is why checkout never takes its price from the cached copy.

## Edge cases and exceptions

- **One-layer retries don't make a slow dependency fast.** They stop it being multiplied. An over-capacity shard still needs less load.
- **Key replicas trade freshness for spread.** Briefly after a write, different copies disagree. Never charge money from them.
- **The L1 scales backend load with pod count.** 220 pods cost 220 GETs a second; 3,000 pods cost 3,000, and each holds its own copy.
- **A spent retry budget looks like errors, not latency.** That is correct, but on-call must tell "budget exhausted" from "service down".
- **Hedged requests can become their own storm** if the threshold is too low or the losing request isn't cancelled. Cap them at a few per cent.
- **User sharding makes cross-user queries expensive.** "Top sellers this hour" needs a read model; moving a logical shard still needs a careful copy and cut-over.
- **The outbox is at-least-once.** A consumer without an inbox applies a redelivered `OrderPaid` twice.
- **The consistency map is only as good as its enforcement.** A new service that writes stock from a side door breaks it silently. Keep that thought for Chapter 6.

## How to use this in an interview

Hot keys and retry storms appear in almost every flash-sale, feed or leaderboard interview, usually when the interviewer says "now one item is a thousand times more popular".

**Things to say:**

1. "One key maps to one shard, so more shards won't cool it. I'd cache it in-process with a short TTL and single-flight, and replicate it under suffixed keys if it must stay in Redis."
2. "Before adding retries, I multiply them. I'd retry at one layer, with full jitter, a 10% budget and a propagated deadline."
3. "I'd shard carts and orders by user and put the shard in the order ID, so routing needs no lookup."
4. "Events go out through a transactional outbox, keyed by order ID, and consumers dedupe."
5. "Here's my consistency map: stock and payments strong, carts read-your-writes, catalog and search eventual within seconds."

| Red flag | Strong answer |
|---|---|
| "Add retries at every layer for resilience." | "One layer, with jitter, a budget and a deadline. Inner layers fail fast; one hedged read is the only exception." |
| "Shard the cache" as the hot-key fix. | "One key lives in one slot. L1, key replicas or the CDN, plus an alert on shard CPU skew." |
| Strong and eventual consistency mixed with no map. | "Strong for stock and money, read-your-writes for carts, eventual within 5 s for browsing, and why for each." |

**Bar-raiser follow-up.** *"Your L1 has a 1 s TTL and the hot key has 16 replicas. At 10:30:00 the Golden Runner's price drops from $119 to $99 (illustrative). How do you guarantee nobody is charged the old price?"*

**Answer:** The cache is for display, never for charging. The cart line stores the `price_version` the shopper saw. At reserve, `checkout-svc` reads the authoritative price and version from `catalog-svc`'s primary, or from the reservation, which snapshots the price. If versions differ, checkout says "the price changed" and charges the current price. A stale display can show the old price for up to a second; it can never decide the charge.

## Mini-challenges

> **Mini-challenge:** A new release adds a fourth layer: the app, the gateway, the BFF and `catalog-svc` each try 3 times. What is the worst-case amplification at Redis? If only the edge client retries, with 3 tries, what is it? And with a 10% retry budget on top?

<details><summary>Answer</summary>

Four layers: 3 × 3 × 3 × 3 = 3^4 = **81×**. Every user action can become 81 GETs at the bottom. With retries only at the edge client, 3 tries, the worst case is **3×**, because no inner layer multiplies. With a 10% budget, retries can't exceed 10% of that client's requests, so amplification is at most 1 + 0.1 = **1.1×** while the budget holds. That's 81 down to 1.1 from a policy change, with no new hardware. The cost: a few genuinely transient errors now reach users instead of being retried away.

</details>

> **Mini-challenge:** The hot key is read 200,000 times a second across 300 `catalog-svc` pods. You add an L1 cache with a 1 s TTL and single-flight. About how many GETs a second reach Redis for that key, and what is the reduction? What if the fleet grows to 900 pods?

<details><summary>Answer</summary>

Each pod refreshes about once a second, and single-flight makes concurrent misses inside a pod share one call, so Redis sees about **300 GETs/s**. The reduction is 200,000 ÷ 300 = about **666×**. At 900 pods it's about 900 GETs/s, a reduction of about 222×, still far below a shard's ceiling of about 140,000 (illustrative). The lesson: an L1 makes backend load scale with pods, not traffic. Great when traffic is huge and pods are few; worth watching when the fleet gets very large.

</details>

> **Mini-challenge:** Clients sent 310,000 organic requests and 290,000 retries a second at 10:33:40. With a 10% per-client retry budget, what is the maximum retry rate, how many retries a second would the budget have refused, and what is the new client-side amplification?

<details><summary>Answer</summary>

Maximum retries = 0.10 × 310,000 = **31,000/s**. The budget would have refused 290,000 − 31,000 = **259,000 retries a second**; those users would have seen a fast "try again" instead of a spinner. Client amplification falls from 600,000 ÷ 310,000 = 1.94× to at most (310,000 + 31,000) ÷ 310,000 = **1.1×**. Fewer retries also let shard 7 recover sooner, so more first tries succeed, which lowers the retry rate again: a virtuous circle instead of a vicious one.

</details>

## Check your understanding

1. **Recall: why does Redis Cluster send every request for one key to the same master, however many shards you have?**

<details><summary>Answer</summary>

The key space is split into 16,384 hash slots, CRC16 of the key modulo 16,384. Each key belongs to exactly one slot, and each slot is served by exactly one master. Resharding moves whole slots but never splits a slot or a key, so 180,000 GETs a second for one key all land on one master, whose main thread serves them in sequence.

</details>

2. **Recall: what does Haat's Phase B retry policy combine, and which layer retries?**

<details><summary>Answer</summary>

Only the edge client retries. It uses full-jitter backoff, so clients don't retry in waves; a per-client budget of 10% of requests; and a propagated deadline, `x-deadline-ms`, so no layer starts work it can't finish. Internal hops don't retry, except one hedged read for idempotent calls, and each dependency has a circuit breaker.

</details>

3. **What happens if one service in the middle of the chain drops the `x-deadline-ms` header?**

<details><summary>Answer</summary>

Every service below it falls back to a default deadline from when it received the call, not the real remaining time. Inner services keep working on requests the client has already abandoned, wasting capacity exactly when it's scarce. Nothing breaks visibly; load is just shed less well. That's why the platform library propagates the header and a contract test fails any service that drops it.

</details>

4. **What happens if an outbox consumer has no inbox and Kafka redelivers `OrderPaid` after a restart?**

<details><summary>Answer</summary>

It processes the event twice: double loyalty points, two thank-you emails, an inflated sales counter. An outbox with Kafka is at-least-once, so duplicates are normal. The fix is an inbox: insert the event ID into a processed-events table in the same transaction as the side effect, and skip the event if the insert conflicts.

</details>

5. **Which would you choose for the featured widget on every page: Redis key replicas, an L1 cache, or a static file at the CDN? Why?**

<details><summary>Answer</summary>

The static CDN file, with an L1 behind it. The widget is identical for everyone and tolerates a few seconds of staleness, so the edge serves it at no cost to the origin. The L1 covers the server-side reads that remain. Key replicas suit many different hot keys that must stay in Redis and can't all go to the CDN.

</details>

6. **Which would you choose as the orders shard key: `user_id`, `cooperative_id` or `sku_id`? Why?**

<details><summary>Answer</summary>

`user_id`. Nearly every order query is per user, so each touches one shard, and users spread evenly. `sku_id` would make the Golden Runner one hot shard, repeating the hot-key problem in Postgres. `cooperative_id` skews: one cooperative is 4% of orders and the top 10 are 31%. Per-cooperative views become a read model.

</details>

7. **Quick calculation: in a four-layer stack, the outer three layers try 3 times each and the innermost tries once. What is the worst-case amplification?**

<details><summary>Answer</summary>

3 × 3 × 3 × 1 = **27×**. Removing retries from the innermost layer takes four layers from 81× to 27×. Removing them everywhere except the edge gives 3 × 1 × 1 × 1 = **3×**. It's the product across layers that kills you, so the fix is structural, not a smaller number at one layer.

</details>

8. **Quick calculation: with 41 bits of milliseconds, 10 bits of logical shard and 12 bits of sequence, how many order IDs a second can one logical shard mint, and how many logical shards are there?**

<details><summary>Answer</summary>

2^12 = 4,096 IDs per millisecond, so up to 4,096 × 1,000 = **4,096,000 a second** per logical shard. 2^10 = **1,024** logical shards. Haat's peak is 6,500 orders a second in total, so the ID space is nowhere near a limit; the 16 Postgres clusters behind it are.

</details>

## Key takeaways

- A hot key is a slot problem, not a capacity problem: cache it in-process, replicate it under other keys, or move it to the CDN.
- Retries multiply across layers. Do the product before an incident does: 3 × 3 × 3 = 27.
- Retry at one layer, with full jitter, a budget and a propagated deadline. Inner layers fail fast.
- Shard by the key your queries use. For carts and orders that's the user, and the shard can live in the order ID.
- Publish events through an outbox in the same transaction, keyed for per-entity order, and make consumers idempotent.
- Run multi-step checkout as an orchestrated saga with idempotent steps and compensations.
- Write the consistency map down: strong for stock and money, eventual for browsing, with a reason for each row.

## What next?

- **Next:** [Chapter 5 · Two Leaders, One Warehouse](#sc-s1-c5): four regions, a hundred million users, and a lease that outlives its leader.
- **Deep dive:**
  - [How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm)
  - [Saga orchestration](#dp-saga/h-pattern-orchestration)
  - [Reading Kafka lag the way that actually helps](#messaging-kafka/h-9-monitoring-lag-the-way-that-actually-helps)
  - [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key)
- **Challenge the team:**
  - Your retry budget is 10% per client and a real dependency outage lasts 90 seconds. What do users see, and is that better or worse than retrying?
  - If Haat had sharded orders by `sku_id`, which of this chapter's fixes would still be needed, and which would be useless?
- **Jump to season:** [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter
- https://sre.google/sre-book/handling-overload/
- https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/ (full jitter; check the post for exact results)
- https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/
- https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/latency/
- https://redis.io/docs/latest/develop/tools/cli/
- https://kafka.apache.org/intro
- https://microservices.io/patterns/data/transactional-outbox.html
- https://microservices.io/patterns/data/saga.html
- https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html
