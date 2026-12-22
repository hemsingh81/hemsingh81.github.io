---
title: Tvara Exchange · Ch 3 · Stop the world
track: The Scale Chronicles
date: 2026-12-15
summary: A meme-stock frenzy drives 38,000 order messages a second into an engine that allocates 1.4 GB of garbage a second, a 2.9-second garbage-collection pause freezes CHAKRAEV's book, customers' market orders fill far above the price their frozen screens showed, and the team rebuilds the engine around a garbage-free ring buffer and in-memory risk.
---

Tvara now has a million accounts, and many people want the same share at once. This chapter shows how memory clean-up can delay orders.

## Learning objectives

After reading this page, you'll be able to:

- Explain how creating many objects causes long pauses.
- Work out how a short pause becomes a longer wait.
- Say why one busy database row limits speed.
- Describe how reusing objects keeps the main path clean.
- Explain how a price limit protects a market order.

## In short

Here's the whole chapter in brief. A **garbage collector** frees unused memory, and it may stop the program to do so.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Tvara now has a million accounts, because it charges no brokerage (no fee for each trade).

- One Monday morning, social-media groups all rush to buy CHAKRAEV, a small electric-vehicle maker.
- Order messages reach 38,000 a second.
- The matching engine is still the Java design from Chapter 1. It creates 1.4 GB of short-lived objects every second.
- The garbage collector (Java's memory cleaner) can't keep up. At 10:31 it stops the engine for 2.9 seconds to tidy the memory.
- Orders wait behind the pause, and screens freeze.
- A customer sends a market buy (buy at any price) while their screen still shows ₹412.00.
- When the engine restarts, it fills at prices up to ₹444.10. The orders ahead in the queue had already bought the cheaper shares.
- The order book was never out of date. The screen was, and market orders have no price limit.
- At the same time, the market maker's orders wait in line for one locked database row.

The fix:

- rebuild the engine so that it creates almost no new objects;
- move risk checks into memory;
- turn market orders into limit orders with price protection.

| Scale card | |
|---|---|
| Accounts | 1.05M; 310,000 daily active; 140,000 concurrent at peak |
| Peak API | 47,000 RPS: 38,000 order messages + 9,000 REST |
| Data | journal 31M inputs on a normal day; PostgreSQL projections 2.1 TB |
| Latency target | engine p99 under 200 µs; in-region end-to-end p99 under 5 ms |
| Monthly cost | $210,000 (illustrative) |

> **Related tracks:** [The LMAX Disruptor intuition](#fin-matching-engine/h-the-lmax-disruptor-intuition) explains the ring buffer. [G1 pauses break a market-making quote budget](#perf-m05/h-q227-g1-pauses-break-a-market-making-quote-budget) is the same failure seen from the customer's side. [Pre-trade risk](#fin-risk-settlement/h-part-a-pre-trade-risk) covers what the risk check must do.

## Words you need

| Word | Simple meaning |
|---|---|
| Garbage collector (GC) | The part of Java that frees memory no longer used |
| Allocation rate | How much new memory the program uses per second |
| Stop-the-world pause | All program threads stop while memory is cleaned |
| G1 and ZGC | Two kinds of Java garbage collector |
| Heap | The main memory area of a Java program |
| Backlog | Work that is waiting in a queue |
| Row lock | Only one transaction at a time can change this database row |
| Risk check | Does the customer have enough money or shares for this order? |
| Reserve | Set money or shares aside for an open order |
| Ring buffer | A fixed set of slots in a circle, used again and again |
| Object pool | Objects made at start and reused, not thrown away |
| Market order | Buy or sell now at any price |
| Limit order | Buy or sell only at this price or better |
| Collar | A price limit added around the last trade price |
| p99.9 | 999 out of 1,000 requests are faster than this time |

## Previously on Tvara

Start with a short reminder of where the last chapter ended.

Chapter 2 ended with Hari reading an engine panel that worried him. Shard-2 was creating 1.1 GB of objects a second, with short pauses up to 180 ms. Dhara's CHAKRAEV desk account was waiting 31 ms at p99 for its own row lock.

Then Shankar, standing on a chair, launched **Tvara Shunya**: zero brokerage for the first million accounts. He also mentioned a small electric-vehicle maker called CHAKRAEV that was "all over social media".

It is now six months later.

- Shunya has just passed a million accounts.
- Tvara lists 400 stocks on eight engine shards across two servers.
- Market makers now connect with **TBX**, Tvara's own binary (not text) order format.
- The team is 46 engineers on one floor in Lower Parel.
- Hari's ticket, "Match v2 allocation", is still marked medium priority.
- Kumud's Why Book is on page 140.

## 1 · The scene and the scale numbers

It's a Monday morning rush for one small company's shares. Look at the order rate.

**Year 2, Month 4. Monday, 10:28 IST. Lower Parel, Mumbai.**

One wall is full of screens. The biggest shows CHAKRAEV's price chart: up 22% in forty minutes, a very steep line upwards. Another screen shows social-media posts about it, too fast for anyone to read.

Bhavesh Mehta has phoned Shankar twice this morning. Once to say trading volumes were wonderful, and once to ask why his order confirmations were "a little uneven".

Hari is watching shard-3, which holds CHAKRAEV and 49 other stocks. Its confirmation delay is a flat line at 2 ms, with a spike every few seconds, as regular as breathing.

| Metric | Value |
|---|---|
| Accounts | 1.05M |
| Daily active | 310,000; most at once: 140,000 at 10:30 |
| Instruments | 400 stocks |
| **Peak API** | **47,000 RPS** = order messages 38,000 + REST 9,000 |
| Order messages | new 14,000 + cancel 17,000 + replace (change) 7,000 a second |
| By source | market makers and trading programs 29,000 (Dhara 9,000, of which its CHAKRAEV desk account 5,400); small customers 9,000 |
| CHAKRAEV | 21,000 order messages a second, 55% of all orders |
| Read/write | 9,000 : 38,000, about 1 : 4.2. **The hard part is the flow of orders.** |
| Market data out | 140,000 connections × 15 messages a second = 2.1M a second × 90 B = 189 MB/s, about 1.5 Gbit/s on 24 `tvara-stream` pods |
| Data in | 38,000 × 200 B = 7.6 MB/s, about 61 Mbit/s |
| Message sizes | small customer JSON order 480 B; TBX binary order 64 B; binary ack (confirmation) 48 B; L1 update 90 B |
| Engine | Match v2, 8 shards on 2 servers; Java 17, G1 (the default collector), `-Xmx24g` |
| Allocation (from JFR, Java's recording tool) | **1.4 GB a second** at peak, about 37 KB per incoming message |
| Data | journal 31M inputs on a normal day (the rush day closes at 41M); PostgreSQL projections (query copies) 2.1 TB |
| Delay targets | engine p99 under 200 µs; end-to-end p99 in the same region under 5 ms |
| Incident delay | ack p50 2 ms, p95 140 ms, **p99 6.1 s** |
| Availability | 99.95% during market hours |
| Team | 46 engineers |
| Monthly cost | $210,000 (illustrative) |

What has changed since Chapter 2: then there were many more reads than writes, 11.5 to 1. Now there are four times more order messages than REST requests. This is because market makers cancel and replace orders all the time: 17,000 cancels a second against 14,000 new orders.

Market data, on Chapter 2's gateways, is coping. The engine is now under pressure.

> **War story:** The US SEC (stock market regulator) wrote a staff report on January 2021. GameStop shares rose from about 20 US dollars to a high of 483 dollars in one day. Average daily volume from 13 to 29 January was about 100 million shares, against about 6.7 million in 2020. On 27 January the US equity clearing house (which guarantees trades) asked 36 members for 6.9 billion dollars of extra collateral during the day (margin calls). A trading rush stresses collateral and after-trade work as well as matching. Tvara's rush starts with matching.

## 2 · The architecture before it breaks

Follow the main path of one order through the system.

```mermaid
flowchart LR
  APP["Tvara app<br/>retail JSON"] --> LB["Load balancer"]
  TBX["Market makers<br/>TBX binary"] --> LB
  LB --> CORE["tvara-core<br/>API, TBX sessions, risk"]
  CORE -->|"lock account row, reserve, insert"| PG["PostgreSQL<br/>accounts, orders"]
  CORE --> SEQ["tvara-seq<br/>journal, 64-byte records"]
  SEQ --> M3["Match v2 shard-3<br/>CHAKRAEV and 49 more"]
  SEQ --> MX["Match v2 shards 1, 2, 4 to 8"]
  M3 --> MD["tvara-md"]
  MX --> MD
  MD --> STR["tvara-stream<br/>24 pods"]
  STR --> APP
  M3 --> POST["tvara-post"]
  POST --> PG
```

**The main path for one order:**

1. A small customer's order arrives as JSON over HTTPS. A market maker's arrives as a 64-byte TBX message on a TCP connection that stays open. Both reach `tvara-core`.
2. **Risk check.** `tvara-core` opens a transaction and runs `SELECT … FROM accounts WHERE id = ? FOR UPDATE`. It checks and reserves the money or shares, saves the order and commits. The row stays locked for about **1.2 ms**.
3. The order goes to `tvara-seq`, which numbers it, journals it and gives it to the right shard.
4. The shard thread matches it against an order book made of many objects. It is the same Match v2 design from Chapter 1.
5. Outputs go to `tvara-md` for market data and `tvara-post` for the database copies.

Inside Match v2, every order creates garbage (objects used once and thrown away). Java Flight Recorder (a Java recording tool) showed where the 1.4 GB a second came from at the peak:

| Allocation source in Match v2 | Share |
|---|---|
| `BigDecimal` (exact decimal) maths for fees and order value; `String` stock keys | 31% |
| Output event objects and turning them into JSON with Jackson | 27% |
| Debug logging that builds text | 18% |
| `TreeMap` and `ArrayDeque` nodes, `Long` objects used as keys | 14% |
| `ArrayList` copies for market-data snapshots | 10% |

A typical part, from the fee calculation:

```java
// Match v2: fine at 50 orders a second
BigDecimal notional = new BigDecimal(fill.qty()).multiply(BigDecimal.valueOf(fill.pricePaise(), 2));
BigDecimal fee = notional.multiply(FEE_RATE).setScale(2, RoundingMode.HALF_UP);
log.debug(String.format("fill %s %s qty=%d px=%s fee=%s", symbol, side, qty, notional, fee)); // formats even when debug is off
events.add(new FillEvent(symbol, side, qty, notional, fee, Instant.now()));
```

Every line creates objects. The `String.format` runs even when debug logging is off, because Java builds the value before `log.debug` checks the level. At 50 orders a second nobody notices. At 38,000 it is 37 KB per message.

## 3 · The mistake and the war room

A pause hits during the rush. You'll see two choices that seemed fine at the time.

### The mistake

Two sensible decisions, both from Chapter 1's Phase B.

The first was the engine that creates many objects. Hari reviewed Match v2 and approved it himself: *"Fine at 50 orders a second. We'll optimise when it matters."* At 50 orders a second it was fine. A ticket to optimise it was written with medium priority. Every month, something more important came first.

The second was the risk check in PostgreSQL. Each order locked the customer's account row to reserve money. When one account sent a few orders a minute, nobody noticed the lock. Nobody wrote down that a market maker might one day send thousands a second from one account.

The system allowed object creation to grow with the number of orders. It also allowed one account's orders to wait in line for one row. Hari says so first, in the war room, before anyone else can.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 10:28:00 | CHAKRAEV is up 22% in 40 minutes. Order messages are 38,000 a second. |
| 10:29:30 | **Alert:** `EngineAckP99High shard-3 p99 410 ms` |
| 10:31:07 | G1 runs out of room to move objects on shard-3, then `Pause Full (G1 Compaction Pause) 2,914 ms`. |
| 10:31:10 | Screens freeze for 2.9 s, then are about 5 s behind while the waiting queue empties. |
| 10:31:40 | Small customers' market buys fill at up to ₹444.10, while their screens showed ₹412.00. |
| 10:32:30 | Bhavesh on the phone: "Your risk check takes two seconds. I've widened CHAKRAEV from ten paise to a rupee fifty." (The gap between his buy and sell prices.) |
| 10:33:00 | CHAKRAEV trading is paused for 5 minutes because the price is moving too fast. |
| 10:35:00 | Social posts: "Tvara filled me at a fake price." Many people are sharing it. |
| 10:38:00 | Shankar in the war room: "Tell me in one sentence whether we cheated anyone." |
| 10:40:00 | The 09:05 `tvara-core` release is undone (rolled back). Pauses continue. |
| 10:44:52 | Second Full GC (full memory clean), 2,310 ms. |
| 10:52:00 | Debug logging is turned off in config: allocation falls 18%. |
| 11:20:00 | Dhara's CHAKRAEV desk is moved to a fast path with money paid in advance. |
| 12:40:00 | Market orders get a 5% price limit (collar). |
| 15:45:00 | After market close: engines restarted on JDK 21 (newer Java) with generational ZGC; journal replay of 41M inputs takes 3 min 40 s. |

### The war room

```plaintext
#inc-chakraev (created 10:30 by naveen.naidu)

[PagerDuty] TRIGGERED  #212  tvara-match
  EngineAckP99High   shard=3   p99=410ms   threshold=50ms   window=1m
  since: 10:29:30     assigned: naveen.naidu     secondary: hari.iyengar

naveen.naidu      10:30  I'm the incident lead. Shard-3 ack p99 is 410 ms and rising. Other shards
                         are fine. Shard-3 has CHAKRAEV, which is 55% of all orders right now.
hari.iyengar      10:30  Spikes every 3-4 s on shard-3 only. That regular beat is GC. Getting the log.
naveen.naidu      10:31  shard-3 acks stopped. Nothing out for... still nothing.
hari.iyengar      10:31  Pause Full (G1 Compaction Pause) 2914.3ms.
hari.iyengar      10:31  Two point nine seconds. At my last job, that could end your career.
naveen.naidu      10:31  Here it's a normal Monday.
kumud.patil       10:32  Acks are back. The queue is emptying. Support says CHAKRAEV prices froze,
                         then jumped. Market buys are filling far above the screen price.
shankar.agarwal   10:32  Bhavesh just called. He says our risk check takes two seconds and he's
                         widened to a rupee fifty. A RUPEE FIFTY. He was at ten paise.
sahana.s          10:33  Price-movement pause on CHAKRAEV, 5 min, under the venue rule. A
                         sequenced HALT went in at 10:33:00.
naveen.naidu      10:34  I think there are two separate problems. (1) GC pauses on shard-3.
                         (2) Dhara's acks are slow even between pauses. Hari on (1), Sahana on (2)?
sahana.s          10:34  I'll take (2). pg_stat_activity first.
hari.iyengar      10:35  Before anyone asks: I approved this engine. "Fine at 50 orders a
                         second." We're at 38,000. This one is my review's fault.
naveen.naidu      10:35  Noted. And the system let you. Keep going.
nirmala.chawla    10:36  "Tvara filled me at a fake price" is spreading online. I need to know if any
                         fill was worse than a limit, or against a book that didn't exist.
shankar.agarwal   10:38  Tell me in one sentence whether we cheated anyone.
sahana.s          10:38  Not yet. Give me 20 minutes and a replay.
gw.oncall         10:39  The 09:05 tvara-core release changed the TBX session handler. Roll back?
naveen.naidu      10:39  It's easy to try. Rolling back. Watching shard-3.
sahana.s          10:41  Found (2). 412 sessions are waiting on one row: accounts 7700412. Dhara's
                         CHAKRAEV desk. Every order from that account waits for one lock.
naveen.naidu      10:45  Rollback finished 10:40. Second Full GC at 10:44:52, 2,310 ms. It's not the
                         release.
hari.iyengar      10:47  JFR: 1.4 GB/s allocation. 18% is debug logging that builds text even
                         when debug is off. Turning it off in config. No restart needed.
hari.iyengar      10:52  Debug is off. Allocation 1.15 GB/s. Better. Not enough.
sahana.s          11:02  Replay of 10:31:04 to 10:31:15 is done. Every fill matched the true book at
                         its seq. No fill worse than a limit. Market orders have no limit.
shankar.agarwal   11:03  So the answer to my sentence is...
nirmala.chawla    11:03  "No. Their screens were frozen, and market orders fill at whatever price
                         is in the book." I'll write the paragraph.
```

The name `gw.oncall` belonged to the gateway team's on-call engineer. The post-mortem (written review) thanked them for suggesting the rollback. It was a sensible thing to check.

## 4 · Live debugging

The team reads the shape of the delays first. Then they follow the logs.

### Step 1 · The shape of the latency

```plaintext
ack latency, shard-3, 10:25-10:35 (HdrHistogram, 1-minute windows merged)
  p50       2.0 ms
  p90      18 ms
  p95     140 ms
  p99   6,100 ms
  max   7,840 ms
  spike period: 3.6 s (FFT of the 1 s series), shard-3 only; shards 1-2, 4-8 p99 under 9 ms
```

There are two groups of results: most orders take 2 ms, and a few wait for seconds. The spikes repeat every 3.6 s, on one shard only. Something regular is stopping it.

### Step 2 · The garbage-collection log

The engine writes a garbage-collection log (`-Xlog:gc*`) to files that are replaced in turn.

```plaintext
[10:30:58.214][gc] GC(41188) Pause Young (Normal) (G1 Evacuation Pause) 21980M->19410M(24576M) 31.402ms
[10:31:01.806][gc] GC(41189) Pause Young (Normal) (G1 Evacuation Pause) 22104M->20988M(24576M) 84.917ms
[10:31:04.190][gc] GC(41190) Pause Young (Normal) (G1 Evacuation Pause) (Evacuation Failure) 24310M->24102M(24576M) 182.551ms
[10:31:07.103][gc] GC(41191) Pause Full (G1 Compaction Pause) 24390M->11872M(24576M) 2914.311ms
summary 10:00-10:31: young pauses p50 28 ms, p99 85 ms, every 3.6 s
```

Read it from the bottom up.

- The last line is a **Full GC**. G1 normally cleans memory in small steps. Here it gave up and tidied the whole 24 GB heap at once. Every program thread stopped for **2,914 ms**.
- The line before shows why: an `(Evacuation Failure)`. G1 copies objects that are still in use out of some memory areas into free areas. If there isn't enough free space, this copy fails, and G1 falls back to the slow full clean.

Oracle's G1 tuning guide describes exactly these steps. It says that creating fewer long-living objects can work better than changing Java settings.

Why was there no space for older objects? Because objects that should have been thrown away quickly lived a little too long. At 38,000 messages a second, an order's `BigDecimal`s, events and book nodes waited behind other work.

So they survived one or two quick cleans and were moved to the old area. The memory in use rose from about 19 GB to 24 GB in nine seconds.

Now the timing of the spikes. The area for new objects (young generation) is about 5 GB. It fills at 1.4 GB a second. So a quick clean happens every 5 ÷ 1.4 ≈ **3.6 s**.

> **Wait, why this?** *"Why not just tune G1? Bigger heap, lower pause target, done by lunch."* — Kumud
>
> **Reasoning and trade-offs:**
> - **The pause target is only a wish.** Oracle calls `-XX:MaxGCPauseMillis` a soft goal, and G1's default target is 200 ms. G1 tries to meet it by cleaning less each time. That makes it more likely to fall behind and still do a Full GC.
> - **A bigger area for new objects makes pauses less frequent, not shorter.** Each clean then has more to check and copy, so pauses get longer. A bigger total heap delays the Full GC and makes it longer when it comes.
> - **The real problem is the allocation rate.** 1.4 GB a second of garbage at 38,000 messages is 37 KB per message. With twice the orders, any setting that works today will fail tomorrow. If you create fewer objects, every collector works well.
> - **When the other choice is better:** services where 100 ms pauses don't matter: reports, batch jobs, statements. There, tuning G1 for high volume is exactly right, and rewriting for no garbage would be wasted work.

### Step 3 · Where the garbage comes from

JFR recorded allocations on shard-3 for 60 seconds at 10:47. It gave the table in Section 2: `BigDecimal` and `String` 31%, events and JSON 27%, debug logging 18%, book nodes and number objects 14%, snapshot lists 10%.

The flame graph (a picture of where memory is used) had one surprise. There was a wide block under `String.format`, called from `log.debug`, in code where debug logging was switched off. That was 18% of all allocation, for log lines that nobody would ever read.

At 10:52 Hari removed the debug logging by config. With no log call left on that path, the text building also stopped. Allocation fell to 1.15 GB a second. Quick cleans now came every 4.3 s instead of 3.6. A Full GC would still happen, but later.

### Step 4 · Is it safepoints instead?

A stopped Java program isn't always caused by the garbage collector. Before any stop-the-world step, every thread must reach a *safepoint* (a point where it can safely stop). A thread in a long loop with no safepoint check can make all the others wait. Hari checked with `-Xlog:safepoint`:

```plaintext
[10:31:07.101][safepoint] Safepoint "G1CollectFull", Time since last: 2911842 ns,
                          Reaching safepoint: 384112 ns, At safepoint: 2914311420 ns, Total: 2914695532 ns
summary 10:00-10:45: time to safepoint p50 0.08 ms, p99 0.4 ms, max 1.1 ms
```

Reaching the safepoint took 0.4 ms at p99. The time was spent *at* the safepoint, cleaning memory. So this was not the cause.

### Step 5 · Dhara's lock

This is Sahana's part. Even between pauses, Dhara's confirmations were slow.

```sql
SELECT wait_event_type, wait_event, count(*),
       max(now() - query_start) AS longest
FROM pg_stat_activity
WHERE datname = 'tvara' AND state = 'active'
GROUP BY 1, 2 ORDER BY 3 DESC;

 wait_event_type |  wait_event   | count |   longest
-----------------+---------------+-------+-------------
 Lock            | transactionid |   412 | 00:00:02.31
 (null)          | (null)        |    38 | 00:00:00.01
```

```sql
SELECT l.pid, l.locktype, a.query
FROM pg_locks l JOIN pg_stat_activity a USING (pid)
WHERE NOT l.granted LIMIT 3;
-- every waiter: SELECT ... FROM accounts WHERE id = 7700412 FOR UPDATE
```

Four hundred and twelve database sessions were waiting, all for one row: **account 7700412**, Dhara's CHAKRAEV desk. Each order holds the row lock for about 1.2 ms (read, check, reserve, insert, commit). So one row can handle at most 1 ÷ 0.0012 = **833 orders a second**. The desk wanted to send 5,400.

So why didn't the queue grow forever? Because Dhara's own systems allow at most 1,600 unanswered orders per account. By Little's law, with 1,600 waiting and 833 finishing each second, each order waits 1,600 ÷ 833 ≈ **1.9 s**.

That is exactly the p99 that Bhavesh complained about. It is also why he widened the gap between his prices. A market maker who can't cancel an old price for two seconds must use a wider gap to stay safe.

### Step 6 · Did anyone get a stale fill?

Everyone outside the war room was asking this. Sahana replayed the journal from 10:31:04 to 10:31:15 into a new engine. She compared every fill with the book at its `seq`.

```plaintext
$ tvara-replay --from-ts 10:31:04 --to-ts 10:31:15 --shard 3 --check fills,limits
inputs replayed:            418,277
fills:                      61,904
fills at price != book at seq:   0
fills worse than limit:          0
market orders filled:        3,118   (max distance from last trade before pause: +7.8%)
output hash matches production:  yes
```

No fill was worse than its limit. No fill was against a book that didn't exist. The engine was correct.

This is what happened to one customer, the one in the first popular post.

- Their screen showed CHAKRAEV at **₹412.00**. That was the last price before the engine paused, frozen on the screen.
- They sent a **market buy for 100 shares**.
- Their order waited behind about 110,000 messages that had collected during the pause. Many were other people's buys.
- When their turn came, those buys had already taken all the sell offers near ₹412.
- A market order has no limit. So it took higher and higher prices. It filled at an average of **₹438.20**. The last shares cost **₹444.10**, 7.8% above the frozen price.

The book was not out of date. Their screen was, and their order type said "any price".

### Red herring: the 09:05 deploy

At 10:39 the gateway team's on-call engineer pointed out that a `tvara-core` release had gone out at 09:05. It changed the TBX session handler. A release on the morning of an incident is always worth checking, and undoing it was easy.

1. **The times didn't fit.** The release had run for 85 minutes without pauses before the order rush.
2. **The rollback didn't help.** It finished at 10:40. The second Full GC came at 10:44:52.
3. **The pauses were in a different place.** The GC log came from the engine server. `tvara-core` runs on other servers, and its own GC log showed quick pauses under 20 ms all morning.

**The release was not the cause.** It was deployed again that evening.

### The root cause

Hari wrote the first line, as he had promised: **"Match v2 allocated 37 KB per message. At 38,000 messages a second, G1 fell behind and stopped the engine for 2.9 s."** Sahana wrote the second: **"Risk reserved money with a row lock per order, so one account was limited to 833 orders a second."**

**Small customers' confirmation p99 (6.1 s in the peak minute):**

| Cause | Share |
|---|---|
| Full GC pauses | 47% |
| The waiting queue emptying after the pauses | 37% |
| Quick (young) GC pauses | 8% |
| Network, gateway and risk check for small customer accounts | 8% |

**Dhara's confirmation p99 (1.9 s, not during GC pauses):**

| Cause | Share |
|---|---|
| Waiting for the `accounts` row lock on 7700412 | 89% |
| Everything else | 11% |

The waiting queue, step by step:

- During a 2.9 s pause, 38,000 × 2.9 = **110,200** messages collect.
- After restart, the engine handles about 60,000 a second while 38,000 keep arriving.
- So the queue gets smaller by 22,000 a second.
- It takes 110,200 ÷ 22,000 ≈ **5.0 s** to empty.
- The unluckiest order waits about 2.9 + 5.0 = **7.9 s**.

The pause was under three seconds, but the harm lasted almost eight.

Nirmala's paragraph was sent to all 2,140 customers who complained, and to the regulator:

> *At 10:31 on Monday, a pause in our matching system delayed CHAKRAEV orders by up to eight seconds. Many customers' screens showed a price that had stopped updating. Every order was matched against our live order book in the order we received it. Every limit order filled at its limit price or better; we have checked every trade.*

> *Market orders accept any available price. They filled at the prices available when they reached the book, which were higher than the frozen screens showed. We are changing market orders so that they cannot fill more than 5% away from the last trade.*

Shankar read it twice. "On the trading floor, a market order in a fast market was a gift to the other side. We knew that. Our customers don't."

## 5 · The two-phase fix

Phase A protects customers quickly. Phase B rebuilds the engine and the risk check.

> [!IMPORTANT]
> Keep shared database rows off the order path. One locked row limits speed on any hardware.

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 10:33 | 5-minute price-movement pause for CHAKRAEV. A sequenced HALT under Tvara's rule (copied from the US limit up-limit down rule) | Angry traders. Everyone will now expect the same again |
| 10:52 | Debug logging off in config: allocation down 18% | Less detail for the post-mortem |
| 11:20 | Dhara's CHAKRAEV desk moved to a pre-funded fast path: a credit limit of ₹50 crore held in memory, set aside in advance, checked without using PostgreSQL | Credit risk managed by hand. A special case for one client that others will ask for |
| 12:40 | Market orders become limit orders at ±5% of the last trade (a collar) | Some market orders now fill only partly |
| 13:10 | App shows "price as of 10:31:04.2, 3.1 s ago" and greys prices older than 1 s | None |
| 15:45 | After market close: restart all engines on JDK 21 with generational ZGC; rebuild the state by replaying the journal | About 20% more CPU and twice the memory. ZGC needs spare memory |

This is the collar, on the order path. A market buy becomes an immediate-or-cancel limit order (fill now, cancel the rest) 5% above the last trade, rounded down to the price step:

```java
// tvara-core, 12:40 hotfix: no order may walk the book more than 5% from the last trade
if (o.type() == MARKET) {
  long last = lastTrade.get(o.symbolId());                       // paise
  long collar = o.isBuy() ? last * 105 / 100 : last * 95 / 100;
  collar = o.isBuy() ? roundDownToTick(collar) : roundUpToTick(collar);
  o = o.asLimit(collar, Tif.IOC);                                 // unfilled remainder is cancelled
}
```

With the collar, the customer who saw ₹412.00 would have had a limit of ₹432.60. Only the shares offered up to that price would fill, and the rest would be cancelled. A partly filled order is annoying. A price 7.8% higher than you expected is a broken promise.

The restart settings at 15:45:

```bash
# Match v2 on JDK 21, generational ZGC (15:45 restart)
java -XX:+UseZGC -XX:+ZGenerational \
     -Xms48g -Xmx48g -XX:+AlwaysPreTouch \
     -Xlog:gc*,safepoint:file=/var/log/tvara/gc.log:time,uptime:filecount=20,filesize=100m \
     -jar tvara-match.jar --shards 4
```

ZGC does its heavy work while the program keeps running. Oracle's guide says it does not stop program threads for more than a millisecond, and pause time does not grow with heap size.

- The catch: it needs spare memory, so the program can keep creating objects while it cleans. That is why the heap is 48 GB instead of 24.
- `-XX:+AlwaysPreTouch` prepares all heap memory at start-up, so the first busy minute doesn't have to.
- In JDK 21, generational ZGC had to be switched on with `-XX:+ZGenerational`. Oracle's ZGC guide says that from JDK 24, ZGC is only generational and the option is removed. Check the docs for your JDK.

The replay rebuilt every book from the journal: 41M inputs in 3 min 40 s. On Tuesday there was no pause longer than a millisecond. But this was only an emergency fix: allocation was still over 1 GB a second.

### Phase B · The permanent fix

Hari asked to own Match v3 himself. Nobody disagreed.

**Design goals:**

1. **A main path with no garbage.** While running normally, the engine creates megabytes of new objects a second, not gigabytes.
2. **No shared row on the order path.** Risk decisions happen in memory, in sequence order, and the database hears about them afterwards.
3. **Separate processes with one job each.** Reading messages, risk, sequencing and matching can fail and grow separately.
4. **Measure p99.9.** The sticky note on Hari's monitor, "p99.9 or it didn't happen", becomes a rule every release must pass.

**1. Four processes.**

- **`tvara-gw`**: reads and checks the identity of REST, WebSocket and TBX requests, and limits the rate per session. Small customers' JSON becomes the same binary record that TBX already uses.
- **`tvara-risk`**: the risk check before trading, in memory (below).
- **`tvara-seq`**: numbers and journals every input, and copies it to a hot standby (a ready backup) in DC1.
- **`tvara-match`**: one thread per shard, creates no garbage.

**2. The ring buffer.** Each shard gets a ring in the Disruptor style (a design from LMAX). It has **2^20 = 1,048,576 slots of 128 bytes**, created at start-up: 128 MiB. The [Disruptor intuition section](#fin-matching-engine/h-the-lmax-disruptor-intuition) explains the idea. This is how Tvara connects it.

- The sequencer is the only writer. It takes the next slot, copies the 128-byte input into it, and publishes the slot's sequence number.
- Two readers work at the same time: the **journaler** (writes groups of records to a local NVMe disk) and the **replicator** (copies them to the hot standby).
- The **matcher** waits for both. It processes slot *n* only after the journaler and replicator have both passed *n*. LMAX described the same order: journal and copy before the business logic sees an input.
- The matcher **busy-spins** (keeps checking in a loop) on its own CPU core. It uses a whole CPU to get low delay. The archiver, which copies old journal files to cloud storage, **blocks** (sleeps until woken) instead, because a millisecond of delay doesn't matter there. The Disruptor paper describes exactly this choice.

Ring slots are used again and never freed. So the garbage collector has no work for them. Because the size is a power of two, the slot for sequence *s* is `s & (size − 1)`, a fast bit operation instead of a division.

LMAX's paper measured a three-step pipeline at an average of 52 ns per step, against 32,757 ns for Java's `ArrayBlockingQueue`. Tvara's own numbers are below.

The journal record grows from 64 to **128 bytes** (two CPU cache lines). It adds four fields needed this season. These are **term** (which leader wrote this), **config epoch** (which version of settings), the **gateway receive time** (for measuring delay, never for ordering), and the **risk reservation ID**.

**3. Garbage-free matching.**

```java
// Match v3: nothing on this path allocates in steady state
final class Order {                     // pooled: 4M pre-allocated per shard, reused
  long orderId, accountId, pricePaise, qty, filled, seq, reservationId;
  int symbolId; byte side;
  Order prev, next;                     // intrusive list within a price level: no ArrayDeque nodes
}

final class PriceLadder {               // one per side per symbol
  final Level[] levels;                 // index = (price - basePrice) / tick, e.g. +/- 2,000 ticks
  final Long2ObjectHashMap<Level> outside;   // primitive map fallback for prices off the ladder
  int bestIdx;
}

void onNew(Slot s) {                    // s points into the ring; nothing copied to the heap
  Order o = pool.take().init(s);        // reuse, don't allocate
  ...match against the opposite ladder, as in Match v2...
  out.encodeFill(tradeId, o, rest, q, px);   // written in place into the output ring, binary, no JSON
}
```

- Prices are `long` numbers in paise, and stocks are `int` IDs. No `BigDecimal`, no `String` keys.
- Fees use whole-number maths. 3 basis points (0.03%) of an order worth 4,300,000 paise is 4,300,000 × 3 ÷ 10,000 = 1,290 paise, rounded up.
- Each price level is a linked list built into the pooled orders themselves (each order points to the next and previous one).
- A price ladder is an array, indexed by how many price steps a price is from a reference price. A map with plain number keys holds prices outside the ladder.
- Output events are written directly into an output ring in a small binary format, similar in style to SBE (a fast trading message format).
- Logging writes binary records to a ring. A separate thread turns them into text later.

**4. `tvara-risk`: in memory, in sequence, split into parts.** There are sixteen partitions, chosen by `hash(account_id)`. Each is one thread that processes inputs one at a time, with its own journal, just like a matcher shard. For each account it keeps `available`, `reserved` and positions (shares held).

```java
// tvara-risk partition: one thread, sequenced input, no locks
long onNewOrder(Order o) {
  Account a = accounts.get(o.accountId());
  if (o.isBuy()) {
    long notional = o.qty() * o.pricePaise();                    // limit price, or the collar for market orders
    long need = notional + ceilDiv(notional * FEE_BPS, 10_000);  // qty x limit x 1.0003
    if (a.available < need) return reject(o, INSUFFICIENT_FUNDS);
    a.available -= need; a.reserved += need;
    return reservations.open(o.orderId(), need);                 // ID travels with the order into the journal
  } else {
    if (a.sellable(o.symbolId()) < o.qty()) return reject(o, INSUFFICIENT_SHARES);
    a.reserveShares(o.symbolId(), o.qty());
    return reservations.openShares(o.orderId(), o.qty());
  }
}
// fills and cancels come back as sequenced events: convert or release the reservation
```

An example: a buy of 100 shares at a limit of ₹430.00 reserves 100 × ₹430.00 × 1.0003 = **₹43,012.90**.

- A fill turns part of the reserved money into shares held.
- A cancel or expiry releases the rest.
- Fills reach risk as sequenced events, so its state is predictable and can be replayed.
- Each partition saves a snapshot every 10 minutes, and `tvara-post` updates PostgreSQL later, in the background.

Dhara's CHAKRAEV desk is now one entry in one partition's memory. It is checked in microseconds, with no lock anywhere.

> **Wait, why this?** *"If risk lives in memory, what happens when that process dies? My credit line can't evaporate."* — Bhavesh
>
> **Reasoning and trade-offs:**
> - **It is journaled and sequenced, like the engine.** Every input to a risk partition is written to its journal before it is applied. On restart it loads the last 10-minute snapshot and replays the journal after it. The state is then exactly the same, to the paisa.
> - **A hot standby follows the same journal.** If the main one dies, the standby has already applied every input. It takes over in about a second, without a ten-minute replay.
> - **The database still gets everything,** in the background, for statements and the regulator, a few milliseconds behind.
> - **The cost:** risk now holds data in memory, so the team must run it as carefully as the engine. A bug in its replay logic would be serious. Phase B adds a nightly replay check for risk too.
> - **When the other choice is better:** a check in the database is fine when each account sends a few orders a minute and milliseconds of delay are acceptable. Most brokers' internal systems look like that.

**5. ZGC everywhere.** In normal running, the engine now creates only **6 MB a second** of new objects, so the collector has almost nothing to do there. The gateways and risk still create objects, and ZGC keeps their pauses under a millisecond.

### The architecture after the fix

```mermaid
flowchart LR
  APP["Retail app<br/>JSON"] --> GW["tvara-gw<br/>parse, auth, throttle"]
  TBX["Market makers<br/>TBX binary"] --> GW
  GW --> RISK["tvara-risk<br/>16 partitions, in memory"]
  RISK --> SEQ["tvara-seq<br/>single writer"]
  SEQ --> RING["Ring buffer per shard<br/>2^20 slots x 128 B"]
  RING --> JNL["Journaler<br/>local NVMe"]
  RING --> REP["Replicator<br/>hot standby in DC1"]
  RING --> MATCH["tvara-match v3<br/>garbage-free, busy-spin"]
  MATCH --> OUT["Output ring<br/>binary events"]
  OUT --> MD["tvara-md and tvara-stream"]
  OUT --> POST["tvara-post<br/>PostgreSQL projections"]
  OUT -->|"fills, cancels as sequenced events"| RISK
```

How one input moves through the ring:

```mermaid
sequenceDiagram
  participant S as tvara-seq
  participant R as Ring slot n
  participant J as Journaler
  participant P as Replicator
  participant M as Matcher
  S->>R: claim slot n, write 128 bytes in place
  S->>R: publish cursor n
  par journal and replicate
    J->>R: read n, batch to NVMe
    P->>R: read n, send to standby
  end
  J-->>M: journaled up to n
  P-->>M: replicated up to n
  M->>R: barrier passed, match slot n
  M->>M: encode fill into output ring
```

And the life of a risk reservation:

```mermaid
stateDiagram-v2
  [*] --> Reserved: order accepted, funds or shares held
  Reserved --> PartFilled: fill event
  PartFilled --> PartFilled: more fills
  PartFilled --> Converted: fully filled
  Reserved --> Converted: fully filled
  Reserved --> Released: cancel or expiry
  PartFilled --> Released: cancel, remainder freed
  Converted --> [*]
  Released --> [*]
```

**Test run, six weeks later.** The team replayed the rush day's journal, 41M inputs, at twice the speed. The peak was **76,000 messages a second**:

| Measure | Result |
|---|---|
| Engine ack, from sequencer in to ack out | p50 18 µs, p99 92 µs, p99.9 310 µs, max 1.4 ms |
| Longest ZGC pause | 0.4 ms |
| Risk check | p99 9 µs |
| Dhara's account, for a long period | 15,000 messages a second |
| End-to-end in the same region | p99 0.9 ms |
| Shard-3 busy | 41% |

The sticky note said "p99.9 or it didn't happen". Under it, Hari wrote "310 µs".

## 6 · Wait, why this? Rapid-fire questions

The team asks about other languages, old prices and ring buffers.

A **ring buffer** is a fixed circle of slots that are reused.

### Q1. Why not rewrite the engine in C++ or Rust and be done with garbage collection?

*Asked by Shankar.*

**Reasoning and trade-offs:** The problem was object creation and design, not the language.

- Match v2 created 37 KB of objects per message. A C++ engine written the same way would ask for memory just as often. It would have memory gaps and waiting on the memory system instead of GC pauses.
- Java with no garbage is a proven method. LMAX built its exchange on a single Java thread. The Disruptor paper explains why rings made in advance cost the garbage collector nothing.
- A rewrite would take about a year and throw away an engine that is proven by replay, with its tests.

So the team keeps Java and changes the design. A systems language is better when you need delays measured in nanoseconds, more control of memory than Java gives, and a team that already writes it well. Tvara may get there one day, but not now.

### Q2. Were customers filled at stale prices?

*Asked by Nirmala, for the record.*

**Reasoning and trade-offs:** No. Every fill matched the true book at its sequence number. The replay proved no fill was worse than its limit, and none was outside the book.

The screen was out of date, frozen during the pause. Market orders accept any price, so they filled at the prices in the book when they reached it.

That is the honest answer. The honest product fix is: collar market orders at ±5%, show how old every price is, and grey prices older than a second. The second half of "Not a paisa worse" (no fill from a stale book) was kept.

The first half (no fill worse than your limit) needs a limit. That is why a market order now gets one.

### Q3. Why a ring buffer instead of a queue?

*Asked by Kumud.*

**Reasoning and trade-offs:** A normal queue creates a new object for each message. It uses locks or special CPU instructions (compare-and-swap) on shared start and end markers. Writers and readers also fight over the same CPU cache memory.

A ring made in advance is different:

- one writer per slot;
- no new object per message;
- each reader tracks its own position, so it never writes to shared data;
- grouping comes free: a slow reader can process everything up to the latest point in one go.

The cost: a fixed size that you must choose in advance, and code that is harder than `put` and `take`. A simple limited queue is enough below about 10,000 messages a second, where its extra cost doesn't matter.

### Q4. Why run ZGC everywhere if the engine is now garbage-free?

*Asked by Sahana.*

**Reasoning and trade-offs:** For extra safety. The matcher creates 6 MB a second, but the gateways read JSON, risk keeps account objects, and every process has code that nobody has measured during a rush. ZGC keeps any pauses under a millisecond, whatever the heap size.

The cost is real: about 20% more CPU and much more spare memory, because objects are still created while ZGC cleans. If the engine's heap is small and it creates almost nothing, G1 or a simpler collector might work just as well for less cost.

That is worth measuring. But when your p99 is someone's money, the team pays for this safety.

## 7 · The cliffhanger

Months later the engine is calm. A dashboard shows the next problem.

**Seven months later. Year 2, Month 11. A Thursday, 15:40. Lower Parel.**

Match v3 has run for five months without a pause longer than a millisecond. Dhara's price gap on CHAKRAEV is back to ten paise. Bhavesh sent a box of sweets with a card that said only "p99.9".

Kumud is reading that afternoon's dashboard for the busiest minute.

```plaintext
ENGINE · Match v3 · shard busy time (peak minute)
  shard-1  12%   shard-2   9%   shard-3  71%  ← CHAKRAEV + 49 symbols
  shard-4  11%   shard-5  14%   shard-6  10%   shard-7 9%   shard-8 13%
```

Seven shards are doing very little, and one is at 71%. CHAKRAEV is still the busiest stock on Tvara. It still shares a thread with 49 others, because stocks were placed on shards by count.

She writes on a new page: *"Equal symbols per shard isn't equal work per shard. Why do we place by count?"*

Then the brass bell rings, twice.

"**Tvara 24x7!**" Shankar announces. "Crypto trading. Eight weeks from today. A hundred and twenty pairs: BTC-INR, ETH-INR, and one more chosen by community vote." He smiles widely. "The community has voted for a meme coin. **LDOO-INR.** Laddoo coin. And the target is ten million accounts."

Naveen looks at the brick. "Twenty-four hours a day."

"Seven days a week," says Shankar.

Bhavesh Mehta, on speaker for the weekly call, is quiet for a moment. "Twenty-four hours," he says. "When do your engineers sleep?"

Kumud looks back at shard-3's 71%.

**→ Next: [Chapter 4 · The Hot Core](#sc-s4-c4)**

## The maths, step by step

This section works out memory use, the pause and the row lock.

**1. Traffic.**

- Order messages: 14,000 + 17,000 + 7,000 = **38,000** a second.
- Plus REST 9,000 = **47,000 RPS**.
- Sources: 29,000 (market makers and programs) + 9,000 (small customers) = 38,000.
- CHAKRAEV: 21,000 ÷ 38,000 = **55%**.
- Read/write: 9,000 : 38,000 = 1 : 4.2.

**2. Bandwidth.**

- Market data: 140,000 × 15 = 2.1M messages a second × 90 B = 189 MB/s × 8 = **1.51 Gbit/s**, about 63 Mbit/s for each of 24 pods.
- Data in: 38,000 × 200 B = 7.6 MB/s × 8 = **60.8 Mbit/s**.

**3. Allocation per message.** 1.4 GB/s ÷ 38,000 = **36.8 KB**, about 37 KB per message.

**4. How often a quick clean happens.** The area for new objects is about 5 GB. 5 GB ÷ 1.4 GB/s = **3.6 s** between cleans. After debug logging was turned off: 5 ÷ 1.15 = 4.3 s.

**5. The pause and its backlog.**

- Waiting after a 2.9 s pause: 38,000 × 2.9 = **110,200** messages.
- Speed of emptying: 60,000 capacity − 38,000 arriving = **22,000 a second**.
- Time to empty: 110,200 ÷ 22,000 = **5.0 s**.
- Longest wait: 2.9 + 5.0 = **7.9 s**. The longest we saw was 7.84 s.

**6. The row lock.**

- 1.2 ms per order: 1 ÷ 0.0012 = **833 orders a second** per account.
- Dhara's desk wanted 5,400. It would need 5,400 × 0.0012 = **6.5** times the row's full capacity.
- With 1,600 orders waiting: 1,600 ÷ 833 = **1.9 s** per order (Little's law).

**7. The customer's fill.**

- Screen price ₹412.00. Average fill ₹438.20.
- (438.20 − 412.00) ÷ 412.00 = **6.4%** above.
- Worst share ₹444.10: (444.10 − 412.00) ÷ 412.00 = **7.8%** above.
- With a 5% collar: 412.00 × 1.05 = **₹432.60** limit.

**8. The ring.** 2^20 × 128 B = 1,048,576 × 128 = 134,217,728 B = **128 MiB** per shard.

**9. The reservation.** 100 × ₹430.00 = ₹43,000.00; fee 3 basis points = ₹12.90; reserved **₹43,012.90**.

**10. Journal and cost.**

- Rush day at 128 B: 41M × 128 B = **5.2 GB**.
- Replay of 41M in 220 s is about **186,000 inputs a second** across 8 shards.
- Cost per account: $210,000 ÷ 1.05M = **$0.20 a month** (illustrative).

## In plain English

The same problem is told as a wedding kitchen with a full sink.

Think of a wedding caterer's kitchen on a big night. Dirty plates come back and collect by the sink. Now and then the sink is full, and the head cook shouts "Stop!" Every cook stops cooking and washes until the sink is empty.

Guests wait. When cooking starts again, there is a line of orders, and the food goes out all at once. A guest who asked for "whatever is hot" gets whatever is left when their turn comes.

It may not be what they saw on the food table when they ordered.

In the Match v3 kitchen, plates never leave the moving belt. Each plate is washed and used again where it is. So the sink never fills, and nobody shouts "Stop!" Also, "whatever is hot" now has a limit: nothing more than 5% above the menu price.

**Where the comparison stops working:** a kitchen can't know how many guests will come, so it can't prepare exactly the right number of plates. A matching engine can. It creates a fixed ring and a pool of four million orders at start, and refuses new work instead of creating more.

Also, a real cook can wash while others cook. ZGC does the same, which is why it needs spare plates (spare memory) to work.

## Edge cases and exceptions

These are the limits of the new design to remember.

- **Pools can run out.** Four million pooled orders per shard is a hard limit. If a flood of waiting orders goes over it, new ones must be rejected, not created. The rejection must be fair and visible.
- **The ring can fill.** If the matcher stays behind long enough, all 1,048,576 slots fill, and the sequencer must stop taking input. A full ring is a limited queue doing its job. But someone must decide what customers see.
- **Busy-spinning uses a whole CPU core per shard.** It is the right choice for the matcher and wasteful anywhere else. Virtual or shared servers make it worse.
- **One busy stock still shares a thread.** Shard-3 has CHAKRAEV and 49 others. The new code made each message cheap. It did not change where stocks are placed.
- **Collars can leave orders unfilled.** In a truly fast market, a 5% collar means some customers get only part of their order, or nothing. That is intended, but the app must explain it.
- **Risk in memory is only as good as its replay.** A bug could make replay differ from the live state. Then buying power could change after a restart without anyone noticing. The nightly replay check must cover risk as well as matching.
- **ZGC needs spare memory.** With too little, it must pause the threads that create objects until it catches up. This looks very like a normal pause.
- **Many reconnects after a freeze.** Frozen screens make customers close and reopen apps. Chapter 2's jittered reconnects matter even more after an engine pause.

## How to use this in an interview

Here's how to talk about pauses and latency in an interview.

This chapter is the "make it fast" part of a matching engine or trading system interview. A senior interviewer often uses it to check that you understand the slowest requests, not only averages. (This slow end is called tail latency.)

**Things to say:**

1. "I'd measure p99.9 and the maximum, not the average. A 2 ms median (middle value) with a 6-second p99 is a broken engine."
2. "In a language with a garbage collector, creating objects causes delay. I'd create rings and object pools in advance, use plain numbers for prices, and write output directly in place."
3. "The risk check before trading lives in memory, split by account, sequenced and journaled like the engine. Fill events release or convert the reserved money."
4. "No shared database row on the order path. One account's orders would have to go through it one at a time."
5. "A market order needs a collar. Without it, 'no worse than your limit' means nothing for that order."

| Red flag | Strong answer |
|---|---|
| "Just add pods to the engine" | One book has one writer. Make each message cheaper, and put busy stocks on their own core |
| "Use a distributed cache for buying power" | Risk partitions in memory with one writer and a journal. A remote cache adds a network step and a risk of different copies |
| "The customer saw a stale price, so we filled them at a stale price" | The book is never stale, but screens can be. Prove it by replay, show how old the price is, and collar market orders |

**Bar-raiser follow-up (a harder question):** *"Your engine now creates no garbage and is fast. What is the next thing that will make p99.9 jump, and how would you see it coming?"*

**Answer:** Placement. Shards get stocks by count, not by how much work they need. So a busy stock shares a core with dozens of others, and that core gets close to 100% long before the average looks worrying.

- I would measure each stock's cost (messages a second × microseconds per message).
- I would alert when any shard core is above about 50% at the recent peak.
- I would move busy stocks to their own cores, using a sequenced handover.
- I would also watch how full the ring is. A ring that is sometimes 10% full at the peak minute is a queue starting to form.

When the slowest core is more than fully busy, the waiting time grows without limit. No amount of garbage-free code can save you then.

## Mini-challenges

Practise the sums on pauses and queues before reading the answers.

> **Mini-challenge:** Suppose the Full GC had lasted 1.5 s instead of 2.9 s. 38,000 messages a second still arrive, and the engine handles 60,000 a second when running. How many messages collect during the pause? How long does the queue take to empty? What is the longest wait an unlucky order gets?

<details><summary>Answer</summary>

- During the pause, 38,000 × 1.5 = **57,000 messages** collect.
- After restart, the engine handles 60,000 a second while 38,000 keep arriving. So the queue shrinks by 60,000 − 38,000 = 22,000 a second.
- Time to empty: 57,000 ÷ 22,000 ≈ **2.6 s**.
- Longest wait: pause plus emptying, 1.5 + 2.6 = **4.1 s**.

See that emptying takes longer than the pause. The engine is normally 63% busy (38,000 ÷ 60,000), so only 37% of its capacity is free for catching up. Every second of pause needs 38,000 ÷ 22,000 ≈ 1.7 s to empty. The busier the system, the longer the effect of a pause lasts.

</details>

> **Mini-challenge:** Suppose the risk transaction held the account row for 0.8 ms instead of 1.2 ms. What is the most orders a second one account could send? Dhara's CHAKRAEV desk wants 5,400. How busy would the row be, and is faster SQL a fix?

<details><summary>Answer</summary>

One row handles at most 1 ÷ 0.0008 = **1,250 orders a second**. Dhara's desk at 5,400 a second needs 5,400 × 0.0008 = **4.3 times** the full capacity. That is still more than four times too much.

The queue would still grow until Dhara's limit of unanswered orders stopped it: 1,600 ÷ 1,250 ≈ 1.3 s per order instead of 1.9 s.

Faster SQL helps a little and solves nothing. If every order from one account must wait for one lock, the limit is 1 ÷ (time the lock is held). To reach 5,400 a second, the lock time would need to be under 0.185 ms, including the network trip to the database.

Risk partitions in memory, with one thread, no lock and a 9 µs check, remove this limit.

</details>

> **Mini-challenge:** Each Match v3 shard creates a ring of 2^20 slots of 128 bytes in advance. How big is it? The engine now creates 6 MB a second of new objects in normal running. If a 16 GB heap started empty and nothing was ever cleaned, how long would it take to fill?

<details><summary>Answer</summary>

Ring: 2^20 × 128 B = 1,048,576 × 128 = 134,217,728 bytes = **128 MiB** per shard. It is created once at start-up and used forever.

Heap fill: 16 GB at 6 MB a second is 16,000 ÷ 6 ≈ 2,667 s, **about 45 minutes** (or about 45.5 minutes if you count 16 GiB as 16,384 MiB). Compare Match v2: at 1.4 GB a second, the same 16 GB would fill in about 11 seconds.

The collector now has about 230 times less work. That is why ZGC's pauses on the engine almost disappeared: there is very little to clean.

</details>

## Check your understanding

1. **What does `(Evacuation Failure)` in a G1 log mean, and what usually follows it?**

<details><summary>Answer</summary>

G1 cleans memory by copying objects that are still in use out of some areas into free areas. An evacuation failure means it could not find enough free space to copy into. Usually a Full GC follows, logged as `Pause Full (G1 Compaction Pause)`.

It tidies the whole heap at once, while every program thread is stopped. On Tvara's 24 GB heap, that took 2,914 ms.

</details>

2. **What are the two halves of Tvara's "zero slippage" promise, and why didn't a market order break either of them?**

<details><summary>Answer</summary>

The two halves are: no fill worse than the order's limit, and no fill from a stale book. A market order has no limit, so the first half can't apply to it; it accepts any price.

It filled against the true book at its sequence number, which the replay proved, so the second half was kept. That is why Tvara now gives market orders a limit: a 5% collar.

</details>

3. **What happens if a `tvara-risk` partition's process crashes in the middle of the trading day?**

<details><summary>Answer</summary>

Its hot standby has applied every journaled input. It takes over in about a second with the same state. If the standby were also lost, the partition would restart from its last 10-minute snapshot and replay its journal after that.

It would reach exactly the same balances and reservations. Orders for accounts in that partition wait during the switch. No reservation is lost or counted twice.

</details>

4. **What happens if Match v3's ring buffer fills up completely?**

<details><summary>Answer</summary>

The sequencer can't get a free slot, so it stops taking new input for that shard. The gateway must reject or hold orders and reply "busy". Nothing is lost, and nothing grows without limit.

It is a limited queue doing its job. But it means the shard's matcher is far behind. Every order already in the ring waits about (ring length ÷ matcher speed).

</details>

5. **For a broker's back-office system where each account places a few orders an hour, would you keep risk in PostgreSQL with row locks or build in-memory partitions? Why?**

<details><summary>Answer</summary>

Keep PostgreSQL. With a few orders an hour per account, nobody notices a 1.2 ms row lock. The database gives you transactions, safe storage and SQL for free.

Partitions in memory need a service that holds data, journals, snapshots and replay checks. That is a lot of work for no benefit at this volume. Move risk into memory only when one account's order rate comes close to the row lock's limit.

</details>

6. **Shankar asks whether to tune G1 (bigger heap, lower pause target) or invest in a garbage-free engine. Which do you choose for the matcher, and why?**

<details><summary>Answer</summary>

The garbage-free engine. G1's pause target is only a soft goal. A bigger area for new objects makes pauses less frequent but longer.

The 1.4 GB/s allocation rate grows with the number of orders, so tuning only delays the next Full GC. Cutting allocation to about 6 MB/s makes every collector's job very easy. Tune G1 instead for services where 100 ms pauses don't matter, such as reports.

</details>

7. **Quick calculation: a customer's screen shows ₹412.00. What is the 5% collar limit for a market buy, and what is it for a market sell?**

<details><summary>Answer</summary>

- Buy: 412.00 × 1.05 = **₹432.60**, rounded down to the ₹0.05 price step (it already fits).
- Sell: 412.00 × 0.95 = **₹391.40**, rounded up to the price step (it already fits).

The buy can't fill above ₹432.60, and the sell can't fill below ₹391.40. Any part not filled is cancelled at once.

</details>

8. **Quick calculation: in Match v2, how much was allocated per inbound message at the peak?** And how much is that per message in Match v3 at the same 38,000 messages a second?

<details><summary>Answer</summary>

Match v2: 1.4 GB/s ÷ 38,000 = **about 37 KB** per message. Match v3: 6 MB/s ÷ 38,000 ≈ 158 bytes, **about 0.16 KB** per message. Most of that is background work, such as timers and measurements, not the main path. That is more than 230 times less.

</details>

## Key takeaways

- **Creating objects causes delay.** In a language with a garbage collector, every object on the main path adds to a future pause. Measure bytes per message.
- **The effect of a pause lasts longer than the pause.** When the system is busy, the queue after a pause takes longer to empty than the pause itself. So 2.9 s became 7.9 s.
- **Latency is a distribution.** (Delay has a range of values.) A 2 ms median hid a 6.1 s p99. Measure p99.9 and the maximum, and make every release pass them.
- **No shared row on the order path.** One account's orders on one lock have a hard limit of 1 ÷ lock time, on any hardware.
- **Data in memory is safe when it is sequenced and journaled.** Risk partitions replay to the paisa, just like the engine.
- **The book is never stale, but screens can be.** Prove it by replay and show how old every price is. Give market orders a collar so "not a paisa worse" means something.

## What next?

- **Next:** [Chapter 4 · The Hot Core](#sc-s4-c4). Tvara 24x7 launches, LDOO-INR is listed on a Saturday night, and one coin takes over one CPU core.
- **Deep dive:**
  - [Hot accounts, high-contention locking and inventory counters](#perf-m01/h-hot-accounts-high-contention-locking-and-inventory-counters-q19-q27)
  - [Slippage: what the order really cost](#fin-matching-engine/h-slippage-what-the-order-really-cost)
  - [The LMAX Disruptor intuition](#fin-matching-engine/h-the-lmax-disruptor-intuition)
  - [Pre-trade risk](#fin-risk-settlement/h-part-a-pre-trade-risk)
- **Challenge the team:**
  - Tvara's collar is 5% of the last trade. In a stock that moves 22% in forty minutes, does it protect customers or stop them from trading? Who should choose the number?
  - Dhara got a pre-funded fast path during the incident. Is it fair to give one market maker a different risk path? How would you explain it to the regulator in one paragraph?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- Martin Fowler, "The LMAX Architecture" (single-threaded Java business logic, journaling before processing): https://martinfowler.com/articles/lmax.html
- LMAX, "Disruptor: High performance alternative to bounded queues" (pre-allocation, power-of-two rings, wait strategies, latency figures): https://lmax-exchange.github.io/disruptor/disruptor.html
- Oracle, the `java` command for JDK 21 (`MaxGCPauseMillis` as a soft goal, `AlwaysPreTouch`, GC and safepoint logging): https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html
- Oracle, Garbage-First (G1) Garbage Collector (evacuation and the Full GC fallback): https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-garbage-collector1.html
- Oracle, Garbage-First Garbage Collector Tuning (evacuation failure and Full GC log lines): https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-garbage-collector-tuning.html
- Oracle, The Z Garbage Collector (sub-millisecond pauses, headroom, generational mode): https://docs.oracle.com/en/java/javase/21/gctuning/z-garbage-collector2.html
- US SEC staff report on equity and options market structure conditions in early 2021 (GameStop volumes and margin calls): https://www.sec.gov/files/staff-report-equity-options-market-struction-conditions-early-2021.pdf
- Robinhood, "An update from Robinhood's founders" (March 2020 outage and the thundering herd): https://robinhood.com/us/en/newsroom/an-update-from-robinhoods-founders/
