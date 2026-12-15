---
title: Haat · Ch 2 · The replica remembers
track: The Scale Chronicles
date: 2026-12-15
summary: A cricketer's signature drop brings 4,200 requests a second to Haat, and an origin-served image path saturates one network card while a lagging read replica tells 304 buyers they haven't ordered, so they order again.
---

## In short

Six weeks after its first oversell, Haat prepares properly for a cricketer's 2,000-pair drop: fewer queries per page, an index, a bigger database, a read replica, four app servers and a CDN. At noon on drop day, 42,000 people arrive. Two things break at once.

First, a landing page built by an agency links its images to Haat's own server rather than the CDN, so one 2 Gbit/s network card is asked for 6.16 Gbit/s. Second, every database read, including "has this person already bought?" and "show me my orders", goes to a replica running 11 seconds behind. Buyers who have just paid see an empty order list, and the limit check can't see their order either. They buy again: 304 duplicate orders.

The fix: correctness reads go to the primary, with read-your-writes for everything else; a database table enforces one pair per person; and every image is served by the CDN.

| Scale card | Value |
|---|---|
| Users | 150,000 registered; 96,000 active on drop day; 42,000 concurrent |
| Peak RPS | 4,200 dynamic at origin, plus 1,400 image requests |
| Data | 6.2 GB PostgreSQL; 41 GB of media |
| Latency target | product page p95 600 ms; checkout reserve p95 800 ms |
| Monthly cost | about $3,900 before, about $6,400 after (illustrative) |

**You'll learn:**

- why "send reads to the replica" is a correctness decision, not just a capacity one;
- how to prove a read-after-write anomaly from logs, LSNs and replay timestamps;
- how read-your-writes routing and lag-aware ejection work in practice;
- why business limits belong in a database constraint, not a `SELECT … exists()`;
- how CDN cache keys, immutable assets and origin URLs decide whether your NIC survives.

> **Related tracks:** [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them) · [CDNs and the edge](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer) · [The five caching patterns](#sd-caching/h-3-the-five-caching-patterns) · [Vertical vs horizontal scaling](#sd-scaling/h-vertical-vs-horizontal-scaling-a-bigger-truck-or-more-trucks)

## Previously on Haat

Drop #1 sold 263 pairs of Kanchana's ikat sneakers when only 200 existed. A lost update, a payment call inside a transaction and an admin form that wrote back stale stock were proved and fixed: a guarded decrement, a `CHECK (available >= 0)` constraint, reserve → pay → confirm with 10-minute holds, a hosted payment page and an idempotent webhook handler. Drop #2 went 150 for 150.

Then Shyam burst in with Yuvan Malhotra, a cricketer with 9 million followers, and a 2,000-pair signature collab. Ajay's calculator said 4,000 requests a second, 1,700% of the database, and 6.4 Gbit/s of images through one network card. Janaki pointed out the product page ran forty-three queries on mobile, not forty-one. Bhavani's calendar filled with "Yuvan Drop: Capacity Review, Day 1 of 42."

## 1 · The scene and the scale numbers

**Sunday 24 May 2026, 11:58. The co-working space in Bengaluru, now a whole rented floor corner.**

It is Day 41 of Bhavani's 42-day calendar invite. She is now full-time, and on her second tumbler of filter coffee. On the big screen, 31,000 people are watching a countdown on `haat.shop/yuvan`. Every dashboard is green.

Yuvan announced the drop on his channel last night: 2,000 pairs of the **Yuvan × Kanchana Ikat Signature** (product 2041, drop 7, nine sizes), ₹7,499, **one pair per person**, opening at noon. The T20 league final starts in the evening; for one afternoon, the country's attention is on cricket and on this.

Shyam is not pacing this time. He is sitting very still, which Janaki finds more alarming.

"Forty-one days," Prabhu says. "We did the obvious things. All of them were reasonable. Let's see which one was wrong."

| Metric | Value |
|---|---|
| Registered users | 150,000 (118,000 signed up in the 10 days after the announcement) |
| Daily active users | about 9,000 on a normal May day; **96,000** on drop day |
| Peak concurrent shoppers | **42,000** at 12:01 |
| Peak dynamic RPS at origin | **4,200** = product page HTML 2,100 + landing JSON API 1,200 + stock-badge polling 600 + checkout/reserve 220 + My orders and order status 80 |
| Origin image requests | 350 first loads/s × 4 heroes = **1,400 req/s**, all to web-1 |
| Read/write ratio | 3,980 : 220 ≈ **18:1** by requests |
| Data | DB 6.2 GB (31,000 orders before the drop); media 41 GB |
| Payload sizes | product HTML 64 KB; drop JSON 18 KB; hero JPEG 550 KB × 4 = 2.2 MB per landing load |
| Bandwidth | origin image demand 350/s × 2.2 MB = 770 MB/s = **6.16 Gbit/s**, against web-1's **2 Gbit/s** NIC cap (illustrative); CDN egress peak about 3.1 Gbit/s |
| Replication lag | `replay_lag` average **11.4 s** (12:00:30–12:05), peak **19.2 s** at 12:01:40 |
| Latency SLO (first written) | product page p50 150 / p95 600 / p99 1,200 ms; checkout reserve p95 800 ms |
| Latency during the incident | landing page p95 **14.2 s**; checkout p95 **9.8 s** |
| Availability target | 99.5% monthly (first written SLO) |
| Team | 8: Janaki, Prabhu, Ajay, Bhavani (now full-time) and four new hires |
| Monthly cost | about $3,900 before; about $6,400 after Phase B (illustrative) |

**The business goal:** 2,000 pairs to 2,000 different fans, with no oversell and no mess. Yuvan's manager has said, twice, that Yuvan "reads his mentions".

## 2 · The architecture before it breaks

The team had six weeks and did the obvious things.

1. **The N+1 product page.** The page ran 41 queries (43 on mobile), because each of 9 sizes × 4 images, plus the cooperative and the reviews, was loaded lazily. Ajay added `select_related` (a SQL join for foreign keys) and `prefetch_related` (one extra query per relation), and the page dropped to **7 queries**.
2. **The seq-scan COUNT.** The "1,284 sold!" badge ran `SELECT COUNT(*) FROM orders_order WHERE product_id = …` as a sequential scan; PostgreSQL's `count(*)` has to visit rows to check visibility. They added `CREATE INDEX CONCURRENTLY orders_order_product_id_idx`, which builds without locking out writes. The count now takes 0.3 ms via an index-only scan.
3. **Vertical scaling.** The primary went from 2 vCPU / 8 GB to **16 vCPU / 64 GB**, with `max_connections = 400`. One online resize caused a **38 s** failover blip on a quiet Tuesday. That's what Haat observed; check your own provider's docs.
4. **A read replica.** One replica, 4 vCPU / 16 GB, smaller "because it only does reads". Janaki wrote a Django database router that sends **every** read to it.
5. **Horizontal app tier.** **Four app VMs** (8 vCPU each; gunicorn 4 × 8 = 32 slots; 128 slots in total) behind an L7 load balancer. Sessions are still Django's database-backed sessions.
6. **A CDN.** It serves `static.haat.shop` (JS and CSS) and `media.haat.shop`, whose origin is web-1's `/media`. The files still live on **web-1's disk**; web-2 to web-4 `proxy_pass` `/media/` to web-1, a hack from week 2. A template tag, `{% cdn %}`, rewrites image URLs in **HTML only**.
7. **Yuvan's landing page.** An agency built a swipe-up page, `haat.shop/yuvan`. It calls the JSON API `GET /api/v1/drops/7/`, which returns `ImageField.url`: absolute **origin** URLs like `https://haat.shop/media/p/2041/hero-1.jpg`. Nobody owned this path.

There's also a new rule for this drop, one pair per person, checked in the reserve transaction with `orders.filter(user=u, drop=7, state__in=[PENDING_PAYMENT, PAID]).exists()`.

```mermaid
flowchart LR
  S["42,000 shoppers"] --> CDN["CDN<br/>static.haat.shop, media.haat.shop<br/>used by HTML only"]
  S -->|"landing page images:<br/>origin URLs"| LB["L7 load balancer"]
  CDN -->|"cache miss"| W1
  LB --> W1["web-1<br/>32 slots, 2 Gbit/s NIC<br/>41 GB of media on disk"]
  LB --> W24["web-2 to web-4<br/>32 slots each"]
  W24 -->|"proxy_pass /media/"| W1
  W1 -->|"writes"| P["Primary PostgreSQL<br/>16 vCPU, 64 GB"]
  W24 -->|"writes"| P
  W1 -->|"EVERY read, incl. sessions<br/>and the limit check"| R["Replica<br/>4 vCPU, 16 GB, async"]
  W24 -->|"EVERY read"| R
  P -.->|"WAL stream"| R
  J["jobs workers<br/>SKIP LOCKED"] --> P
  PSP["Payment provider<br/>hosted page, webhooks"] -->|"webhook: PAID"| LB
```

**The hot path, step by step:**

1. The landing page fetches `GET /api/v1/drops/7/` (18 KB of JSON), which costs 3 queries.
2. It then loads 4 hero images from `https://haat.shop/media/…`, **bypassing the CDN**. Each lands on web-1, directly or proxied.
3. The shopper taps **Buy now**. The reserve transaction runs on the primary, **but** the per-customer limit check inside it is a read, so the router sends it **to the replica**.
4. The browser goes to the provider's hosted page; the shopper pays.
5. The webhook marks the order PAID on the primary.
6. The browser returns to `/orders/`, which is read **from the replica**.

The router that made steps 3 and 6 go wrong is eight lines:

```python
# haat/routers.py
class PrimaryReplicaRouter:
    def db_for_read(self, model, **hints):
        return "replica"          # every read, including "has this user already bought?"

    def db_for_write(self, model, **hints):
        return "default"

    def allow_relation(self, obj1, obj2, **hints):
        return True
```

```text
What "replica 11 s behind" means for one buyer

 primary  --[reserve 12:00:52]--[PAID 12:00:58]--------->
 replica  -------------------[shows 12:00:49.9]--------->
                                    |
 buyer reads My orders at 12:01:01 -+-> 0 rows
```

## 3 · The mistake and the war room

### The mistake

**Janaki's read router.** It was a reasonable decision. Primary CPU was the scary number in Ajay's cliffhanger maths, and "reads go to replicas" is the textbook move. But PostgreSQL's streaming replication is asynchronous by default: the docs describe a small delay between commit on the primary and visibility on the standby, typically under a second in normal conditions. Under Haat's drop load, with a 4-vCPU replica serving 18,300 queries a second, it was eleven. The system allowed **correctness reads** (the per-customer limit, My orders, the session lookup) to be served from a copy of the past.

**A second mistake, which nobody owned:** the agency landing page used origin image URLs, so the CDN everyone had paid for was skipped by the busiest page of the year.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 11:58:00 | 31,000 people on the `/yuvan` countdown. Dashboards green. Bhavani's second tumbler. |
| 12:00:00 | Drop opens. Yuvan posts "LIVE NOW". |
| 12:00:09 | 4,200 dynamic req/s. web-1 NIC transmit **1.98 Gbit/s, flat**. |
| 12:00:21 | Alert: `HaatLB: backend web-1 unhealthy (2/3 health checks failed)` |
| 12:00:35 | Landing p95 **14.2 s**. Checkout p95 **9.8 s**. |
| 12:00:48 | Replica `replay_lag` 8.6 s. No alert is configured for it. |
| 12:01:05 | `@sneakerhead_blr`: "paid ₹7,499 and My Orders says I have NO orders?? trying again" |
| 12:01:20 | 1,870 users bounced to the login page. Sessions are read from the replica, and their new session rows haven't arrived. |
| 12:01:34 | SOLD OUT: 2,000 reserved, 94 seconds after opening. |
| 12:02:10 | PagerDuty: `LandingLatencyP95 > 3000 ms for 2m` |
| 12:03:00 | **Shyam, in Slack:** "Yuvan's manager is on the phone. People are posting two charges for one pair. Is the payment provider broken?" |
| 12:04:30 | Support inbox: 640 emails. |
| 12:05:20 | Kanchana, voice note: "We sold two thousand? Good. We and four partner cooperatives wove two thousand." Pause. "Why does the sheet have the same names twice?" |
| 12:06:00 | Hotfix: correctness reads pinned to the primary. |
| 12:09:00 | `MEDIA_URL` for the API switched to `media.haat.shop`. Origin image traffic falls 96%. |
| 12:20:00 | Primary resized from 16 to 32 vCPU. 38 s write blip. |
| 12:31:00 | Replica lag under 1 s. |

### The war room

```plaintext
[TRIGGERED] LandingLatencyP95 > 3000 ms for 2m
Service: haat-web · Urgency: high · 12:02:10 IST · Assigned: bhavani.menon
```

```plaintext
#incident-drop-07

bhavani.menon   12:02  I'm incident commander. ack'd LandingLatencyP95. web-1 marked unhealthy
                       by the LB at 12:00:21, NIC flat at 1.98 Gbit/s. everything else: later.
prabhu.rao      12:02  Two incidents, one timeline. Pipes first, money second.
ajay.nair       12:02  why is web-1 doing 2 Gbit/s, the images are on the CDN??
janaki.iyer     12:03  they're on the CDN *in the templates*
shyam.k         12:03  Yuvan's manager is on the phone. People are posting two charges for one
                       pair. Is the payment provider broken?
bhavani.menon   12:03  shyam: noted, it's on the board as incident #2. please stay in thread
shyam.k         12:03  he says Yuvan "reads his mentions"
prabhu.rao      12:03  Tell him Yuvan's mentions are being read by four engineers right now.
ajay.nair       12:04  but why would anyone order twice on purpose?
prabhu.rao      12:04  They didn't. We told them they hadn't ordered.
bhavani.menon   12:04  replay_lag on the replica: 11.4s. there is no alert for this. of course
                       there is no alert for this
bhavani.menon   12:05  the replica isn't broken. it's a time machine. it shows you the past,
                       eleven seconds at a time 🕰️
janaki.iyer     12:05  pinning limit check + /orders + sessions to primary. PR in 60s
bhavani.menon   12:05  tumbler #3 ☕. go.
shyam.k         12:05  Kanchana says the sheet has the same names twice
bhavani.menon   12:06  we know, Shyam. that's the second incident. we're on it.
```

## 4 · Live debugging

**12:10. The hotfixes are in; the bleeding has slowed.** Bhavani is on her fourth tumbler. Prabhu stands at the whiteboard. "Rule one: no theories without a graph. Two incidents. Pipes first."

### Step 1 · Why is web-1's network card flat? (Bhavani)

```bash
$ sar -n DEV 1 3 | grep eth0
12:00:31  eth0   rxpck/s 61210   txpck/s 171880   rxkB/s 4120   txkB/s 247800
12:00:32  eth0   rxpck/s 60894   txpck/s 172011   rxkB/s 4098   txkB/s 247650
$ nstat TcpRetransSegs        # counts since the previous run, 1 s earlier
TcpRetransSegs                  18400              0.0
```

247,800 kB/s × 8 is about **1.98 Gbit/s**: the card is at its cap and dropping packets, which shows up as 18,400 retransmitted segments a second. The nginx JSON access log says where the bytes go:

```bash
$ jq -s 'group_by(.uri | startswith("/media/p/2041/"))
         | map({media_2041: (.[0].uri | startswith("/media/p/2041/")),
                gb: ((map(.bytes_sent) | add) / 1e9)})' access-12-00.json
[ {"media_2041": false, "gb": 4.4}, {"media_2041": true, "gb": 69.9} ]
$ jq -r 'select(.uri | startswith("/media/p/2041/")) | .http_referer' access-12-00.json \
    | sort | uniq -c | sort -rn | head -1
 412880 https://haat.shop/yuvan
```

That's 69.9 of 74.3 GB in five minutes: **94%** of web-1's bytes are `/media/p/2041/*`, and the referer is the landing page.

### Step 2 · Why does /media hit the origin at all? (Ajay)

```bash
$ curl -s https://haat.shop/api/v1/drops/7/ | jq '.hero_images'
[
  "https://haat.shop/media/p/2041/hero-1.jpg",
  "https://haat.shop/media/p/2041/hero-2.jpg",
  "https://haat.shop/media/p/2041/hero-3.jpg",
  "https://haat.shop/media/p/2041/hero-4.jpg"
]
```

"The `{% cdn %}` tag only rewrites templates," Ajay says. "The API returns `ImageField.url`, which is built from `MEDIA_URL`, which is the origin. The agency used the API." The 12:09 fix set a separate `API_MEDIA_URL` to the CDN host.

### Step 3 · How many duplicates? (Janaki)

```sql
SELECT n, count(*) FROM (
  SELECT user_id, count(*) n FROM orders
  WHERE drop_id = 7 AND state = 'PAID' GROUP BY 1) t
WHERE n > 1 GROUP BY n;

 n | count
---+------
 2 |   286
 3 |     9
```

286 people have two orders, and 9 have three. Extra orders: 286 × 1 + 9 × 2 = **304**. Distinct buyers: 2,000 − 304 = **1,696**.

### Red herring: the CDN is caching My orders

Ajay's first theory is the CDN: maybe `/orders/` was cached and served someone an old empty page.

```bash
$ curl -sI https://haat.shop/orders/ -H "Cookie: sessionid=..." | grep -iE 'cache-control|cache-status'
cache-control: private, no-store
cache-status: BYPASS
```

The response says `private, no-store`, the CDN log says `BYPASS` for every `/orders/` request, and the origin access log has every one of them. The empty pages were generated by Haat, fresh, at the moment of asking. **Ruled out.**

### Red herring: the payment provider double-charged

Shyam's theory, from the phone call. Janaki checks:

```sql
SELECT count(*) AS extra_orders, count(DISTINCT charge_id) AS charges,
       count(DISTINCT checkout_session_id) AS hosted_sessions
FROM orders WHERE drop_id = 7
  AND id IN (SELECT order_id FROM duplicate_orders_d7);   -- the 304 extras from Step 3

 extra_orders | charges | hosted_sessions
--------------+---------+-----------------
          304 |     304 |             304
```

Every extra order has its own charge and its own hosted-page session. Webhook delivery p95 was 1.1 s, and every order was PAID on the primary within 7 s of its charge. **Ruled out.** Prabhu, echoing March: "Every charge was a real person pressing a real button."

### Step 4 · Why is the replica eleven seconds behind? (Prabhu)

```sql
-- on the primary
SELECT application_name, state, write_lag, flush_lag, replay_lag
FROM pg_stat_replication;

 application_name |   state   |    write_lag    |    flush_lag    |   replay_lag
------------------+-----------+-----------------+-----------------+-----------------
 replica-1        | streaming | 00:00:00.004112 | 00:00:00.006390 | 00:00:11.412870
```

The WAL arrives and is flushed within milliseconds; **replaying** it is what's 11.4 s behind. The replica's CPU is 99%, and `pg_stat_statements` on it shows about **18,300 queries a second**: 2,100 product pages × 7 queries, plus 1,200 landing API calls × 3, all routed to a 4-vCPU box "because it only does reads". The replica's CPU and I/O are saturated by read traffic, and replay competes for the same machine.

### Step 5 · Proving read-after-write (Prabhu and Ajay)

Ajay picks one duplicate buyer, `u_88123`, and stitches the access log, the order table and the replica's replay timestamp together:

```plaintext
12:00:52.110  POST /checkout   u_88123  primary: reserve committed, order 7-001842
12:00:58.4    webhook PAID     7-001842 primary
12:01:01.0    GET  /orders/    u_88123  routed to replica-1
              replica pg_last_xact_replay_timestamp() = 12:00:49.9   -> 0 rows
12:01:09.3    POST /checkout   u_88123  limit check routed to replica-1
              replica pg_last_xact_replay_timestamp() = 12:00:51.3   -> 0 prior orders
              (missed order 7-001842 by 0.8 s)                       -> allowed
12:01:09.9    reserve committed on primary, order 7-001977
```

```mermaid
sequenceDiagram
  participant U as Buyer u_88123
  participant W as Django
  participant P as Primary
  participant R as Replica, 11 s behind
  U->>W: POST checkout at 12:00:52
  W->>P: reserve, order 7-001842
  Note over P,R: replica still shows 12:00:49.9
  U->>W: GET My orders at 12:01:01
  W->>R: SELECT orders for u_88123
  R-->>W: 0 rows
  W-->>U: You have no orders
  U->>W: POST checkout again at 12:01:09
  W->>R: limit check, any active order
  R-->>W: none found
  W->>P: reserve, order 7-001977
```

"There it is," Prabhu says. "The replica isn't wrong. It's *early*. It's telling the truth about 12:00:49.9."

> **Wait, why this?** *"Why not make the replica synchronous, so it's never behind?"* — Ajay
>
> **Reasoning and trade-offs** (Prabhu):
> - A synchronous standby makes every commit wait for the standby's acknowledgement. That adds a network round trip to every write, during a drop, when writes matter most.
> - If the standby stalls, primary writes stall with it. You've coupled your write availability to your read box.
> - "Flushed on the standby" isn't "visible to queries on the standby". To guarantee visibility you need the apply-level setting, which waits for replay and costs more. Check the PostgreSQL docs for the `synchronous_commit` levels before relying on any of them.
> - Routing the few correctness reads to the primary costs about 9% primary CPU. Making everything synchronous costs latency on every write.
> - *When the alternative would win:* when you need zero data loss for writes on failover (RPO 0), or when nearly every read is a read-after-write, so the replica would have to be current anyway.

### The root cause

Two independent faults shared one timeline.

**Pipes:** the agency page used origin image URLs. 350 first loads a second × 2.2 MB = 6.16 Gbit/s of demand met a 2 Gbit/s card on web-1. The load balancer marked web-1 unhealthy; its share of traffic piled onto web-2 to web-4, which proxied `/media/` straight back to web-1.

**Money:** every read, including correctness reads, went to an asynchronous replica that was 11.4 s behind on average.

| Path | Duplicates | Evidence |
|---|---|---|
| Re-bought after My orders (replica) showed nothing | **251** | Access log: a `GET /orders/` between the two checkouts |
| Double tap during the 9.8 s checkout; the client made a new idempotency key per tap | **53** | Two `POST /checkout` within 3 s, with different keys |
| **Total** | **304** | 251 + 53 |
| **Common enabler** | | The per-customer limit check read from the replica. Had it read the primary, it would have stopped the re-buys and most double taps; only a constraint stops two truly simultaneous taps (see Phase B). |

"Janaki's router was the textbook answer," Prabhu says. "The textbook just has a footnote: *for reads that can tolerate the past*. Nobody wrote the footnote into the code."

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 12:06 | Hotfix: the limit check, My orders, order status and the session engine read from `"default"` | Primary CPU +9%. A one-off patch, not a policy. |
| 12:09 | `API_MEDIA_URL=https://media.haat.shop/`, then restart | The CDN's origin is still web-1's disk, a single point. No WebP. |
| 12:14 | Load balancer health check made less sensitive for web-1 (3 of 3 failures instead of 2 of 3) | Masks a genuinely sick node for longer. |
| 12:20 | Primary resized from 16 to 32 vCPU | 38 s write blip (observed). The last size in the current tier (illustrative). |
| 12:40 | Try `CREATE UNIQUE INDEX CONCURRENTLY … (user_id, drop_id) WHERE state IN ('PENDING_PAYMENT','PAID')` | It **fails**, because duplicates already exist, and leaves an INVALID index that must be dropped (check the current docs). Lesson: add the constraint *before* the data. |
| 13:30 | 304 refunds through the provider API, each with idempotency key `refund:{order_id}`; released pairs go to a second-chance waitlist | Manual review of the 9 triple orders. |
| 18:00 | Shyam's public apology, and Yuvan's video thanking fans | — |

**The 12:06 hotfix**, written in 60 seconds and reviewed in 30:

```python
# haat/routers.py (hotfix, 12:06)
CORRECTNESS_MODELS = {"sessions.Session", "orders.Order", "orders.Reservation"}

class PrimaryReplicaRouter:
    def db_for_read(self, model, **hints):
        if model._meta.label in CORRECTNESS_MODELS:
            return "default"            # anything a buyer acts on comes from the primary
        return "replica"
```

The 12:40 attempt, and what it left behind:

```sql
CREATE UNIQUE INDEX CONCURRENTLY orders_one_per_drop
    ON orders (user_id, drop_id) WHERE state IN ('PENDING_PAYMENT', 'PAID');
-- ERROR:  could not create unique index "orders_one_per_drop"
-- DETAIL: Key (user_id, drop_id)=(88123, 7) is duplicated.

SELECT indexrelid::regclass, indisvalid FROM pg_index
 WHERE indexrelid = 'orders_one_per_drop'::regclass;
--  orders_one_per_drop | f        <- INVALID, still maintained on writes; drop it
DROP INDEX CONCURRENTLY orders_one_per_drop;
```

### Phase B · The permanent fix

Two sprints, done by **Friday 5 June 2026**.

**Design goals:** correctness reads never see the past; one pair per person enforced by the database; a double tap can never create two orders; images never touch an app server; anonymous pages are cached at the edge; and every new failure mode gets an alert before the next drop.

**1. Images.**

- Move all media to object storage, with `media.haat.shop` as the CDN origin, behind an **origin shield** (a tiered cache: edge locations ask one upper tier, and only that tier asks the origin).
- Content-hashed names such as `p/2041/hero-1.5f3a9c.webp`, served with `Cache-Control: public, max-age=31536000, immutable`. RFC 8246's `immutable` tells clients not to revalidate while the response is fresh; a new image gets a new name.
- WebP derivatives. Google reports lossy WebP is 25–34% smaller than comparable JPEG at the same quality, so page weight falls from 2.4 MB to **1.7 MB**.
- `ImageField` URLs are always CDN URLs, in HTML **and** the API. One setting, one owner.

**2. Anonymous HTML at the CDN.**

- `Cache-Control: public, max-age=30` for logged-out product pages. No `stale-while-revalidate` yet.
- The cache key **ignores `utm_*`, `fbclid` and `gclid`**. Many CDNs key on the full URL including the query string by default, so every unique click ID is a cache miss. How you exclude parameters varies by product and plan: on one major CDN custom cache keys are an enterprise feature, while Azure Front Door's Standard and Premium tiers offer "Ignore Specified Query Strings". Check yours.
- Responses for logged-in users bypass the cache. Personal bits, such as the cart count, come from a 1 KB JSON call.

**3. Redis** (one primary plus one replica, 8 GB).

| Key | Contents | TTL |
|---|---|---|
| `prod:v3:{product_id}` | 9 KB of product JSON | 300 s ± 10% jitter (cache-aside) |
| `stockbadge:{sku}` | display-only count | 2 s |
| `session:{key}` | the session | 14 days (sessions move out of Postgres) |

```python
# catalog/cache.py: cache-aside
def get_product(product_id):
    key = f"prod:v3:{product_id}"
    blob = redis.get(key)
    if blob is not None:
        return json.loads(blob)
    data = build_product(product_id)                 # 7 queries, replica is fine here
    ttl = int(300 * random.uniform(0.9, 1.1))        # jitter so keys don't expire together
    redis.set(key, json.dumps(data), ex=ttl)
    return data
```

**4. A read-routing policy**, written down, with a test per rule:

- **Correctness reads always go to the primary:** limits, stock, order state, sessions, and anything the user is about to act on.
- **Read-your-writes:** after any write, the session stores `last_write_lsn` from `pg_current_wal_lsn()`. A later read may use a replica only if that replica's `pg_last_wal_replay_lsn()` has passed it; otherwise it goes to the primary.
- **Lag-aware ejection:** a replica leaves the pool when `replay_lag > 2 s`.
- **Capacity:** replica-1 grows from 4 to **16 vCPU**, and a second 16-vCPU replica joins it. The primary settles on a 32 vCPU / 256 GB memory-optimised size with `max_connections = 1,000`.

```python
# haat/routers.py (Phase B)
class ReadYourWritesRouter:
    def db_for_read(self, model, **hints):
        if model._meta.label in CORRECTNESS_MODELS:
            return "default"
        req = current_request()                      # set by middleware
        lsn = req.session.get("last_write_lsn") if req else None
        for alias in healthy_replicas():             # replay_lag < 2 s, refreshed every 500 ms
            if lsn is None or replay_lsn(alias) >= lsn:   # cached for 100 ms per replica
                return alias
        return "default"                             # nobody has caught up: use the primary
```

`replay_lsn(alias)` runs `SELECT pg_last_wal_replay_lsn()` on the replica, cached for 100 ms so it doesn't double every read. The comparison is safe in one direction: a cached value is always older than the truth, so a stale cache can only send a read to the primary unnecessarily, never to a replica that's behind.

**5. Entitlements, enforced by the database.**

```sql
CREATE TABLE drop_entitlements (
  drop_id  bigint NOT NULL,
  user_id  bigint NOT NULL,
  order_id uuid   NOT NULL,
  PRIMARY KEY (drop_id, user_id)
);
-- inserted in the SAME reserve transaction as the stock decrement:
INSERT INTO drop_entitlements (drop_id, user_id, order_id) VALUES (:drop, :user, :order_id);
-- a second attempt gets a unique violation → "you already have one"
```

Expiry and refunds delete the entitlement in the same transaction that releases the stock, so a buyer whose hold lapsed can try again.

> **Wait, why this?** *"Why a whole table for 'one pair per person'? Can't the code just check whether they've bought?"* — Shyam
>
> **Reasoning and trade-offs** (Prabhu):
> - "Check, then insert" is March's check-then-act again. Two requests can both see "no order", from a replica or even from the primary, if they run at the same moment.
> - A primary key makes the database refuse the second row however the requests interleave, whichever server or replica the check ran on.
> - It also survives the next bug: a new endpoint, a retry, a mobile app that forgets the rule.
> - The cost is one tiny insert per reserve and a table that's mostly ignored between drops.
> - *When the alternative would win:* when the limit is soft, such as a marketing "max 5 per customer", where an occasional breach is cheaper than a hot table on every checkout.

**6. A server-side idempotency key.** The checkout page carries `chk_key = HMAC(secret, user_id || drop_id)`, and `orders.idempotency_key` is UNIQUE. A double tap, or a retry from a flaky mobile network, collapses into one order. The client can no longer mint a fresh key per tap.

**7. Async queues.** Celery on Redis takes fire-and-forget work: emails, image derivatives and search refreshes. The Postgres `jobs` table stays for transactional jobs such as reservation expiry, which must exist exactly when the reservation commits.

**8. App tier.** The monolith moves to a managed Kubernetes cluster: **12 pods** baseline, an HPA (horizontal pod autoscaler) up to **40**, gunicorn 4 × 8 threads per pod, and `CONN_MAX_AGE = 60` so each thread keeps its database connection for a minute instead of reconnecting per request.

**9. Alerts.** `replay_lag > 2 s`; NIC transmit above 70% of the cap; CDN hit ratio under 90% for assets; and duplicate-entitlement violations per minute (a few are normal; a flood means a client bug).

### The architecture after the fix

```mermaid
flowchart LR
  S["Shoppers"] --> CDN["CDN with origin shield<br/>immutable WebP, anonymous HTML 30 s<br/>key ignores utm, fbclid, gclid"]
  CDN -->|"media misses"| OBJ["Object storage<br/>41 GB media"]
  CDN -->|"dynamic and logged-in"| LB["L7 load balancer"]
  LB --> K["Kubernetes: haat-web<br/>12 to 40 pods, 32 threads each"]
  K -->|"sessions, product cache"| RD["Redis 8 GB<br/>primary plus replica"]
  K -->|"writes and correctness reads"| P["Primary PostgreSQL<br/>32 vCPU, drop_entitlements"]
  K -->|"lag-checked reads"| R1["Replica 1<br/>16 vCPU"]
  K -->|"lag-checked reads"| R2["Replica 2<br/>16 vCPU"]
  P -.->|"WAL"| R1
  P -.->|"WAL"| R2
  K --> CEL["Celery workers<br/>emails, images"]
  K --> JB["jobs table workers<br/>reservation expiry"]
  PSP["Payment provider"] -->|"webhooks"| LB
```

**Rehearsal, Friday 5 June 2026:**

- 60,000 virtual users and 5,000 dynamic req/s offered. The origin saw **1,900** after anonymous HTML caching.
- CDN hit ratio: assets **98.6%**, anonymous HTML **88%**. Origin egress **140 Mbit/s**.
- Replica lag p99 **0.4 s**.
- 2,000 units → 2,000 orders to **2,000 distinct users**. A 500-double-tap test produced **0 duplicates**.
- Checkout p95 **210 ms**. Primary CPU **34%** on 32 vCPU.
- Cost: about $6,400 a month (illustrative), up from about $3,900.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why a CDN instead of a bigger NIC and more app VMs?

*Asked by Bhavani.*

**Reasoning and trade-offs:** Bytes that never leave the origin cost nothing at the origin. 6.16 Gbit/s of *identical* JPEGs is the most cacheable traffic there is: one copy per edge location serves everyone near it. Bigger NICs move the ceiling but keep every byte on Haat's bill and Haat's disks, and more VMs would also need the files copied to every VM or put on shared storage. The CDN also puts the bytes closer to a shopper in Kochi than any Bengaluru VM can.

*When the alternative wins:* truly personalised, uncacheable bytes, or data-residency rules that forbid copies at the edge.

### Q2. Why cache-aside rather than write-through for product pages?

*Asked by Ajay.*

**Reasoning and trade-offs:** Product reads outnumber writes about 2,000 to 1. Cache-aside stores only what's actually read, and a cache failure degrades to the database rather than to an error. Write-through would need every writer (the admin, the cooperative portal, imports) to update the cache too. Remember March: the writer nobody thought about is the one that hurts.

*When the alternative wins:* write-through suits data that must be fresh immediately after a write and has very few writers, such as a user's own profile.

### Q3. Why add Celery on Redis when the Postgres jobs table works?

*Asked by Prabhu, playing devil's advocate.*

**Reasoning and trade-offs:** Emails and image resizing don't need to be atomic with a business write; if one is lost, it can be redone. Moving them off the primary removes polling load from the busiest database. Reservation expiry stays in Postgres because it **must** exist exactly when the reservation commits, which is the transactional outbox idea without the name. The cost is a second queue to run and watch.

*When the alternative wins:* at low job volume, one system is simpler. Haat was right to start with only the jobs table.

### Q4. Why strip `utm_*` and `fbclid` from the cache key? Marketing needs them.

*Asked by Janaki.*

**Reasoning and trade-offs:** If the CDN keys on the full query string, unique click IDs make every request a miss, and the cache does nothing on exactly the traffic a campaign creates. Ignoring a parameter in the *cache key* doesn't remove it from the URL: client-side analytics and CDN logs still see it, so attribution survives. The rule is to keep a parameter in the key only when it changes the response.

*When the alternative wins:* a parameter that does change the response, such as `?size=9` or a currency, must stay in the key, or people get each other's pages.

## 7 · The cliffhanger

**Wednesday 15 July 2026, 16:10.**

Seven weeks of calm. Yuvan's second-chance waitlist cleared in a day; his thank-you video did more for Haat than any ad. The new office lease is signed. Ajay is reading page 4 of *Things That Will Bite Us*, the page he headed "Things that happen every 300 seconds", and looking at the cache panel:

```plaintext
Product cache (Redis)        hit ratio 97.1%   keys 41,200   used_memory 1.9 GB
  misses/s, last 30 min      ▁▁▁▁█▁▁▁▁█▁▁▁▁█   spikes of 1,900/s every 300 s
  top miss key               prod:v3:2041  (re-warmed by cron at :00, TTL 300, no jitter)
Postgres primary             CPU 31% → 74% for 2 s at each spike
                             connections 384 / 1,000  (12 pods × 32 threads, CONN_MAX_AGE=60)
HPA haat-web                 max replicas 40
```

The jitter in `get_product()` is there. But a cron job written for the drop, still running, re-warms the hottest keys at the top of every five minutes with a plain `SET … EX 300`, and wipes the jitter out. Every 300 seconds, the most popular products expire together, and the primary jumps from 31% to 74%.

Then Ajay writes a second sum underneath: 40 pods × 32 threads = **1,280** connections, against `max_connections` = **1,000**. The HPA is allowed to scale past what the database will accept.

Before he can show anyone, Shyam bursts in with a printout.

> **Shyam:** "**Haat Mahotsav.** Our first national Diwali sale. Forty cooperatives, 18,000 products, a TV spot during the dance show finale. Opens at **midnight on Friday 30 October**. Doorbuster: **10,000 brass diya sets at ₹99**. And the agency says 'a million users'."

The room is quiet. Bhavani reaches for her coffee and finds it empty.

> **Prabhu:** "A million people, one diya, one row."

**→ Next: [Chapter 3 · Midnight Diyas](#sc-s1-c3)**

## The maths, step by step

**1. Origin image demand.**

- First loads: 42,000 ÷ 120 s = **350 loads/s**.
- Requests: 350 × 4 heroes = **1,400 req/s**.
- Bytes: 350 × 2.2 MB = **770 MB/s**; × 8 = **6,160 Mbit/s = 6.16 Gbit/s**.
- web-1's card: 2,000 Mbit/s ÷ 8 = 250 MB/s, which is 250 ÷ 2.2 = about **113 landing loads/s**. Demand was 3.1× capacity.

**2. Dynamic requests.** 2,100 + 1,200 + 600 + 220 + 80 = **4,200 req/s**. Reads = 4,200 − 220 = 3,980. Read/write = 3,980 ÷ 220 = 18.1, about **18:1**.

**3. The N+1 page.**

- Before: 2,100 views/s × 41 queries = **86,100 queries/s**. Impossible on any single Postgres box Haat could buy.
- After: 2,100 × 7 = **14,700**, plus the landing API at 1,200 × 3 = **3,600**: about **18,300 read queries/s**, all on a 4-vCPU replica.

**4. Replica lag in buyers.** At an average lag of 11.4 s, any buyer who looked at My orders within 11.4 s of paying saw nothing. u_88123 looked after 8.9 s (12:00:52.1 to 12:01:01.0) and re-bought after 17.2 s; the replica, then 18.0 s behind, missed his first order by 0.8 s.

**5. Duplicates.**

- Extra orders: 286 × 1 + 9 × 2 = 286 + 18 = **304**.
- Buyers with one order: 2,000 − (286 × 2) − (9 × 3) = 2,000 − 572 − 27 = **1,401**.
- Distinct buyers: 1,401 + 286 + 9 = **1,696** = 2,000 − 304.
- Attribution: 251 re-buys + 53 double taps = **304**.

**6. Sell-out pace.** 2,000 pairs in 94 s = **21.3 reserves/s**, against 220 checkout attempts/s. About 9 in 10 checkout requests didn't end in a reservation: timeouts, retries, double taps and, after 12:01:34, sold-out answers.

**7. Page weight after WebP.** Images were 4 × 550 KB = 2.2 MB of the 2.4 MB page; the other 0.2 MB is HTML, JS and CSS. At about 32% smaller (within the published 25–34%), 2.2 × 0.68 = 1.5 MB, plus 0.2 = **1.7 MB**.

**8. Rehearsal at the origin.** 5,000 offered − 1,900 reaching the origin = 3,100 served by the CDN: **62%** of dynamic requests absorbed. Origin egress fell from a demand of 6.16 Gbit/s to **140 Mbit/s**, a factor of 44.

**9. The cliffhanger.**

- Connections today: 12 pods × 32 threads = **384** of 1,000.
- At the HPA max: 40 × 32 = **1,280** > 1,000.
- Break-even: 1,000 ÷ 32 = 31.25, so the **32nd pod** is the first that can't connect.
- The 300 s spike: 1,900 misses/s across the hottest keys, each rebuilt with 7 queries, is about 13,300 extra queries a second for about 2 s.

**10. Cost** (illustrative). About $3,900 a month before Phase B; about $6,400 after. The extra $2,500 bought two 16-vCPU replicas, Redis, Kubernetes and the CDN. One more duplicate-order day would have cost more in refunds and goodwill.

## In plain English

Imagine a wedding where the guest-list clerk at the gate works from a photocopy of the register, made 11 seconds ago by a runner who keeps bringing fresh copies. You ask, "Has my aunt arrived?" She checks the photocopy: "No." Your aunt walked in 8 seconds ago, so she gets registered twice and handed two welcome sweets. Meanwhile, the caterer's van is trying to unload through the one narrow side gate, because the decorator wrote "side gate" on the invitation instead of "main road".

The fix: for anything that matters ("has she arrived?"), ask the person holding the real register. For everything else ("how many guests so far, roughly?"), the photocopy is fine. And write the right address on the invitation.

Where the analogy breaks: you can see a photocopy's timestamp, but a replica doesn't announce its lag unless you ask it. And at a wedding, nobody turns up twice on purpose; online, a confused buyer with a "Buy" button will.

## Edge cases and exceptions

- **Read-your-writes is per session.** A buyer who pays on their phone and checks My orders on their laptop has no `last_write_lsn` there, so the laptop may read from a lagging replica. Sticky routing by user ID or a short "recent writer" flag in Redis covers it.
- **Ejecting lagging replicas moves load to the primary.** If both replicas lag at once, every read goes to the primary, which may then lag its own work. Ejection needs a floor: shed non-essential reads before you shed replicas.
- **`max-age=30` on anonymous HTML can show "in stock" for 30 s after a sell-out.** The checkout, not the page, is the source of truth, so the worst case is a disappointing click, not an oversell.
- **The entitlement table only covers drops.** Normal products have no per-person limit, by design.
- **The HMAC idempotency key is per user per drop.** That's right for a one-per-person drop and wrong for a normal product, where a second order is legitimate. Each product type needs its own key rule.
- **Celery on Redis can lose tasks** if Redis loses data. That's acceptable for emails and thumbnails, and exactly why reservation expiry stays in Postgres.
- **A cache with fixed TTLs and a cron re-warm** expires the hottest keys together. The jitter in code means nothing if another writer overrides it.

## How to use this in an interview

This shows up the moment you say "and we'll add read replicas". A strong interviewer will ask what happens when a user reads right after writing, and whether your business limits survive lag.

**Things to say:**

- "Replicas are asynchronous, so I'll split reads into correctness reads, which go to the primary, and lag-tolerant reads, which can use replicas."
- "For read-after-write I'll track the session's last write position and only use a replica that has replayed past it."
- "Invariants like one-per-person go in a constraint: a primary key on (drop, user), inserted in the same transaction as the stock decrement."
- "Static and image bytes never touch the app tier: immutable, content-hashed names on a CDN with an origin shield, and a cache key that ignores tracking parameters."

| Red flag | Strong answer |
|---|---|
| "Read replicas fix read load", with no read-your-writes plan | "Replicas for lag-tolerant reads; primary for correctness reads; LSN-based read-your-writes; eject replicas over 2 s of lag." |
| Per-user identifiers in a CDN cache key | "The key includes only what changes the response; tracking parameters are ignored; personalised bits come from a small uncached call." |
| Enforcing a business invariant only in application code | "A database constraint enforces it; the application check is only for a friendlier error message." |

**Bar-raiser follow-up:** *"Your read-your-writes check needs the replica's replay position on every read. At 18,000 reads a second, isn't that an extra query per read?"*

**Answer:** Not if you cache it. Each app process polls each replica's `pg_last_wal_replay_lsn()` every 100 ms and compares in memory. A cached position is always older than the truth, so the error is one-sided: a read might go to the primary when the replica had in fact caught up, never to a replica that's behind. At 100 ms polling, 40 pods × 4 worker processes × 2 replicas × 10 polls a second is 3,200 cheap queries a second, versus 18,000 if you checked per read. Most reads carry no recent write at all, so they skip the check entirely.

## Mini-challenges

> **Mini-challenge:** A smaller creator drop brings 25,000 first loads in 60 seconds. Each load pulls 4 hero images of 550 KB. The origin NIC is capped at 2 Gbit/s (illustrative). What image bandwidth is demanded, and what CDN hit ratio would make the origin's share fit under the cap?

<details><summary>Answer</summary>

- First loads per second: 25,000 ÷ 60 = 416.7.
- Bytes per load: 4 × 550 KB = 2.2 MB.
- Demand: 416.7 × 2.2 MB = 916.7 MB/s; × 8 = **7,333 Mbit/s ≈ 7.33 Gbit/s**.
- The origin can carry 2 Gbit/s, so its share of the bytes must be at most 2 ÷ 7.33 = **27.3%**.
- Hit ratio needed: 1 − 0.273 = **at least about 72.7%**.

In practice you'd want far more headroom: at 72.7% the NIC sits at 100% and starts retransmitting, as web-1 did. Immutable, content-hashed images on a CDN with an origin shield routinely do much better, which is why the rehearsal saw 98.6% for assets.

</details>

> **Mini-challenge:** The replica runs 11 seconds behind. Orders are being paid at 30 a second, and 18% of buyers open My orders within 11 seconds of paying. How many buyers a second are told they have no orders? How many is that per minute?

<details><summary>Answer</summary>

- Buyers who check within the lag window: 30 × 0.18 = **5.4 a second**.
- Per minute: 5.4 × 60 = **324**.

Every one of those 324 sees "You have no orders" while their card statement says otherwise. Some contact support, some post screenshots, and some, as on drop day, simply buy again. That's why My orders is a correctness read: it's the screen a nervous buyer uses to decide whether to press Buy a second time. Routing it to the primary costs a tiny fraction of read load (80 req/s of 4,200 on drop day) and removes the whole class of complaint.

</details>

> **Mini-challenge:** The Kubernetes HPA can scale `haat-web` to 40 pods. Each pod runs gunicorn with 4 workers × 8 threads, and `CONN_MAX_AGE = 60` keeps one database connection per thread. The primary has `max_connections = 1,000`. How many connections does the HPA maximum need, and at which pod does the database start refusing them?

<details><summary>Answer</summary>

- Threads per pod: 4 × 8 = 32, so 32 persistent connections per pod.
- At the HPA maximum: 40 × 32 = **1,280** connections, against 1,000.
- Break-even: 1,000 ÷ 32 = 31.25, so 31 pods use 992 connections and the **32nd pod** (1,024) is the first that can't get all its connections.

Worse, the pods that can't connect fail health checks or return errors, which raises CPU elsewhere and makes the HPA add *more* pods. Autoscaling on CPU without a connection budget turns a database limit into a feedback loop. Prabhu's rule: Σ(max pods × connections per pod) must be at most what the database, or a pooler in front of it, will accept.

</details>

## Check your understanding

1. **What do `write_lag`, `flush_lag` and `replay_lag` in `pg_stat_replication` measure, and which mattered on drop day?**

<details><summary>Answer</summary>

They measure how long the standby took to write, flush and replay recent WAL from the primary. On drop day write and flush lag were milliseconds: the data arrived. `replay_lag` was 11.4 s on average, because the 4-vCPU replica was saturated serving 18,300 queries a second. Replay is what makes changes visible to queries, so that's the lag buyers felt.

</details>

2. **Why did the CDN not help the Yuvan landing page, even though `media.haat.shop` was on the CDN?**

<details><summary>Answer</summary>

The `{% cdn %}` template tag rewrote image URLs in HTML only. The agency's landing page used the JSON API, which returned `ImageField.url` built from `MEDIA_URL`: the origin host. So every hero image went to `haat.shop/media/…` and landed on web-1's disk and 2 Gbit/s NIC, directly or via the other servers' `proxy_pass`. One setting, two owners, and nobody owned the API path.

</details>

3. **What happens if a buyer's 10-minute hold expires before payment, now that `drop_entitlements` exists?**

<details><summary>Answer</summary>

The expiry job releases the stock and deletes the entitlement row in the same transaction. The buyer can try again, and if stock remains, a new reserve inserts a fresh entitlement. If the job deleted the stock hold but not the entitlement, the buyer would be locked out of a pair they never got. Keeping both changes in one transaction keeps the two facts consistent.

</details>

4. **What happens if both replicas exceed 2 s of lag at once under the Phase B policy?**

<details><summary>Answer</summary>

Both are ejected and every read goes to the primary. That's correct, but the primary now carries the whole read load and may itself slow down. A good policy adds a floor: shed or degrade non-essential reads (badges, recommendations) first, serve cached product pages longer, and keep correctness reads and checkout on the primary. Ejection protects correctness; shedding protects capacity.

</details>

5. **For the "sold so far" badge, would you read from the primary, a replica, or Redis? Why?**

<details><summary>Answer</summary>

Redis or a replica. The badge is display-only: being a few seconds stale changes nothing a buyer can act on, and it's polled 600 times a second. Phase B caches it in Redis for 2 s, so the database sees at most one query per SKU every 2 seconds. The primary should be kept for reads that guard a decision, like the per-customer limit.

</details>

6. **A synchronous standby or routing correctness reads to the primary: which would you choose for Haat's drop, and why?**

<details><summary>Answer</summary>

Route correctness reads to the primary. It costs about 9% primary CPU and only affects the few reads that guard decisions. A synchronous standby adds a round trip to every commit during the drop, ties write availability to the standby's health, and still needs the apply-level setting for visibility. Synchronous replication wins when you need zero data loss on failover, not as a fix for stale reads.

</details>

7. **Quick calculation: 2,400 product views a second, 7 queries each, plus 900 API calls at 3 queries each. How many read queries a second?**

<details><summary>Answer</summary>

Product views: 2,400 × 7 = 16,800. API calls: 900 × 3 = 2,700. Total: 16,800 + 2,700 = **19,500 read queries a second**. Before the N+1 fix (41 queries a page) the product views alone would have been 2,400 × 41 = 98,400. With a 97% Redis hit ratio on product JSON, the database would see roughly 3% of the product-view queries: about 500 a second.

</details>

8. **Quick calculation: 300 users with exactly 2 orders and 12 with exactly 3, in a 2,500-unit drop. How many duplicates, and how many distinct buyers?**

<details><summary>Answer</summary>

Duplicates: 300 × 1 + 12 × 2 = 300 + 24 = **324**. Distinct buyers: 2,500 − 324 = **2,176**. Check: single-order buyers = 2,500 − 600 − 36 = 1,864; 1,864 + 300 + 12 = 2,176. Each duplicate is one fan who didn't get a pair.

</details>

## Key takeaways

- **A replica is a copy of the past.** Asynchronous replication is normal; routing a read to a replica is a decision that the reader can tolerate the past.
- **Name your correctness reads.** Limits, stock, order state, sessions and "what did I just do?" go to the primary or through read-your-writes.
- **Constraints, not checks.** "Check, then insert" fails on any replica and under any race; a primary key on (drop, user) doesn't.
- **Idempotency keys belong to the server.** A key the client regenerates per tap dedupes nothing.
- **Every byte has an owner.** One API setting sent 6.16 Gbit/s of cacheable images to one NIC. Images are CDN URLs everywhere, immutable and content-hashed.
- **Cache keys include only what changes the response.** Tracking parameters and per-user tokens in the key turn a CDN into a pass-through.
- **Do the connection sum before you autoscale.** Pods × threads must fit the database.

## What next?

- **Next:** [Chapter 3 · Midnight Diyas](#sc-s1-c3): the Diwali sale, a million users, and one row of brass diyas.
- **Deep dive:**
  - [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them)
  - [CREATE INDEX CONCURRENTLY and how it fails](#db-schema-migrations/h-create-index-concurrently-and-how-it-fails)
  - [CDNs and the edge](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer)
  - [The five caching patterns](#sd-caching/h-3-the-five-caching-patterns)
- **Challenge the team:**
  - Which of your app's reads would a buyer act on within 10 seconds of a write, and where do they go today?
  - If your CDN vanished for an hour on sale day, which single server would melt first?
- **Jump to season:** [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- PostgreSQL documentation, Log-Shipping Standby Servers (asynchronous streaming replication and its delay): https://www.postgresql.org/docs/current/warm-standby.html
- PostgreSQL documentation, Monitoring Database Activity (`pg_stat_replication` lag columns): https://www.postgresql.org/docs/current/monitoring-stats.html
- Django 5.2 documentation, QuerySet API (`select_related`, `prefetch_related`): https://docs.djangoproject.com/en/5.2/ref/models/querysets/
- PostgreSQL wiki, Slow Counting: https://wiki.postgresql.org/wiki/Slow_Counting
- PostgreSQL documentation, CREATE INDEX (building indexes concurrently): https://www.postgresql.org/docs/current/sql-createindex.html
- Cloudflare documentation, Cache keys: https://developers.cloudflare.com/cache/how-to/cache-keys/
- Microsoft Learn, Caching with Azure Front Door (query string behaviour): https://learn.microsoft.com/en-us/azure/frontdoor/front-door-caching
- Google for Developers, An image format for the Web (WebP): https://developers.google.com/speed/webp
- RFC 8246, HTTP Immutable Responses: https://www.rfc-editor.org/rfc/rfc8246
