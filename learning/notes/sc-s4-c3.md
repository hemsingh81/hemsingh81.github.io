---
title: Tvara Exchange · Ch 3 · Stop the world
track: The Scale Chronicles
date: 2026-12-15
summary: A meme-stock frenzy drives 38,000 order messages a second into an engine that allocates 1.4 GB of garbage a second, a 2.9-second garbage-collection pause freezes CHAKRAEV's book, customers' market orders fill far above the price their frozen screens showed, and the team rebuilds the engine around a garbage-free ring buffer and in-memory risk.
---

## In short

Tvara now has a million accounts, thanks to zero brokerage. One Monday morning, social-media groups pile into CHAKRAEV, a small electric-vehicle maker, and order messages hit 38,000 a second. The matching engine is still the Java design from Chapter 1, which creates 1.4 GB of short-lived objects every second. The garbage collector can't keep up, and at 10:31 it stops the engine for 2.9 seconds to compact memory. Orders pile up behind the pause, and screens freeze. When the engine restarts, a customer's market buy, sent while their screen still showed ₹412.00, fills at up to ₹444.10, because the orders ahead of it in the queue have already bought the cheaper shares. The book was never stale; the screen was, and market orders have no limit. At the same time, the market maker's orders queue on one database row lock. The fix rebuilds the engine to allocate almost nothing, moves risk checks into memory, and turns market orders into protected limit orders.

| Scale card | |
|---|---|
| Accounts | 1.05M; 310,000 daily active; 140,000 concurrent at peak |
| Peak API | 47,000 RPS: 38,000 order messages + 9,000 REST |
| Data | journal 31M inputs on a normal day; PostgreSQL projections 2.1 TB |
| Latency target | engine p99 under 200 µs; in-region end-to-end p99 under 5 ms |
| Monthly cost | $210,000 (illustrative) |

**You'll learn:**

- how allocation rate turns into stop-the-world pauses, and how to read a G1 log that shows it;
- how a 2.9-second pause becomes an 8-second wait, using backlog arithmetic;
- why one hot account row caps a market maker at 833 orders a second, whatever the hardware;
- how a pre-allocated ring buffer, object pools and primitive prices make the hot path garbage-free;
- how in-memory, sequenced risk with reserved balances replaces a database lock;
- why a market order filled 7.8% above the screen price was not a stale fill.

> **Related tracks:** [The LMAX Disruptor intuition](#fin-matching-engine/h-the-lmax-disruptor-intuition) explains the ring buffer. [G1 pauses break a market-making quote budget](#perf-m05/h-q227-g1-pauses-break-a-market-making-quote-budget) is the same failure from the client's side. [Pre-trade risk](#fin-risk-settlement/h-part-a-pre-trade-risk) covers what the risk check must do.

## Previously on Tvara

Chapter 2 ended with Hari reading an engine panel he didn't like: shard-2 allocating 1.1 GB a second, young pauses up to 180 ms, and Dhara's CHAKRAEV desk account waiting 31 ms at p99 for its own row lock. Then Shankar, standing on a chair, launched **Tvara Shunya**: zero brokerage for the first million accounts. As an aside, he mentioned a small EV maker called CHAKRAEV that was "all over social media".

Six months on, Shunya has just crossed a million accounts. Tvara lists 400 stocks on eight engine shards across two hosts, and market makers now connect with **TBX**, Tvara's binary order protocol. The team is 46 engineers on a floor in Lower Parel. Hari's ticket, "Match v2 allocation", is still marked priority medium. Kumud's Why Book is on page 140.

## 1 · The scene and the scale numbers

**Year 2, Month 4. Monday, 10:28 IST. Lower Parel, Mumbai.**

One wall is all screens. The biggest shows CHAKRAEV's chart: up 22% in forty minutes, a ski jump drawn upside down. Another scrolls social-media posts about it faster than anyone can read. Bhavesh Mehta has phoned Shankar twice this morning, once to say volumes were wonderful and once to ask why his acknowledgements were "a little lumpy".

Hari is watching shard-3, which holds CHAKRAEV and 49 other symbols. Its acknowledgement latency is a flat line at 2 ms with spikes poking up every few seconds, regular as breathing.

| Metric | Value |
|---|---|
| Accounts | 1.05M |
| Daily active | 310,000; peak concurrent 140,000 at 10:30 |
| Instruments | 400 stocks |
| **Peak API** | **47,000 RPS** = order messages 38,000 + REST 9,000 |
| Order messages | new 14,000 + cancel 17,000 + replace 7,000 a second |
| By source | market makers and API algos 29,000 (Dhara 9,000, of which its CHAKRAEV desk account 5,400); retail 9,000 |
| CHAKRAEV | 21,000 order messages a second, 55% of all order flow |
| Read/write | 9,000 : 38,000, about 1 : 4.2. **The hard part is order flow.** |
| Market data out | 140,000 connections × 15 messages a second = 2.1M a second × 90 B = 189 MB/s, about 1.5 Gbit/s on 24 `tvara-stream` pods |
| Inbound | 38,000 × 200 B = 7.6 MB/s, about 61 Mbit/s |
| Payloads | retail JSON order 480 B; TBX binary order 64 B; binary ack 48 B; L1 update 90 B |
| Engine | Match v2, 8 shards on 2 hosts; Java 17, G1 (the default collector), `-Xmx24g` |
| Allocation (from JFR) | **1.4 GB a second** at peak, about 37 KB per inbound message |
| Data | journal 31M inputs on a normal day (the frenzy day closes at 41M); PostgreSQL projections 2.1 TB |
| Latency target | engine p99 under 200 µs; in-region end-to-end p99 under 5 ms |
| Incident latency | ack p50 2 ms, p95 140 ms, **p99 6.1 s** |
| Availability | 99.95% during market hours |
| Team | 46 engineers |
| Monthly cost | $210,000 (illustrative) |

What has flipped since Chapter 2: then reads dominated, 11.5 to 1. Now order messages outnumber REST four to one, because market makers cancel and replace constantly: 17,000 cancels a second against 14,000 new orders. Market data, on Chapter 2's gateways, is coping. The pressure is on the engine.

> **War story:** In the SEC staff report on January 2021, GameStop rose from about 20 US dollars to a 483-dollar intraday high, and average daily volume from 13 to 29 January was about 100 million shares, against about 6.7 million in 2020. On 27 January the US equity clearing house made 6.9 billion dollars of intraday margin calls on 36 clearing members. A frenzy stresses collateral and post-trade as well as matching. Tvara's starts with matching.

## 2 · The architecture before it breaks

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

**The hot path for one order:**

1. A retail order arrives as JSON over HTTPS; a market maker's arrives as a 64-byte TBX message on a long-lived TCP session. Both land in `tvara-core`.
2. **Risk.** `tvara-core` opens a transaction, runs `SELECT … FROM accounts WHERE id = ? FOR UPDATE`, checks and reserves buying power or shares, inserts the order and commits. The row lock is held for about **1.2 ms**.
3. The order goes to `tvara-seq`, which numbers it, journals it and hands it to the right shard.
4. The shard thread matches it against an object-heavy book, the same Match v2 design from Chapter 1.
5. Outputs go to `tvara-md` for market data and `tvara-post` for the database projections.

Inside Match v2, every order creates garbage. Java Flight Recorder's allocation profile at the peak showed where the 1.4 GB a second came from:

| Allocation source in Match v2 | Share |
|---|---|
| `BigDecimal` fee and notional maths; `String` symbol keys | 31% |
| Output event objects and their Jackson JSON encoding | 27% |
| Debug logging with string formatting | 18% |
| `TreeMap` and `ArrayDeque` nodes, boxed `Long` keys | 14% |
| `ArrayList` copies for market-data snapshots | 10% |

The typical line, from the fee calculation:

```java
// Match v2: fine at 50 orders a second
BigDecimal notional = new BigDecimal(fill.qty()).multiply(BigDecimal.valueOf(fill.pricePaise(), 2));
BigDecimal fee = notional.multiply(FEE_RATE).setScale(2, RoundingMode.HALF_UP);
log.debug(String.format("fill %s %s qty=%d px=%s fee=%s", symbol, side, qty, notional, fee)); // formats even when debug is off
events.add(new FillEvent(symbol, side, qty, notional, fee, Instant.now()));
```

Every line allocates. The `String.format` runs even when debug is off, because the argument is built before `log.debug` checks the level. Invisible at 50 orders a second; 37 KB per message at 38,000.

## 3 · The mistake and the war room

### The mistake

Two reasonable decisions, both from Chapter 1's Phase B.

The first was the object-heavy engine. Hari reviewed Match v2 and signed it off himself: *"Fine at 50 orders a second. We'll optimise when it matters."* At 50 orders a second it was fine. The ticket to optimise it was written, prioritised medium, and overtaken every month by something that mattered more that month.

The second was risk in PostgreSQL. Each order locked the customer's account row to reserve buying power. When one account sent a few orders a minute, the lock was invisible. Nobody wrote down that a market maker might one day send thousands a second from a single account.

The system allowed allocation to grow in proportion to order flow, and allowed one account's orders to queue on one row. Hari says so first, in the war room, before anyone else can.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 10:28:00 | CHAKRAEV up 22% in 40 minutes. Order messages 38,000 a second. |
| 10:29:30 | **Alert:** `EngineAckP99High shard-3 p99 410 ms` |
| 10:31:07 | G1 evacuation failure on shard-3, then `Pause Full (G1 Compaction Pause) 2,914 ms`. |
| 10:31:10 | Screens freeze for 2.9 s, then lag about 5 s while the backlog drains. |
| 10:31:40 | Retail market buys fill at up to ₹444.10, against screens showing ₹412.00. |
| 10:32:30 | Bhavesh on the phone: "Your risk check takes two seconds. I've widened CHAKRAEV from ten paise to a rupee fifty." |
| 10:33:00 | CHAKRAEV volatility pause, 5 minutes. |
| 10:35:00 | Social posts: "Tvara filled me at a fake price." Trending. |
| 10:38:00 | Shankar in the war room: "Tell me in one sentence whether we cheated anyone." |
| 10:40:00 | The 09:05 `tvara-core` release is rolled back. Pauses continue. |
| 10:44:52 | Second Full GC, 2,310 ms. |
| 10:52:00 | Debug logging turned off by config: allocation falls 18%. |
| 11:20:00 | Dhara's CHAKRAEV desk moved to a pre-funded fast lane. |
| 12:40:00 | Market orders collared at 5%. |
| 15:45:00 | After the close: engines restarted on JDK 21 with generational ZGC; journal replay of 41M inputs in 3 min 40 s. |

### The war room

```plaintext
#inc-chakraev (created 10:30 by naveen.naidu)

[PagerDuty] TRIGGERED  #212  tvara-match
  EngineAckP99High   shard=3   p99=410ms   threshold=50ms   window=1m
  since: 10:29:30     assigned: naveen.naidu     secondary: hari.iyengar

naveen.naidu      10:30  IC. Shard-3 ack p99 410 ms and rising. Other shards fine. Shard-3 has
                         CHAKRAEV, which is 55% of all order flow right now.
hari.iyengar      10:30  Spikes every 3-4 s on shard-3 only. That rhythm is GC. Pulling the log.
naveen.naidu      10:31  shard-3 acks stopped. Nothing out for... still nothing.
hari.iyengar      10:31  Pause Full (G1 Compaction Pause) 2914.3ms.
hari.iyengar      10:31  Two point nine seconds. On my last desk, that was a career.
naveen.naidu      10:31  Here it's a Monday.
kumud.patil       10:32  acks back. backlog draining. support says CHAKRAEV prices froze then
                         jumped. market buys filling way above the screen price
shankar.agarwal   10:32  Bhavesh just called. He says our risk check takes two seconds and he's
                         widened to a rupee fifty. A RUPEE FIFTY. He was at ten paise.
sahana.s          10:33  Volatility pause on CHAKRAEV, 5 min, under the venue rule. Sequenced
                         HALT went in at 10:33:00.
naveen.naidu      10:34  Two separate things, I think. (1) GC pauses on shard-3. (2) Dhara's acks
                         slow even between pauses. Hari on (1), Sahana on (2)?
sahana.s          10:34  Taking (2). pg_stat_activity first.
hari.iyengar      10:35  Before anyone asks: I signed this engine off. "Fine at 50 orders a
                         second." We're at 38,000. This one's on my review.
naveen.naidu      10:35  Noted. And the system let you. Keep going.
nirmala.chawla    10:36  "Tvara filled me at a fake price" is trending. I need to know if any fill
                         was worse than a limit, or against a book that didn't exist.
shankar.agarwal   10:38  Tell me in one sentence whether we cheated anyone.
sahana.s          10:38  Not yet. Give me 20 minutes and a replay.
gw.oncall         10:39  the 09:05 tvara-core release changed the TBX session handler. roll back?
naveen.naidu      10:39  Cheap to try. Rolling back. Watching shard-3.
sahana.s          10:41  Found (2). 412 sessions waiting on one row: accounts 7700412. Dhara's
                         CHAKRAEV desk. Every order from that account queues on one lock.
naveen.naidu      10:45  Rollback done 10:40. Second Full GC at 10:44:52, 2,310 ms. Not the release.
hari.iyengar      10:47  JFR: 1.4 GB/s allocation. 18% is debug logging that formats strings even
                         when debug is off. Turning it off by config. No restart needed.
hari.iyengar      10:52  Debug off. Allocation 1.15 GB/s. Better. Not enough.
sahana.s          11:02  Replay of 10:31:04 to 10:31:15 done. Every fill at the true book at its
                         seq. Zero fills worse than limit. Market orders have no limit.
shankar.agarwal   11:03  So the answer to my sentence is...
nirmala.chawla    11:03  "No. Their screens were frozen, and market orders fill at whatever the
                         book holds." I'll write the paragraph.
```

The handle `gw.oncall` belonged to the gateway team's on-call engineer; the post-mortem thanked them for the rollback suggestion, which was a sensible thing to rule out.

## 4 · Live debugging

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

Bimodal: most orders take 2 ms, a few wait seconds, and the spikes repeat every 3.6 s on one shard only. Something periodic is stopping it.

### Step 2 · The garbage-collection log

The engine runs with `-Xlog:gc*` to a rotating file.

```plaintext
[10:30:58.214][gc] GC(41188) Pause Young (Normal) (G1 Evacuation Pause) 21980M->19410M(24576M) 31.402ms
[10:31:01.806][gc] GC(41189) Pause Young (Normal) (G1 Evacuation Pause) 22104M->20988M(24576M) 84.917ms
[10:31:04.190][gc] GC(41190) Pause Young (Normal) (G1 Evacuation Pause) (Evacuation Failure) 24310M->24102M(24576M) 182.551ms
[10:31:07.103][gc] GC(41191) Pause Full (G1 Compaction Pause) 24390M->11872M(24576M) 2914.311ms
summary 10:00-10:31: young pauses p50 28 ms, p99 85 ms, every 3.6 s
```

Read it bottom up. The last line is a **Full GC**: G1 gave up on its incremental approach and compacted the whole 24 GB heap in place, with every application thread stopped, for **2,914 ms**. The line before shows why: an `(Evacuation Failure)`. G1 copies live objects out of the regions it collects into free regions; when it can't find enough free space to copy into, evacuation fails, and the next step is the slow fallback. Oracle's G1 tuning guide describes exactly this sequence, and says that reducing old-generation allocation can work better than tuning the VM.

Why did old-generation space run out? Because objects that should have died young didn't quite. At 38,000 messages a second, an order's `BigDecimal`s, events and book nodes lived long enough, while queued behind other work, to survive a young collection or two and get promoted. The heap's live set climbed from about 19 GB to 24 GB in nine seconds.

And the period of the spikes: a young generation of about 5 GB, filled at 1.4 GB a second, triggers a young collection every 5 ÷ 1.4 ≈ **3.6 s**.

> **Wait, why this?** *"Why not just tune G1? Bigger heap, lower pause target, done by lunch."* — Kumud
>
> **Reasoning and trade-offs:**
> - **The pause target is a wish.** `-XX:MaxGCPauseMillis` is, in Oracle's words, a soft goal; G1's default target is 200 ms. G1 tries to meet it by collecting less each time, which makes it more likely to fall behind and hit the Full GC fallback anyway.
> - **A bigger young generation makes pauses rarer, not shorter.** Collections happen less often, but each one has more to scan and copy, so pauses grow. A bigger total heap pushes the Full GC further away and makes it longer when it comes.
> - **The allocation rate is the disease.** 1.4 GB a second of garbage at 38,000 messages means 37 KB per message. At twice the flow, any tuning that survives today fails tomorrow. Cut allocation and every collector looks good.
> - **When the alternative wins:** throughput services where 100 ms pauses are invisible: reports, batch jobs, statement generation. There, tuning G1 for throughput is exactly right, and a garbage-free rewrite would be wasted effort.

### Step 3 · Where the garbage comes from

JFR's allocation profile, from a 60-second recording on shard-3 at 10:47, gave the table in Section 2: `BigDecimal` and `String` 31%, events and JSON 27%, debug logging 18%, book nodes and boxing 14%, snapshot lists 10%. The flame graph of allocation had one surprise: a wide tower under `String.format`, called from `log.debug`, on a code path where debug logging was switched off. That was 18% of all allocation for log lines nobody would ever read.

Hari turned debug logging off entirely by config at 10:52; with no log call left on the path, the formatting stopped too. Allocation fell to 1.15 GB a second. Young collections came every 4.3 s instead of 3.6. Still a Full GC waiting to happen, but further away.

### Step 4 · Is it safepoints instead?

A stopped JVM isn't always the collector's fault. Threads must reach a *safepoint* before any stop-the-world operation, and a thread in a long loop without safepoint checks can hold everyone else up. Hari checked with `-Xlog:safepoint`:

```plaintext
[10:31:07.101][safepoint] Safepoint "G1CollectFull", Time since last: 2911842 ns,
                          Reaching safepoint: 384112 ns, At safepoint: 2914311420 ns, Total: 2914695532 ns
summary 10:00-10:45: time to safepoint p50 0.08 ms, p99 0.4 ms, max 1.1 ms
```

Reaching the safepoint took 0.4 ms at p99. The time was spent *at* the safepoint, collecting. Ruled out.

### Step 5 · Dhara's lock

Sahana's half. Between pauses, Dhara's acknowledgements were still slow.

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

Four hundred and twelve sessions waiting, all for one row: **account 7700412**, Dhara's CHAKRAEV desk. Each order holds the row lock for about 1.2 ms (read, check, reserve, insert, commit). One row can therefore process at most 1 ÷ 0.0012 = **833 orders a second**. The desk wanted to send 5,400.

So why didn't the queue grow forever? Because Dhara's own systems cap orders in flight at 1,600 per account. By Little's law, with 1,600 in flight and 833 a second completing, each order waits 1,600 ÷ 833 ≈ **1.9 s**. That's exactly the p99 Bhavesh complained about, and exactly why he widened his spread: a market maker who can't cancel a stale quote for two seconds has to quote wider to stay safe.

### Step 6 · Did anyone get a stale fill?

The question everyone outside the war room was asking. Sahana replayed the journal from 10:31:04 to 10:31:15 into a fresh engine and compared every fill with the book at its `seq`.

```plaintext
$ tvara-replay --from-ts 10:31:04 --to-ts 10:31:15 --shard 3 --check fills,limits
inputs replayed:            418,277
fills:                      61,904
fills at price != book at seq:   0
fills worse than limit:          0
market orders filled:        3,118   (max distance from last trade before pause: +7.8%)
output hash matches production:  yes
```

Zero fills worse than their limit. Zero fills against a book that didn't exist. The engine was correct.

Here's what happened to one customer, the one in the first trending post. Their screen showed CHAKRAEV at **₹412.00**: the last price before the engine paused, frozen on screen. They sent a **market buy for 100 shares**. Their order joined a queue behind about 110,000 messages that had piled up during the pause, many of them other people's buys. When their order's turn came, those buys had already lifted all the offers near ₹412. Their market order, which by definition has no limit, walked up the book and filled at an average **₹438.20**, the last shares at **₹444.10**, 7.8% above the frozen price.

The book wasn't stale. Their screen was, and their order type said "any price".

### Red herring: the 09:05 deploy

At 10:39 the gateway team's on-call engineer pointed out that a `tvara-core` release had gone out at 09:05, changing the TBX session handler. A deploy on the morning of an incident is always worth checking, and it was cheap to roll back.

1. **The timeline didn't fit.** The release had run for 85 minutes without pauses before order flow peaked.
2. **The rollback didn't help.** It finished at 10:40. The second Full GC came at 10:44:52.
3. **The pauses were in the wrong place.** The GC log was from the engine host. `tvara-core` runs on different hosts, and its own GC log showed young pauses under 20 ms all morning.

**Ruled out.** The release went back out that evening.

### The root cause

Hari wrote the first line, as he'd promised: **"Match v2 allocated 37 KB per message. At 38,000 messages a second, G1 fell behind and stopped the engine for 2.9 s."** Sahana wrote the second: **"Risk reserved buying power with a row lock per order, so one account was capped at 833 orders a second."**

**Retail acknowledgement p99 (6.1 s at the peak minute):**

| Cause | Share |
|---|---|
| Full GC pauses | 47% |
| Backlog drain after the pauses | 37% |
| Young GC pauses | 8% |
| Network, gateway and risk for retail accounts | 8% |

**Dhara's acknowledgement p99 (1.9 s, outside GC windows):**

| Cause | Share |
|---|---|
| `accounts` row-lock wait on 7700412 | 89% |
| Everything else | 11% |

The backlog arithmetic: during a 2.9 s pause, 38,000 × 2.9 = **110,200** messages queue. When the engine restarts, it processes about 60,000 a second while 38,000 keep arriving, so the backlog drains at 22,000 a second and takes 110,200 ÷ 22,000 ≈ **5.0 s**. The unluckiest order waits about 2.9 + 5.0 = **7.9 s**. The pause was under three seconds; the damage lasted nearly eight.

Nirmala's paragraph, sent to all 2,140 customers who complained and to the regulator:

> *At 10:31 on Monday, a pause in our matching system delayed CHAKRAEV orders by up to eight seconds, and many customers' screens showed a price that had stopped updating. Every order was matched against our live order book in the order we received it. Every limit order filled at its limit price or better; we have checked every trade. Market orders, which accept any available price, filled at the prices available when they reached the book, which were higher than the frozen screens showed. We are changing market orders so that they cannot fill more than 5% away from the last trade.*

Shankar read it twice. "On the floor, a market order in a fast market was a gift to the other side. We knew that. Our customers don't."

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 10:33 | CHAKRAEV 5-minute volatility pause, a sequenced HALT under Tvara's rule (modelled on the US limit up-limit down mechanism) | Angry traders; a precedent everyone will now expect |
| 10:52 | Debug logging off by config: allocation down 18% | Less detail for the post-mortem |
| 11:20 | Dhara's CHAKRAEV desk moved to a pre-funded fast lane: an in-memory credit line of ₹50 crore, reserved up front, checked without touching PostgreSQL | Manual credit exposure; a special case for one client that others will ask for |
| 12:40 | Market orders become limit orders at ±5% of the last trade (a collar) | Some market orders now don't fill completely |
| 13:10 | App shows "price as of 10:31:04.2, 3.1 s ago" and greys quotes older than 1 s | None |
| 15:45 | After the close: restart all engines on JDK 21 with generational ZGC; rebuild state by journal replay | About 20% more CPU and twice the memory; ZGC needs headroom |

The collar, in the order path. A market buy becomes an immediate-or-cancel limit order 5% above the last trade, rounded down to the tick:

```java
// tvara-core, 12:40 hotfix: no order may walk the book more than 5% from the last trade
if (o.type() == MARKET) {
  long last = lastTrade.get(o.symbolId());                       // paise
  long collar = o.isBuy() ? last * 105 / 100 : last * 95 / 100;
  collar = o.isBuy() ? roundDownToTick(collar) : roundUpToTick(collar);
  o = o.asLimit(collar, Tif.IOC);                                 // unfilled remainder is cancelled
}
```

With the collar, the customer who saw ₹412.00 would have had a limit of ₹432.60, filled only the shares offered up to it, and had the rest cancelled. A partial fill is annoying; a fill 7.8% above what you expected is a broken promise.

The 15:45 restart flags:

```bash
# Match v2 on JDK 21, generational ZGC (15:45 restart)
java -XX:+UseZGC -XX:+ZGenerational \
     -Xms48g -Xmx48g -XX:+AlwaysPreTouch \
     -Xlog:gc*,safepoint:file=/var/log/tvara/gc.log:time,uptime:filecount=20,filesize=100m \
     -jar tvara-match.jar --shards 4
```

ZGC does its expensive work concurrently, and Oracle's guide says it doesn't stop application threads for more than a millisecond, with pause times independent of heap size. The catch is headroom: it needs free heap to keep allocating while it collects, hence 48 GB instead of 24. `-XX:+AlwaysPreTouch` touches every heap page at start-up, so the first busy minute doesn't pay for it. In JDK 21, generational ZGC had to be switched on with `-XX:+ZGenerational`; Oracle's ZGC guide says that from JDK 24 ZGC is only generational and the option is gone, so check the docs for your JDK.

The replay rebuilt every book from the journal: 41M inputs in 3 min 40 s. Tuesday opened with no pause over a millisecond. It was a tourniquet: allocation was still over 1 GB a second.

### Phase B · The permanent fix

Hari asked to own Match v3 himself. Nobody argued.

**Design goals:**

1. **A garbage-free hot path.** Steady-state allocation in the engine measured in megabytes a second, not gigabytes.
2. **No shared row on the order path.** Risk decisions happen in memory, sequenced, and the database learns about them afterwards.
3. **Separate processes with one job each.** Parsing, risk, sequencing and matching fail and scale separately.
4. **Measure p99.9.** The sticky note on Hari's monitor, "p99.9 or it didn't happen", becomes a release gate.

**1. Four processes.**

- **`tvara-gw`**: parses and authenticates REST, WebSocket and TBX; per-session throttles. Retail JSON becomes the same binary record that TBX already uses.
- **`tvara-risk`**: in-memory pre-trade risk (below).
- **`tvara-seq`**: sequences, journals and replicates every input to a hot standby in DC1.
- **`tvara-match`**: one thread per shard, garbage-free.

**2. The ring buffer.** Each shard gets a Disruptor-style ring of **2^20 = 1,048,576 slots of 128 bytes**, pre-allocated at start-up: 128 MiB. The [Disruptor intuition section](#fin-matching-engine/h-the-lmax-disruptor-intuition) explains the idea; here's Tvara's wiring.

- The sequencer is the single writer. It claims the next slot, copies the 128-byte input into it in place, and publishes the slot's sequence number.
- Two consumers read in parallel: the **journaler** (batched writes to local NVMe) and the **replicator** (to the hot standby).
- The **matcher** waits behind a barrier on both. It processes slot *n* only when the journaler and replicator have both passed *n*, the same order LMAX described: journal and replicate before the business logic sees an input.
- The matcher **busy-spins** on the cursor on an isolated core, trading a whole CPU for latency. The archiver, which copies old journal segments to object storage, **blocks** on a condition variable instead, because it doesn't matter if it's a millisecond late. The Disruptor paper describes exactly this choice.

Ring slots are reused, never freed, so to the collector they're immortal and cost nothing per message. With a power-of-two size, the slot for sequence *s* is `s & (size − 1)`, a mask rather than a division. LMAX's paper measured a three-stage pipeline at a mean of 52 ns per hop against 32,757 ns for Java's `ArrayBlockingQueue`; Tvara's own numbers are below.

The journal record grows from 64 to **128 bytes**, two cache lines. It adds four fields the season will need: **term** (which leader wrote this), **config epoch**, the **gateway receive timestamp** (for latency measurement, never ordering), and the **risk reservation ID**.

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

- Prices are `long` paise, symbols are `int` IDs. No `BigDecimal`, no `String` keys.
- Fees use integer arithmetic: 3 basis points of a 4,300,000-paise notional is 4,300,000 × 3 ÷ 10,000 = 1,290 paise, rounded up.
- Each price level is an intrusive doubly linked list of pooled orders.
- A price ladder is an array indexed by tick offset from a reference price, with a primitive-keyed map for anything off the ladder.
- Output events are encoded in place into an output ring in a compact binary format, in the spirit of SBE.
- Logging writes binary records to a ring drained by a separate thread, which formats them later.

**4. `tvara-risk`: in-memory, sequenced, partitioned.** Sixteen partitions by `hash(account_id)`, each a single-threaded state machine with its own journal, exactly like a matcher shard. State per account: `available`, `reserved`, and positions.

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

A buy of 100 at a limit of ₹430.00 reserves 100 × ₹430.00 × 1.0003 = **₹43,012.90**. A fill converts part of the reservation into a position; a cancel or expiry releases the rest. Fills reach risk as sequenced events, so its state is deterministic and replayable. Each partition snapshots every 10 minutes, and `tvara-post` updates PostgreSQL asynchronously. Dhara's CHAKRAEV desk is now one entry in one partition's memory, checked in microseconds, with no lock anywhere.

> **Wait, why this?** *"If risk lives in memory, what happens when that process dies? My credit line can't evaporate."* — Bhavesh
>
> **Reasoning and trade-offs:**
> - **It's journaled and sequenced, like the engine.** Every input to a risk partition is written to its journal before it's applied. Restart means: load the last 10-minute snapshot, replay the journal since, and the state is exactly what it was, to the paisa.
> - **A hot standby follows the same journal.** If the primary dies, the standby has already applied every input and takes over in about a second, not a ten-minute replay.
> - **The database still gets everything,** asynchronously, for statements and the regulator, a few milliseconds behind.
> - **The cost:** risk is now a stateful service the team must run like the engine, and a bug in its replay logic would be serious. Phase B adds a nightly replay check for risk too.
> - **When the alternative wins:** a database-backed check is fine when each account sends a few orders a minute and the latency budget is in milliseconds. Most brokers' back offices look like that.

**5. ZGC everywhere.** The engine's steady-state allocation is now **6 MB a second**, so the collector has almost nothing to do there. The gateways and risk still allocate, and ZGC keeps their pauses under a millisecond.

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

One input through the ring:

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

And a risk reservation's life:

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

**Rehearsal, six weeks later.** The frenzy day's journal, 41M inputs, replayed at twice speed, peaking at **76,000 messages a second**:

| Measure | Result |
|---|---|
| Engine ack, sequencer in to ack out | p50 18 µs, p99 92 µs, p99.9 310 µs, max 1.4 ms |
| ZGC maximum pause | 0.4 ms |
| Risk check | p99 9 µs |
| Dhara's account, sustained | 15,000 messages a second |
| In-region end-to-end | p99 0.9 ms |
| Shard-3 busy | 41% |

Under the sticky note's "p99.9 or it didn't happen", Hari wrote "310 µs".

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why not rewrite the engine in C++ or Rust and be done with garbage collection?

*Asked by Shankar.*

**Reasoning and trade-offs:** The problem was allocation and design, not the language. Match v2 created 37 KB of objects per message; a C++ engine written the same way would call the allocator just as often and suffer fragmentation and allocator locks instead of GC pauses. Garbage-free Java is a known path: LMAX built its exchange on a single Java thread, and the Disruptor paper explains why pre-allocated rings are effectively immortal to the collector. A rewrite would cost about a year and throw away a replay-verified engine and its tests. The team keeps Java and changes the design. A systems language wins when you need nanosecond tails, control over memory layout beyond what the JVM gives, and a team that already writes it well. Tvara may get there; this isn't that day.

### Q2. Were customers filled at stale prices?

*Asked by Nirmala, for the record.*

**Reasoning and trade-offs:** No. Every fill matched the true book at its sequence number: the replay proved zero fills worse than limit and zero fills off the book. What was stale was the screen, frozen during the pause. Market orders accept any price, so they filled where the book was when they reached it. That's the honest answer, and the honest product fix: collar market orders at ±5%, show every price's age, and grey prices older than a second. The second half of "Not a paisa worse", no fill from a stale book, held. The first half, no fill worse than your limit, needs a limit, which is why a market order now gets one.

### Q3. Why a ring buffer instead of a queue?

*Asked by Kumud.*

**Reasoning and trade-offs:** A typical queue allocates a node per message, uses locks or compare-and-swap on shared head and tail pointers, and lets producers and consumers contend for the same cache lines. A pre-allocated ring has one writer per slot, no allocation per message, and consumers that track their own sequence, so they never write to shared state. It also gives batching for free: a consumer that falls behind can process everything up to the cursor in one go. The cost is a fixed capacity you must size in advance, and an API less obvious than `put` and `take`. A bounded queue or channel is simpler and plenty below about 10,000 messages a second, where its overhead is noise.

### Q4. Why run ZGC everywhere if the engine is now garbage-free?

*Asked by Sahana.*

**Reasoning and trade-offs:** Belt and braces. The matcher allocates 6 MB a second, but the gateways parse JSON, risk keeps account objects, and every process has code paths nobody has profiled under a frenzy. ZGC keeps any remaining pauses under a millisecond, whatever the heap size. The cost is real: about 20% more CPU and much more memory headroom, because ZGC must keep allocating while it collects. If the engine's heap is small and allocation is almost zero, G1 or a simpler collector might do equally well with less overhead, and that's worth measuring. For a service whose p99 is someone's spread, the team buys the insurance.

## 7 · The cliffhanger

**Seven months later. Year 2, Month 11. A Thursday, 15:40. Lower Parel.**

Match v3 has run for five months without a pause over a millisecond. Dhara's spreads on CHAKRAEV are back to ten paise. Bhavesh sent a box of sweets with a card that just said "p99.9".

Kumud is reading the peak-minute dashboard from that afternoon.

```plaintext
ENGINE · Match v3 · shard busy time (peak minute)
  shard-1  12%   shard-2   9%   shard-3  71%  ← CHAKRAEV + 49 symbols
  shard-4  11%   shard-5  14%   shard-6  10%   shard-7 9%   shard-8 13%
```

Seven shards loafing; one at 71%. CHAKRAEV is still the busiest stock on Tvara, and it still shares a thread with 49 others because symbols were spread across shards by count. She writes on a fresh page: *"Equal symbols per shard isn't equal work per shard. Why do we place by count?"*

Then the brass bell rings, twice.

"**Tvara 24x7!**" Shankar announces. "Crypto trading. Eight weeks from today. A hundred and twenty pairs: BTC-INR, ETH-INR, and a community-voted listing." He grins. "The community has voted for a meme coin. **LDOO-INR.** Laddoo coin. And the target is ten million accounts."

Naveen looks at the brick. "Twenty-four hours a day."

"Seven days a week," says Shankar.

Bhavesh Mehta, on speaker for the weekly call, is quiet for a moment. "Twenty-four hours," he says. "When do your engineers sleep?"

Kumud looks back at shard-3's 71%.

**→ Next: [Chapter 4 · The Hot Core](#sc-s4-c4)**

## The maths, step by step

**1. Traffic.** Order messages 14,000 + 17,000 + 7,000 = **38,000** a second; plus REST 9,000 = **47,000 RPS**. Sources: 29,000 (market makers and algos) + 9,000 (retail) = 38,000. CHAKRAEV 21,000 ÷ 38,000 = **55%**. Read/write 9,000 : 38,000 = 1 : 4.2.

**2. Bandwidth.** Market data: 140,000 × 15 = 2.1M messages a second × 90 B = 189 MB/s × 8 = **1.51 Gbit/s**, about 63 Mbit/s for each of 24 pods. Inbound: 38,000 × 200 B = 7.6 MB/s × 8 = **60.8 Mbit/s**.

**3. Allocation per message.** 1.4 GB/s ÷ 38,000 = **36.8 KB**, about 37 KB per message.

**4. Young GC frequency.** Young generation about 5 GB ÷ 1.4 GB/s = **3.6 s** between collections. After debug logging was turned off: 5 ÷ 1.15 = 4.3 s.

**5. The pause and its backlog.**

- Queued during a 2.9 s pause: 38,000 × 2.9 = **110,200** messages.
- Drain rate: 60,000 capacity − 38,000 arriving = **22,000 a second**.
- Drain time: 110,200 ÷ 22,000 = **5.0 s**.
- Worst wait: 2.9 + 5.0 = **7.9 s**. The observed maximum was 7.84 s.

**6. The row lock.** 1.2 ms per order: 1 ÷ 0.0012 = **833 orders a second** per account. Dhara's desk wanted 5,400: utilisation 5,400 × 0.0012 = **6.5**. With 1,600 orders in flight: 1,600 ÷ 833 = **1.9 s** per order (Little's law).

**7. The customer's fill.** Screen ₹412.00; average fill ₹438.20, which is (438.20 − 412.00) ÷ 412.00 = **6.4%** above; worst share ₹444.10, (444.10 − 412.00) ÷ 412.00 = **7.8%** above. With a 5% collar: 412.00 × 1.05 = **₹432.60** limit.

**8. The ring.** 2^20 × 128 B = 1,048,576 × 128 = 134,217,728 B = **128 MiB** per shard.

**9. The reservation.** 100 × ₹430.00 = ₹43,000.00; fee 3 basis points = ₹12.90; reserved **₹43,012.90**.

**10. Journal and cost.** Frenzy day at 128 B: 41M × 128 B = **5.2 GB**. Replay of 41M in 220 s is about **186,000 inputs a second** across 8 shards. Cost per account: $210,000 ÷ 1.05M = **$0.20 a month** (illustrative).

## In plain English

Picture a wedding caterer's kitchen on a big night. Plates come back dirty and pile up by the sink. Every so often the sink is full, and the head cook shouts "Stop!" Every cook stops cooking and washes until the sink is clear. Guests wait. When cooking restarts, there's a queue of orders, and the dishes go out in a rush. A guest who asked for "whatever's hot" gets whatever's left when their turn comes, which may not be what they saw on the buffet when they ordered.

Match v3 is a kitchen where plates never leave the conveyor. Each one is washed and reused in place, so the sink never fills and nobody shouts "Stop!" And "whatever's hot" now comes with a limit: nothing more than 5% above the menu price.

**Where the analogy breaks:** a kitchen can't know in advance how many guests will come, so it can't pre-wash exactly the plates it needs. A matching engine can: it pre-allocates a fixed ring and a pool of four million orders, and refuses work rather than allocating more. And a real cook can wash while others cook; ZGC does that too, which is why it needs spare plates (heap headroom) to work.

## Edge cases and exceptions

- **Pools run out.** Four million pooled orders per shard is a hard limit. A flood of resting orders beyond it must be rejected, not allocated, and the rejection has to be fair and visible.
- **The ring can fill.** If the matcher falls behind for long enough, 1,048,576 slots fill and the sequencer must stop accepting input. A full ring is a bounded queue doing its job, but someone must decide what customers see.
- **Busy-spinning costs a core per shard.** It's the right trade for the matcher, and wasteful anywhere else. Virtualised or shared hosts make it worse.
- **One hot symbol still shares a thread.** Shard-3 carries CHAKRAEV and 49 others. Garbage-free code made each message cheap; it didn't change placement.
- **Collars can leave orders unfilled.** In a genuinely fast market, a 5% collar means some customers get partial fills or none. That's the point, but it needs explaining in the app.
- **In-memory risk is only as good as its replay.** A bug that makes replay diverge from the live state would silently change buying power after a restart. The nightly replay check must cover risk as well as matching.
- **ZGC needs headroom.** Run it with too little free heap and it must stall allocating threads until it catches up, which looks a lot like a pause.
- **Reconnect storms after a freeze.** Frozen screens make customers force-close and reopen apps. Chapter 2's jittered reconnects matter more after an engine pause, not less.

## How to use this in an interview

This chapter is the "make it fast" part of a matching-engine or trading-system interview, and a favourite place for a bar-raiser to probe whether you understand tail latency rather than averages.

**Things to say:**

1. "I'd measure p99.9 and the maximum, not the mean. A 2 ms median with a 6-second p99 is a broken engine."
2. "Allocation is latency in a garbage-collected language. I'd pre-allocate rings and object pools, use primitives for prices, and encode output in place."
3. "Pre-trade risk lives in memory, partitioned by account, sequenced and journaled like the engine, with reservations released or converted by fill events."
4. "No shared database row on the order path. One account's orders would serialise on it."
5. "A market order needs a collar, or 'no worse than your limit' means nothing for it."

| Red flag | Strong answer |
|---|---|
| "Just add pods to the engine" | One book has one writer; make each message cheaper and place hot symbols on their own core |
| "Use a distributed cache for buying power" | In-memory, single-writer risk partitions with a journal; a remote cache adds a network hop and a consistency problem |
| "The customer saw a stale price, so we filled them at a stale price" | The book is never stale; screens can be. Prove it by replay, show price age, collar market orders |

**Bar-raiser follow-up:** *"Your engine is now garbage-free and fast. What's the next thing that will make p99.9 jump, and how would you see it coming?"*

**Answer:** Placement. Shards hold symbols by count, not by cost, so a hot symbol shares a core with dozens of others, and its busy time climbs toward 100% long before average utilisation looks worrying. I'd measure each symbol's cost (messages a second × microseconds per message), alert on any shard core above about 50% at the trailing peak, and move hot symbols to dedicated cores with a sequenced handoff. I'd also watch ring occupancy: a ring that's sometimes 10% full at the peak minute is a queue starting to form. When the slowest core's utilisation passes 1, queueing time grows without limit, and no amount of garbage-free code saves you.

## Mini-challenges

> **Mini-challenge:** Suppose the Full GC had lasted 1.5 s instead of 2.9 s, with the same 38,000 messages a second arriving and an engine that processes 60,000 a second when running. How many messages queue during the pause, how long does the backlog take to drain, and what's the worst wait an unlucky order sees?

<details><summary>Answer</summary>

During the pause: 38,000 × 1.5 = **57,000 messages** queue. Once the engine restarts, it processes 60,000 a second while 38,000 keep arriving, so the backlog shrinks at 60,000 − 38,000 = 22,000 a second. Drain time: 57,000 ÷ 22,000 ≈ **2.6 s**. The worst wait is the pause plus the drain: 1.5 + 2.6 = **4.1 s**.

Notice the drain is longer than the pause. With the engine at 63% utilisation (38,000 ÷ 60,000), only 37% of its capacity is spare for catching up, so every second of pause costs 38,000 ÷ 22,000 ≈ 1.7 s of drain. The busier the system, the longer a pause echoes.

</details>

> **Mini-challenge:** If the risk transaction held the account row for 0.8 ms instead of 1.2 ms, what would be the most orders a second one account could send? Dhara's CHAKRAEV desk wants 5,400. What utilisation would that be, and is faster SQL a fix?

<details><summary>Answer</summary>

One row processes at most 1 ÷ 0.0008 = **1,250 orders a second**. Dhara's desk at 5,400 a second would be at 5,400 × 0.0008 = **4.3 utilisation**, still more than four times over capacity. The queue would still grow until Dhara's in-flight cap stopped it: 1,600 ÷ 1,250 ≈ 1.3 s per order instead of 1.9 s.

Faster SQL helps a little and fixes nothing. Any design where every order from one account serialises on one lock has a ceiling of 1 ÷ (lock hold time). To reach 5,400 a second you'd need a hold time under 0.185 ms, including the network round trip to the database. In-memory, single-threaded risk partitions, with no lock and a 9 µs check, remove the ceiling.

</details>

> **Mini-challenge:** Each Match v3 shard pre-allocates a ring of 2^20 slots of 128 bytes. How big is it? The engine's steady-state allocation is now 6 MB a second. If a 16 GB heap started empty and nothing were ever collected, how long would it take to fill?

<details><summary>Answer</summary>

Ring: 2^20 × 128 B = 1,048,576 × 128 = 134,217,728 bytes = **128 MiB** per shard, allocated once at start-up and reused forever.

Heap fill: 16 GB at 6 MB a second is 16,000 ÷ 6 ≈ 2,667 s, **about 45 minutes** (or about 45.5 minutes if you count 16 GiB as 16,384 MiB). Compare Match v2: at 1.4 GB a second, the same 16 GB would fill in about 11 seconds. The collector's job shrank by a factor of about 230, which is why ZGC's pauses on the engine became almost invisible: there's barely anything to collect.

</details>

## Check your understanding

1. **What does `(Evacuation Failure)` in a G1 log mean, and what usually follows it?**

<details><summary>Answer</summary>

G1 collects by copying live objects out of the regions it's cleaning into free regions. An evacuation failure means it couldn't find enough free space to copy into. It's usually followed by a Full GC, logged as `Pause Full (G1 Compaction Pause)`, which compacts the whole heap in place with every application thread stopped. On Tvara's 24 GB heap, that took 2,914 ms.

</details>

2. **What are the two halves of Tvara's "zero slippage" promise, and why didn't a market order break either of them?**

<details><summary>Answer</summary>

No fill worse than the order's limit, and no fill from a stale book. A market order has no limit, so the first half can't apply to it; it accepts any price. And it filled against the true book at its sequence number, which the replay proved, so the second half held. That's why Tvara now gives market orders a limit: a 5% collar.

</details>

3. **What happens if a `tvara-risk` partition's process crashes in the middle of the trading day?**

<details><summary>Answer</summary>

Its hot standby, which has applied every journaled input, takes over in about a second with identical state. If the standby were also lost, the partition would restart from its last 10-minute snapshot and replay its journal since then, arriving at exactly the same balances and reservations. Orders for accounts in that partition wait during the switch; no reservation is lost or doubled.

</details>

4. **What happens if Match v3's ring buffer fills up completely?**

<details><summary>Answer</summary>

The sequencer can't claim a free slot, so it stops accepting new input for that shard, and the gateway must reject or hold orders, with a busy response. Nothing is lost and nothing unbounded grows. It's a bounded queue doing its job. But it means the shard's matcher has fallen far behind, and every order already in the ring waits about the ring's length divided by the matcher's rate.

</details>

5. **For a broker's back-office system where each account places a few orders an hour, would you keep risk in PostgreSQL with row locks or build in-memory partitions? Why?**

<details><summary>Answer</summary>

Keep PostgreSQL. With a few orders an hour per account, a 1.2 ms row lock is invisible, and the database gives you transactions, durability and SQL for free. In-memory partitions bring a stateful service, journals, snapshots and replay checks, which is a lot of machinery for no benefit at that volume. Move risk into memory only when one account's order rate approaches the row lock's ceiling.

</details>

6. **Shankar asks whether to tune G1 (bigger heap, lower pause target) or invest in a garbage-free engine. Which do you choose for the matcher, and why?**

<details><summary>Answer</summary>

The garbage-free engine. G1's pause target is a soft goal, a bigger young generation makes pauses rarer but longer, and the 1.4 GB/s allocation rate grows with order flow, so tuning only delays the next Full GC. Cutting allocation to about 6 MB/s makes every collector's job trivial. Tune G1 instead for services where 100 ms pauses are invisible, such as reports.

</details>

7. **Quick calculation: a customer's screen shows ₹412.00. What is the 5% collar limit for a market buy, and what is it for a market sell?**

<details><summary>Answer</summary>

Buy: 412.00 × 1.05 = **₹432.60**, rounded down to the ₹0.05 tick, which it already is. Sell: 412.00 × 0.95 = **₹391.40**, rounded up to the tick, which it already is. The buy can't fill above ₹432.60 and the sell can't fill below ₹391.40; any unfilled remainder is cancelled immediately.

</details>

8. **Quick calculation: in Match v2, how much was allocated per inbound message at the peak, and how much is that per message in Match v3 at the same 38,000 messages a second?**

<details><summary>Answer</summary>

Match v2: 1.4 GB/s ÷ 38,000 = **about 37 KB** per message. Match v3: 6 MB/s ÷ 38,000 ≈ 158 bytes, **about 0.16 KB** per message, and most of that is background work like timers and metrics rather than the hot path. That's a reduction of more than 230 times.

</details>

## Key takeaways

- **Allocation is latency.** In a garbage-collected language, every object on the hot path is a future pause. Measure bytes per message.
- **A pause echoes.** The backlog after a pause takes longer to drain than the pause itself whenever the system is busy, so 2.9 s became 7.9 s.
- **Latency is a distribution.** A 2 ms median hid a 6.1 s p99. Measure p99.9 and the maximum, and make them release gates.
- **No shared row on the order path.** One account's orders on one lock have a hard ceiling of 1 ÷ lock hold time, whatever the hardware.
- **In-memory state is safe when it's sequenced and journaled.** Risk partitions replay to the paisa, just like the engine.
- **The book is never stale; screens can be.** Prove it by replay, show every price's age, and give market orders a collar so "not a paisa worse" means something.

## What next?

- **Next:** [Chapter 4 · The Hot Core](#sc-s4-c4). Tvara 24x7 launches, LDOO-INR lists on a Saturday night, and one coin takes over one core.
- **Deep dive:**
  - [Hot accounts, high-contention locking and inventory counters](#perf-m01/h-hot-accounts-high-contention-locking-and-inventory-counters-q19-q27)
  - [Slippage: what the order really cost](#fin-matching-engine/h-slippage-what-the-order-really-cost)
  - [The LMAX Disruptor intuition](#fin-matching-engine/h-the-lmax-disruptor-intuition)
  - [Pre-trade risk](#fin-risk-settlement/h-part-a-pre-trade-risk)
- **Challenge the team:**
  - Tvara's collar is 5% of the last trade. In a stock moving 22% in forty minutes, is that protecting customers or stopping them from trading? Who should choose the number?
  - Dhara got a pre-funded fast lane during the incident. Is it fair to give one market maker a different risk path, and how would you explain it to the regulator in one paragraph?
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
