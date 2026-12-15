---
title: Haat · Ch 3 · Midnight diyas
track: The Scale Chronicles
date: 2026-12-15
summary: Haat's first national Diwali sale opens at midnight and fails for 14 minutes, as a price job's cache deletes, an autoscaler that outgrows the database's connections and one hot inventory row combine, and the fix breaks the monolith where it hurts.
---

## In short

Haat's first national Diwali sale, the Mahotsav, opens at midnight with a TV spot and a doorbuster: 10,000 brass diya sets at ₹99. About 210,000 people arrive in five minutes. For 14 minutes, almost a third of requests fail.

Three things go wrong together. A midnight job deletes 2,400 product cache keys so nobody sees an old price, and every request rebuilds them at once: a cache stampede. The autoscaler adds pods whose threads each hold a database connection, so the database runs out of connections. And the doorbuster's stock lives in one row, which can take about 250 reserves a second while 1,500 arrive, so waiters pile up holding the connections that are left.

Phase A puts PgBouncer in front of Postgres, collapses rebuilds to one per key and adds rate limits. Phase B splits out inventory, catalog, search and checkout services, puts a Redis gate in front of split stock buckets, and adds a waiting room. Oversold: zero.

| Scale card | Value |
|---|---|
| Users | 1.15M registered; 640,000 active on sale day; 210,000 concurrent |
| Peak RPS | 38,000 dynamic at origin; about 260,000 at the edge |
| Data | core DB 140 GB, 3.1M orders; media 380 GB; Redis 6 GB |
| Latency target | product API p95 150 ms; checkout p95 600 ms |
| Monthly cost | about $58,000; sale month about $91,000 (illustrative) |

**You'll learn:**

- how a cache stampede starts, and four ways to stop one: single-flight, stale-while-revalidate, early refresh and versioned keys;
- the connection sum (pods × workers × threads ≤ `max_connections`) and why PgBouncer's transaction mode changes it;
- why one hot row has a hard ceiling of 1 ÷ lock time, and how buckets and a gate raise it;
- how lock contention turns into connection exhaustion;
- where to draw the first service boundaries in a monolith, and why only four.

> **Related tracks:** [The cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd) · [PgBouncer pool modes](#db-postgres-scale/h-pgbouncer-pool-modes-and-how-transaction-pooling-works) · [Sizing the pool](#db-postgres-scale/h-sizing-the-pool) · [The inventory gate and the slot claim](#sd-case-flash-sale/h-deep-dive-3-the-inventory-gate-and-the-slot-claim)

## Previously on Haat

Yuvan's 2,000-pair drop brought 4,200 requests a second. An agency page sent 6.16 Gbit/s of images to one 2 Gbit/s network card, and a replica running 11 seconds behind told buyers they hadn't ordered, so 304 of them ordered again. The team pinned correctness reads to the primary, added read-your-writes, a `drop_entitlements` table and a server-side idempotency key, moved images to object storage behind a CDN, put product JSON in Redis, and moved the monolith onto Kubernetes.

In July, Ajay found two warnings on page 4 of his notebook: cache misses spiking every 300 seconds, and an autoscaler allowed 40 pods × 32 threads = 1,280 database connections against a limit of 1,000. Then Shyam announced Haat Mahotsav: midnight, a TV spot, a million users, and 10,000 diyas at ₹99. Prabhu said, "A million people, one diya, one row."

## 1 · The scene and the scale numbers

**Thursday 29 October 2026, 23:55. Haat's new office in Indiranagar, Bengaluru.**

The big screen shows eleven dashboards. On the windowsill, someone has lit a tray of clay diyas "for luck". Bhavani has moved them away from the cable tray twice.

At 23:58:30, the TV spot airs during the dance show finale. Yamini Bhat is hosting: forty cooperatives, eighteen thousand products, and a doorbuster of **10,000 brass diya sets** (sku 88412) at **₹99**, from midnight.

Ajay's July warning about connections had become a ticket. It sat in the backlog behind Mahotsav features, because a bigger database was already planned and nobody had seen the sum fail. In October, Bhavani raised the autoscaler's maximum from 40 to 120 pods, "to be safe for Diwali". More pods had always meant more capacity.

Shyam has a laptop open on his knees with the TV channel's live stream. Janaki is watching the Redis panel. Prabhu is drinking water, which is how you know he's worried.

| Metric | Value |
|---|---|
| Registered users | 1.15M |
| Daily active users | about 70,000 normally; **640,000** on sale day |
| Peak concurrent | **210,000** (00:00–00:05) |
| Edge RPS | about 260,000 (assets plus cached HTML) |
| Origin dynamic RPS | **38,000** = browse/product 21,000 + search 6,500 + cart 4,200 + doorbuster status polling 4,800 + checkout/reserve 1,500 |
| Read/write ratio | writes = cart writes 1,600 + reserve 1,500 + misc 400 = 3,500; reads 34,500, so about **10:1** |
| Data | core DB 140 GB, 3.1M orders; catalog 18,000 products / 61,000 SKUs; media 380 GB in object storage; Redis 6 GB |
| Payload sizes | product JSON 9 KB; HTML 64 KB; page weight 1.7 MB |
| Bandwidth | CDN egress 2,800 full page loads/s × 1.7 MB = 4,760 MB/s ≈ **38 Gbit/s**; origin egress about 1.1 Gbit/s |
| Latency SLO | product API p50 40 / p95 150 / p99 400 ms; checkout p95 600 ms |
| Availability target | browse and checkout 99.9% |
| During the incident | 5xx at **31%** of origin requests at peak; p99 30 s; 14 minutes of severe degradation (00:00–00:14) |
| Failed requests | **4.1M** between 00:00 and 00:14 |
| Team | 24 engineers in 4 squads |
| Monthly cost | about $58,000; sale month about $91,000 (illustrative) |

**The business goal:** a national launch that makes Haat a household name, with the cooperatives' best month ever. The TV channel will re-run the ad at 00:15. Shyam has paid for both slots.

## 2 · The architecture before it breaks

```mermaid
flowchart TB
  S["210,000 shoppers"] --> EDGE["CDN and WAF<br/>media, static, anonymous HTML 30 s<br/>no waiting room"]
  EDGE -->|"logged-in and API"| K["haat-web on Kubernetes<br/>24 pods, HPA max 120<br/>32 threads per pod, CONN_MAX_AGE 60"]
  K -->|"cache-aside, prod v3 keys"| RD["Redis 8 GB<br/>product JSON, sessions"]
  K -->|"writes, correctness reads,<br/>one persistent connection per thread"| P["Primary PostgreSQL<br/>32 vCPU, 256 GB<br/>max_connections 1,000"]
  K -->|"lag-checked reads,<br/>Postgres full-text search"| R["2 replicas<br/>16 vCPU each"]
  P -.->|"WAL"| R
  INV["inventory row for sku 88412<br/>reserve about 4 ms"] --- P
  JOB["price-flip job<br/>00:00: update prices, DEL 2,400 keys"] --> P
  JOB -->|"DEL"| RD
  OTH["haat-admin, Celery, jobs,<br/>cron and monitoring"] --> P
```

**The doorbuster's hot path at 00:00:00:**

1. A logged-in shopper opens the diya product page. Logged-in pages bypass the CDN's HTML cache, so the request reaches `haat-web`.
2. `get_product(88412)` looks for `prod:v3:88412` in Redis. At 00:00:00, the price-flip job has just deleted it, so it misses.
3. The request rebuilds the product from 7 queries, on a replica or, for stock and price, the primary.
4. The shopper taps **Reserve**. The reserve transaction on the primary runs `UPDATE inventory SET available = available - 1 WHERE sku_id = 88412 AND available >= 1`, three inserts (order, reservation, expiry job) and the entitlement insert, then commits with a WAL flush. About 4 ms, holding the row lock throughout.
5. Every other reserve for sku 88412 waits for that lock, holding its own database connection while it waits.

**The price-flip job**, written by Janaki in August:

```python
# jobs/price_flip.py, scheduled for 00:00:00 IST on 30 October
def flip_prices(sale_id):
    with transaction.atomic():
        ids = list(SalePrice.objects.filter(sale_id=sale_id).values_list("product_id", flat=True))
        SalePrice.objects.filter(sale_id=sale_id).update(active=True)   # 2,400 products
    redis.delete(*[f"prod:v3:{pid}" for pid in ids])   # nobody may see an old price
```

**And the settings that decide how many connections Haat can open:**

```yaml
# haat-web HPA (October 2026)
minReplicas: 24
maxReplicas: 120            # was 40; raised "to be safe for Diwali"
targetCPUUtilizationPercentage: 60
---
# gunicorn: 4 workers x 8 threads per pod
# Django: CONN_MAX_AGE = 60  -> each thread keeps one connection open
```

```text
Connections the primary might be asked for

 haat-web    24 pods x 32 =   768   (baseline)
             64 pods x 32 = 2,048   (00:00:20)
            120 pods x 32 = 3,840   (00:03:00)
 other clients            =   232   (admin, workers, cron)
 ------------------------------------------------
 max_connections          = 1,000
```

## 3 · The mistake and the war room

### The mistake

Three reasonable decisions, each made by someone doing their job well, and a system that allowed all three to meet at midnight.

1. **The price-flip job deletes 2,400 cache keys at midnight.** An old price at midnight is a consumer-protection complaint, so Janaki made sure nobody could see one. But deleting the hottest keys at the moment of peak traffic is a self-inflicted avalanche: every request for those 2,400 products misses at once and rebuilds from the database.
2. **Persistent per-thread connections times an elastic pod count.** `CONN_MAX_AGE = 60` gives each of a pod's 32 threads its own connection. The HPA multiplies pods. Nobody had done the sum *pods × workers × threads ≤ `max_connections`* against the new maximum, and nobody had counted the other clients: a `haat-admin` deployment (4 pods × 32 = 128), Celery and jobs workers (64), and cron and monitoring (about 40) already held about 230 of the 1,000. On paper the 32nd pod breaks the database. In practice, 768 + 230 is already 998.
3. **One inventory row for a 10,000-unit doorbuster with 1,500 attempts a second.** March's guarded decrement is correct, and it serialises exactly as Prabhu predicted: "Remember this row. It comes back in Chapter 3." At about 4 ms per reserve, the row's ceiling is 250 a second.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 23:58:30 | TV spot airs. 140,000 users on site. |
| 00:00:00 | Prices flip. `price-flip-job` sends `DEL` × 2,400. The doorbuster opens. |
| 00:00:01 | Redis misses go from 400/s to **21,000/s**. |
| 00:00:03 | Primary CPU 100%. Connections **1,000 / 1,000**. |
| 00:00:06 | App logs fill with `FATAL: sorry, too many clients already` (example output). |
| 00:00:09 | Doorbuster reserve p99 30 s. 388 sessions waiting on a tuple lock. |
| 00:00:20 | HPA: 24 → 64 pods. Connection errors climb. |
| 00:00:41 | PagerDuty: `CheckoutAvailability burn rate 52x (1h window)` and `Origin5xxRatio 31%` |
| 00:01:30 | Social: "#HaatMahotsav more like #HaatMahaFail" |
| 00:02:10 | **Shyam calls Bhavani directly, mid-command:** "The channel re-runs the ad at 00:15. Can we be up by then?" |
| 00:03:00 | HPA reaches 120 pods: 3,840 potential connections. |
| 00:04:00 | Doorbuster `drop_open=false`. Browse still failing. |
| 00:06:00 | PgBouncer (transaction mode) in front of the primary. HPA capped at 60. |
| 00:12:00 | Single-flight rebuild hotfix deployed. |
| 00:14:00 | 5xx under 1%. |
| 00:15:00 | The ad re-runs. The site holds. |
| 00:29:00 | Doorbuster reopens: 200 admissions a second, and 1 reserve attempt per user per 2 s. |
| 00:41:00 | All 10,000 diyas paid. **0 oversold.** March's constraint held. |

### The war room

```plaintext
[TRIGGERED] CheckoutAvailability burn rate 52x (1h window) · SEV-2
Service: haat-web · checkout · 00:00:41 IST · Assigned: bhavani.menon
[TRIGGERED] Origin5xxRatio 31% (threshold 2%) · haat-web · 00:00:41 IST
```

```plaintext
#incident-mahotsav-01

bhavani.menon   00:00  I'm IC. sev-2. primary at 1000/1000 connections, CPU 100%.
                       redis misses 21k/s. everyone: one theory per message.
janaki.iyer     00:00  the misses are the price flip. it DELs 2,400 keys at 00:00. that's me
prabhu.rao      00:01  It's the job, not you. Keep going.
ajay.nair       00:01  is redis down?? latency panel is weird
bhavani.menon   00:01  checking. ajay: get me the HPA events
ajay.nair       00:01  HPA 24 -> 64 at 00:00:20. it's adding pods because CPU is high
prabhu.rao      00:01  Each new pod wants 32 connections. It's pouring water into a full glass.
shyam.k         00:01  is this a DDoS? twitter says it's a DDoS
bhavani.menon   00:01  shyam it is not twitter's incident
bhavani.menon   00:02  📞 shyam is calling me. on the phone. while I'm IC.
bhavani.menon   00:02  shyam says the channel re-runs the ad at 00:15 and asks if we can be up.
                       answer: we're trying. please use the channel, not my phone
shyam.k         00:02  sorry. sorry. typing now
bhavani.menon   00:03  HPA at 120. cap it at 60 NOW. janaki: drop_open=false on 88412
janaki.iyer     00:04  doorbuster closed
prabhu.rao      00:04  Managed PgBouncer, transaction mode, in front of the primary. 2 minutes.
bhavani.menon   00:05  good news: the diyas are lit. bad news: so is the database 🪔
bhavani.menon   00:05  tumbler #5 ☕
ajay.nair       00:06  app pointed at 6432. errors dropping
bhavani.menon   00:12  single-flight rebuild is live. misses collapsing
bhavani.menon   00:14  5xx < 1%. holding.
shyam.k         00:15  🙏
bhavani.menon   00:15  ad is on. site is up. tumbler #7. I don't remember #6
```

## 4 · Live debugging

**00:20. The site is up; the doorbuster is still closed.** Prabhu: "Rule one: no theories without a graph. We have about nine minutes before people stop forgiving us for the diyas."

### Step 1 · Is Redis down? (Bhavani)

```bash
$ redis-cli -h cache-01 --latency
min: 0, max: 3, avg: 0.21 (18834 samples)
$ redis-cli -h cache-01 INFO commandstats | grep -E 'cmdstat_(del|get)'
cmdstat_get:calls=1928811043,usec=...,usec_per_call=0.62
cmdstat_del:calls=2400,usec=...,usec_per_call=1.10       # since restart: all at 00:00:00
$ redis-cli -h cache-01 CLIENT LIST | grep price-flip
id=91822 addr=10.4.7.19:50114 name=price-flip-job ... cmd=del
```

`--latency` pings Redis 100 times a second and reports in milliseconds: 0.21 ms on average. Redis CPU is 38%. The 2,400 DELs all came from one client named `price-flip-job`.

### Red herring: Redis fell over

Ajay's theory, from the latency panel. Step 1 settles it: Redis is answering in a fifth of a millisecond, at 38% CPU. The misses are self-inflicted, by a job doing exactly what it was told. **Ruled out.**

### Red herring: we're being DDoSed

Shyam's theory, and half of social media's. Bhavani pulls the edge analytics:

```plaintext
Edge traffic 23:58–00:05      requests   share
  top ASNs                    3 Indian mobile carriers   71%
  valid session cookie        94% of origin requests
  WAF bot-score distribution  unchanged from Tuesday's baseline
  curve start                 23:58:30 + 90 s  (TV spot, then app opens)
```

The traffic is real people on Indian mobile networks, logged in, arriving 90 seconds after an ad told them to. **Ruled out.** "It's not an attack," Bhavani says. "It's a success, with our name on it."

### Step 2 · What are the connections doing? (Prabhu)

Taken at 00:00:12, before PgBouncer went in:

```sql
SELECT state, wait_event_type, count(*) FROM pg_stat_activity
GROUP BY 1, 2 ORDER BY 3 DESC;

        state        | wait_event_type | count
---------------------+-----------------+------
 idle                | Client          |  520
 active              | Lock            |  388
 idle in transaction | Client          |   68
 active              |                 |   24
```

"Five hundred and twenty connections are **idle**," Prabhu says. "Held by threads that aren't using them, because `CONN_MAX_AGE` keeps a connection per thread whether or not it has work. Three hundred and eighty-eight are waiting on a lock. Only twenty-four are actually doing anything. Meanwhile the new pods can't get a connection at all."

### Step 3 · The sum (Ajay)

Ajay doesn't need a query. He opens page 4 of the notebook and turns it to face the camera.

```plaintext
pods x workers x threads    = connections wanted
24   x 4       x 8          =   768   + ~230 other clients = ~998   (full at baseline)
64   x 4       x 8          = 2,048                                 (00:00:20)
120  x 4       x 8          = 3,840                                 (00:03:00)
max_connections             = 1,000
```

"I wrote 40 × 32 in July," he says quietly. "Then we raised the max to 120."

"And the system let us," Bhavani says. "Nobody checks the HPA against the database. That's the bug. Not you, not me."

### Step 4 · Who is waiting on what? (Janaki)

```sql
SELECT l.locktype, l.relation::regclass, count(*) AS waiting
FROM pg_locks l
WHERE NOT l.granted
GROUP BY 1, 2;

 locktype |  relation  | waiting
----------+------------+--------
 tuple    | inventory  |    388

SELECT round(mean_exec_time::numeric, 2) AS mean_ms, calls
FROM pg_stat_statements WHERE query LIKE 'UPDATE inventory SET available%';

 mean_ms | calls
---------+-------
    4.10 | 12,906
```

All 388 waiters are queued on the same tuple: the `inventory` row for sku 88412. A reserve holds it for about 4.1 ms, so the row can serve at most 1 ÷ 0.0041 = **244 reserves a second**, against 1,500 attempts. Every waiter holds a database connection while it waits. "That's the link," Janaki says. "The hot row didn't just slow the diyas. It ate the connections everyone else needed."

### Step 5 · Proving the stampede (Prabhu)

```sql
-- pg_stat_statements, delta over one second, product-build query
--  window            | calls
-- -------------------+--------
--  23:59:00–23:59:01 |    420
--  00:00:01–00:00:02 | 63,000
```

63,000 calls in one second for the product-build queries, against 420 a second the minute before. About 9,000 logged-in requests a second for the doorbuster page alone, each missing after the DEL and each running 7 queries: 9,000 × 7 = 63,000.

"And because all 2,400 keys were rebuilt within the same few seconds," Prabhu adds, "they'll all expire again together in about 300 seconds. TTL jitter of ±10% spreads that over a minute, not an hour. We'll get smaller waves at 00:05 and 00:10 unless we change how rebuilds work."

### The root cause

Three contributing causes, each survivable alone. The cache deletes multiplied database load; the hot row converted load into long-held connections; the connection model gave every new pod 32 more claims on a full database.

| Cause | Failed requests | Share |
|---|---|---|
| DB connection refused (pool exhausted) | 2.3M | 56% |
| Timeouts from cache-miss rebuild load | 1.2M | 29% |
| Timeouts behind the doorbuster lock queue | 0.6M | 15% |
| **Total** | **4.1M** | 100% |

"Notice what didn't fail," Prabhu says. "Zero diyas oversold. March's constraint held under the worst night we've had. The correctness was right. The *capacity model* was wrong."

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 00:04 | Doorbuster `drop_open=false` | The hero item is unavailable for 25 minutes. Social anger. |
| 00:06 | Managed PgBouncer in transaction mode: `default_pool_size = 300`, `max_client_conn = 10,000`. App points at port 6432 with `DISABLE_SERVER_SIDE_CURSORS = True`. HPA capped at 60. | Session features break: a report job that used `SET` and a session advisory lock fails at 03:00. |
| 00:12 | Single-flight rebuild: `SET lock:prod:{id} NX PX 2000`. Losers serve a stale copy. | An efficiency lock only, fine for a cache. A stale price is possible for up to 2 s. |
| 00:20 | CDN: anonymous HTML gets `public, max-age=30, stale-while-revalidate=60, stale-if-error=600` | Anonymous users may see a page up to 90 s old. |
| 00:25 | Rate limits: reserve at 1 attempt per 2 s per user (429 with `Retry-After`); doorbuster admission at 200 a second | Honest fast tappers get 429s. |
| 00:29 | Doorbuster reopens | 10,000 ÷ 200 = 50 s of admissions; all reserved by 00:30:04. |
| 02:00 | Price-flip job rewritten: pre-warm versioned keys `prod:v4:{id}:p{price_version}` at 23:50, flip a pointer at 00:00, no DELs | The pointer key becomes a new hot key (noted). |

**PgBouncer, as configured at 00:06** (shape only; check your managed service's parameter names):

```ini
[pgbouncer]
pool_mode         = transaction   ; a server connection per transaction, not per client
default_pool_size = 300           ; server connections to the primary
max_client_conn   = 10000         ; app threads that may connect to PgBouncer
listen_port       = 6432
```

PgBouncer's transaction mode hands a server connection to a client only for the length of a transaction. 3,840 threads can share 300 server connections because, at any instant, only a few hundred are inside a transaction. The price: anything that relies on session state breaks, because the next transaction may land on a different server connection. PgBouncer's docs list what transaction pooling doesn't support, including `SET`/`RESET`, `LISTEN`, `WITH HOLD` cursors and session-level advisory locks. Django needs `DISABLE_SERVER_SIDE_CURSORS = True` behind a transaction pooler.

> **Wait, why this?** *"Why PgBouncer in transaction mode instead of raising `max_connections` to 5,000?"* — Ajay
>
> **Reasoning and trade-offs** (Prabhu):
> - PostgreSQL serves each connection with its own backend process, and sizes shared memory and other resources directly from `max_connections`, which can only change at a restart. Five thousand mostly idle processes cost memory and add contention, to hold connections that 520 threads weren't even using.
> - The database can only do so much at once. At 30,000 transactions a second of about 6 ms each, Little's law says about 180 are in flight. Five thousand connections don't make it faster; they make the queue invisible.
> - Transaction mode shares a few hundred server connections among thousands of clients. The cost is session features: `SET`, `LISTEN`, session advisory locks and server-side cursors.
> - *When the alternative would win:* session mode, or a direct connection, is right for a few long-lived sessions that need `SET`, `LISTEN` or advisory locks, such as migrations or a reporting job. Give those their own small pool.

**The 00:12 single-flight hotfix:**

```python
# catalog/cache.py (hotfix, 00:12)
def get_product(pid):
    key, stale_key, lock = f"prod:v3:{pid}", f"prod:stale:{pid}", f"lock:prod:{pid}"
    blob = redis.get(key)
    if blob:
        return json.loads(blob)
    if redis.set(lock, "1", nx=True, px=2000):          # I am the one rebuilder
        data = build_product(pid)                        # 7 queries
        pipe = redis.pipeline()
        pipe.set(key, json.dumps(data), ex=jittered(300))
        pipe.set(stale_key, json.dumps(data), ex=86400)  # last known good, kept a day
        pipe.execute()
        return data
    stale = redis.get(stale_key)                         # everyone else: last known good
    if stale:
        return json.loads(stale)
    time.sleep(0.05)                                     # no stale copy yet: brief wait
    return json.loads(redis.get(key) or "null") or build_product(pid)
```

The lock is an efficiency lock: if it fails and two requests rebuild the same product, the result is a little wasted work, not a wrong answer. That's why a simple `SET NX PX` is enough here, and why it would **not** be enough to protect stock.

**The 02:00 price-flip rewrite:**

```python
# jobs/price_flip.py (v2): pre-warm, then flip a pointer. Never DEL a hot key.
def prewarm(sale_id, version):              # runs at 23:50
    for pid in sale_product_ids(sale_id):
        data = build_product(pid, price_version=version)
        redis.set(f"prod:v4:{pid}:p{version}", json.dumps(data), ex=86400)

def flip(sale_id, version):                 # runs at 00:00:00
    redis.set("price_version:current", version)   # one write; readers build keys from it
```

### Phase B · The permanent fix

November 2026 to February 2027: break the monolith where it hurts, and nowhere else.

**Design goals:** no single row, key or connection pool decides the fate of the whole site; a hot SKU can't starve browsing; cache rebuilds are collapsed by design; every database has a written connection budget that CI checks; stock has exactly one writer.

**1. Four services, chosen for different scaling profiles and failure domains.** `core` keeps accounts, orders, admin and the cooperative portal.

- `catalog-svc` (Go), with its own `catalog` Postgres (primary + 2 replicas). Read-heavy and cacheable.
- `search-svc` on OpenSearch (6 data nodes). A different engine for a different query shape.
- `inventory-svc` (Go), with its own `inventory` Postgres. **The only writer of stock.** Core's old `inventory` table is renamed `inventory_legacy` and kept, read-only, for the cooperative reports. Or so the migration ticket says.
- `checkout-svc` (Python), which orchestrates reserve → pay → confirm across `inventory-svc`, the payment provider and `core`.

**2. A connection budget, checked in CI.** For each database: Σ(max pods × pool per pod) ≤ PgBouncer `max_client_conn`, and the PgBouncer server pool ≤ 0.8 × `max_connections`.

```python
# ci/check_connection_budget.py: fails the build if any HPA can outgrow its database
for db in load_databases("infra/databases.yaml"):
    clients = sum(hpa.max_replicas * svc.pool_per_pod
                  for svc, hpa in services_using(db))
    if clients > db.pgbouncer.max_client_conn:
        fail(f"{db.name}: {clients} client connections > max_client_conn")
    if db.pgbouncer.server_pool > 0.8 * db.max_connections:
        fail(f"{db.name}: server pool above 80% of max_connections")
```

**3. A cache that never stampedes.**

- Redis Cluster, 6 shards. Keys hash to one of 16,384 slots, and each slot lives on one shard.
- Each entry has a **soft TTL of 60 s** and a **hard TTL of 600 s**. After the soft TTL, one request rebuilds (single-flight) and everyone else is served the stale copy until it lands.
- **Probabilistic early refresh** with β = 1.0, after the XFetch idea in Vattani, Chierichetti and Lowenstein's paper on optimal stampede prevention: a request recomputes early when `now − delta × β × ln(rand()) ≥ expiry`, where `delta` is how long the last rebuild took. Hot keys tend to refresh just before they expire, one request at a time.
- **Request coalescing** inside `catalog-svc`: concurrent requests for the same product in one process share a single in-flight fetch. Discord describes the same idea for its data services: if many users ask for the same row at once, query the database once.

```mermaid
stateDiagram-v2
  [*] --> Fresh: rebuilt
  Fresh --> Fresh: read, early refresh unlikely
  Fresh --> SoftExpired: 60 s pass
  Fresh --> Rebuilding: early refresh wins the lock
  SoftExpired --> Rebuilding: first reader takes the lock
  Rebuilding --> Fresh: new value written
  SoftExpired --> HardExpired: 600 s pass with no rebuild
  HardExpired --> Rebuilding: reader blocks briefly
```

**4. A gate in front of the truth.** For SKUs flagged `hot`, `inventory-svc` asks a Redis gate before touching Postgres. The gate is a Lua script, which Redis runs atomically, blocking everything else for its runtime, so it must stay tiny. Every key it touches is passed in `KEYS`, and the hash tag `{88412}` keeps both keys in one cluster slot.

```lua
-- KEYS[1] = gate:{88412}   KEYS[2] = gate:{88412}:holders   ARGV[1] = user_id   ARGV[2] = qty
if redis.call('SISMEMBER', KEYS[2], ARGV[1]) == 1 then return -2 end      -- already holding
local left = tonumber(redis.call('GET', KEYS[1]) or '0')
if left < tonumber(ARGV[2]) then return -1 end                            -- sold out (fast "no")
redis.call('DECRBY', KEYS[1], ARGV[2])
redis.call('SADD', KEYS[2], ARGV[1])
return left - tonumber(ARGV[2])
```

Postgres stays the source of truth. A gate "yes" whose Postgres reserve fails is released, and expiry jobs `INCRBY` the gate back. If Redis loses the gate (Redis replication is asynchronous, and a failover can lose acknowledged writes), the gate is rebuilt from Postgres; any over-admission is stopped by the database's `CHECK`.

> **Wait, why this?** *"You told me in March that Redis for stock means two sources of truth. Now it's in front of Postgres?"* — Shyam
>
> **Reasoning and trade-offs** (Prabhu):
> - It's a **gate**, not a record. Redis decides who gets to *try*; Postgres buckets decide who *gets*. If they disagree, Postgres wins and the gate is corrected.
> - The gate's job is to make "no" cheap. With 12,000 attempts a second for 10,000 units, almost everyone must hear "no"; a Lua call answers in well under a millisecond, while a Postgres row lock answers in a queue.
> - If the gate loses state, rebuild it from Postgres. Over-admission is bounded by the `CHECK (available >= 0)` constraint, so the worst case is some wasted Postgres attempts, never an oversell.
> - The costs: one more component on the stock path, a release path that must never be skipped, and a reconciliation job.
> - *When the alternative would win:* Postgres alone, with no gate, is simpler and right below a few hundred attempts a second per SKU, which is every SKU Haat sells except doorbusters.

**5. Split stock buckets.** One row can serve 1 ÷ 0.004 = 250 reserves a second. Sixteen rows can serve sixteen times that.

```sql
CREATE TABLE inventory_bucket (
  sku_id    bigint   NOT NULL,
  bucket    smallint NOT NULL,          -- 0..15 for hot SKUs, 0 only for normal SKUs
  available integer  NOT NULL CHECK (available >= 0),
  PRIMARY KEY (sku_id, bucket)
);
-- reserve: try bucket = user_id % 16; on 0 rows, take any non-empty bucket:
SELECT bucket FROM inventory_bucket
 WHERE sku_id = :sku AND available >= :qty
 FOR UPDATE SKIP LOCKED LIMIT 1;
```

With 16 buckets × 250 a second, the ceiling is **4,000 reserves a second**. `SKIP LOCKED` lets a reserve move on to an unlocked bucket instead of queuing behind a busy one.

**6. A waiting room at the edge**, for `doorbuster` SKUs only. Excess visitors wait on a static page with a signed queue token; the room admits **1,000 users a second** to the doorbuster checkout. Products such as Cloudflare Waiting Room work on the same idea, with settings for total active users and new users per minute. The full lottery-and-slot design is in the [flash-sale case study](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery); Haat built the simple version.

**7. Search on its own engine, fed by CDC.** OpenSearch is fed by change data capture: a logical replication slot, `search_cdc`, on the catalog database, read by Debezium Server, which writes to an HTTP indexer. A slot streams changes in commit order, so the index never sees a change that didn't commit. It shipped in December 2026, with no Kafka. In January 2027 the platform team moved CDC and clickstream onto a new Kafka cluster. Index lag p95 is **1.8 s**. A slot keeps WAL until its consumer reads it, so an alert fires if `search_cdc` retains more than 20 GB.

**8. Rate limits:** reserve at 1 attempt per 2 s per user; browse at 30 requests a second per IP.

### The architecture after the fix

```mermaid
flowchart TB
  S["Shoppers"] --> EDGE["CDN, WAF, waiting room<br/>SWR and stale-if-error on HTML"]
  EDGE --> GW["Ingress and rate limits"]
  GW --> CAT["catalog-svc, Go<br/>single-flight, soft and hard TTL"]
  GW --> SRCH["search-svc"]
  GW --> CHK["checkout-svc, Python<br/>reserve, pay, confirm"]
  GW --> CORE["core monolith<br/>accounts, orders, admin, portal"]
  CAT --> RC["Redis Cluster, 6 shards"]
  CAT --> CDB["catalog Postgres<br/>primary plus 2 replicas"]
  SRCH --> OS["OpenSearch, 6 data nodes"]
  CDB -.->|"CDC slot search_cdc"| OS
  CHK --> INV["inventory-svc, Go<br/>only writer of stock"]
  INV --> GATE["Redis gate for hot SKUs"]
  INV --> IDB["inventory Postgres<br/>16 buckets per hot SKU"]
  CORE --> PGB["PgBouncer, transaction mode"]
```

How a doorbuster reserve flows now:

```mermaid
sequenceDiagram
  participant U as Shopper
  participant WR as Waiting room
  participant C as checkout-svc
  participant I as inventory-svc
  participant G as Redis gate
  participant DB as Inventory Postgres
  U->>WR: join queue, get signed token
  WR-->>U: admitted, about 1,000 per second
  U->>C: reserve sku 88412 with token
  C->>I: reserve qty 1
  I->>G: run gate script
  G-->>I: yes, 4,211 left
  I->>DB: lock a bucket with SKIP LOCKED, decrement
  DB-->>I: committed, about 4 ms
  I-->>C: HELD, expires in 10 minutes
  C-->>U: redirect to hosted payment page
```

**Rehearsal, Saturday 6 February 2027:**

- 75,000 origin requests a second, synthetic.
- **All 2,400 product keys deleted at once**, on purpose: database queries went from 9,000 a second to **9,400**. The stampede is gone.
- **Doorbuster**, 10,000 units against 12,000 attempts a second: the gate turned away **110,000 of the first 120,000** attempts (91.7%) in 10 s; everything was reserved in **3.4 s** (2,941 a second, under the 4,000 ceiling); **0 oversold**.
- Postgres server connections peaked at **212**.
- Checkout p99 **480 ms**.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why 16 buckets instead of a faster database?

*Asked by Ajay.*

**Reasoning and trade-offs:** On one row, the limit is lock hold time, not CPU. A faster disk only shaves the commit flush, maybe taking 4 ms to 3 ms: 250 a second to 333. Buckets multiply the parallelism of the lock itself: 16 rows, 16 queues, 4,000 a second. The costs are real: "sold out" now needs a check across all buckets, the last units are spread thin, and reports must sum 16 rows.

*When the alternative wins:* buckets lose for low-stock items. Sixteen buckets of 0–1 unit each produce false "sold out" answers while stock remains. Haat uses one bucket for every normal SKU.

### Q2. Isn't a waiting room admitting we can't scale?

*Asked by Bhavani.*

**Reasoning and trade-offs:** For 10,000 units and a million people, 99% must hear "no" whatever you build. Scaling the whole stack to let a million people race for the checkout buys a faster, angrier "no", plus bots winning the race. A queue makes the "no" cheap and fair, and protects browsing for everyone else. It also turns a stampede into a steady 1,000 a second that the gate and buckets were sized for.

*When the alternative wins:* when supply roughly matches demand, as on a normal sale day, a waiting room just adds friction. Haat applies it to doorbusters only.

### Q3. Why these four services, and not everything?

*Asked by Janaki.*

**Reasoning and trade-offs:** Each split has a different scaling profile or failure domain. Catalog is read-heavy and cacheable. Search is a different engine. Inventory is correctness-critical and hot. Checkout is orchestration with slow external calls. Everything else (accounts, orders, admin, the cooperative portal) changes together and scales together, so it stays a modular monolith, where a function call is still cheaper than a network call.

*When the alternative wins:* split further when teams keep blocking each other's deploys, or when a module's load profile starts to diverge from the rest.

### Q4. Why CDC into search instead of catalog-svc writing to OpenSearch directly?

*Asked by Prabhu, playing devil's advocate.*

**Reasoning and trade-offs:** A direct write is a dual write: the database commits, the search write fails or times out, and the two drift with nobody noticing. CDC reads the committed change stream in commit order, so the index can lag but can't disagree for long. The cost is a replication slot that retains WAL if the consumer stops, which is why there's an alert at 20 GB.

*When the alternative wins:* for a tiny index that's cheap to rebuild from scratch every few minutes, a direct write or a periodic full rebuild is simpler.

## 7 · The cliffhanger

**Monday 8 March 2027, 10:15.** A year and a day after Drop #1.

Kanchana's anniversary voice note is mostly laughing. Her cooperative now has 140 weavers, and the second loom shed has a Haat logo painted on its door, slightly crooked. Shyam has played the note on the office speakers twice.

Ajay is on page 9 of the notebook, looking at the cache cluster:

```plaintext
Redis cache cluster (6 shards)     ops/s       CPU
  shard-1,2,3,5,6                  38k–44k     18–22%
  shard-4                          151k        91%    ← slot 14,773
  top key (LFU)                    prod:v5:120077  "Golden Runner" (featured on every page)
core DB · orders                   31.4M rows, 412 GB, +9% per month
core DB · cart_items writes        3,900/s at Sunday peak (primary CPU 58%)
Kafka (new, Jan 2027)              catalog.cdc lag 0 · clickstream 41k msg/s
```

Five shards loaf at 20%. One is at 91%, because one key, Yuvan's new "Golden Runner" sneaker, featured on every page, lives in one slot on one shard. Sharding spread the keys, not the traffic. And the core database's orders table is growing 9% a month on one primary.

Shyam walks in with a map of the world printed on A3.

> **Shyam:** "Haat goes global. Diaspora shipping to the UK, the US, the UAE and Singapore. The **Black Friday Bazaar**, **26 November 2027**, opens at **midnight in New York**. Yuvan's Golden Runner returns: **60,000 pairs**. Target: **ten million users**."

Bhavani looks at shard-4's CPU line, then at Prabhu.

> **Prabhu:** "One key. Every page. Midnight in New York. Ajay, what's on page 10?"
>
> **Ajay:** "Nothing yet."
>
> **Prabhu:** "Start it."

**→ Next: [Chapter 4 · Twenty-Seven Times](#sc-s1-c4)**

## The maths, step by step

**1. Traffic split.** 21,000 + 6,500 + 4,200 + 4,800 + 1,500 = **38,000** origin req/s. Writes: 1,600 + 1,500 + 400 = **3,500**. Reads: 38,000 − 3,500 = **34,500**. Ratio 34,500 ÷ 3,500 = 9.9, about **10:1**.

**2. Bandwidth.** CDN: 2,800 full loads/s × 1.7 MB = 4,760 MB/s; × 8 = 38,080 Mbit/s ≈ **38 Gbit/s**. The origin served about 1.1 Gbit/s, about 3% of the bytes.

**3. The connection sum.**

- Baseline: 24 pods × 4 × 8 = **768**. Plus about 230 from other clients (128 + 64 + about 40 = 232): **about 1,000**. Full before the first new pod.
- At 00:00:20: 64 × 32 = **2,048**. At 00:03: 120 × 32 = **3,840**.
- On paper, `haat-web` alone breaks at 1,000 ÷ 32 = 31.25, the **32nd pod**. With the other clients, (1,000 − 232) ÷ 32 = **24 pods**: the baseline itself.

**4. The stampede.** 9,000 doorbuster page requests/s, each missing after the DEL and each running 7 queries: 9,000 × 7 = **63,000 queries/s** for one product, against 420/s at 23:59, a factor of 150. With single-flight, it's **1 rebuild per key per 2 s**: 7 queries every 2 s.

**5. The hot row.**

- Ceiling: 1 ÷ 0.004 s = **250 reserves/s** (244 at the measured 4.1 ms).
- Arrivals: 1,500/s. Backlog grows by 1,500 − 250 = 1,250/s; after 10 s, **12,500** waiting.
- Each waiter holds a connection: 388 were queued at the snapshot, because most requests failed to get a connection at all.

**6. PgBouncer and Little's law.** 30,000 transactions/s × 6 ms = **180** busy server connections on average, so a server pool of 300 leaves headroom. The rehearsal peak of 212 confirms it.

**7. Failed requests.** 4.1M over 14 minutes (840 s) is about **4,880 a second** on average, against a peak of 31% × 38,000 = about **11,800 a second**. Attribution: 2.3 + 1.2 + 0.6 = **4.1M**; shares 56% + 29% + 15% = 100%.

**8. The reopen.** 10,000 diyas ÷ 200 admissions a second = **50 s** of admissions, from 00:29:00 to about 00:29:50; the last admitted shoppers reserved by 00:30:04.

**9. Buckets.** 16 × 250 = **4,000 reserves/s**. Rehearsal: 10,000 in 3.4 s = **2,941/s**, under the ceiling. Gate: 110,000 ÷ 120,000 = **91.7%** turned away.

**10. The rehearsal stampede.** Deleting 2,400 keys moved database queries from 9,000 to 9,400 a second: **+4.4%**, against a 150-fold jump on Mahotsav night.

**11. Cost** (illustrative). About $58,000 a month normally; about $91,000 in the sale month, for extra nodes, CDN egress and the TV-night headroom.

## In plain English

Think of a temple's prasad counter at midnight on Diwali. One priest hands out laddoos from one plate. At midnight, the temple's own announcer clears every plate "so nobody gets yesterday's sweets", and the whole queue rushes the kitchen at once: that's the stampede. Meanwhile the temple committee keeps opening more side doors to let more people in, but there are only so many priests, and every new door brings people who stand at the counter holding a token: that's the connection pool. And the most popular laddoo is on one plate, served by one priest, one at a time: the hot row.

The fix is what an experienced temple does. Never clear the plates; swap in fresh ones while the old ones are still being served. Give people numbered tokens outside, and let them in at a pace the priests can manage. Split the popular laddoos across sixteen plates with sixteen helpers.

Where the analogy breaks: a laddoo doesn't need a payment step, and nobody returns a held laddoo after 10 minutes. Software has to put held stock back, which is why the gate needs a release path that never gets skipped.

## Edge cases and exceptions

- **Buckets can say "sold out" too early.** When the last units are spread across 16 buckets, a shopper whose bucket is empty must scan the others. With very low stock, use one bucket.
- **The gate can over-admit after a Redis failover.** Acknowledged writes can be lost, so the gate may let in a few more than it should. Postgres's `CHECK` stops the oversell; the cost is wasted attempts.
- **Stale-while-revalidate serves old prices for a while.** Anonymous pages may be 90 s old. Checkout reads the price from `catalog-svc` at reserve time, so a stale page can't sell at the wrong price, but it can disappoint.
- **Transaction pooling breaks session features.** Anything using `SET`, `LISTEN`, `WITH HOLD` cursors or session advisory locks needs a separate session-mode pool. Haat found its report job at 03:00.
- **The pointer key is a new hot key.** `price_version:current` is read by every request. An in-process copy refreshed every second keeps it off Redis.
- **The connection budget only covers services in the manifest.** A cron job or a one-off script that connects directly isn't in the sum. Give each client its own database role, and alert on connections by role.
- **`inventory_legacy` is still there.** "Read-only for reports" is a promise in a ticket, not a database grant.

## How to use this in an interview

This chapter is the heart of most flash-sale interviews. You'll be asked what happens when a million people hit one product at midnight, and the interviewer wants to hear you separate three problems that look like one outage.

**Things to say:**

- "Three different failures: a cache stampede, connection exhaustion and a hot row. Each has its own fix, and lock contention can cause connection exhaustion, so I'll fix the row and budget the connections."
- "Never DEL hot keys to invalidate. Version the keys and pre-warm, serve stale while one request rebuilds, and refresh early."
- "Pods × workers × threads must fit the database. I'll put a transaction-mode pooler in front and check the budget in CI against the autoscaler's maximum."
- "A hot SKU gets a cheap gate for the 'no', split buckets for the 'yes', and a waiting room so arrival rate matches what the buckets can take."
- "The database constraint stays. Everything I add protects it; nothing replaces it."

| Red flag | Strong answer |
|---|---|
| "Autoscale the app tier", with no connection budget | "Pods × connections per pod ≤ pooler client limit; pooler server pool ≤ 80% of `max_connections`; CI enforces it." |
| Deleting hot cache keys to invalidate | "Versioned keys, pre-warmed; soft and hard TTLs; single-flight rebuilds; probabilistic early refresh." |
| Redis as the inventory system of record | "Redis as a gate for cheap rejections; Postgres buckets with a `CHECK` as the record; rebuild the gate from Postgres." |

**Bar-raiser follow-up:** *"Your gate admits a user, then their Postgres reserve fails. A minute later the gate says 'sold out' while Postgres still has 300 units. What happened, and how do you prevent it?"*

**Answer:** The gate was decremented but never released, so it under-counts: a leak. It happens whenever the release path is skipped: the service crashed between the gate and Postgres, a timeout was treated as success, or an expiry job ran against Postgres but not the gate. Prevention has three parts. Release in a `finally` path on every non-success outcome. Make expiry jobs update both, with Postgres first. And run a reconciliation job every few seconds during a sale that resets the gate to `sum(available)` across buckets minus in-flight reserves. Leaking towards "sold out" is the safe direction, which is exactly why the gate may be wrong but Postgres may not.

## Mini-challenges

> **Mini-challenge:** A service's autoscaler allows up to 50 pods, each with 3 gunicorn workers × 16 threads, and every thread keeps one persistent database connection. The database allows `max_connections = 2,000`, and nothing else connects to it. How many connections does the maximum need, and at which pod count does the database start refusing them?

<details><summary>Answer</summary>

- Connections per pod: 3 × 16 = **48**.
- At the maximum: 50 × 48 = **2,400**, 20% over the limit.
- Break-even: 2,000 ÷ 48 = 41.7, so 41 pods use 1,968 connections and the **42nd pod** (2,016) is the first that can't get them all.

The service looks fine every day it runs below 42 pods, and fails on the one day it scales: the busiest. A transaction-mode pooler fixes the shape: 2,400 client connections can share, say, 300 server connections if each transaction takes a few milliseconds. And the CI budget check would have failed the build the day someone set the maximum to 50.

</details>

> **Mini-challenge:** A product key is read 12,000 times a second. When it expires, rebuilding takes 80 ms and runs 6 queries. With no coalescing, how many database queries hit during the first 80 ms after expiry? How many with single-flight?

<details><summary>Answer</summary>

- Requests arriving during the 80 ms rebuild: 12,000 × 0.08 = **960**. With no coalescing, every one misses and rebuilds.
- Queries: 960 × 6 = **5,760** in 80 ms, which is a rate of 72,000 queries a second for one key.
- With single-flight: one request takes the lock and rebuilds, so **6** queries. The other 959 read the stale copy or wait briefly.

That's a factor of 960. Worse, without coalescing those 960 rebuilds slow the database, so the rebuild takes longer than 80 ms, so more requests arrive during it: the stampede feeds itself. With 2,400 keys expiring together, multiply by however many are hot.

</details>

> **Mini-challenge:** A hot SKU is split into 8 buckets, and each reserve transaction holds its bucket's row lock for 5 ms. What is the reserve ceiling? How long does it take to sell 20,000 units if attempts arrive faster than the ceiling and every reserve succeeds?

<details><summary>Answer</summary>

- One bucket: 1 ÷ 0.005 = **200 reserves a second**.
- Eight buckets: 8 × 200 = **1,600 reserves a second**.
- Time to sell 20,000: 20,000 ÷ 1,600 = **12.5 s**.

Compare one row at 200 a second: 20,000 ÷ 200 = 100 s, with a lock queue growing the whole time. Doubling to 16 buckets would give 3,200 a second and 6.25 s. But only if the arrival rate is held at or below the ceiling, by a waiting room or admission rate; otherwise every bucket gets its own queue and the connections fill up again. Buckets raise the ceiling; admission control keeps you under it.

</details>

## Check your understanding

1. **What are PgBouncer's three pool modes, and which features break in transaction mode?**

<details><summary>Answer</summary>

Session mode gives a client one server connection for as long as it's connected. Transaction mode assigns a server connection only for a transaction. Statement mode is transaction pooling that forbids multi-statement transactions. Transaction mode breaks session state, including `SET`/`RESET`, `LISTEN`, `WITH HOLD` cursors, SQL-level `PREPARE` and session-level advisory locks. Django also needs `DISABLE_SERVER_SIDE_CURSORS = True`.

</details>

2. **Why does a single inventory row have a hard ceiling, and what is it at a 4 ms lock hold?**

<details><summary>Answer</summary>

Updates to one row serialise: each reserve must wait for the previous one to commit and release the row lock. The ceiling is 1 ÷ hold time, so 1 ÷ 0.004 = 250 reserves a second, regardless of how many CPUs the database has. Beyond that, a queue forms, and every waiter holds a connection, which is how a hot row exhausts a pool.

</details>

3. **What happens if Redis Cluster fails over and the doorbuster gate loses its last second of decrements?**

<details><summary>Answer</summary>

The gate now thinks more units are left than really are, so it admits more people to try. Their reserves reach Postgres, where the buckets' `CHECK (available >= 0)` rejects the excess: no oversell, just wasted attempts and some "sorry, sold out" after a "yes" from the gate. A reconciliation job resets the gate from Postgres. Postgres is the record; the gate only filters.

</details>

4. **What happens if the price-flip job's 23:50 pre-warm fails silently, and the pointer flips at 00:00 anyway?**

<details><summary>Answer</summary>

Every reader builds a `prod:v4:{id}:p{version}` key that doesn't exist, so every request misses: the stampede returns, through a different door. Single-flight and the soft/hard TTL limit the damage to one rebuild per key, but 2,400 cold keys at midnight still hurt. The flip should check that pre-warm wrote every key, or at least the hot ones, and refuse to flip otherwise.

</details>

5. **For a product with 40 units and 30 attempts a second, would you use 16 buckets or one row? Why?**

<details><summary>Answer</summary>

One row. At 30 attempts a second, one row with a 4 ms hold is at 30 ÷ 250 = 12% of its ceiling, so there's no contention to relieve. Sixteen buckets would hold 2–3 units each and produce false "sold out" answers as buckets empty unevenly, plus extra scans. Buckets are for SKUs whose attempt rate exceeds one row's ceiling.

</details>

6. **To stop the midnight stampede, would you choose versioned keys with a pointer flip, or stale-while-revalidate alone? Why?**

<details><summary>Answer</summary>

Versioned keys with pre-warm, backed by stale-while-revalidate. SWR alone, after a DEL, has nothing stale to serve, so the first wave still rebuilds from the database. Pre-warming new keys at 23:50 means the new prices are already cached when the pointer flips, so nothing misses. SWR and single-flight then handle ordinary expiry. Use both; versioned keys handle the planned change.

</details>

7. **Quick calculation: 30,000 transactions a second, each holding a server connection for 6 ms. How many server connections are busy on average?**

<details><summary>Answer</summary>

Little's law: L = λW = 30,000 × 0.006 = **180** busy server connections on average. A PgBouncer server pool of 300 covers that with about 67% headroom for bursts. If transactions slow to 12 ms under load, the same rate needs 360, more than the pool, which is why the pool should be sized against the slow case too.

</details>

8. **Quick calculation: 64 pods × 4 workers × 8 threads, plus 232 connections from other clients. How far over `max_connections = 1,000`?**

<details><summary>Answer</summary>

Pods: 64 × 4 × 8 = 2,048. Plus 232 = **2,280** connections wanted. Over the limit by 2,280 − 1,000 = **1,280**, so 1,280 connection attempts are refused, about 56% of all wanted. That matches the share of Mahotsav's failed requests caused by refused connections (56%) more neatly than it has any right to.

</details>

## Key takeaways

- **Never DEL a hot key at peak.** Version keys, pre-warm them, flip a pointer, and let soft TTLs and single-flight handle ordinary expiry.
- **Do the connection sum against the autoscaler's maximum,** including every other client. Then put a transaction-mode pooler in front and check the budget in CI.
- **Lock contention becomes connection exhaustion.** Waiters hold connections; a hot row can take down pages that never touch it.
- **A hot row's ceiling is 1 ÷ lock time.** Buckets multiply it; a gate keeps most attempts away; a waiting room keeps arrivals under it.
- **Put a gate in front of the truth.** Cheap "no" first, authoritative "yes" behind a constraint.
- **Split where profiles differ, not everywhere.** Catalog, search, inventory and checkout earned their own services; the rest stayed a monolith.
- **Correctness held.** Zero oversold on the worst night yet, because March's constraint was still the last line of defence.

## What next?

- **Next:** [Chapter 4 · Twenty-Seven Times](#sc-s1-c4): midnight in New York, one featured sneaker, and retries at every layer.
- **Deep dive:**
  - [The cache stampede (thundering herd)](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd)
  - [Sizing the pool](#db-postgres-scale/h-sizing-the-pool)
  - [The virtual waiting room and the lottery](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery)
  - [Modular monolith and bounded contexts](#dp-modular-monolith-ddd)
- **Challenge the team:**
  - Which of your scheduled jobs runs at exactly midnight, and what does it delete?
  - If your autoscaler doubled your pods right now, which database would refuse them first?
- **Jump to season:** [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- PgBouncer, Features (pool modes and what transaction pooling doesn't support): https://www.pgbouncer.org/features.html
- Django 5.2 documentation, Databases (`CONN_MAX_AGE`, transaction pooling and server-side cursors): https://docs.djangoproject.com/en/5.2/ref/databases/
- PostgreSQL documentation, How Connections Are Established (process per connection): https://www.postgresql.org/docs/current/connect-estab.html
- RFC 5861, HTTP Cache-Control Extensions for Stale Content: https://www.rfc-editor.org/rfc/rfc5861
- Cache stampede (locking, external recomputation, probabilistic early expiration): https://en.wikipedia.org/wiki/Cache_stampede
- Discord, How Discord Stores Trillions of Messages (request coalescing): https://discord.com/blog/how-discord-stores-trillions-of-messages
- Redis documentation, Scripting with Lua (atomic execution, keys as arguments): https://redis.io/docs/latest/develop/programmability/eval-intro/
- PostgreSQL documentation, Logical Decoding Concepts (replication slots): https://www.postgresql.org/docs/current/logicaldecoding-explanation.html
- Cloudflare documentation, Waiting Room (total active users and new users per minute): https://developers.cloudflare.com/waiting-room/
