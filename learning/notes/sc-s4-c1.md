---
title: Tvara Exchange · Ch 1 · The double fill
track: The Scale Chronicles
date: 2026-12-15
summary: A news spike on one small-cap stock sends seven order messages a second into Tvara Exchange's seven-week-old matcher, two threads fill the same resting sell order twice, 11,400 shares that nobody owned are sold, and the team learns that someone, not something, must decide the order of events.
---

Tvara Exchange is a new place in Mumbai where shares are bought and sold. This chapter shows how two threads can act on the same order at the same moment.

## Learning objectives

After reading this page, you'll be able to:

- Explain how a lost update can fill one order twice.
- Say why row locks don't make a queue fair.
- Describe how a sequencer, a journal and one thread per book work together.
- Explain why timestamps shouldn't decide which order came first.
- Estimate how often a race can happen.

## In short

Here's the whole chapter in brief. An **order book** is the list of buy and sell orders waiting for one share.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Tvara Exchange is a new stock venue (a place where shares are bought and sold) in Mumbai.

- It is seven weeks old. It has 3,200 accounts and 40 small-cap stocks (shares of small companies).
- Its matcher (the code that pairs buyers with sellers) fills each order inside a database transaction. It runs on one of eight threads.
- One Tuesday at 11:02, there is news about KESARAGRO. Orders for it become thirty times more frequent.
- Two buys arrive 3 milliseconds apart on different threads. Both read the same waiting sell order of 500 shares before either one writes.
- Both fill it completely. So the seller has sold 1,000 shares but owns only 500.
- By the time trading is halted, 23 waiting orders are over-filled by 11,400 shares. Buying those shares back costs ₹2,16,600 (about ₹2.17 lakh).

The fix: threads, locks and clocks no longer decide which order came first.

- One sequencer (a single process that numbers events) numbers every input.
- It journals the input (writes it to a permanent log).
- It gives the input to one matching thread for each group of symbols.
- The database now records results after matching. Matching no longer happens in the database.

| Scale card | |
|---|---|
| Accounts | 3,200 registered (1,450 funded); 900 daily active |
| Peak API | 42 requests per second: 28 quote polls, 7 order messages, 7 other |
| Data | PostgreSQL 14, 6 GB; `orders` 1.1M rows, `fills` 640K rows |
| Latency target | order acknowledgement p95 under 300 ms |
| Monthly cost | $2,400 (illustrative) |

> **Related tracks:** [How a limit order book works](#fin-matching-engine/h-how-a-limit-order-book-works) explains bids, asks and price-time priority. [Isolation levels and the anomalies they allow](#db-concurrency/h-isolation-levels-and-the-anomalies-they-allow) explains the lost update in general. [Clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust) explains why time is bad at deciding order.

## Words you need

| Word | Simple meaning |
|---|---|
| Order | A request to buy or sell some shares |
| Order book | The list of buy and sell orders still waiting |
| Resting order | An order already waiting in the book |
| Fill | A completed trade, full or part |
| Matcher / matching engine | The code that pairs buy orders with sell orders |
| Limit price | The worst price the customer will accept |
| Thread | A worker inside a program that does one job at a time |
| Lock | "I am changing this row. Others must wait." |
| Race condition | The result depends on which thread gets there first |
| Lost update | One write silently overwrites another write |
| Sequencer | One process that gives every input a number, in order |
| Journal | A permanent log. New records are only added at the end |
| Replay | Run the same inputs again to get the same result |
| p99 | 99 out of 100 requests are faster than this time |
| fsync | Force data from memory onto the disk, so it survives a crash |

## Meet the cast

These are the people you'll follow in the Tvara season.

| Name | Role | Defining trait |
|---|---|---|
| **Shankar Agarwal** | CEO and co-founder, used to trade on the trading floor | Loud, friendly, impatient. Rings a brass bell from the old trading floor for good news. *"On the floor, we would already have shouted about it."* |
| **Sahana Sundaram** | CTO and co-founder | Built the MVP (first simple version). Calm. Admits her shortcuts. Her whiteboard question becomes the season's main question: *"Who decides the order?"* |
| **Hari Iyengar** | Staff Engineer (very senior engineer), used to work on very fast trading systems | Joined three weeks ago. Quiet humour, exact. *"Latency is a distribution, not a number."* He means delay has a range of values. Times his tea breaks in microseconds. |
| **Kumud Patil** | Junior Developer | Keeps asking "why?" until people feel uncomfortable, and is usually right. Keeps a paper notebook, the **Why Book**. It has fourteen pages so far. |
| **Naveen Naidu** | On-call SRE (keeps the site running) | Speaks without showing emotion. *"Timestamps or it didn't happen."* He calls his pager "the brick". When someone blames the clocks, he says: "It's never the clocks." |
| **Nirmala Chawla** | Chief Compliance Officer (checks that the company follows the rules) | Exact, never in a hurry, and carries a red pen. *"If I can't explain it to the regulator in one paragraph, we can't ship it."* |
| **Bhavesh Mehta** | Head of Dhara Liquidity, a market-making firm (it always offers to buy and sell) | Arrives at the end of this chapter. Charming, and very demanding about microseconds. *"Your p99 is my spread."* He means your delay costs him money. |

## 1 · The scene and the scale numbers

It's a Tuesday morning and a news channel is on. Note how small the exchange still is.

**Year 1, Month 2. Tuesday, 11:02 IST. A co-working space in Bandra-Kurla Complex, Mumbai.**

A business TV channel is on with no sound. Next to it is Tvara's only dashboard. The brass bell sits on Shankar's desk. It is clean and has not been rung. Tvara has been live for seven weeks. It lists 40 small-cap stocks from 09:15 to 15:30. On a good day it matches 9,000 orders.

Hari has been in the job for three weeks. He holds a printout of `MatchService.java` and a pencil. He has circled one line twice and has not said why.

At 11:02:00 the stock price display changes colour. **Kesar Agro wins a large state government order for cold-storage units.** KESARAGRO is a quiet small-cap stock. It usually gets one order every five seconds. Thirty seconds later, the order-rate graph shoots straight up.

"Huh," says Naveen. For Naveen, this means something is very wrong.

| Metric | Value |
|---|---|
| Registered accounts | 3,200 (1,450 funded) |
| Daily active accounts | 900 |
| Peak concurrent sessions | 260 |
| Normal peak API | 18 requests per second |
| **Incident peak API** | **42 RPS** = quote polls 28 + order messages 7 + portfolio and other 7 |
| Read/write ratio | 35 : 7, or 5 : 1 |
| KESARAGRO during the spike | 6 order messages a second for 14 minutes (11:02–11:16): 4 buys and 2 sells; the other 39 stocks together about 1 a second |
| Orders per day | 9,000 normal; 21,400 on the incident day |
| Database | PostgreSQL 14, 4 vCPU, 16 GB RAM, 6 GB of data; `orders` 1.1M rows, `fills` 640K rows |
| Payloads | order JSON 600 B; acknowledgement 400 B; watchlist quote response 1.2 KB (10 symbols); other responses 1.5 KB |
| Bandwidth | quotes 33.6 KB/s + orders 7 KB/s + other 10.5 KB/s = 51.1 KB/s, about 0.4 Mbit/s |
| Order acknowledgement latency | target p95 under 300 ms; normal p50 45 ms, p95 180 ms, p99 900 ms; incident p99 2.4 s |
| Availability | 99.5% during market hours, informal |
| Team | 7 engineers |
| Monthly cost | $2,400 (illustrative) |

One number matters most: **7 order messages a second**.

- The matcher has eight threads.
- One match transaction takes about 35 ms.
- Little's law says busy threads = arrival rate × time held.
- So the matcher can handle 8 ÷ 0.035 = 228 orders a second.

So lack of capacity is not today's problem. All the traffic of the venue, 0.4 Mbit/s, would fit through a home internet connection.

The business goal: get through the first big news day without problems. Shankar has spent a month trying to win over a market-making firm, Dhara Liquidity. A fair order book on a busy day could bring them in.

## 2 · The architecture before it breaks

This shows the first design and the path of one order through it.

Sahana built the MVP in eleven weeks. It is a sensible design for one order a second. It is what you would expect from someone who spent six years building order-management systems for brokers.

```mermaid
flowchart LR
  App["Tvara app<br/>260 sessions"] -->|"HTTPS, 42 RPS"| LB["Load balancer"]
  LB --> VM1["tvara-core on VM-1<br/>Java 17 Spring Boot"]
  LB --> VM2["tvara-core on VM-2<br/>Java 17 Spring Boot"]
  subgraph hot["Order path inside each tvara-core"]
    API["POST /orders<br/>validate"] --> RISK["Risk check<br/>lock account row, reserve"]
    RISK --> INS["Insert order<br/>created_at from app clock"]
    INS --> POOL["8 match-exec threads"]
    POOL --> MATCH["MatchService.match<br/>one transaction, READ COMMITTED"]
  end
  VM1 --> API
  VM2 --> API
  MATCH -->|"plain SELECT of resting orders<br/>absolute UPDATE of filled_qty"| PG["PostgreSQL 14<br/>accounts, orders, fills, positions"]
  RISK --> PG
  QUOTE["GET /quotes<br/>top-of-book aggregation"] --> PG
  VM1 --> QUOTE
```

**The main path for one order, step by step:**

1. The app sends `POST /orders`. It holds the symbol, side (buy or sell), limit price, quantity and time in force (how long the order stays valid). It is about 600 bytes.
2. `tvara-core` checks the tick size (the smallest price step: ₹0.05, stored as 5 paise), lot size and trading hours.
3. **Risk check:** `SELECT … FROM accounts WHERE id = ? FOR UPDATE`. It checks that the customer has enough money or shares, reserves them, and updates. This lock is on the *customer's own* account row.
4. It saves the order with `created_at = Instant.now()`. The time comes from the VM (virtual machine, a server) that handled it.
5. It gives the order to a `ThreadPoolTaskExecutor` (a pool of threads) with eight threads, `match-exec-1` to `match-exec-8`.
6. `MatchService.match()` opens one transaction. It uses PostgreSQL's default isolation level (how much transactions can see of each other), READ COMMITTED. It reads the waiting orders that can match, sorted by price, then `created_at`.
7. For each one, it saves a fill and the waiting order's new `filled_qty`. Then it commits and confirms to the customer.

This is the core code on the morning of the incident:

```java
@Transactional
public void match(Order in) {
  List<Order> book = repo.findCrossing(in.symbol(), in.side().opposite(), in.limit()); // plain SELECT, no lock
  for (Order rest : book) {                       // ORDER BY price, created_at
    long q = Math.min(in.remaining(), rest.remaining());
    if (q == 0) break;
    fills.save(new Fill(in, rest, q, rest.price()));
    rest.setFilledQty(rest.getFilledQty() + q);   // value computed from the stale read
    repo.save(rest);                              // UPDATE ... SET filled_qty = :absolute
    in.fill(q);
  }
}
```

There are row locks here, on the customer's account and on the new order row. There is **no lock on the resting order**. So two transactions can both read order S-88123 with `filled_qty = 0`. Both calculate 500, and both write `filled_qty = 500`. Each one saves a fill.

There is also a less obvious problem. Orders at the same price are ranked by `created_at`. That time comes from the clocks of two application servers. So two clocks are deciding who was first.

And quieter: priority within a price comes from `created_at`, stamped by two application servers' clocks. Two clocks are refereeing who was first.

> **Watch out!** A matching engine has one job that a database transaction can't do for you. It must decide one fair sequence in which orders reach the order book. If the fastest thread decides that sequence, the engine does not follow price-time priority (best price first, then earliest). It follows price and luck.

## 3 · The mistake and the war room

News breaks and orders pour in. You'll see the mistake, the timeline and the war room.

### The mistake

Sahana wrote the matcher in week two of the build. She copied the style of the order-management code she knew:

- one transaction per order;
- a thread pool to handle more orders;
- row locks for safety.

At one order a second it worked perfectly. Every unit test sent one order at a time, and every test passed. A race needs two orders, so the tests could not find it.

Nobody had listed which rows the matcher reads and writes. So nobody noticed that the rows it writes most, the resting orders, were never locked. The system allowed this. PostgreSQL behaved exactly as its documentation says. Under READ COMMITTED:

- the second `UPDATE` waits for the first one to commit;
- it checks its own `WHERE id = ?` again and finds the row still matches;
- it writes a value calculated from old data.

The first case, rebuilt from the database log:

- Resting sell **S-88123**: 500 KESARAGRO at ₹212.00, posted at 10:58 by account 10442.
- Buy **B-90411**: 500 at ₹212.50, arrives at 11:02:40.109 on VM-1, handed to `match-exec-3`.
- Buy **B-90412**: 500 at ₹212.40, arrives at 11:02:40.112 on VM-1, handed to `match-exec-6`.

They are three milliseconds apart. Both read S-88123 with nothing filled. Both fill 500 at ₹212.00. Account 10442 has now sold 1,000 shares of a stock, but it held only 500.

One thing went *right*: both buyers got the price ₹212.00, which is better than their limits. The bug did not break the price promise. It broke something more basic, **conservation** (the number of shares must stay the same). Shares appeared from nothing.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 11:02:00 | News alert about KESARAGRO. Its order rate goes from 0.2 a second to 6 a second. |
| 11:02:40 | First double fill, on S-88123. Nobody notices. |
| 11:04:30 | Database CPU is 78%. Heaviest query: the quote (price) endpoint, which adds up the best prices. |
| 11:06:15 | Order confirmation p99 is 1.1 s. Customers complain in the support chat that the app keeps loading. |
| 11:09:30 | A seller emails: "I sold 500. Your app says I sold 1,000 and I'm short 500. Explain." ("Short" means the seller owes shares.) |
| 11:10:05 | Nirmala forwards it to Sahana with one line: "How many more?" |
| 11:11:20 | **Alert** from the hourly position check (how many shares each account holds): `PositionNegative: account 10442 KESARAGRO -500`. Sent to Naveen's pager. |
| 11:12:00 | Kumud's query to compare records finds 9 orders where fills are more than the quantity. |
| 11:13:45 | Shankar walks in: "Are we selling shares that don't exist?" |
| 11:14:10 | Second alert: `PositionNegative` count is 6. Order confirmation p99 is 2.4 s. |
| 11:16:30 | Someone suggests clock skew (two clocks showing different times) between the two VMs. Hari: "Check chrony (the time-sync tool), but I don't think time can create shares." |
| 11:19:00 | Trading in KESARAGRO is stopped with a feature flag (an on/off switch in code). Total so far: 23 double fills, 11,400 extra shares. |
| 11:31:00 | Hotfix (quick fix) 1: the match thread pool is set to one thread. |
| 12:10:00 | Hotfix 2: lock the resting rows, and update only if a condition is still true. |
| 13:45:00 | KESARAGRO trading starts again. |
| 15:30:00 | Market closes at ₹231.00. All 11,400 missing shares are bought. Loss ₹2,16,600 (about ₹2.17 lakh). |

### The war room

```plaintext
#inc-kesaragro (created 11:12 by naveen.naidu)

[PagerDuty] TRIGGERED  #7  tvara-positions
  PositionNegative   account=10442  symbol=KESARAGRO  position=-500
  source: hourly position check (cron, 11:11)
  since: 11:11:20     assigned: naveen.naidu
  runbook: none

naveen.naidu      11:12  Incident open. I'm the incident lead. Account 10442 owes 500 KESARAGRO.
                         We don't allow short selling. Either the check is wrong or the shares are.
kumud.patil       11:12  I ran: orders where SUM(fills) > qty. 9 rows. All KESARAGRO. All resting sells.
sahana.s          11:13  The check is right. The fills are real rows. Both buyers got 500 each.
shankar.agarwal   11:13  Are we selling shares that don't exist?
naveen.naidu      11:13  Yes. Right now, about one case every 40 seconds.
shankar.agarwal   11:14  On the floor, we would already have shouted about it. Just stop KESARAGRO.
sahana.s          11:14  We can't halt one stock. There is only a feature flag for the whole order API.
naveen.naidu      11:14  Second alert. PositionNegative count is 6.
nirmala.chawla    11:15  I need three numbers before 12:00: how many orders, how many shares,
                         how many customers. And I need to know if it is still happening.
hari.iyengar      11:15  It is still happening. A ten-line per-stock flag in the controller? Sahana?
sahana.s          11:15  Do it. I'll review on your screen.
kumud.patil       11:16  Someone in support says it could be clock skew between VM-1 and VM-2?
                         Priority uses created_at, and the VMs set that time.
naveen.naidu      11:16  It's never the clocks.
hari.iyengar      11:16  Check chrony anyway. But I don't think time can create shares.
naveen.naidu      11:18  chrony on VM-2: +3.8 ms, only one time server. Noted. Not closing this yet.
hari.iyengar      11:19  Stock flag is deployed. KESARAGRO rejects new orders. Its book is frozen.
kumud.patil       11:20  Final count from the query: 23 orders, 11,400 extra shares, 23 sellers.
naveen.naidu      11:20  So we made new shares. The shareholders did not agree to this.
shankar.agarwal   11:21  Not funny. (It's a bit funny.) What do I tell the seller who emailed?
nirmala.chawla    11:21  Nothing yet. I'll write to all 23 after we decide about the buyers.
sahana.s          11:24  It's the matcher. Two threads read the same resting order and both wrote
                         filled_qty=500. I wrote it in week two. I'll own the fix.
hari.iyengar      11:24  The system allowed it. Let's prove it properly before we change code.
```

Shankar did not ring the brass bell on his desk.

## 4 · Live debugging

The team wants to prove how it happened before changing anything. Every idea gets a number.

**Reconciliation** means comparing two sets of records to find where they disagree.

**11:25. Hari takes the big screen.** "We prove how it happened before we change anything. Every idea gets a number."

### Step 1 · Reconciliation: how big is it?

Kumud's query compares the quantity of each resting order with the total of its fills.

```sql
SELECT o.id, o.account_id, o.qty, SUM(f.qty) AS filled, SUM(f.qty) - o.qty AS excess
FROM orders o
JOIN fills f ON f.resting_id = o.id
GROUP BY o.id, o.account_id, o.qty
HAVING SUM(f.qty) > o.qty
ORDER BY o.id;

   id   | account_id | qty  | filled | excess
--------+------------+------+--------+--------
  88123 |      10442 |  500 |   1000 |    500
  88140 |      10917 |  300 |    600 |    300
  88152 |      11206 | 1000 |   1800 |    800
  ...
 (23 rows)

SELECT COUNT(*), SUM(excess) FROM ( ...same query... ) x;
 count |  sum
-------+-------
    23 | 11400
```

There are 23 resting sell orders, all KESARAGRO. Together they were filled 11,400 shares more than their quantity. No buy order was over-filled. Remember this one-sided pattern. It matters in Step 4.

### Step 2 · Overlapping transactions in the database log

In week one, Sahana had set `log_statement = 'all'` (log every database command). At 9,000 orders a day it costs nothing. The start of each log line shows the transaction's temporary ID and, once it writes, its real ID.

```plaintext
$ grep -E '88123|4418823|4418826' postgresql-Tue.log
11:02:40.112 [4121] vxid=3/41877 xid=0       SELECT ... side='S' AND price<=21250 ...
11:02:40.115 [4127] vxid=6/41880 xid=0       SELECT ... side='S' AND price<=21240 ...
11:02:40.121 [4121] vxid=3/41877 xid=4418823 INSERT INTO fills (resting_id=88123, qty=500, ...)
11:02:40.124 [4121] vxid=3/41877 xid=4418823 UPDATE orders SET filled_qty=500 WHERE id=88123
11:02:40.125 [4127] vxid=6/41880 xid=4418826 INSERT INTO fills (resting_id=88123, qty=500, ...)
11:02:40.127 [4127] vxid=6/41880 xid=4418826 UPDATE orders SET filled_qty=500 WHERE id=88123
11:02:40.131 [4121] vxid=3/41877 xid=4418823 COMMIT
11:02:40.133 [4127] vxid=6/41880 xid=4418826 UPDATE done after 5.9 ms (row lock wait)
11:02:40.134 [4127] vxid=6/41880 xid=4418826 COMMIT
```

Transactions 4418823 and 4418826 both read S-88123 before either one wrote it.

- First read at .112, first write at .124. That is a **12 ms race window** (the time when the race can happen).
- The second `UPDATE` did wait for the first one's row lock.
- Then it checked `WHERE id = 88123` again, found it still true, and applied `filled_qty = 500`.

The database stopped the two writes from mixing. But it could not stop a write whose *value* came from an old read. This is the classic lost update. Hari shows the [isolation-levels page](#db-concurrency/h-isolation-levels-and-the-anomalies-they-allow) for ten seconds and moves on.

> **Wait, why this?** *"Why not just add `SELECT … FOR UPDATE` on the resting orders and keep eight threads? That's the standard fix for a lost update."* — Kumud
>
> **Reasoning and trade-offs:**
> - **It does stop the double fill.** The second transaction waits, reads the new `filled_qty`, and finds nothing left. That is why it is in Phase A.
> - **It doesn't make the queue fair.** Two buys still race to get the lock. So the order of arrival becomes *the order of getting the lock*, which the operating system decides. A buy that arrived 3 ms earlier can lose. The [determinism section](#fin-matching-engine/h-determinism-why-one-thread-beats-many) explains why one thread is better than many here. (Determinism means the same input always gives the same result.)
> - **Lock waits and deadlocks.** Every KESARAGRO buy wants the same best sell row. So threads wait in line for it, and the other 39 stocks wait for free threads. Two orders may lock the same resting orders in a different order. Then each waits for the other forever (a deadlock).
> - **You can't replay anything.** Fills depend on how threads were scheduled. So you can't run the day again and prove the queue was fair.
> - **When the other choice is better:** a small internal system with a few trades a day, no promise of fairness, and a team that can only run a database. There, row locks plus conditional updates are honest and enough.

### Step 3 · What the threads were doing

Naveen's thread dump (a list of what each thread is doing) from VM-1 at 11:14:

```plaintext
$ jstack 2231 | grep -A3 'match-exec'
"match-exec-1" RUNNABLE   at ...OrderRepository.findCrossing(OrderRepository.java:88)
"match-exec-4" RUNNABLE   at ...MatchService.match(MatchService.java:47)
"match-exec-6" WAITING    at ...OrderRepository.save(OrderRepository.java:112)
...
summary: 8 of 8 in MatchService.match; 3 waiting in save() on a row lock held by another
         match-exec thread (resting order 88301); none locked a resting order before reading it
```

Three threads wait at `save()`. They have *already read* the data, and now wait for a lock that another thread holds on the same resting order. This is the lost update, seen while it happens.

### Step 4 · The arithmetic of the race

If the race is real, we should be able to calculate how often it happens. We need the arrival rate and the window size.

- KESARAGRO got 4 buy orders a second for 14 minutes (840 seconds). After big news, buyers accept existing prices and sellers wait with new ones. About 40% of buys could match as soon as they arrived. Only about 5% of sells could. This explains the one-sided pattern in Step 1: matching sells were too rare to race.
- So matching buys arrived at 4 × 0.40 = **1.6 a second**. There were 4 × 840 × 0.40 = **1,344** of them.
- The race window is 12 ms. The chance that another matching buy arrives within 12 ms of a given one is 1 − e^(−1.6 × 0.012) = 1 − e^(−0.0192) ≈ **1.9%**. (Arrivals are close to random, so this standard formula for random arrivals, the Poisson model, is fair here.)
- Expected races: 1,344 × 0.019 ≈ **25.6**.
- In a small stock, the best price is usually just one order. So in about 90% of races, both hit the same resting order, and it has too little left for both: 25.6 × 0.9 ≈ **23**.

We predicted 23 and found 23. (Each race needs two threads, and a thread pool makes sure of that. While `match-exec-3` keeps its transaction open, the next order goes to a different free thread.)

```mermaid
sequenceDiagram
  participant T3 as match-exec-3, buy B-90411
  participant DB as PostgreSQL
  participant T6 as match-exec-6, buy B-90412
  T3->>DB: SELECT crossing sells, at .112
  DB-->>T3: S-88123, qty 500, filled 0
  T6->>DB: SELECT crossing sells, at .115
  DB-->>T6: S-88123, qty 500, filled 0
  T3->>DB: INSERT fill 500 at 212.00
  T3->>DB: UPDATE orders SET filled_qty = 500, at .124
  T6->>DB: INSERT fill 500 at 212.00
  T6->>DB: UPDATE orders SET filled_qty = 500, at .127
  Note over DB: T6 waits for T3, re-checks WHERE id = 88123, still true
  T3->>DB: COMMIT
  DB-->>T6: row updated
  T6->>DB: COMMIT
  Note over DB: two fills of 500 against a sell of 500
```

### Step 5 · Code review

Sahana shows `MatchService.java` on the screen. Hari puts his printout next to it, with `repo.save(rest)` circled twice. "Three lines," she says. "Read without a lock, add in Java, write a fixed value. It's the same as a shop overselling its stock. I just didn't think of a resting order as stock."

"It *is* stock," Hari says. "It's the seller's shares."

Kumud writes that down. Page 14 of the Why Book: *"A resting order is stock. Who is allowed to reduce it?"*

### Red herring: clock skew

Support's idea was reasonable. Priority came from `created_at`, which two different clocks set. Naveen checked it, because checking is easier than arguing.

```plaintext
$ ssh vm-2 chronyc tracking
Reference ID    : C0A80001 (pool-a.example.net)
Stratum         : 3
System time     : 0.003812 seconds fast of NTP time
Last offset     : +0.003790 seconds
RMS offset      : 0.002104 seconds
Update interval : 1024.2 seconds
Leap status     : Normal

$ ssh vm-2 grep -E '^(server|pool)' /etc/chrony/chrony.conf
server pool-a.example.net iburst          # one upstream, no fallback
```

VM-2 was **3.8 ms fast**. It got the time from only one time server, every 17 minutes. This is careless. Two orders less than 3.8 ms apart on different VMs could be ranked wrongly. But did it explain the bug?

1. **17 of the 23 double fills were between two threads on the same VM.** They read the same clock. A clock difference can't explain those.
2. **A wrong clock can change the order, but it can't create shares.** It can make B-90412 look earlier than B-90411. It can't make 500 shares fill twice. Step 1 shows that shares were created, not that orders were ranked wrongly.
3. **In the 6 races across two VMs, the gaps were 5–9 ms.** That is larger than the clock difference. Their `created_at` order also matched the arrival log of the load balancer (the server that shares out traffic).

**The clocks were not the cause.** Naveen fixed chrony anyway: three time servers and more frequent checks. Hari added a line to the post-mortem (the written review after an incident) that will matter all season:

- Even good NTP (the usual time-sync method) is only accurate to tens of microseconds.
- PTP with hardware timestamping (a more exact method) is accurate to a few. These are Red Hat's published expected limits.
- Timestamps are for reports and regulators. **They can never decide who was first.**

"It's never the clocks," Naveen said, and closed the ticket. He was right.

### The root cause

At 12:40 Sahana wrote this on the whiteboard: **"Two match threads could read the same resting order without a lock and both write a fixed `filled_qty`."** Hari added: **"Thread scheduling and two clocks decided the order of arrival, not the venue."**

| Cause | Double fills | Share |
|---|---|---|
| Two threads on the same VM, unlocked read and absolute write | 17 | 74% |
| Two threads on different VMs, same mechanism | 6 | 26% |
| Clock skew | 0 | 0% |
| **Total** | **23** | **100%** |

What it cost:

- Tvara kept every buyer's fill. The buyers did nothing wrong, and got their limit price or better.
- It cancelled the extra sells on the accounts of the 23 sellers.
- It bought 11,400 shares at the closing price, ₹231.00, to give to the buyers.
- The extra sells were at ₹212.00 on average. So the loss was 11,400 × ₹19.00 = **₹2,16,600, about ₹2.17 lakh**.

By the way, the matcher did not cause the 2.4 s p99. The database was at 78% CPU. Most of it came from 28 price requests a second, each adding up the best prices from `orders`.

The order requests waited behind them for a free database connection. That is a real problem. It gets its own chapter.

## 5 · The two-phase fix

Phase A limits the harm. Phase B answers one question: who decides the order?

> [!IMPORTANT]
> Give each order book one writer. A book owned by one thread can't be filled twice.

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 11:19 | Stop KESARAGRO trading with a per-stock flag in the order controller | Customers can't trade the busiest stock of the day; 140 complaints |
| 11:31 | Match thread pool set to **one** thread | Capacity drops to 1 ÷ 0.035 = 28.6 orders a second for **all** stocks. One slow stock now blocks the other 39 |
| 12:10 | Lock resting rows in `id` order. Update by adding to the value, only if a condition holds, and check the row count | Deadlock risk if any code locks in another order. Still not fair and can't be replayed |
| 13:00 | A job runs the Step 1 query every minute to compare records. It alerts on any row | Finds over-fills. Does not stop them |
| 13:45 | KESARAGRO starts again, with a single-threaded matcher | Confirmation p99 is back to 700 ms. It is still slow because price requests still load the database |
| 14:30 | Buy 11,400 shares; send letters to sellers and buyers; tell the regulator (Nirmala) | ₹2.17 lakh loss. The regulator now has a file with Tvara's name on it |
| 15:00 | chrony fixed on both VMs: three time servers, `maxpoll 6` | No side effect. But the clocks were not the bug |

This is the 12:10 hotfix. It is small and correct, but it is still not the final answer.

```sql
-- 1. Lock the crossing resting orders, always in id order (avoids deadlocks)
SELECT id, qty, filled_qty, price_paise FROM orders
 WHERE id = ANY(:crossing_ids) ORDER BY id FOR UPDATE;

-- 2. Relative, conditional fill; the Java caller throws if the row count isn't 1
UPDATE orders SET filled_qty = filled_qty + :q
 WHERE id = :id AND filled_qty + :q <= qty;   -- 1 row: filled; 0 rows: someone got there first
```

There are two protections on purpose, even though one would be enough:

- The lock makes the second transaction wait and then read the new values.
- The conditional `UPDATE` blocks an over-fill even if a later code change forgets the lock. PostgreSQL checks `filled_qty + :q <= qty` again against the newest version of the row. This is the same READ COMMITTED rule that caused harm this morning. Now it helps you.

The every-minute check job is like a smoke alarm. It warns you, but it does not put out the fire.

### Phase B · The permanent fix

Hari asked for two weeks and a whiteboard. At the top, Sahana wrote the question she had been asking herself since 11:24: **"Who decides the order?"** Under it the team listed the MVP's answers. They were the thread scheduler, PostgreSQL's lock manager, two VM clocks and an ORM (a library that maps code objects to database rows).

Four things were deciding, and nobody had chosen any of them.

**Design goals for Match v2:**

1. **One place decides the order of arrival.** Every input gets a number. That number is the only meaning of "first".
2. **A double fill is impossible by design.** We don't depend on a lock that someone must remember. One thread owns each order book.
3. **You can replay it.** The same inputs in the same order give exactly the same outputs, byte for byte.
4. **Simple enough for seven engineers.** One server, local disks, plain Java.

**1. `tvara-seq`, the sequencer.** It is a process with one thread. It works like this:

- It gets inputs from `tvara-core`.
- It gives each one a `seq` (a number that only goes up, 64 bits).
- It adds `ts_ns`, the time in nanoseconds from its own clock. This is the only time the matcher sees, and it is used only for reports.
- It adds the record to the journal, and only after that gives it to the matcher.
- It uses group commit (saving many records to disk together). One `fsync` happens every 1 ms or 256 records, whichever comes first. The matcher gets an input only after its group is safely on disk.

**2. The journal record: 64 bytes, fixed size.**

| Offset | Field | Type | Notes |
|---|---|---|---|
| 0 | `seq` | u64 | the venue's meaning of "first" |
| 8 | `ts_ns` | u64 | sequencer clock; for reports only |
| 16 | `type` | u8 | NEW, CANCEL, REPLACE, HALT, RESUME, CONFIG |
| 17 | `side` | u8 | BUY or SELL |
| 18 | `tif` | u8 | DAY, IOC, GTC |
| 19 | pad | u8 | |
| 20 | `symbol_id` | u16 | 40 symbols today |
| 22 | pad | 2 bytes | keeps the u64 fields lined up |
| 24 | `account_id` | u64 | |
| 32 | `order_id` | u64 | |
| 40 | `price_paise` | i64 | ₹212.00 is 21200; never a decimal (floating point) number |
| 48 | `qty` | i64 | |
| 56 | `crc32` | u32 | a check value; finds a half-written last record after a crash |
| 60 | reserved | u32 | space for one more field before the format must change |

HALT, RESUME and CONFIG are input types from the first day. The 11:19 halt was a flag that the matcher never saw. In Match v2, a halt gets a sequence number too. So a replay halts at the same point. Remember that rule. The end of this season tests it very hard.

**3. `tvara-match`, the engine.** It runs on the same server as the sequencer.

- There are four shards (groups) of ten symbols, with one thread per shard.
- Each thread fully owns its order books.
- A book is a `TreeMap<Long, ArrayDeque<Order>>` (a sorted map of queues) for each side. The key is the price in paise.
- At the same price, priority follows `seq` order.

This is price-time priority as CME (a large US exchange) describes it for its FIFO (first in, first out) method: only price and time matter.

```java
// One shard thread. No locks, no database, no clock reads on the hot path.
void onNew(Input in) {
  Book b = books[in.symbolId()];
  if (b.halted()) { out.reject(in, Reason.HALTED); return; }
  NavigableMap<Long, ArrayDeque<Order>> opp = in.isBuy() ? b.asks() : b.bids();
  long remaining = in.qty();
  int n = 0;
  while (remaining > 0 && !opp.isEmpty()) {
    Map.Entry<Long, ArrayDeque<Order>> best = in.isBuy() ? opp.firstEntry() : opp.lastEntry();
    long px = best.getKey();
    if (in.isBuy() ? px > in.pricePaise() : px < in.pricePaise()) break;  // limit never crossed
    ArrayDeque<Order> level = best.getValue();
    Order rest = level.peekFirst();                       // earliest seq at this price
    long q = Math.min(remaining, rest.remaining());
    rest.fill(q);
    remaining -= q;
    out.fill(in.seq() * 16 + n++, in, rest, q, px);       // trade ID = seq x 16 + n, fills at the resting price
    if (rest.remaining() == 0) level.pollFirst();
    if (level.isEmpty()) opp.remove(px);
  }
  if (remaining > 0 && in.tif() != Tif.IOC) b.rest(in, remaining);   // joins the back of its level
  out.ack(in, remaining);
}
```

The line marked "limit never crossed" is the first half of a promise. Shankar will soon say this promise on television: **no fill is ever worse than the order's limit**. The loop stops at the first price level beyond the limit.

It fills at the *resting* price, so if a cheaper sell order is waiting, you pay the cheaper price.

The second half is **no fill from a stale book** (an old copy of the book). It is now true by design: there is one copy of each book, and one thread changes it.

Trade IDs are `seq × 16 + n`. They are unique, always calculated the same way, and the same on replay. The book uses Java objects, boxing (wrapping numbers in objects) and a `TreeMap`. Hari approved it with a note: *"Fine at 50 orders a second. We'll optimise when it matters."* Remember that sentence.

**4. Outputs and `tvara-post`.** The engine writes ACK (order accepted), FILL, CANCELLED and REJECT events into an output journal. `tvara-post` reads them and writes them to PostgreSQL. It does this idempotently (safe to repeat):

```sql
INSERT INTO fills (trade_id, seq, symbol_id, buy_order_id, sell_order_id, qty, price_paise, ts_ns)
VALUES (:trade_id, :seq, :symbol_id, :buy_order_id, :sell_order_id, :qty, :price, :ts_ns)
ON CONFLICT (trade_id) DO NOTHING;

UPDATE orders SET filled_qty = :filled_after, status = :status, last_seq = :seq
 WHERE id = :order_id AND last_seq < :seq;        -- older events can't overwrite newer ones
```

PostgreSQL becomes a **projection**: a copy of the engine's decisions that you can query. It is used for statements, support and the position check. If `tvara-post` crashes, it starts again from the last `seq` it saved.

Repeated rows hit `ON CONFLICT DO NOTHING` and are ignored. Matching no longer happens in the database, so matching can't go wrong there.

> **Wait, why this?** *"One thread? We just had eight, and they were slow. Now you want fewer?"* — Shankar
>
> **Reasoning and trade-offs:**
> - **Matching was not what made the eight threads slow.** The 35 ms was spent on trips to the database and waiting for locks. Comparing prices and reducing quantities takes only microseconds.
> - **One thread that does no I/O (disk or network work) on its main path is fast.** LMAX is a London trading company. It described its single thread for business logic handling about 6 million orders a second in a 2011 test. That is an old figure, not a promise. The point is how large it is.

> In Tvara's own test run, one match took 40 µs at p99. That is about 25,000 orders a second per thread, even for the slowest cases.
> - **To grow, split the books into shards. Never share one book.** Four shards today, more CPU cores later. Each book still has exactly one writer.
> - **The cost:** one very busy stock can fill up its shard. A stuck thread stops every stock on it. Both problems come back later this season.
> - **When the other choice is better:** when each request needs heavy work that does not depend on other requests, such as pricing a thousand separate quotes. Matching against one shared book is not like that.

**The nightly replay.** At 16:00 a job feeds the day's input journal into a new engine. Then it compares SHA-256 hashes (short fingerprints) of the outputs.

```bash
# replay-check.sh DAY: any mismatch pages a Sev-1
tvara-match --replay /journal/in/$DAY.jnl --out /tmp/replay-$DAY.out --shards 4
A=$(sha256sum /journal/out/$DAY.out | cut -d' ' -f1)
B=$(sha256sum /tmp/replay-$DAY.out | cut -d' ' -f1)
[[ "$A" == "$B" ]] || page --sev 1 "replay mismatch $DAY prod=$A replay=$B"
```

Replay proves the engine is *deterministic* (same input, same result). It does not prove the engine is *correct*. Determinism lets you prove fairness: you run the book again up to an exact `seq` and show the customer the queue.

The Aeron cluster tutorial (Aeron is a messaging library) lists the usual ways to break it. Inside the logic, do not:

- read timestamps;
- use random numbers;
- read config files;
- loop over a `HashMap`.

Kumud adds rule checks to the job without being asked: no over-fill, no fill worse than the incoming order's limit, and no fill on a halted stock.

### The architecture after the fix

```mermaid
flowchart LR
  App["Tvara app"] -->|"HTTPS"| LB["Load balancer"]
  LB --> CORE["tvara-core<br/>API and risk"]
  CORE -->|"reserve buying power"| PG["PostgreSQL 14<br/>projections"]
  CORE -->|"NEW, CANCEL, HALT"| SEQ["tvara-seq<br/>assigns seq, stamps ts_ns"]
  SEQ -->|"group commit, 1 ms or 256 records"| JNL["Input journal<br/>local NVMe, 64-byte records"]
  SEQ --> M1["tvara-match shard 1<br/>10 symbols, 1 thread"]
  SEQ --> M2["tvara-match shards 2 to 4<br/>10 symbols each"]
  M1 --> OUT["Output journal<br/>ACK, FILL, CANCELLED, REJECT"]
  M2 --> OUT
  OUT --> POST["tvara-post<br/>idempotent on trade_id"]
  POST --> PG
  OUT -->|"acks and fills"| CORE
  JNL --> REPLAY["Nightly replay<br/>SHA-256 and invariants"]
  OUT --> REPLAY
```

This is how Match v2 would have handled the two buys from 11:02:40:

```mermaid
sequenceDiagram
  participant C as tvara-core
  participant S as tvara-seq
  participant J as Journal
  participant M as tvara-match shard 2
  C->>S: buy B-90411, 500 at 212.50
  S->>S: seq 1834001
  C->>S: buy B-90412, 500 at 212.40
  S->>S: seq 1834002
  S->>J: append 1834001 and 1834002, one fsync
  J-->>S: durable
  S->>M: 1834001
  M->>M: fill 500 at 212.00 against S-88123, level now empty
  S->>M: 1834002
  M->>M: best ask now 212.45, above limit 212.40, order rests
  M-->>C: ACK and FILL for 1834001, ACK resting for 1834002
```

The first one in `seq` order takes S-88123. The second one finds that the next sell price is above its limit, so it waits in the book. Nobody owes shares, and the journal can show anyone why.

**Test run, two weeks later.**

- The team ran the incident day's 21,400 orders through Match v2 again. Result: **0 over-fills, 0 orders served in the wrong order**, and the same hashes in three runs.
- They sent an artificial load of 2,000 orders a second on KESARAGRO for 30 minutes.
- API confirmation: **p50 1.8 ms, p99 6 ms** (including HTTP and `fsync`).
- Matcher: **p99 40 µs**.

The bill stays about $2,400 a month (illustrative). The server with fast NVMe disks replaces a test VM.

## 6 · Wait, why this? Rapid-fire questions

The team asks about sequence numbers, journals and databases.

### Q1. Why a sequence number instead of the timestamp? We already have `created_at`.

*Asked by Kumud.*

**Reasoning and trade-offs:** A timestamp answers "what time did this clock think it was?" A sequence number answers "in what order did the venue accept these?" Priority needs the second answer.

- Clocks drift (slowly become wrong): VM-2 by 3.8 ms, good NTP by tens of microseconds.
- Two machines never agree exactly, and two orders can have the same nanosecond.
- One writer's counter gives one clear order with no ties. You can also check for gaps: 1834001 followed by 1834003 means something is missing.
- The cost: every input must pass through one point. So it must be fast, and it must journal the input before passing it on.

Timestamps are still best for their real purpose: trade reports, regulatory records and measuring delay. They just never decide who was first.

### Q2. Why write the journal before matching? Isn't it faster to match first and log afterwards?

*Asked by Nirmala.*

**Reasoning and trade-offs:** Suppose you match first and crash before logging. The venue has told someone "you're filled", but has no permanent record of why. You can't rebuild the book or prove the fill.

- If you journal first, every confirmed fill can be traced to a saved input.
- LMAX described the same method: save and copy inputs before the business logic sees them.
- The cost is up to 1 ms of waiting for the group's `fsync`. That is most of the 1.8 ms p50, and Nirmala calls it cheap.
- Matching first is better only where losing the last few inputs in a crash does not matter, such as simulations and test environments.

### Q3. Why build a matching engine at all? Why not buy a commercial one?

*Asked by Shankar.*

**Reasoning and trade-offs:** Buying is a serious option. A bought engine has already passed certification (official approval) and survived bad days at other venues. You also get a vendor to call.

The costs:

- a licence fee;
- slower changes, because every new order type depends on the vendor's plan;
- you still build sequencing, journals, replay, risk, market data and after-trade work around it.

Tvara builds its own because the engine *is* its product, and it has Hari. Buying is better when launching quickly and certification matter more than control. For many venues, they do.

### Q4. If PostgreSQL caused the problem, why keep it at all?

*Asked by Sahana, who chose it and wanted the case against it.*

**Reasoning and trade-offs:** PostgreSQL did exactly what its documentation says. The mistake was to use it as the matcher. That job needs one writer per book and decisions in microseconds.

- As a projection it is ideal. Statements, history, the position check and the regulator's reports need SQL and indexes, not the fast path.
- The engine decides, `tvara-post` records, and PostgreSQL answers questions.
- A special history database is better much later, when there are too many queries or too much old data for one database.
- As the matcher, the database is never the right choice.

## 7 · The cliffhanger

Weeks of quiet follow. Then a new kind of pressure appears.

**Seven weeks later. A Monday, 16:10.**

Match v2 has run for 22 trading days. Every replay has matched, and the check job has not alerted once. Nirmala is a little surprised: 19 of the 23 sellers wrote back to thank her for the explanation.

Kumud is reading the one dashboard that nobody looks at.

```plaintext
QUOTES API · 7-day view
  quote polls:        28 RPS (Tue) → 41 RPS (Mon)   +46%
  db cpu (primary):   61%   top query: top-of-book aggregation (GROUP BY price)
  quotes p95:         410 ms   (target 300 ms)
  sessions polling every 10 s:  260 → 390
```

Price requests are up 46% in a week. Every request is a `GROUP BY price` query (add up by price) on `orders`. Matching left the database five weeks ago, but price requests never did. Page 15 of the Why Book: *"Why do we ask the database for prices the engine already knows?"*

Then the bell rings.

Nobody in the office has heard it before. Shankar is holding the brass bell over his head like a prize.

"Dhara Liquidity," he announces. "**Bhavesh Mehta** signed this morning. From next month they make markets in all forty symbols. Buy and sell prices, all day, with a small gap between them." He rings it again. "And the cricket-season advert campaign is booked. Television. Ten cities. I have the slogan."

He turns his laptop around. White text on orange: **"Your price. Not a paisa worse."**

Hari reads it twice. "That is half of the zero-slippage promise: no fill worse than your limit. (Slippage means getting a worse price than you expected.) The other half is no fill from a stale book. We keep that inside the engine. Whether the customer's *screen* is out of date is a different problem."

Nirmala has been listening from the door. She takes the cap off her red pen. "We'll need to define 'worse'," she says, "in one paragraph, before the first advert is shown."

Kumud looks at the price request panel again. A market maker will send prices for forty stocks. There will be adverts on television in ten cities. Every new customer's app will ask for prices every ten seconds, and every request is a database query. She turns to a new page.

**→ Next: [Chapter 2 · The Slow Reader](#sc-s4-c2)**

## The maths, step by step

This section works out traffic, how often the race happens and the loss.

**1. Where the 42 requests a second came from.**

- Price requests: 260 sessions ÷ 10 s = 26 RPS, plus 2 from order screens: **28 RPS**.
- Order messages **7** (6 on KESARAGRO, about 1 on other stocks). Portfolio and other **7**.
- Total: 28 + 7 + 7 = **42 RPS**. Reads are 35 and writes are 7, so the ratio is **5 : 1**.

**2. Bandwidth.**

- Quotes: 28 × 1.2 KB = 33.6 KB/s.
- Orders: 7 × (600 B + 400 B) = 7.0 KB/s.
- Other: 7 × 1.5 KB = 10.5 KB/s.
- Total: **51.1 KB/s**.
- In bits: 51.1 × 8 = 408.8 kbit/s, **about 0.4 Mbit/s**.

**3. Capacity of the old matcher (Little's law: busy workers = arrival rate × time held).**

- 8 ÷ 0.035 = **228.6 orders a second**.
- At 7 a second: 7 × 0.035 = 0.245 threads busy.
- That is about **3%** of eight threads.

**4. How often the race should fire.**

- KESARAGRO buys: 4 a second for 840 s, and 40% could match at once. Matching buys: 4 × 0.40 = 1.6 a second. In total: 4 × 840 × 0.40 = **1,344**.
- Race window (from read to write): 12 ms, from the database log.
- Chance that another matching buy arrives within the window: 1 − e^(−1.6 × 0.012) = 1 − e^(−0.0192).
- e^(−0.0192) ≈ 0.98098, so the chance is **0.0190, or 1.9%**.
- Expected races: 1,344 × 0.0190 = **25.6**.
- Races that hit one resting order with too little left for both: 25.6 × 0.9 = **23.0**. We saw **23**.
- Average extra shares per over-filled order: 11,400 ÷ 23 = **about 496 shares**.

**5. The loss.**

- Extra sells: 11,400 shares, at ₹212.00 on average.
- Bought back at closing price: ₹231.00.
- Difference: ₹231.00 − ₹212.00 = ₹19.00 a share.
- Loss: 11,400 × ₹19.00 = **₹2,16,600**, about ₹2.17 lakh.
- Check: 10,000 × 19 = 1,90,000, and 1,400 × 19 = 26,600. Total 2,16,600.

**6. Phase A's single thread.**

- 1 ÷ 0.035 = **28.6 orders a second** for all 40 symbols.
- At 7 a second it is **24.5% busy**.

**7. Match v2's thread.**

- At 40 µs per match: 1 ÷ 0.000040 = **25,000 a second**.
- At 2,000 a second: 2,000 × 40 µs = 0.08 s of work per second.
- So it is **8% busy at most**.

**8. Journal sizing.**

- Incident day: 21,400 × 64 B = **1.37 MB**. A normal day: 9,000 × 64 B = 576 KB.
- Test run rate: 2,000 × 64 B = **128 KB/s**. A trading day of 6.25 hours is 22,500 s. So 128,000 × 22,500 = **2.88 GB**.
- Group commit at 1 ms: at most **1,000 fsyncs a second**. At 2,000 orders a second, that is about 2 records per fsync. So the 1 ms timer always fires before the 256-record limit. The record limit only matters above 256,000 orders a second.

**9. Cost per account.** $2,400 ÷ 3,200 accounts = **$0.75 per account per month** (illustrative). Watch this number go down through the season.

## In plain English

The same problem is told as a railway ticket counter with one paper chart.

Think of a railway ticket counter before computers. Two clerks share one paper chart of berths (sleeping places on a train). A passenger asks clerk one for a lower berth.

She sees that berth 42 is free. Three seconds later, another passenger asks clerk two. He also sees that berth 42 is free.

Both write a name in the box. Now there are two tickets for one berth. Nobody was careless. The system allowed it.

More clerks make it worse. You could make each clerk hold the chart while using it (a lock). That stops double bookings. But then the clerks fight for the chart, and the first passenger is not always served first.

Match v2 is a token machine and one clerk per train:

- Every passenger takes a numbered token.
- Each train's chart belongs to one clerk, who serves tokens in number order.
- The list of tokens is kept. So anyone can replay the day and check who got berth 42.

**Where the comparison stops working:** one human clerk per train would be far too slow. A computer thread that does no disk or network work matches in microseconds. So one thread per group of books is fast.

A token machine can also jam and stop everything. Tvara's sequencer can too. That is why later chapters keep copies of it.

## Edge cases and exceptions

These are the cases the new matcher still has to handle with care.

- **The sequencer is a single point of failure.** If `tvara-seq` or its server stops, its shards stop until a restart replays the journal. There is no backup server yet. Switching to a backup wrongly is the subject of a whole later chapter.
- **Group commit adds up to 1 ms.** Normal users will not notice. A market maker may complain.
- **One very busy stock can fill up a shard.** Ten symbols share a thread. They are placed by count, not by how much work they need.
- **The book creates many Java objects for each order.** At 50 orders a second, this does not matter. At tens of thousands, the garbage collector (Java's memory cleaner) starts to cause pauses.
- **Risk checks are still in PostgreSQL.** Each order locks the customer's account row. This is fine at a few orders a minute per account. It is not fine at hundreds a second from one market maker.
- **Determinism can break without any warning.** Reading the clock, looping over a `HashMap` or reading a config file inside the matcher makes replay give a different result. The hash check finds it only the next day.
- **Replay proves the results are the same, not that they are correct.** A wrong matching rule replays perfectly. That is why rule checks run together with the hash check.
- **The projection is a little behind.** Statements read PostgreSQL, which is a few milliseconds behind the engine. If you need the exact value at decision time, ask the engine.

## How to use this in an interview

Here's how to explain a matching engine in an interview.

"Design a stock exchange" and "design a matching engine" questions both start here. Interviewers check one thing early: do you know that matching needs a single writer, before you suggest databases or locks?

**Things to say:**

1. "A sequencer gives every order, cancel and control message a number. That number decides priority. Timestamps are for reports."
2. "Each order book has exactly one writer: a thread that keeps the book in memory. To grow, I split symbols into shards. I never share a book."
3. "Inputs are saved to a journal before matching, so the day can be replayed. That is how I would prove fairness to a customer or regulator."
4. "The database is a copy of the engine's outputs. It is safe to repeat writes, using the trade ID. It serves statements and support."
5. "Zero slippage means no fill worse than the limit. It also means no fill except against the true book at that sequence number."

| Red flag | Strong answer |
|---|---|
| "Use a distributed lock per order" or "Redis lock on the resting order" | One thread owns the book. There is nothing to lock, because nothing else can touch it |
| "Order by timestamp" | A sequencer's counter gives the order. Clocks drift and can show the same time, so timestamps are only for reports |
| "Scale matching by adding threads or pods behind a load balancer" | Split by symbol. You can't share one book without a sequencer, and that is one thread again |

**Bar-raiser follow-up (a harder question):** *"Your sequencer is a single point of failure. How do you keep it available without breaking the single order of events?"*

**Answer:**

- Copy every journal record to a standby (backup) server before the matcher sees it. Confirm to the customer only after the standby has saved it.
- The standby runs the same engine on the same inputs. So it can take over without rebuilding anything.
- The hard part is deciding who is the leader. A heartbeat (a regular "I am alive" signal) with a time limit is not safe alone. A main server that freezes for two seconds can wake up and keep numbering inputs after the standby has taken over.
- You need a term number that goes up with each change of leader. Every message carries it, so later systems reject an old leader.
- Ideally, a majority of servers (a quorum) must agree before a record counts as saved.
- Then test it by pausing the leader on purpose.

That is where this season is going.

## Mini-challenges

Practise with these problems before you open the answers.

> **Mini-challenge:** Suppose the news had been bigger: 9 matching buys a second on KESARAGRO instead of 1.6. The database is also slower, so the race window is 20 ms. The 14-minute rush and the 90% same-order rate stay the same. What is the chance that a given matching buy races another? How many double fills would you expect?

<details><summary>Answer</summary>

Expected other matching buys within 20 ms: 9 × 0.020 = 0.18.

The chance of at least one is 1 − e^(−0.18) = 1 − 0.8353 = **0.1647, about 16.5%**. That is almost nine times this morning's 1.9%.

- Matching buys in 14 minutes: 9 × 840 = 7,560.
- Races: 7,560 × 0.1647 ≈ 1,245.
- Double fills: 1,245 × 0.9 ≈ **1,121**, compared with 23.

Races grow with both the arrival rate and the window. So they grow faster than the traffic, and a busy news day increases both at once. That is why making the window smaller is never enough. Match v2 removes it.

</details>

> **Mini-challenge:** Dhara Liquidity wants to send up to 2,000 order messages a second across 40 symbols. Phase A's matcher is one thread with a 35 ms database transaction per order. How many orders a second can it handle? How many such threads would 2,000 a second need? Match v2 takes 40 µs per match at p99 with no I/O. What can one thread handle, and how busy is it at 2,000 a second?

<details><summary>Answer</summary>

Phase A: 1 ÷ 0.035 = **28.6 orders a second**. For 2,000 a second you would need 2,000 ÷ 28.6 = **70 threads**. They would all race for the same rows, which is how this chapter started. The limit comes from database trips, not from matching.

Match v2:

- 1 ÷ 0.000040 = **25,000 orders a second** per thread, even if every order were a slow p99 case.
- At 2,000 a second it does 2,000 × 40 µs = 80 ms of work per second.
- So it is **8% busy** at most.

Removing I/O from the main path raised the limit about 875 times (25,000 ÷ 28.6).

</details>

> **Mini-challenge:** At the test rate of 2,000 order messages a second, how fast does the 64-byte input journal grow? How big is it after a full 6.25-hour trading day? Group commit is set to "every 1 ms or 256 records". How many fsyncs happen per second, and how many records go in each? At what input rate would the 256-record limit start to apply first?

<details><summary>Answer</summary>

Growth: 2,000 × 64 B = **128 KB/s**. A trading day is 6.25 × 3,600 = 22,500 s. So 128,000 × 22,500 = **2.88 GB** if the rate stayed all day. Real days are much smaller: the incident day's 21,400 orders made 1.37 MB.

- The 1 ms timer fires **1,000 times a second**.
- At 2,000 records a second, each group holds about **2 records**.
- The 256-record limit applies first only when 256 records arrive within 1 ms. That is **256,000 records a second**.

Below that rate, the timer limits the delay. Above it, groups fill first and the fsync rate stays limited. That is the point of group commit: you handle more records without doing many more fsyncs.

</details>

## Check your understanding

1. **What is a lost update, and which two lines of the original `MatchService` created one?**

<details><summary>Answer</summary>

Two transactions read the same value. Each calculates a new value from what it read. The second write replaces the first without seeing it.

In `MatchService`, `repo.findCrossing(...)` read resting orders with a plain `SELECT`. Then `rest.setFilledQty(rest.getFilledQty() + q)` plus `repo.save(rest)` wrote a fixed `filled_qty` based on that read. Two threads both wrote 500.

</details>

2. **What are the two halves of the "zero slippage" promise, and which part of Match v2 enforces each?**

<details><summary>Answer</summary>

First: no fill is ever worse than the order's limit. The matching loop stops at the first price level beyond the limit, and fills at the resting order's price.

Second: no fill ever comes from a stale book. There is one copy of each book, owned by one thread, and every input reaches that book in `seq` order. A customer's screen can still be out of date. The book can't be.

</details>

3. **What happens if `tvara-seq` crashes after an input's batch is fsynced to the journal but before the matcher processes it?**

<details><summary>Answer</summary>

Nothing is lost. On restart, the engine replays the journal in `seq` order, including that input. It produces the same confirmation and fills as it would have before.

The customer had not got a confirmation yet. So for them the order was slow, not lost. That is why the journal comes before matching: every decision can be rebuilt from saved inputs.

</details>

4. **What happens if `tvara-post` crashes halfway through writing a batch of fills to PostgreSQL?**

<details><summary>Answer</summary>

It starts again from the last output `seq` it saved, and replays from there. Fills it had already written hit `ON CONFLICT (trade_id) DO NOTHING`. The `WHERE last_seq < :seq` check stops an older event from replacing a newer order status. The projection catches up a little late but ends up the same. Statements may be a few seconds behind. The engine is never affected.

</details>

5. **An internal team wants a matching book for 20 trades a day between the company's own funds. There is no fairness promise to outsiders. Would you build a sequencer and journal, or use Phase A's locked, conditional updates?**

<details><summary>Answer</summary>

Phase A's method. Lock resting rows in `id` order, and use a conditional update that adds to the value. This makes double fills impossible, which is the rule that matters.

At 20 trades a day, lock waits and deadlock risk are very small. The team already runs the database, and nobody needs a fair queue that can be replayed. A sequencer and journal are worth their cost when you promise fairness and volume grows.

</details>

6. **A vendor offers PTP with hardware timestamping, accurate to a few microseconds. Would you use those timestamps or a sequencer to decide priority, and why?**

<details><summary>Answer</summary>

A sequencer. Even very exact clocks differ by microseconds. Two orders can get the same timestamp, and a clock can jump after a time sync.

One writer's counter gives one order with no ties, and you can always find gaps. Use the exact clocks for their real purpose: regulatory timestamps, trade reports and measuring delay. Never let them decide who was first.

</details>

7. **Quick calculation: Phase A's single thread takes 35 ms per order. What's its utilisation at the incident's 7 order messages a second, and at what rate does its queue become unstable?**

<details><summary>Answer</summary>

- Busy share: 7 × 0.035 = **0.245, or 24.5%**.
- The queue grows without limit when the thread is 100% busy: 1 ÷ 0.035 = **28.6 orders a second**.

Waiting time rises sharply long before that. At 80% busy (about 23 a second), the waiting time would be much larger than the 35 ms of work. This is fine for that afternoon, but not for a market maker.

</details>

8. **Quick calculation: if KESARAGRO had closed at ₹225.50 instead of ₹231.00, what would the buy-in of 11,400 shares have cost Tvara?**

<details><summary>Answer</summary>

The extra sells were at ₹212.00 on average. So the loss per share is ₹225.50 − ₹212.00 = ₹13.50. Total: 11,400 × ₹13.50 = **₹1,53,900**, about ₹1.54 lakh, instead of ₹2,16,600.

The loss depends on where the price goes after the bug. That is why venues halt trading fast: every minute the extra shares exist, the price can move against you.

</details>

## Key takeaways

- **Someone must decide the order.** If you don't choose who decides, threads, locks and clocks each decide a part of it, and none of them is fair.
- **One writer per book.** A book owned by one thread can't be double-filled, because nothing else can touch it. To grow, split books into shards. Never share one book.
- **The journal is the true record. The book in memory can be rebuilt from it.** Save inputs permanently before matching, and you can replay the whole day.
- **Timestamps are for reports. Sequence numbers decide.** Even good clocks drift by microseconds. A counter from one writer has no ties.
- **Calculate how often a race happens before you trust a fix.** Races grow with the rate squared times the window. Double the traffic and you get four times the races.
- **Zero slippage has two halves.** No fill worse than the limit, and no fill from a stale book. This chapter secured both inside the engine. The customer's screen is a different problem.

## What next?

- **Next:** [Chapter 2 · The Slow Reader](#sc-s4-c2). Dhara starts sending prices, the TV adverts start, and repeated price requests overload the API. The new WebSocket gateway (a server that pushes live updates) meets one customer who reads very slowly.
- **Deep dive:**
  - [Determinism: why one thread beats many](#fin-matching-engine/h-determinism-why-one-thread-beats-many)
  - [Replay: proving the day was fair](#fin-matching-engine/h-4-replay-proving-the-day-was-fair)
  - [Event sourcing as a pattern](#dp-cqrs-event-sourcing/h-pattern-event-sourcing)
  - [Clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust)
- **Challenge the team:**
  - Match v2 puts ten symbols on each thread, by count. What would you measure to place symbols on threads instead? How would you move a symbol from one thread to another without breaking the order of its inputs?
  - Tvara's halt is now a sequenced input. List every other way your own system's state can change. How many of them go through the sequenced main entry?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- Martin Fowler, "The LMAX Architecture" (single-threaded business logic processor, event sourcing, journaling before processing, the 2011 benchmark): https://martinfowler.com/articles/lmax.html
- LMAX, "Disruptor: High performance alternative to bounded queues" (the single-writer principle): https://lmax-exchange.github.io/disruptor/disruptor.html
- CME Group, Supported Matching Algorithms (FIFO: price and time as the only criteria): https://cmegroupclientsite.atlassian.net/wiki/spaces/EPICSANDBOX/pages/457218479/Supported+Matching+Algorithms
- Aeron, Cluster Tutorial (deterministic application logic and its common pitfalls): https://github.com/real-logic/aeron/wiki/Cluster-Tutorial
- PostgreSQL documentation, Transaction Isolation (READ COMMITTED behaviour for concurrent updates): https://www.postgresql.org/docs/current/transaction-iso.html
- Red Hat, "MiFID II RTS 25 and time synchronisation" (expected NTP and PTP accuracy bounds): https://www.redhat.com/es/blog/mifid-ii-rts-25-and-time-synchronisation-red-hat-enterprise-linux-and-red-hat-virtualization
