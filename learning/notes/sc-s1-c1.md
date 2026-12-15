---
title: Haat · Ch 1 · Two hundred pairs
track: The Scale Chronicles
date: 2026-12-15
summary: Haat's first Drop sells 263 pairs of hand-woven sneakers when only 200 exist, and a lost update, a payment call inside a transaction and an admin form are traced, proved and fixed with a guarded decrement and a reserve-pay-confirm flow.
---

## In short

Haat, a tiny marketplace for handmade goods, runs its first Drop: 200 pairs of ikat sneakers, promoted by a creator with 1.2 million followers. The site crawls at only 45 requests a second, and when the dust settles there are 263 orders for 200 pairs.

Three ordinary shortcuts caused it. The checkout code read the stock and wrote back an absolute number, so two buyers could both "take" the same pair. A 1.5-second payment call sat inside the database transaction, which widened that race 750-fold and pinned 14 of the site's 16 request slots. And an admin form saved a three-minute-old stock figure back over the live one.

The fix is small and permanent: let the database do the arithmetic with a guarded `UPDATE`, never call the network inside a transaction, and reserve stock before payment, with holds that expire on their own.

| Scale card | Value |
|---|---|
| Users | 4,800 registered; about 3,100 active on drop day |
| Peak RPS | 45 (36 page/API + 9 checkout) |
| Data | 1.6 GB PostgreSQL; 14 GB of images on local disk |
| Latency target | page p95 under 800 ms; checkout under 3 s (informal) |
| Monthly cost | about $230 (illustrative) |

**You'll learn:**

- why `stock = 56` loses sales and `stock = stock - 1` doesn't, under PostgreSQL's default isolation;
- how to use Little's law to find the real ceiling of a thread pool, and why it was 45 req/s, not 266;
- why a network call inside a database transaction is two bugs at once;
- how reserve → pay → confirm, with expiry, stops overselling without charging people for air;
- how to make payment webhooks and job queues safe to repeat, with nothing more than PostgreSQL.

> **Related tracks:** [Little's law, the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [Isolation levels and the anomalies they allow](#db-concurrency/h-isolation-levels-and-the-anomalies-they-allow) · [A strongly consistent conditional decrement](#sd-consistency/h-drop-stock-a-strongly-consistent-conditional-decrement-in-azure-sql) · [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless)

## Meet the cast

Each person keeps this role for the whole season. Anyone else in the story is known by role only.

| Name | Role | Defining trait |
|---|---|---|
| **Shyam Kulkarni** | CEO and co-founder | Sells the dream and counts things out loud. Has admin access he shouldn't have. |
| **Janaki Iyer** | CTO and co-founder | Wrote 80% of the code at 2 a.m. Knows where the bodies are buried, because she buried them. Corrects numbers in passing. |
| **Prabhu Rao** | Staff Engineer, joined five weeks ago | Fifteen years at a large retailer. Has seen this exact movie before. "Rule one: no theories without a graph." |
| **Ajay Nair** | Junior Developer, four months out of college | Asks "but why?" until people squirm, and is usually right to ask. |
| **Bhavani Menon** | On-call SRE, part-time contractor | Runs on filter coffee and spite. Her phone has exactly one alert configured. |
| **Kanchana Reddy** | Lead of a weavers' cooperative in Telangana | Warm and plain-spoken. Her cooperative spent four months weaving tonight's 200 pairs. |
| **Yamini Bhat** | Craft-and-fashion creator, 1.2M followers | Launches Drop #1 with a single story. |
| **Yuvan Malhotra** | Cricketer, 9M followers | Not in tonight's story. Yet. |

## 1 · The scene and the scale numbers

**Saturday 7 March 2026, 18:52. A co-working space in Bengaluru.**

Shyam is pacing. Janaki is pretending not to watch him. On the wall TV, a dashboard with three graphs refreshes every 60 seconds. Nobody is eating the samosas.

In eight minutes, Haat runs its first ever **Drop**: 200 pairs of hand-woven ikat sneakers, made by Kanchana Reddy's weavers' cooperative in Telangana over four months. Kanchana is on a video call from Hyderabad, smiling nervously, with a dozen weavers crowded behind her shoulder to see the launch.

At 19:00 sharp, **Yamini Bhat**, a craft-and-fashion creator with 1.2 million followers, will post a story with a swipe-up link.

"Two hundred pairs," Shyam says, for the fourth time. "We'll sell out in ten minutes. Maybe fifteen."

Prabhu, without looking up from his laptop: "The selling out isn't what worries me. It's what happens in second eleven."

Ajay sits next to Prabhu, because that's where the interesting sentences come from. Bhavani, the part-time SRE, is at home in Jayanagar with her first tumbler of filter coffee and her phone face-up on the table.

Here is Haat on the night, as precisely as anyone measured it afterwards.

| Metric | Value |
|---|---|
| Registered users | 4,800 |
| Daily active users | about 600 on a normal day; about **3,100** on drop day |
| Normal peak traffic | 8 req/s |
| **Drop peak** | **45 req/s** for about 5 minutes = **36 page/API requests** (about 0.06 s each) + **9 checkout attempts** (about 1.6 s each) |
| Read/write ratio | **4:1** by requests at the drop peak (36 : 9); about 40:1 on a normal day |
| Catalog | 1,150 products, about 3,400 variants |
| Orders to date | 9,400 |
| Database | 1.6 GB, managed PostgreSQL, 2 vCPU / 8 GB, `max_connections = 100` (the usual default), no replica |
| Media | 14 GB of JPEGs on the VM's local disk |
| Payload sizes | product page 2.4 MB: 4 hero JPEGs at about 550 KB, plus JS/CSS; HTML about 60 KB |
| Bandwidth | about 6 full page loads/s × 2.4 MB = 14.4 MB/s ≈ **115 Mbit/s** out of nginx at the peak |
| Latency, normal day | p50 120 ms / p95 450 ms / p99 900 ms |
| Latency, during the drop | p50 2.1 s / p95 6.8 s / p99 30 s (the gunicorn timeout) |
| Latency target | informal: page p95 under 800 ms, checkout under 3 s |
| Availability target | none written down ("it's usually up") |
| Compute | 1 VM, 4 vCPU / 16 GB; gunicorn 4 workers × 4 threads = **16 request slots** |
| Team | 3 full-time engineers (Janaki, Prabhu, Ajay) + Bhavani part-time; Shyam runs the business |
| Monthly cloud bill | about $230 (illustrative) |

The 45 req/s counts requests that reach gunicorn. nginx serves images straight off the disk: no request slot, but the same network card.

**The business goal** is simple: prove that Drops work. If tonight goes well, Shyam has two more cooperatives and a sports-star collaboration waiting to sign.

## 2 · The architecture before it breaks

Janaki built this in six weeks. For 8 requests a second it is a perfectly good system: one VM, one database, one codebase.

```mermaid
flowchart TB
  U["Shoppers, 78% on mobile"] -->|"HTTPS"| N
  subgraph VM["One VM: 4 vCPU, 16 GB RAM, single zone"]
    N["nginx<br/>serves /static and 14 GB of /media from disk"]
    G["gunicorn<br/>4 workers × 4 threads = 16 slots"]
    D["Django monolith<br/>catalog, cart, checkout, accounts, /admin"]
    CR["cron: nightly sitemap"]
  end
  N -->|"unix socket"| G
  G --> D
  D -->|"SQL over TLS, about 1 ms"| P["Managed PostgreSQL<br/>2 vCPU, 8 GB, max_connections = 100<br/>one primary, no replica, nightly backup"]
  D -->|"HTTPS charge, 1.2 to 1.6 s"| PSP["Payment provider API"]
  PSP -.->|"webhooks, logged only"| D
  D -->|"SMTP, about 400 ms"| MAIL["Mail relay"]
  ADM["Staff browser on /admin<br/>product form saves the whole row"] --> N
```

**The checkout path, step by step:**

1. The shopper taps **Buy now**: `POST /checkout/42/` with a card token from the provider's widget.
2. Django opens a database transaction.
3. It reads the product row, including `stock`. This is a plain `SELECT`, with no lock.
4. If `stock >= qty`, it calls the payment provider **synchronously** and waits 1.2–1.6 s for an answer.
5. It inserts the order row.
6. It sets `product.stock -= qty` in Python, then calls `product.save()`, which writes every column back.
7. It commits, then sends the confirmation email inline over SMTP (about 400 ms), and returns `302 /thanks/`.

On a normal day a checkout holds its thread for about 1.6 s (payment about 1.2 s, email about 0.4 s, plus a few ms of SQL). A product page holds one for about 60 ms.

This is the code Janaki wrote in week 2, at 2:14 a.m.:

```python
# orders/views.py
def checkout(request, product_id):
    qty = int(request.POST["qty"])
    with transaction.atomic():
        product = Product.objects.get(id=product_id)          # plain SELECT, no lock
        if product.stock < qty:
            return render(request, "sold_out.html")

        charge = psp.charge(token=request.POST["card_token"],  # 1.2–1.6 s network call,
                            amount=product.price * qty)        # INSIDE the DB transaction
        Order.objects.create(user=request.user, product=product,
                             qty=qty, charge_id=charge.id, status="PAID")

        product.stock -= qty                                   # arithmetic in Python
        product.save()                                         # writes EVERY column back
    send_confirmation_email(request.user, product)             # sync SMTP, about 400 ms
    return redirect("thanks")
```

> **Ajay, two weeks ago, in code review:** "Shouldn't the stock check and the decrement be… one thing?"
>
> **Janaki:** "We do 30 orders a day, Ajay. Ship it."
>
> She wasn't wrong, *at 30 orders a day.*

The product admin was generated by Django in four lines, and every field on it is editable, including `stock`.

**Janaki's mental model of capacity** went like this: "A request takes 60 ms and we have 16 slots, so 16 ÷ 0.06 ≈ 266 requests a second. We're fine at 45." It's wrong by a factor of six.

## 3 · The mistake and the war room

### The mistake

None of these was careless. Each was the fastest way to ship at 30 orders a day, and the system allowed every one.

1. **Check-then-act on stock, with a read-modify-write.** The code reads `stock`, decides in Python, and writes back an **absolute value** (`stock = 56`), not a relative one (`stock = stock - 1`). Under PostgreSQL's default, `READ COMMITTED`, two requests that both read 57 both write 56, and one sale vanishes: the classic **lost update**. Django's own docs warn that a read, `+= 1`, `save()` sequence can lose work, and recommend `F()` expressions.
2. **A 1.5-second network call inside the database transaction.** It widens the race window from about 2 ms to about 1,500 ms, and holds a thread and an open transaction throughout.
3. **The admin form saves the whole row.** `save()` with no `update_fields` writes every column, so saving the product form for any reason writes back the stock it showed *when it was opened*.
4. **The capacity sum nobody did.** Checkouts take about 1.6 s, not 60 ms. Little's law (L = λW: requests in the system = arrival rate × time each spends there) gives the real picture:

| Traffic at the drop peak | Rate (λ) | Time held (W) | Busy slots (L = λW) |
|---|---|---|---|
| Page views and API calls | 36 /s | 0.06 s | 2.16 |
| Checkout attempts | 9 /s | 1.6 s | **14.4** |
| **Total** | **45 /s** | | **16.56 needed, 16 available** |

The site saturates at **45 requests a second**, not 266. Once demand passes capacity, the queue in front of gunicorn grows without limit, and every request, including the cheap page views, waits in it.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 18:55:00 | Traffic 6 req/s. Shyam tweets "5 minutes" with a fire emoji. |
| 19:00:00 | Yamini's story goes live. |
| 19:00:20 | 38 req/s. Checkout attempts start. |
| 19:00:40 | **45 req/s and flat.** It isn't demand levelling off; it's the ceiling. nginx is queuing. |
| 19:01:10 | Product page p95 is **6.8 s**. Some checkouts wait 30 s, hit gunicorn's timeout and come back as `502`. |
| 19:01:30 | Bhavani's phone: `UptimeCheck haat.shop: response > 3000 ms (3 of 3 locations)`. It is the only alert Haat has. |
| 19:02:05 | Shyam opens the product in `/admin` "to add a countdown line". The form shows **stock: 31**. |
| 19:02:40 | First angry post: "@haatshop paid twice?? or not at all?? page just spins" |
| 19:04:50 | The product page flips to **SOLD OUT**. Shyam cheers. Ajay doesn't, because the order count on his screen says 232. |
| 19:05:12 | Shyam saves the admin form with a new title, "SOLD OUT, restock soon?" plus a folded-hands emoji. The form still carries **stock: 31**. |
| 19:05:13 | **Orders resume.** |
| 19:06:40 | Sold out again. |
| 19:07:30 | Kanchana, on video: "Shyam… our fulfilment sheet says **263 orders**. We wove two hundred." |
| 19:07:31 | Silence in the room. |

### The war room

The uptime page had fired at 19:01:30:

```plaintext
[TRIGGERED] UptimeCheck haat.shop · response > 3000 ms (3 of 3 locations)
Service: haat-web · Urgency: high · 19:01:30 IST · Assigned: bhavani.menon
```

```plaintext
#incident-drop-01 (created 19:08)

bhavani.menon   19:08  ack'd the uptime page. box CPU 38%, mem fine. p95 was 6.8s, now 900ms
                       because traffic died off. but Shyam says we OVERSOLD?
shyam.k         19:08  263 orders for 200 pairs. Yamini's followers are already posting receipts.
                       Kanchana's team can't make 63 more pairs this month. Possibly this year.
shyam.k         19:08  can we just set stock to -63 and let the system figure it out
janaki.iyer     19:09  please do not set anything to anything
janaki.iyer     19:09  First: stop more sales. Bhavani, can you flip it off?
bhavani.menon   19:09  no feature flags. the "sold out" logic is just stock==0 ...
                       and apparently stock isn't reliable lol
bhavani.menon   19:10  UPDATE site_flags SET value='off' WHERE key='checkout';  <- the maintenance
                       flag janaki added for migrations. checkout is now globally off. ALL products.
prabhu.rao      19:10  Good. Nobody touch /admin. Nobody touch the product. Nobody "fix" stock by hand.
shyam.k         19:10  …I might have touched /admin.
prabhu.rao      19:11  When.
shyam.k         19:11  Like 19:05? I changed the title to say sold out?
prabhu.rao      19:11  Okay. That's one thread. We pull it properly. Video call in 3.
ajay.nair       19:12  also seeing 2 webhook events for some orders in our log, could the
                       payment provider be double-firing??
bhavani.menon   19:12  tumbler #2 ☕. I have a thread dump and a pg_stat_activity from 19:01:50
                       if anyone wants evidence instead of vibes
prabhu.rao      19:12  Bhavani, I could hug you. Bring both to the call.
shyam.k         19:13  Yamini just DM'd. "is my audience getting refunds or shoes"
shyam.k         19:13  I need an answer I can post in 30 minutes
prabhu.rao      19:13  You'll get a true one in 60. A fast wrong one is worse.
```

## 4 · Live debugging

**19:15. Video call.** Prabhu shares his screen. "Rule one: no theories without a graph. Rule two: we prove it before we fix it."

### Step 1 · Is the box dying? (Bhavani)

```bash
$ uptime
 19:15:42 up 41 days,  load average: 3.12, 5.87, 2.04
$ vmstat 1 5
 r  b   swpd   free   buff  cache   si  so   bi   bo   in   cs us sy id wa
 2  0      0  9.1G   212M  4.8G     0   0    3   41 2210 5120 31  6 62  1
```

Her Grafana panel agrees: CPU **31–38%** for the whole drop, iowait **1%**.

"So it wasn't the machine," Bhavani says. "It was busy *waiting* for something."

Ajay: "But why would a two-thirds-idle server be slow?"

Prabhu: "Slots aren't CPUs. A thread waiting on the network uses no CPU and still can't take another request."

### Step 2 · What were the gunicorn threads doing? (Prabhu)

Bhavani's thread dump from 19:01:50, taken with `py-spy` on one of the four workers and repeated on the others:

```plaintext
$ py-spy dump --pid 2231
Thread 0x7f1c (active): "ThreadPoolExecutor-0_2"
    read (ssl.py:1134)
    recv_into (socket.py:705)
    ...
    charge (payments/client.py:41)
    checkout (orders/views.py:88)
Thread 0x7f1d (active): "ThreadPoolExecutor-0_3"
    read (ssl.py:1134)
    ...
    charge (payments/client.py:41)
...
summary across 4 workers: 14 of 16 threads in psp.charge()
```

"Fourteen of sixteen threads parked on the payment provider," Prabhu says. "Little's law said 14.4. That's our ceiling, and why the site felt broken. It does **not** explain 263 orders."

### Red herring: the payment provider is double-firing webhooks

Ajay pulls up the webhook log:

```plaintext
19:00:51.204 webhook evt_8Hk2... type=charge.succeeded   charge=ch_3Pq...
19:00:51.390 webhook evt_8Hk3... type=payment.captured   charge=ch_3Pq...
```

"Two events for the same charge! If we create an order per webhook…"

Prabhu: "Good instinct. Check three things: event IDs, whether our handler creates orders, and whether the 263 charge IDs are unique."

```sql
SELECT count(*), count(DISTINCT charge_id) FROM orders_order WHERE product_id = 42
  AND created_at >= '2026-03-07 19:00';
--  count | count
-- -------+-------
--    263 |   263
```

- The event IDs differ. They are two different event *types* for one charge, which is normal.
- The webhook handler only logs. Orders are created in the checkout view.
- All 263 orders have **distinct** charge IDs. **263 different people really paid.**

**Ruled out.** Ajay notes that the handler must be idempotent on `event_id` anyway: next time it *will* matter. One major provider documents that endpoints may receive the same event more than once, in any order, with retries for up to three days.

### Red herring: Postgres was slow

Janaki has a theory of her own. "The database is a 2-vCPU box. It was probably choking."

```sql
SELECT calls, round(mean_exec_time::numeric, 2) AS mean_ms, left(query, 60)
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 4;

 calls | mean_ms | left
-------+---------+------------------------------------------------------------
 18211 |    0.41 | SELECT "catalog_product"."id", ... WHERE "catalog_product".
  2934 |    0.37 | UPDATE "catalog_product" SET "name" = ..., "slug" = ..., ...
   263 |    0.52 | INSERT INTO "orders_order" ("user_id", "product_id", ...
  9120 |    2.10 | SELECT COUNT(*) AS "__count" FROM "orders_order" WHERE ...
```

```sql
EXPLAIN ANALYZE SELECT * FROM catalog_product WHERE id = 42;
 Index Scan using catalog_product_pkey on catalog_product
   (cost=0.28..8.29 rows=1 width=612) (actual time=0.021..0.022 rows=1 loops=1)
 Execution Time: 0.048 ms
```

Mean query times run from 0.37 ms to 2.10 ms, and the primary-key lookup takes 0.048 ms. Database CPU peaked at 41%. **Ruled out as the cause.** (Ajay circles the `COUNT(*)` on line four for later.)

But Prabhu's eye catches the next thing. Bhavani's 19:01:50 snapshot of `pg_stat_activity`:

```sql
SELECT pid, state, round(extract(epoch FROM now() - xact_start) * 1000) AS xact_ms,
       left(query, 50)
FROM pg_stat_activity WHERE datname = 'haat' ORDER BY xact_ms DESC NULLS LAST;

  pid  |        state        | xact_ms | left
-------+---------------------+---------+-----------------------------------------
 48811 | idle in transaction |    1490 | SELECT "catalog_product"."id", "catalog_
 48807 | idle in transaction |    1422 | SELECT "catalog_product"."id", "catalog_
 48815 | idle in transaction |    1318 | SELECT "catalog_product"."id", "catalog_
 ...   (14 rows)
```

"**Idle in transaction**, about 1.4 seconds each," Prabhu says. "Each read the stock, then went to the payment provider with the transaction open. The database wasn't slow. It was being handed stale numbers."

### Step 3 · Prove the lost update (Prabhu and Ajay)

Janaki logs a little, thankfully. The application log, filtered to product 42:

```plaintext
19:00:41.102 checkout req=7f3a product=42 read_stock=57
19:00:41.118 checkout req=91bc product=42 read_stock=57
19:00:42.690 checkout req=7f3a psp ok ch_3Pq.. 1572ms
19:00:42.694 checkout req=7f3a write_stock=56
19:00:42.731 checkout req=91bc psp ok ch_3Pr.. 1613ms
19:00:42.735 checkout req=91bc write_stock=56      <- two sales, one decrement
```

And here is the SQL the ORM actually sent, captured from the statement log:

```sql
UPDATE "catalog_product"
   SET "name" = '...', "slug" = '...', "price" = 699900, "stock" = 56, ...
 WHERE "id" = 42;
```

Ajay: "It writes `stock = 56`, not `stock = stock - 1`. So the database can't save us."

```mermaid
sequenceDiagram
  participant A as Request 7f3a
  participant B as Request 91bc
  participant DB as PostgreSQL, product 42
  participant PSP as Payment provider
  A->>DB: SELECT stock, reads 57
  B->>DB: SELECT stock, reads 57
  A->>PSP: charge, waits 1,572 ms
  B->>PSP: charge, waits 1,613 ms
  PSP-->>A: ok
  A->>DB: UPDATE SET stock = 56, then COMMIT
  PSP-->>B: ok
  B->>DB: UPDATE SET stock = 56, then COMMIT
  Note over DB: Two sales, one decrement. The true count is 55.
```

Prabhu explains the mechanics. Under `READ COMMITTED`, an `UPDATE` that meets a row another transaction has just changed waits for that transaction to commit, re-checks its `WHERE` clause against the newest row version, then applies its `SET`. (Here the updates were 41 ms apart, so 91bc didn't even wait.) But the `SET` is a constant, 56, computed from a read made 1.6 seconds earlier.

"With `stock = stock - 1`," Prabhu says, "Postgres applies the minus-one to the fresh row, and we'd have 55. Our operation wasn't an operation. It was a number."

**Reproduction on staging** (Ajay, 20:10):

```bash
$ psql staging -c "UPDATE catalog_product SET stock = 5 WHERE id = 42"
$ hey -n 40 -c 20 -m POST -d "qty=1&card_token=tok_test" https://staging.haat.shop/checkout/42/
$ psql staging -c "SELECT count(*) FROM orders_order WHERE product_id = 42"
 count
-------
     9          <- 5 units, 9 orders. Reproduced.
```

### Step 4 · The second wave (Janaki)

The lost updates account for some of the oversell, but not all. Janaki bins the orders into 10-second buckets:

```sql
SELECT date_bin('10 seconds', created_at, '2026-01-01') AS bucket, count(*)
FROM orders_order WHERE product_id = 42 AND created_at >= '2026-03-07 19:00'
GROUP BY 1 ORDER BY 1;

  bucket   | count
-----------+------
 19:04:40  |   9
 19:04:50  |   2      <- "SOLD OUT" appears
 19:05:00  |   0
 19:05:10  |  14      <- ??? sales resume
 19:05:20  |   9
 ...
```

There are no orders for 20 seconds, then a fresh burst. Bhavani greps the nginx access log:

```bash
$ grep '19:05:1[0-3]' /var/log/nginx/access.log | grep POST
10.0.3.7 - shyam [07/Mar/2026:19:05:12 +0530] "POST /admin/catalog/product/42/change/ HTTP/1.1" 302 ...
10.0.8.2 - -     [07/Mar/2026:19:05:13 +0530] "POST /checkout/42/ HTTP/1.1" 302 ...
```

Everyone looks at Shyam's video tile.

"I opened the form at 19:02 to add a countdown," Shyam says slowly. "I got distracted. When it sold out, I changed the title and hit save."

"And the form still had **stock: 31** from three minutes earlier," Prabhu says gently. "This isn't on you, Shyam. A screen that lets anyone overwrite live inventory with a three-minute-old number is a design bug. Your click just found it."

Janaki checks the second wave too: 31 distinct `write_stock` values, 30 down to 0, no repeats. The crowd had thinned, so no two reads overlapped. "We got lucky," she says. "Luck is not a mechanism."

### The root cause

Written down by Janaki at 20:40:

| Contributor | Evidence | Oversold units |
|---|---|---|
| Lost updates: an absolute-value write after a stale read, with a 1.5 s race window | 232 orders before the first SOLD OUT; duplicate `write_stock` values in the log; staging repro of 5 units → 9 orders | **32** |
| Admin form wrote back stale stock (31), reopening sales | nginx admin POST at 19:05:12; orders resume at 19:05:13; 31 orders in the second wave | **31** |
| **Total** | 200 + 32 + 31 = 263 | **63** |

**Three amplifiers:**

1. The payment call inside the transaction widened the race window about **750-fold**.
2. The same call pinned 14 of 16 threads, so the site felt broken even for people just browsing.
3. The only alert was an uptime check. Nothing watched for more orders than pairs.

"Nobody here did anything wrong," Prabhu says. "Janaki wrote reasonable code for 30 orders a day. Shyam clicked a save button that should never have had stock on it. The system allowed it, so we change the system."

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 19:10 | Checkout disabled globally with the `site_flags` maintenance switch | **Every** product stops selling for about 35 minutes. |
| 19:18 | `stock` made read-only in the admin (`readonly_fields = ["stock"]`) and deployed | Ops can no longer fix stock through the UI. Corrections now mean SQL by hand, which is risky and unaudited. |
| 19:40 | **Hotfix:** an atomic conditional decrement *before* charging; the payment call moved outside the transaction (code below) | A failed charge gives the unit back, best effort. If the process dies in between, the unit leaks; a nightly script reconciles by hand. |
| 19:42 | gunicorn threads raised from 4 to 8 per worker (**32 slots**) | Up to 32 database connections, still under 100. Headroom, but the payment call still hogs slots. |
| 19:45 | Checkout re-enabled for everything except product 42 | — |
| 20:55 | Postgres setting `idle_in_transaction_session_timeout = '5s'` | A legitimate long transaction would now be killed. Acceptable: nothing *should* do that. |
| 21:15 | 63 customers emailed, refunded, and given priority on the restock list. Shyam posts a public, blameless apology. | 63 manual refunds. Brand damage, partly repaired by the honesty. |

**The 19:40 hotfix:**

```python
# orders/views.py (hotfix, 19:40)
from django.db.models import F

def checkout(request, product_id):
    qty = int(request.POST["qty"])
    with transaction.atomic():                                   # now lasts about 2 ms
        updated = (Product.objects
                   .filter(id=product_id, stock__gte=qty)
                   .update(stock=F("stock") - qty))              # one atomic statement
        if updated == 0:
            return render(request, "sold_out.html")
    # outside the transaction from here on
    try:
        charge = psp.charge(token=request.POST["card_token"],
                            amount=price_for(product_id) * qty)
    except PaymentError:
        Product.objects.filter(id=product_id).update(stock=F("stock") + qty)  # best-effort give-back
        raise
    Order.objects.create(user=request.user, product_id=product_id,
                         qty=qty, charge_id=charge.id, status="PAID")
    send_confirmation_email(request.user, product_id)            # still inline, for now
    return redirect("thanks")
```

The SQL it sends:

```sql
UPDATE catalog_product SET stock = stock - 1
 WHERE id = 42 AND stock >= 1;            -- 1 row = you got it; 0 rows = sold out
```

The admin change is one line: `readonly_fields = ["stock"]`.

> **Wait, why this?** *"Why the conditional `UPDATE … WHERE stock >= 1` instead of `SELECT … FOR UPDATE` and then the old Python logic? Isn't locking the row the 'proper' way?"* — Ajay
>
> **Reasoning and trade-offs** (Prabhu):
> - **Both are correct.** `SELECT … FOR UPDATE` takes the row lock at read time, so a second buyer waits until the first commits, and then sees fresh stock.
> - **Lock hold time differs.** With `FOR UPDATE`, the lock lasts from the read to the commit, including any Python in between (in the old code, a 1.5 s payment call). With one conditional statement, it lasts about a millisecond. On a single hot row during a drop, lock hold time *is* your throughput: at 1 ms the row tops out around 1,000 decrements a second; at 100 ms, around 10.
> - **No retry logic.** Zero rows updated is a clean "sold out". Nothing aborts, and nothing needs retrying.
> - **The catch with both:** they serialise on **one row**. That's fine at 9 checkouts a second. Remember this row. It comes back in Chapter 3.
> - *When the alternative would win:* when the decision needs several rows or complex logic, such as a bundle that needs three SKUs, or a per-customer limit across orders. Then you lock everything you need with `FOR UPDATE`, in a consistent order to avoid deadlocks, and keep the transaction short.

### Phase B · The permanent fix

The hotfix stops the oversell, but threads still wait on the payment call, stock can leak, and stock still lives on a row every product edit touches. Phase B took one two-week sprint.

**Design goals:** one source of truth for stock that the database refuses to let go negative; no network calls inside transactions or on request threads; every payment step safe to retry; unfinished purchases return their stock automatically; one module allowed to change stock, with every change audited.

**1. Split inventory out of the product row.**

```sql
CREATE TABLE inventory (
  sku_id      bigint  PRIMARY KEY REFERENCES sku(id),
  on_hand     integer NOT NULL,               -- physical units in the cooperative's store
  available   integer NOT NULL,               -- on_hand minus active reservations
  version     bigint  NOT NULL DEFAULT 0,
  CONSTRAINT available_nonneg     CHECK (available >= 0),   -- the last line of defence
  CONSTRAINT available_le_on_hand CHECK (available <= on_hand)
);

CREATE TABLE inventory_audit (
  id          bigserial PRIMARY KEY,
  sku_id      bigint  NOT NULL,
  delta       integer NOT NULL,               -- always relative, never absolute
  reason      text    NOT NULL,               -- 'reserve', 'expire', 'restock', 'stocktake'
  actor       text    NOT NULL,               -- user or job name
  created_at  timestamptz NOT NULL DEFAULT now()
);
```

Stock isn't on the product any more, so the product form can't reach it. Stock changes go through one module, `inventory`, with four functions (`reserve`, `confirm`, `release`, `adjust`), each writing a relative `delta` to `inventory_audit` in the same transaction. A restock is `adjust(sku, +50)`, never "set stock to 50".

**2. Reserve, then pay, then confirm.** This is a state machine with a timeout.

```mermaid
stateDiagram-v2
  [*] --> HELD: reserve, available minus qty
  HELD --> CONFIRMED: webhook says paid
  HELD --> EXPIRED: 10 minutes pass
  HELD --> RELEASED: shopper cancels or payment fails
  EXPIRED --> CONFIRMED: late payment, re-reserve succeeds
  EXPIRED --> REFUNDED: late payment, re-reserve fails
  CONFIRMED --> [*]: on_hand minus qty
  RELEASED --> [*]: available plus qty
  REFUNDED --> [*]: automatic refund sent
```

The reserve step is one short transaction, about 2 ms:

```sql
BEGIN;
UPDATE inventory SET available = available - :qty, version = version + 1
 WHERE sku_id = :sku AND available >= :qty;             -- 0 rows → ROLLBACK, "sold out"
INSERT INTO orders (id, user_id, state, idempotency_key)
     VALUES (:order_id, :user, 'PENDING_PAYMENT', :idem_key);   -- UNIQUE(idempotency_key)
INSERT INTO reservations (id, order_id, sku_id, qty, state, expires_at)
     VALUES (:res_id, :order_id, :sku, :qty, 'HELD', now() + interval '10 minutes');
INSERT INTO jobs (kind, payload, run_at)                 -- enqueued in the SAME transaction
     VALUES ('expire_reservation', jsonb_build_object('res_id', :res_id),
             now() + interval '10 minutes');
INSERT INTO inventory_audit (sku_id, delta, reason, actor)
     VALUES (:sku, -:qty, 'reserve', :user);
COMMIT;
```

The expiry job does the mirror image, guarded by `WHERE state = 'HELD'`, so a reservation that was already paid or released is left alone.

**3. A hosted payment page.** The browser goes to the provider's hosted checkout, with Haat's order ID as the **idempotency key**, so a retried "create payment" call returns the original result instead of a second charge. One major provider documents that it saves the first response and replays it for retries, and removes keys after 24 hours; check your own provider's rules. The gunicorn thread now returns in about 30 ms instead of 1,600 ms. Card data never touches Haat's servers.

**4. An idempotent webhook handler.**

```sql
BEGIN;
INSERT INTO processed_events (event_id) VALUES (:evt) ON CONFLICT DO NOTHING;
-- 0 rows inserted → already handled → COMMIT and return 200
UPDATE reservations SET state = 'CONFIRMED' WHERE order_id = :oid AND state = 'HELD';
UPDATE orders       SET state = 'PAID'      WHERE id = :oid AND state = 'PENDING_PAYMENT';
UPDATE inventory    SET on_hand = on_hand - :qty WHERE sku_id = :sku;   -- only if the reservation UPDATE changed 1 row
COMMIT;
```

The handler returns `200` quickly. The state guards (`AND state = 'HELD'`) mean a repeated or out-of-order event changes nothing.

**The nasty edge case Ajay found:** the payment succeeds at minute 11, but the reservation expired at minute 10. The handler sees `state = 'EXPIRED'` and tries to re-reserve one unit with the same conditional `UPDATE`. If that fails, it issues an **automatic refund** (idempotency key `refund:{order_id}`) and an apology email. Either way, nobody is charged for air.

> **Wait, why this?** *"Why reserve before payment? Can't we just take the money, and if we run out, refund? Fewer moving parts."* — Shyam
>
> **Reasoning and trade-offs** (Janaki):
> - **Pay-then-allocate is simpler:** no holds, no expiry job. But when demand is ten times supply, it means charging hundreds of people and refunding most of them, with refunds taking days to land. That's tonight's disaster, made routine.
> - **Reserve-then-pay never sells what you don't have,** and the `CHECK` constraint makes that a property of the database.
> - **The cost is abandoned holds:** a unit can be invisible for up to 10 minutes. Hence the expiry job, and perhaps a shorter hold during drops (5 minutes, illustrative). Operationally it's one table, one job type and a state machine to test, with no new infrastructure.
> - *When the alternative would win:* effectively unlimited stock (digital goods, print-on-demand), or when supply comfortably exceeds demand. Holds add complexity for nothing there.

**5. A job runner on Postgres, with no new infrastructure.**

```sql
SELECT id, kind, payload FROM jobs
 WHERE run_at <= now() AND state = 'ready'
 ORDER BY run_at
 FOR UPDATE SKIP LOCKED LIMIT 50;       -- many workers, no double-processing
```

`SKIP LOCKED` skips rows another worker has locked, so two workers never take the same job. The PostgreSQL docs warn that it gives an inconsistent view, which suits a queue and not a report. Confirmation emails move here too, so they no longer cost 400 ms inside the request.

**6. Guardrails and observability.**

- Alerts on: p95 latency per endpoint; busy-thread ratio above 75%; any session idle in transaction for more than 2 s; and **`orders_confirmed > on_hand_at_drop_start`**, a direct oversell alarm.
- A **load test in CI before every drop**: 300 virtual users against 50 units of stock. The assertion is "exactly 50 confirmed orders, 0 negative stock".

```javascript
// k6 drop rehearsal (shape only)
export const options = { vus: 300, duration: '60s' };
export default function () {
  http.post(`${BASE}/checkout/${SKU}/`, { qty: 1 },
            { headers: { 'Idempotency-Key': uuidv4() } });
}
// after the run: SELECT count(*) FROM orders WHERE sku_id = ... AND state = 'PAID'  → must equal 50
```

**7. Real feature flags:** per-product `drop_open`, plus a global `checkout_enabled`, both changeable in seconds without a deploy.

### The architecture after the fix

```mermaid
flowchart TB
  U["Shoppers"] -->|"HTTPS"| N
  subgraph VM["Same VM: 4 vCPU, 16 GB"]
    N["nginx<br/>static and media still from disk"]
    G["gunicorn 4 × 8 = 32 slots<br/>every request under 100 ms"]
    subgraph MONO["Django modular monolith"]
      CK["checkout: reserve, then redirect"]
      INV["inventory module<br/>the only writer of stock"]
      WH["webhooks: idempotent on event_id"]
      ADM["admin: stock read-only"]
    end
    W["job workers × 2<br/>SKIP LOCKED: expiry, emails, refunds"]
  end
  N --> G
  G --> CK
  CK --> INV
  WH --> INV
  INV -->|"short transactions, about 2 ms"| P["PostgreSQL primary<br/>inventory, CHECK keeps available at 0 or more<br/>orders, reservations, jobs, audit"]
  W --> P
  CK -->|"redirect"| PSP["Payment provider<br/>hosted checkout page"]
  PSP -.->|"webhooks"| WH
```


**Rehearsal results, two weeks later:** 300 virtual users against 50 units produced **50 confirmed orders** and **0** negative stock. Checkout p95 fell to **140 ms**, from 1,600 ms. At a simulated 45 req/s, about **3 of 32** slots were busy. The bill was unchanged at about $230 (illustrative): nothing bought, just less waiting.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why not just set the isolation level to SERIALIZABLE and keep the old code?

*Asked by Ajay.*

**Reasoning and trade-offs:** It would make the old code *correct*. PostgreSQL's Serializable Snapshot Isolation would detect the conflict and abort one transaction with a serialization failure (SQLSTATE `40001`). But then:

- every caller needs retry logic, and with the payment call inside the transaction a naive retry could **charge the card twice**;
- during a drop, most checkouts on the hot row would abort and retry, burning capacity when you have none;
- it hides the real design flaw, the network call inside the transaction.

*When the alternative wins:* `SERIALIZABLE` is the right tool when an invariant spans many rows and is hard to express as a single guarded statement, such as "no doctor is left with zero on-call shifts". For one counter, a guarded `UPDATE` is simpler and faster.

### Q2. Why keep stock in Postgres at all, when everyone uses Redis `DECR` for flash sales?

*Asked by Bhavani: "Single-threaded, atomic, microseconds."*

**Reasoning and trade-offs:** At 9 checkouts a second, Postgres is nowhere near its single-row limit, and keeping stock next to orders means **one transaction** covers "decrement stock, create order, enqueue expiry". Add Redis, and you have two sources of truth. What happens when Redis says "reserved" and the Postgres insert fails? Or when Redis fails over? Its replication is asynchronous, and the Redis Cluster specification describes windows in which acknowledged writes can be lost. You'd need reconciliation jobs, run by one part-time SRE.

*When the alternative wins:* when the hot row's lock wait becomes the bottleneck, in the hundreds to thousands of attempts a second on one SKU. Even then, you use Redis as a **gate** in front of Postgres that hands out cheap "no"s, not as the system of record. Hold that thought for Chapter 3.

### Q3. A job queue in a Postgres table? Why not RabbitMQ, SQS or Kafka?

*Asked by Ajay: "Isn't that an anti-pattern?"*

**Reasoning and trade-offs:** The killer feature is **enqueueing in the same transaction as the business write**. If the reservation commits, its expiry job exists; if it rolls back, the job doesn't. An external broker would need the transactional outbox pattern for that guarantee. And there's nothing new to run, patch or pay for. The limits are real: polling adds load to the primary, a big backlog bloats the table and needs vacuuming, and there's no fan-out to many subscribers.

*When the alternative wins:* when job volume grows into the hundreds a second, or several services need the same event. Then move to a real broker and keep the outbox for the transactional part. Kafka arrives in Chapter 4, for different reasons.

### Q4. If inventory is now a "module", why not make it a microservice now and save the migration later?

*Asked by Prabhu, playing devil's advocate.*

**Reasoning and trade-offs:** A separate service turns a 2 ms local transaction into a network call with its own failure modes. Reserve-and-create-order would become a distributed transaction, so you'd need a saga *today*, with five people. What you actually need now is a **boundary**: one module that owns the `inventory` table, with no other code allowed to touch it. If that holds for six months, extracting it later is mostly mechanical. If you extract first and the boundary is wrong, you've built a distributed monolith.

*When the alternative wins:* when a team, a scaling profile or a failure domain forces the split. Not before.

## 7 · The cliffhanger

**Tuesday 14 April 2026, 11:40.**

Drop #2 on Saturday 4 April went perfectly: 150 pairs of Kutch embroidery from a collective in Gujarat, **150 orders, 0 oversold**, and a checkout p95 of 160 ms. Kanchana sent a voice note that was mostly laughing. Shyam has framed the post-mortem by the coffee machine, which Bhavani considers a threat.

Ajay has started a notebook titled *Things That Will Bite Us*. Page 1 says "who else can write stock?", underlined twice. He is scrolling the capacity panel Prabhu made everyone add:

```plaintext
Drop #2 peak (52 req/s)
  app CPU ............... 24%
  DB CPU (2 vCPU) ....... 22%   <- at 52 req/s
  nginx egress .......... 118 Mbit/s
  slowest query ......... SELECT COUNT(*) FROM orders_order WHERE product_id = ...
                          Seq Scan on orders_order (rows=14,880) 3.4 ms, 41 calls per product page
```

He frowns. *Forty-one* queries on every product page view. A `COUNT(*)` that scans the whole orders table. Fine at 14,880 rows. At a million?

Then Shyam bursts in, phone held high like a trophy.

> **Shyam:** "**Yuvan Malhotra.** The cricketer. Nine million followers. He wants a signature collab, 2,000 pairs, and he'll announce it on his channel the night before. Launch is in **six weeks**, on the day of the league final. His manager says his last merch drop did 'like 40,000 people in the first two minutes'."

Ajay quietly opens a calculator, then turns to page 2 of the notebook:

```plaintext
40,000 concurrent shoppers, refreshing about every 10 s   ->  about 4,000 req/s   (77x drop #2)
DB CPU: 22% at 52 req/s, times 77                         ->  about 1,700% of a 2-vCPU database
First page loads: 40,000 x 2.4 MB in about 2 minutes      ->  96 GB, about 6.4 Gbit/s sustained
                  all from ONE VM's local disk, through ONE network card
                  (check your VM size's network cap; illustrative small sizes are 1-2 Gbit/s)
```

Prabhu has read it over his shoulder and is already pulling on his headphones.

> **Prabhu:** "Janaki. Clear your calendar. We need a CDN, a cache, read replicas, and someone to tell me why the product page runs forty-one queries."
>
> **Janaki** *(from across the room, not looking up)*: "It's forty-*three* on mobile."

Bhavani's phone buzzes. It's a calendar invite: **"Yuvan Drop: Capacity Review, Day 1 of 42."**

**→ Next: [Chapter 2 · The Replica Remembers](#sc-s1-c2)**

## The maths, step by step

Every number in this chapter, derived and checked twice.

**1. Janaki's wrong model.** If every request took 60 ms, 16 slots would serve 16 ÷ 0.06 = **266.7 req/s**. The flaw is the word "every".

**2. Little's law on the slots** (L = λW).

- Pages and API: 36 × 0.06 = **2.16** slots.
- Checkout: 9 × 1.6 = **14.4** slots. The 1.6 s is the normal-day hold (payment about 1.2 s + email about 0.4 s). At the peak the provider ran slower, so the real figure was worse.
- Total: 2.16 + 14.4 = **16.56** needed, 16 available. Utilisation 16.56 ÷ 16 = **103.5%**, so the queue grows without limit.
- Cross-check: the thread dump showed 14 threads in the payment call; the law predicts 14.4.

**3. How fast the queue grew.** The average request holds a slot for 16.56 ÷ 45 = 0.368 s, so 16 slots complete 16 ÷ 0.368 = **43.5 req/s**. Arrivals exceed that by about 1.5 a second: over 5 minutes, about 450 queued requests, or about 10 s of waiting at the back. Shoppers tapping again add to λ and make it worse. Hence p95 6.8 s and a p99 at the 30 s timeout.

**4. Open transactions.** 9 checkouts/s × about 1.5 s payment call = **13.5**. Bhavani's snapshot showed 14 sessions idle in transaction.

**5. The race window.** About 2 ms without the payment call, about 1,500 ms with it: 1,500 ÷ 2 = **750-fold** wider. On average 9 × 1.5 = 13.5 checkouts sit inside the window at any moment.

**6. The hot-row ceiling** = 1 ÷ lock hold time. At 1 ms: **1,000** decrements/s. At 100 ms: **10**/s. At 1.5 s (a `FOR UPDATE` around the old payment call): **0.67**/s.

**7. The oversell.** 232 orders before the first SOLD OUT − 200 = **32** lost decrements. The admin reset stock to 31, and 31 more sold: **31**. Total 32 + 31 = **63**; orders 200 + 63 = **263**.

**8. Bandwidth.** About 6 full page loads/s × 2.4 MB = 14.4 MB/s; × 8 = **115.2 Mbit/s**, all from nginx's disk, outside the gunicorn slots.

**9. Database connections.** One per thread: 16 before, 32 after, against `max_connections = 100`. The rule "processes × threads ≤ `max_connections`" holds today. Chapter 3 breaks it.

**10. After the fix.** A checkout now holds a slot for about 0.03 s.

- 36 × 0.06 + 9 × 0.03 = 2.16 + 0.27 = **2.43** slots: about **3 of 32**, or 2.43 ÷ 32 = **7.6%**.
- Checkout's share fell from 14.4 slots to 0.27: 14.4 ÷ 0.27 = **53×** less, with no new hardware. The bill stays at about $230 a month (illustrative).
- New ceiling for the same mix: 2.43 ÷ 45 = 0.054 s per request, so 32 ÷ 0.054 = about **593 req/s**, if the database and network keep up.

**11. The cliffhanger.**

- 40,000 shoppers ÷ 10 s per refresh = **4,000 req/s**; 4,000 ÷ 52 = 76.9, about **77×** Drop #2.
- Database: 22% × 77 = 1,694%, about **1,700%** of a 2-vCPU database.
- Images: 40,000 × 2.4 MB = 96,000 MB = **96 GB**; ÷ 120 s = 0.8 GB/s; × 8 = **6.4 Gbit/s**, through one network card.

## In plain English

Picture a railway reservation counter with two clerks and one paper chart of berths. The first clerk reads "57 left" and walks to the phone to confirm a passenger's payment. The second clerk does the same. Both come back and write "56" over the chart. Two tickets, one berth crossed off. Then the station master, tidying up, copies his three-minute-old photocopy, which says "31", over the real chart. That's the admin form.

A sensible station has the clerk cross off a berth *first*, with one stroke of the pen, then take the payment. If the payment fails or the passenger vanishes for ten minutes, the berth goes back. And only clerks may write on the chart.

Where the analogy breaks: a real chart is one physical object, so clerks would queue for it and the race couldn't happen. Software gives each request its own private copy of "57", which is why the database must do the arithmetic.

## Edge cases and exceptions

- **One row is still one row.** The guarded `UPDATE` serialises on a single inventory row: fine at 9 a second, not at 1,500 attempts a second for a doorbuster.
- **Abandoned holds hide stock.** A pair can show "sold out" while it sits in a cart that will never pay. Expect a trickle of sales after each expiry wave.
- **There's no per-customer limit yet.** Nothing stops one person buying twice. A limit checked in application code has the same check-then-act shape as tonight's bug; it needs a database constraint.
- **Manual SQL bypasses everything.** `readonly_fields` protects a form, not the database. Only database grants close that door, and other writers, such as an import script, can appear later.
- **Webhooks can be late or lost.** Idempotency handles duplicates, but a webhook that never arrives leaves a paid order pending until expiry. A reconciliation job that asks the provider about stuck orders is the safety net.
- **Multi-SKU orders need ordered locking.** A bundle must lock its SKUs in a consistent order, for example by `sku_id`, or two bundles can deadlock.

## How to use this in an interview

This shows up as "design checkout for a limited-stock sale" or "how do you never sell more than you have?". The interviewer is listening for where you put the invariant.

**Things to say:**

- "Stock never goes below zero. The database enforces it with a guarded decrement and a `CHECK` constraint, not application arithmetic."
- "Transactions last milliseconds. No network call, especially a payment call, sits inside one."
- "Reserve, then pay, then confirm, with a hold that expires and an idempotency key on every payment step."
- "Let me do Little's law per request type. The slow path sets the ceiling, not the average."

| Red flag | Strong answer |
|---|---|
| "Just use SERIALIZABLE", with no plan for retries or idempotency | "A guarded `UPDATE … WHERE available >= qty` for one counter; `SERIALIZABLE` with retries and idempotent side effects when the invariant spans rows." |
| Holding a transaction open across a payment or other network call | "Reserve in a short transaction, commit, call the provider, then confirm in a second short transaction driven by the webhook." |
| Fixing oversell with a monitoring alert instead of a constraint | "A `CHECK (available >= 0)` makes oversell impossible; the alert catches the writer I forgot." |

**Bar-raiser follow-up:** *"Your guarded decrement serialises on one row. Marketing wants 10,000 units at ₹99 with 1,500 attempts a second. What breaks first?"*

**Answer:** At about 4 ms per reserve under load, one row tops out at 1 ÷ 0.004 = 250 reserves a second. With 1,500 arriving, the lock queue grows by 1,250 a second, and every waiter holds a database connection, so lock contention becomes connection exhaustion for the whole site. First, stop most requests reaching the row: an admission rate or waiting room at the edge, and a cheap gate that says "no" once stock is gone, with Postgres still the record. Then split the row into buckets so reserves run in parallel. Neither replaces the constraint; they protect it.

## Mini-challenges

> **Mini-challenge:** A bigger Drop brings 30 checkout attempts a second. Each checkout still holds a gunicorn thread for 1.6 s because the payment call is synchronous, and Haat now has 32 slots. How many slots does checkout alone need, and is the site saturated? Redo the sum with the hosted payment page, where a checkout holds a thread for 0.03 s.

<details><summary>Answer</summary>

Little's law: busy slots = arrival rate × time held.

- Synchronous payment: 30 × 1.6 = **48** busy slots for checkout alone, against 32. Utilisation is 48 ÷ 32 = 150% before a single page view is counted, so the queue grows every second and latency climbs without limit.
- Hosted page: 30 × 0.03 = **0.9** slots, under one of 32.

Moving the slow call off the request thread cut checkout's slot cost by 1.6 ÷ 0.03 = about 53×. No hardware upgrade gets you that factor. The payment still takes 1.5 s, but it happens in the shopper's browser and on the provider's servers, not in Haat's thread pool.

</details>

> **Mini-challenge:** A hot inventory row is updated by a reserve transaction that holds the row lock for 4 ms. What is the row's ceiling in reserves per second? During a sale, 600 attempts a second arrive for 10 seconds. How many are waiting in the lock queue at the end of those 10 seconds, if none give up?

<details><summary>Answer</summary>

One row serialises its updates, so the ceiling is 1 ÷ lock hold time.

- Ceiling: 1 ÷ 0.004 s = **250 reserves a second**.
- Excess: 600 − 250 = 350 a second join the queue.
- After 10 s: 350 × 10 = **3,500** waiting.

The last one waits 3,500 ÷ 250 = 14 s for the lock. Worse, each waiter usually holds a database connection: at 350 new waiters a second, a `max_connections` of 100 is gone in 100 ÷ 350 = 0.29 s. That's how lock contention becomes a site-wide outage, and why the row must eventually be split.

</details>

> **Mini-challenge:** Stock is 200. The race window (read to write) is 1.5 s, and 9 checkouts arrive each second. On average, how many requests are inside the race window at any moment? A colleague says, "So we lose 13.5 updates a second." Explain why that's wrong, and what the lost-update count really depends on.

<details><summary>Answer</summary>

Little's law: 9 × 1.5 = **13.5** requests in the window on average.

That's not a loss rate. An update is lost only when two requests read the **same** value and both write a number computed from it. If B reads after A has written, B sees the fresh value and nothing is lost, even though their windows overlap. So the count depends on interleaving: how many reads land between one write and the next. On Drop night that cost 32 units in about 5 minutes, far fewer than 13.5 × 300 = 4,050. The real fix is to make overlaps harmless by letting the database compute `stock - 1` on the fresh row.

</details>

## Check your understanding

1. **Under `READ COMMITTED`, what does PostgreSQL do when an `UPDATE` finds its target row was just changed by another transaction that then commits?**

<details><summary>Answer</summary>

It waits for the other transaction, then re-evaluates its `WHERE` clause against the newest row version and, if the row still matches, applies its `SET` to that version. So `stock = stock - 1 WHERE stock >= 1` uses fresh data and is safe. A constant computed earlier, like `stock = 56`, is applied as-is and overwrites the other sale.

</details>

2. **Why did Django's `product.save()` make the admin form dangerous, and what does `update_fields` change?**

<details><summary>Answer</summary>

`save()` without `update_fields` writes every column back. The form loaded `stock: 31` at 19:02; saving a title change at 19:05:12 wrote the whole row, so stock jumped from 0 to 31. `update_fields=["name"]` writes only the named columns. Making `stock` read-only, then moving it off the product, removes the risk at its source.

</details>

3. **What happens if a shopper pays at minute 11, after their 10-minute reservation has expired?**

<details><summary>Answer</summary>

The webhook handler finds the reservation `EXPIRED` and tries to re-reserve a unit with the same guarded `UPDATE`. If one is available, the order is confirmed. If not, it refunds automatically, with idempotency key `refund:{order_id}`, and sends an apology. Nobody pays for a pair they can't have, and the constraint keeps stock non-negative throughout.

</details>

4. **What happens if the provider delivers the same `payment.captured` webhook three times?**

<details><summary>Answer</summary>

The first delivery inserts the event ID into `processed_events`, confirms the reservation and order, and reduces `on_hand`. The next two hit `ON CONFLICT DO NOTHING`, insert zero rows, and return `200` without changing anything. The state guards are a second net: even without the events table, a repeat couldn't confirm twice. Returning `200` stops the provider retrying.

</details>

5. **Haat starts selling an e-book with unlimited copies. Keep reserve → pay → confirm, or switch to pay-then-allocate?**

<details><summary>Answer</summary>

Pay-then-allocate. Reservations exist to stop you selling stock you don't have, at the cost of holds, an expiry job and a state machine. With unlimited supply there's nothing to oversell. Charge, then deliver the download from the webhook, keeping the idempotency key and idempotent webhook handling. Reserve-then-pay is for scarce goods, like 200 hand-woven pairs.

</details>

6. **A bundle needs one unit each of three SKUs, all or nothing. Guarded single-row `UPDATE`s, or `SELECT … FOR UPDATE`?**

<details><summary>Answer</summary>

`SELECT … FOR UPDATE` on all three rows, in a consistent order such as ascending `sku_id`, then check and decrement in one short transaction. Three separate guarded updates can leave two decremented and one sold out, needing compensation. Locking first makes the decision atomic, and the fixed order prevents deadlocks. Still no network calls inside.

</details>

7. **Quick calculation: 20 page requests a second at 0.05 s each, plus 4 checkouts a second at 1.2 s each, on 8 gunicorn slots. Saturated?**

<details><summary>Answer</summary>

Pages: 20 × 0.05 = 1.0 slot. Checkouts: 4 × 1.2 = 4.8 slots. Total 5.8 of 8, so utilisation is 72.5%. Not saturated, but queueing will show at peaks, and one more checkout a second (+1.2 slots, to 7.0) means 87.5%. Checkouts are 17% of requests but 83% of busy slots.

</details>

8. **Quick calculation: a Drop page weighs 2.4 MB, and 25 full page loads a second arrive at one VM. What bandwidth is needed in Mbit/s?**

<details><summary>Answer</summary>

25 × 2.4 MB = 60 MB/s; × 8 = **480 Mbit/s**, about four times Drop #1's 115 Mbit/s. On a small VM with an illustrative 1–2 Gbit/s cap (check your size), it fits, but every byte still comes off one local disk through one network card. That's why images belong on a CDN.

</details>

## Key takeaways

- **Let the database do the arithmetic.** `stock = stock - 1 WHERE stock >= 1` is safe under `READ COMMITTED`; `stock = 56` from Python is a lost update waiting for a crowd.
- **Never put a network call inside a transaction.** It widens every race window and holds a connection and a thread throughout.
- **The slow path sets the ceiling.** Do Little's law per request type: 9 checkouts at 1.6 s outweighed 36 page views and saturated 16 slots at 45 req/s.
- **Reserve, pay, confirm, expire.** Expiring holds stop oversell without charging people for air.
- **Every write path is a product.** The admin form was a second writer of stock. Give stock one owner and make every change an audited delta.
- **Make the invariant impossible to break, then alarm on it anyway.** A `CHECK` constraint enforces it; an `orders_confirmed > on_hand_at_drop_start` alert catches the writer you forgot.
- **Blameless is accurate, not just kind.** Every trigger tonight was a reasonable action in a system that allowed it.

## What next?

- **Next:** [Chapter 2 · The Replica Remembers](#sc-s1-c2): Yuvan's drop, and new ways to be wrong at scale.
- **Deep dive:**
  - [The SKIP LOCKED worker and who blocks whom in PostgreSQL](#db-concurrency/h-9-postgresql-who-blocks-whom-and-a-skip-locked-worker)
  - [Reserve → pay → confirm at hyperscale](#sd-case-flash-sale/h-deep-dive-4-payment-expiry-and-the-reserve-pay-confirm-saga)
  - [Isolation levels and the anomalies they allow](#db-concurrency/h-isolation-levels-and-the-anomalies-they-allow)
  - [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless)
- **Challenge the team:**
  - Name a way Haat's oversell alarm could stay green while the shop still oversells.
  - If you removed the 10-minute hold, what would replace it, and who would pay: shopper, cooperative or platform?
- **Jump to season:** [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- PostgreSQL documentation, Transaction Isolation (Read Committed update behaviour, Serializable and SQLSTATE 40001): https://www.postgresql.org/docs/current/transaction-iso.html
- PostgreSQL documentation, SELECT (`FOR UPDATE`, `SKIP LOCKED`, `NOWAIT`): https://www.postgresql.org/docs/current/sql-select.html
- PostgreSQL documentation, Client Connection Defaults (`idle_in_transaction_session_timeout`, `lock_timeout`, `statement_timeout`): https://www.postgresql.org/docs/current/runtime-config-client.html
- Django 5.2 documentation, Query Expressions (`F()` and avoiding race conditions): https://docs.djangoproject.com/en/5.2/ref/models/expressions/
- Django 5.2 documentation, Model instance reference (`save()` and `update_fields`): https://docs.djangoproject.com/en/5.2/ref/models/instances/
- Gunicorn settings reference (`timeout`, `threads`, `backlog`): https://gunicorn.org/reference/settings/
- Stripe API reference, Idempotent requests (an example of provider idempotency keys): https://docs.stripe.com/api/idempotent_requests
- Stripe documentation, Webhooks (duplicate events, ordering, retries): https://docs.stripe.com/webhooks
- Redis Cluster specification (asynchronous replication and lost acknowledged writes): https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/
- Little's law: https://en.wikipedia.org/wiki/Little%27s_law
