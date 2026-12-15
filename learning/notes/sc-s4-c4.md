---
title: Tvara Exchange · Ch 4 · The hot core
track: The Scale Chronicles
date: 2026-12-15
summary: On the Saturday night a meme coin lists on Tvara 24x7, one symbol pins one engine core at 126% utilisation, 47 innocent books wait 10.8 seconds behind it, and a well-meant "fast cancel ack" tells 4,870 customers their orders were cancelled when the engine had already filled them.
---

## In short

Tvara runs 40 single-threaded engine shards, with symbols placed by consistent hashing, so each shard holds about the same **number** of books. On Saturday night the meme coin **LDOO-INR** lists. Within 90 seconds it carries 112,000 order messages a second, 61.5% of the venue, at 11 µs each instead of the usual 2.5 µs. Shard 17, which LDOO shares with ETH-INR and 46 other books, needs 1.26 seconds of work every second. Its ring fills in 42 seconds and every order waits 10.8 seconds. Meanwhile the gateway, trying to make cancels feel instant, answers "Cancelled" from its own cache while the real cancel waits in that queue. For 4,870 orders the engine fills first. The fix: place symbols by **cost**, not count; give hot books their own core and cheaper messages; let **only the engine** announce book outcomes; sequence every protection; and decouple post-trade through Kafka with idempotent consumers.

| Scale card | |
|---|---|
| Users | 10.4M accounts, 2.6M daily active, 900,000 concurrent at peak |
| Peak RPS | 310,000 API requests a second, of which 182,000 are order messages |
| Data | about 387 GB of journal a day; 2.9 TB a month archived after compression |
| Latency target | engine p99 under 200 µs; India end-to-end p99 under 10 ms |
| Monthly cost | about $1.6M (illustrative) |

**You'll learn:**

- why balancing partition **counts** isn't balancing **load**, and how to place by measured cost;
- how to compute utilisation, ring fill time and queueing delay for one overloaded core;
- why one order book can't be split across cores, and what you do instead;
- why a cancel is a **request**, and why only the owner of the book may say "Cancelled";
- why bands, halts and kill switches are sequenced inputs, and what that costs in an overload;
- where strong consistency must stop and eventual, idempotent consumers can take over.

> **Related tracks:** [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem) covers hot partitions in general. [Market protections](#fin-risk-settlement/h-part-b-market-protections) explains bands, halts and kill switches as a domain. [Pending, held and available balances](#fin-ledger/h-pending-held-and-available-balances) explains the two balances Phase B separates.

## Previously on Tvara

Chapter 3 ended on a dashboard: garbage-free Match v3 was fast, but shard-3 sat at 71% busy with CHAKRAEV and 49 other symbols while its neighbours idled near 10%. Shankar had just announced **Tvara 24x7**: crypto trading in eight weeks, 120 pairs including BTC-INR, ETH-INR and a community-voted meme coin, LDOO-INR, "Laddoo". Bhavesh asked when the engineers would sleep.

They mostly didn't. Hari spread the books across **40 shards on 10 hosts**, one core each, placed by consistent hash. The gateway team shipped a "fast cancel ack" because the cancel spinner tested badly. Kafka arrived as a first cut to feed the new crypto wallets. Tvara crossed 10 million accounts. Kumud's Why Book reached page 230. Tonight, at 21:00, Laddoo lists.

## 1 · The scene and the scale numbers

**Year 3, Month 2. Saturday, 20:52 IST. The Lower Parel office.**

The equity market closed five hours ago. The crypto market never does. Six people sit in the glass meeting room the team calls "the fishbowl": Sahana, Hari, Kumud, Naveen, and two engineers from the gateway team. Nirmala is dialled in from home, her red pen audible on paper. Shankar is at a cousin's wedding reception in Juhu. He promised to "keep one ear on it", which in practice means a phone face-up next to a plate of paneer tikka.

On the big screen: **LDOO-INR lists in 00:08:00**. The community vote had drawn 1.9 million ballots. Kumud had read the whitepaper twice and still couldn't say what the coin did.

Hari's chai timer reads 251,308,000 µs. He announces it to nobody.

"You know it's a meme coin," Naveen says, sliding the brick across the table so it faces him.

"I know it's 120 books on 40 cores with 40% headroom," Hari says. "A meme coin is just a book."

He will remember saying that.

| Metric | Value at 21:00–21:10 on listing night |
|---|---|
| Registered accounts | **10.4M**; DAU 2.6M; peak concurrent sessions **900,000** (21:00–01:00) |
| Instruments | 1,800 stocks (market hours only) + 120 crypto pairs (24/7). Tonight only the crypto books are open. |
| Peak API | **310,000 RPS** = order messages 182,000 + REST reads 104,000 + auth and session 20,000 + WebSocket control 4,000 |
| Order messages | new 64,000 + cancel 92,000 + replace 26,000 = 182,000/s. Order messages are 59% of API traffic. |
| LDOO-INR | **112,000 order msgs/s** = 61.5% of all order messages, within 90 s of listing |
| Read/write | REST reads 104,000 : order writes 182,000, about 1 : 1.75. Counting market-data pushes as reads, 9.9M : 182,000, about 54 : 1. **The hard part is one book's write rate.** |
| Market data out | 900,000 connections × 11 msgs/s = **9.9M msgs/s** × 70 B = 693 MB/s, about **5.5 Gbit/s**, on 160 `tvara-stream` pods |
| Inbound orders | 182,000 × 150 B average (TBX binary 64 B, retail JSON about 480 B) = 27.3 MB/s, about **218 Mbit/s** |
| Payloads | journal record 128 B; binary ack 48 B; market-data update 70 B; REST portfolio response about 2 KB |
| Engine | Match v3, **40 shards** (one core each) on 10 hosts; symbols placed by consistent hash (equal counts) |
| Shard 17 | LDOO-INR + ETH-INR + 46 other symbols (48 books) |
| Cost per message | LDOO **11 µs** (thin book, sweeps about 9 levels, many fills, stop triggers, market-data encoding on the matcher thread); typical symbol 2.5 µs |
| Data | about 3.0B journal inputs a day × 128 B ≈ **387 GB/day**; archive compressed 4:1 ≈ 2.9 TB/month |
| Latency (normal) | engine ack p50 20 µs, p95 61 µs, p99 110 µs (target p99 < 200 µs); India end-to-end p50 3.2 ms, p95 6.4 ms, p99 8.7 ms (target p99 < 10 ms) |
| Latency (incident) | shard-17 symbols' ack **p99 10.8 s**; the other 39 shards normal |
| Availability | 99.99%, 24/7, about 4.3 minutes of downtime a month |
| Team | 140 engineers |
| Monthly cost | **$1.6M (illustrative)**, about a third of it gateways and edge |

**The business goal.** Crypto is already 38% of revenue, LDOO is the first listing the community chose, and the board is watching. **The spike:** the capacity plan assumed LDOO would look like a mid-sized pair, about 6,000 msgs/s. It was off by a factor of 18.7.

## 2 · The architecture before it breaks

Match v3 from Chapter 3 is still the heart: garbage-free, one thread per shard, a Disruptor-style ring of 2^20 slots in front of each matcher. What changed for Tvara 24x7 is the number of shards, how symbols find a shard, and what the gateway does on the way in.

```mermaid
flowchart LR
    Clients["App, Tvara Pro,<br/>API and TBX clients"] --> GW["tvara-gw<br/>160 pods, local order cache"]
    GW --> Risk["tvara-risk<br/>16 partitions, in memory"]
    Risk --> Seq["tvara-seq<br/>sequence and journal"]
    Seq --> Ring["Shard ring<br/>2^20 slots x 128 B"]
    Ring --> M17["Match v3 shard-17<br/>LDOO, ETH-INR, 46 more"]
    Ring --> Mx["39 other shards<br/>under 30% busy"]
    M17 --> Out["Output events<br/>ACK, FILL, CANCELLED, REJECT"]
    Mx --> Out
    Out --> MD["tvara-md and tvara-stream<br/>9.9M msgs/s to 900K sockets"]
    Out --> GW
    Out --> Post["tvara-post<br/>PostgreSQL projections"]
    Out --> Bridge["tvara-bridge"]
    Bridge --> Kafka["Kafka tvara.trades.v1<br/>96 partitions"]
    Kafka --> Ledger["tvara-ledger and tvara-wallet"]
```

The hot path for an LDOO order, numbered:

1. The app (or a market maker over 64-byte TBX) sends `NEW` to `tvara-gw`, which authenticates, throttles, records the order in its **local order cache**, and forwards.
2. `tvara-risk` (16 single-threaded partitions by `hash(account_id)`) reserves buying power: quantity × limit × 1.0003 for a buy.
3. `tvara-seq` gives the input its `seq` and writes it into the shard's ring; the journaler and replicator consume it in parallel, and the matcher reads it after both.
4. Shard-17's single thread matches it against LDOO's book and writes `ACK`, `FILL`s and market-data deltas to the output ring. **In Match v3 the matcher thread also encodes market data and execution reports.** Cheap for a typical book; not for one that sweeps nine levels per aggressive order.
5. Outputs flow to `tvara-md`, back to the gateway (which updates its cache), to `tvara-post`, and to `tvara-bridge`, which publishes to Kafka.

**Placement** is a consistent hash of `symbol_id` over 40 shards, 46 to 50 of the 1,920 instruments each. Hari chose it because it made resharding cheap: going from 8 to 40 shards moved only the symbols that had to move.

**The fast cancel ack.** This is the gateway's cancel path as shipped for the 24x7 launch. It's careful code, written for the common case.

```java
// tvara-gw: CancelHandler.java (shipped for Tvara 24x7, week 1)
public void onCancel(Session s, CancelRequest req) {
    CachedOrder o = orderCache.get(req.orderId());
    if (o != null && o.status() == Status.OPEN) {
        // UX: the "Cancel pending" spinner tested badly. Answer now;
        // the engine confirms in microseconds anyway.
        s.send(ExecReport.cancelled(o));                // customer sees "Cancelled"
        o.markCancelled();                              // the cache now agrees
        engine.forward(CancelInput.of(req));            // the real cancel
    } else {
        engine.forward(CancelInput.of(req));            // slow path: wait for the engine
    }
}

public void onEngineCancelReject(CancelReject r) {
    if (r.reason() == CxlRejReason.TOO_LATE_TO_CANCEL) {
        log.warn("engine rejected cancel after ack order={}", r.orderId()); // and nothing else
    }
}
```

The bet behind that code is "the engine answers in microseconds". On a healthy shard it does (p99 110 µs). The bet has no clause for a shard that answers in ten seconds.

> **Aha!** A hash balances keys, not the work each key brings. With 18 times the expected traffic at 4.4 times the expected cost, the hash did its job perfectly and the shard was still on fire.

## 3 · The mistake and the war room

### The mistake

There were two reasonable decisions, made months apart by different people, and tonight they met.

**The first was Hari's.** Consistent hashing balanced books per shard and needed no measurements. When he chose it, the busiest book, CHAKRAEV, needed about 60% of a core at its peak minute (most of the 71% on Kumud's dashboard), and no other book came close, so "equal count" and "equal load" looked close enough. The design had no input for one book that costs a whole core.

**The second came from the product team.** Testers who saw "Cancel pending" pressed Cancel again, then rang support; Shankar's ticket note said "cancels feel sluggish". The gateway team checked the engine's p99 (110 µs), judged their cache as good as the truth inside that window, and shipped a fast ack with a warning log for the rare "too late" case. In six weeks the warning fired 11 times.

The system allowed a component that does **not** own the book to announce what happened in the book, and allowed one symbol to consume a core that 47 other books depended on. Neither decision was careless. Tonight supplied the conditions both had assumed away.

### Live incident timeline

| Time | Event |
|---|---|
| 21:00:00 | LDOO-INR lists at a reference price of ₹3.2000. |
| 21:01:30 | 112,000 LDOO msgs/s. **Alert:** `ShardBusy shard-17 100% for 60s`. |
| 21:02:12 | Ring full on shard-17: 1,048,576 of 1,048,576. `tvara-gw` starts returning `SYSTEM_BUSY` for new orders on all 48 shard-17 symbols, including ETH-INR. Admitted orders wait about 10.8 s. |
| 21:03:00 | LDOO +38% in three minutes, to ₹4.4160. Stop orders and margin-account liquidation orders start to cascade on the thin book. |
| 21:05:00 | **Alert:** `KafkaLag tvara.trades.v1 consumer=tvara-ledger 4.2M`. Two engineers start on it. |
| 21:06:41.2 | Order O-77310452 (sell 2,500 LDOO at ₹4.1000) is cancelled by its owner. The gateway answers `CANCELLED` at once. |
| 21:06:49.9 | The engine fills O-77310452 in full against an aggressor sequenced about 2 s ahead of the cancel, still waiting in the ring. |
| 21:09:00 | LDOO −52% from its high, at ₹2.1197. |
| 21:11:00 | **CEO interruption:** Shankar joins the bridge from the reception, band music behind him: "Is ETH down because of a *laddoo*?" |
| 21:14:00 | Kumud joins gateway and engine logs on `order_id`: `CANCELLED` before `FILL`, 4,870 times. |
| 21:19:00 | Gateway stops admitting LDOO orders; sequenced `HALT LDOO-INR` sent. It takes effect at 21:19:11, after waiting its turn in the ring. |
| 21:24:00 | Fast cancel ack disabled by flag. The app shows "Cancel requested". |
| 21:40:00 | LDOO live on shard 41; routing table v58 → v59. Shard-17 back to 6% busy. ETH-INR p99 back to 38 µs. |
| 21:45:00 | A hot-config admin operation, written in the last 15 minutes, sets a ±10% price band on LDOO on the running engine. |
| 21:52:00 | LDOO resumes with the ±10% band and a 10 orders/s per retail account limit. |
| 23:30:00 | Final count: **4,870** orders told "Cancelled" were filled; 1,312 customers re-entered orders and doubled their exposure; about **₹3.85 crore** of fills (4,870 × an average ₹7,900). |

### The war room

```plaintext
#inc-ldoo-listing (created 21:01 by naveen.naidu)

[PagerDuty] TRIGGERED  #8812  tvara-match-prod
  ShardBusy shard-17      current: 100%   threshold: 85% for 60s
  ring occupancy:         2% and rising
  since: 21:01:30         assigned: naveen.naidu (the brick)

naveen.naidu       21:01  IC. Shard-17 at 100%. Ring filling. Every other shard under 30%.
                          Timestamps or it didn't happen: started 21:01:30, ring full ETA 42s.
kumud.patil        21:02  why is one coin on the same core as ETH?
hari.iyengar       21:02  because the hash put it there. the hash doesn't know what a laddoo is.

[PagerDuty] TRIGGERED  #8813  tvara-gw-prod
  RejectRate SYSTEM_BUSY  symbols: 48 (shard-17)   rate: 21,300/s
  top: LDOO-INR, ETH-INR, then 46 more

naveen.naidu       21:05  New one: KafkaLag tvara.trades.v1, tvara-ledger 4.2M behind.
naveen.naidu       21:06  Two people on Kafka. Hari, Kumud stay on shard-17.
nirmala.chawla     21:07  Support has 22 tickets: "I cancelled and it filled anyway".
                          Before anyone says it's the customers: is it?
shankar.agarwal    21:11  I'm at a wedding. My uncle trades ETH. He says ETH is "broken".
                          Is ETH down because of a LADDOO?
hari.iyengar       21:11  Yes. Same core. One coin, one core, one very sad ETH.
shankar.agarwal    21:12  On the floor we'd have shouted it out by now. Can we just halt the laddoo?
naveen.naidu       21:12  We can. The halt is a sequenced input. It joins the same queue. 10.8s to land.
shankar.agarwal    21:12  The HALT has to wait in line??
hari.iyengar       21:13  Everything waits in line. That's what makes it fair. And what makes it slow.
kumud.patil        21:14  found it. O-77310452: gw sent CANCELLED 21:06:41.2. engine FILL 21:06:49.9.
                          engine sent CANCEL_REJECT TOO_LATE_TO_CANCEL at 21:06:52.1. gw logged a warning.
kumud.patil        21:14  query says 4,870 orders like this. all on shard-17 symbols.
nirmala.chawla     21:15  So we told 4,870 people something that wasn't true.
sahana.s           21:15  The gateway told them. The book never did. Flag goes off now.
hari.iyengar       21:15  It's not Kafka. Lag started 3 minutes after the ring filled. It's one coin on one core.
naveen.naidu       21:16  Kafka team stand down. Bridge reads output async; it can't slow the matcher.
support.lead       21:17  could the cancel/fill timestamps just be out of order? clock skew?
naveen.naidu       21:17  It's never the clocks. Both stamps came from the same sequencer.
naveen.naidu       21:19  Gateway gate closed for LDOO. HALT sent seq 2,904,113,880,412. Waiting.
naveen.naidu       21:19  HALT applied 21:19:11. Ring draining. We've built the world's most
                          expensive laddoo distribution network.
naveen.naidu       21:24  fast_cancel_ack=false everywhere. App now shows "Cancel requested".
bhavesh.mehta      21:26  (Dhara, shared channel) We pulled LDOO and ETH quotes at 21:02.
                          Your p99 is my spread, and tonight your p99 was ten seconds.
```

The brass bell on Shankar's desk stayed silent. Nobody would have rung it anyway.

## 4 · Live debugging

Naveen ran the incident; Hari and Kumud ran the investigation, in this order.

### Step 1 · Per-shard busy time and ring occupancy

If one shard is slow and the others aren't, the problem lives on that shard.

```plaintext
ENGINE · Match v3 · shard health · 21:02:30 (10 s window)
  shard   busy    ring used            ack p99     inputs/s
  ------  ------  -------------------  ----------  ---------
  s01      14%          212 / 1048576     71 µs       5,210
  ...
  s16       9%           88 / 1048576     58 µs       3,400
  s17     100%    1048576 / 1048576    10.8 s       97,060   <- capped at drain rate
  s18      11%          131 / 1048576     64 µs       4,120
  ...
  s40      14%          190 / 1048576     69 µs       5,640
  all other shards: busy 6% to 29%, ring under 0.1%
```

Shard-17's **97,060 inputs/s** isn't demand; it's the drain rate. Demand was 122,000/s, and the gateway rejected the difference.

### Step 2 · Per-symbol cost profile

Match v3 counts CPU cycles per message per symbol. Hari pulled shard-17's breakdown.

```plaintext
shard-17 · cost by symbol · 21:02:00 to 21:03:00
  symbol      msgs/s demand   µs per msg   share of core time
  LDOO-INR        112,000        11.0           98.0%  (of 1.257 s/s needed)
  ETH-INR           6,000         2.4            1.1%
  46 others         4,000         2.5            0.8%
  ----------------------------------------------------
  total           122,000        10.3 avg      1.257 core-seconds per second

LDOO 11.0 µs breakdown (sampled):
  match and book update                      2.3 µs
  market-data encoding (about 9 levels)     4.2 µs
  execution-report encoding (avg 3.4 fills) 2.1 µs
  stop-order scan (linear, 1,900 stops)     1.6 µs
  journal/output ring publish               0.8 µs
```

LDOO alone needed 1.232 core-seconds a second (112,000 × 11 µs): 123% of an empty core. ETH-INR wasn't the problem. ETH-INR was the hostage. "Every LDOO message is expensive," Hari said. "Nine levels a sweep, three or four fills, and we encode all of it on the matcher thread."

### Step 3 · The queueing arithmetic

Kumud did it on a whiteboard, then in the Why Book.

```plaintext
shard-17 queueing, 21:01:30 onward
  arrivals λ          = 112,000 + 6,000 + 4,000         = 122,000 /s
  work per second     = 112,000 × 11 + 10,000 × 2.5     = 1,257,000 µs
  mean service time S = 1,257,000 ÷ 122,000             = 10.30 µs
  capacity μ          = 1 ÷ 10.30 µs                    ≈ 97,060 /s
  utilisation ρ       = λ ÷ μ                           ≈ 1.26
  backlog growth      = 122,000 − 97,060                ≈ 24,940 /s
  ring fill time      = 1,048,576 ÷ 24,940              ≈ 42 s   (21:01:30 → 21:02:12)
  wait at a full ring = 1,048,576 ÷ 97,060              ≈ 10.8 s
```

(Kumud used the typical 2.5 µs for all 10,000 non-LDOO messages; ETH-INR measured 2.4 µs, which changes nothing that matters.)

When ρ is above 1 there's no steady state; the queue grows until something bounded stops it. The bounded ring meant a 10.8 s wait and explicit rejects, not an engine out of memory. Chapter 2's lesson held. But 10.8 s is an eternity on a book that moved 38% in three minutes.

> **Wait, why this?** *"Why can't we split LDOO's book across two cores? We split everything else."* — Kumud
>
> **Reasoning and trade-offs:**
> - **Price-time priority needs one total order per book.** Two cores sharing LDOO must agree which order came first before either can match. Agreement needs one decision point, which is one core again, plus a hop.
> - **Splitting by price range breaks on the first sweep.** If core A owns ₹3.00–₹3.50 and core B ₹3.50–₹4.00, a buy at ₹3.80 must walk levels on both: a cross-core transaction per sweep, the Chapter 1 double fill in a new costume.
> - **Splitting by account breaks the market:** two books, two prices for one coin.
> - **What works** is a dedicated core and cheaper messages: Phase B takes 11 µs to 3.1 µs, about 322,000 msgs/s per core.
> - **When the alternative wins:** different market designs. Pro-rata matching and periodic batch auctions allocate without strict time priority inside a short interval. That's a product and fairness decision, not a scaling trick.

[Determinism: why one thread beats many](#fin-matching-engine/h-determinism-why-one-thread-beats-many) has the full argument.

### Step 4 · The phantom cancels: joining the event logs

Kumud took one order ID from a support ticket and followed it through both systems.

```sql
-- gateway exec reports and engine outputs, both exported to the analytics store
SELECT g.order_id,
       g.sent_at        AS gw_cancelled_at,
       e.fill_ts        AS engine_fill_at,
       r.reject_ts      AS engine_cancel_reject_at,
       r.reason
FROM   gw_exec_reports g
JOIN   engine_fills    e ON e.order_id = g.order_id
JOIN   engine_cxl_rej  r ON r.order_id = g.order_id
WHERE  g.exec_type = 'CANCELLED'
  AND  e.fill_ts > g.sent_at
  AND  g.sent_at BETWEEN '21:00' AND '21:24';
```

```plaintext
 order_id     gw_cancelled_at  engine_fill_at   engine_cancel_reject_at  reason
 -----------  ---------------  ---------------  -----------------------  -------------------
 O-77310452   21:06:41.200     21:06:49.902     21:06:52.118             TOO_LATE_TO_CANCEL
 ...
 (4,870 rows)   LDOO-INR 4,312 · ETH-INR 391 · 46 others 167
```

All 4,870 have the same shape: gateway `CANCELLED`, then engine `FILL`, then an engine cancel reject with `TOO_LATE_TO_CANCEL`, which is FIX tag 102 (`CxlRejReason`) value 0 on an Order Cancel Reject. The engine told the truth. The gateway had already said something else.

```mermaid
sequenceDiagram
    participant C as Customer app
    participant G as tvara-gw
    participant Q as shard-17 ring
    participant M as Match v3 shard-17
    C->>G: CANCEL O-77310452 at 41.200
    G-->>C: CANCELLED from local cache at 41.201
    G->>Q: forward cancel, queued behind about 1M inputs
    Note over Q: an aggressive buy, sequenced about 2 s earlier, is ahead in the ring
    Q->>M: aggressive buy reaches the matcher at 49.9
    M-->>G: FILL O-77310452 2,500 at 4.1000
    G-->>C: FILL, after the app already said Cancelled
    Q->>M: the cancel reaches the matcher at 52.1
    M-->>G: CANCEL_REJECT reason TOO_LATE_TO_CANCEL
    G->>G: log warn, nothing else
    C->>G: customer re-enters a new sell order
```

### Step 5 · The gateway code

The fast-ack path in `CancelHandler.onCancel` (section 2) left a trail:

```bash
$ logcli query '{app="tvara-gw"} |= "engine rejected cancel after ack"' \
    --from="21:00" --to="21:25" | wc -l
4870
$ logcli query '{app="tvara-gw"} |= "engine rejected cancel after ack"' --since=1008h | wc -l
4881      # 11 in the previous six weeks, 4,870 tonight
```

Eleven warnings in six weeks had looked like noise. Each was a customer told "Cancelled" for an order that filled.

### Red herring: Kafka consumer lag

At 21:05, `KafkaLag tvara.trades.v1 consumer=tvara-ledger 4.2M` fired. Four million trades not yet in the ledger sounds like money.

```plaintext
$ kafka-consumer-groups --describe --group tvara-ledger
 PARTITION  CURRENT-OFFSET   LOG-END-OFFSET   LAG        CONSUMER-ID
 0          881,204,113      881,204,190      77         ledger-0
 ...
 41         902,118,447      904,019,903      1,901,456  ledger-41   <- Dhara account
 63         611,402,980      612,811,250      1,408,270  ledger-63   <- LDOO whale acct
 77         598,880,012      599,770,431        890,419  ledger-77   <- liquidation acct
 ...
 TOTAL LAG                                    4,201,662
```

Three of 96 partitions held the lag, each one busy account: the topic is keyed by `account_id`, so one account's trades stay in order on one partition. Ruled out on three pieces of evidence:

1. **Order of events.** Shard-17 hit 100% at 21:01:30 and its ring filled at 21:02:12. The lag started at 21:05, three minutes later. A cause can't start after its effect.
2. **Direction of flow.** `tvara-bridge` reads the engine's output after the fact. No path leads from a consumer back to the engine.
3. **The other 39 shards** fed the same topic and were healthy.

The lag was real and delayed statements by minutes: a symptom of the fill burst plus per-account skew, logged as a separate action.

### The root cause

**The 10.8-second wait** came from placing symbols by count. One symbol's demand (112,000 msgs/s) multiplied by its cost per message (11 µs) needed 1.23 cores, and it shared its one core with 47 other books.

| Shard-17 ack p99 of 10.8 s, incident window 21:00–21:19 | Share of shard-17's busy time |
|---|---|
| LDOO-INR load on a shared core | **92%** |
| ETH-INR and the 46 other books | **8%** |

Over the whole window, including the 90-second ramp, LDOO took 92% of the core; in the peak minute, 98%. The 47 other books needed a few per cent of one core and got a 10.8-second wait.

**The phantom cancels** came 100% from the gateway's fast-ack path. All 4,870 fills happened against the true book at their sequence numbers, at their limits or better. What failed was the message, not the match: the gateway's cache was a stale copy of the book, and it made a decision from that copy.

| Phantom cancels | Count | Share |
|---|---|---|
| Gateway answered `CANCELLED` from cache; engine filled first | 4,870 | 100% |
| Engine filled after a confirmed engine cancel | 0 | 0% |
| Clock skew | 0 | 0% |

Nirmala's paragraph for the regulator ended: *"The confirmations were wrong; the trades were not. Every trade executed at or better than its order's limit price."*

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 21:19 | Gateway stops admitting LDOO orders; sequenced `HALT LDOO-INR` | Angry community. The halt took 11 s to land, queued behind the backlog. |
| 21:24 | `fast_cancel_ack=false`: the app shows "Cancel requested" until the engine answers | Cancels visibly take a moment. On a healthy shard, about 3 ms end to end. |
| 21:28–21:40 | Move LDOO to spare shard 41: snapshot, load, routing v59 | Manual, 12 minutes, five engineers. Not repeatable at 3 a.m. |
| 21:45 | **Hot-config admin operation** (a JMX operation written in 15 minutes by Hari and an ops engineer) sets LDOO's band to ±10% around the 5-minute reference price on the running engine, no restart | Changes the engine's memory directly. Not journaled, not replicated to the hot standby, not visible to replay. |
| 21:52 | Resume LDOO with the ±10% band; retail accounts limited to 10 LDOO orders/s | Throttled customers; three complaints from algo hobbyists |
| 23:30 | Honour all 4,870 fills (they're valid trades); compensate losses from re-entered duplicate orders, ₹1.12 crore (illustrative); regulator notification; letters to 4,870 customers | Cost; a written compensation rule for next time |

The flag, then the hot-config operation that went on at 21:45, which looked harmless and saved the night:

```bash
$ tvctl flags set tvara-gw fast_cancel_ack=false --all-pods --reason INC-8812
updated 160/160 pods  (config epoch gw-cfg-311)
```


```java
// tvara-match: AdminOps.java (21:31, INC-8812)
@ManagedOperation(description = "Emergency: set price band on a live book")
public String setBand(String symbol, int bandBps) {
    Book b = books.bySymbol(symbol);
    b.protections().setBandBps(bandBps);          // the leader's memory, right now
    return "band " + symbol + " = " + bandBps + " bps";
}
```

Kumud read it over Hari's shoulder and wrote one line in the Why Book: *"Why doesn't this go through the sequencer like a HALT does?"* Hari saw it. "Because it has to work in the next five minutes," he said. "We'll make it a sequenced command next week." That was true, as far as it went.

### Phase B · The permanent fix

Hari, Sahana and Naveen wrote Match v4 over the next three weeks.

**Design goals:**

1. No symbol can starve another: place by measured cost, no core planned above 50% busy.
2. Only the engine announces book outcomes.
3. Protections are sequenced inputs, so they replay.
4. Post-trade is decoupled and idempotent.
5. Moving a symbol is one sequenced command, not a 12-minute runbook.

**1. Cost-aware placement with `tvara-router`.** Each symbol's load is measured every hour as `msgs/s × µs/msg` at the trailing 7-day peak. A bin-packer keeps every core under 50% at that peak, and the eight most expensive symbols get dedicated cores. The routing table is versioned (v59, v60, …).

```yaml
# tvara-router placement policy (v4)
measure: { window: trailing_7d, statistic: peak_1m, cost: msgs_per_s * us_per_msg }
pack:
  target_core_busy: 0.50
  dedicated_top_n: 8
  listing_default: { dedicated_hours: 72, assumed_cost_us: 11.0 }  # new listings start alone
hysteresis: { move_only_if_core_busy_above: 0.60, min_hours_between_moves: 24 }
```

**2. A sequenced `MOVE`** (diagram below): snapshot at seq N on the old shard, load and verify on the new one, switch routing. About 40 ms of pause for that symbol; no human steps.

**3. Cheaper messages on hot books.** The matcher thread now only matches. Market-data and execution-report encoding move to downstream consumers of the output ring on their own cores, and stop orders are indexed by trigger price instead of scanned.

| LDOO cost per message | Before (µs) | After (µs) |
|---|---|---|
| Match and book update | 2.3 | 2.3 |
| Market-data encoding | 4.2 | 0 (moved off the matcher) |
| Execution-report encoding | 2.1 | 0 (moved off the matcher) |
| Stop-order scan | 1.6 | 0 (trigger-price index; the check is inside match) |
| Output ring publish | 0.8 | 0.8 |
| **Total** | **11.0** | **3.1** |

At 3.1 µs a core carries 1 ÷ 3.1 µs ≈ 322,000 msgs/s. Tonight's 112,000 would be 35% of a core.

**4. Cancel semantics: only the engine answers.**

> **Wait, why this?** *"Why can't the cancel button just say Cancelled? Customers hated the spinner, and on a normal day the engine answers in microseconds."* — Shankar
>
> **Reasoning and trade-offs:**
> - **The gateway doesn't own the book.** A cancel is a request. Until the book's single writer processes it, any order ahead of it in sequence can still fill the order.
> - **Microseconds on a normal day isn't a guarantee.** A 110 µs p99 became 10.8 s tonight. A design that's correct only while latency is low is wrong in a frenzy, when people cancel most.
> - **The honest states are cheap.** "Cancel requested", then "Cancelled" or "Too late, filled", usually within about 3 ms. The spinner was a design problem, not a correctness one.
> - **There's a public cautionary tale.** In the May 2012 Facebook IPO cross, Nasdaq let cancels arrive while the cross was being computed; each failed a validation check and forced a recalculation, and the system looped. More than 30,000 orders were stuck for over two hours.
> - **When the alternative wins:** when the gateway really is the owner. A stop order held at the gateway (or on the client) and never sent to the engine can be cancelled locally and truthfully, because no other writer can touch it.

The new cancel handler:

```java
// tvara-gw: CancelHandler.java (v4)
public void onCancel(Session s, CancelRequest req) {
    s.send(ExecReport.pendingCancel(req));        // OrdStatus Pending Cancel: "Cancel requested"
    engine.forward(CancelInput.of(req));          // the engine decides
}

public void onEngineCancelled(Cancelled c)      { sessions.of(c).send(ExecReport.cancelled(c)); }
public void onEngineCancelReject(CancelReject r) {
    sessions.of(r).send(ExecReport.cancelReject(r));   // tag 102 = 0, "Too late to cancel"
}
```

A replay invariant now runs on every replay: no `FILL` after `CANCELLED`, and no `CANCELLED` after a full fill, for the same order.

The order's states, as the app now shows them:

```mermaid
stateDiagram-v2
    [*] --> PendingNew
    PendingNew --> Open: engine ACK
    PendingNew --> Rejected: engine REJECT
    Open --> PartiallyFilled: FILL with leaves above 0
    PartiallyFilled --> PartiallyFilled: another FILL
    Open --> CancelRequested: customer presses Cancel
    PartiallyFilled --> CancelRequested: customer presses Cancel
    CancelRequested --> Cancelled: engine CANCELLED
    CancelRequested --> Filled: FILL arrives first
    Filled --> Filled: CANCEL_REJECT too late
    Open --> Filled: FILL with leaves 0
    PartiallyFilled --> Filled: FILL with leaves 0
    Cancelled --> [*]
    Filled --> [*]
    Rejected --> [*]
```

**5. Protections in `tvara-guard`, all sequenced.** `tvara-guard` owns venue protections and emits them as sequenced commands on the shard's input stream, so the engine applies them in order and replay reproduces them.

- **Price bands:** ±10% (crypto) around a rolling 5-minute reference price; trades outside the band are rejected, and 15 seconds at the band edge pauses the book for 5 minutes. Tvara's rule is modelled on the US Limit Up-Limit Down mechanism.
- **Market-order collars:** still ±5% of last trade, converting market orders into protected limits (from Chapter 3).
- **Kill switches at four scopes:** account, API key, symbol, venue. Each is sequenced and pressed weekly in production on a test account and symbol. Knight Capital's 2012 error was flagged by 97 automated emails before the open and still lost more than 460 million US dollars in about 45 minutes. A kill switch you haven't pressed recently is a rumour.

LDOO's settings became sequenced configuration **v211**: band ±10%, tick ₹0.0001, entered as a `CONFIG` input on shard 41 and replayed nightly. The hot-config JMX operation, now redundant, got a ticket: *TVR-4471, remove AdminOps.setBand*. In the backlog review two weeks later someone moved it to "won't do: keep as emergency lever", and everyone nodded, because it had saved the night.

**6. Post-trade, event-driven.** `tvara-bridge` reads the engine's output journal and publishes to Kafka: `tvara.trades.v1` (key `account_id`, 96 partitions, so one account's trades stay in order) and `tvara.orders.v1`. Consumers are idempotent on `trade_id`:

```sql
-- tvara-ledger consumer: apply each trade exactly once, however often Kafka delivers it
INSERT INTO applied_trades (trade_id, account_id, applied_at)
VALUES (:trade_id, :account_id, now())
ON CONFLICT (trade_id) DO NOTHING
RETURNING trade_id;        -- no row returned: already applied, skip the ledger entries
```

The same pattern serves `tvara-clearing`, `tvara-settle` (T+1 stocks, crypto wallet moves), `tvara-wallet`, `tvara-notify` and `tvara-surveil` (lossless stream only).

Two balances, deliberately different: **available to trade** in `tvara-risk` (strong, updated on every fill) and **available to withdraw** in `tvara-ledger` (settled, eventual). That split is why 4.2M events of lag couldn't touch matching.

**7. Failover and DR.** Each shard's hot standby in DC1 gets a watchdog: three missed 500 ms heartbeats and it promotes itself, for an RTO under 2 seconds. Replication stays asynchronous (lag p99 0.6 ms), which keeps about 100 µs off Dhara's p99. DC2 in Chennai gets a warm async replica; its promotion is manual.

### The architecture after the fix

```mermaid
flowchart LR
    Clients["App, Pro, API, TBX"] --> GW["tvara-gw<br/>no book answers, only requests"]
    Router["tvara-router<br/>cost-aware placement, routing v60"] --> GW
    GW --> Risk["tvara-risk<br/>available to trade"]
    Risk --> Seq["tvara-seq<br/>sequence and journal"]
    Guard["tvara-guard<br/>bands, halts, kill switches"] --> Seq
    Seq --> Hot["Dedicated cores<br/>top 8 symbols incl. LDOO"]
    Seq --> Packed["Packed cores<br/>1,912 symbols, under 50% busy"]
    Hot --> Enc["Encoders off the matcher<br/>market data, exec reports"]
    Packed --> Enc
    Enc --> GW
    Enc --> MD["tvara-md and tvara-stream"]
    Enc --> Bridge["tvara-bridge"]
    Bridge --> Kafka["Kafka tvara.trades.v1<br/>tvara.orders.v1"]
    Kafka --> Down["clearing, settle, ledger,<br/>wallet, notify, surveil"]
```

A sequenced `MOVE`, end to end:

```mermaid
sequenceDiagram
    participant R as tvara-router
    participant S as tvara-seq
    participant A as old shard 17
    participant B as new shard 41
    participant G as tvara-gw
    R->>S: MOVE LDOO-INR from 17 to 41, routing v60
    S->>A: MOVE input at seq N
    A-->>B: SYMBOL_MOVED plus book snapshot at seq N
    B->>B: load snapshot, verify book hash
    B-->>S: ready for LDOO-INR from seq N plus 1
    S->>G: routing v60 active
    G->>S: LDOO-INR orders now tagged for shard 41
    Note over A,B: pause for LDOO about 40 ms, other symbols untouched
```

**Rehearsal results.** Naveen replayed listing night at 1.5× against Match v4. LDOO ran at **168,000 msgs/s** on its own core at 3.1 µs: **52% busy**. Engine ack p99 **140 µs**; end-to-end p99 at the gateway **2.1 ms**; ETH-INR p99 **38 µs**, unaffected. The cancel-after-fill invariant checked **41M events** with **0 violations**. Scripted `MOVE`s paused each symbol for 31 to 44 ms.

Hari stuck the rehearsal's shard-busy chart under his "p99.9 or it didn't happen" note. The highest bar was 52%.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why are balances allowed to be eventually consistent? It's money.

*Asked by Bhavesh, whose firm moves a lot of it.*

**Reasoning and trade-offs:** The decisions that can lose money are made in two strongly consistent places: the engine (which order fills, at what price) and `tvara-risk` (whether you can afford it, reserved before sequencing). Everything after that records decisions already made. A ledger three seconds behind can't create a bad trade; it can only show a three-second-old statement, and withdrawals read the settled balance, so nobody withdraws money that isn't settled. Making the ledger strongly consistent with the engine would put a distributed transaction, and a database round trip, back on every fill: the exact thing Chapter 1 removed. The cost is two balances on screen and the need for idempotent consumers and reconciliation. **The alternative wins** at small scale: a single-database broker with a few orders a minute can keep everything in one ACID transaction.

### Q2. Why have halts at all on a market that never closes?

*Asked by Nirmala, who has to explain every halt.*

**Reasoning and trade-offs:** Because thin books cascade. In June 2017 a multi-million-dollar market sell on GDAX's ETH-USD book took the price from about 320 US dollars to as low as 10 cents, triggering 800 stop-loss orders and margin liquidations; Coinbase reimbursed affected customers. LDOO went +38% then −52% in nine minutes tonight, with stops and liquidations feeding each other. A band stops a print that exists for a millisecond and hurts everyone whose stop it triggered. The cost is false halts on books moving for real reasons. Modelling the rules on LULD bands and pauses makes them explainable in one paragraph. **The alternative wins** on very deep, liquid books where a false halt costs more than the rare cascade it prevents.

### Q3. Why not rebalance shards automatically every minute?

*Asked by Hari, about his own design.*

**Reasoning and trade-offs:** Each move is a sequenced handoff: a pause of about 40 ms for that symbol, a snapshot, a routing version, and market makers re-subscribing. Moving every minute on a noisy load signal causes flapping, and the moves cost more than the imbalance they fix. Hourly measurement at the 7-day peak with hysteresis is enough because the target leaves 50% headroom; surprises are handled by the listing rule and a one-command manual `MOVE`. **The alternative wins** for stateless services, where moving work is free and a load balancer can rebalance every request.

### Q4. Why Kafka downstream instead of letting post-trade services read the journal directly?

*Asked by Sahana.*

**Reasoning and trade-offs:** The journal is the engine's private, latency-critical file on local NVMe. Every extra reader is load on the engine host and a reason to touch it during an incident. Kafka gives each downstream service its own consumer group, offsets, retention for replay and per-account partitioning, and lets a slow consumer (tonight, the ledger) fall behind safely. The costs are another system, a copy of the data, and idempotent consumers everywhere, because delivery is at least once. [Consumers, consumer groups and offsets](#messaging-kafka/h-consumers-consumer-groups-and-offsets) has the mechanics. **The alternative wins** with one or two consumers in the same data centre: tailing the journal directly has fewer moving parts.

## 7 · The cliffhanger

**Five weeks later. A Wednesday, 18:20.**

LDOO trades quietly on its own core at about 9% busy. The cancel-after-fill invariant has checked 2.1 billion events without a violation. Naveen has a new board up in the fishbowl. Nobody asked him to build it.

```plaintext
TVARA GLOBAL · readiness board
  sessions from outside India:   31%  (growing 4% a month)
  RTT to DC1 p50:  Singapore 64 ms   Frankfurt 128 ms   Virginia 210 ms
  standby replication:  async   lag p99 0.6 ms
  last failover drill:  never
```

Kumud reads it twice. Thirty-one per cent of sessions come from outside India, to books that all live in one building in Navi Mumbai. The standby is asynchronous. The last line has no date at all.

Then the brass bell rings. Twice.

Shankar is standing at his door with his phone held up. "**Tvara Global.** Crypto licences in three regions: Singapore, the EU, the US. Access points in all three by the end of the year. The board just approved it. Target: one hundred million accounts."

Nirmala, behind him, uncaps her red pen and says nothing yet.

Shankar's phone buzzes: Bhavesh, on speaker. "I'll want racks in your Navi Mumbai hall and a multicast feed, not WebSockets. Your p99 is my spread, Shankar, and Frankfurt's spread is 128 milliseconds."

Hari looks at the last line of Naveen's board. *Last failover drill: never.*

**→ Next: [Chapter 5 · Two Kings](#sc-s4-c5)**

## The maths, step by step

Every number in this chapter, derived. Money figures are the scenario's own and illustrative.

**1. The API mix.** Orders 182,000 + REST 104,000 + session 20,000 + WebSocket control 4,000 = **310,000 RPS**. Orders: 64,000 new + 92,000 cancel + 26,000 replace = **182,000/s**, which is 182 ÷ 310 = **58.7%** of API traffic. Cancels are 92 ÷ 182 = **50.5%** of order messages. LDOO: 112 ÷ 182 = **61.5%**.

**2. Bandwidth.** Market data: 900,000 × 11 = **9.9M msgs/s**; × 70 B = **693 MB/s**; × 8 = 5,544 Mbit/s, about **5.5 Gbit/s**, or about 34.7 Mbit/s on each of 160 pods. Inbound: 182,000 × 150 B = **27.3 MB/s** = **218.4 Mbit/s**.

**3. Shard-17 demand and service time.**

- Arrivals: 112,000 + 6,000 + 4,000 = **122,000/s**.
- Work: 112,000 × 11 µs = 1,232,000 µs; 10,000 × 2.5 µs = 25,000 µs; total **1,257,000 µs a second**.
- Mean service time: 1,257,000 ÷ 122,000 = **10.30 µs**; capacity 1,000,000 ÷ 10.30 ≈ **97,060 msgs/s**.
- Utilisation: 122,000 ÷ 97,060 = **1.257**. Cross-check: 1.257 core-seconds of work per second on one core. Both agree.

**4. Ring fill and wait.** Excess: 122,000 − 97,060 = **24,940/s**. Fill: 1,048,576 ÷ 24,940 = **42.0 s** (21:01:30 → 21:02:12). Wait at a full ring: 1,048,576 ÷ 97,060 = **10.80 s**. Ring memory: 1,048,576 × 128 B = **128 MiB**. O-77310452's cancel took 52.1 − 41.2 = **10.9 s** to be processed: the ring wait plus gateway and network time.

**5. Money.** 4,870 × ₹7,900 = ₹3,84,73,000, about **₹3.85 crore** of fills. Compensation ₹1.12 crore (illustrative) over 1,312 customers is about ₹8,537 each. LDOO's path: 3.2 × 1.38 = **₹4.4160**; 4.416 × 0.48 = **₹2.1197**.

**6. After the fix.** 11.0 − 4.2 − 2.1 − 1.6 = **3.1 µs**. Capacity: 1,000,000 ÷ 3.1 ≈ **322,580 msgs/s**. Tonight's 112,000 × 3.1 = 347,200 µs = **34.7% busy**, inside the 50% target. Rehearsal at 1.5×: 168,000 × 3.1 = 520,800 µs = **52% busy**, the stress margin.

**7. Journal.** 35,000 inputs/s average × 86,400 = **3.024B a day**; × 128 B ≈ **387 GB/day**. Monthly: 387 × 30 = 11,610 GB, ÷ 4 = **2.9 TB** archived.

**8. Kafka skew.** 14,000 fills/s ÷ 96 partitions = **146/s** average. One account at 20% of fills: **2,800/s** on one partition, **19.2 times** the average.

**9. Cost per account.** $1.6M ÷ 10.4M = **$0.154 a month (illustrative)**, down from $0.20 in Chapter 3 (illustrative).

## In plain English

Picture a sweet shop in Pune the week before Diwali. Each sweet has its own tray and its own server, and each counter's queue is served strictly in order. To spread the work, the owner gave every server about the same number of trays: the laddoo server also sells jalebi, peda and 45 others.

Then laddoos go viral, and every laddoo order is fiddly: weighing, boxing, a ribbon, a receipt. The queue stretches out of the door, and the man who wanted 250 grams of jalebi is stuck in it. Meanwhile the doorman, trying to help, tells people "Your order's cancelled" when they shout a cancellation at him, while the server inside is already tying the ribbon on their box.

You can't split one tray between two counters without two servers arguing about who was first. So laddoos get their own counter, someone else does the ribbons and receipts, and the doorman learns to say "I've passed your cancellation to the counter".

Where the analogy breaks: a sweet shop can't measure, every hour, how many seconds each tray costs per customer and re-plan its counters. Tvara can. And a shop's queue never has a fixed number of slots that starts turning people away at the door; Tvara's ring does, which is what kept a bad night from becoming a crashed engine.

## Edge cases and exceptions

- **Cost-aware placement can't predict a surprise.** It plans from the last 7 days. A new listing or a sudden news event can still land an unmeasured book on a shared core, which is why new listings start alone for 72 hours.
- **A dedicated core has a ceiling.** At 3.1 µs one core caps a book at about 322,000 msgs/s. Beyond that the levers are cheaper messages, per-account throttles and a halt.
- **Sequenced protections wait in line.** A `HALT` behind a full ring lands only when its turn comes (11 s tonight). Closing admission at the gateway is the immediate lever; the sequenced halt is the authoritative one. You need both.
- **"Cancel requested" still promises a response.** If a shard is overloaded, customers wait for the final state. The app must show the request's age and never auto-retry a cancel under a new ID.
- **Idempotency needs a key that stays unique forever.** `trade_id = seq × 16 + n` is unique within one engine history. Anything that re-sequences (a move, a failover) must keep trade IDs unique, or `ON CONFLICT DO NOTHING` will silently swallow a real trade.
- **A band slows a cascade; it doesn't stop a price falling.** Ten five-minute steps, each inside the band, can still take LDOO down 52%, and every trade is valid.
- **The emergency lever is still on the wall.** The hot-config operation writes to one engine's memory without the journal. Its replacement is a sequenced `CONFIG` command, but the old door wasn't removed.

## How to use this in an interview

Hot partitions and "who answers?" come up in every exchange, ticketing or flash-sale design. Interviewers want to see that you can tell balancing keys from balancing load, and that you know which component owns a decision.

**Things to say:**

1. "One book per thread, sharded by symbol, placed by measured cost (msgs/s × µs/msg) with a headroom target, not by hash."
2. "A hot book can't be split without breaking price-time priority. It gets a dedicated core and cheaper messages."
3. "A cancel is a request. Only the engine says 'cancelled' or 'too late to cancel', and a replay invariant checks it."
4. "Bands, halts and kill switches are sequenced inputs, so they replay; kill switches are tested regularly."
5. "Matching and risk are strong; post-trade is Kafka to idempotent consumers. Available to trade and available to withdraw are different balances on purpose."

| Red flag | Strong answer |
|---|---|
| "Use consistent hashing and the load is balanced" | "Hashing balances keys, not cost. I'd measure msgs/s × µs/msg per symbol and bin-pack to 50% per core, with dedicated cores for the top few" |
| "Cancel is just a delete in the order table" | "Cancel is a request to the book's single writer; it can lose the race to a fill. States: pending cancel, then cancelled or too late" |
| "Make the ledger strongly consistent with the engine in one distributed transaction" | "Strong in engine and risk, where money is decided; eventual and idempotent downstream, with withdrawals reading settled balances" |

**Bar-raiser follow-up:** *"Your hottest symbol now has its own core. Next week a coin arrives that needs 1.4 cores even at your optimised 3.1 µs. What do you do?"*

**Answer:** 1.4 cores at 3.1 µs is about 450,000 msgs/s, and one book can't be split. So: make each message cheaper again (profile the remaining 3.1 µs, cache misses, a price-ladder array for the hot band); send fewer messages (per-tier throttles, order-to-trade caps for market makers, a larger tick that cuts cancel-replace churn); or change the market for that instrument, for example frequent batch auctions, which drop strict time priority within each batch. The last is a product and regulatory decision, so it goes to compliance, not into a scaling ticket. Meanwhile the gateway sheds that symbol's excess at the door, so no other book suffers.

## Mini-challenges

> **Mini-challenge:** Suppose Phase B had moved LDOO to its own core but left its cost at 11 µs per message. At listing night's 112,000 msgs/s, what is the dedicated core's utilisation? What's the maximum LDOO rate that core could sustain, and what would you need the per-message cost to be to keep LDOO under the 50% planning target at 112,000 msgs/s?

<details><summary>Answer</summary>

Utilisation: 112,000 × 11 µs = 1,232,000 µs of work per second, so **ρ = 1.23**. The dedicated core is still overloaded; its queue would grow at 112,000 − 90,909 ≈ 21,090/s, because its capacity is 1,000,000 ÷ 11 ≈ **90,909 msgs/s**. A dedicated core alone fixes ETH-INR (the hostage) but not LDOO.

For 50% at 112,000 msgs/s, the budget is 0.5 s of work per second ÷ 112,000 = **4.46 µs per message**. The Phase B changes reach 3.1 µs, which gives 34.7%, comfortably inside. That's why the fix needed both halves: isolation protects neighbours; cheaper messages protect the hot book itself.

</details>

> **Mini-challenge:** A different shard has a 2^20-slot ring and a matcher capacity of 80,000 msgs/s. A news event pushes arrivals to 110,000 msgs/s. How long until the ring is full, and how long does an order entering a full ring wait? If the gateway had a per-account throttle that cut arrivals to 85,000 msgs/s, how long would the ring take to fill then?

<details><summary>Answer</summary>

Excess: 110,000 − 80,000 = **30,000/s**. Fill time: 1,048,576 ÷ 30,000 = **35.0 s**. Wait at a full ring: 1,048,576 ÷ 80,000 = **13.1 s**.

With throttling to 85,000/s, excess is only 5,000/s, so the ring fills in 1,048,576 ÷ 5,000 = **210 s**, about 3.5 minutes. That's not a fix (ρ = 85,000 ÷ 80,000 = 1.06 is still above 1), but it buys time for a halt, a move or a band to land. To keep ρ under 1, the throttle would need to cut arrivals below 80,000, or the per-message cost must fall.

</details>

> **Mini-challenge:** `tvara.trades.v1` has 96 partitions keyed by `account_id`. At peak the venue produces 14,000 fill events a second. Dhara's single market-making account accounts for 20% of fills. What's the average rate per partition, Dhara's partition's rate, and the skew factor? If each ledger consumer applies 1,500 events/s, how fast does lag grow on Dhara's partition?

<details><summary>Answer</summary>

Average: 14,000 ÷ 96 = **146 events/s** per partition (strictly, the other 95 share 11,200, about 118/s each). Dhara's partition: 14,000 × 0.20 = **2,800/s**. Skew: 2,800 ÷ 146 ≈ **19.2 times** the average.

Lag growth on that partition: 2,800 − 1,500 = **1,300 events/s**, about 4.7M an hour. More partitions don't help, because one key always lands on one partition. What helps is parallel workers inside the partition keyed by `(account_id, asset)`, keeping per-key order, or batching ledger writes. And it's downstream: this lag delays "available to withdraw", not matching.

</details>

## Check your understanding

1. **What two numbers determine a symbol's load on an engine core, and why doesn't consistent hashing see them?**

<details><summary>Answer</summary>

Messages per second and microseconds per message; their product is core-seconds of work per second. Consistent hashing uses only the key, so it spreads books evenly by count and has no input for traffic or cost. It balanced 48 books per shard perfectly while one of them needed 1.23 cores by itself.

</details>

2. **What does FIX tag 102 value 0 mean, and on which message does it appear?**

<details><summary>Answer</summary>

Tag 102 is `CxlRejReason`, carried on the Order Cancel Reject message (MsgType 9). Value 0 means "Too late to cancel": the order had already been filled (or otherwise finished) before the cancel was processed. On listing night the engine sent it 4,870 times, correctly. The gateway had already told those customers "Cancelled", which is the bug.

</details>

3. **What happens if a sequenced `HALT` is sent for a symbol whose shard ring is full?**

<details><summary>Answer</summary>

It waits its turn like any input: about 10.8 s behind a full ring (11 s on listing night), and everything sequenced before it still executes. That's right for determinism but slow in a crisis, so the gateway also stops admitting that symbol's orders immediately. The gateway can refuse work at the door; only the engine changes the book.

</details>

4. **What happens if `tvara-ledger` falls 4.2 million events behind on `tvara.trades.v1`?**

<details><summary>Answer</summary>

Matching and pre-trade risk are unaffected: the bridge reads the engine's output after the fact, and nothing in Kafka can push back on the engine. Statements, notifications and "available to withdraw" lag; "available to trade" in `tvara-risk` doesn't. With idempotent consumers it's a delay, not a correctness problem.

</details>

5. **A product manager wants cancels to feel instant again. Would you bring back the fast ack with a shorter timeout, or keep "Cancel requested"? Why?**

<details><summary>Answer</summary>

Keep "Cancel requested". Any fast ack from a component that doesn't own the book is a guess, and the guess is wrong precisely when the shard is slow, which is when people cancel most. On a healthy shard the true answer arrives in about 3 ms, which a well-designed pending state hides. A timeout only changes how often the lie happens, not whether it can.

</details>

6. **For a newly listed coin with no history, would you place it by the cost model or on a dedicated core? Why?**

<details><summary>Answer</summary>

A dedicated core with a pessimistic assumed cost for 72 hours. The cost model needs a 7-day peak, and a new listing has none; listing night is when demand is least predictable. Once measured, a sequenced `MOVE` can pack it onto a shared core if it's quiet. Dedicated cores are cheap; a shared core with a surprise is not.

</details>

7. **Quick calculation: a shard has arrivals of 50,000 msgs/s at 2.5 µs and 20,000 msgs/s at 9 µs. What is its utilisation, and does it meet the 50% planning target?**

<details><summary>Answer</summary>

Work: 50,000 × 2.5 = 125,000 µs, plus 20,000 × 9 = 180,000 µs, total 305,000 µs per second. Utilisation **ρ = 0.305, about 31%**. It meets the 50% target with room to spare. Note that the 20,000 msgs/s symbol is 29% of the arrivals but 59% of the work, which is exactly the thing count-based placement can't see.

</details>

8. **Quick calculation: what is the journal volume per day at an average of 35,000 inputs a second with 128-byte records, and what is the monthly compressed archive at 4:1?**

<details><summary>Answer</summary>

35,000 × 86,400 = 3.024 billion inputs a day; × 128 B ≈ **387 GB/day**. Over 30 days: 11,610 GB, and at 4:1 compression about **2.9 TB/month**. The journal is the truth for replay, moves and audit, so the archive is kept, not rotated away.

</details>

## Key takeaways

- **Balance load, not keys.** A symbol's load is msgs/s × µs/msg. Place by measured cost with a headroom target; hashing balances counts and nothing else.
- **A hot book can't be split.** Give it its own core and make every message cheaper.
- **Only the owner of the book announces book outcomes.** A cancel is a request. "Cancel requested", then "Cancelled" or "Too late"; check it with a replay invariant.
- **Bounded queues turn overload into explicit rejects:** 10.8 s of wait and clean `SYSTEM_BUSY`, not a crashed engine.
- **Protections are sequenced inputs, and they share the queue.** Close admission at the gateway for speed; sequence the halt for truth.
- **Strong where money is decided, eventual downstream.** Lag delays statements, not trades.
- **Emergency levers outlive emergencies.** Anything that changes engine state outside the sequencer needs an owner and a removal date.

## What next?

- **Next:** [Chapter 5 · Two Kings](#sc-s4-c5). Tvara Global goes live in three regions at 3.4 million requests a second, the book still lives in one building, and a two-second disk stall gives one shard group two leaders.
- **Deep dive:**
  - [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem)
  - [Market protections: bands, halts and kill switches](#fin-risk-settlement/h-part-b-market-protections)
  - [Pending, held and available balances](#fin-ledger/h-pending-held-and-available-balances)
  - [Black Friday kill switches nobody has tested](#perf-m02/h-q104-black-friday-kill-switches-nobody-has-tested)
- **Challenge the team:**
  - Your system has a component that answers customers from a cache of state it doesn't own. What does it say when the owner is ten seconds behind, and who decided that?
  - If you had to choose between a false halt on a real price move and a missed halt on a flash crash, which would you design to avoid, and how would you explain the choice to a regulator in one paragraph?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- CME Group, supported matching algorithms (FIFO price-time; priority lost on size increase, price or account change): https://cmegroupclientsite.atlassian.net/wiki/spaces/EPICSANDBOX/pages/457218479/Supported+Matching+Algorithms
- Apache Kafka, introduction (per-partition order; same key, same partition): https://kafka.apache.org/42/getting-started/introduction/
- FINRA, guardrails for market volatility (market-wide circuit breakers and LULD bands and pauses): https://www.finra.org/investors/insights/guardrails-market-volatility
- SEC, Rule 15c3-5 market access small entity compliance guide (pre-set thresholds and erroneous orders): https://www.sec.gov/files/rules/final/2010/34-63241-secg.htm
- FIX 4.4 dictionary, tag 102 CxlRejReason: https://www.onixs.biz/fix-dictionary/4.4/tagnum_102.html
- SEC, order in the Knight Capital matter (2013): https://www.sec.gov/litigation/admin/2013/34-70694.pdf
- SEC press release, Knight Capital charged over market access rule violations: https://www.sec.gov/newsroom/press-releases/2013-222
- SEC, order in the Nasdaq Facebook IPO matter (2013): https://www.sec.gov/files/litigation/admin/2013/34-69655.pdf
- TechCrunch, Coinbase reimbursing losses from the June 2017 ETH flash crash on GDAX: https://techcrunch.com/2017/06/24/coinbase-is-reimbursing-losses-caused-by-the-ethereum-flash-crash
