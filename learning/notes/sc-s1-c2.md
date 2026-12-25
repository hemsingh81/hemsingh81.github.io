---
title: Haat · Ch 2 · The replica remembers
track: The Scale Chronicles
date: 2026-12-15
summary: A cricketer's signature drop brings 4,200 requests a second to Haat. Images from one server fill its network card, and a slow database copy tells buyers they have not ordered, so they order again and make 304 extra orders.
---

Haat is ready for a much bigger sale, with a read copy of its database and more servers. This chapter shows how good scaling ideas can still give users wrong answers.

## Learning objectives

After reading this page, you'll be able to:

- Explain why reading from a replica can return old data.
- Choose which reads must go to the primary database.
- Protect a business limit with a database rule.
- Explain how CDN addresses and cache keys protect your own servers.

## In short

Here's the whole chapter in brief. A **replica** is a copy of the database used only for reading.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Six weeks after its first oversell (selling more than it had), Haat prepares well for a cricketer's drop of 2,000 pairs. The team makes each page ask the database fewer questions. They add an index (a lookup list that makes searches fast) and a bigger database. They add a read replica (a copy of the database used only for reading). They also add four app servers and a CDN (servers around the world that keep copies of files).

At noon on drop day, 42,000 people arrive. Two things break at the same time.

**First problem:** an outside agency built a landing page (the first page a visitor sees). It loads images from Haat's own server, not from the CDN. So one 2 Gbit/s network card is asked to send 6.16 Gbit/s.

**Second problem:** every database read goes to the replica. This includes "has this person already bought?" and "show me my orders". The replica is 11 seconds behind. So buyers who have just paid see an empty order list. The limit check cannot see their order either. They buy again, and this makes 304 duplicate orders.

**The fix:**

- Reads that must be correct go to the primary (the main database).
- After a user writes something, their reads must show it (read-your-writes).
- A database table allows only one pair per person.
- The CDN sends every image.

| Scale card | Value |
|---|---|
| Users | 150,000 registered; 96,000 active on drop day; 42,000 at the same time |
| Peak RPS (requests per second) | 4,200 dynamic (built by the app) at origin (Haat's own servers), plus 1,400 image requests |
| Data | 6.2 GB PostgreSQL; 41 GB of media |
| Speed target | 95% of product pages under 600 ms; 95% of checkout reserves under 800 ms |
| Monthly cost | about $3,900 before, about $6,400 after (illustrative) |

> **Related tracks:** [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them) · [CDNs and the edge](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer) · [The five caching patterns](#sd-caching/h-3-the-five-caching-patterns) · [Vertical vs horizontal scaling](#sd-scaling/h-vertical-vs-horizontal-scaling-a-bigger-truck-or-more-trucks)

## Words you need

| Word | Simple meaning |
|---|---|
| Origin | Haat's own servers, behind the CDN |
| CDN | Servers near users that keep copies of files |
| NIC | Network card. It limits how much data a server can send. |
| Primary | The main database. All writes go here. |
| Replica | A copy of the primary, used for reading |
| Replication lag | How far the replica is behind the primary |
| WAL | The database's log of every change. The replica copies and replays it. |
| Read-your-writes | After you save something, you can see it |
| Cache | A fast, temporary copy of data |
| Cache key | The name the cache uses to find a saved copy |
| TTL | How long a cached copy lives before it expires |
| Idempotency key | A label that stops a repeated request from acting twice |
| Constraint | A rule that the database itself enforces |
| N+1 queries | One query for a list, then one more for each item |
| p95 | 95 out of 100 requests are faster than this time |

## Previously on Haat

Start with a short reminder of what broke last time.

Drop #1 sold 263 pairs of Geeta's ikat sneakers when only 200 existed. Three bugs caused it:

- Two requests overwrote each other's stock number (a lost update).
- A payment call ran inside a database transaction.
- An admin form saved an old stock number over the new one.

The team proved and fixed all three:

- The database now subtracts stock only if enough is left (a guarded decrement).
- A `CHECK (available >= 0)` rule stops stock going below zero.
- The flow is now reserve → pay → confirm, with 10-minute holds.
- The payment company hosts the payment page.
- The webhook handler (code that receives payment messages) is safe to run twice.

Drop #2 sold 150 of 150.

Then Rajesh rushed in with Varun, a cricketer with 9 million followers, and a shoe made with him: 2,000 pairs. Rohan worked out 4,000 requests a second, 1,700% of what the database could take, and 6.4 Gbit/s of images through one network card.

Meera pointed out that the product page ran forty-three queries on mobile, not forty-one. Kiran added a calendar entry: "Varun Drop: Capacity Review, Day 1 of 42."

## 1 · The scene and the scale numbers

It's minutes before the second big drop. Note how much traffic the team expects this time.

**Sunday 24 May 2026, 11:58. The co-working space in Bengaluru. The team now rents a whole corner of one floor.**

It is Day 41 of Kiran's 42-day calendar plan. She now works full-time and is on her second cup of filter coffee. On the big screen, 31,000 people are watching a countdown on `haat.shop/varun`. Every dashboard is green.

Varun announced the drop on his channel last night:

- 2,000 pairs of the **Varun × Geeta Ikat Signature** (product 2041, drop 7, nine sizes).
- Price ₹7,499.
- **One pair per person**.
- Sales open at noon.

The T20 league final starts in the evening. For one afternoon, the whole country is watching cricket and this drop.

This time Rajesh is not walking up and down. He is sitting very still, and Meera finds that more worrying.

"Forty-one days," Arjun says. "We did the obvious things. All of them made sense. Let's see which one was wrong."

| Metric | Value |
|---|---|
| Registered users | 150,000 (118,000 signed up in the 10 days after the announcement) |
| Daily active users | about 9,000 on a normal May day; **96,000** on drop day |
| Most shoppers at the same time | **42,000** at 12:01 |
| Peak dynamic RPS at origin | **4,200** = product page HTML 2,100 + landing JSON API 1,200 + stock-badge checks every few seconds 600 + checkout/reserve 220 + My orders and order status 80 |
| Origin image requests | 350 first loads/s × 4 large top images (hero images) = **1,400 req/s**, all to web-1 |
| Read/write ratio | 3,980 : 220 ≈ **18:1** by requests |
| Data | DB 6.2 GB (31,000 orders before the drop); media 41 GB |
| Payload sizes (data sent) | product HTML 64 KB; drop JSON 18 KB; hero JPEG 550 KB × 4 = 2.2 MB per landing load |
| Bandwidth (network traffic) | Images asked from origin: 350/s × 2.2 MB = 770 MB/s = **6.16 Gbit/s**. web-1's network card limit: **2 Gbit/s** (illustrative). CDN sends about 3.1 Gbit/s at peak. |
| Replication lag | `replay_lag` average **11.4 s** (12:00:30–12:05), peak **19.2 s** at 12:01:40 |
| Speed target (first one written, called an SLO) | product page p50 150 / p95 600 / p99 1,200 ms; checkout reserve p95 800 ms |
| Speed during the problem | landing page p95 **14.2 s**; checkout p95 **9.8 s** |
| Uptime target | 99.5% monthly (first written SLO) |
| Team | 8: Meera, Arjun, Rohan, Kiran (now full-time) and four new hires |
| Monthly cost | about $3,900 before; about $6,400 after Phase B (illustrative) |

**The business goal:** 2,000 pairs to 2,000 different fans, with no oversell and no mess. Varun's manager has said, twice, that Varun "reads his mentions" (he sees what people post about him).

## 2 · The architecture before it breaks

The team has spent six weeks making Haat faster. This section shows each change they made.

The team had six weeks and did the obvious things.

**1. Fixed the N+1 product page.**

- The page ran 41 queries (43 on mobile).
- The code loaded each of 9 sizes × 4 images, plus the cooperative and the reviews, one at a time.
- Rohan added `select_related` (fetches linked rows in the same query) and `prefetch_related` (one extra query per relation).
- The page dropped to **7 queries**.

**2. Fixed the slow COUNT.**

- The "1,284 sold!" badge ran `SELECT COUNT(*) FROM orders_order WHERE product_id = …`.
- It did a sequential scan (read the whole table row by row). PostgreSQL's `count(*)` has to visit rows to check which ones it may see.
- They added `CREATE INDEX CONCURRENTLY orders_order_product_id_idx`. This builds the index without blocking writes.
- The count now takes 0.3 ms, because it reads only the index.

**3. Made the database bigger (vertical scaling).**

- The primary went from 2 vCPU (virtual processors) / 8 GB to **16 vCPU / 64 GB**, with `max_connections = 400`.
- One resize without shutting down caused a short break of **38 s** (a failover, a switch to a standby server) on a quiet Tuesday.
- That is what Haat saw. Check your own provider's docs.

**4. Added a read replica.**

- One replica, 4 vCPU / 16 GB. It is smaller "because it only does reads".
- Meera wrote a Django database router (code that picks which database to use). It sends **every** read to the replica.

**5. Added more app servers (horizontal scaling).**

- **Four app VMs** (virtual machines): 8 vCPU each; gunicorn 4 × 8 = 32 slots; 128 slots in total.
- A load balancer that reads web requests (L7) shares the traffic.
- Sessions (login records) are still stored in the database by Django.

**6. Added a CDN.**

- It serves `static.haat.shop` (JS and CSS files) and `media.haat.shop`.
- `media.haat.shop` gets its files from web-1's `/media` folder. The files still live on **web-1's disk**.
- web-2 to web-4 pass `/media/` requests on to web-1 (`proxy_pass`). This is a quick trick from week 2.
- A template tag, `{% cdn %}`, changes image addresses in **HTML only**.

**7. Varun's landing page.**

- An agency built a swipe-up page, `haat.shop/varun`.
- It calls the JSON API `GET /api/v1/drops/7/`. The API returns `ImageField.url`.
- These are full **origin** addresses, such as `https://haat.shop/media/p/2041/hero-1.jpg`.
- Nobody was responsible for this path.

There is also a new rule for this drop: one pair per person. The reserve transaction checks it with `orders.filter(user=u, drop=7, state__in=[PENDING_PAYMENT, PAID]).exists()`.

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

**The busiest path, step by step:**

1. The landing page asks for `GET /api/v1/drops/7/` (18 KB of JSON). This costs 3 queries.
2. It then loads 4 hero images from `https://haat.shop/media/…`. It **skips the CDN**. Each request reaches web-1, directly or through another server.
3. The shopper taps **Buy now**. The reserve transaction runs on the primary. **But** the one-per-person check inside it is a read, so the router sends it **to the replica**.
4. The browser goes to the payment company's page, and the shopper pays.
5. The webhook (a message from the payment company) marks the order PAID on the primary.
6. The browser returns to `/orders/`, which is read **from the replica**.

The router that made steps 3 and 6 go wrong is only eight lines:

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

The sale opens and things go wrong. Watch which sensible choices are involved.

A war room is the emergency meeting where the team solves a live problem.

### The mistake

**Meera's read router.** It was a sensible choice. The database CPU was the scary number in Rohan's maths. "Send reads to replicas" is the standard advice.

But PostgreSQL copies changes to a replica asynchronously by default (the primary does not wait for the replica). The docs describe a small delay before a change shows on the replica, usually under a second in normal conditions.

Haat's drop load was not normal. The 4-vCPU replica was answering 18,300 queries a second, and the delay grew to eleven seconds.

So the system allowed **reads that must be correct** to come from an old copy. These reads were:

- the one-per-person check;
- My orders;
- the session lookup (who is logged in).

**A second mistake, which nobody owned:** the agency's landing page used origin image addresses. So the busiest page of the year skipped the CDN that Haat had paid for.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 11:58:00 | 31,000 people on the `/varun` countdown. Dashboards green. Kiran's second cup of coffee. |
| 12:00:00 | Drop opens. Varun posts "LIVE NOW". |
| 12:00:09 | 4,200 dynamic req/s. web-1's network card is sending **1.98 Gbit/s, and cannot go higher**. |
| 12:00:21 | Alert: `HaatLB: backend web-1 unhealthy (2/3 health checks failed)` |
| 12:00:35 | Landing page p95 **14.2 s**. Checkout p95 **9.8 s**. |
| 12:00:48 | Replica `replay_lag` 8.6 s. No alert is set up for it. |
| 12:01:05 | `@sneakerhead_blr`: "paid ₹7,499 and My Orders says I have NO orders?? trying again" |
| 12:01:20 | 1,870 users are sent back to the login page. Sessions are read from the replica, and their new session rows have not arrived yet. |
| 12:01:34 | SOLD OUT: 2,000 reserved, 94 seconds after opening. |
| 12:02:10 | PagerDuty (the alert tool): `LandingLatencyP95 > 3000 ms for 2m` |
| 12:03:00 | **Rajesh, in Slack:** "Varun's manager is on the phone. People are posting two charges for one pair. Is the payment provider broken?" |
| 12:04:30 | Support inbox: 640 emails. |
| 12:05:20 | Geeta, voice message: "We sold two thousand? Good. We and four partner cooperatives wove two thousand." She stops for a moment. "Why does the sheet have the same names twice?" |
| 12:06:00 | Hotfix (urgent fix): reads that must be correct now go to the primary. |
| 12:09:00 | The API's `MEDIA_URL` is changed to `media.haat.shop`. Image traffic to origin falls 96%. |
| 12:20:00 | Primary made bigger, from 16 to 32 vCPU. Writes stop for 38 s. |
| 12:31:00 | Replica lag is under 1 s. |

### The war room

```plaintext
[TRIGGERED] LandingLatencyP95 > 3000 ms for 2m
Service: haat-web · Urgency: high · 12:02:10 IST · Assigned: kiran
```

```plaintext
#incident-drop-07

kiran           12:02  I'm incident commander (I lead this). I have seen the alert
                       LandingLatencyP95. The load balancer marked web-1 unhealthy at 12:00:21.
                       Its network card is stuck at 1.98 Gbit/s. Everything else: later.
arjun           12:02  Two problems at the same time. Network first, money second.
rohan           12:02  why is web-1 sending 2 Gbit/s, the images are on the CDN??
meera           12:03  they're on the CDN *in the templates* (the HTML pages)
rajesh          12:03  Varun's manager is on the phone. People are posting two charges for one
                       pair. Is the payment provider broken?
kiran           12:03  rajesh: I saw it. It is on the board as problem #2. Please reply in this thread.
rajesh          12:03  he says Varun "reads his mentions"
arjun           12:03  Tell him four engineers are reading Varun's mentions right now.
rohan           12:04  but why would anyone order twice on purpose?
arjun           12:04  They didn't do it on purpose. We told them they had not ordered.
kiran           12:04  replay_lag on the replica: 11.4s. There is no alert for this.
                       We never made one.
kiran           12:05  The replica is not broken. It is showing the past,
                       eleven seconds old 🕰️
meera           12:05  Sending the limit check + /orders + sessions to the primary. Code change in 60s.
kiran           12:05  coffee number 3 ☕. go.
rajesh          12:05  Geeta says the sheet has the same names twice
kiran           12:06  We know, Rajesh. That is problem #2. We are working on it.
```

## 4 · Live debugging

The team follows each clue and tests it. Some ideas turn out to be false leads.

**Read-after-write** means reading something just after you saved it.

**12:10. The urgent fixes are in, and the damage is slowing.** Kiran is on her fourth cup of coffee. Arjun stands at the whiteboard. "Rule one: no theories without a graph. Two problems. Network first."

### Step 1 · Why is web-1's network card flat? (Kiran)

"Flat" means the graph is stuck at one level. Kiran checks the card:

```bash
$ sar -n DEV 1 3 | grep eth0
12:00:31  eth0   rxpck/s 61210   txpck/s 171880   rxkB/s 4120   txkB/s 247800
12:00:32  eth0   rxpck/s 60894   txpck/s 172011   rxkB/s 4098   txkB/s 247650
$ nstat TcpRetransSegs        # counts since the previous run, 1 s earlier
TcpRetransSegs                  18400              0.0
```

- 247,800 kB/s × 8 is about **1.98 Gbit/s**.
- The card is at its limit and is losing packets (small pieces of data).
- So 18,400 segments a second must be sent again (retransmitted).

The nginx (web server) access log, which lists every request, shows where the data goes:

```bash
$ jq -s 'group_by(.uri | startswith("/media/p/2041/"))
         | map({media_2041: (.[0].uri | startswith("/media/p/2041/")),
                gb: ((map(.bytes_sent) | add) / 1e9)})' access-12-00.json
[ {"media_2041": false, "gb": 4.4}, {"media_2041": true, "gb": 69.9} ]
$ jq -r 'select(.uri | startswith("/media/p/2041/")) | .http_referer' access-12-00.json \
    | sort | uniq -c | sort -rn | head -1
 412880 https://haat.shop/varun
```

- That is 69.9 of 74.3 GB in five minutes.
- So **94%** of the bytes web-1 sent were `/media/p/2041/*`.
- The referer (the page that asked for them) is the landing page.

### Step 2 · Why does /media hit the origin at all? (Rohan)

```bash
$ curl -s https://haat.shop/api/v1/drops/7/ | jq '.hero_images'
[
  "https://haat.shop/media/p/2041/hero-1.jpg",
  "https://haat.shop/media/p/2041/hero-2.jpg",
  "https://haat.shop/media/p/2041/hero-3.jpg",
  "https://haat.shop/media/p/2041/hero-4.jpg"
]
```

"The `{% cdn %}` tag only changes the HTML templates," Rohan says. "The API returns `ImageField.url`. That is built from `MEDIA_URL`, which is the origin. The agency used the API."

The 12:09 fix added a separate setting, `API_MEDIA_URL`, that points to the CDN.

### Step 3 · How many duplicates? (Meera)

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

- 286 people have two orders, and 9 have three.
- Extra orders: 286 × 1 + 9 × 2 = **304**.
- Different buyers: 2,000 − 304 = **1,696**.

### Red herring: the CDN is caching My orders

A red herring is a false clue. Rohan's first idea is the CDN. Maybe it saved `/orders/` and showed someone an old empty page.

```bash
$ curl -sI https://haat.shop/orders/ -H "Cookie: sessionid=..." | grep -iE 'cache-control|cache-status'
cache-control: private, no-store
cache-status: BYPASS
```

- The response says `private, no-store` (do not save this page).
- The CDN log says `BYPASS` (passed straight through) for every `/orders/` request.
- The origin access log has every one of those requests.

So Haat itself built the empty pages, fresh, each time someone asked. **Not the cause.**

### Red herring: the payment provider double-charged

This is Rajesh's idea, from the phone call. Meera checks:

```sql
SELECT count(*) AS extra_orders, count(DISTINCT charge_id) AS charges,
       count(DISTINCT checkout_session_id) AS hosted_sessions
FROM orders WHERE drop_id = 7
  AND id IN (SELECT order_id FROM duplicate_orders_d7);   -- the 304 extras from Step 3

 extra_orders | charges | hosted_sessions
--------------+---------+-----------------
          304 |     304 |             304
```

- Every extra order has its own charge and its own payment page visit.
- 95% of webhooks arrived within 1.1 s.
- Every order was PAID on the primary within 7 s of its charge.

**Not the cause.** Arjun repeats his words from March: "Every charge was a real person pressing a real button."

### Step 4 · Why is the replica eleven seconds behind? (Arjun)

```sql
-- on the primary
SELECT application_name, state, write_lag, flush_lag, replay_lag
FROM pg_stat_replication;

 application_name |   state   |    write_lag    |    flush_lag    |   replay_lag
------------------+-----------+-----------------+-----------------+-----------------
 replica-1        | streaming | 00:00:00.004112 | 00:00:00.006390 | 00:00:11.412870
```

- The WAL (change log) reaches the replica and is saved there within milliseconds.
- The slow part is **replaying** it (applying the changes). That is 11.4 s behind.
- The replica's CPU is at 99%.
- `pg_stat_statements` (query statistics) on it shows about **18,300 queries a second**.
- That is 2,100 product pages × 7 queries, plus 1,200 landing API calls × 3.
- All of them go to a 4-vCPU machine "because it only does reads".

The reads use all the CPU and disk of the replica. Replay needs the same machine, so it falls behind.

### Step 5 · Proving read-after-write (Arjun and Rohan)

Read-after-write means reading something just after you saved it. Rohan picks one buyer who has two orders, `u_88123`. He puts the access log, the order table and the replica's last replay time side by side:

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

"There it is," Arjun says. "The replica is not wrong. It is *early*. It is telling the truth about 12:00:49.9."

> **Wait, why this?** *"Why not make the replica synchronous, so it's never behind?"* — Rohan
>
> Synchronous means the primary waits for the replica before it says "saved".
>
> **Reasoning and trade-offs** (Arjun):
> - Every save would wait for the replica to answer. That adds a network trip to every write, during a drop, when writes matter most.
> - If the replica stops, writes on the primary stop too. Now your writes depend on your read server.
> - "Saved on the replica" is not the same as "visible to queries on the replica". To promise that, you need a stricter setting. It waits for replay and costs more. Check the PostgreSQL docs for the `synchronous_commit` levels before you rely on any of them.
> - Sending the few must-be-correct reads to the primary costs about 9% of its CPU. Making everything synchronous slows every write.
> - *When the other choice would win:* when you must not lose any saved data if the primary fails (called RPO 0). Or when almost every read comes right after a write.

### The root cause

Two separate faults happened at the same time.

**Network:**

- The agency page used origin image addresses.
- 350 first loads a second × 2.2 MB = 6.16 Gbit/s wanted.
- web-1's card can send 2 Gbit/s.
- The load balancer marked web-1 unhealthy. Its traffic moved to web-2 to web-4.
- Those servers passed `/media/` requests straight back to web-1.

**Money:** every read, including reads that must be correct, went to a replica that was 11.4 s behind on average.

| Path | Duplicates | Evidence |
|---|---|---|
| Bought again after My orders (replica) showed nothing | **251** | Access log: a `GET /orders/` between the two checkouts |
| Tapped twice during the 9.8 s checkout. The app made a new idempotency key on each tap. | **53** | Two `POST /checkout` within 3 s, with different keys |
| **Total** | **304** | 251 + 53 |
| **What made both possible** | | The one-per-person check read from the replica. A primary read would have stopped the repeat buys and most double taps. Only a database rule stops two taps at exactly the same moment (see Phase B). |

"Meera's router was the textbook answer," Arjun says. "The textbook just has a small note: *for reads where old data is fine*. Nobody wrote that note into the code."

## 5 · The two-phase fix

Phase A is the quick patch. Phase B is the lasting design.

> [!IMPORTANT]
> A replica is a copy of the past. Any read that must be correct needs another plan.

### Phase A · Stop the bleeding

Phase A means quick actions to stop the damage.

| Time | Action | New problem it creates |
|---|---|---|
| 12:06 | Hotfix: the limit check, My orders, order status and sessions now read from `"default"` (the primary) | Primary CPU +9%. A one-time patch, not a rule for the whole system. |
| 12:09 | `API_MEDIA_URL=https://media.haat.shop/`, then restart | The CDN still gets files from web-1's disk, so one failure stops it. No WebP (a smaller image format). |
| 12:14 | Load balancer health check for web-1 made less strict (3 of 3 failures instead of 2 of 3) | A truly sick server stays in use for longer. |
| 12:20 | Primary made bigger, from 16 to 32 vCPU | Writes stop for 38 s (observed). This is the biggest size in the current price level (illustrative). |
| 12:40 | Try `CREATE UNIQUE INDEX CONCURRENTLY … (user_id, drop_id) WHERE state IN ('PENDING_PAYMENT','PAID')` | It **fails**, because duplicates already exist. It leaves a broken (INVALID) index that must be deleted (check the current docs). Lesson: add the rule *before* the data. |
| 13:30 | 304 refunds through the payment provider's API, each with idempotency key `refund:{order_id}`. Freed pairs go to a second-chance waiting list. | The 9 triple orders need a manual check. |
| 18:00 | Rajesh says sorry in public, and Varun posts a video thanking fans | — |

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

The work took two sprints (two short work cycles). It was done by **Friday 5 June 2026**.

**Design goals:**

- Reads that must be correct never show old data.
- The database enforces one pair per person.
- A double tap can never create two orders.
- Images never touch an app server.
- Pages for logged-out users are saved on the CDN.
- Every new way to fail gets an alert before the next drop.

**1. Images.**

- Move all images to object storage (a service built to hold files). `media.haat.shop` gets them from there.
- Add an **origin shield**. CDN locations ask one upper CDN layer, and only that layer asks the origin.
- Put a code made from the file's content in its name, such as `p/2041/hero-1.5f3a9c.webp`.
- Serve them with `Cache-Control: public, max-age=31536000, immutable`. In RFC 8246, `immutable` tells browsers not to check again while their copy is still fresh. A new image gets a new name.
- Make WebP copies. Google reports that lossy WebP (it drops some detail) is 25–34% smaller than a similar JPEG of the same quality. So the page size falls from 2.4 MB to **1.7 MB**.
- `ImageField` addresses are always CDN addresses, in HTML **and** in the API. One setting, one owner.

**2. Pages for logged-out users, saved on the CDN.**

- `Cache-Control: public, max-age=30` for product pages. No `stale-while-revalidate` (showing an old copy while fetching a new one) yet.
- The cache key **ignores `utm_*`, `fbclid` and `gclid`**. These are tracking labels added to web addresses.
- Many CDNs use the full address, including these labels, as the key by default. Then every new click is a cache miss (no saved copy).
- How you exclude labels depends on the product and plan. On one large CDN, custom cache keys are only in the most expensive plan. Azure Front Door's Standard and Premium plans offer "Ignore Specified Query Strings". Check yours.
- Logged-in users do not get saved pages. Personal parts, such as the cart count, come from a 1 KB JSON call.

**3. Redis** (a very fast in-memory store): one primary plus one replica, 8 GB.

| Key | Contents | TTL |
|---|---|---|
| `prod:v3:{product_id}` | 9 KB of product JSON | 300 s ± 10% jitter (small random change). Loaded when first needed (cache-aside). |
| `stockbadge:{sku}` | stock count, for display only | 2 s |
| `session:{key}` | the session | 14 days (sessions move out of Postgres) |

> **Why Redis, and not the memory of the pods?** One product is 9 KB, and memory inside the pod is faster than any network. But the app runs 12 to 40 pods. That means up to 40 copies, and each one gets old at another moment. With Redis, all pods read the same copy. **I'd change when** one or two servers are enough, or the data changes only with a release. [Duel in detail](#why-redis/h-redis-or-the-memory-of-the-server)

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

**4. A rule for where to read**, written down, with a test for each rule:

- **Reads that must be correct always go to the primary:** limits, stock, order state, sessions, and anything the user is about to act on.
- **Read-your-writes:** after any write, the session saves `last_write_lsn` from `pg_current_wal_lsn()` (the position of that write in the log). A later read may use a replica only if its `pg_last_wal_replay_lsn()` has passed that position. If not, the read goes to the primary.
- **Remove slow replicas:** a replica stops getting reads when `replay_lag > 2 s`.
- **Capacity:** replica-1 grows from 4 to **16 vCPU**, and a second 16-vCPU replica is added. The primary stays at 32 vCPU / 256 GB (a size with extra memory) with `max_connections = 1,000`.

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

`replay_lsn(alias)` runs `SELECT pg_last_wal_replay_lsn()` on the replica. The answer is cached for 100 ms, so it does not double every read.

This is safe in one direction. A cached value is always older than the real one. So an old value can only send a read to the primary when it did not need to. It can never send a read to a replica that is behind.

**5. Entitlements, enforced by the database.**

An entitlement is a record that says "this user has their one pair".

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

When a hold ends or money is refunded, the same transaction returns the stock and deletes the entitlement. So a buyer whose hold ended can try again.

> **Wait, why this?** *"Why a whole table for 'one pair per person'? Can't the code just check whether they've bought?"* — Rajesh
>
> **Reasoning and trade-offs** (Arjun):
> - "Check, then add" is March's "check, then act" bug again. Two requests at the same moment can both see "no order", even on the primary.
> - A primary key makes the database refuse the second row. It works however the requests mix, and wherever the check ran.
> - It also protects against the next bug: a new API address, a retry, or a mobile app that forgets the rule.
> - The cost is one tiny insert for each reserve, and a table that is mostly unused between drops.
> - *When the other choice would win:* when the limit is soft, such as a marketing rule "max 5 per customer". There, a rare extra order costs less than a very busy table on every checkout.

**6. An idempotency key made by the server.** The checkout page carries `chk_key = HMAC(secret, user_id || drop_id)`. HMAC makes a code from these values using a secret.

`orders.idempotency_key` must be UNIQUE. So a double tap, or a retry on a weak mobile network, becomes one order. The app can no longer make a new key for each tap.

**7. Background queues.** Celery (a task runner) on Redis does work that nobody waits for: emails, resized images and search updates. The Postgres `jobs` table stays for jobs such as ending a hold. These jobs must exist exactly when the reservation is saved.

**8. App servers.** The one big app (monolith) moves to a managed Kubernetes cluster (a system that runs app copies, called pods).

- **12 pods** as the normal number.
- An HPA (horizontal pod autoscaler, adds pods when busy) goes up to **40**.
- Each pod runs gunicorn with 4 × 8 threads.
- `CONN_MAX_AGE = 60` lets each thread keep its database connection for a minute.

**9. Alerts.**

- `replay_lag > 2 s`.
- Network card sending more than 70% of its limit.
- CDN hit ratio (share answered by the CDN) under 90% for files.
- Rejected duplicate entitlements per minute. A few are normal. Very many means a bug in the app.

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

**Rehearsal (practice run), Friday 5 June 2026:**

- 60,000 virtual users and 5,000 dynamic req/s were sent. Only **1,900** reached the origin, because pages for logged-out users were cached.
- CDN hit ratio: files **98.6%**, logged-out pages **88%**. The origin sent **140 Mbit/s**.
- Replica lag p99 **0.4 s**.
- 2,000 pairs → 2,000 orders to **2,000 different users**. A test with 500 double taps produced **0 duplicates**.
- Checkout p95 **210 ms**. Primary CPU **34%** on 32 vCPU.
- Cost: about $6,400 a month (illustrative), up from about $3,900.

## 6 · Wait, why this? Rapid-fire questions

These questions challenge the design choices. Try your own answer first.

### Q1. Why a CDN instead of a bigger NIC and more app VMs?

*Asked by Kiran.*

**Reasoning and trade-offs:** Data that never leaves the origin costs nothing there. 6.16 Gbit/s of the *same* JPEGs is the easiest traffic to cache. One copy at each CDN location serves everyone nearby.

A bigger network card raises the limit, but Haat still pays for every byte and serves it from its own disks. More VMs would also need the files copied to each one, or put on shared storage. The CDN is also closer to a shopper in Kochi than any server in Bengaluru.

*When the other choice wins:* data that is different for each person and cannot be cached. Or laws about where data is stored that do not allow copies on the CDN.

### Q2. Why cache-aside rather than write-through for product pages?

*Asked by Rohan.*

Cache-aside fills the cache when someone reads. Write-through updates the cache on every write.

**Reasoning and trade-offs:** Product reads are about 2,000 times more common than writes. Cache-aside saves only what people actually read. If the cache fails, the app reads the database and does not show an error.

Write-through would need every writer (the admin, the cooperative portal, imports) to update the cache too. Remember March: the writer nobody thought about is the one that hurts.

*When the other choice wins:* data that must be fresh right after a write and has very few writers, such as a user's own profile.

### Q3. Why add Celery on Redis when the Postgres jobs table works?

*Asked by Arjun, arguing the other side on purpose.*

**Reasoning and trade-offs:** Emails and image resizing do not need to be saved together with a business write. If one is lost, you can do it again. Moving them off the primary stops workers from repeatedly asking the busiest database for jobs.

Ending a hold stays in Postgres because that job **must** exist exactly when the reservation is saved. This is the "transactional outbox" idea, without the name. The cost is a second queue to run and watch.

*When the other choice wins:* with few jobs, one system is simpler. Haat was right to start with only the jobs table.

### Q4. Why strip `utm_*` and `fbclid` from the cache key? Marketing needs them.

*Asked by Meera.*

**Reasoning and trade-offs:** If the CDN uses the full address as the key, every click has a new ID and misses the cache. Then the cache does nothing for exactly the traffic a campaign brings.

Ignoring a label in the *cache key* does not remove it from the address. Tracking code in the browser and CDN logs still see it, so marketing still knows where visitors came from. Keep a label in the key only when it changes the response.

*When the other choice wins:* a label that does change the response, such as `?size=9` or a currency, must stay in the key. If not, people get each other's pages.

## 7 · The cliffhanger

Weeks pass quietly. Then you get a first look at the next danger.

**Wednesday 15 July 2026, 16:10.**

Seven weeks of calm. Varun's second-chance waiting list cleared in a day. His thank-you video helped Haat more than any advert. The new office is rented. Rohan is reading page 4 of *Things That Will Bite Us*, the page he named "Things that happen every 300 seconds". He is looking at the cache panel:

```plaintext
Product cache (Redis)        hit ratio 97.1%   keys 41,200   used_memory 1.9 GB
  misses/s, last 30 min      ▁▁▁▁█▁▁▁▁█▁▁▁▁█   spikes of 1,900/s every 300 s
  top miss key               prod:v3:2041  (re-warmed by cron at :00, TTL 300, no jitter)
Postgres primary             CPU 31% → 74% for 2 s at each spike
                             connections 384 / 1,000  (12 pods × 32 threads, CONN_MAX_AGE=60)
HPA haat-web                 max replicas 40
```

The jitter in `get_product()` is there. But a cron job (a task that runs on a timer), written for the drop, is still running. It reloads the most popular keys every five minutes with a plain `SET … EX 300`.

This removes the jitter. So every 300 seconds, the most popular products expire together, and the primary jumps from 31% to 74%.

Then Rohan writes a second sum under it: 40 pods × 32 threads = **1,280** connections. The limit, `max_connections`, is **1,000**. The HPA is allowed to grow past what the database will accept.

Before he can show anyone, Rajesh rushes in with a printed page.

> **Rajesh:** "**Haat Mahotsav.** Our first national Diwali sale. Forty cooperatives, 18,000 products, a TV advert during the final of the dance show. It opens at **midnight on Friday 30 October**. A special offer to pull people in: **10,000 brass diya (oil lamp) sets at ₹99**. And the agency says 'a million users'."

The room is quiet. Kiran reaches for her coffee and finds the cup empty.

> **Arjun:** "A million people, one diya, one row."

**→ Next: [Chapter 3 · Midnight Diyas](#sc-s1-c3)**

## The maths, step by step

Here the chapter's numbers are worked out, from image traffic to replica lag.

**1. Image traffic wanted from origin.**

- First loads: 42,000 ÷ 120 s = **350 loads/s**.
- Requests: 350 × 4 heroes = **1,400 req/s**.
- Bytes: 350 × 2.2 MB = **770 MB/s**.
- In bits: × 8 = **6,160 Mbit/s = 6.16 Gbit/s**.
- web-1's card: 2,000 Mbit/s ÷ 8 = 250 MB/s.
- 250 ÷ 2.2 = about **113 landing loads/s**.
- So people wanted 3.1 times what the card could send.

**2. Dynamic requests.**

- 2,100 + 1,200 + 600 + 220 + 80 = **4,200 req/s**.
- Reads = 4,200 − 220 = 3,980.
- Read/write = 3,980 ÷ 220 = 18.1, about **18:1**.

**3. The N+1 page.**

- Before: 2,100 views/s × 41 queries = **86,100 queries/s**. No single Postgres server Haat could buy can do this.
- After: 2,100 × 7 = **14,700**.
- The landing API adds 1,200 × 3 = **3,600**.
- Total: about **18,300 read queries/s**, all on a 4-vCPU replica.

**4. Replica lag for buyers.**

- With an average lag of 11.4 s, a buyer who opened My orders within 11.4 s of paying saw nothing.
- u_88123 looked after 8.9 s (12:00:52.1 to 12:01:01.0).
- They bought again after 17.2 s.
- The replica was then 18.0 s behind. It missed the first order by 0.8 s.

**5. Duplicates.**

- Extra orders: 286 × 1 + 9 × 2 = 286 + 18 = **304**.
- Buyers with one order: 2,000 − (286 × 2) − (9 × 3) = 2,000 − 572 − 27 = **1,401**.
- Different buyers: 1,401 + 286 + 9 = **1,696**. This matches 2,000 − 304.
- By cause: 251 repeat buys + 53 double taps = **304**.

**6. Sell-out speed.**

- 2,000 pairs in 94 s = **21.3 reserves/s**.
- Checkout attempts were 220/s.
- So about 9 in 10 checkout requests did not end in a reservation. They were timeouts, retries, double taps and, after 12:01:34, "sold out" answers.

**7. Page size after WebP.**

- Images were 4 × 550 KB = 2.2 MB of the 2.4 MB page.
- The other 0.2 MB is HTML, JS and CSS.
- WebP is about 32% smaller (inside the published 25–34%).
- 2.2 × 0.68 = 1.5 MB.
- Plus 0.2 = **1.7 MB**.

**8. Rehearsal at the origin.**

- 5,000 sent − 1,900 reaching origin = 3,100 answered by the CDN.
- That is **62%** of dynamic requests.
- Data sent by origin fell from a demand of 6.16 Gbit/s to **140 Mbit/s**, 44 times less.

**9. The cliffhanger.**

- Connections today: 12 pods × 32 threads = **384** of 1,000.
- At the HPA maximum: 40 × 32 = **1,280**, which is more than 1,000.
- Break-even: 1,000 ÷ 32 = 31.25. So the **32nd pod** is the first that cannot connect.
- The 300 s spike: 1,900 misses/s on the popular keys. Each rebuild needs 7 queries. That is about 13,300 extra queries a second for about 2 s.

**10. Cost** (illustrative).

- About $3,900 a month before Phase B, and about $6,400 after.
- The extra $2,500 bought two 16-vCPU replicas, Redis, Kubernetes and the CDN.
- One more day of duplicate orders would have cost more in refunds and lost trust.

## In plain English

The same ideas are told here using a wedding guest register.

Think of a wedding. A helper at the gate checks a photocopy of the guest register. The copy is 11 seconds old. A runner keeps bringing newer copies.

You ask, "Has my aunt arrived?" The helper checks the copy and says "No." But your aunt walked in 8 seconds ago. So she is written down twice and gets two welcome sweets.

At the same time, the food van is trying to get in through the one small side gate. This is because the decorator printed "side gate" on the invitation instead of "main road".

The fix:

- For things that matter ("has she arrived?"), ask the person who holds the real register.
- For other things ("about how many guests so far?"), the photocopy is fine.
- Write the right address on the invitation.

Where this example does not fit: a photocopy can show its time, but a replica does not tell you its lag unless you ask. And at a wedding, nobody arrives twice on purpose. Online, a confused buyer with a "Buy" button will buy twice.

## Edge cases and exceptions

These are the unusual cases the design still has to handle.

- **Read-your-writes works per session.** A buyer pays on their phone and checks My orders on their laptop. The laptop has no `last_write_lsn`, so it may read from a slow replica. Two ways to cover this: route by user ID, or keep a short "wrote recently" note in Redis.
- **Removing slow replicas moves load to the primary.** If both replicas are slow at once, every read goes to the primary, which may then become slow too. So set a limit: drop the less important reads before you drop replicas.
- **`max-age=30` on logged-out pages can show "in stock" for 30 s after a sell-out.** Checkout, not the page, decides the truth. The worst case is a disappointed click, not an oversell.
- **The entitlement table only covers drops.** Normal products have no limit per person, by design.
- **The HMAC idempotency key is one per user per drop.** That is right for a one-per-person drop. It is wrong for a normal product, where a second order is allowed. Each product type needs its own key rule.
- **Celery on Redis can lose tasks** if Redis loses data. That is fine for emails and small images. It is exactly why ending holds stays in Postgres.
- **A cache with fixed TTLs and a timed reload** makes popular keys expire together. The jitter in the code does nothing if another writer replaces it.

## How to use this in an interview

Use this section to practise explaining replicas and caching in an interview.

This topic comes up as soon as you say "and we'll add read replicas". A good interviewer will ask what happens when a user reads right after writing. They will also ask if your business limits still work when the replica is behind.

**Things to say:**

- "Replicas are asynchronous. So I split reads. Reads that must be correct go to the primary. Reads that can be a little old go to replicas."
- "For read-after-write, I save the position of the user's last write. I only use a replica that has passed it."
- "A rule like one per person goes in the database: a primary key on (drop, user), added in the same transaction as the stock change."
- "Images and files never touch the app servers. They have names based on their content, on a CDN with an origin shield. The cache key ignores tracking labels."

| Red flag | Strong answer |
|---|---|
| "Read replicas fix read load", with no read-your-writes plan | "Replicas for reads that can be old. Primary for reads that must be correct. Read-your-writes using LSNs. Remove replicas over 2 s behind." |
| User IDs in a CDN cache key | "The key has only what changes the response. Tracking labels are ignored. Personal parts come from a small call that is not cached." |
| Enforcing a business rule only in app code | "A database rule enforces it. The app check is only there to show a friendlier error message." |

**Bar-raiser follow-up** (a harder question to test strong candidates): *"Your read-your-writes check needs the replica's replay position on every read. At 18,000 reads a second, isn't that an extra query per read?"*

**Answer:** Not if you cache it.

- Each app process asks each replica for `pg_last_wal_replay_lsn()` every 100 ms and compares in memory.
- A cached position is always older than the real one. So the only mistake is to use the primary when the replica had caught up. It never uses a replica that is behind.
- 40 pods × 4 worker processes × 2 replicas × 10 checks a second = 3,200 cheap queries a second.
- Checking on every read would be 18,000.
- Most reads have no recent write, so they skip the check.

## Mini-challenges

Test yourself with these short problems before you read the answers.

> **Mini-challenge:** A smaller creator drop brings 25,000 first loads in 60 seconds. Each load pulls 4 hero images of 550 KB. The origin network card can send 2 Gbit/s (illustrative). How much image bandwidth is wanted? What CDN hit ratio keeps the origin's share under the limit?

<details><summary>Answer</summary>

- First loads per second: 25,000 ÷ 60 = 416.7.
- Bytes per load: 4 × 550 KB = 2.2 MB.
- Wanted: 416.7 × 2.2 MB = 916.7 MB/s.
- In bits: × 8 = **7,333 Mbit/s ≈ 7.33 Gbit/s**.
- The origin can send 2 Gbit/s, so its share must be at most 2 ÷ 7.33 = **27.3%**.
- Hit ratio needed: 1 − 0.273 = **at least about 72.7%**.

In real life you want much more spare room. At 72.7% the card is at 100% and starts sending data again, as web-1 did. Images that never change, on a CDN with an origin shield, usually do much better. That is why the rehearsal saw 98.6% for files.

</details>

> **Mini-challenge:** The replica is 11 seconds behind. Orders are paid at 30 a second. 18% of buyers open My orders within 11 seconds of paying. How many buyers a second are told they have no orders? How many per minute?

<details><summary>Answer</summary>

- Buyers who check during the lag: 30 × 0.18 = **5.4 a second**.
- Per minute: 5.4 × 60 = **324**.

All 324 see "You have no orders", but their bank shows a payment. Some contact support. Some post screenshots. Some buy again, as on drop day.

That is why My orders must be correct. A worried buyer uses it to decide if they should press Buy again. Sending it to the primary adds very little load (80 req/s of 4,200 on drop day) and removes this whole type of complaint.

</details>

> **Mini-challenge:** The Kubernetes HPA can grow `haat-web` to 40 pods. Each pod runs gunicorn with 4 workers × 8 threads. `CONN_MAX_AGE = 60` keeps one database connection per thread. The primary has `max_connections = 1,000`. How many connections does the maximum need? At which pod does the database start to refuse them?

<details><summary>Answer</summary>

- Threads per pod: 4 × 8 = 32. So each pod keeps 32 connections.
- At the maximum: 40 × 32 = **1,280** connections. The limit is 1,000.
- Break-even: 1,000 ÷ 32 = 31.25.
- 31 pods use 992 connections.
- The **32nd pod** (1,024) is the first that cannot get all its connections.

It gets worse. Pods that cannot connect fail health checks or return errors. The other pods get busier, so the HPA adds *more* pods. Adding pods based on CPU, without counting connections, turns a database limit into a loop that feeds itself.

Arjun's rule: add up (most pods × connections per pod) for all apps. It must not be more than the database, or a connection pool in front of it, will accept.

</details>

## Check your understanding

1. **What do `write_lag`, `flush_lag` and `replay_lag` in `pg_stat_replication` measure, and which mattered on drop day?**

<details><summary>Answer</summary>

They measure how long the replica took to write, save and apply recent changes from the primary. On drop day, write and flush lag were milliseconds, so the data did arrive. `replay_lag` was 11.4 s on average, because the 4-vCPU replica was busy with 18,300 queries a second.

Queries see changes only after replay. So this is the delay that buyers felt.

</details>

2. **Why did the CDN not help the Varun landing page, even though `media.haat.shop` was on the CDN?**

<details><summary>Answer</summary>

The `{% cdn %}` tag changed image addresses in HTML only. The agency's page used the JSON API. The API returned `ImageField.url`, built from `MEDIA_URL`, which was the origin.

So every hero image went to `haat.shop/media/…` and reached web-1's disk and 2 Gbit/s card, directly or through the other servers. Two places used image addresses, and nobody owned the API one.

</details>

3. **What happens if a buyer's 10-minute hold expires before payment, now that `drop_entitlements` exists?**

<details><summary>Answer</summary>

The expiry job returns the stock and deletes the entitlement row in the same transaction. The buyer can try again. If stock is left, a new reserve adds a new entitlement.

If the job returned the stock but kept the entitlement, the buyer could never buy a pair they did not get. Doing both in one transaction keeps them matching.

</details>

4. **What happens if both replicas exceed 2 s of lag at once under the Phase B policy?**

<details><summary>Answer</summary>

Both are removed and every read goes to the primary. That is correct, but the primary now does all the reading and may slow down. A good plan sets an order:

- First stop or simplify less important reads (badges, recommendations).
- Keep saved product pages for longer.
- Keep correct reads and checkout on the primary.

Removing replicas protects correctness. Dropping less important work protects capacity.

</details>

5. **For the "sold so far" badge, would you read from the primary, a replica, or Redis? Why?**

<details><summary>Answer</summary>

Redis or a replica. The badge is only for show. Being a few seconds old changes nothing for the buyer, and it is asked for 600 times a second.

Phase B keeps it in Redis for 2 s, so the database gets at most one query per product variant (SKU) every 2 seconds. Keep the primary for reads that decide something, like the one-per-person limit.

</details>

6. **A synchronous standby or routing correctness reads to the primary: which would you choose for Haat's drop, and why?**

<details><summary>Answer</summary>

Send must-be-correct reads to the primary. It costs about 9% of primary CPU and affects only the few reads that decide something. A synchronous standby (a replica the primary waits for) makes every save slower during the drop.

Writes then depend on the standby being healthy. You also still need the stricter setting to make changes visible. Use synchronous replication when you must not lose data if the primary fails, not to fix old reads.

</details>

7. **Quick calculation: 2,400 product views a second, 7 queries each, plus 900 API calls at 3 queries each. How many read queries a second?**

<details><summary>Answer</summary>

- Product views: 2,400 × 7 = 16,800.
- API calls: 900 × 3 = 2,700.
- Total: 16,800 + 2,700 = **19,500 read queries a second**.

Before the N+1 fix (41 queries a page), product views alone would be 2,400 × 41 = 98,400. With a 97% Redis hit ratio on product JSON, the database would get about 3% of the product-view queries: about 500 a second.

</details>

8. **Quick calculation: 300 users with exactly 2 orders and 12 with exactly 3, in a 2,500-unit drop. How many duplicates, and how many distinct buyers?**

<details><summary>Answer</summary>

- Duplicates: 300 × 1 + 12 × 2 = 300 + 24 = **324**.
- Different buyers: 2,500 − 324 = **2,176**.
- Check: buyers with one order = 2,500 − 600 − 36 = 1,864.
- 1,864 + 300 + 12 = 2,176.

Each duplicate means one fan who did not get a pair.

</details>

## Key takeaways

- **A replica is a copy of the past.** Asynchronous copying is normal. When you read from a replica, you accept that the answer may be old.
- **List the reads that must be correct.** Limits, stock, order state, sessions and "what did I just do?" go to the primary or use read-your-writes.
- **Use database rules, not only checks.** "Check, then add" fails on a replica and when requests race. A primary key on (drop, user) does not fail.
- **The server should make idempotency keys.** A key the app makes new on each tap stops no duplicates.
- **Every byte needs an owner.** One API setting sent 6.16 Gbit/s of images to one network card. Use CDN addresses everywhere, with names based on content.
- **Cache keys have only what changes the response.** Tracking labels and user tokens in the key make the CDN pass everything through.
- **Count connections before you autoscale.** Pods × threads must fit the database.

## What next?

- **Next:** [Chapter 3 · Midnight Diyas](#sc-s1-c3): the Diwali sale, a million users, and one row of brass diyas.
- **Deep dive:**
  - [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them)
  - [CREATE INDEX CONCURRENTLY and how it fails](#db-schema-migrations/h-create-index-concurrently-and-how-it-fails)
  - [CDNs and the edge](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer)
  - [The five caching patterns](#sd-caching/h-3-the-five-caching-patterns)
- **Challenge the team:**
  - Which reads in your app would a buyer act on within 10 seconds of a write? Where do they go today?
  - If your CDN stopped for an hour on sale day, which one server would fail first?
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
