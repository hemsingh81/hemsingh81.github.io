---
title: Haat · Ch 4 · Twenty-seven times
track: The Scale Chronicles
date: 2026-12-15
summary: Haat goes global for a Black Friday sale at 310,000 requests a second. One very popular cache key and three layers of retries overload one Redis server and break most checkouts for 22 minutes.
---

Haat has millions of users now, and its first Black Friday sale is starting. This chapter shows how one popular product and a helpful retry can bring a big system down.

## Learning objectives

After reading this page, you'll be able to:

- Explain why one popular cache key can overload one shard.
- Calculate how retries multiply across layers.
- Set up retries with random waits, deadlines and a budget.
- Choose a key for splitting carts and orders.
- Describe how an outbox and a saga keep steps in order.

## In short

Here's the whole chapter in brief. A **shard** is one part of a data store that holds its own share of the data.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Haat now has 11.5 million users. Its first Black Friday Bazaar opens at midnight in New York. Every page shows one featured product, the Golden Runner sneaker.

So every request reads the same Redis key (Redis is a very fast in-memory store). One key lives on one shard (one part of the Redis cluster). That shard runs out of CPU in 12 seconds.

That alone would only make the site slow. What made it an outage was that everyone tried to help. The app, the backend-for-frontend layer (a server that serves one kind of app) and the catalog service each retried three times.

They had no jitter (random wait) and no shared budget. Three layers of three tries can mean 27 calls for one user action. Shard 7 was asked for 2 million operations a second, but its limit is about 140,000. Checkout success fell to 22%, for 22 minutes.

**The fix:**

- Retry at one layer only, with jitter, deadlines and a budget.
- Keep very popular keys in the memory of each app process.
- Split carts and orders by user (sharding).
- Send events through an outbox into Kafka, and run checkout as a saga (steps that can each be undone).

| Scale card | Value |
|---|---|
| Users | 11.5M registered, 4.2M DAU (daily active users) on Bazaar day |
| Peak RPS (requests per second) | about 1.9M at the edge (CDN); 310,000 at the gateway, the front door (organic, meaning real first tries) |
| Data | orders 58M rows / 760 GB; Kafka 2.1 TB a day; OpenSearch 1.4 TB |
| Speed target | API p50 25 / p95 120 / p99 300 ms; checkout p99 800 ms |
| Monthly cost | about $540,000 (illustrative); Bazaar month about $810,000 (illustrative) |

> **Related tracks:** [Retries done right](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) · [Hot keys](#sd-caching/h-9-failure-mode-4-hot-keys) · [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) · [The outbox insight](#messaging-outbox/h-the-insight-make-it-one-write)

## Words you need

| Word | Simple meaning |
|---|---|
| Shard | One part of the data, on its own server |
| Hot key | One key that very many requests ask for |
| Retry | Try the same call again after it fails |
| Jitter | A random wait, so clients do not retry together |
| Backoff | Waiting before trying again |
| Retry budget | A limit on how many retries are allowed |
| Deadline | The time after which the answer is useless |
| Timeout | How long you wait before giving up |
| L1 cache | A small cache in the app's own memory |
| Outbox | A table where events are saved with the data change |
| Kafka partition | One ordered lane of messages |
| Consumer lag | How many messages are still waiting to be read |
| Saga | A list of steps, each with a way to undo it |
| Idempotent | Safe to repeat without doing it twice |
| Eventual consistency | Copies become the same after a short time |

## Previously on Haat

First, a short recap of the Diwali sale.

The Diwali "Mahotsav" sale broke Haat for 14 minutes:

- A midnight cache delete (`DEL`) started a stampede (everyone asking the database at once).
- New pods used up all the database connections (`max_connections`).
- One stock row made every diya checkout wait in line.

Nobody was oversold. The fix was PgBouncer (shares database connections) and single-flight rebuilds (only one request rebuilds). It added a Redis gate in front of 16 stock buckets and a waiting room. It also split four services from the one big app (monolith).

Then, on 8 March 2027, Ajay shared a panel in the team channel. One Redis shard of six was at 91% CPU, serving 151,000 operations a second. One key caused it: `prod:v5:120077`, the Golden Runner, "featured on every page".

Shyam did not see the panel. He was busy announcing that Haat was going global. A Black Friday Bazaar would open at midnight in New York, with a target of 10 million users.

## 1 · The scene and the scale numbers

It's the morning of the sale. These numbers are far bigger than in earlier chapters.

**Friday 26 November 2027, 10:15 IST. Haat's Bengaluru office, fourth floor.**

The floor is very quiet, like a railway platform five minutes before a big train arrives. Bhavani Menon, now the SRE (site reliability) lead, has built a wall of 14 panels on the big screen.

A laptop beside her shows a video call with the new on-call engineer in the US. He is making tea in New Jersey at a quarter to midnight.

At 10:30 IST it will be 05:00 UTC and **exactly midnight in New York**. Then the Bazaar opens:

- 22,000 products from 140 cooperatives.
- The main item is **Yuvan Malhotra's "Golden Runner", Bazaar edition**: sku **120077**, 60,000 pairs.
- Price ₹8,999 in India and $119 abroad (illustrative).

Shyam wears a Haat hoodie over a shirt and tie, because he joins a creators' livestream at 10:45. "Sixty thousand pairs. Ten million people. Midnight in New York."

"Eleven and a half million," Janaki says, without looking up. "Registered. We expect four point two today."

Ajay Nair, now a mid-level developer, is reading page 10 of his notebook, *Things That Will Bite Us*. Prabhu told him to start it in March. It says: *featured widget → one key → one shard*. Under it, in different ink: *cluster doubled to 12 shards in June. Fixed?* The question mark is very small.

Prabhu Rao drinks water. He has stopped drinking coffee on sale days. "Waiting room, buckets, a gate, sixty load tests," he says. "We have never tested what happens when everyone is polite at the same time."

| Metric | Value |
|---|---|
| Registered users | **11.5M** (India 78%, Indians living abroad 22%) |
| DAU | normal about 900,000; Bazaar day **4.2M** |
| Most shoppers at the same time | **1.6M** |
| Edge RPS | about **1.9M**, including files |
| Gateway RPS (real first tries, before retries) | **310,000** = catalog/product 150,000 + search 48,000 + cart 62,000 (reads 40,000, writes 22,000) + stock availability 30,000 + reserve/checkout 12,000 + payments, webhooks (messages from the payment company) and order status 8,000 |
| Orders saved, peak | **6,500/s** |
| Read/write ratio | writes about 40,000/s (cart 22,000 + reserve 12,000 + order and payment writes about 6,000); reads about 270,000/s; so about **7:1** |
| Hot key | `prod:v7:120077`: **180,000 GETs/s** (reads) = 150,000 from catalog requests + 12,000 checkout price checks + 18,000 cart page views |
| Redis shard limit | about **140,000 GETs/s** per shard on Haat's server size. This is Haat's own test result (illustrative); measure your own |
| Data | orders 58M rows / 760 GB in one core Postgres cluster; carts in the same cluster; Kafka 2.1 TB a day; OpenSearch 1.4 TB |
| Payloads (data sent) | product JSON 11 KB; featured widget 3 KB; cart 2 KB |
| Bandwidth (network traffic) | CDN: 22,000 full page loads/s × 1.7 MB = 37.4 GB/s ≈ **300 Gbit/s** (about 310 with API traffic). Origin (Haat's servers): 310,000 × about 5 KB ≈ 1.55 GB/s ≈ **12 Gbit/s** |
| Speed target (SLO) | API p50 25 / p95 120 / p99 300 ms. Checkout p99 800 ms |
| Uptime target (SLO) | checkout 99.95%, browse 99.9% |
| Team | 85 engineers in 11 teams; 14 people take turns on call |
| Monthly cost | about $540,000 (illustrative); Bazaar month about $810,000 (illustrative) |

**The business goal.** Show that Haat can sell to Indians living abroad at their own midnight. Two buyers from US department stores are watching. They will decide whether to sell cooperative goods in 40 stores.

**The coming rush.** At 10:15 the waiting room for sku 120077 already has 380,000 people. They all see the same featured widget on every page they visit while they wait.

## 2 · The architecture before it breaks

Haat is now many services. Follow one product page as it moves through them.

The old monolith now handles only accounts, orders, carts, the admin and the cooperative portal. Every busy part has its own service.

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

**What happens for one product page view, step by step:**

1. The app calls `GET /v2/products/{id}`. If there is no answer in 2 s, or a 5xx (server error), it waits exactly 1 s and tries again. Up to 3 tries.
2. The gateway sends it to `bff-mobile` (the backend for the phone app). That calls `catalog-svc`, `cart-svc` and `inventory-svc`.
3. `bff-mobile` gives `catalog-svc` 250 ms. Then it waits 50 ms and tries again, up to 3 tries. Ajay added this in August. A busy neighbour server had made `catalog-svc` lose about 0.2% of calls for a week.
4. `catalog-svc` reads the product from Redis. It **also reads the featured widget**, `prod:v7:120077`, because the designers want the Golden Runner on every page. Each Redis read gets 50 ms and up to 3 tries, with no wait between them.
5. If the data is not in the cache, `catalog-svc` rebuilds it from the catalog Postgres, using the single-flight lock from Chapter 3.
6. Every product, listing and home page request reads the hot key once.

**The retry settings, as each team chose them:**

| Layer | Attempts | Timeout | Backoff | Set by |
|---|---|---|---|---|
| Mobile app and web client → gateway | 3 | 2 s | fixed 1 s, **no jitter** | the app team, in 2026 |
| `bff-mobile` / `bff-web` → `catalog-svc` | 3 | 250 ms | 50 ms | Ajay, August 2027 |
| `catalog-svc` → Redis | 3 | 50 ms | none | the catalog team, from a library default |

Each row was a good choice on its own. Nobody was responsible for all three rows multiplied together: **3 × 3 × 3 = 27 tries** in the worst case for one user action.

Amazon's Builders' Library (engineering articles) shows the same maths for five layers with three tries each. That is 3^5 = 243 times the load on the database at the bottom.

Ajay's August code was clean, tested and well meant:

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

One layer down, the catalog team's Redis client used the library default of 2 retries. Read the two together and the problem is clear. But they were in two code bases, owned by two teams, eight months apart.

**Why doubling the shards in June did not help.**

- Redis Cluster splits keys into 16,384 hash slots (numbered boxes): `HASH_SLOT = CRC16(key) mod 16384`.
- Every key is in exactly one slot, on one main server (master).
- Going from 6 to 12 shards moved slots around. It cannot split one key.
- The cache version changed twice that summer, so the hot key is now `prod:v7:120077`.
- It is in slot 13,843, which moved to shard 7. The heat only moved to a new home.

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

The sale starts and checkouts begin to fail. Look for the part that each team played.

A war room is the emergency meeting where the team solves a live problem.

### The mistake

The system allowed three teams to each add "a few retries to be safe". There was no jitter, no shared budget and no owner of the full plan.

On a normal day, retries hide a lost message. But when something is slow *because it has too much load*, every retry adds more load.

The trigger looked harmless: show the main product on every page. That sent the whole site to one key, one slot, one shard. Then:

1. Redis handles requests one at a time on one main thread. When that shard's CPU is full, every client waits.
2. Its p99 (slowest 1%) went from 0.3 ms to 120 ms. That is more than `catalog-svc`'s 50 ms timeout.
3. So `catalog-svc` retried. This went past the BFF's 250 ms deadline.
4. So the BFF retried. This went past the app's 2 s timeout.
5. So 1.6 million phones retried, exactly 1 s later, all together.

Nobody was careless. Ajay's August retry fixed a real problem. The Redis client used a library default. The app's retry came from a style guide. Each choice made sense on its own, and that is the point.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 10:25:00 | All checks before the sale are green. The waiting room for sku 120077 is ready, with 410,000 people. Bhavani pours her fourth cup of filter coffee. |
| 10:30:00 | The Bazaar opens. It is midnight in New York. The waiting room lets 1,000 users a second through to the Golden Runner. |
| 10:30:12 | Redis shard 7 CPU reaches **100%**. GET p99 on shard 7 goes from 0.3 ms to **120 ms**. The other 11 shards are at about 25%. |
| 10:30:40 | `catalog-svc` calls start missing the BFF's 250 ms deadline. Retries begin at every layer. |
| 10:31:30 | Gateway RPS rises from 310,000 to **450,000**. The waiting room still lets in 1,000/s. |
| 10:31:50 | The Kafka `search-indexer` is more than **1M** messages behind (lag). (This is where a false clue starts.) |
| 10:32:10 | PagerDuty (the alert tool) fires `CheckoutSuccessRate < 90%`, burn rate 36x, SEV-1 (most serious). |
| 10:33:00 | `@nyc_sneaks`: "midnight drop and haat.shop is a spinner. a very ethnic, very handmade spinner" |
| 10:33:40 | Gateway at **600,000 RPS**. Error rate **41%**. Checkout success **22%**. Shard 7 is asked for **2.0M ops/s**. |
| 10:34:00 | **Shyam, in the channel:** US creators are showing the error page on their livestreams. |
| 10:36:00 | Bhavani takes charge as incident leader. Ajay posts the Kafka lag graph. |
| 10:41:00 | Prabhu posts a chart of tries by `x-attempt` for each layer. The idea: retries are the problem. |
| 10:44:00 | App retries set to 1 with a remote setting. |
| 10:45:00 | BFF retries switched off with the flag (on/off setting) `bff.retry.catalog=0`. |
| 10:47:00 | A cache inside each `catalog-svc` process (L1) goes live for keys marked hot. |
| 10:49:00 | The featured widget is now a fixed file, `featured.json`, served by the CDN with `max-age=5`. |
| 10:52:00 | Checkout success **98.7%**. The partial outage (brownout) is over after 22 minutes. |
| 11:20:00 | Kafka `search-indexer` lag is back to zero. |
| 12:00:00 | 41,000 abandoned holds have ended automatically. Chapter 1's reservation design still works. |

A "burn rate" alert means errors are using up the allowed error budget very fast.

### The war room

```plaintext
#incident-bazaar-2027 (created 10:32)

[TRIGGERED] CheckoutSuccessRate < 90% · burn rate 36x (5m/1h) · SEV-1
Service: checkout-svc · Urgency: high · 10:32:10 IST · Assigned: bhavani.menon
Runbook: rb/checkout-success · Dashboards: bazaar-wall

bhavani.menon   10:32  I see it. checkout success 61% and falling. gateway 470k rps.
                       nobody release anything
ajay.nair       10:33  redis shard-7 cpu 100%, the other eleven are at 25. it's the featured key
                       isn't it. page 10 of the notebook
bhavani.menon   10:33  noted. keep that idea, show me a graph, not a page number
prabhu.rao      10:33  Rule one: no theories without a graph.
shyam.k         10:34  US creators are showing our error page live. At midnight. Their time.
                       Fix it or I'll go on camera to say sorry in my pyjamas.
janaki.iyer     10:34  you're already wearing a tie under a hoodie. please don't add pyjamas
bhavani.menon   10:35  shyam, I need this channel for the people fixing it. updates every 5 min
                       in #bazaar-status. you'll get the first one at 10:40
bhavani.menon   10:36  I'm IC (incident commander). prabhu = ops lead, janaki = updates + catalog,
                       ajay = data. coffee #5. go
ajay.nair       10:37  posting this too: kafka search-indexer lag 1.9M and growing 40k/s.
                       could orders be stuck behind it?
bhavani.menon   10:38  checking. that's my own dashboard so I may not be neutral
janaki.iyer     10:40  web and app v8.3 error rates are the same as app v8.4. not the release
ajay.nair       10:41  "We built a machine that turns one slow key into twenty-seven slow keys."
bhavani.menon   10:41  twenty-seven is still a small number. ask me how redis shard 7 is feeling
prabhu.rao      10:41  x-attempt chart, bff -> catalog, last 60 s:
                         attempt 1   162k/s
                         attempt 2   309k/s
                         attempt 3   309k/s
                       79% of calls to catalog are retries. we are politely attacking ourselves (DDoS)
bhavani.menon   10:42  plan: (1) app retries to 1 with the remote setting, (2) bff retries off,
                       (3) L1 cache on catalog for the hot key, (4) featured widget as a file
                       at the CDN. in that order. any objections? 30 seconds
janaki.iyer     10:42  none. app team is on it, the remote setting takes about 90 s to arrive
ajay.nair       10:43  bff flag is bff.retry.catalog. I wrote it, I'll switch it
bhavani.menon   10:44  do it
```

## 4 · Live debugging

The team asks one clear question at each step. Their first question is whether the users are new or repeating.

### Step 1 · Is this new users or the same users asking again? (Bhavani)

In any sudden rise, ask this first: are there more people, or are they behaving differently?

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

- Active sessions (users online) and people let in are flat.
- Requests per session almost doubled.

"Same people, more requests," Bhavani says. "Either they are all pressing refresh, or something is pressing it for them."

### Step 2 · What is shard 7 doing? (Ajay)

The cache uses the rule `maxmemory-policy allkeys-lfu` (remove the least used keys first). So the command line tool that finds hot keys works. It only works with an LFU (least frequently used) rule.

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

- 255 is the highest value the LFU counter can reach. The next key is used much less.
- The shard serves about 140,000 GETs a second, and no more. That is its limit on this server size.
- Clients *ask for* 2 million.
- The other 1.86 million wait in client queues, give up at 50 ms, and come back.

Then the check that every Redis investigation should include:

```bash
$ redis-cli -h shard-7.cache.haat.internal SLOWLOG GET 10
(empty array)

$ redis-cli -h shard-7.cache.haat.internal --latency
min: 0, max: 214, avg: 61.42 (1830 samples)
```

- The slow log is **empty**. No command is slow.
- Each GET takes about 0.6 µs (millionths of a second) of server time.
- The shard is not stuck. It is only being asked the same question two million times a second, one at a time.

> **Wait, why this?** *"The fix is obvious, isn't it? Add more Redis shards. We have a 12-shard cluster, make it 24."* — Ajay
>
> **Reasoning and trade-offs:** The team did exactly that in June. That is why the key moved from shard 4 to shard 7 instead of cooling down.
> - **One key, one slot, one master.** Redis Cluster puts every key in one of 16,384 slots using CRC16 (a number made from the key). Each slot is on exactly one master. Moving slots between masters never splits a key. So no number of shards splits a key.
> - **Read replicas (read-only copies) only help partly.** Reading from replicas spreads one key over the master and its copies. But cluster clients do not do this by default, and a replica can be a little behind. Two servers (shard 7's master and its one replica) still cannot do 2 million GETs a second.
> - **The real fixes are elsewhere.** Stop asking (an L1 cache in each process). Ask for different keys (copies of the key with different endings). Or stop asking Redis at all (a fixed file at the CDN). And stop retries from multiplying the requests.
> - **When more shards win:** when the load is spread over many keys and all shards are equally busy. Then 24 shards really are twice 12. The sign to look for: if one shard is at 100% and the middle one is at 25%, you have a key problem, not a capacity problem.

### Step 3 · Where are the extra calls coming from? (Prabhu)

Every call between services has an `x-attempt` header (which try this is). Prabhu groups the last minute of BFF-to-catalog calls by it:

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

- 780,000 calls a second reach `catalog-svc`.
- Only 162,000 are first tries.
- **618,000 a second, 79%, are retries.**

The edge (CDN) logs show how they arrive over time:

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

The numbers form steps: groups of retries, one second apart, because every client waits *exactly* 1 s. "No jitter," Prabhu says. "1.6 million phones are a marching band."

### Step 4 · Why is one key on every request? (Janaki)

The featured widget is not kept in the app's memory. Every request reads it from Redis.

```go
// catalog-svc/internal/http/product.go
func (h *Handler) Product(w http.ResponseWriter, r *http.Request) {
    p, err := h.cache.GetProduct(r.Context(), productID(r))
    ...
    featured, _ := h.cache.Get(r.Context(), "prod:v7:"+h.cfg.FeaturedSKU) // every request
    render(w, p, featured)
}
```

- 150,000 catalog requests a second read it once each.
- Checkout checks the Golden Runner's price again for every cart that has it: 12,000 a second.
- Cart pages show it as a small tile: 18,000 a second.
- Total: **180,000 GETs a second for one key**, before any retry.

So shard 7 was overloaded at 10:30:00 because of the design. The retries turned "slow" into "down".

### Red herring: Kafka consumer lag

A red herring is a false clue. This graph is from Bhavani's own dashboard, and she says so:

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

Ajay asks a fair question: "Could orders be stuck behind it?" Bhavani checks three things.

1. **Is Kafka part of checkout?** Checkout traces (records of each request's path) for 10:33 have **0 Kafka spans** (steps). No request waits for Kafka.
2. **Is Kafka unhealthy?** The sender's p99 is a steady **9 ms**. Broker (Kafka server) CPU 31%. Partitions missing copies: 0.
3. **Why is the reader slow?** The indexer's logs are full of 429 ("too many requests") errors from OpenSearch bulk calls. The *search* path is also retrying, app × BFF × `search-svc`, and the search thread pools are full.

```plaintext
search-indexer-7f9c  10:31:48  bulk POST /_bulk 500 docs  -> 429 es_rejected_execution_exception
search-indexer-7f9c  10:31:48  backing off 2 s (attempt 3 of 10)
```

The lag is a **symptom** of the same flood, one level lower. Each partition is read by one consumer in the group, so a slow consumer means lag on its partitions. It clears once OpenSearch stops refusing: zero by 11:20. **Not the cause.**

### Red herring: "Roll back this morning's app release" (Shyam)

App v8.4 was released at 08:00. "It's the release," Shyam says. "Roll it back." Janaki splits the error rate by client type:

```plaintext
error rate 10:35-10:36   web     app v8.3   app v8.4
gateway 5xx + timeout    41.2%   40.8%      41.1%
```

The same everywhere. **Not the cause.**

### The root cause

Prabhu shows the proof as a table, in calls per second at 10:33:40.

| Layer | Organic | Retries | Total offered | × organic |
|---|---|---|---|---|
| Clients → gateway | 310,000 | 290,000 | **600,000** | 1.9× |
| BFF → `catalog-svc` | 162,000 | 618,000 | **780,000** | 4.8× |
| `catalog-svc` → Redis shard 7 | 180,000 | 1,820,000 | **2,000,000** | 11.1× |
| Worst case possible at shard 7 | 180,000 × 27 | | **4,860,000** | 27× |

- Shard 7 was **already over its limit before any retry**: 180,000 GETs a second against about 140,000.
- Retries were **1,820,000 of shard 7's 2,000,000 requested GETs: 91%**.
- It is 11.1 times, not 27 times, because some tries worked early and some clients gave up.

**Other causes that helped:**

- a hot key on every request, with no cache in the app process;
- retries at three layers;
- a fixed wait that made 1.6 million clients retry together;
- no retry budget;
- deadlines not passed along, so inner layers kept working on requests already given up.

"We didn't just have a hot key," Prabhu says. "We had a hot key and an echo chamber."

## 5 · The two-phase fix

Phase A stops requests from multiplying. Phase B plans retries and data for the whole system.

> [!IMPORTANT]
> Retry at one layer only. Three layers with three tries each can make 27 calls.

### Phase A · Stop the bleeding

Phase A means quick actions to stop the damage. Bhavani's rule: **first stop the multiplying, then reduce the load**. Turning off retries is a setting change that works in seconds. Neither step needs new machines.

| Time | Action | New problem it creates |
|---|---|---|
| 10:44 | App retries set to 1 (no retry) with a remote setting | Short errors now reach users: about 0.4% more visible errors. |
| 10:45 | BFF retries off with `bff.retry.catalog=0` | The same, for short internal errors. |
| 10:47 | L1 cache in each `catalog-svc` process for keys marked `hot`, TTL (lifetime) 1 s. With 220 pods (app copies), that is about 220 GETs a second to Redis for the featured key, instead of 180,000. | A price change can take up to 1 s to show. Stock labels can be up to 1 s old. |
| 10:49 | The featured widget is served as a fixed `featured.json` from the CDN with `Cache-Control: public, max-age=5` | Up to 5 s old. A special case built into the release process, which nobody likes. |
| 11:10 | Recommendations turned off for one hour. The BFF stops calling them. They are marked SHEDDABLE (can be dropped), like Google SRE's levels of importance. | Slightly fewer sales. The "you might like" row is empty for an hour. |
| 12:00 | 41,000 abandoned holds end through Chapter 1's jobs; gates rebuilt from the Postgres buckets | None: the old system works as designed. |

The 10:47 hotfix (urgent fix), reviewed in the channel in four minutes:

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

- The `singleflight` group lets 500 goroutines (light Go threads) that miss at once share **one** Redis call. This is Chapter 3's idea, inside one process.
- If loading fails, it returns the old copy. So the worst case is "a bit old", not "error".

At 10:52 checkout success is 98.7%. Bhavani sits down. "Coffee number nine. Nobody tell my heart doctor."

### Phase B · The permanent fix

Phase B ran from December 2027 to March 2028. The design goals:

1. **Retries are planned for the whole system, in one place.** By design, no call path can multiply load more than 2 times.
2. **No key may use more than 25% of one shard's limit.** Hot keys are handled by design, not by heroes.
3. **The core database is no longer one machine.** Carts and orders are sharded by user.
4. **Services learn about orders from events, not shared tables.**
5. **Checkout is one flow with clear states and undo steps.**
6. **Every piece of data has a written consistency level** (how fresh it must be).

#### 1. Retry policy: one layer, jitter, budget, deadline

The rule is on a card above Bhavani's desk: **retry only in the user's app or browser, with full jitter, within a 10% budget, never after the deadline.**

- **User's app (edge client).** Up to 3 tries. Before each, wait a random time between zero and a limit that doubles each time (exponential). The AWS Architecture blog's "Exponential Backoff and Jitter" compares this "full jitter" method with others; check it for exact results.
- **Retry budget.** Retry only while retries are under 10% of requests. This is the per-client budget in Google's SRE book.
- **Calls between services do not retry.** One exception is a safe-to-repeat read. It may send one **hedged** request (a second copy to another replica) when the first is slower than p95.
- **Passing the deadline along.** The gateway adds an exact time, `x-deadline-ms`. Every service refuses to start work it cannot finish in time.
- **Circuit breakers** for each dependency (stop calling a service that is failing), and a local **token bucket** (a small allowance) for retries.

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

Ajay deletes the BFF's August retry code himself, in a pull request named "remove my retry (sorry, shard 7)".

#### 2. Hot keys, handled by design

- **L1 cache in each process** for the top 100 keys by use (LFU), TTL 1 s, with single-flight.
- **Key copies.** A hot key is written to 16 copies, `prod:v7:120077:r0` to `:r15`. The different ending changes the CRC16, so the copies go to different slots across most of the 12 shards. For example, r0 is in 9,860, r1 in 13,989 and r2 in 1,734. Readers pick a copy at random. Writers update all 16.
- **A fixed featured JSON file at the CDN** for the key that is on every page.
- **An alert** when any shard is above 60% CPU while the middle shard is below 30%. This pattern shows a key problem, not a capacity problem.

```go
func (c *Cache) GetHot(ctx context.Context, key string) ([]byte, error) {
    r := rand.Intn(16)
    return c.l1.Get(ctx, key, func(ctx context.Context) ([]byte, error) {
        return c.rdb.Get(ctx, fmt.Sprintf("%s:r%d", key, r)).Bytes()
    })
}
```

The cost: 16 writes for each update. For a moment after a write, readers of different copies see different versions. That is fine for a description, but not for a price. So checkout never takes the price from the cache.

#### 3. Sharding carts and orders by user

The core database server (64 vCPU) was writing 22,000 cart changes and 6,500 orders a second. The orders table had 58 million rows and 760 GB, growing 9% a month. There was no bigger machine to buy.

The team chose the **user** as the shard key (the value that decides the shard), because carts and orders are read and written per user.

```sql
-- logical shard: 1,024 slots, mapped onto 16 physical clusters (64 each)
--   logical_shard = murmur3_32(user_id) mod 1024
CREATE TABLE shard_map (
  logical_shard smallint PRIMARY KEY CHECK (logical_shard BETWEEN 0 AND 1023),
  cluster       text     NOT NULL,           -- 'orders-01' .. 'orders-16'
  state         text     NOT NULL DEFAULT 'active'   -- 'active' | 'moving' | 'readonly'
);
```

Why 1,024 logical (virtual) shards on 16 clusters? Moving one logical shard is a small job you can practise. Moving all the users of a whole cluster is not.

**Order IDs carry their own shard.** An order ID is a 64-bit number in the Snowflake style (time, shard and counter packed into one number):

```text
  bit 63    62 .............. 22   21 ...... 12   11 .... 0
  +------+------------------------+-------------+----------+
  |  0   |  41 bits: ms since     |  10 bits:   | 12 bits: |
  | sign |  2026-01-01 epoch      |  logical    | sequence |
  |      |                        |  shard      |          |
  +------+------------------------+-------------+----------+
```

With any order ID, a service reads bits 12 to 21, looks up `shard_map`, and goes straight to the right place. One query does not fit this: "all orders for my cooperative". It becomes a **read model** (a separate copy made for reading), filled from Kafka, a few seconds behind.

#### 4. The transactional outbox and Kafka

Three services used to check the core database again and again for new orders (polling). With 16 clusters this no longer works. Each cluster gets an outbox table. The order change and its event are saved in **one transaction**:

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

- Debezium's **Outbox Event Router** (a tool) turns each row into a Kafka message.
- By default it sends by `aggregatetype` to `outbox.event.order`, and uses `aggregateid` as the key.
- Haat sends them all to `orders.events` (main idea only; check the current Debezium docs), with **96 partitions**.
- The key is the order ID. So all events of one order go to one partition and are read in the order written.
- Kafka stops the sender from writing duplicates by default since version 3.0 (idempotent producer).
- Readers keep an **inbox**: a list of event IDs already handled. This is Chapter 1's `processed_events`, twenty months older.

#### 5. The checkout saga, orchestrated

Checkout touches three places:

- `inventory-svc` to reserve;
- the payment provider to charge;
- `orders-svc` on the user's shard to confirm.

No single database transaction covers all three. So `checkout-svc` runs a **saga**: a series of local transactions, each with an undo step (compensation). "Orchestrated" means one service manages the steps.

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

- Every step has an idempotency key made from the saga ID. For example, one large provider says the client makes the key, and a retry returns the first result.
- Undo steps: `release(saga_id)` and `refund(idempotency_key = saga_id + ":refund")`.
- Saga state is one row per checkout. So "where is this order stuck?" is one query.

#### 6. The consistency map

Janaki drew this on the whiteboard and would not let anyone rub it out. It is now page one of every design review.

"Strong" means everyone sees the latest value. "Eventual" means copies catch up after a short time.

| Data | Consistency | Why |
|---|---|---|
| Inventory (stock, holds) | **strong**: Postgres buckets plus the Redis gate | a wrong answer costs a refund and trust |
| Cart | read-your-writes per user (you see your own changes), on the user's shard main database | a shopper must see the item they just added |
| Orders (state) | strong on the user's shard | money |
| Order history page | eventual, at most 2 s. For 30 s after checkout, read from the main database (Chapter 2's rule) | Chapter 2 taught them what happens otherwise |
| Catalog and search | **eventual**, at most 5 s | an old description only costs a click |
| Cooperative dashboard | eventual, Kafka read model | used for reports, not decisions |

> **Wait, why this?** *"Why can search be five seconds behind but stock can't be one? Customers see both."* — Shyam
>
> **Reasoning and trade-offs:** The cost of being wrong is very different, and so is the cost of being right.
> - **Cost of an old answer.** A 5 s old search result shows a product that just sold out: one annoyed click. A 1 s old stock decision sells a pair that does not exist: a refund, an apology, and a cooperative short of four months of weaving. Ask Kanchana about the first 63.
> - **Cost of being right.** Strong consistency needs one writer and coordination. This adds delay and limits speed. That is why the hot SKU needs 16 buckets and a gate. Paying that for search results gives nothing.
> - **Operations.** Eventual data can be rebuilt from the change log. Strong data needs careful switching to a backup when something fails.
> - **When strong everywhere wins:** a small system with one database, where it costs nothing. That was Haat in Chapter 1.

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

The retry rule, shown as one slow call after Phase B:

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

**Results.** On Saturday 15 January 2028 the team replayed the Bazaar at **2×** the load. That was 620,000 gateway RPS, with **300 ms** of extra delay added on shard 7. The hot key was read 360,000 times a second.

- The L1 cache answered **99.3%** of hot-key reads.
- Retry multiplication at shard 7: **1.08×**.
- Checkout success **99.2%**; checkout p99 **640 ms**.
- Outbox to Kafka, full delay p99 **1.4 s**.
- Order shards, highest CPU **38%**.

"One point oh eight," Bhavani says. "That is a number I can take home to my mother."

## 6 · Wait, why this? Rapid-fire questions

Team members argue against the chosen design. See whether the answers convince you.

### Q1. "Why retry only at the edge? Retrying close to the failure is faster." (Bhavani)

**Reasoning and trade-offs:** It is faster for one request, but very bad for the system.

- Retries multiply across layers. Three layers of three tries is 27 calls at the bottom. The Builders' Library shows five layers giving 243×.
- Google's SRE book says to retry only at the layer just above the one that is refusing, to stop this multiplying.
- The layer closest to the user also knows the real deadline, if the user has left, and if the budget is used up.

**Retrying close to the failure wins** for one single step with a strict budget and a safe-to-repeat call, such as one hedged read at p95. This is the one exception Haat allows.

### Q2. "Why shard carts and orders by user, not by cooperative or by product?" (Ajay)

**Reasoning and trade-offs:** Choose the shard key from the queries that must be fast.

- Carts and orders belong to users, so most queries touch one shard.
- Sharding by product would make the Golden Runner a hot shard by itself. The hot-key problem would move into Postgres.
- Sharding by cooperative is also uneven. Kanchana's cooperative alone has 4% of orders, and the top 10 have 31%.

The cost of the user key: views "per cooperative" and "per product" become read models. **Sharding by cooperative wins** for the cooperative dashboard. That is why that view is a read model filled from Kafka, with its own key.

### Q3. "Debezium can already tail the orders table. Why an outbox?" (Prabhu, devil's advocate)

Tailing means following every change as it happens. A devil's advocate argues the other side on purpose.

**Reasoning and trade-offs:** Following raw tables makes your table design public. Every column rename breaks readers you have never met. An outbox sends **events you chose on purpose**, in the same transaction as the change.

So an event exists only if the change was saved. You also choose the key, so events of one order stay in order. The cost is a table to clean up and a little extra writing.

**Reading raw table changes (CDC) wins** for copying data and search indexing, where the reader really wants the row. That is why `catalog.cdc` still feeds OpenSearch.

### Q4. "Why orchestration, not choreography, for checkout?" (Janaki)

In choreography, each service reacts to events on its own, with no manager.

**Reasoning and trade-offs:** Checkout has a strict order, hard time limits and undo steps that run in reverse. With choreography, the full flow exists only across four services' subscriptions. To answer "where is order X stuck?" you must read four sets of logs.

A manager (orchestrator) keeps one state per checkout, in one row, with one timer system for time limits. The cost is a central service that must almost never go down.

**Choreography wins** for side tasks where order does not matter: the email, analytics and loyalty points after `OrderPaid`.

## 7 · The cliffhanger

Months later, the review is on the wall. A new question appears.

**Tuesday 7 March 2028, 09:30.** The quarterly review. The Bazaar post-mortem (report on what went wrong) hangs on the wall next to Chapter 1's, with a sticker of a cartoon Redis shard wearing a bandage. Bhavani shares a panel for the board documents. It is meant to show success. Ajay reads it twice.

```plaintext
Bazaar 2027 · by buyer region     share   checkout p95   payment-page abandonment
  India                           71%     410 ms         6%
  UK / EU                         12%     1,180 ms       14%
  US                              14%     1,460 ms       19%
  Gulf / Singapore                 3%     690 ms         9%
Single-region dependency          in-west (Mumbai): gateway, inventory, order shards
Region health, last quarter       in-west degraded 47 min (12 Feb 2028): 31% of checkouts failed
```

- A US shopper waits more than three times as long as an Indian one.
- They leave the payment page three times as often, because every checkout crosses an ocean to Mumbai and back.
- One weak region took a third of all checkouts with it for 47 minutes.

Ajay writes on page 11: *one region = one blast radius* (everything breaks together). *diaspora pays a 1 s tax.*

The door opens. Shyam carries a laptop flat, like a tray. On it, on video from a training ground, is Yuvan Malhotra.

"Utsav Global," Shyam says. "Friday 24 November. Four regions, every timezone. **A hundred million users.** And Yuvan's World Capsule: two hundred and fifty thousand pairs."

"And I want my mum in Leicester to get hers as fast as my cousin in Pune," Yuvan says.

Shyam reads from his phone. "The board has one condition. 'No single region can take us down.'"

Everyone does the same maths in their head: four regions, one stock number per pair, and the speed of light.

"Then we need inventory in every region," Prabhu says slowly, "and one truth about how many pairs exist. Those two sentences don't like each other."

**→ Next: [Chapter 5 · Two Leaders, One Warehouse](#sc-s1-c5)**

## The maths, step by step

Here you see the retry, hot key and sharding numbers worked out.

**1. Gateway RPS.**

- 150,000 + 48,000 + 62,000 + 30,000 + 12,000 + 8,000 = **310,000/s**.
- Check in thousands: 150 + 48 = 198; + 62 = 260; + 30 = 290; + 12 = 302; + 8 = 310.

**2. Read/write.**

- Writes = 22,000 + 12,000 + 6,000 = 40,000/s.
- Reads = 310,000 − 40,000 = 270,000/s.
- 270,000 ÷ 40,000 = 6.75, about **7:1**.

**3. The hot key.**

- 150,000 + 12,000 + 18,000 = **180,000 GETs/s**.
- The limit is about 140,000 (illustrative).
- 180,000 ÷ 140,000 = **1.29**.
- So shard 7 is 29% over its limit before any retry.

**4. Worst case.**

- 3 × 3 × 3 = **27**.
- 180,000 × 27 = **4,860,000 GETs/s**.
- For five layers, 3^5 = 243.

**5. What really happened.**

- Clients: 600,000 ÷ 310,000 = **1.94×**; retries 290,000.
- BFF to catalog: 780,000 ÷ 162,000 = **4.81×**.
- Retries there: 618,000 = 309,000 + 309,000. Share 618 ÷ 780 = **79%**.
- Catalog to shard 7: 2,000,000 ÷ 180,000 = **11.1×**.
- Retries there: 1,820,000. Share 1,820,000 ÷ 2,000,000 = **91%**.

**6. Why the delay became so large.**

- Served about 140,000/s, asked for 2,000,000/s.
- 140,000 ÷ 2,000,000 = only **7%** served.
- When more arrives than can be served, the queue never becomes stable. Little's law (L = λW) no longer has a steady answer. The queue grows every second until timeouts cut it.

**7. The L1 cache.**

- 220 pods × 1 refresh/s = about **220 GETs/s**.
- 180,000 ÷ 220 = about **818×** fewer.

**8. Retry budget.**

- 10% × 310,000 = **31,000 retries/s** at most. We saw 290,000.
- Client multiplication at most (310,000 + 31,000) ÷ 310,000 = **1.1×**.

**9. Bandwidth.**

- CDN: 22,000 × 1.7 MB = 37.4 GB/s × 8 = **299.2 Gbit/s**.
- Origin: 310,000 × 5 KB = 1.55 GB/s × 8 = **12.4 Gbit/s**.

**10. Sharding.**

- 1,024 ÷ 16 = **64** logical shards per cluster.
- 6,500 orders/s ÷ 16 = about **406/s** per cluster.
- 760 GB ÷ 16 = **47.5 GB** per cluster at the switch.

**11. Order IDs.**

- 1 + 41 + 10 + 12 = **64 bits**.
- 2^41 ms = 2,199,023,255,552 ms.
- One year = 31,557,600,000 ms.
- Divide: about **69.7 years** of IDs.
- 2^12 = **4,096** IDs per ms per logical shard.

**12. Kafka.**

- 2.1 TB/day ÷ 86,400 s = about **24.3 MB/s** (194 Mbit/s) before copies.
- × 3 replicas (copies) ÷ 9 brokers = about **8 MB/s** written per broker.

**13. Cost (illustrative).** $810,000 ÷ $540,000 = **1.5×** for the Bazaar month (illustrative). The extra is for servers added in advance and CDN data.

## In plain English

The same failure is retold at a busy railway enquiry counter.

Think of the enquiry counter at Howrah station during the Puja rush.

- One clerk has the only platform chart for the Rajdhani train.
- A passenger asks a junior clerk. He does not know, so he asks the senior clerk three times.
- Each time, the senior clerk phones the station master three times.
- The passenger hears nothing, so he asks again, three times.

One question becomes 27 calls on the station master's only phone.

The fix:

- Put a copy of the chart on the wall (the L1 cache and the CDN file).
- Let only the passenger ask again, after a random wait (one layer, with jitter).

Where this example does not fit: tired people give up, and they naturally wait different times. Software never gets tired. Without jitter, every copy waits exactly the same time. Also, a wall chart can be old without anyone noticing. That is why checkout never takes its price from a cached copy.

## Edge cases and exceptions

These are the cases that need extra care, even after the fix.

- **Retrying at one layer does not make a slow service fast.** It only stops the load being multiplied. A shard over its limit still needs less load.
- **Key copies trade freshness for spread.** For a short time after a write, copies differ. Never charge money from them.
- **With an L1 cache, database load grows with the number of pods.** 220 pods make 220 GETs a second. 3,000 pods make 3,000, and each keeps its own copy.
- **A used-up retry budget looks like errors, not delay.** That is correct. But the on-call person must tell "budget used up" apart from "service down".
- **Hedged requests can become their own flood** if the time limit for them is too low, or the slower request is not cancelled. Keep them to a few per cent.
- **Sharding by user makes cross-user queries costly.** "Top sellers this hour" needs a read model. Moving a logical shard still needs a careful copy and switch.
- **The outbox delivers at least once.** A reader without an inbox applies a repeated `OrderPaid` twice.
- **The consistency map only works if it is followed.** A new service that writes stock in a hidden way breaks it without anyone knowing. Remember this for Chapter 6.

## How to use this in an interview

Use this section to practise talking about retries and sharding in an interview.

Hot keys and retry storms (floods of retries) appear in almost every flash-sale, feed or leaderboard interview. Usually the interviewer says "now one item is a thousand times more popular".

**Things to say:**

1. "One key lives on one shard, so more shards will not cool it. I would cache it in each app process with a short TTL and single-flight. If it must stay in Redis, I would make copies with different endings."
2. "Before adding retries, I multiply them. I retry at one layer only, with full jitter, a 10% budget and a deadline passed along."
3. "I would shard carts and orders by user and put the shard inside the order ID, so finding it needs no lookup."
4. "Events go out through a transactional outbox, keyed by order ID, and readers remove duplicates."
5. "Here is my consistency map: stock and payments strong, carts read-your-writes, catalog and search eventual within seconds."

| Red flag | Strong answer |
|---|---|
| "Add retries at every layer for resilience." | "One layer, with jitter, a budget and a deadline. Inner layers fail fast. One hedged read is the only exception." |
| "Shard the cache" as the hot-key fix. | "One key lives in one slot. L1 cache, key copies or the CDN, plus an alert when one shard's CPU is much higher than the rest." |
| Strong and eventual consistency mixed with no map. | "Strong for stock and money, read-your-writes for carts, eventual within 5 s for browsing, and why for each." |

**Bar-raiser follow-up** (a harder question to test strong candidates). *"Your L1 has a 1 s TTL and the hot key has 16 replicas. At 10:30:00 the Golden Runner's price drops from $119 to $99 (illustrative). How do you guarantee nobody is charged the old price?"*

**Answer:** The cache is only for showing, never for charging.

- The cart line saves the `price_version` the shopper saw.
- At reserve time, `checkout-svc` reads the true price and version from `catalog-svc`'s main database, or from the reservation, which keeps a copy of the price.
- If the versions differ, checkout says "the price changed" and charges the current price.

An old screen can show the old price for up to a second. It can never decide what you pay.

## Mini-challenges

Try these problems to check that the maths makes sense to you.

> **Mini-challenge:** A new release adds a fourth layer: the app, the gateway, the BFF and `catalog-svc` each try 3 times. What is the worst-case multiplication at Redis? If only the edge client retries, with 3 tries, what is it? And with a 10% retry budget on top?

<details><summary>Answer</summary>

- Four layers: 3 × 3 × 3 × 3 = 3^4 = **81×**. Each user action can become 81 GETs at the bottom.
- Retries only in the user's app, 3 tries: the worst case is **3×**, because no inner layer multiplies.
- With a 10% budget, retries cannot be more than 10% of the app's requests. So it is at most 1 + 0.1 = **1.1×** while the budget holds.

So a change of rules takes 81 down to 1.1, with no new hardware. The cost: a few short errors now reach users instead of being hidden by retries.

</details>

> **Mini-challenge:** The hot key is read 200,000 times a second across 300 `catalog-svc` pods. You add an L1 cache with a 1 s TTL and single-flight. About how many GETs a second reach Redis for that key, and what is the reduction? What if the number of pods grows to 900?

<details><summary>Answer</summary>

- Each pod refreshes about once a second. Single-flight makes misses at the same moment share one call.
- So Redis sees about **300 GETs/s**.
- Reduction: 200,000 ÷ 300 = about **666×**.
- At 900 pods: about 900 GETs/s, a reduction of about 222×. This is still far below a shard's limit of about 140,000 (illustrative).

The lesson: with an L1 cache, database load grows with the number of pods, not with traffic. That is great when traffic is huge and pods are few. Watch it when there are very many pods.

</details>

> **Mini-challenge:** Clients sent 310,000 organic requests and 290,000 retries a second at 10:33:40. Take a 10% per-client retry budget. What is the maximum retry rate? How many retries a second would the budget have refused? What is the new client-side multiplication?

<details><summary>Answer</summary>

- Most retries allowed: 0.10 × 310,000 = **31,000/s**.
- Refused: 290,000 − 31,000 = **259,000 retries a second**. Those users would see a quick "try again" instead of a spinning wheel.
- Client multiplication falls from 600,000 ÷ 310,000 = 1.94× to at most (310,000 + 31,000) ÷ 310,000 = **1.1×**.

Fewer retries also let shard 7 recover sooner. Then more first tries work, so there are even fewer retries. It becomes a good circle instead of a bad one.

</details>

## Check your understanding

1. **Recall: why does Redis Cluster send every request for one key to the same master, however many shards you have?**

<details><summary>Answer</summary>

Keys are split into 16,384 hash slots, using CRC16 of the key modulo 16,384 (the remainder). Each key is in exactly one slot, and each slot is served by exactly one master. Moving slots never splits a slot or a key.

So 180,000 GETs a second for one key all go to one master, whose main thread handles them one by one.

</details>

2. **Recall: what does Haat's Phase B retry policy combine, and which layer retries?**

<details><summary>Answer</summary>

Only the user's app or browser retries. It combines:

- full-jitter backoff, so clients do not retry in waves;
- a budget of 10% of requests per client;
- a deadline passed along, `x-deadline-ms`, so no layer starts work it cannot finish.

Services do not retry each other, except one hedged read for safe-to-repeat calls. Each dependency has a circuit breaker.

</details>

3. **What happens if one service in the middle of the chain drops the `x-deadline-ms` header?**

<details><summary>Answer</summary>

Every service below it uses a default deadline counted from when it got the call, not the real time left. Inner services keep working on requests the client has already given up. This wastes capacity exactly when it is short.

Nothing breaks in a visible way; load is just dropped less well. That is why the shared library passes the header on, and a test fails any service that drops it.

</details>

4. **What happens if an outbox consumer has no inbox and Kafka redelivers `OrderPaid` after a restart?**

<details><summary>Answer</summary>

It handles the event twice: double loyalty points, two thank-you emails, a sales counter that is too high. An outbox with Kafka delivers at least once, so duplicates are normal. The fix is an inbox.

Add the event ID to a processed-events table in the same transaction as the action. If the insert fails because the ID is already there, skip the event.

</details>

5. **Which would you choose for the featured widget on every page: Redis key replicas, an L1 cache, or a static file at the CDN? Why?**

<details><summary>Answer</summary>

The fixed file on the CDN, with an L1 cache behind it. The widget is the same for everyone and can be a few seconds old, so the CDN serves it with no cost to Haat's servers.

The L1 covers the reads that still happen on the server side. Key copies are better when there are many different hot keys that must stay in Redis and cannot all go to the CDN.

</details>

6. **Which would you choose as the orders shard key: `user_id`, `cooperative_id` or `sku_id`? Why?**

<details><summary>Answer</summary>

`user_id`. Almost every order query is for one user, so it touches one shard, and users spread evenly. `sku_id` would make the Golden Runner one hot shard, which repeats the hot-key problem in Postgres.

`cooperative_id` is uneven: one cooperative has 4% of orders and the top 10 have 31%. Views per cooperative become a read model.

</details>

7. **Quick calculation: in a four-layer stack, the outer three layers try 3 times each and the innermost tries once. What is the worst-case multiplication?**

<details><summary>Answer</summary>

3 × 3 × 3 × 1 = **27×**. Removing retries from the innermost layer takes four layers from 81× to 27×. Removing them everywhere except the user's app gives 3 × 1 × 1 × 1 = **3×**.

The problem is that the layers multiply. So the fix is to change the design, not to use a smaller number at one layer.

</details>

8. **Quick calculation: take 41 bits of milliseconds, 10 bits of logical shard and 12 bits of sequence.** How many order IDs a second can one logical shard make? How many logical shards are there?

<details><summary>Answer</summary>

- 2^12 = 4,096 IDs per millisecond.
- So up to 4,096 × 1,000 = **4,096,000 a second** per logical shard.
- 2^10 = **1,024** logical shards.

Haat's peak is 6,500 orders a second in total, so the IDs are nowhere near a limit. The 16 Postgres clusters behind them are.

</details>

## Key takeaways

- A hot key is a slot problem, not a capacity problem. Cache it in the app process, copy it under other keys, or move it to the CDN.
- Retries multiply across layers. Do the maths before a failure does it: 3 × 3 × 3 = 27.
- Retry at one layer, with full jitter, a budget and a deadline passed along. Inner layers fail fast.
- Shard by the key your queries use. For carts and orders that is the user, and the shard can live inside the order ID.
- Send events through an outbox in the same transaction, keyed so each order stays in order, and make readers safe to repeat.
- Run multi-step checkout as a managed saga with safe-to-repeat steps and undo steps.
- Write the consistency map down: strong for stock and money, eventual for browsing, with a reason for each row.

## What next?

- **Next:** [Chapter 5 · Two Leaders, One Warehouse](#sc-s1-c5). It has four regions, a hundred million users, and a lease (timed right to be the leader) that lasts longer than its leader.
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
