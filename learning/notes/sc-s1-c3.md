---
title: Haat · Ch 3 · Midnight diyas
track: The Scale Chronicles
date: 2026-12-15
summary: Haat's first national Diwali sale opens at midnight and fails for 14 minutes. Deleted cache keys, too many database connections and one very busy stock row cause it, and the fix splits the big app only where needed.
---

Haat's first national Diwali sale opens at midnight. This chapter shows how several small, sensible choices can fail together when everyone arrives at once.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a cache stampede is and how to stop one.
- Work out whether a database has enough connections.
- Explain why one busy row has a speed limit.
- Use buckets and a gate to handle heavy demand.
- Decide which parts of one big app to split first.

## In short

Here's the whole chapter in brief. A **cache** keeps ready-made answers, so the database does less work.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Haat's first national Diwali sale, the Mahotsav, opens at midnight. There is a TV advert and a doorbuster (a very cheap offer to pull people in): 10,000 brass diya (oil lamp) sets at ₹99. About 210,000 people arrive in five minutes. For 14 minutes, almost a third of requests fail.

Three things go wrong at the same time:

- A midnight job deletes 2,400 product cache keys, so nobody sees an old price. Then every request builds them again at once. This is a **cache stampede**.
- The autoscaler (it adds app copies when busy) adds more pods. Each thread in a pod holds a database connection. So the database runs out of connections.
- The doorbuster's stock is in one database row. That row can handle about 250 reserves a second, but 1,500 arrive. Requests wait in a queue and hold the last connections.

**Phase A** puts PgBouncer (a tool that shares database connections) in front of Postgres. It allows only one rebuild per cache key and limits how often users can try. **Phase B** splits out inventory, catalog, search and checkout services. It adds a Redis gate, splits stock into buckets and adds a waiting room. Oversold: zero.

| Scale card | Value |
|---|---|
| Users | 1.15M registered; 640,000 active on sale day; 210,000 at the same time |
| Peak RPS (requests per second) | 38,000 dynamic (built by the app) at origin (Haat's servers); about 260,000 at the edge (CDN) |
| Data | core DB 140 GB, 3.1M orders; media 380 GB; Redis 6 GB |
| Speed target | 95% of product API calls under 150 ms; 95% of checkouts under 600 ms |
| Monthly cost | about $58,000; sale month about $91,000 (illustrative) |

> **Related tracks:** [The cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd) · [PgBouncer pool modes](#db-postgres-scale/h-pgbouncer-pool-modes-and-how-transaction-pooling-works) · [Sizing the pool](#db-postgres-scale/h-sizing-the-pool) · [The inventory gate and the slot claim](#sd-case-flash-sale/h-deep-dive-3-the-inventory-gate-and-the-slot-claim)

## Words you need

| Word | Simple meaning |
|---|---|
| Cache | A fast, temporary copy of data |
| Cache miss | The copy is not there, so the app asks the database |
| Cache stampede | Many requests miss together and all hit the database |
| TTL | How long a cached copy lives before it expires |
| Connection pool | A fixed set of database connections that are shared |
| Pod | One running copy of the app in Kubernetes |
| HPA | Horizontal pod autoscaler. It adds or removes pods. |
| Hot row / hot key | One row or key that very many requests use |
| Lock | "I am changing this row. Others must wait." |
| Single-flight | Only one request rebuilds. The others reuse the result. |
| Stale | An old copy that is still usable for a short time |
| Bucket | One part of the stock, stored in its own row |
| Gate | A quick check that says "no" before the database is asked |
| CDC | Change data capture. Reading the database's changes as a stream. |
| Waiting room | A page where visitors wait their turn |

## Previously on Haat

This is a quick look back at the last sale.

Yuvan's 2,000-pair drop brought 4,200 requests a second. Two things broke:

- An agency page sent 6.16 Gbit/s of images to one 2 Gbit/s network card.
- A replica (read-only copy of the database) was 11 seconds behind. It told buyers they had not ordered, so 304 of them ordered again.

The team fixed it:

- Reads that must be correct go to the primary (main database).
- Users can always see what they just wrote (read-your-writes).
- A `drop_entitlements` table allows one pair per person.
- The server makes an idempotency key, so a repeated request cannot act twice.
- Images moved to object storage (file storage) behind a CDN.
- Product JSON is cached in Redis, and the one big app (monolith) runs on Kubernetes.

In July, Ajay found two warnings on page 4 of his notebook:

- Cache misses jumped every 300 seconds.
- The autoscaler was allowed 40 pods × 32 threads = 1,280 database connections. The limit was 1,000.

Then Shyam announced Haat Mahotsav: midnight, a TV advert, a million users, and 10,000 diyas at ₹99. Prabhu said, "A million people, one diya, one row."

## 1 · The scene and the scale numbers

It's five minutes to midnight in Bengaluru. Read the numbers to see how big this night is.

**Thursday 29 October 2026, 23:55. Haat's new office in Indiranagar, Bengaluru.**

The big screen shows eleven dashboards. Someone has lit a tray of clay diyas on the windowsill "for luck". Bhavani has twice moved them away from the cables.

At 23:58:30, the TV advert plays during the final of the dance show. Yamini Bhat is the host. There are forty cooperatives, eighteen thousand products, and a doorbuster of **10,000 brass diya sets** (sku 88412, a product code) at **₹99**, from midnight.

Ajay's July warning about connections had become a ticket (a task). It waited behind other Mahotsav work, because a bigger database was already planned and nobody had seen the problem happen.

In October, Bhavani raised the autoscaler's maximum from 40 to 120 pods, "to be safe for Diwali". Until now, more pods had always meant more capacity.

Shyam has a laptop on his knees showing the TV channel's live stream. Janaki is watching the Redis panel. Prabhu is drinking water, which shows that he is worried.

| Metric | Value |
|---|---|
| Registered users | 1.15M |
| Daily active users | about 70,000 normally; **640,000** on sale day |
| Most users at the same time | **210,000** (00:00–00:05) |
| Edge RPS | about 260,000 (files plus cached HTML) |
| Origin dynamic RPS | **38,000** = browse/product 21,000 + search 6,500 + cart 4,200 + doorbuster status checks 4,800 + checkout/reserve 1,500 |
| Read/write ratio | writes = cart writes 1,600 + reserve 1,500 + misc (other) 400 = 3,500; reads 34,500, so about **10:1** |
| Data | core DB 140 GB, 3.1M orders; catalog 18,000 products / 61,000 SKUs; media 380 GB in object storage; Redis 6 GB |
| Payload sizes (data sent) | product JSON 9 KB; HTML 64 KB; page size 1.7 MB |
| Bandwidth (network traffic) | CDN sends 2,800 full page loads/s × 1.7 MB = 4,760 MB/s ≈ **38 Gbit/s**; origin sends about 1.1 Gbit/s |
| Speed target (SLO) | product API p50 40 / p95 150 / p99 400 ms; checkout p95 600 ms |
| Uptime target | browse and checkout 99.9% |
| During the problem | 5xx (server error) on **31%** of origin requests at peak; p99 30 s; very bad service for 14 minutes (00:00–00:14) |
| Failed requests | **4.1M** between 00:00 and 00:14 |
| Team | 24 engineers in 4 squads (small teams) |
| Monthly cost | about $58,000; sale month about $91,000 (illustrative) |

**The business goal:** a national launch that makes Haat a well-known name, and the cooperatives' best month ever. The TV channel will play the advert again at 00:15. Shyam has paid for both times.

## 2 · The architecture before it breaks

Follow what happens to one very cheap product at midnight, step by step.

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

**What happens to the doorbuster at 00:00:00:**

1. A logged-in shopper opens the diya product page. Logged-in pages do not use the CDN's saved HTML, so the request reaches `haat-web`.
2. `get_product(88412)` looks for `prod:v3:88412` in Redis. At 00:00:00, the price-change job has just deleted it, so it is a miss.
3. The request builds the product again with 7 queries. It uses a replica, or the primary for stock and price.
4. The shopper taps **Reserve**. One transaction on the primary does these steps:
   - `UPDATE inventory SET available = available - 1 WHERE sku_id = 88412 AND available >= 1`;
   - three inserts (order, reservation, expiry job) and the entitlement insert;
   - commit (save), which writes the change log to disk (WAL flush).
   This takes about 4 ms, and the row stays locked the whole time.
5. Every other reserve for sku 88412 waits for that lock. While it waits, it holds its own database connection.

**The price-change job** ("price flip"), written by Janaki in August:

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

 haat-web    24 pods x 32 =   768   (normal start)
             64 pods x 32 = 2,048   (00:00:20)
            120 pods x 32 = 3,840   (00:03:00)
 other clients            =   232   (admin, workers, cron)
 ------------------------------------------------
 max_connections          = 1,000
```

## 3 · The mistake and the war room

Midnight arrives. You'll read about three decisions, a timeline and the war room.

A war room is the emergency meeting where the team solves a live problem.

### The mistake

There were three sensible decisions, each made by someone doing good work. The system allowed all three to meet at midnight.

**1. The price-change job deletes 2,400 cache keys at midnight.**

- Showing an old price at midnight could cause a legal complaint from customers. So Janaki made sure nobody could see one.
- But deleting the busiest keys at the busiest moment causes a flood that we make ourselves.
- Every request for those 2,400 products misses at once and builds from the database.

**2. Each thread keeps its own connection, and the number of pods can grow.**

- `CONN_MAX_AGE = 60` gives each of a pod's 32 threads its own connection.
- The HPA adds more pods.
- Nobody had checked *pods × workers × threads ≤ `max_connections`* against the new maximum.
- Nobody had counted the other users of the database:
  - `haat-admin` (4 pods × 32 = 128);
  - Celery and job workers (64);
  - cron (timed jobs) and monitoring (about 40).
- These already used about 230 of the 1,000.
- On paper the 32nd pod breaks the database. In real life, 768 + 230 is already 998.

**3. One stock row for a 10,000-unit doorbuster with 1,500 tries a second.**

- March's guarded decrement (subtract only if enough is left) is correct.
- It handles one request at a time, as Prabhu had said: "Remember this row. It comes back in Chapter 3."
- At about 4 ms per reserve, the row can do at most 250 a second.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 23:58:30 | TV advert plays. 140,000 users on the site. |
| 00:00:00 | Prices change. `price-flip-job` sends `DEL` (delete) × 2,400. The doorbuster opens. |
| 00:00:01 | Redis misses go from 400/s to **21,000/s**. |
| 00:00:03 | Primary CPU 100%. Connections **1,000 / 1,000**. |
| 00:00:06 | App logs fill with `FATAL: sorry, too many clients already` (example output). |
| 00:00:09 | The slowest 1% of doorbuster reserves take 30 s (p99). 388 database sessions are waiting for a row lock. |
| 00:00:20 | HPA: 24 → 64 pods. More connection errors. |
| 00:00:41 | PagerDuty (the alert tool): `CheckoutAvailability burn rate 52x (1h window)` and `Origin5xxRatio 31%` |
| 00:01:30 | Social media: "#HaatMahotsav more like #HaatMahaFail" |
| 00:02:10 | **Shyam phones Bhavani while she is typing a command:** "The channel plays the advert again at 00:15. Can we be up by then?" |
| 00:03:00 | HPA reaches 120 pods: up to 3,840 connections wanted. |
| 00:04:00 | Doorbuster `drop_open=false` (closed). Browsing still fails. |
| 00:06:00 | PgBouncer (transaction mode) put in front of the primary. HPA limited to 60. |
| 00:12:00 | Single-flight rebuild hotfix (urgent fix) released. |
| 00:14:00 | 5xx errors under 1%. |
| 00:15:00 | The advert plays again. The site stays up. |
| 00:29:00 | Doorbuster opens again: 200 people let in a second, and 1 reserve try per user per 2 s. |
| 00:41:00 | All 10,000 diyas paid. **0 oversold.** March's database rule worked. |

### The war room

A "burn rate" alert means errors are using up the allowed error budget very fast.

```plaintext
[TRIGGERED] CheckoutAvailability burn rate 52x (1h window) · SEV-2
Service: haat-web · checkout · 00:00:41 IST · Assigned: bhavani.menon
[TRIGGERED] Origin5xxRatio 31% (threshold 2%) · haat-web · 00:00:41 IST
```

```plaintext
#incident-mahotsav-01

bhavani.menon   00:00  I'm IC (incident commander, I lead). sev-2 (a serious problem).
                       primary at 1000/1000 connections, CPU 100%. redis misses 21k/s.
                       everyone: one idea per message.
janaki.iyer     00:00  the misses come from the price change. it DELs 2,400 keys at 00:00.
                       that's my job
prabhu.rao      00:01  It's the job, not you. Keep going.
ajay.nair       00:01  is redis down?? the delay panel looks strange
bhavani.menon   00:01  checking. ajay: get me the HPA events
ajay.nair       00:01  HPA 24 -> 64 at 00:00:20. it's adding pods because CPU is high
prabhu.rao      00:01  Each new pod wants 32 connections. We are pouring water into a full glass.
shyam.k         00:01  is this a DDoS (an attack)? twitter says it's a DDoS
bhavani.menon   00:01  shyam, twitter is not running this incident
bhavani.menon   00:02  📞 shyam is phoning me while I'm IC.
bhavani.menon   00:02  shyam says the channel plays the advert again at 00:15. he asks if we can be up.
                       answer: we're trying. please write here, do not phone me
shyam.k         00:02  sorry. sorry. typing now
bhavani.menon   00:03  HPA at 120. limit it to 60 NOW. janaki: drop_open=false on 88412
janaki.iyer     00:04  doorbuster closed
prabhu.rao      00:04  Managed PgBouncer, transaction mode, in front of the primary. 2 minutes.
bhavani.menon   00:05  good news: the diyas are lit. bad news: so is the database 🪔
bhavani.menon   00:05  coffee number 5 ☕
ajay.nair       00:06  app now connects to port 6432. fewer errors
bhavani.menon   00:12  single-flight rebuild is live. misses going down fast
bhavani.menon   00:14  5xx < 1%. holding.
shyam.k         00:15  🙏
bhavani.menon   00:15  advert is on. site is up. coffee number 7. I don't remember number 6
```

## 4 · Live debugging

The team checks one suspect at a time. Each step either proves or rules out an idea.

**00:20. The site is up, but the doorbuster is still closed.** Prabhu: "Rule one: no theories without a graph. We have about nine minutes before people get really angry about the diyas."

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

- `--latency` pings Redis 100 times a second and reports the delay in milliseconds.
- The average is 0.21 ms, which is very fast.
- Redis CPU is 38%.
- All 2,400 deletes came from one client, named `price-flip-job`.

### Red herring: Redis fell over

A red herring is a false clue. This was Ajay's idea, from the delay panel. Step 1 answers it. Redis replies in a fifth of a millisecond, at 38% CPU. The misses were caused by our own job, which did exactly what it was told. **Not the cause.**

### Red herring: we're being DDoSed

A DDoS is an attack that floods a site with fake traffic. This was Shyam's idea, and half of social media thought so too. Bhavani checks the traffic data at the CDN:

```plaintext
Edge traffic 23:58–00:05      requests   share
  top networks (ASNs)         3 Indian mobile carriers   71%
  valid session cookie        94% of origin requests
  WAF bot-score (robot check) same as Tuesday's normal level
  traffic rise starts         23:58:30 + 90 s  (TV advert, then app opens)
```

The traffic is real, logged-in people on Indian mobile networks. They arrived 90 seconds after an advert told them to. **Not the cause.** "It's not an attack," Bhavani says. "It's a success, with our name on it."

### Step 2 · What are the connections doing? (Prabhu)

This was taken at 00:00:12, before PgBouncer was added:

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

- **520** connections are **idle** (doing nothing). Threads hold them because `CONN_MAX_AGE` keeps one connection per thread, with or without work.
- **388** are waiting for a lock.
- Only **24** are doing real work.
- Meanwhile, the new pods cannot get any connection.

### Step 3 · The sum (Ajay)

Ajay does not need a query. He opens page 4 of his notebook and shows it to the camera.

```plaintext
pods x workers x threads    = connections wanted
24   x 4       x 8          =   768   + ~230 other clients = ~998   (full at baseline)
64   x 4       x 8          = 2,048                                 (00:00:20)
120  x 4       x 8          = 3,840                                 (00:03:00)
max_connections             = 1,000
```

"I wrote 40 × 32 in July," he says quietly. "Then we raised the maximum to 120."

"And the system let us," Bhavani says. "Nothing checks the HPA against the database. That is the bug. Not you, not me."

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

- All 388 are waiting for the same row: the `inventory` row for sku 88412.
- A reserve holds that row for about 4.1 ms.
- So the row can serve at most 1 ÷ 0.0041 = **244 reserves a second**.
- There are 1,500 tries a second.
- Every waiting request holds a database connection.

"That is the link," Janaki says. "The busy row did not only slow the diyas. It used up the connections that everyone else needed."

### Step 5 · Proving the stampede (Prabhu)

```sql
-- pg_stat_statements, delta over one second, product-build query
--  window            | calls
-- -------------------+--------
--  23:59:00–23:59:01 |    420
--  00:00:01–00:00:02 | 63,000
```

- The product-building queries ran 63,000 times in one second.
- A minute before, it was 420 a second.
- About 9,000 logged-in requests a second asked for the doorbuster page alone.
- Each one missed after the delete and ran 7 queries: 9,000 × 7 = 63,000.

"And all 2,400 keys were rebuilt in the same few seconds," Prabhu adds. "So they will all expire together again in about 300 seconds. TTL jitter (a small random change) of ±10% spreads that over a minute, not an hour. We will get smaller waves at 00:05 and 00:10 unless we change how rebuilds work."

### The root cause

There were three causes. The system could survive each one alone.

- The cache deletes made the database load many times bigger.
- The busy row turned that load into connections held for a long time.
- Each new pod asked a full database for 32 more connections.

| Cause | Failed requests | Share |
|---|---|---|
| Database refused the connection (none free) | 2.3M | 56% |
| Time ran out because of cache rebuild load | 1.2M | 29% |
| Time ran out waiting behind the doorbuster lock | 0.6M | 15% |
| **Total** | **4.1M** | 100% |

"Notice what did not fail," Prabhu says. "Zero diyas oversold. March's database rule held on our worst night so far. The data stayed correct. Our *capacity plan* was wrong."

## 5 · The two-phase fix

Phase A keeps the site alive tonight. Phase B splits the parts that were under strain.

> [!IMPORTANT]
> Don't delete a busy cache key at peak time. Put a version in the key and prepare the new one early.

### Phase A · Stop the bleeding

Phase A means quick actions to stop the damage.

| Time | Action | New problem it creates |
|---|---|---|
| 00:04 | Doorbuster `drop_open=false` | The main offer is not available for 25 minutes. Angry posts. |
| 00:06 | Managed PgBouncer in transaction mode: `default_pool_size = 300`, `max_client_conn = 10,000`. The app connects to port 6432 with `DISABLE_SERVER_SIDE_CURSORS = True`. HPA limited to 60. | Features that need a lasting session stop working. A report job that used `SET` and a session lock fails at 03:00. |
| 00:12 | Single-flight rebuild: `SET lock:prod:{id} NX PX 2000`. Other requests get an old (stale) copy. | This lock only saves work, which is fine for a cache. An old price can show for up to 2 s. |
| 00:20 | CDN: logged-out HTML gets `public, max-age=30, stale-while-revalidate=60, stale-if-error=600` | Logged-out users may see a page up to 90 s old. |
| 00:25 | Rate limits: 1 reserve try per 2 s per user (error 429 with `Retry-After`, "try again later"); let in 200 a second to the doorbuster | Honest users who tap fast get 429 errors. |
| 00:29 | Doorbuster opens again | 10,000 ÷ 200 = 50 s to let people in; all reserved by 00:30:04. |
| 02:00 | Price-change job written again: prepare versioned keys `prod:v4:{id}:p{price_version}` at 23:50, switch a pointer at 00:00, no deletes | The pointer key becomes a new busy key (noted). |

**PgBouncer settings at 00:06** (main settings only; check your managed service's setting names):

```ini
[pgbouncer]
pool_mode         = transaction   ; a server connection per transaction, not per client
default_pool_size = 300           ; server connections to the primary
max_client_conn   = 10000         ; app threads that may connect to PgBouncer
listen_port       = 6432
```

- In transaction mode, PgBouncer gives a database connection to a client only while one transaction runs.
- 3,840 threads can share 300 connections, because at any moment only a few hundred are inside a transaction.
- The cost: anything that needs a lasting session breaks. The next transaction may use a different connection.
- PgBouncer's docs list what transaction mode does not support. This includes `SET`/`RESET`, `LISTEN`, `WITH HOLD` cursors and session-level advisory locks (locks the app defines itself).
- Django needs `DISABLE_SERVER_SIDE_CURSORS = True` with this mode.

> **Wait, why this?** *"Why PgBouncer in transaction mode instead of raising `max_connections` to 5,000?"* — Ajay
>
> **Reasoning and trade-offs** (Prabhu):
> - PostgreSQL runs a separate process for each connection. It also sizes memory and other things from `max_connections`, and changing that needs a restart. Five thousand mostly idle processes use memory and get in each other's way. All this just to hold connections that 520 threads were not even using.
> - The database can only do so much at once. At 30,000 transactions a second of about 6 ms each, Little's law says about 180 run at the same time. Five thousand connections do not make it faster. They only hide the queue.
> - Transaction mode shares a few hundred connections among thousands of clients. The cost is session features: `SET`, `LISTEN`, session locks and server-side cursors.
> - *When the other choice would win:* a few long sessions that need `SET`, `LISTEN` or these locks, such as migrations (database changes) or a report job. Use session mode or a direct connection, with their own small pool.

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

This lock only saves work. If it fails and two requests rebuild the same product, we waste a little work but the answer is not wrong. So a simple `SET NX PX` is enough here. It would **not** be enough to protect stock.

**The 02:00 price-change rewrite:**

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

This ran from November 2026 to February 2027. The team split the monolith only where it hurt.

**Design goals:**

- No single row, key or connection pool can bring down the whole site.
- A very popular product cannot block browsing.
- Cache rebuilds are combined by design.
- Every database has a written connection limit that CI (automatic checks on new code) tests.
- Only one service writes stock.

**1. Four services, chosen because they grow and fail in different ways.** `core` keeps accounts, orders, admin and the cooperative portal.

- `catalog-svc` (written in Go), with its own `catalog` Postgres (primary + 2 replicas). It is mostly reads and easy to cache.
- `search-svc` on OpenSearch, a search engine (6 data nodes). Search needs a different kind of engine.
- `inventory-svc` (Go), with its own `inventory` Postgres. **It is the only writer of stock.** Core's old `inventory` table is renamed `inventory_legacy` and kept, read-only, for the cooperative reports. At least, that is what the migration ticket says.
- `checkout-svc` (Python). It manages reserve → pay → confirm across `inventory-svc`, the payment provider and `core`.

**2. A connection budget, checked in CI.** For each database, two rules:

- Σ(max pods × pool per pod) ≤ PgBouncer `max_client_conn`. (Σ means "add up for all services".)
- PgBouncer server pool ≤ 0.8 × `max_connections`.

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

- Redis Cluster, 6 shards (6 parts, each holding some of the data). Each key maps to one of 16,384 slots, and each slot lives on one shard.
- Each entry has a **soft TTL of 60 s** and a **hard TTL of 600 s**. After the soft TTL, one request rebuilds (single-flight). Everyone else gets the old copy until the new one is ready.
- **Early refresh by chance**, with β = 1.0. It uses the XFetch idea from a research paper by Vattani, Chierichetti and Lowenstein. A request rebuilds early when `now − delta × β × ln(rand()) ≥ expiry`. Here `delta` is how long the last rebuild took. So busy keys usually refresh just before they expire, one request at a time.
- **Request coalescing** inside `catalog-svc`: if many requests want the same product in one process, only one fetch runs and all share it. Discord describes the same idea: if many users ask for the same row at once, ask the database once.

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

**4. A gate before the real stock data.** Some SKUs are marked `hot` (very popular). For these, `inventory-svc` asks a Redis gate before it touches Postgres.

- The gate is a small Lua script. Redis runs it all at once (atomically), and nothing else runs during it. So it must stay very small.
- Every key it uses is passed in `KEYS`.
- The `{88412}` part of the name (hash tag) keeps both keys in one slot.

```lua
-- KEYS[1] = gate:{88412}   KEYS[2] = gate:{88412}:holders   ARGV[1] = user_id   ARGV[2] = qty
if redis.call('SISMEMBER', KEYS[2], ARGV[1]) == 1 then return -2 end      -- already holding
local left = tonumber(redis.call('GET', KEYS[1]) or '0')
if left < tonumber(ARGV[2]) then return -1 end                            -- sold out (fast "no")
redis.call('DECRBY', KEYS[1], ARGV[2])
redis.call('SADD', KEYS[2], ARGV[1])
return left - tonumber(ARGV[2])
```

Postgres is still the source of truth.

- If the gate says "yes" but the Postgres reserve fails, the unit is given back to the gate.
- Expiry jobs add stock back to the gate (`INCRBY`).
- Redis copies to its backup asynchronously, so a switch to the backup can lose recent writes. Then the gate is rebuilt from Postgres.
- If the gate lets in too many people, the database's `CHECK` rule stops them.

> **Wait, why this?** *"You told me in March that Redis for stock means two sources of truth. Now it's in front of Postgres?"* — Shyam
>
> **Reasoning and trade-offs** (Prabhu):
> - It is a **gate**, not a record. Redis decides who may *try*. The Postgres buckets decide who *gets* one. If they disagree, Postgres wins and the gate is corrected.
> - The gate's job is to make "no" cheap. With 12,000 tries a second for 10,000 units, almost everyone must hear "no". A Lua call answers in much less than a millisecond. A Postgres row lock makes them wait in a queue.
> - If the gate loses its data, rebuild it from Postgres. The `CHECK (available >= 0)` rule limits the damage. The worst case is some wasted tries, never an oversell.
> - The costs: one more part on the stock path, a "give it back" path that must never be skipped, and a job that compares the two.
> - *When the other choice would win:* Postgres alone, with no gate, is simpler. It is right below a few hundred tries a second per SKU. That is every SKU Haat sells except doorbusters.

**5. Split the stock into buckets.** One row can serve 1 ÷ 0.004 = 250 reserves a second. Sixteen rows can serve sixteen times more.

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

With 16 buckets × 250 a second, the limit is **4,000 reserves a second**. `SKIP LOCKED` lets a reserve skip a busy bucket and take a free one, instead of waiting.

**6. A waiting room at the edge**, only for `doorbuster` SKUs.

- Extra visitors wait on a simple page with a signed queue token (a ticket that cannot be faked).
- The room lets **1,000 users a second** into the doorbuster checkout.
- Products such as Cloudflare Waiting Room work the same way, with settings for total active users and new users per minute.
- The full design with a lottery and time slots is in the [flash-sale case study](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery). Haat built the simple version.

**7. Search on its own engine, fed by CDC.**

- OpenSearch gets changes through CDC. A logical replication slot (a saved position in the change log), `search_cdc`, is set on the catalog database.
- Debezium Server (a CDC tool) reads it and writes to an HTTP indexer.
- A slot sends changes in the order they were saved. So the search index never sees a change that was not saved.
- It went live in December 2026, without Kafka (a system for streaming messages).
- In January 2027, the platform team moved CDC and click data to a new Kafka cluster.
- 95% of the time, the index is at most **1.8 s** behind (lag p95).
- A slot keeps old log files until they are read. So an alert fires if `search_cdc` holds more than 20 GB.

**8. Rate limits:** 1 reserve try per 2 s per user; 30 browse requests a second per IP address.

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

How a doorbuster reserve works now:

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

**Rehearsal (practice run), Saturday 6 February 2027:**

- 75,000 test requests a second to the origin.
- **All 2,400 product keys were deleted at once**, on purpose. Database queries went from 9,000 a second to **9,400**. The stampede is gone.
- **Doorbuster**, 10,000 units with 12,000 tries a second:
  - the gate refused **110,000 of the first 120,000** tries (91.7%) in 10 s;
  - everything was reserved in **3.4 s** (2,941 a second, under the 4,000 limit);
  - **0 oversold**.
- Postgres server connections were at most **212**.
- Checkout p99 **480 ms**.

## 6 · Wait, why this? Rapid-fire questions

Here the team asks why they didn't choose simpler or different answers.

### Q1. Why 16 buckets instead of a faster database?

*Asked by Ajay.*

**Reasoning and trade-offs:** On one row, the limit is how long the lock is held, not CPU. A faster disk only speeds up saving, maybe 4 ms down to 3 ms. That is 250 a second going to 333. Buckets give you many locks: 16 rows, 16 queues, 4,000 a second.

The costs are real. To say "sold out", you must check all buckets. The last units are spread out. Reports must add up 16 rows.

*When the other choice wins:* buckets are bad for items with little stock. Sixteen buckets with 0–1 unit each can say "sold out" while stock is left. Haat uses one bucket for every normal SKU.

### Q2. Isn't a waiting room admitting we can't scale?

*Asked by Bhavani.*

**Reasoning and trade-offs:** With 10,000 units and a million people, 99% must hear "no", whatever you build. If you scale everything so a million people can race to checkout, you only give a faster, angrier "no", and bots win the race.

A queue makes the "no" cheap and fair. It also protects browsing for everyone else. And it turns a flood into a steady 1,000 a second, which the gate and buckets can handle.

*When the other choice wins:* when supply is about equal to demand, as on a normal sale day, a waiting room only annoys people. Haat uses it for doorbusters only.

### Q3. Why these four services, and not everything?

*Asked by Janaki.*

**Reasoning and trade-offs:** Each split part grows or fails in a different way:

- Catalog is mostly reads and easy to cache.
- Search needs a different engine.
- Inventory must be correct and is very busy.
- Checkout manages slow calls to outside services.

Everything else (accounts, orders, admin, the cooperative portal) changes together and grows together. So it stays as one app with clear modules (a modular monolith). There, a function call is still cheaper than a network call.

*When the other choice wins:* split more when teams keep blocking each other's releases, or when one module's load becomes very different from the rest.

### Q4. Why CDC into search instead of catalog-svc writing to OpenSearch directly?

*Asked by Prabhu, arguing the other side on purpose.*

**Reasoning and trade-offs:** Writing directly means a dual write (writing to two places). The database saves, the search write fails or times out, and the two slowly differ without anyone noticing. CDC reads saved changes in order. So the index can be late, but it cannot stay wrong for long.

The cost is a replication slot that keeps old log files if the reader stops. That is why there is an alert at 20 GB.

*When the other choice wins:* for a very small index that is cheap to rebuild every few minutes, a simpler way is enough. Use a direct write or a full rebuild on a timer.

## 7 · The cliffhanger

A quiet morning, much later. Watch for the hint about what comes next.

**Monday 8 March 2027, 10:15.** A year and a day after Drop #1.

Kanchana sends a voice message for the anniversary, and she is mostly laughing. Her cooperative now has 140 weavers. The second weaving shed has a Haat logo painted on its door, a little crooked. Shyam has played the message on the office speakers twice.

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

- Five shards are relaxed, at about 20% CPU.
- One shard is at 91%, because of one key: Yuvan's new "Golden Runner" sneaker. It is shown on every page and lives in one slot on one shard.
- Sharding spread the keys, but not the traffic.
- The core database's orders table is also growing 9% a month, on one primary.

Shyam walks in with a world map printed on large (A3) paper.

> **Shyam:** "Haat goes global. We ship to Indians living abroad: the UK, the US, the UAE and Singapore. The **Black Friday Bazaar**, **26 November 2027**, opens at **midnight in New York**. Yuvan's Golden Runner returns: **60,000 pairs**. Target: **ten million users**."

Bhavani looks at shard-4's CPU line, then at Prabhu.

> **Prabhu:** "One key. Every page. Midnight in New York. Ajay, what's on page 10?"
>
> **Ajay:** "Nothing yet."
>
> **Prabhu:** "Start it."

**→ Next: [Chapter 4 · Twenty-Seven Times](#sc-s1-c4)**

## The maths, step by step

This section works out the connections, the busy row and other key numbers.

**1. Traffic parts.**

- 21,000 + 6,500 + 4,200 + 4,800 + 1,500 = **38,000** origin req/s.
- Writes: 1,600 + 1,500 + 400 = **3,500**.
- Reads: 38,000 − 3,500 = **34,500**.
- Ratio: 34,500 ÷ 3,500 = 9.9, about **10:1**.

**2. Bandwidth.**

- CDN: 2,800 full loads/s × 1.7 MB = 4,760 MB/s.
- In bits: × 8 = 38,080 Mbit/s ≈ **38 Gbit/s**.
- The origin sent about 1.1 Gbit/s, about 3% of the bytes.

**3. The connection sum.**

- Normal start: 24 pods × 4 × 8 = **768**.
- Other clients: 128 + 64 + about 40 = 232, about 230.
- Total: **about 1,000**. Full before the first new pod.
- At 00:00:20: 64 × 32 = **2,048**.
- At 00:03: 120 × 32 = **3,840**.
- On paper, `haat-web` alone breaks at 1,000 ÷ 32 = 31.25, the **32nd pod**.
- With the other clients: (1,000 − 232) ÷ 32 = **24 pods**. That is the normal start itself.

**4. The stampede.**

- 9,000 doorbuster page requests/s, each missing after the delete and running 7 queries.
- 9,000 × 7 = **63,000 queries/s** for one product.
- At 23:59 it was 420/s. So 150 times more.
- With single-flight: **1 rebuild per key per 2 s**, which is 7 queries every 2 s.

**5. The busy row.**

- Limit: 1 ÷ 0.004 s = **250 reserves/s** (244 at the measured 4.1 ms).
- Arriving: 1,500/s.
- The queue grows by 1,500 − 250 = 1,250/s.
- After 10 s, **12,500** would be waiting.
- Each waiting request holds a connection. Only 388 were seen waiting, because most requests could not get a connection at all.

**6. PgBouncer and Little's law.**

- 30,000 transactions/s × 6 ms = **180** busy connections on average.
- A pool of 300 leaves spare room.
- The rehearsal peak of 212 agrees.

**7. Failed requests.**

- 4.1M over 14 minutes (840 s) is about **4,880 a second** on average.
- At the peak: 31% × 38,000 = about **11,800 a second**.
- By cause: 2.3 + 1.2 + 0.6 = **4.1M**.
- Shares: 56% + 29% + 15% = 100%.

**8. Opening again.**

- 10,000 diyas ÷ 200 people let in a second = **50 s**, from 00:29:00 to about 00:29:50.
- The last people let in had reserved by 00:30:04.

**9. Buckets.**

- 16 × 250 = **4,000 reserves/s**.
- Rehearsal: 10,000 in 3.4 s = **2,941/s**, under the limit.
- Gate: 110,000 ÷ 120,000 = **91.7%** refused.

**10. The rehearsal stampede.**

- Deleting 2,400 keys moved database queries from 9,000 to 9,400 a second.
- That is **+4.4%**, compared with a 150 times jump on Mahotsav night.

**11. Cost** (illustrative).

- About $58,000 a month normally.
- About $91,000 in the sale month, for extra servers, CDN data and spare capacity on TV night.

## In plain English

The same night is retold as a sweets counter at a temple on Diwali.

Think of a temple's prasad (blessed sweets) counter at midnight on Diwali.

- **The stampede:** at midnight, an announcer says to empty every plate "so nobody gets yesterday's sweets". The whole queue runs to the kitchen at once.
- **The connection pool:** the temple committee keeps opening more side doors. But there are only so many priests. Each new door brings people who stand at the counter holding a place.
- **The busy row:** the most popular laddoo is on one plate, given out by one priest, one person at a time.

The fix is what an experienced temple does:

- Never empty all the plates. Bring fresh ones while the old ones are still being served.
- Give people numbered tickets outside. Let them in as fast as the priests can manage.
- Split the popular laddoos across sixteen plates with sixteen helpers.

Where this example does not fit: a laddoo needs no payment, and nobody returns a held laddoo after 10 minutes. Software has to put held stock back. That is why the gate needs a "give it back" path that is never skipped.

## Edge cases and exceptions

These cases show where the design can still be caught out.

- **Buckets can say "sold out" too early.** When the last units are spread across 16 buckets, a shopper with an empty bucket must check the others. With very low stock, use one bucket.
- **The gate can let in too many after a Redis switch to backup.** Recent writes can be lost. Postgres's `CHECK` stops the oversell. The cost is some wasted tries.
- **Stale-while-revalidate shows old prices for a short time.** Logged-out pages may be 90 s old. Checkout reads the price from `catalog-svc` when reserving. So an old page cannot sell at the wrong price, but it can disappoint.
- **Transaction pooling breaks session features.** Anything using `SET`, `LISTEN`, `WITH HOLD` cursors or session locks needs a separate session-mode pool. Haat found this when its report job failed at 03:00.
- **The pointer key is a new busy key.** Every request reads `price_version:current`. A copy inside the app, refreshed every second, keeps this load off Redis.
- **The connection budget only counts services in the list.** A cron job or a one-off script that connects directly is not counted. Give each client its own database user (role), and alert on connections per role.
- **`inventory_legacy` is still there.** "Read-only for reports" is only a promise in a ticket. The database does not enforce it.

## How to use this in an interview

This section helps you explain a flash sale design clearly in an interview.

This chapter is the centre of most flash-sale interviews. You will be asked what happens when a million people want one product at midnight. The interviewer wants you to separate three problems that look like one outage.

**Things to say:**

- "There are three failures: a cache stampede, running out of connections and a busy row. Each has its own fix. Waiting for locks can use up connections, so I fix the row and also set a connection budget."
- "Never delete busy cache keys to refresh them. Put a version in the key and prepare it early. Serve the old copy while one request rebuilds, and refresh early."
- "Pods × workers × threads must fit the database. I put a transaction-mode pooler in front, and CI checks the budget against the autoscaler's maximum."
- "A very popular SKU gets a cheap gate to say 'no', split buckets to say 'yes', and a waiting room. The room makes people arrive no faster than the buckets can take."
- "The database rule stays. Everything I add protects it. Nothing replaces it."

| Red flag | Strong answer |
|---|---|
| "Autoscale the app tier", with no connection budget | "Pods × connections per pod ≤ pooler client limit; pooler server pool ≤ 80% of `max_connections`; CI enforces it." |
| Deleting hot cache keys to invalidate | "Keys with versions, prepared early; soft and hard TTLs; one rebuild at a time (single-flight); early refresh by chance." |
| Redis as the inventory system of record | "Redis as a gate to refuse cheaply; Postgres buckets with a `CHECK` as the real record; rebuild the gate from Postgres." |

**Bar-raiser follow-up** (a harder question to test strong candidates): *"Your gate admits a user, then their Postgres reserve fails. A minute later the gate says 'sold out' while Postgres still has 300 units. What happened, and how do you prevent it?"*

**Answer:** The gate subtracted the unit but never got it back. So it counts too few. This is a leak. It happens when the "give it back" step is skipped:

- the service crashed between the gate and Postgres;
- a timeout was treated as success;
- an expiry job updated Postgres but not the gate.

To prevent it, do three things:

- Give the unit back in a `finally` block (code that always runs) on every result that is not success.
- Make expiry jobs update both, Postgres first.
- During a sale, run a job every few seconds that resets the gate to `sum(available)` across buckets minus reserves still running.

Leaking towards "sold out" is the safe direction. That is why the gate is allowed to be wrong, but Postgres is not.

## Mini-challenges

Practise the sums yourself. Open each answer only after you've tried.

> **Mini-challenge:** A service's autoscaler allows up to 50 pods. Each has 3 gunicorn workers × 16 threads, and every thread keeps one database connection. The database allows `max_connections = 2,000`, and nothing else connects to it. How many connections does the maximum need? At which pod count does the database start to refuse them?

<details><summary>Answer</summary>

- Connections per pod: 3 × 16 = **48**.
- At the maximum: 50 × 48 = **2,400**, which is 20% over the limit.
- Break-even: 2,000 ÷ 48 = 41.7.
- 41 pods use 1,968 connections.
- The **42nd pod** (2,016) is the first that cannot get them all.

The service looks fine every day it runs below 42 pods. It fails on the one day it grows: the busiest day. A transaction-mode pooler fixes this. 2,400 client connections can share, for example, 300 server connections if each transaction takes a few milliseconds.

The CI budget check would also have failed the build on the day someone set the maximum to 50.

</details>

> **Mini-challenge:** A product key is read 12,000 times a second. When it expires, rebuilding takes 80 ms and runs 6 queries. With no coalescing, how many database queries happen in the first 80 ms after expiry? How many with single-flight?

<details><summary>Answer</summary>

- Requests arriving during the 80 ms rebuild: 12,000 × 0.08 = **960**.
- With no coalescing, every one misses and rebuilds.
- Queries: 960 × 6 = **5,760** in 80 ms. That is 72,000 queries a second for one key.
- With single-flight: one request takes the lock and rebuilds, so only **6** queries. The other 959 read the old copy or wait briefly.

That is 960 times fewer. Also, without coalescing, 960 rebuilds slow the database. So each rebuild takes longer than 80 ms, more requests arrive during it, and the stampede grows by itself. If 2,400 keys expire together, multiply by the number of busy ones.

</details>

> **Mini-challenge:** A very popular SKU is split into 8 buckets. Each reserve transaction holds its bucket's row lock for 5 ms. What is the reserve limit? How long does it take to sell 20,000 units if tries arrive faster than the limit and every reserve succeeds?

<details><summary>Answer</summary>

- One bucket: 1 ÷ 0.005 = **200 reserves a second**.
- Eight buckets: 8 × 200 = **1,600 reserves a second**.
- Time to sell 20,000: 20,000 ÷ 1,600 = **12.5 s**.

Compare one row at 200 a second: 20,000 ÷ 200 = 100 s, with a queue that keeps growing. With 16 buckets you get 3,200 a second and 6.25 s. But this works only if requests arrive no faster than the limit, using a waiting room or an entry rate.

If not, every bucket gets its own queue and connections fill up again. Buckets raise the limit. Entry control keeps you under it.

</details>

## Check your understanding

1. **What are PgBouncer's three pool modes, and which features break in transaction mode?**

<details><summary>Answer</summary>

- **Session mode:** a client keeps one server connection while it stays connected.
- **Transaction mode:** a client gets a server connection only for one transaction.
- **Statement mode:** like transaction mode, but transactions with more than one statement are not allowed.

Transaction mode breaks things that need a lasting session: `SET`/`RESET`, `LISTEN`, `WITH HOLD` cursors, SQL-level `PREPARE` and session-level advisory locks. Django also needs `DISABLE_SERVER_SIDE_CURSORS = True`.

</details>

2. **Why does a single inventory row have a hard ceiling, and what is it at a 4 ms lock hold?**

<details><summary>Answer</summary>

Changes to one row happen one at a time. Each reserve must wait for the one before it to save and release the lock. The limit is 1 ÷ hold time, so 1 ÷ 0.004 = 250 reserves a second.

More CPUs do not change this. Above that, a queue forms, and every waiting request holds a connection. That is how one busy row uses up all the connections.

</details>

3. **What happens if Redis Cluster fails over and the doorbuster gate loses its last second of decrements?**

<details><summary>Answer</summary>

The gate now thinks more units are left than there are, so it lets more people try. Their reserves reach Postgres, where the `CHECK (available >= 0)` rule on the buckets refuses the extra ones.

There is no oversell, only wasted tries, and some people hear "sorry, sold out" after the gate said "yes". A job resets the gate from Postgres. Postgres is the record. The gate only filters.

</details>

4. **What happens if the price-flip job's 23:50 pre-warm fails silently, and the pointer flips at 00:00 anyway?**

<details><summary>Answer</summary>

Every reader builds a `prod:v4:{id}:p{version}` key that does not exist. So every request misses, and the stampede comes back in a new way. Single-flight and the soft and hard TTLs limit it to one rebuild per key, but 2,400 empty keys at midnight still hurt.

Before switching, the job should check that all keys (or at least the busy ones) were written. If not, it should not switch.

</details>

5. **For a product with 40 units and 30 attempts a second, would you use 16 buckets or one row? Why?**

<details><summary>Answer</summary>

One row. At 30 tries a second, one row with a 4 ms hold uses 30 ÷ 250 = 12% of its limit. So there is no waiting problem to solve.

Sixteen buckets would have 2–3 units each. They would empty unevenly, say "sold out" wrongly and need extra checks. Use buckets only for SKUs with more tries than one row can handle.

</details>

6. **To stop the midnight stampede, would you choose versioned keys with a pointer flip, or stale-while-revalidate alone? Why?**

<details><summary>Answer</summary>

Keys with versions, prepared early, plus stale-while-revalidate. After a delete, stale-while-revalidate alone has no old copy to show, so the first wave still goes to the database. If the new keys are prepared at 23:50, the new prices are already cached when the pointer switches, so nothing misses.

Stale-while-revalidate and single-flight then handle normal expiry. Use both. Versioned keys handle the planned change.

</details>

7. **Quick calculation: 30,000 transactions a second, each holding a server connection for 6 ms. How many server connections are busy on average?**

<details><summary>Answer</summary>

Little's law: L = λW = 30,000 × 0.006 = **180** busy server connections on average. A PgBouncer pool of 300 covers that, with about 67% spare for sudden peaks. If transactions slow to 12 ms under load, the same rate needs 360, which is more than the pool.

So plan the pool size for the slow case too.

</details>

8. **Quick calculation: 64 pods × 4 workers × 8 threads, plus 232 connections from other clients. How far over `max_connections = 1,000`?**

<details><summary>Answer</summary>

- Pods: 64 × 4 × 8 = 2,048.
- Plus 232 = **2,280** connections wanted.
- Over the limit by 2,280 − 1,000 = **1,280**.

So 1,280 connection tries are refused, about 56% of all wanted. By chance, this is the same as the share of Mahotsav failures caused by refused connections (56%).

</details>

## Key takeaways

- **Never delete a busy key at peak time.** Put versions in keys, prepare them early, switch a pointer, and let soft TTLs and single-flight handle normal expiry.
- **Do the connection sum with the autoscaler's maximum,** including every other client. Then put a transaction-mode pooler in front and check the budget in CI.
- **Waiting for locks becomes running out of connections.** Waiting requests hold connections. One busy row can break pages that never use it.
- **A busy row's limit is 1 ÷ lock time.** Buckets raise it. A gate keeps most tries away. A waiting room keeps arrivals under it.
- **Put a gate before the real data.** A cheap "no" first. The final "yes" is protected by a database rule.
- **Split only where parts behave differently.** Catalog, search, inventory and checkout earned their own services. The rest stayed one app.
- **The data stayed correct.** Zero oversold on the worst night so far, because March's rule was still the last protection.

## What next?

- **Next:** [Chapter 4 · Twenty-Seven Times](#sc-s1-c4): midnight in New York, one featured sneaker, and retries at every layer.
- **Deep dive:**
  - [The cache stampede (thundering herd)](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd)
  - [Sizing the pool](#db-postgres-scale/h-sizing-the-pool)
  - [The virtual waiting room and the lottery](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery)
  - [Modular monolith and bounded contexts](#dp-modular-monolith-ddd)
- **Challenge the team:**
  - Which of your timed jobs runs at exactly midnight, and what does it delete?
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
