---
title: Haat · Ch 1 · Two hundred pairs
track: The Scale Chronicles
date: 2026-12-15
summary: Haat's first Drop sells 263 pairs of hand-woven sneakers when only 200 exist, and a lost update, a payment call inside a transaction and an admin form are traced, proved and fixed with a guarded decrement and a reserve-pay-confirm flow.
---

Haat, a small online shop, is about to run its first limited sale. This chapter shows what can happen when many people buy the same thing at once.

## Learning objectives

After reading this page, you'll be able to:

- Explain how two buyers can get the same item.
- Use Little's law to find how much traffic a server can take.
- Explain why a payment call shouldn't run inside a database transaction.
- Describe the reserve, pay and confirm flow.
- Make payment messages and background jobs safe to repeat.

## In short

Here's the whole chapter in a few lines, including the answer.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Haat is a small online shop for handmade goods. It runs its first Drop (a timed limited sale) of 200 pairs of ikat sneakers. A creator with 1.2 million followers promotes it. The site becomes very slow at only 45 requests a second. It takes 263 orders for 200 pairs.

Why:

- The code read the stock, then saved a fixed number. Two buyers could take the same pair.
- A 1.5-second payment call ran inside a database transaction. The risky gap became 750 times longer, and 14 of 16 request slots stayed busy.
- An admin form saved a 3-minute-old stock number over the current one.

The fix: the database subtracts the stock itself, payment moves outside the transaction, and unpaid holds end by themselves.

| Scale card | Value |
|---|---|
| Users | 4,800 registered; about 3,100 active on drop day |
| Peak RPS (requests per second) | 45 (36 page/API + 9 checkout) |
| Data | 1.6 GB PostgreSQL; 14 GB of images on local disk |
| Speed target | 95% of pages under 800 ms; checkout under 3 s (not written down) |
| Monthly cost | about $230 (example figure) |

> **Related tracks:** [Little's law, the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) · [Isolation levels and the anomalies they allow](#db-concurrency/h-isolation-levels-and-the-anomalies-they-allow) · [A strongly consistent conditional decrement](#sd-consistency/h-drop-stock-a-strongly-consistent-conditional-decrement-in-azure-sql) · [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless)

## Words you need

| Word | Simple meaning |
|---|---|
| Request | One call from a browser to the server |
| RPS | Requests per second |
| p95 | 95 out of 100 requests are faster than this time |
| Thread / slot | A worker in the server that handles one request at a time |
| Transaction | A group of database steps that all succeed or all fail |
| Commit | Save a transaction permanently |
| Lock | "I am changing this row. Others must wait." |
| Race condition | The result depends on which request gets there first |
| Lost update | One change silently overwrites another change |
| Oversell | Selling more items than you have |
| Little's law | Busy slots = requests per second × seconds each one takes |
| Webhook | A message the payment company sends to your server |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| Reservation | A hold on an item while the buyer pays |
| Constraint | A rule that the database itself enforces |

## Meet the cast

These are the people you'll follow all season. Each one keeps the same role.

Each person keeps this role for the whole season. Other people in the story are named by their role only.

| Name | Role | What they are like |
|---|---|---|
| **Shyam Kulkarni** | CEO and co-founder | Sells the idea and counts things aloud. Has admin access he should not have. |
| **Janaki Iyer** | CTO and co-founder | Wrote 80% of the code, often at 2 a.m. Knows all its weak spots. Often corrects other people's numbers. |
| **Prabhu Rao** | Staff Engineer (very senior engineer), joined five weeks ago | Fifteen years at a large retailer. Has seen this kind of problem before. "Rule one: no theories without a graph." |
| **Ajay Nair** | Junior Developer, four months out of college | Keeps asking "but why?" and is usually right to ask. |
| **Bhavani Menon** | On-call SRE (keeps the site running), part-time contractor | Loves filter coffee. Her phone has only one alert set up. |
| **Kanchana Reddy** | Lead of a weavers' cooperative (a group business) in Telangana | Friendly and speaks simply. Her group spent four months weaving tonight's 200 pairs. |
| **Yamini Bhat** | Craft-and-fashion creator, 1.2M followers | Starts Drop #1 with one social media story. |
| **Yuvan Malhotra** | Cricketer, 9M followers | Not in tonight's story. He comes later. |

## 1 · The scene and the scale numbers

You start a few minutes before the sale. Look at the numbers, because you'll need them later.

**Saturday 7 March 2026, 18:52. A co-working space in Bengaluru.**

Shyam is walking up and down. A TV on the wall shows three graphs that update every 60 seconds. Nobody is eating the samosas.

In eight minutes, Haat runs its first **Drop**: 200 pairs of hand-woven ikat sneakers. Kanchana Reddy's weavers in Telangana made them over four months. Kanchana is on a video call from Hyderabad. A dozen weavers stand behind her to watch.

At exactly 19:00, **Yamini Bhat** will post a story with a swipe-up link to her 1.2 million followers.

"Two hundred pairs," Shyam says, for the fourth time. "We'll sell them all in ten minutes. Maybe fifteen."

Prabhu says, "Selling out does not worry me. I worry about what happens after 11 seconds."

Ajay sits next to Prabhu to learn from him. Bhavani is at home in Jayanagar, with coffee and her phone on the table.

These are Haat's numbers for that night, measured later.

| Metric | Value |
|---|---|
| Registered users | 4,800 |
| Daily active users | about 600 on a normal day; about **3,100** on drop day |
| Normal peak traffic | 8 req/s |
| **Drop peak** | **45 req/s** for about 5 minutes = **36 page/API requests** (about 0.06 s each) + **9 checkout attempts** (about 1.6 s each) |
| Read/write ratio | **4:1** at the drop peak (36 : 9); about 40:1 on a normal day |
| Catalog | 1,150 products, about 3,400 variants (size and colour options) |
| Orders to date | 9,400 |
| Database | 1.6 GB, managed PostgreSQL (the cloud company runs it), 2 vCPU (virtual processors) / 8 GB, `max_connections = 100` (the usual default), no replica (second copy) |
| Media | 14 GB of JPEGs on the server's own disk |
| Page size | product page 2.4 MB: 4 large JPEGs of about 550 KB each, plus JS/CSS; HTML about 60 KB |
| Bandwidth (network traffic) | about 6 full page loads/s × 2.4 MB = 14.4 MB/s ≈ **115 Mbit/s** sent out at the peak |
| Response time, normal day | p50 (half are faster) 120 ms / p95 450 ms / p99 900 ms |
| Response time, during the drop | p50 2.1 s / p95 6.8 s / p99 30 s (the server's time limit) |
| Speed target | not written down: page p95 under 800 ms, checkout under 3 s |
| Uptime target | none ("it's usually up") |
| Servers | 1 VM (virtual machine), 4 vCPU / 16 GB; gunicorn (the program that runs the Python code) with 4 workers × 4 threads = **16 request slots** |
| Team | 3 full-time engineers (Janaki, Prabhu, Ajay) + Bhavani part-time; Shyam runs the business |
| Monthly cloud bill | about $230 (example figure) |

The 45 req/s counts only requests that reach gunicorn. Images are different. nginx (the web server in front) sends them straight from disk. They use no request slot, but they use the same network card.

**The business goal:** show that Drops work. If tonight goes well, two more cooperatives and a sports-star partner are waiting to sign.

## 2 · The architecture before it breaks

This is Haat's system as it stands, with one server and one database. Follow the checkout path step by step.

Janaki built this in six weeks. For 8 requests a second, it is a very good system: one server, one database, one codebase.

```mermaid
flowchart TB
  U["Shoppers, 78% on mobile"] -->|"HTTPS"| N
  subgraph VM["One VM: 4 vCPU, 16 GB RAM, single zone"]
    N["nginx<br/>sends /static and 14 GB of /media from disk"]
    G["gunicorn<br/>4 workers × 4 threads = 16 slots"]
    D["One Django app<br/>catalog, cart, checkout, accounts, /admin"]
    CR["cron: nightly sitemap"]
  end
  N -->|"unix socket"| G
  G --> D
  D -->|"SQL over TLS, about 1 ms"| P["Managed PostgreSQL<br/>2 vCPU, 8 GB, max_connections = 100<br/>one main server, no copy, nightly backup"]
  D -->|"HTTPS charge, 1.2 to 1.6 s"| PSP["Payment provider API"]
  PSP -.->|"webhooks, only logged"| D
  D -->|"email, about 400 ms"| MAIL["Mail server"]
  ADM["Staff browser on /admin<br/>product form saves the whole row"] --> N
```

**The checkout path, step by step:**

1. The shopper taps **Buy now**. The browser sends `POST /checkout/42/` with a card token (a safe code that stands for the card).
2. Django (the Python web framework) opens a database transaction.
3. It reads the product row, including `stock`. This is a plain `SELECT` with no lock.
4. If `stock >= qty`, it calls the payment provider and **waits** 1.2–1.6 s for the answer.
5. It saves the order row.
6. It calculates `product.stock -= qty` in Python. Then `product.save()` writes every column back.
7. It commits. Then it sends the confirmation email (about 400 ms) and returns `302 /thanks/` (go to the thank-you page).

On a normal day, one checkout keeps its thread busy for about 1.6 s. That is payment about 1.2 s, email about 0.4 s and a few ms of SQL. A product page needs only about 60 ms.

Janaki wrote this code in week 2, at 2:14 a.m.:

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

        product.stock -= qty                                   # subtraction done in Python
        product.save()                                         # writes EVERY column back
    send_confirmation_email(request.user, product)             # waits for email, about 400 ms
    return redirect("thanks")
```

> **Ajay, two weeks ago, in code review:** "Shouldn't the stock check and the subtraction be one step?"
>
> **Janaki:** "We get 30 orders a day, Ajay. Release it."
>
> She was right, but only for 30 orders a day.

Django created the product admin screen from four lines of code. Staff can edit every field on it, including `stock`.

**How Janaki estimated capacity:** "A request takes 60 ms and we have 16 slots. So 16 ÷ 0.06 ≈ 266 requests a second. 45 is fine." The real limit was about six times lower.

## 3 · The mistake and the war room

Now the sale begins. You'll see the choices behind the trouble, a timeline and the team's first reaction.

A war room is the emergency meeting where the team solves a live problem.

### The mistake

Nobody was careless. Each choice was the fastest way to build a shop with 30 orders a day.

**1. Check the stock first, change it later.**

- The code reads `stock`, decides in Python, then writes a **fixed value** (`stock = 56`). It does not write a change (`stock = stock - 1`).
- PostgreSQL's default isolation level (how much transactions can see each other) is `READ COMMITTED`.
- Two requests can both read 57. Both then write 56. One sale disappears from the count. This is a **lost update**.
- Django's own docs warn about this: read, `+= 1`, `save()` can lose work. They suggest `F()` expressions (the database does the maths).

**2. A 1.5-second network call inside the transaction.** The risky gap grows from about 2 ms to about 1,500 ms. The thread and the transaction stay open all that time.

**3. The admin form saves the whole row.** `save()` without `update_fields` writes every column. So saving the form for any reason also writes the old stock number, from **when the form was opened**.

**4. Nobody did the capacity maths.** Checkouts take about 1.6 s, not 60 ms. Little's law says: busy slots (L) = arrival rate (λ) × time each request takes (W).

| Traffic at the drop peak | Rate (λ) | Time held (W) | Busy slots (L = λW) |
|---|---|---|---|
| Page views and API calls | 36 /s | 0.06 s | 2.16 |
| Checkout attempts | 9 /s | 1.6 s | **14.4** |
| **Total** | **45 /s** | | **16.56 needed, 16 available** |

So the site is full at **45 requests a second**, not 266. When more requests arrive than the site can finish, the waiting line keeps growing. Every request waits in that line, even a simple page view.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 18:55:00 | Traffic is 6 req/s. Shyam tweets "5 minutes" with a fire emoji. |
| 19:00:00 | Yamini posts her story. |
| 19:00:20 | 38 req/s. Checkout attempts start. |
| 19:00:40 | **45 req/s and not going higher.** This is not lower demand. It is the server's limit. Requests are waiting in line. |
| 19:01:10 | Product page p95 is **6.8 s**. Some checkouts wait 30 s, pass the time limit and get a `502` error. |
| 19:01:30 | Bhavani's phone: `UptimeCheck haat.shop: response > 3000 ms (3 of 3 locations)`. This is Haat's only alert. |
| 19:02:05 | Shyam opens the product in `/admin` "to add a countdown line". The form shows **stock: 31**. |
| 19:02:40 | First angry post: "@haatshop paid twice?? or not at all?? page just spins" |
| 19:04:50 | The product page changes to **SOLD OUT**. Shyam cheers. Ajay does not, because his screen shows 232 orders. |
| 19:05:12 | Shyam saves the admin form with a new title, "SOLD OUT, restock soon?" and a folded-hands emoji. The form still has **stock: 31**. |
| 19:05:13 | **Orders start again.** |
| 19:06:40 | Sold out again. |
| 19:07:30 | Kanchana, on video: "Shyam… our delivery sheet says **263 orders**. We wove two hundred." |
| 19:07:31 | The room goes silent. |

### The war room

The uptime alert started at 19:01:30:

```plaintext
[TRIGGERED] UptimeCheck haat.shop · response > 3000 ms (3 of 3 locations)
Service: haat-web · Urgency: high · 19:01:30 IST · Assigned: bhavani.menon
```

```plaintext
#incident-drop-01 (created 19:08)

bhavani.menon   19:08  I saw the uptime alert. Server CPU is 38%, memory is fine.
                       p95 was 6.8s. Now it is 900ms because traffic stopped.
                       But Shyam says we OVERSOLD?
shyam.k         19:08  263 orders for 200 pairs. Yamini's followers are posting receipts.
                       Kanchana's team cannot make 63 more pairs this month.
                       Maybe not this year.
shyam.k         19:08  Can we just set stock to -63 and let the system handle it?
janaki.iyer     19:09  Please do not change anything.
janaki.iyer     19:09  First, stop more sales. Bhavani, can you turn sales off?
bhavani.menon   19:09  We have no feature flags (on/off switches). "Sold out" is just
                       stock==0 ... and we cannot trust stock now.
bhavani.menon   19:10  UPDATE site_flags SET value='off' WHERE key='checkout';
                       This is Janaki's maintenance switch for database changes.
                       Checkout is now off for ALL products.
prabhu.rao      19:10  Good. Do not touch /admin. Do not touch the product.
                       Do not "fix" stock by hand.
shyam.k         19:10  …I may have touched /admin.
prabhu.rao      19:11  When?
shyam.k         19:11  Around 19:05? I changed the title to say sold out.
prabhu.rao      19:11  Okay. That is one clue. We will check it properly.
                       Video call in 3 minutes.
ajay.nair       19:12  Some orders also have 2 webhook events in our log. Is the payment
                       provider sending things twice?
bhavani.menon   19:12  Coffee number 2. I saved a thread dump and a pg_stat_activity
                       snapshot at 19:01:50, if anyone wants real evidence.
prabhu.rao      19:12  Bhavani, excellent. Bring both to the call.
shyam.k         19:13  Yamini just messaged: "Do my followers get refunds or shoes?"
shyam.k         19:13  I need an answer I can post in 30 minutes.
prabhu.rao      19:13  You will get a true answer in 60. A quick wrong one is worse.
```

## 4 · Live debugging

The team works through clues, one at a time. They want proof before they change anything.

A **red herring** is a clue that looks right but leads you the wrong way.

**19:15. Video call.** Prabhu shares his screen. "Rule one: no theories without a graph. Rule two: we prove the cause before we fix it."

### Step 1 · Is the box dying? (Bhavani)

"Box" means the server. Bhavani checks its load:

```bash
$ uptime
 19:15:42 up 41 days,  load average: 3.12, 5.87, 2.04
$ vmstat 1 5
 r  b   swpd   free   buff  cache   si  so   bi   bo   in   cs us sy id wa
 2  0      0  9.1G   212M  4.8G     0   0    3   41 2210 5120 31  6 62  1
```

Her dashboard agrees. CPU stayed at **31–38%** for the whole drop. iowait (waiting for disk) was **1%**.

"So the machine was not the problem," Bhavani says. "It was busy **waiting** for something."

Ajay asks, "But why is a server slow when it is two-thirds free?"

Prabhu: "A slot is not a CPU. A thread waiting for the network uses no CPU. But it still cannot take another request."

### Step 2 · What were the gunicorn threads doing? (Prabhu)

At 19:01:50, Bhavani took a thread dump (a list of what each thread is doing) with the tool `py-spy`. She did this for all four workers.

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

"14 of 16 threads are waiting for the payment provider," Prabhu says. "Little's law said 14.4. That is our limit, and why the site felt broken. But it does **not** explain 263 orders."

### Red herring: the payment provider is double-firing webhooks

A red herring is a false clue. The idea here: the provider sent each message twice. Ajay opens the webhook log:

```plaintext
19:00:51.204 webhook evt_8Hk2... type=charge.succeeded   charge=ch_3Pq...
19:00:51.390 webhook evt_8Hk3... type=payment.captured   charge=ch_3Pq...
```

"Two events for one payment! If we create an order for each webhook…"

Prabhu: "Good thought. Check three things. The event IDs. Whether our webhook code creates orders. And whether the 263 charge IDs are all different."

```sql
SELECT count(*), count(DISTINCT charge_id) FROM orders_order WHERE product_id = 42
  AND created_at >= '2026-03-07 19:00';
--  count | count
-- -------+-------
--    263 |   263
```

- The event IDs are different. They are two different **types** of event for one charge. This is normal.
- The webhook handler (the code that receives the message) only writes to the log. The checkout code creates the orders.
- All 263 orders have **different** charge IDs. **263 different people really paid.**

**Not the cause.** Ajay notes that the handler must still be idempotent on `event_id`, because later it **will** matter. One large provider's docs say you may get the same event more than once, in any order, with retries for up to three days.

### Red herring: Postgres was slow

Janaki has another idea: "The database has only 2 vCPU. Maybe it could not keep up."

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

- Average query times are 0.37 ms to 2.10 ms.
- Finding one product by its ID takes 0.048 ms.
- Database CPU never went above 41%.

**Not the cause.** (Ajay marks the `COUNT(*)` query on line four to check later.)

Then Prabhu looks at Bhavani's 19:01:50 snapshot of `pg_stat_activity` (a list of what each database connection is doing).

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

"**Idle in transaction** means the transaction is open but doing nothing," Prabhu says. "Each one waited about 1.4 seconds. It read the stock, then went to the payment provider. The database was not slow. The code gave it old numbers."

### Step 3 · Prove the lost update (Prabhu and Ajay)

Luckily, the app writes some logs. Here they are for product 42:

```plaintext
19:00:41.102 checkout req=7f3a product=42 read_stock=57
19:00:41.118 checkout req=91bc product=42 read_stock=57
19:00:42.690 checkout req=7f3a psp ok ch_3Pq.. 1572ms
19:00:42.694 checkout req=7f3a write_stock=56
19:00:42.731 checkout req=91bc psp ok ch_3Pr.. 1613ms
19:00:42.735 checkout req=91bc write_stock=56      <- two sales, stock went down only once
```

This is the SQL that the ORM (the layer that turns Python into SQL) really sent:

```sql
UPDATE "catalog_product"
   SET "name" = '...', "slug" = '...', "price" = 699900, "stock" = 56, ...
 WHERE "id" = 42;
```

Ajay: "It writes `stock = 56`, not `stock = stock - 1`. So the database cannot protect us."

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
  Note over DB: Two sales, but stock went down once. The true count is 55.
```

Prabhu explains how `READ COMMITTED` handles an `UPDATE`:

- If another transaction has just changed the row, the `UPDATE` waits for it to commit.
- It then checks its `WHERE` condition again on the newest row.
- Then it applies its `SET`.

(Here the two updates were 41 ms apart, so 91bc did not even wait.)

The problem is the `SET` value. It is a fixed number, 56, based on a read made 1.6 seconds earlier.

"With `stock = stock - 1`," Prabhu says, "Postgres subtracts 1 from the newest value. We would get 55. We did not send a calculation. We sent a number."

**Repeating the bug on staging** (the test copy of the site). Ajay, 20:10:

```bash
$ psql staging -c "UPDATE catalog_product SET stock = 5 WHERE id = 42"
$ hey -n 40 -c 20 -m POST -d "qty=1&card_token=tok_test" https://staging.haat.shop/checkout/42/
$ psql staging -c "SELECT count(*) FROM orders_order WHERE product_id = 42"
 count
-------
     9          <- 5 units, 9 orders. Reproduced.
```

### Step 4 · The second wave (Janaki)

Lost updates explain only some of the extra orders. Janaki counts the orders in 10-second groups:

```sql
SELECT date_bin('10 seconds', created_at, '2026-01-01') AS bucket, count(*)
FROM orders_order WHERE product_id = 42 AND created_at >= '2026-03-07 19:00'
GROUP BY 1 ORDER BY 1;

  bucket   | count
-----------+------
 19:04:40  |   9
 19:04:50  |   2      <- "SOLD OUT" appears
 19:05:00  |   0
 19:05:10  |  14      <- ??? sales start again
 19:05:20  |   9
 ...
```

No orders for 20 seconds, then many new ones. Bhavani searches the web server's access log (the list of all requests):

```bash
$ grep '19:05:1[0-3]' /var/log/nginx/access.log | grep POST
10.0.3.7 - shyam [07/Mar/2026:19:05:12 +0530] "POST /admin/catalog/product/42/change/ HTTP/1.1" 302 ...
10.0.8.2 - -     [07/Mar/2026:19:05:13 +0530] "POST /checkout/42/ HTTP/1.1" 302 ...
```

Everyone looks at Shyam.

"I opened the form at 19:02 to add a countdown," Shyam says slowly. "I got busy. When we sold out, I changed the title and clicked save."

"And the form still had **stock: 31** from three minutes earlier," Prabhu says kindly. "This is not your fault, Shyam. No screen should let an old number replace live stock. That is a design bug. Your click found it."

Janaki checks the second wave. There are 31 different `write_stock` values, from 30 down to 0, with no repeats. There were fewer buyers then, so no two reads happened together. "We were lucky," she says. "We cannot depend on luck."

### The root cause

Janaki wrote this at 20:40:

| Cause | Evidence | Extra units sold |
|---|---|---|
| Lost updates: a fixed value written after an old read, with a 1.5 s risky gap | 232 orders before the first SOLD OUT; repeated `write_stock` values in the log; on staging, 5 units gave 9 orders | **32** |
| Admin form wrote back old stock (31), so sales started again | Admin POST in the nginx log at 19:05:12; orders restart at 19:05:13; 31 orders in the second wave | **31** |
| **Total** | 200 + 32 + 31 = 263 | **63** |

**Three things made it worse:**

1. The payment call inside the transaction made the risky gap about **750 times** longer.
2. The same call kept 14 of 16 threads busy. So the site felt broken even to people who were only looking.
3. The only alert checked if the site was up. Nothing checked for more orders than pairs.

"Nobody did anything wrong," Prabhu says. "Janaki wrote sensible code for 30 orders a day. Shyam clicked a save button that should never have included stock. The system allowed it. So we change the system."

## 5 · The two-phase fix

The fix comes in two parts. Phase A stops the damage quickly. Phase B removes the cause.

> [!IMPORTANT]
> Let the database do the sum. `stock = stock - 1` is safe in places where a fixed number isn't.

### Phase A · Stop the bleeding

Phase A means quick actions to stop the damage.

| Time | Action | Cost of this action |
|---|---|---|
| 19:10 | Checkout turned off for the whole site, using the `site_flags` maintenance switch | **Every** product stops selling for about 35 minutes. |
| 19:18 | `stock` made read-only in the admin (`readonly_fields = ["stock"]`) and released | Staff cannot fix stock on screen. They must use SQL by hand, which is risky and leaves no record. |
| 19:40 | **Hotfix** (urgent fix): check and reduce stock in one step **before** charging. Payment call moved outside the transaction (code below). | If payment fails, the code tries to return the unit. If the program crashes in between, the unit is lost. A nightly script fixes it. |
| 19:42 | gunicorn threads raised from 4 to 8 per worker (**32 slots**) | Up to 32 database connections, still under 100. More room, but payment calls still use many slots. |
| 19:45 | Checkout turned on again for everything except product 42 | — |
| 20:55 | Postgres setting `idle_in_transaction_session_timeout = '5s'` | A valid long transaction would now be stopped too. That is fine, because none **should** wait this long. |
| 21:15 | 63 customers get an email, a refund and first place for the restock. Shyam posts a public apology that blames nobody. | 63 refunds by hand. The brand is hurt, but honesty helps. |

**The 19:40 hotfix:**

```python
# orders/views.py (hotfix, 19:40)
from django.db.models import F

def checkout(request, product_id):
    qty = int(request.POST["qty"])
    with transaction.atomic():                                   # now lasts about 2 ms
        updated = (Product.objects
                   .filter(id=product_id, stock__gte=qty)
                   .update(stock=F("stock") - qty))              # check and subtract in one step
        if updated == 0:
            return render(request, "sold_out.html")
    # outside the transaction from here on
    try:
        charge = psp.charge(token=request.POST["card_token"],
                            amount=price_for(product_id) * qty)
    except PaymentError:
        Product.objects.filter(id=product_id).update(stock=F("stock") + qty)  # try to return the unit
        raise
    Order.objects.create(user=request.user, product_id=product_id,
                         qty=qty, charge_id=charge.id, status="PAID")
    send_confirmation_email(request.user, product_id)            # email still waits here, for now
    return redirect("thanks")
```

The SQL it sends:

```sql
UPDATE catalog_product SET stock = stock - 1
 WHERE id = 42 AND stock >= 1;            -- 1 row = you got it; 0 rows = sold out
```

The admin change is one line: `readonly_fields = ["stock"]`.

> **Wait, why this?** *"Why use `UPDATE … WHERE stock >= 1`? Why not lock the row with `SELECT … FOR UPDATE` and keep the old Python logic? Is that not the proper way?"* — Ajay
>
> **Short answer:** Both work. The single `UPDATE` holds the lock for much less time.
>
> **Why (Prabhu):**
> - `SELECT … FOR UPDATE` locks the row when it reads it. A second buyer waits until the first commits, then sees the new stock.
> - With `FOR UPDATE`, the lock lasts from the read to the commit. In the old code, that includes a 1.5 s payment call.
> - With one `UPDATE`, the lock lasts about 1 millisecond.
> - On one very popular row, lock time decides your speed. At 1 ms, the row can do about 1,000 sales a second. At 100 ms, about 10.
> - No retry code is needed. "0 rows changed" simply means sold out.
> - **The limit of both:** buyers still take turns on **one row**. That is fine at 9 checkouts a second. Remember this row. It returns in Chapter 3.
>
> **When the other way is better:** when the decision needs several rows. Examples: a bundle of three SKUs (product codes), or a limit per customer. Then lock all the rows with `FOR UPDATE`, always in the same order, and keep the transaction short. The same order prevents a deadlock (two requests each waiting for the other).

### Phase B · The permanent fix

The hotfix stops overselling. But three problems remain:

- Threads still wait for the payment call.
- Stock can still get lost.
- Stock is still on the product row, which every product edit changes.

Phase B took one two-week sprint.

**Design goals:**

- One place holds the stock, and the database never lets it go below zero.
- No network calls inside transactions or during a user's request.
- Every payment step is safe to retry.
- Unfinished purchases return their stock automatically.
- Only one part of the code can change stock, and every change is recorded.

**1. Split inventory out of the product row.** Inventory means stock.

```sql
CREATE TABLE inventory (
  sku_id      bigint  PRIMARY KEY REFERENCES sku(id),
  on_hand     integer NOT NULL,               -- real items in the cooperative's store
  available   integer NOT NULL,               -- on_hand minus current holds
  version     bigint  NOT NULL DEFAULT 0,
  CONSTRAINT available_nonneg     CHECK (available >= 0),   -- the final safety rule
  CONSTRAINT available_le_on_hand CHECK (available <= on_hand)
);

CREATE TABLE inventory_audit (
  id          bigserial PRIMARY KEY,
  sku_id      bigint  NOT NULL,
  delta       integer NOT NULL,               -- always a change (+ or -), never a total
  reason      text    NOT NULL,               -- 'reserve', 'expire', 'restock', 'stocktake'
  actor       text    NOT NULL,               -- user or job name
  created_at  timestamptz NOT NULL DEFAULT now()
);
```

- The product form can no longer touch stock.
- All stock changes go through one module, `inventory`. It has four functions: `reserve`, `confirm`, `release` and `adjust`.
- Each one records a `delta` (the change) in `inventory_audit`, in the same transaction.
- To restock, you call `adjust(sku, +50)`. You never say "set stock to 50".

**2. Reserve, then pay, then confirm.** Each reservation moves through fixed states, with a time limit. This is called a state machine.

```mermaid
stateDiagram-v2
  [*] --> HELD: reserve, available minus qty
  HELD --> CONFIRMED: webhook says paid
  HELD --> EXPIRED: 10 minutes pass
  HELD --> RELEASED: shopper cancels or payment fails
  EXPIRED --> CONFIRMED: late payment, reserve again works
  EXPIRED --> REFUNDED: late payment, reserve again fails
  CONFIRMED --> [*]: on_hand minus qty
  RELEASED --> [*]: available plus qty
  REFUNDED --> [*]: automatic refund sent
```

The reserve step is one short transaction of about 2 ms:

```sql
BEGIN;
UPDATE inventory SET available = available - :qty, version = version + 1
 WHERE sku_id = :sku AND available >= :qty;             -- 0 rows → ROLLBACK, "sold out"
INSERT INTO orders (id, user_id, state, idempotency_key)
     VALUES (:order_id, :user, 'PENDING_PAYMENT', :idem_key);   -- UNIQUE(idempotency_key)
INSERT INTO reservations (id, order_id, sku_id, qty, state, expires_at)
     VALUES (:res_id, :order_id, :sku, :qty, 'HELD', now() + interval '10 minutes');
INSERT INTO jobs (kind, payload, run_at)                 -- job added in the SAME transaction
     VALUES ('expire_reservation', jsonb_build_object('res_id', :res_id),
             now() + interval '10 minutes');
INSERT INTO inventory_audit (sku_id, delta, reason, actor)
     VALUES (:sku, -:qty, 'reserve', :user);
COMMIT;
```

The expiry job does the opposite steps. It acts only `WHERE state = 'HELD'`. So a paid or released reservation is not touched.

**3. A hosted payment page.** The payment provider shows the payment page on its own site.

- Haat sends its order ID as the **idempotency key** (a unique ID that marks "this is the same request").
- If "create payment" is retried, the provider returns the first result. It does not charge again.
- One large provider saves the first response, replays it for retries and removes keys after 24 hours. Check your own provider's rules.
- The gunicorn thread is now free after about 30 ms, not 1,600 ms.
- Card data never reaches Haat's servers.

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

The handler returns `200` (OK) quickly. The state checks (`AND state = 'HELD'`) mean that a repeated or late event changes nothing.

**A difficult case that Ajay found:** the payment succeeds at minute 11, but the reservation ended at minute 10.

- The handler sees `state = 'EXPIRED'`.
- It tries to reserve one unit again, with the same conditional `UPDATE`.
- If that fails, it sends an **automatic refund** (idempotency key `refund:{order_id}`) and an apology email.

Either way, nobody pays for an item they will not get.

> **Wait, why this?** *"Why reserve before payment? Why not take the money first, and refund if we run out? That is simpler."* — Shyam
>
> **Short answer:** Because you would often take money for shoes you do not have.
>
> **Why (Janaki):**
> - Paying first is simpler. There are no holds and no expiry job.
> - But if demand is ten times the stock, you charge hundreds of people and refund most of them. Refunds take days to arrive. That is tonight's disaster, every time.
> - Reserving first never sells what you do not have. The `CHECK` constraint makes the database guarantee this.
> - **The cost:** some people hold a unit and never pay. It can stay hidden for up to 10 minutes. That is why we have the expiry job. During drops, a shorter hold may help (5 minutes, as an example).
> - To run it, you need one table, one job type and tests for the states. No new infrastructure.
>
> **When the other way is better:** when stock is unlimited (digital goods, print-on-demand), or there is much more stock than demand. Then holds add work for no benefit.

**5. A job runner on Postgres, with no new infrastructure.** Background jobs are stored in a table.

```sql
SELECT id, kind, payload FROM jobs
 WHERE run_at <= now() AND state = 'ready'
 ORDER BY run_at
 FOR UPDATE SKIP LOCKED LIMIT 50;       -- many workers, no job done twice
```

- `SKIP LOCKED` skips rows that another worker has locked. So two workers never take the same job.
- The PostgreSQL docs warn that this shows only part of the data. That is fine for a job queue, but not for a report.
- Confirmation emails also become jobs. They no longer add 400 ms to the request.

**6. Safety checks and monitoring.**

- Alerts for:
  - slow p95 on each endpoint (URL);
  - more than 75% of threads busy;
  - any connection idle in transaction for more than 2 s;
  - **`orders_confirmed > on_hand_at_drop_start`**, a direct oversell alarm.
- A **load test before every drop**, run automatically in CI (the build pipeline). It sends 300 virtual users to buy 50 units. It must end with "exactly 50 confirmed orders, 0 negative stock".

```javascript
// k6 drop rehearsal (outline only)
export const options = { vus: 300, duration: '60s' };
export default function () {
  http.post(`${BASE}/checkout/${SKU}/`, { qty: 1 },
            { headers: { 'Idempotency-Key': uuidv4() } });
}
// after the run: SELECT count(*) FROM orders WHERE sku_id = ... AND state = 'PAID'  → must equal 50
```

**7. Real feature flags:** `drop_open` for each product and `checkout_enabled` for the whole site. Both can be changed in seconds, without a new release.

### The architecture after the fix

```mermaid
flowchart TB
  U["Shoppers"] -->|"HTTPS"| N
  subgraph VM["Same VM: 4 vCPU, 16 GB"]
    N["nginx<br/>static and media still from disk"]
    G["gunicorn 4 × 8 = 32 slots<br/>every request under 100 ms"]
    subgraph MONO["One Django app split into modules"]
      CK["checkout: reserve, then redirect"]
      INV["inventory module<br/>the only code that changes stock"]
      WH["webhooks: safe to repeat using event_id"]
      ADM["admin: stock read-only"]
    end
    W["job workers × 2<br/>SKIP LOCKED: expiry, emails, refunds"]
  end
  N --> G
  G --> CK
  CK --> INV
  WH --> INV
  INV -->|"short transactions, about 2 ms"| P["PostgreSQL main server<br/>inventory, CHECK keeps available at 0 or more<br/>orders, reservations, jobs, audit"]
  W --> P
  CK -->|"redirect"| PSP["Payment provider<br/>hosted checkout page"]
  PSP -.->|"webhooks"| WH
```


**Test results, two weeks later:**

| Measure | Result |
|---|---|
| 300 virtual users, 50 units | **50 confirmed orders**, **0** negative stock |
| Checkout p95 | **140 ms**, down from 1,600 ms |
| Busy slots at a test load of 45 req/s | about **3 of 32** |
| Monthly bill | still about $230 (example figure) |

Nothing new was bought.

## 6 · Wait, why this? Rapid-fire questions

The team questions its own design. Try to answer each question before you read the reply.

### Q1. Why not just set the isolation level to SERIALIZABLE and keep the old code?

*Asked by Ajay.*

**Short answer:** It would be correct, but cause new problems.

- PostgreSQL would cancel one of two clashing transactions (SQLSTATE `40001`).
- Every caller needs retry code. With payment inside, a retry could **charge the card twice**.
- In a drop, most checkouts would fail and retry, wasting capacity.
- The real fault, the network call, stays.

**When the other way is better:** a rule covers many rows, such as "at least one doctor is always on call".

### Q2. Why keep stock in Postgres at all, when everyone uses Redis `DECR` for flash sales?

*Asked by Bhavani: "Redis is single-threaded, atomic and takes microseconds."*

**Short answer:** Postgres is fast enough, and one database is simpler.

- 9 checkouts a second is far below one row's limit.
- **One transaction** covers stock, order and expiry job.
- Redis adds a second source of truth. What if Redis says "reserved" but the Postgres save fails?
- Redis copies to its backup with a delay. The Redis Cluster specification says confirmed writes can be lost.
- One part-time SRE would have to check and correct the two.

**When the other way is better:** hundreds to thousands of attempts a second on one SKU. Then Redis is a **gate** that says "no" cheaply, and Postgres stays the real record. See Chapter 3.

### Q3. A job queue in a Postgres table? Why not RabbitMQ, SQS or Kafka?

*Asked by Ajay: "Isn't that a bad practice?"*

**Short answer:** The job is saved in the same transaction as the order.

- Both are saved, or neither is.
- A broker (message system) needs the "transactional outbox" (save the message in your database first) to promise this.
- Nothing new to run or pay for.
- **Limits:** checking the table adds load, a big backlog needs cleanup (vacuum), and one message cannot easily reach many receivers.

**When the other way is better:** hundreds of jobs a second, or several services need the same event. Then use a broker and keep the outbox. Kafka arrives in Chapter 4.

### Q4. If inventory is now a "module", why not make it a microservice now and save the migration later?

*Asked by Prabhu, arguing the other side to test the idea.*

**Short answer:** Too early. First make a clear boundary.

- A 2 ms local transaction would become a network call that can fail.
- You would need a saga (small steps, each with an undo step) **today**, with five people.
- Instead, only the `inventory` module touches the `inventory` table.
- If that holds for six months, moving it out is mostly simple.
- A wrong early split gives a "distributed monolith": services that still depend on each other.

**When the other way is better:** a separate team, different scaling needs or failure isolation force it.

## 7 · The cliffhanger

Some weeks later, things look calm. This section sets up the next problem.

**Tuesday 14 April 2026, 11:40.**

Drop #2, on Saturday 4 April, went perfectly. It had 150 pairs of Kutch embroidery from a group in Gujarat. There were **150 orders, 0 oversold**, and checkout p95 was 160 ms. Kanchana sent a happy voice message. Shyam has framed the incident report next to the coffee machine.

Ajay has started a notebook called *Things That Will Bite Us* (problems waiting to happen). Page 1 says "who else can write stock?", underlined twice. Now he reads the capacity numbers that Prabhu asked everyone to record:

```plaintext
Drop #2 peak (52 req/s)
  app CPU ............... 24%
  DB CPU (2 vCPU) ....... 22%   <- at 52 req/s
  nginx egress .......... 118 Mbit/s
  slowest query ......... SELECT COUNT(*) FROM orders_order WHERE product_id = ...
                          Seq Scan on orders_order (rows=14,880) 3.4 ms, 41 calls per product page
```

Each product page view runs **41** queries. One of them is a `COUNT(*)` that reads the whole orders table. That is fine with 14,880 rows. What about a million?

Then Shyam runs in, holding his phone high.

> **Shyam:** "**Yuvan Malhotra.** The cricketer. Nine million followers. He wants a signature collection with us, 2,000 pairs. He will announce it on his channel the night before. We launch in **six weeks**, on the day of the league final. His manager says his last product drop had 'like 40,000 people in the first two minutes'."

Ajay quietly opens a calculator and writes on page 2 of the notebook:

```plaintext
40,000 shoppers at once, refreshing about every 10 s      ->  about 4,000 req/s   (77x drop #2)
DB CPU: 22% at 52 req/s, times 77                         ->  about 1,700% of a 2-vCPU database
First page loads: 40,000 x 2.4 MB in about 2 minutes      ->  96 GB, about 6.4 Gbit/s the whole time
                  all from ONE VM's local disk, through ONE network card
                  (check your VM size's network limit; example small sizes are 1-2 Gbit/s)
```

Prabhu has read it too. He is already putting on his headphones.

> **Prabhu:** "Janaki. Cancel your other plans. We need a CDN (servers near users that deliver files) and a cache. We need read replicas (copies for reading). And I need someone to tell me why the product page runs forty-one queries."
>
> **Janaki** *(from across the room, not looking up)*: "It's forty-**three** on mobile."

Bhavani's phone buzzes. It is a meeting invite: **"Yuvan Drop: Capacity Review, Day 1 of 42."**

**→ Next: [Chapter 2 · The Replica Remembers](#sc-s1-c2)**

## The maths, step by step

This section shows the sums behind the story. You'll see where the real traffic limit comes from.

**1. Janaki's wrong estimate:** 16 ÷ 0.06 = **266.7 req/s**. This assumes every request takes 60 ms.

**2. Little's law** (L = λW)

- Pages and API: 36 × 0.06 = **2.16** slots.
- Checkout: 9 × 1.6 = **14.4** slots (payment about 1.2 s + email about 0.4 s on a normal day).
- Total: **16.56** needed, 16 available. 16.56 ÷ 16 = **103.5%** full, so the queue keeps growing.
- The thread dump showed 14 threads in payment. The law says 14.4.

**3. Queue growth**

- Average time per request: 16.56 ÷ 45 = 0.368 s.
- 16 slots finish 16 ÷ 0.368 = **43.5 req/s**, about 1.5 a second too few.
- After 5 minutes: about 450 waiting, so about 10 s at the back.
- Shoppers tapping again made it worse: p95 6.8 s, p99 at the 30 s limit.

**4. Open transactions:** 9 × about 1.5 s = **13.5**. The snapshot showed 14.

**5. Risky gap:** 1,500 ms ÷ 2 ms = **750 times** longer. About 9 × 1.5 = 13.5 checkouts are inside it at once.

**6. One row's limit** = 1 ÷ lock time: 1 ms gives **1,000**/s, 100 ms gives **10**/s, 1.5 s gives **0.67**/s.

**7. Oversell:** 232 − 200 = **32** lost updates, plus **31** after the admin save. 32 + 31 = **63**, and 200 + 63 = **263**.

**8. Bandwidth:** 6 page loads/s × 2.4 MB = 14.4 MB/s. × 8 = **115.2 Mbit/s**.

**9. Connections:** one per thread, 16 before and 32 after. The limit is `max_connections = 100`. "Processes × threads ≤ `max_connections`" is true today. Chapter 3 breaks it.

**10. After the fix**

- 36 × 0.06 + 9 × 0.03 = 2.16 + 0.27 = **2.43** slots, about **3 of 32** (2.43 ÷ 32 = **7.6%**).
- Checkout: 14.4 ÷ 0.27 = **53×** fewer slots, still about $230 a month.
- New limit: 2.43 ÷ 45 = 0.054 s per request, and 32 ÷ 0.054 = about **593 req/s**, if the database and network keep up.

**11. Next drop**

- 40,000 ÷ 10 s = **4,000 req/s**. 4,000 ÷ 52 = 76.9, about **77×**.
- Database: 22% × 77 = 1,694%, about **1,700%**.
- Images: 40,000 × 2.4 MB = 96,000 MB = **96 GB**. ÷ 120 s = 0.8 GB/s. × 8 = **6.4 Gbit/s**.

## In plain English

This section tells the same problem as an everyday scene at a ticket counter.

Think of a railway ticket counter with two clerks and one paper chart of seats.

1. The first clerk reads "57 left" and goes to the phone to check a passenger's payment.
2. The second clerk does the same.
3. Both come back and write "56" on the chart. Two tickets are sold, but the number went down only once.
4. Later, the station master copies an old note that says "31" onto the chart. This is the admin form.

A better way:

- The clerk first marks the seat as taken, then takes the payment.
- If the payment fails, or the passenger does not return in ten minutes, the seat becomes free again.
- Only clerks can write on the chart.

**Where the example fails:** clerks must take turns with one real chart. In software, each request gets its own copy of "57". So the database must subtract.

## Edge cases and exceptions

The fix doesn't cover everything. These are the limits to keep in mind.

- **One row is still one row.** The conditional `UPDATE` makes buyers take turns on one inventory row. That is fine at 9 a second. It is not fine at 1,500 attempts a second for a very popular item.
- **Unpaid holds hide stock.** A pair can show "sold out" while held by someone who will never pay. Expect a few more sales after holds expire.
- **There is no limit per customer yet.** One person can buy twice. A limit checked only in app code has the same bug as tonight: check first, act later. It needs a database constraint.
- **SQL typed by hand skips all protection.** `readonly_fields` protects only the form, not the database. Only database permissions can do that. Other tools, such as an import script, may also write stock later.
- **Webhooks can be late or lost.** Idempotency handles repeats. But if a webhook never arrives, a paid order stays pending until it expires. Add a job that asks the provider about stuck orders.
- **Orders with several SKUs need locks in a fixed order.** For example, lock by `sku_id`. Otherwise two bundles can deadlock.

## How to use this in an interview

Here's how to turn this story into an interview answer.

The question may be "design checkout for a limited-stock sale" or "how do you never sell more than you have?". The interviewer wants to know where you enforce the rule "stock never goes below zero".

**Things to say:**

- "Stock never goes below zero. The database enforces this with a conditional `UPDATE` and a `CHECK` constraint, not with maths in app code."
- "Transactions last milliseconds. No network call, especially a payment call, runs inside one."
- "Reserve, then pay, then confirm. The hold expires, and every payment step has an idempotency key."
- "I use Little's law for each request type. The slow requests set the limit, not the average."

| Weak answer | Strong answer |
|---|---|
| "Just use SERIALIZABLE", with no plan for retries or idempotency | "For one counter, use `UPDATE … WHERE available >= qty`. If the rule covers many rows, use `SERIALIZABLE` with retries and idempotent actions." |
| Keeping a transaction open during a payment or other network call | "Reserve in a short transaction and commit. Call the provider. Then confirm in a second short transaction when the webhook arrives." |
| Fixing oversell with only an alert, not a constraint | "`CHECK (available >= 0)` makes oversell impossible. The alert finds any writer I forgot." |

**Bar-raiser follow-up** (a harder question to test senior candidates): *"Your buyers take turns on one row. Marketing wants to sell 10,000 units at ₹99, with 1,500 attempts a second. What breaks first?"*

**Answer:**

- Say one reserve takes about 4 ms under load. One row can then do 1 ÷ 0.004 = 250 reserves a second.
- With 1,500 arriving, the lock queue grows by 1,250 a second.
- Every waiting request holds a database connection. So the whole site runs out of connections.

**What to do:**

- First, stop most requests before they reach the row. Use a waiting room or rate limit at the edge (in front of your servers).
- Add a cheap gate that says "no" when stock is gone. Postgres stays the real record.
- Then split the stock into several rows (buckets), so reserves can run at the same time.
- Keep the constraint. These steps only protect it.

## Mini-challenges

Try these small problems to practise. Work out your answer before you open the solution.

> **Mini-challenge:** A bigger Drop gets 30 checkout attempts a second. Each checkout still holds a gunicorn thread for 1.6 s because it waits for payment. Haat now has 32 slots. How many slots does checkout need? Is the site full? Calculate again for the hosted payment page, where a checkout holds a thread for 0.03 s.

<details><summary>Answer</summary>

Little's law: busy slots = arrival rate × time held.

- Waiting for payment: 30 × 1.6 = **48** slots for checkout alone, but there are 32. That is 48 ÷ 32 = 150% before any page view. The queue grows every second, and response time keeps rising.
- Hosted page: 30 × 0.03 = **0.9** slots, less than one of 32.

Moving the slow call away from the request thread made checkout need about 53× fewer slots (1.6 ÷ 0.03). A bigger server cannot give you that. Payment still takes 1.5 s, but it happens in the shopper's browser and on the provider's servers, not in Haat's threads.

</details>

> **Mini-challenge:** A reserve transaction locks a popular stock row for 4 ms. What is the row's limit in reserves per second? In a sale, 600 attempts a second arrive for 10 seconds. If nobody gives up, how many are waiting for the lock at the end?

<details><summary>Answer</summary>

Updates to one row happen one at a time, so the limit is 1 ÷ lock time.

- Limit: 1 ÷ 0.004 s = **250 reserves a second**.
- Extra: 600 − 250 = 350 a second join the queue.
- After 10 s: 350 × 10 = **3,500** waiting.

The last one waits 3,500 ÷ 250 = 14 s for the lock. Also, each waiting request usually holds a database connection. At 350 new ones a second, all 100 `max_connections` are used in 100 ÷ 350 = 0.29 s.

So a slow lock can take down the whole site. That is why the row must later be split.

</details>

> **Mini-challenge:** Stock is 200. The risky gap (from read to write) is 1.5 s, and 9 checkouts arrive each second. On average, how many requests are inside the gap? A colleague says, "So we lose 13.5 updates a second." Why is that wrong? What does the number of lost updates depend on?

<details><summary>Answer</summary>

Little's law: 9 × 1.5 = **13.5** requests inside the gap on average.

But this is not the number of lost updates.

- An update is lost only when two requests read the **same** value and both write a number based on it.
- If B reads after A has written, B sees the new value. Nothing is lost, even if their times overlap.
- So it depends on the order: how many reads happen between one write and the next.

On Drop night, 32 units were lost in about 5 minutes. That is far fewer than 13.5 × 300 = 4,050. The real fix is to make overlaps harmless: the database calculates `stock - 1` on the newest row.

</details>

## Check your understanding

1. **With `READ COMMITTED`, what does PostgreSQL do when an `UPDATE` finds that another transaction has just changed the row and then commits?**

<details><summary>Answer</summary>

It waits, then checks `WHERE` again on the newest row and applies `SET` to it. So `stock = stock - 1 WHERE stock >= 1` is safe. A fixed `stock = 56` overwrites the other sale.

</details>

2. **Why did Django's `product.save()` make the admin form dangerous, and what does `update_fields` change?**

<details><summary>Answer</summary>

`save()` writes every column. The form loaded `stock: 31` at 19:02. Saving a title at 19:05:12 moved stock from 0 to 31. `update_fields=["name"]` writes only that column. Moving stock off the product removes the risk.

</details>

3. **What happens if a shopper pays at minute 11, after the 10-minute reservation has expired?**

<details><summary>Answer</summary>

The handler sees `EXPIRED` and tries to reserve again with the same conditional `UPDATE`. If that works, the order is confirmed. If not, it refunds (idempotency key `refund:{order_id}`) and apologises.

</details>

4. **What happens if the provider sends the same `payment.captured` webhook three times?**

<details><summary>Answer</summary>

The first saves the event ID in `processed_events`, confirms the order and reduces `on_hand`. The next two hit `ON CONFLICT DO NOTHING` and return `200` with no change, so the provider stops retrying. The state checks also prevent a double confirm.

</details>

5. **Haat starts selling an e-book with unlimited copies. Keep "reserve, pay, confirm", or take payment first?**

<details><summary>Answer</summary>

Take payment first. Unlimited copies cannot be oversold, so holds and expiry add only work. Deliver the download from the webhook, and keep idempotency. Reservations suit limited goods, like 200 hand-woven pairs.

</details>

6. **A bundle needs one unit each of three SKUs, all or nothing. Use three conditional `UPDATE`s, or `SELECT … FOR UPDATE`?**

<details><summary>Answer</summary>

`SELECT … FOR UPDATE` on all three rows, in a fixed order such as lowest `sku_id` first. Then check and reduce them in one short transaction. Separate updates could succeed for two and fail for one, and need an undo. The fixed order prevents deadlocks. No network calls inside.

</details>

7. **Quick calculation: 20 page requests a second at 0.05 s each, plus 4 checkouts a second at 1.2 s each, on 8 gunicorn slots. Is it full?**

<details><summary>Answer</summary>

Pages: 20 × 0.05 = 1.0 slot. Checkouts: 4 × 1.2 = 4.8 slots. Total 5.8 of 8 = 72.5%. Not full. One more checkout a second gives 7.0 slots = 87.5%. Checkouts are 17% of requests but 83% of busy slots.

</details>

8. **Quick calculation: a Drop page is 2.4 MB, and one server gets 25 full page loads a second. What bandwidth is needed in Mbit/s?**

<details><summary>Answer</summary>

25 × 2.4 MB = 60 MB/s. × 8 = **480 Mbit/s**, about four times Drop #1's 115 Mbit/s. It fits an example 1–2 Gbit/s limit (check your size), but all from one disk and network card. Use a CDN for images.

</details>

## Key takeaways

- **Let the database do the maths.** Use `stock = stock - 1 WHERE stock >= 1`, not `stock = 56`.
- **No network calls inside a transaction.**
- **Slow requests set the limit.** 9 checkouts needed more slots than 36 page views.
- **Reserve, pay, confirm, expire.**
- **Give stock one owner** and record every change. The admin form was a second writer.
- **Use a constraint and an alert.** `CHECK` blocks oversell. `orders_confirmed > on_hand_at_drop_start` finds a writer you forgot.
- **Blame the system, not people.** Every action tonight was reasonable.

## What next?

- **Next:** [Chapter 2 · The Replica Remembers](#sc-s1-c2): Yuvan's drop, and new problems at a bigger size.
- **Deep dive:**
  - [The SKIP LOCKED worker and who blocks whom in PostgreSQL](#db-concurrency/h-9-postgresql-who-blocks-whom-and-a-skip-locked-worker)
  - [Reserve → pay → confirm at hyperscale](#sd-case-flash-sale/h-deep-dive-4-payment-expiry-and-the-reserve-pay-confirm-saga)
  - [Isolation levels and the anomalies they allow](#db-concurrency/h-isolation-levels-and-the-anomalies-they-allow)
  - [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless)
- **Challenge the team:**
  - How could Haat's oversell alarm stay quiet while the shop still oversells?
  - If you removed the 10-minute hold, what would you use instead? Who would pay the price: shopper, cooperative or platform?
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
