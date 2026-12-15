---
title: Tvara Exchange · Ch 1 · The double fill
track: The Scale Chronicles
date: 2026-12-15
summary: A news spike on one small-cap stock sends seven order messages a second into Tvara Exchange's seven-week-old matcher, two threads fill the same resting sell order twice, 11,400 shares that nobody owned are sold, and the team learns that someone, not something, must decide the order of events.
---

## In short

Tvara Exchange is a seven-week-old stock venue in Mumbai with 3,200 accounts and 40 small-cap stocks. Its matcher fills each order inside a database transaction, on one of eight threads. At 11:02 one Tuesday, news sends KESARAGRO's order flow up thirty-fold. Two buys arrive 3 milliseconds apart on different threads, and both read the same resting sell order of 500 shares before either writes. Both fill it in full, so the seller has sold 1,000 shares while owning 500. By the halt, 23 resting orders are over-filled by 11,400 shares, and the buy-in costs ₹2,16,600 (about ₹2.17 lakh). The fix stops threads, locks and clocks from deciding arrival order. A single sequencer numbers every input, journals it, and hands it to one matching thread per group of symbols. The database becomes a record written after matching, not the place where matching happens.

| Scale card | |
|---|---|
| Accounts | 3,200 registered (1,450 funded); 900 daily active |
| Peak API | 42 requests per second: 28 quote polls, 7 order messages, 7 other |
| Data | PostgreSQL 14, 6 GB; `orders` 1.1M rows, `fills` 640K rows |
| Latency target | order acknowledgement p95 under 300 ms |
| Monthly cost | $2,400 (illustrative) |

**You'll learn:**

- why a lost update in a matching engine is a double fill, and how an absolute write under READ COMMITTED creates one;
- why row locks stop the double fill but don't make the queue fair;
- how a sequencer, a journal and one thread per book give fairness and replay by construction;
- why timestamps can never decide arrival order, even with good clocks;
- how to predict a race's rate from arrival rate and window;
- what "zero slippage" really promises.

> **Related tracks:** [How a limit order book works](#fin-matching-engine/h-how-a-limit-order-book-works) walks through bids, asks and price-time priority. [Isolation levels and the anomalies they allow](#db-concurrency/h-isolation-levels-and-the-anomalies-they-allow) explains the lost update in general. [Clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust) covers why time is a poor referee.

## Meet the cast

| Name | Role | Defining trait |
|---|---|---|
| **Shankar Agarwal** | CEO and co-founder, ex-floor trader | Loud, warm, impatient. Rings a brass bell from the old trading floor for good news. *"On the floor we'd have shouted it out by now."* |
| **Sahana Sundaram** | CTO and co-founder | Built the MVP. Calm, owns her shortcuts. Her whiteboard question becomes the season's theme: *"Who decides the order?"* |
| **Hari Iyengar** | Staff Engineer, ex-low-latency trading | Joined three weeks ago. Dry, precise. *"Latency is a distribution, not a number."* Times his chai breaks in microseconds. |
| **Kumud Patil** | Junior Developer | Asks "why?" until it gets uncomfortable, and is usually right. Keeps a paper notebook, the **Why Book**, which is fourteen pages in. |
| **Naveen Naidu** | On-call SRE | Deadpan. *"Timestamps or it didn't happen."* His pager is "the brick". Whenever someone suspects the clocks: "It's never the clocks." |
| **Nirmala Chawla** | Chief Compliance Officer | Precise, unhurried, and armed with a red pen. *"If I can't explain it to the regulator in one paragraph, we can't ship it."* |
| **Bhavesh Mehta** | Head of Dhara Liquidity, a market-making firm | Arrives at the end of this chapter. Charming and ruthless about microseconds. *"Your p99 is my spread."* |

## 1 · The scene and the scale numbers

**Year 1, Month 2. Tuesday, 11:02 IST. A co-working space in Bandra-Kurla Complex, Mumbai.**

A muted business channel; beside it, Tvara's only dashboard. The brass bell sits on Shankar's desk, polished and unrung. Tvara has been live seven weeks, lists 40 small-cap stocks from 09:15 to 15:30, and matches 9,000 orders on a good day.

Hari, three weeks into the job, has a printout of `MatchService.java` and a pencil. He has circled one line twice and hasn't said why.

At 11:02:00 the ticker changes colour. **Kesar Agro wins a large state procurement order for cold-storage units.** KESARAGRO is a quiet small-cap that usually sees one order every five seconds. Thirty seconds later, the order-rate graph goes vertical.

"Huh," says Naveen, which for Naveen is a siren.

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

One number matters most: **7 order messages a second**. The matcher has eight threads and a match transaction takes about 35 ms, so by Little's law it can handle 8 ÷ 0.035 = 228 orders a second. Capacity is not today's problem. The whole venue's traffic, 0.4 Mbit/s, would fit through home broadband.

The business goal: survive the first big news day cleanly. Shankar has spent a month courting a market-making firm, Dhara Liquidity. A fair book on a busy day could bring them in.

## 2 · The architecture before it breaks

Sahana built the MVP in eleven weeks. It's a sensible design for one order a second, and exactly what you'd expect from someone who spent six years building brokers' order-management systems.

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

**The hot path for one order, step by step:**

1. The app sends `POST /orders`: symbol, side, limit, quantity and time in force, about 600 bytes.
2. `tvara-core` validates tick size (₹0.05, stored as 5 paise), lot size and trading hours.
3. **Risk check:** `SELECT … FROM accounts WHERE id = ? FOR UPDATE`, check buying power or holdings, reserve, update. This lock is on the *customer's own* account row.
4. Insert the order with `created_at = Instant.now()`, stamped by whichever VM handled it.
5. Hand it to a `ThreadPoolTaskExecutor` of eight threads, `match-exec-1` to `match-exec-8`.
6. `MatchService.match()` opens one transaction at PostgreSQL's default isolation, READ COMMITTED, and reads the crossing resting orders by price, then `created_at`.
7. For each, insert a fill and save the resting order's new `filled_qty`. Commit, and acknowledge.

The heart of it, on the morning of the incident:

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

There are row locks here, on the customer's account and on the new order row. There is **no lock on the resting order**. Two transactions can both read S-88123 with `filled_qty = 0`, both compute 500, and both write `filled_qty = 500`. Each inserts a fill.

And quieter: priority within a price comes from `created_at`, stamped by two application servers' clocks. Two clocks are refereeing who was first.

> **Watch out!** A matching engine has one job that a database transaction can't do for you: decide a single, fair order in which orders meet the book. If that order is decided by whichever thread wins a race, the engine is not price-time priority. It is price-luck priority.

## 3 · The mistake and the war room

### The mistake

Sahana wrote the matcher in week two of the build, modelled on the order-management code she knew: one transaction per order, a thread pool for throughput, row locks for safety. At one order a second it was perfect. Every unit test sent one order at a time, and every test passed, because a race needs two.

Nobody had listed which rows the matcher reads and writes, so nobody noticed that the rows it writes most, the resting orders, were the ones it never locked. The system allowed it. PostgreSQL behaved exactly as documented: under READ COMMITTED, the second `UPDATE` waits for the first to commit, re-checks its own `WHERE id = ?`, finds it still matches, and writes a value computed from a stale read.

The first one, reconstructed from the database log:

- Resting sell **S-88123**: 500 KESARAGRO at ₹212.00, posted at 10:58 by account 10442.
- Buy **B-90411**: 500 at ₹212.50, arrives at 11:02:40.109 on VM-1, handed to `match-exec-3`.
- Buy **B-90412**: 500 at ₹212.40, arrives at 11:02:40.112 on VM-1, handed to `match-exec-6`.

Three milliseconds apart. Both read S-88123 with nothing filled. Both fill 500 at ₹212.00. Account 10442 has now sold 1,000 shares of a stock it held 500 of.

One thing went *right*: both buyers filled at ₹212.00, below their limits. The bug didn't break the price promise. It broke something more basic, **conservation**: shares came out of nowhere.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 11:02:00 | News alert on KESARAGRO. Its order rate goes from 0.2 a second to 6 a second. |
| 11:02:40 | First double fill, on S-88123. Nobody notices. |
| 11:04:30 | Database CPU 78%. Top query: the quote endpoint's top-of-book aggregation. |
| 11:06:15 | Order acknowledgement p99 1.1 s. Spinner complaints arrive in the support chat. |
| 11:09:30 | A seller emails: "I sold 500. Your app says I sold 1,000 and I'm short 500. Explain." |
| 11:10:05 | Nirmala forwards it to Sahana with one line: "How many more?" |
| 11:11:20 | **Alert** from the hourly position check: `PositionNegative: account 10442 KESARAGRO -500`. Paged to Naveen. |
| 11:12:00 | Kumud's reconciliation query: 9 orders where fills exceed quantity. |
| 11:13:45 | Shankar walks in: "Are we selling shares that don't exist?" |
| 11:14:10 | Second alert: `PositionNegative` count 6. Order ack p99 2.4 s. |
| 11:16:30 | Someone suggests clock skew between the two VMs. Hari: "Check chrony, but I don't think time can create shares." |
| 11:19:00 | KESARAGRO halted by feature flag. Total so far: 23 double fills, 11,400 excess shares. |
| 11:31:00 | Hotfix 1: the match executor is set to one thread. |
| 12:10:00 | Hotfix 2: resting rows locked, conditional relative update. |
| 13:45:00 | KESARAGRO resumes. |
| 15:30:00 | Close at ₹231.00. Buy-in of 11,400 shares complete. Loss ₹2,16,600 (about ₹2.17 lakh). |

### The war room

```plaintext
#inc-kesaragro (created 11:12 by naveen.naidu)

[PagerDuty] TRIGGERED  #7  tvara-positions
  PositionNegative   account=10442  symbol=KESARAGRO  position=-500
  source: hourly position check (cron, 11:11)
  since: 11:11:20     assigned: naveen.naidu
  runbook: none

naveen.naidu      11:12  Incident open, I'm IC. Account 10442 is short 500 KESARAGRO. We don't
                         allow shorting. Either the check is wrong or the shares are.
kumud.patil       11:12  ran: orders where SUM(fills) > qty. 9 rows. all KESARAGRO. all resting sells.
sahana.s          11:13  The check is right. The fills are real rows. Both buyers got 500 each.
shankar.agarwal   11:13  Are we selling shares that don't exist?
naveen.naidu      11:13  Yes. Currently at a rate of about one every 40 seconds.
shankar.agarwal   11:14  On the floor we'd have shouted it out by now. Just stop KESARAGRO.
sahana.s          11:14  There's no per-symbol halt. There's a feature flag for the whole order API.
naveen.naidu      11:14  Second page. PositionNegative count 6.
nirmala.chawla    11:15  I need three numbers before 12:00: how many orders, how many shares,
                         how many customers. And I need to know if it's still happening.
hari.iyengar      11:15  It's still happening. Ten-line symbol flag in the controller? Sahana?
sahana.s          11:15  Do it. I'll review on your screen.
kumud.patil       11:16  someone in support says it could be clock skew between VM-1 and VM-2?
                         priority is by created_at and the VMs stamp it
naveen.naidu      11:16  It's never the clocks.
hari.iyengar      11:16  Check chrony anyway. But I don't think time can create shares.
naveen.naidu      11:18  chrony on VM-2: +3.8 ms, single upstream. Noted. Not closing it yet.
hari.iyengar      11:19  Symbol flag deployed. KESARAGRO rejects new orders. Book is frozen.
kumud.patil       11:20  final count from the query: 23 orders, 11,400 excess shares, 23 sellers.
naveen.naidu      11:20  Congratulations, we've invented a stock split. Shareholders weren't
                         consulted.
shankar.agarwal   11:21  Not funny. (It's a bit funny.) What do I tell the seller who emailed?
nirmala.chawla    11:21  Nothing yet. I'll write to all 23 once we've decided about the buyers.
sahana.s          11:24  It's the matcher. Two threads read the same resting order and both wrote
                         filled_qty=500. I wrote it in week two. I'll own the fix.
hari.iyengar      11:24  The system let it happen. Let's prove it properly before we change code.
```

The brass bell on Shankar's desk stayed where it was.

## 4 · Live debugging

**11:25. Hari takes the big screen.** "We prove the mechanism before we change anything. Every hypothesis gets a number."

### Step 1 · Reconciliation: how big is it?

Kumud's query compares each resting order's quantity with the sum of its fills.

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

Twenty-three resting sells, all KESARAGRO, 11,400 shares beyond their quantity. No buy order was over-filled. Hold that asymmetry; it matters in Step 4.

### Step 2 · Overlapping transactions in the database log

Sahana had set `log_statement = 'all'` in week one; at 9,000 orders a day it costs nothing. The prefix shows each backend's virtual transaction ID and, once it writes, its real one.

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

Transactions 4418823 and 4418826 each read S-88123 before either wrote it. Read at .112, write at .124: a **12 ms race window**. The second `UPDATE` did wait for the first's row lock, then re-checked `WHERE id = 88123`, found it still true, and applied `filled_qty = 500`. The database stopped two writes interleaving. It couldn't stop a write whose *value* came from an old read. That's the textbook lost update; Hari puts the [isolation-levels page](#db-concurrency/h-isolation-levels-and-the-anomalies-they-allow) up for ten seconds and moves on.

> **Wait, why this?** *"Why not just add `SELECT … FOR UPDATE` on the resting orders and keep eight threads? That's the standard fix for a lost update."* — Kumud
>
> **Reasoning and trade-offs:**
> - **It does stop the double fill.** The second transaction waits, reads the fresh `filled_qty`, and finds nothing left. That's why it's in Phase A.
> - **It doesn't make the queue fair.** Two buys still race to the lock, so arrival order becomes *lock-acquisition order*, decided by the OS scheduler. A buy that arrived 3 ms earlier can lose. The [determinism section](#fin-matching-engine/h-determinism-why-one-thread-beats-many) explains why one thread beats many here.
> - **Lock waits and deadlocks.** Every KESARAGRO buy wants the same best-offer row, so threads queue on it while the other 39 stocks wait for threads. Orders sweeping overlapping resting orders can lock them in different orders and deadlock.
> - **Nothing is replayable.** Fills depend on thread scheduling, so you can't re-run the day and prove the queue was fair.
> - **When the alternative wins:** a low-volume internal crossing book, a few trades a day, no fairness promised, and a database as the only thing the team can operate. There, row locks plus conditional updates are honest and enough.

### Step 3 · What the threads were doing

Naveen's thread dump from VM-1 at 11:14:

```plaintext
$ jstack 2231 | grep -A3 'match-exec'
"match-exec-1" RUNNABLE   at ...OrderRepository.findCrossing(OrderRepository.java:88)
"match-exec-4" RUNNABLE   at ...MatchService.match(MatchService.java:47)
"match-exec-6" WAITING    at ...OrderRepository.save(OrderRepository.java:112)
...
summary: 8 of 8 in MatchService.match; 3 waiting in save() on a row lock held by another
         match-exec thread (resting order 88301); none locked a resting order before reading it
```

Three threads wait at `save()`, *after* reading, for a lock another thread holds on the same resting order. That's the lost update caught in the act.

### Step 4 · The arithmetic of the race

If the race is real, its rate should follow from arrival rate and window size.

- KESARAGRO received 4 buy orders a second for 14 minutes (840 seconds). In a news spike, buyers take and sellers make: about 40% of buys crossed the book on arrival, and only about 5% of sells did. That explains the asymmetry in Step 1: crossing sells were too rare to race.
- So crossing buys arrived at 4 × 0.40 = **1.6 a second**, and there were 4 × 840 × 0.40 = **1,344** of them.
- The race window is 12 ms. The chance that another crossing buy arrives within 12 ms of a given one is 1 − e^(−1.6 × 0.012) = 1 − e^(−0.0192) ≈ **1.9%**. (Arrivals are close enough to random that a Poisson model is fair here.)
- Expected races: 1,344 × 0.019 ≈ **25.6**.
- In a thin small-cap book the best offer is usually one order, so about 90% of races hit the same resting order without enough left for both: 25.6 × 0.9 ≈ **23**.

Twenty-three predicted, twenty-three found. (Each race needs two threads, and a pool guarantees it: while `match-exec-3` holds its transaction open, the next order goes to an idle, different thread.)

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

Sahana puts `MatchService.java` up; Hari lays beside it his printout, with `repo.save(rest)` circled twice. "Three lines," she says. "Read without a lock, add in Java, write an absolute value. It's an inventory oversell. I just didn't think of a resting order as inventory."

"It *is* inventory," Hari says. "It's the seller's shares."

Kumud writes that down. Page 14 of the Why Book: *"A resting order is inventory. Who is allowed to decrement it?"*

### Red herring: clock skew

Support's suggestion was reasonable: priority came from `created_at`, stamped by two clocks. Naveen checked, because checking is cheaper than arguing.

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

VM-2 was **3.8 ms fast**, syncing to one upstream every 17 minutes. Sloppy: two orders within 3.8 ms on different VMs could be ranked wrongly. But did it explain anything?

1. **17 of the 23 double fills were between two threads on the same VM**, reading the same clock. Skew can't explain those.
2. **Skew reorders; it can't create.** A clock error can make B-90412 look earlier than B-90411. It can't make 500 shares fill twice. Step 1 is a conservation failure, not an ordering one.
3. **The 6 cross-VM races had gaps of 5–9 ms**, larger than the skew, and their `created_at` order matched the load balancer's arrival log.

**Ruled out.** Naveen fixed chrony anyway: three upstreams, faster polling. Hari added a line to the post-mortem that will matter all season: even good NTP is accurate to tens of microseconds, and PTP with hardware timestamping to a few (Red Hat's published expected bounds). Timestamps are for reports and regulators. **They can never referee who was first.**

"It's never the clocks," Naveen said, closing the ticket. It wasn't.

### The root cause

At 12:40 Sahana wrote it on the whiteboard: **"Two match threads could read the same resting order without a lock and both write an absolute `filled_qty`."** Hari added: **"Arrival order was decided by thread scheduling and two clocks, not by the venue."**

| Cause | Double fills | Share |
|---|---|---|
| Two threads on the same VM, unlocked read and absolute write | 17 | 74% |
| Two threads on different VMs, same mechanism | 6 | 26% |
| Clock skew | 0 | 0% |
| **Total** | **23** | **100%** |

The cost: Tvara honoured every buyer's fill (the buyers did nothing wrong, and filled at or better than their limits), reversed the excess sells on the 23 sellers' accounts, and bought 11,400 shares at the close, ₹231.00, to deliver. The excess sells averaged ₹212.00, so the loss was 11,400 × ₹19.00 = **₹2,16,600, about ₹2.17 lakh**.

The 2.4 s p99 wasn't the matcher, by the way. The database was at 78% CPU, mostly from 28 quote polls a second running a top-of-book aggregation over `orders`, and the order path queued behind them for pooled connections. That's a real problem. It gets its own chapter.

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 11:19 | Halt KESARAGRO with a per-symbol flag in the order controller | Customers locked out of the day's busiest stock; 140 complaints |
| 11:31 | Match executor set to **one** thread | Capacity drops to 1 ÷ 0.035 = 28.6 orders a second for **all** symbols; one slow symbol now blocks the other 39 |
| 12:10 | Lock resting rows in `id` order; conditional relative update with a row-count check | Deadlock risk if anyone locks in another order; still not fair or replayable |
| 13:00 | Reconciliation job every minute (the Step 1 query), paging on any row | Detects over-fills; doesn't prevent them |
| 13:45 | KESARAGRO resumes, single-threaded matcher | Ack p99 back to 700 ms, because quote polls still crowd the database |
| 14:30 | Buy-in of 11,400 shares; letters to sellers and buyers; regulator notified (Nirmala) | ₹2.17 lakh loss; a regulator's file with Tvara's name on it |
| 15:00 | chrony fixed on both VMs: three upstreams, `maxpoll 6` | None, but it wasn't the bug |

The 12:10 hotfix. It's small, correct, and still not the answer.

```sql
-- 1. Lock the crossing resting orders, always in id order (avoids deadlocks)
SELECT id, qty, filled_qty, price_paise FROM orders
 WHERE id = ANY(:crossing_ids) ORDER BY id FOR UPDATE;

-- 2. Relative, conditional fill; the Java caller throws if the row count isn't 1
UPDATE orders SET filled_qty = filled_qty + :q
 WHERE id = :id AND filled_qty + :q <= qty;   -- 1 row: filled; 0 rows: someone got there first
```

Two deliberately redundant defences. The lock makes the second transaction wait and read fresh values. The conditional `UPDATE` would block an over-fill even if a future change forgot the lock, because PostgreSQL re-evaluates `filled_qty + :q <= qty` against the newest row version: the same READ COMMITTED rule that hurt this morning, now working for you. The minute-by-minute reconciliation job is a smoke alarm, not a sprinkler.

### Phase B · The permanent fix

Hari asked for two weeks and a whiteboard. At the top of it Sahana wrote the question she'd been asking herself since 11:24: **"Who decides the order?"** Under it the team listed the MVP's answers: the thread scheduler, PostgreSQL's lock manager, two VM clocks and an ORM. Four referees, none appointed.

**Design goals for Match v2:**

1. **One decision point for arrival order.** Every input gets a number, and that number is the only definition of "first".
2. **No double fill by construction.** Not prevented by a lock someone remembered, but impossible, because one thread owns each book.
3. **Replayable.** Same inputs in the same order give byte-identical outputs.
4. **Simple enough for seven engineers.** One host, local disks, plain Java.

**1. `tvara-seq`, the sequencer.** A single-threaded process that receives inputs from `tvara-core`, assigns each a `seq` (a 64-bit counter), stamps `ts_ns` from its own clock, appends the record to the journal, and only then hands it to the matcher. `ts_ns` is the only clock the matcher sees, and only for reporting. Group commit: one `fsync` every 1 ms or 256 records, whichever comes first; an input reaches the matcher only once its batch is durable.

**2. The journal record: 64 bytes, fixed size.**

| Offset | Field | Type | Notes |
|---|---|---|---|
| 0 | `seq` | u64 | the venue's definition of "first" |
| 8 | `ts_ns` | u64 | sequencer clock; reporting only |
| 16 | `type` | u8 | NEW, CANCEL, REPLACE, HALT, RESUME, CONFIG |
| 17 | `side` | u8 | BUY or SELL |
| 18 | `tif` | u8 | DAY, IOC, GTC |
| 19 | pad | u8 | |
| 20 | `symbol_id` | u16 | 40 symbols today |
| 22 | pad | 2 bytes | keeps the u64 fields aligned |
| 24 | `account_id` | u64 | |
| 32 | `order_id` | u64 | |
| 40 | `price_paise` | i64 | ₹212.00 is 21200; never floating point |
| 48 | `qty` | i64 | |
| 56 | `crc32` | u32 | detects a torn write at the tail after a crash |
| 60 | reserved | u32 | room for one more field before the format must change |

HALT, RESUME and CONFIG are input types from day one. The 11:19 halt was a flag the matcher never saw; in Match v2 a halt is sequenced, so a replay halts at the same place. Hold onto that rule. It will be tested, hard, at the end of this season.

**3. `tvara-match`, the engine.** Four shards of ten symbols, one thread per shard, on the sequencer's host. Each thread owns its books outright. A book is a `TreeMap<Long, ArrayDeque<Order>>` per side, keyed by price in paise; within a level, priority is `seq` order. That's price-time priority as CME documents it for its FIFO algorithm: price and time are the only criteria.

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

The line marked "limit never crossed" is the first half of the promise Shankar will soon put on television: **no fill is ever worse than the order's limit**. The loop stops at the first level beyond the limit, and fills at the *resting* price, so crossing a cheaper offer gets you the cheaper price. The second half, **no fill from a stale book**, is now true by construction: one copy of each book, one thread changing it.

Trade IDs are `seq × 16 + n`: unique, deterministic, identical on replay. The book uses objects, boxing and a `TreeMap`. Hari signed it off with a note: *"Fine at 50 orders a second. We'll optimise when it matters."* Remember that sentence.

**4. Outputs and `tvara-post`.** The engine emits ACK, FILL, CANCELLED and REJECT events into an output journal. `tvara-post` reads them and writes PostgreSQL, idempotently:

```sql
INSERT INTO fills (trade_id, seq, symbol_id, buy_order_id, sell_order_id, qty, price_paise, ts_ns)
VALUES (:trade_id, :seq, :symbol_id, :buy_order_id, :sell_order_id, :qty, :price, :ts_ns)
ON CONFLICT (trade_id) DO NOTHING;

UPDATE orders SET filled_qty = :filled_after, status = :status, last_seq = :seq
 WHERE id = :order_id AND last_seq < :seq;        -- older events can't overwrite newer ones
```

PostgreSQL becomes a **projection**: a queryable copy of what the engine decided, for statements, support and the position check. If `tvara-post` crashes, it restarts from its last committed `seq`; duplicates hit `ON CONFLICT DO NOTHING`. The database is no longer where matching happens, so it can't be where matching goes wrong.

> **Wait, why this?** *"One thread? We just had eight, and they were slow. Now you want fewer?"* — Shankar
>
> **Reasoning and trade-offs:**
> - **The eight threads weren't slow because of matching.** The 35 ms was database round trips and lock waits. Comparing prices and decrementing quantities is microseconds of work.
> - **One thread with no I/O on the hot path is fast.** LMAX described its single business-logic thread handling about 6 million orders a second in a 2011 benchmark: a historical figure, not a promise, but the order of magnitude is the point. Tvara's own rehearsal measured 40 µs at p99, about 25,000 orders a second per thread even at the tail.
> - **Scale by sharding books, never by sharing one.** Four shards today, more cores later; each book keeps exactly one writer.
> - **The cost:** one hot symbol can saturate its shard, and a stuck thread stops every symbol on it. Both come back later this season.
> - **When the alternative wins:** when per-request work is heavy and independent, like pricing a thousand separate quotes. Matching against one shared book is neither.

**The nightly replay.** At 16:00 a job feeds the day's input journal into a fresh engine and compares SHA-256 hashes of the outputs.

```bash
# replay-check.sh DAY: any mismatch pages a Sev-1
tvara-match --replay /journal/in/$DAY.jnl --out /tmp/replay-$DAY.out --shards 4
A=$(sha256sum /journal/out/$DAY.out | cut -d' ' -f1)
B=$(sha256sum /tmp/replay-$DAY.out | cut -d' ' -f1)
[[ "$A" == "$B" ]] || page --sev 1 "replay mismatch $DAY prod=$A replay=$B"
```

Replay proves the engine is *deterministic*, not *correct*. Determinism is what lets you prove fairness: re-run the book to an exact `seq` and show the customer the queue. Aeron's cluster tutorial lists the usual ways to break it: reading timestamps, random numbers, config files, or iterating a `HashMap` inside the logic. Kumud adds invariant checks to the job on her own initiative: no over-fill, no fill worse than the aggressor's limit, no fill on a halted symbol.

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

The two buys from 11:02:40, as Match v2 would have handled them:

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

The first in `seq` order takes S-88123; the second finds its limit below the next offer and rests. Nobody is short, and the journal can show anyone why.

**Rehearsal, two weeks later.** Replaying the incident day's 21,400 orders into Match v2: **0 over-fills, 0 priority inversions**, identical hashes on three runs. A synthetic 2,000 orders a second on KESARAGRO for 30 minutes: API acknowledgement **p50 1.8 ms, p99 6 ms** (HTTP and `fsync` included), matcher **p99 40 µs**. The bill stays about $2,400 a month (illustrative): the NVMe host replaces a staging VM.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why a sequence number instead of the timestamp? We already have `created_at`.

*Asked by Kumud.*

**Reasoning and trade-offs:** A timestamp answers "what time did this clock think it was?" A sequence number answers "in what order did the venue accept these?", which is what priority needs. Clocks drift (VM-2 by 3.8 ms; good NTP by tens of microseconds), two machines never agree exactly, and two orders can share a nanosecond. One writer's counter is a total order with no ties, and gap-checkable: 1834001 then 1834003 means something is missing. The cost is a single point every input must pass, so it must be fast and journal before it hands anything on. Timestamps win for what they're for: trade reports, regulatory records and latency measurement. They just never decide who was first.

### Q2. Why write the journal before matching? Isn't it faster to match first and log afterwards?

*Asked by Nirmala.*

**Reasoning and trade-offs:** Match first and crash before logging, and the venue has told someone "you're filled" with no durable record of why. You can't rebuild the book or prove the fill. Journal-first means every acknowledged fill traces back to a durable input; LMAX described the same order, journaling and replicating inputs before the business logic sees them. The cost is up to 1 ms waiting for the batch's `fsync`, most of the 1.8 ms p50, and Nirmala calls it cheap. Match-first wins only where losing the last few inputs after a crash doesn't matter: simulations and test environments.

### Q3. Why build a matching engine at all? Why not buy a commercial one?

*Asked by Shankar.*

**Reasoning and trade-offs:** Buying is a serious option: an engine already through certification and other venues' bad days, and a vendor to call. The costs are a licence fee, slower changes (every new order type is a vendor roadmap item), and you still build sequencing, journals, replay, risk, market data and post-trade around it. Tvara builds because the engine *is* its product, and it has Hari. Buying wins when time to market and certification matter more than control, which for many venues they do.

### Q4. If PostgreSQL caused the problem, why keep it at all?

*Asked by Sahana, who chose it and wanted the case against it.*

**Reasoning and trade-offs:** PostgreSQL did exactly what its documentation says. The mistake was asking it to be the matcher, a job that needs one writer per book and microseconds per decision. As a projection it's ideal: statements, history, the position check and the regulator's reports need SQL and indexes, not the hot path. The engine decides; `tvara-post` records; PostgreSQL answers questions. A purpose-built history store wins much later, when query volume or retention outgrows one database. As the matcher, the database never wins.

## 7 · The cliffhanger

**Seven weeks later. A Monday, 16:10.**

Match v2 has run 22 trading days. Every replay has matched; the reconciliation job has paged zero times. To Nirmala's mild surprise, 19 of the 23 sellers wrote back to thank her for the explanation.

Kumud is reading the one dashboard nobody looks at.

```plaintext
QUOTES API · 7-day view
  quote polls:        28 RPS (Tue) → 41 RPS (Mon)   +46%
  db cpu (primary):   61%   top query: top-of-book aggregation (GROUP BY price)
  quotes p95:         410 ms   (target 300 ms)
  sessions polling every 10 s:  260 → 390
```

Quote polls are up 46% in a week, and every poll is a `GROUP BY price` over `orders`. Matching left the database five weeks ago; quote polling never did. Page 15 of the Why Book: *"Why do we ask the database for prices the engine already knows?"*

Then the bell rings.

Nobody in the office has heard it before. Shankar is holding the brass bell over his head like a trophy.

"Dhara Liquidity," he announces. "**Bhavesh Mehta** signed this morning. From next month they make markets in all forty symbols. Two-sided quotes, all day, tight spreads." He rings it again. "And the cricket-season campaign is booked. Television. Ten cities. I have the slogan."

He turns his laptop around. White text on saffron: **"Your price. Not a paisa worse."**

Hari reads it twice. "Half of the zero-slippage promise. No fill worse than your limit. The other half, no fill from a stale book, we keep inside the engine. Whether the customer's *screen* is stale is a different problem."

Nirmala, who has been listening from the doorway, uncaps her red pen. "We'll need to define 'worse'," she says, "in one paragraph, before the first advert airs."

Kumud looks at the quotes panel again. A market maker quoting forty symbols. Television in ten cities. Every new customer will poll every ten seconds, and every poll is a query. She turns to a fresh page.

**→ Next: [Chapter 2 · The Slow Reader](#sc-s4-c2)**

## The maths, step by step

**1. Where the 42 requests a second came from.**

- Quote polls: 260 sessions ÷ 10 s = 26 RPS, plus 2 from order screens: **28 RPS**.
- Order messages **7** (6 on KESARAGRO, about 1 elsewhere); portfolio and other **7**.
- Total 28 + 7 + 7 = **42 RPS**. Reads 35, writes 7: **5 : 1**.

**2. Bandwidth.**

Quotes 28 × 1.2 KB = 33.6 KB/s; orders 7 × (600 B + 400 B) = 7.0 KB/s; other 7 × 1.5 KB = 10.5 KB/s. Total **51.1 KB/s**, × 8 = 408.8 kbit/s, **about 0.4 Mbit/s**.

**3. Capacity of the old matcher (Little's law: busy workers = arrival rate × time held).** 8 ÷ 0.035 = **228.6 orders a second**. At 7 a second, 7 × 0.035 = 0.245 threads busy, about **3%** of eight.

**4. How often the race should fire.**

- KESARAGRO buys: 4 a second for 840 s; 40% crossing. Crossing buys: 4 × 0.40 = 1.6 a second; 4 × 840 × 0.40 = **1,344** in total.
- Race window (read to write): 12 ms, from the database log.
- Probability that another crossing buy arrives within the window: 1 − e^(−1.6 × 0.012) = 1 − e^(−0.0192). Since e^(−0.0192) ≈ 0.98098, that's **0.0190, or 1.9%**.
- Expected races: 1,344 × 0.0190 = **25.6**.
- Races that hit one resting order with too little left for both: 25.6 × 0.9 = **23.0**. Observed: **23**.
- Average excess per over-filled order: 11,400 ÷ 23 = **about 496 shares**.

**5. The loss.**

- Excess sells: 11,400 shares, averaging ₹212.00.
- Buy-in at the close: ₹231.00. Difference: ₹231.00 − ₹212.00 = ₹19.00 a share.
- Loss: 11,400 × ₹19.00 = **₹2,16,600**, about ₹2.17 lakh. Check: 10,000 × 19 = 1,90,000; 1,400 × 19 = 26,600; total 2,16,600.

**6. Phase A's single thread.** 1 ÷ 0.035 = **28.6 orders a second** for all 40 symbols; at 7 a second, **24.5% busy**.

**7. Match v2's thread.** At 40 µs per match, 1 ÷ 0.000040 = **25,000 a second**; at 2,000 a second, 2,000 × 40 µs = 0.08 s per second, **8% busy at worst**.

**8. Journal sizing.**

- Incident day: 21,400 × 64 B = **1.37 MB**. A normal day: 9,000 × 64 B = 576 KB.
- Rehearsal rate: 2,000 × 64 B = **128 KB/s**. Over a 6.25-hour session (22,500 s) that's 128,000 × 22,500 = **2.88 GB**.
- Group commit at 1 ms: at most **1,000 fsyncs a second**. At 2,000 orders a second that's about 2 records per fsync, so the 1 ms timer always fires before the 256-record limit. The record limit only matters above 256,000 orders a second.

**9. Cost per account.** $2,400 ÷ 3,200 accounts = **$0.75 per account per month** (illustrative). Watch this number fall through the season.

## In plain English

Think of a railway reservation counter before computers. Two clerks share one paper chart. A passenger asks clerk one for a lower berth; she sees berth 42 free. Three seconds later clerk two, asked the same, also sees berth 42 free. Both write a name in the box. Two tickets, one berth. Nobody was careless; the counter allowed it.

More clerks make it worse. Making each clerk grab and hold the chart (a lock) stops double bookings, but the clerks jostle, and the passenger who arrived first isn't always served first.

Match v2 is a token machine and one clerk per train. Every passenger takes a numbered token; each chart belongs to one clerk, who serves tokens in order; the token roll is kept, so anyone can replay the day and check who got berth 42.

**Where the analogy breaks:** one human clerk per train would be a terrible bottleneck. A thread with no disk or network on its hot path matches in microseconds, so one thread per group of books is fast. And a token machine can jam and stop everything; Tvara's sequencer can too, which is why later chapters replicate it.

## Edge cases and exceptions

- **The sequencer is a single point of failure.** If `tvara-seq` or its host dies, its shards stop until a restart replays the journal. There's no standby yet, and getting failover wrong is a whole chapter later.
- **Group commit adds up to 1 ms.** Invisible to retail; a complaint waiting to happen for a market maker.
- **One hot symbol can saturate a shard.** Ten symbols share a thread, placed by count, not by cost.
- **The object-heavy book allocates per order.** At 50 orders a second, nothing. At tens of thousands, the garbage collector gets a vote.
- **Risk still lives in PostgreSQL.** Each order locks the customer's account row: fine at a few orders a minute per account, not at hundreds a second from one market maker.
- **Determinism breaks quietly.** A wall-clock read, a `HashMap` iteration or a config file read inside the matcher makes replay diverge, and the hash check only catches it the next day.
- **Replay proves consistency, not correctness.** A wrong matching rule replays perfectly; that's why invariant checks run alongside the hash.
- **The projection lags.** Statements read PostgreSQL a few milliseconds behind the engine. Anything exact at decision time must ask the engine.

## How to use this in an interview

"Design a stock exchange" and "design a matching engine" both start here. Interviewers check whether you know matching is a single-writer problem before you reach for databases or locks.

**Things to say:**

1. "A sequencer gives every order, cancel and control message a number, and that number defines priority. Timestamps are for reporting."
2. "Each book has exactly one writer, a thread with the book in memory. I scale by sharding symbols, never by sharing a book."
3. "Inputs are journaled before matching, so the day can be replayed. That's how I'd prove fairness to a customer or regulator."
4. "The database is a projection of the engine's outputs, idempotent on trade ID, for statements and support."
5. "Zero slippage means no fill worse than the limit, and no fill against anything but the true book at that sequence number."

| Red flag | Strong answer |
|---|---|
| "Use a distributed lock per order" or "Redis lock on the resting order" | One thread owns the book; there's nothing to lock because nothing else can touch it |
| "Order by timestamp" | A sequencer's counter is the order; clocks drift and tie, so timestamps are only for reporting |
| "Scale matching by adding threads or pods behind a load balancer" | Shard by symbol; a single book can't be shared without a sequencer, which is one thread again |

**Bar-raiser follow-up:** *"Your sequencer is a single point of failure. How do you make it highly available without breaking the total order?"*

**Answer:** Replicate every journal record to a standby before the matcher sees it, and acknowledge only once the standby has it durably. The standby runs the same deterministic engine on the same inputs, so it can take over with no rebuild. The hard part is deciding who leads. A heartbeat and timeout alone are dangerous: a primary that pauses for two seconds can wake up and keep sequencing after the standby took over. You need a term number that rises with each leadership change, carried on every message so downstream rejects a stale leader, and ideally a majority quorum to commit. Then test it by pausing the leader on purpose. That's where this season is heading.

## Mini-challenges

> **Mini-challenge:** Suppose the news had been bigger: 9 crossing buys a second on KESARAGRO instead of 1.6, and a slower database giving a 20 ms race window. The 14-minute burst and 90% same-order rate are unchanged. What's the chance a given crossing buy races another, and how many double fills would you expect?

<details><summary>Answer</summary>

Expected other crossing buys inside 20 ms: 9 × 0.020 = 0.18. The probability of at least one is 1 − e^(−0.18) = 1 − 0.8353 = **0.1647, about 16.5%**, nearly nine times this morning's 1.9%.

Crossing buys in 14 minutes: 9 × 840 = 7,560. Races: 7,560 × 0.1647 ≈ 1,245. Double fills: 1,245 × 0.9 ≈ **1,121**, against 23. The race grows with both rate and window, so it grows faster than traffic, and a busy news day raises both at once. That's why shrinking the window is never enough: Match v2 removes it.

</details>

> **Mini-challenge:** Dhara Liquidity wants to send up to 2,000 order messages a second across 40 symbols. Phase A's matcher is one thread with a 35 ms database transaction per order. How many orders a second can it handle, and how many such threads would 2,000 a second need? Match v2 takes 40 µs per match at p99 with no I/O. What can one thread handle, and how busy is it at 2,000 a second?

<details><summary>Answer</summary>

Phase A: 1 ÷ 0.035 = **28.6 orders a second**. For 2,000 a second you'd need 2,000 ÷ 28.6 = **70 threads**, racing for the same rows, which is how this chapter started. The ceiling is database round trips, not matching.

Match v2: 1 ÷ 0.000040 = **25,000 orders a second** per thread, even if every order were a p99 case. At 2,000 a second it does 2,000 × 40 µs = 80 ms of work per second: **8% busy** at worst. Taking I/O off the hot path raised the ceiling about 875-fold (25,000 ÷ 28.6).

</details>

> **Mini-challenge:** At the rehearsal rate of 2,000 order messages a second, how fast does the 64-byte input journal grow, and how big is it after a full 6.25-hour session? With group commit set to "every 1 ms or 256 records", how many fsyncs happen per second, how many records go in each, and at what input rate would the 256-record limit start to trigger first?

<details><summary>Answer</summary>

Growth: 2,000 × 64 B = **128 KB/s**. A session is 6.25 × 3,600 = 22,500 s, so 128,000 × 22,500 = **2.88 GB** if sustained all day. Real days are far lighter: the incident day's 21,400 orders made 1.37 MB.

The 1 ms timer fires **1,000 times a second**; at 2,000 records a second each batch holds about **2 records**. The 256-record trigger fires first only when 256 records arrive within 1 ms, **256,000 records a second**. Below that, the timer bounds latency; above it, batches fill first and the fsync rate stays capped. That's group commit's point: throughput grows without fsyncs growing with it.

</details>

## Check your understanding

1. **What is a lost update, and which two lines of the original `MatchService` created one?**

<details><summary>Answer</summary>

Two transactions read the same value, each computes a new value from its read, and the second write overwrites the first without seeing it. In `MatchService`, `repo.findCrossing(...)` read resting orders with a plain `SELECT`, and `rest.setFilledQty(rest.getFilledQty() + q)` plus `repo.save(rest)` wrote an absolute `filled_qty` from that read. Two threads both wrote 500.

</details>

2. **What are the two halves of the "zero slippage" promise, and which part of Match v2 enforces each?**

<details><summary>Answer</summary>

First: no fill is ever worse than the order's limit. The matching loop stops at the first price level beyond the limit and fills at the resting order's price. Second: no fill ever comes from a stale book. There is one copy of each book, owned by one thread, and every input meets that book in `seq` order. What a customer's screen shows can still be stale; the book can't be.

</details>

3. **What happens if `tvara-seq` crashes after an input's batch is fsynced to the journal but before the matcher processes it?**

<details><summary>Answer</summary>

Nothing is lost. On restart the engine replays the journal in `seq` order, including that input, and produces the same acknowledgement and fills it would have. The client hadn't been acknowledged yet, so to it the order was slow, not lost. That's why the journal comes before matching: every decision can be rebuilt from durable inputs.

</details>

4. **What happens if `tvara-post` crashes halfway through writing a batch of fills to PostgreSQL?**

<details><summary>Answer</summary>

It restarts from the last output `seq` it committed and replays from there. Fills it had already written hit `ON CONFLICT (trade_id) DO NOTHING`, and the `WHERE last_seq < :seq` guard stops an older event from overwriting a newer order status. The projection catches up a little late but ends identical. Statements may lag for a few seconds; the engine is never affected.

</details>

5. **An internal desk wants a crossing book for 20 trades a day between its own funds, with no fairness promise to outsiders. Would you build a sequencer and journal, or use Phase A's locked, conditional updates?**

<details><summary>Answer</summary>

Phase A's approach. Locking resting rows in `id` order and using a conditional relative update makes double fills impossible, which is the invariant that matters. At 20 trades a day, lock waits and deadlock risk are negligible, the team already operates the database, and nobody needs a replayable fair queue. A sequencer and journal are worth their cost when fairness is promised and volume grows.

</details>

6. **A vendor offers PTP with hardware timestamping, accurate to a few microseconds. Would you use those timestamps or a sequencer to decide priority, and why?**

<details><summary>Answer</summary>

A sequencer. Even microsecond clocks disagree by microseconds, two orders can share a timestamp, and a clock can step after a sync. A single writer's counter is a total order with no ties and no gaps you can't detect. Use the accurate clocks for what they're for: regulatory timestamps, trade reports and latency measurement. Never let them referee who was first.

</details>

7. **Quick calculation: Phase A's single thread takes 35 ms per order. What's its utilisation at the incident's 7 order messages a second, and at what rate does its queue become unstable?**

<details><summary>Answer</summary>

Utilisation is 7 × 0.035 = **0.245, or 24.5%**. The queue becomes unstable at utilisation 1: 1 ÷ 0.035 = **28.6 orders a second**. Waiting time climbs steeply well before that; at 80% busy (about 23 a second) queueing would dwarf the 35 ms service time. Fine for the afternoon; not for a market maker.

</details>

8. **Quick calculation: if KESARAGRO had closed at ₹225.50 instead of ₹231.00, what would the buy-in of 11,400 shares have cost Tvara?**

<details><summary>Answer</summary>

The excess sells averaged ₹212.00, so the loss per share is ₹225.50 − ₹212.00 = ₹13.50. Total: 11,400 × ₹13.50 = **₹1,53,900**, about ₹1.54 lakh, instead of ₹2,16,600. The loss depends on where the price goes after the bug, which is why venues halt fast: every minute the excess exists, the market can move against you.

</details>

## Key takeaways

- **Someone must decide the order.** If you don't appoint a referee, threads, locks and clocks will each referee a little, and none of them is fair.
- **One writer per book.** A book owned by a single thread can't be double-filled, because nothing else can touch it. Scale by sharding books, never by sharing one.
- **The journal is the truth; the book is a cache.** Write inputs durably before matching, and the whole day becomes replayable.
- **Timestamps report; sequence numbers decide.** Even good clocks drift by microseconds. A counter from one writer has no ties.
- **Predict a race's rate before you trust a fix.** Races grow with rate squared times window: double the flow and you get four times the races.
- **Zero slippage has two halves.** No fill worse than the limit, and no fill from a stale book. This chapter secured both inside the engine. The customer's screen is another matter.

## What next?

- **Next:** [Chapter 2 · The Slow Reader](#sc-s4-c2). Dhara starts quoting, the TV campaign lands, polling melts the API, and the new WebSocket gateway meets one customer who reads very slowly.
- **Deep dive:**
  - [Determinism: why one thread beats many](#fin-matching-engine/h-determinism-why-one-thread-beats-many)
  - [Replay: proving the day was fair](#fin-matching-engine/h-4-replay-proving-the-day-was-fair)
  - [Event sourcing as a pattern](#dp-cqrs-event-sourcing/h-pattern-event-sourcing)
  - [Clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust)
- **Challenge the team:**
  - Match v2 puts ten symbols on each thread by count. What would you measure to place symbols on threads instead, and how would you move a symbol from one thread to another without breaking its order?
  - Tvara's halt is now a sequenced input. List every other way your own system's state can change. How many of them go through the front door?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- Martin Fowler, "The LMAX Architecture" (single-threaded business logic processor, event sourcing, journaling before processing, the 2011 benchmark): https://martinfowler.com/articles/lmax.html
- LMAX, "Disruptor: High performance alternative to bounded queues" (the single-writer principle): https://lmax-exchange.github.io/disruptor/disruptor.html
- CME Group, Supported Matching Algorithms (FIFO: price and time as the only criteria): https://cmegroupclientsite.atlassian.net/wiki/spaces/EPICSANDBOX/pages/457218479/Supported+Matching+Algorithms
- Aeron, Cluster Tutorial (deterministic application logic and its common pitfalls): https://github.com/real-logic/aeron/wiki/Cluster-Tutorial
- PostgreSQL documentation, Transaction Isolation (READ COMMITTED behaviour for concurrent updates): https://www.postgresql.org/docs/current/transaction-iso.html
- Red Hat, "MiFID II RTS 25 and time synchronisation" (expected NTP and PTP accuracy bounds): https://www.redhat.com/es/blog/mifid-ii-rts-25-and-time-synchronisation-red-hat-enterprise-linux-and-red-hat-virtualization
