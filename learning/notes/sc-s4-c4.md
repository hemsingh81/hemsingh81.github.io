---
title: Tvara Exchange · Ch 4 · The hot core
track: The Scale Chronicles
date: 2026-12-15
summary: A meme coin starts trading on Tvara on Saturday night. One coin overloads one engine core to 126%. Orders for 47 other books on that core wait 10.8 seconds. And 4,870 customers are told their orders were cancelled when the engine had already filled them.
---

Tvara's engine is split into many parts, each looking after some trading items. This chapter shows what happens when one item suddenly gets most of the traffic.

## Learning objectives

After reading this page, you'll be able to:

- Explain why sharing out item counts doesn't share out load.
- Work out how fast a queue fills on a busy core.
- Say why a cancel is only a request.
- Send safety controls through the same ordered queue.
- Decide which data must be exact and which can catch up.

## In short

Here's the whole chapter in brief. A **shard** is one part of the engine that handles its own group of items.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Tvara is a trading exchange. It runs 40 engine shards (parts), and each one uses a single thread. A method called consistent hashing places the symbols (trading items) on shards. So each shard holds about the same **number** of books (order lists).

On Saturday night the meme coin **LDOO-INR** starts trading:

- Within 90 seconds it gets 112,000 order messages a second. That is 61.5% of the whole exchange.
- Each of its messages takes 11 µs (microseconds). A usual message takes 2.5 µs.
- LDOO shares shard 17 with ETH-INR and 46 other books. This shard now has 1.26 seconds of work every second.
- Its queue fills in 42 seconds. After that, every order waits 10.8 seconds.

There is a second problem. The gateway (the front door service) wants cancels to feel instant. So it answers "Cancelled" from its own saved copy. The real cancel is still waiting in the queue. For 4,870 orders, the engine fills the order first.

The fix:

- place symbols by **cost**, not by count;
- give busy books their own core and cheaper messages;
- let **only the engine** say what happened in a book;
- put every safety control into the same ordered queue;
- separate the after-trade work using Kafka (a message system), with consumers that are safe to repeat.

| Scale card | |
|---|---|
| Users | 10.4M accounts, 2.6M daily active, 900,000 at the same time at peak |
| Peak RPS | 310,000 API requests a second, of which 182,000 are order messages |
| Data | about 387 GB of journal a day; 2.9 TB a month archived after compression |
| Latency target | engine p99 under 200 µs; India end-to-end p99 under 10 ms |
| Monthly cost | about $1.6M (illustrative) |

> **Related tracks:** [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem) covers hot partitions in general. [Market protections](#fin-risk-settlement/h-part-b-market-protections) explains price bands, halts and kill switches as a business topic. [Pending, held and available balances](#fin-ledger/h-pending-held-and-available-balances) explains the two balances that Phase B separates.

## Words you need

| Word | Simple meaning |
|---|---|
| Symbol | The short name of one thing you can trade, such as ETH-INR |
| Order book | The list of all waiting buy and sell orders for one symbol |
| Fill | A trade that completes all or part of an order |
| Shard | One part of the system. Here, one thread handles its own group of books. |
| Core | One processing unit inside the computer chip |
| Consistent hash | A fixed calculation that picks a shard from a name |
| Ring | A queue with a fixed number of slots |
| Gateway | The service that receives requests from customers first |
| Cache | A saved copy of data, which may be old |
| Sequencer | The part that gives every input a number, to fix the order |
| Replay | Run the saved inputs again to get the same result |
| Price band | The highest and lowest price allowed at a given moment |
| Halt | Stop trading in one book for a while |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| p99 | 99 out of 100 requests are faster than this time |

## Previously on Tvara

First, look back at the end of the last chapter.

At the end of Chapter 3, the new engine, Match v3, was fast. It creates no garbage (waste memory that must be cleaned up). But a dashboard showed a problem:

- shard-3 was 71% busy, with CHAKRAEV and 49 other symbols;
- the shards next to it were only about 10% busy.

Shankar had just announced **Tvara 24x7**. Crypto trading would start in eight weeks, with 120 pairs. These included BTC-INR, ETH-INR and LDOO-INR, "Laddoo", a meme coin chosen by public vote. Bhavesh asked when the engineers would sleep.

Mostly, they did not.

- Hari spread the books across **40 shards on 10 hosts** (servers). Each shard got one core. A consistent hash placed the books.
- The gateway team released a "fast cancel ack" (quick cancel reply), because users disliked the cancel loading spinner.
- A first version of Kafka was added to feed the new crypto wallets.
- Tvara passed 10 million accounts.
- Kumud's Why Book (her notebook of "why" questions) reached page 230.

Tonight, at 21:00, Laddoo starts trading.

## 1 · The scene and the scale numbers

It's Saturday night and a new coin is about to trade. The crypto market never closes.

**Year 3, Month 2. Saturday, 20:52 IST. The Lower Parel office.**

The share market closed five hours ago. The crypto market never closes.

Six people sit in the glass meeting room that the team calls "the fishbowl": Sahana, Hari, Kumud, Naveen, and two gateway engineers. Nirmala has joined by phone from home. You can hear her red pen on paper.

Shankar is at a cousin's wedding party in Juhu. He promised to "keep one ear on it". In practice, his phone lies face-up next to a plate of paneer tikka.

The big screen says: **LDOO-INR lists in 00:08:00**. 1.9 million people voted to choose this coin. Kumud read its official description twice. She still cannot say what the coin does.

Hari's chai (tea) timer shows 251,308,000 µs. He says it aloud. Nobody is listening.

"You know it's a meme coin," Naveen says. He slides the brick across the table so it faces Hari.

"I know it's 120 books on 40 cores with 40% spare capacity," Hari says. "A meme coin is just another book."

He will remember that he said this.

| Metric | Value at 21:00–21:10 on listing night |
|---|---|
| Registered accounts | **10.4M**; DAU (daily active users) 2.6M; most sessions at the same time **900,000** (21:00–01:00) |
| Instruments (things to trade) | 1,800 stocks (market hours only) + 120 crypto pairs (24/7). Tonight only the crypto books are open. |
| Peak API | **310,000 RPS** = order messages 182,000 + REST reads 104,000 + login and session 20,000 + WebSocket control 4,000 |
| Order messages | new 64,000 + cancel 92,000 + replace 26,000 = 182,000/s. Order messages are 59% of API traffic. |
| LDOO-INR | **112,000 order msgs/s** = 61.5% of all order messages, within 90 s of listing |
| Read/write | REST reads 104,000 : order writes 182,000, about 1 : 1.75. If we count market data sent to users as reads, it is 9.9M : 182,000, about 54 : 1. **The hard part is how fast one book is written.** |
| Market data out | 900,000 connections × 11 msgs/s = **9.9M msgs/s** × 70 B = 693 MB/s, about **5.5 Gbit/s**, on 160 `tvara-stream` pods |
| Inbound orders | 182,000 × 150 B average (TBX binary 64 B, normal user JSON about 480 B) = 27.3 MB/s, about **218 Mbit/s** |
| Message sizes | journal record 128 B; binary ack (reply) 48 B; market data update 70 B; REST portfolio response about 2 KB |
| Engine | Match v3, **40 shards** (one core each) on 10 hosts; symbols placed by consistent hash (equal counts) |
| Shard 17 | LDOO-INR + ETH-INR + 46 other symbols (48 books) |
| Cost per message | LDOO **11 µs**; typical symbol 2.5 µs. LDOO is costly because its book is thin (few orders at each price). One order often eats through about 9 price levels. This makes many fills and starts stop orders. The matching thread also builds the market data. |
| Data | about 3.0B journal inputs a day × 128 B ≈ **387 GB/day**; archive compressed 4:1 ≈ 2.9 TB/month |
| Latency (normal) | engine reply p50 20 µs, p95 61 µs, p99 110 µs (target p99 < 200 µs); India end-to-end p50 3.2 ms, p95 6.4 ms, p99 8.7 ms (target p99 < 10 ms) |
| Latency (incident) | reply **p99 10.8 s** for shard-17 symbols; the other 39 shards are normal |
| Availability | 99.99%, 24/7, about 4.3 minutes of downtime a month |
| Team | 140 engineers |
| Monthly cost | **$1.6M (illustrative)**, about a third of it gateways and edge servers |

**The business goal.** Crypto already brings 38% of revenue. LDOO is the first coin that the community chose, and the board is watching.

**The spike:** the capacity plan assumed LDOO would behave like a medium-sized pair, about 6,000 msgs/s. The real number was 18.7 times that.

## 2 · The architecture before it breaks

This shows the design as it stands, with one thread for each shard.

Match v3 from Chapter 3 is still the centre of the system:

- it creates no garbage;
- each shard has one thread;
- in front of each matcher (the part that matches buyers with sellers) is a ring queue with 2^20 slots.

Tvara 24x7 changed three things: the number of shards, how a symbol finds its shard, and what the gateway does with incoming requests.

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

The main path of an LDOO order, step by step:

1. The app sends `NEW` to `tvara-gw`. A market maker (a firm that constantly offers to buy and sell) can send it using the 64-byte TBX format. The gateway checks who it is and limits its rate. It records the order in its **local order cache** (its own saved copy). Then it passes the order on.
2. `tvara-risk` holds back the money needed to buy: quantity × limit × 1.0003 for a buy. It has 16 single-thread parts, chosen by `hash(account_id)`.
3. `tvara-seq` gives the input its `seq` (order number) and writes it into the shard's ring. The journaler (saves to disk) and replicator (copies to standby) read it at the same time. The matcher reads it after both.
4. Shard-17's single thread matches it against LDOO's book. It writes `ACK`, `FILL`s and market data changes to the output ring. **In Match v3, the matching thread also builds the market data and trade reports.** This is cheap for a normal book. It is not cheap when one eager order eats through nine price levels.
5. The outputs go to `tvara-md`, back to the gateway (which updates its cache), to `tvara-post`, and to `tvara-bridge`, which sends them to Kafka.

**Placement** uses a consistent hash of `symbol_id` over 40 shards. Each shard gets 46 to 50 of the 1,920 instruments. Hari chose this because it made it cheap to add shards. Going from 8 to 40 shards moved only the symbols that had to move.

**The fast cancel ack.** This is the gateway's cancel code as released for the 24x7 launch. It is careful code, written for the normal case.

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

This code makes a bet: "the engine answers in microseconds". On a healthy shard, it does (p99 110 µs). The code has no plan for a shard that answers in ten seconds.

> **Aha!** A hash shares out names equally. It does not share out the work each name brings. Traffic was 18 times the expected amount, and each message cost 4.4 times more than expected. The hash did its job perfectly, and the shard was still in serious trouble.

## 3 · The mistake and the war room

Trading starts and one shard falls behind. Look for the two choices that meet.

### The mistake

There were two sensible decisions. Different people made them, months apart. Tonight the two came together.

**The first was Hari's.** Consistent hashing gave each shard an equal number of books, and it needed no measurements.

- When he chose it, the busiest book was CHAKRAEV. In its busiest minute it needed about 60% of a core (most of the 71% on Kumud's dashboard).
- No other book came close.
- So "equal count" and "equal load" looked close enough.

The design had no way to know about one book that needs a whole core.

**The second came from the product team.**

- Testers saw "Cancel pending", pressed Cancel again, and then called support.
- Shankar's ticket note said "cancels feel sluggish".
- The gateway team looked at the engine's p99 (110 µs). In such a short time, they thought, their saved copy was as good as the truth.
- They released a fast reply. For the rare "too late" case, the code only wrote a warning in the log.
- In six weeks, the warning appeared 11 times.

The system allowed two bad things:

- a part that does **not** own the book could announce what happened in the book;
- one symbol could use up a core that 47 other books needed.

Neither decision was careless. But both assumed certain conditions would not happen. Tonight they did.

### Live incident timeline

| Time | Event |
|---|---|
| 21:00:00 | LDOO-INR starts trading at a starting price of ₹3.2000. |
| 21:01:30 | 112,000 LDOO msgs/s. **Alert:** `ShardBusy shard-17 100% for 60s`. |
| 21:02:12 | The ring on shard-17 is full: 1,048,576 of 1,048,576. `tvara-gw` starts returning `SYSTEM_BUSY` for new orders on all 48 shard-17 symbols, including ETH-INR. Orders already accepted wait about 10.8 s. |
| 21:03:00 | LDOO is up 38% in three minutes, to ₹4.4160. The book is thin. Stop orders and forced sales of borrowed-money accounts start to set each other off. |
| 21:05:00 | **Alert:** `KafkaLag tvara.trades.v1 consumer=tvara-ledger 4.2M`. Two engineers start working on it. |
| 21:06:41.2 | The owner of order O-77310452 (sell 2,500 LDOO at ₹4.1000) cancels it. The gateway answers `CANCELLED` at once. |
| 21:06:49.9 | The engine fills all of O-77310452. The buy order that takes it got its number about 2 s before the cancel. It was still waiting in the ring. |
| 21:09:00 | LDOO is down 52% from its highest price, at ₹2.1197. |
| 21:11:00 | **CEO interruption:** Shankar joins the call from the wedding party. Band music plays behind him. "Is ETH down because of a *laddoo*?" |
| 21:14:00 | Kumud matches gateway and engine logs by `order_id`. She finds `CANCELLED` before `FILL`, 4,870 times. |
| 21:19:00 | The gateway stops accepting LDOO orders. `HALT LDOO-INR` is sent through the sequencer. It takes effect at 21:19:11, after waiting its turn in the ring. |
| 21:24:00 | A setting turns the fast cancel ack off. The app shows "Cancel requested". |
| 21:40:00 | LDOO is running on shard 41. The routing table changes from v58 to v59. Shard-17 is back to 6% busy. ETH-INR p99 is back to 38 µs. |
| 21:45:00 | An admin command, written in the last 15 minutes, changes the running engine. It sets a ±10% price band on LDOO. |
| 21:52:00 | LDOO starts again, with the ±10% band and a limit of 10 orders/s for each normal user account. |
| 23:30:00 | Final count: **4,870** orders were told "Cancelled" but were filled. 1,312 customers placed their orders again and so doubled their risk. About **₹3.85 crore** of fills (4,870 × an average ₹7,900). |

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

The team starts by comparing the shards. Then they measure the cost of each item.

Naveen led the incident. Hari and Kumud did the investigation, in this order.

### Step 1 · Per-shard busy time and ring occupancy

If one shard is slow and the others are not, the problem is on that shard.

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

Shard-17 handles **97,060 inputs/s**. That is not the demand. It is the fastest it can empty the queue. The demand was 122,000/s, and the gateway rejected the difference.

### Step 2 · Per-symbol cost profile

Match v3 counts the processor time used for each message of each symbol. Hari pulled the numbers for shard-17.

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

LDOO alone needed 1.232 seconds of core time every second (112,000 × 11 µs). That is 123% of an empty core.

ETH-INR was not the problem. ETH-INR was being held back by LDOO. "Every LDOO message is expensive," Hari said. "Nine price levels each time, three or four fills, and the matching thread builds all of those messages itself."

### Step 3 · The queueing arithmetic

Kumud worked it out on a whiteboard, then copied it into the Why Book.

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

(Kumud used the usual 2.5 µs for all 10,000 non-LDOO messages. ETH-INR measured 2.4 µs, which changes nothing important.)

ρ is how busy the core is. When ρ is above 1, the queue never becomes stable. It keeps growing until a limit stops it.

The ring has a fixed size. So the result was a 10.8 s wait and clear rejections, not an engine that ran out of memory. The lesson from Chapter 2 worked. But 10.8 s is extremely long for a book that moved 38% in three minutes.

> **Wait, why this?** *"Why can't we split LDOO's book across two cores? We split everything else."* — Kumud
>
> **Reasoning and trade-offs:**
> - **Price-time priority needs one single order of events for each book.** (Best price goes first; at the same price, the earliest order goes first.) Two cores sharing LDOO must agree which order came first before either one can match. Agreeing needs one decision point. That is one core again, plus an extra step.
> - **Splitting by price range fails as soon as one order crosses both ranges.** Say core A owns ₹3.00–₹3.50 and core B owns ₹3.50–₹4.00. A buy at ₹3.80 must go through price levels on both. Each such order needs a transaction across two cores. This brings back the double fill from Chapter 1 in a new form.
> - **Splitting by account breaks the market:** you get two books and two prices for one coin.
> - **What works** is a core only for LDOO, and cheaper messages. Phase B brings 11 µs down to 3.1 µs, about 322,000 msgs/s for each core.
> - **When another choice is better:** markets with different rules. Pro-rata matching (sharing by order size) and batch auctions (matching in groups every short interval) do not need strict time order inside the interval. That is a product and fairness decision, not a way to scale.

[Determinism: why one thread beats many](#fin-matching-engine/h-determinism-why-one-thread-beats-many) explains this fully. (Determinism means the same inputs always give the same result.)

### Step 4 · The phantom cancels: joining the event logs

A phantom cancel is a cancel that was reported but never happened. Kumud took one order ID from a support ticket and followed it through both systems.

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

All 4,870 look the same:

1. the gateway says `CANCELLED`;
2. then the engine says `FILL`;
3. then the engine rejects the cancel with `TOO_LATE_TO_CANCEL`.

In the FIX protocol (a standard trading message format), this is tag 102 (`CxlRejReason`) value 0 on an Order Cancel Reject. The engine told the truth. The gateway had already said something different.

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

The fast reply path in `CancelHandler.onCancel` (section 2) had left clues:

```bash
$ logcli query '{app="tvara-gw"} |= "engine rejected cancel after ack"' \
    --from="21:00" --to="21:25" | wc -l
4870
$ logcli query '{app="tvara-gw"} |= "engine rejected cancel after ack"' --since=1008h | wc -l
4881      # 11 in the previous six weeks, 4,870 tonight
```

Eleven warnings in six weeks had looked like nothing important. Each one was a customer told "Cancelled" for an order that was filled.

### Red herring: Kafka consumer lag

A red herring is a clue that looks important but leads the wrong way. At 21:05, the alert `KafkaLag tvara.trades.v1 consumer=tvara-ledger 4.2M` appeared. Four million trades not yet in the ledger (the money records) sounds like lost money.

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

The delay was in only three of the 96 partitions (separate lanes inside Kafka). Each one held one very busy account. The topic is split by `account_id`, so one account's trades stay in order on one partition. Three facts showed this was not the cause:

1. **Order of events.** Shard-17 hit 100% at 21:01:30 and its ring was full at 21:02:12. The lag started at 21:05, three minutes later. A cause cannot start after its effect.
2. **Direction of flow.** `tvara-bridge` reads the engine's output after the work is done. There is no way for a consumer to push anything back into the engine.
3. **The other 39 shards** sent to the same topic and were healthy.

The lag was real, and it delayed account statements by minutes. It was a result of the burst of fills and a few very busy accounts. The team recorded it as a separate task.

### The root cause

**The 10.8-second wait** came from placing symbols by count. One symbol's demand (112,000 msgs/s) times its cost per message (11 µs) needed 1.23 cores. And it shared its one core with 47 other books.

| Shard-17 ack p99 of 10.8 s, incident window 21:00–21:19 | Share of shard-17's busy time |
|---|---|
| LDOO-INR load on a shared core | **92%** |
| ETH-INR and the 46 other books | **8%** |

Over the whole period, including the first 90 seconds as traffic grew, LDOO used 92% of the core. In the busiest minute it used 98%. The 47 other books needed only a few per cent of one core, and they had to wait 10.8 seconds.

**The phantom cancels** came 100% from the gateway's fast reply path.

- All 4,870 fills were correct against the real book, at their order numbers, at their limit prices or better.
- The matching was not wrong. The message to the customer was wrong.
- The gateway's cache was an old copy of the book, and the gateway made a decision from that copy.

| Phantom cancels | Count | Share |
|---|---|---|
| Gateway answered `CANCELLED` from its cache; the engine filled first | 4,870 | 100% |
| Engine filled after a confirmed engine cancel | 0 | 0% |
| Server clocks showing different times | 0 | 0% |

Nirmala's note to the regulator (the government body that checks exchanges) ended: *"The confirmations were wrong; the trades were not. Every trade executed at or better than its order's limit price."*

## 5 · The two-phase fix

Phase A stops the new coin's orders. Phase B places items by cost and fixes cancels.

> [!IMPORTANT]
> Only the owner of an order book may say what happened in it.

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 21:19 | The gateway stops accepting LDOO orders; `HALT LDOO-INR` is sent through the sequencer | The community is angry. The halt took 11 s to take effect, because it waited behind the queue. |
| 21:24 | `fast_cancel_ack=false`: the app shows "Cancel requested" until the engine answers | Users can see that cancels take a moment. On a healthy shard, about 3 ms from start to end. |
| 21:28–21:40 | Move LDOO to spare shard 41: take a copy of the book, load it, change routing to v59 | Done by hand, 12 minutes, five engineers. They cannot repeat this at 3 a.m. |
| 21:45 | **Live settings command:** Hari and an operations engineer write a JMX command (a Java admin tool) in 15 minutes. It sets LDOO's band to ±10% around the 5-minute reference price on the running engine, with no restart. | It changes the engine's memory directly. It is not saved in the journal, not copied to the standby, and replay cannot see it. |
| 21:52 | Restart LDOO trading with the ±10% band; normal user accounts are limited to 10 LDOO orders/s | Some customers are slowed down; three complaints from hobby users of trading programs |
| 23:30 | Keep all 4,870 fills (they are valid trades); pay back losses caused by orders placed twice, ₹1.12 crore (illustrative); tell the regulator; write letters to 4,870 customers | Money cost; a written payment rule for next time |

First the setting, then the live command that ran at 21:45. The command looked harmless and it saved the night:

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

Kumud read it over Hari's shoulder. She wrote one line in the Why Book: *"Why doesn't this go through the sequencer like a HALT does?"* Hari saw it. "Because it has to work in the next five minutes," he said.

"We'll make it a sequenced command next week." That was true, but it was not the whole story.

### Phase B · The permanent fix

Over the next three weeks, Hari, Sahana and Naveen wrote Match v4.

**Design goals:**

1. No symbol can block another. Place by measured cost, and plan no core above 50% busy.
2. Only the engine announces what happens in a book.
3. Safety controls go through the sequencer, so replay repeats them.
4. After-trade work is separate and safe to repeat.
5. Moving a symbol is one command through the sequencer, not a 12-minute manual procedure.

**1. Cost-aware placement with `tvara-router`.**

- Every hour, it measures each symbol's load as `msgs/s × µs/msg`, using the busiest point of the last 7 days.
- A packing program fills cores so that each stays under 50% at that peak.
- The eight most expensive symbols get their own cores.
- The routing table has versions (v59, v60, …).

```yaml
# tvara-router placement policy (v4)
measure: { window: trailing_7d, statistic: peak_1m, cost: msgs_per_s * us_per_msg }
pack:
  target_core_busy: 0.50
  dedicated_top_n: 8
  listing_default: { dedicated_hours: 72, assumed_cost_us: 11.0 }  # new listings start alone
hysteresis: { move_only_if_core_busy_above: 0.60, min_hours_between_moves: 24 }
```

**2. A sequenced `MOVE`** (diagram below). The old shard takes a copy of the book at order number N. The new shard loads it and checks it. Then the routing switches. That symbol pauses for about 40 ms. No person has to do any steps.

**3. Cheaper messages on busy books.** The matching thread now only matches. Other programs on their own cores now build the market data and trade reports from the output ring. Stop orders are listed by their trigger price, so the engine does not need to search them all.

| LDOO cost per message | Before (µs) | After (µs) |
|---|---|---|
| Match and book update | 2.3 | 2.3 |
| Market-data encoding | 4.2 | 0 (moved off the matcher) |
| Execution-report encoding | 2.1 | 0 (moved off the matcher) |
| Stop-order scan | 1.6 | 0 (listed by trigger price; the check is inside the match step) |
| Output ring publish | 0.8 | 0.8 |
| **Total** | **11.0** | **3.1** |

At 3.1 µs, one core can handle 1 ÷ 3.1 µs ≈ 322,000 msgs/s. Tonight's 112,000 would use 35% of a core.

**4. Cancel semantics: only the engine answers.**

> **Wait, why this?** *"Why can't the cancel button just say Cancelled? Customers hated the spinner, and on a normal day the engine answers in microseconds."* — Shankar
>
> **Reasoning and trade-offs:**
> - **The gateway does not own the book.** A cancel is a request. Until the one writer of that book handles it, any order ahead of it in the queue can still fill the order.
> - **"Microseconds on a normal day" is not a promise.** A p99 of 110 µs became 10.8 s tonight. A design that is correct only when the system is fast is wrong during a rush, and that is when people cancel most.
> - **Honest status messages are cheap.** "Cancel requested", then "Cancelled" or "Too late, filled", usually within about 3 ms. The spinner was a screen design problem, not a correctness problem.
> - **There is a well-known public example.** In May 2012, Nasdaq ran the opening auction for Facebook shares. It let cancels arrive while it was still calculating the opening price. Each cancel failed a check and forced a new calculation, and the system went round in a loop. More than 30,000 orders were stuck for over two hours.
> - **When another choice is better:** when the gateway really is the owner. An example is a stop order held at the gateway (or on the user's device) and never sent to the engine. It can be cancelled there, truthfully, because no one else can change it.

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

A replay rule is now checked on every replay: for the same order, there is no `FILL` after `CANCELLED`, and no `CANCELLED` after a full fill.

These are the order states, as the app now shows them:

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

**5. Protections in `tvara-guard`, all sequenced.** `tvara-guard` is in charge of the exchange's safety controls. It sends them as commands into the shard's input queue. So the engine applies them in order, and replay gives the same result.

- **Price bands:** ±10% (crypto) around a moving 5-minute reference price. Trades outside the band are rejected. If the price stays at the band edge for 15 seconds, the book pauses for 5 minutes. Tvara's rule is copied from the US Limit Up-Limit Down system.
- **Market-order collars:** still ±5% of the last trade price. A market order (buy or sell at any price) becomes a limit order with a safe limit (from Chapter 3).
- **Kill switches (emergency off switches) at four levels:** account, API key, symbol, whole exchange. Each goes through the sequencer and is tested every week in production on a test account and symbol. In 2012, at Knight Capital, a US trading firm, 97 automated emails warned of the error before the market opened. The firm still lost more than 460 million US dollars in about 45 minutes. If you have not tested a kill switch recently, you do not know that it works.

LDOO's settings became sequenced configuration **v211**: band ±10%, tick (smallest price step) ₹0.0001. It is entered as a `CONFIG` input on shard 41 and replayed every night.

The live settings command was no longer needed, so someone made a ticket: *TVR-4471, remove AdminOps.setBand*. Two weeks later, in a review of open tasks, someone changed it to "won't do: keep as emergency lever". Everyone agreed, because it had saved the night.

**6. Post-trade, event-driven.** `tvara-bridge` reads the engine's output journal and sends it to Kafka:

- `tvara.trades.v1`, keyed by `account_id`, 96 partitions, so one account's trades stay in order;
- `tvara.orders.v1`.

The consumers (programs that read from Kafka) use `trade_id` so that reading a message twice changes nothing:

```sql
-- tvara-ledger consumer: apply each trade exactly once, however often Kafka delivers it
INSERT INTO applied_trades (trade_id, account_id, applied_at)
VALUES (:trade_id, :account_id, now())
ON CONFLICT (trade_id) DO NOTHING
RETURNING trade_id;        -- no row returned: already applied, skip the ledger entries
```

`tvara-clearing`, `tvara-settle` (T+1 stocks, which complete the next day, and crypto wallet moves), `tvara-wallet`, `tvara-notify` and `tvara-surveil` use the same method. `tvara-surveil` does so only on the stream that never loses data.

There are two balances, and they are different on purpose:

- **available to trade** in `tvara-risk`: always exact, updated on every fill;
- **available to withdraw** in `tvara-ledger`: only completed money, which may be a little behind.

This separation is why a lag of 4.2M events could not affect matching.

**7. Failover and DR.** (DR means disaster recovery.) Each shard has a hot standby (a ready second copy) in DC1, data centre 1. A watchdog program checks a heartbeat (an "I am alive" signal) every 500 ms.

After three missed heartbeats, the standby takes over. The RTO (time to recover) is under 2 seconds. Copying is still asynchronous (the main server does not wait for the copy; lag p99 0.6 ms).

This saves about 100 µs on Dhara's p99. DC2 in Chennai has a ready copy that is also asynchronous. A person must switch to it by hand.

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

A sequenced `MOVE`, from start to end:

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

**Rehearsal results.** Naveen replayed listing night against Match v4, at 1.5× the traffic.

- LDOO ran at **168,000 msgs/s** on its own core at 3.1 µs: **52% busy**.
- Engine reply p99 was **140 µs**; end-to-end p99 at the gateway was **2.1 ms**.
- ETH-INR p99 was **38 µs**, not affected.
- The "no fill after cancel" rule checked **41M events** with **0 violations**.
- Each scripted `MOVE` paused its symbol for 31 to 44 ms.

Hari stuck the rehearsal's chart of busy shards under his "p99.9 or it didn't happen" note. The tallest bar was 52%.

## 6 · Wait, why this? Rapid-fire questions

These questions cover balances, halts and moving items between shards.

### Q1. Why are balances allowed to be eventually consistent? It's money.

*Asked by Bhavesh, whose firm moves a lot of it.*

**Reasoning and trade-offs:** (Eventually consistent means the data catches up a little later.) Money can be lost only through decisions, and these are made in two places that are always exact:

- the engine decides which order fills, and at what price;
- `tvara-risk` decides whether you can afford it, and holds the money before the order gets a number.

Everything after that only records decisions already made. A ledger three seconds behind cannot create a bad trade. It can only show a statement that is three seconds old. Withdrawals read the completed balance, so nobody can withdraw money that is not settled.

To keep the ledger exactly in step with the engine, every fill would need a transaction across systems and a database round trip. Chapter 1 removed exactly that. The cost of our choice is two balances on screen, consumers that are safe to repeat, and regular checks that the records match.

**Another choice is better** at small size. A broker with one database and a few orders a minute can keep everything in one ACID transaction (all steps succeed or all fail).

### Q2. Why have halts at all on a market that never closes?

*Asked by Nirmala, who has to explain every halt.*

**Reasoning and trade-offs:** Because thin books can fall step after step. In June 2017, one market sell order worth several million dollars hit the ETH-USD book on GDAX (a crypto exchange). The price fell from about 320 US dollars to as low as 10 cents.

This set off 800 stop-loss orders and forced sales. Coinbase, the owner, paid back affected customers.

Tonight LDOO went +38% and then −52% in nine minutes, with stop orders and forced sales feeding each other. A band blocks a strange price that lasts only a millisecond but harms everyone whose stop order it starts.

The cost is that sometimes a book is stopped when the price move was real. Copying the US band-and-pause rules means you can explain them in one paragraph. **Another choice is better** on very large, busy books, where a wrong halt costs more than the rare fall it prevents.

### Q3. Why not rebalance shards automatically every minute?

*Asked by Hari, about his own design.*

**Reasoning and trade-offs:** Each move is a handover through the sequencer. It needs a pause of about 40 ms for that symbol, a copy of the book, a new routing version, and market makers connecting again.

If we moved every minute based on a jumpy load signal, symbols would keep moving back and forth. The moves would cost more than the imbalance they fix.

Measuring every hour, at the 7-day peak, and moving only when the difference is big enough, is enough. This works because the target leaves 50% spare. Surprises are covered by the rule for new coins and a manual `MOVE` with one command.

**Another choice is better** for stateless services (services that keep no data). There, moving work costs nothing, and a load balancer can choose again for every request.

### Q4. Why Kafka downstream instead of letting post-trade services read the journal directly?

*Asked by Sahana.*

**Reasoning and trade-offs:** The journal is the engine's own file on a fast local disk, and speed matters there. Every extra reader adds load on the engine server and gives a reason to touch it during an incident.

Kafka gives each later service:

- its own consumer group and offsets (its own reading position);
- saved history, so it can replay;
- partitions by account.

It also lets a slow consumer (tonight, the ledger) fall behind safely. The costs are one more system and a second copy of the data. Consumers must also be safe to repeat, because Kafka may deliver a message more than once. [Consumers, consumer groups and offsets](#messaging-kafka/h-consumers-consumer-groups-and-offsets) explains how it works.

**Another choice is better** with one or two consumers in the same data centre. Reading the journal directly has fewer parts that can break.

## 7 · The cliffhanger

Weeks later the busy coin is quiet. A new readiness board raises questions.

**Five weeks later. A Wednesday, 18:20.**

LDOO now trades quietly on its own core, about 9% busy. The "no fill after cancel" rule has checked 2.1 billion events without one failure. Naveen has put a new board up in the fishbowl. Nobody asked him to make it.

```plaintext
TVARA GLOBAL · readiness board
  sessions from outside India:   31%  (growing 4% a month)
  RTT to DC1 p50:  Singapore 64 ms   Frankfurt 128 ms   Virginia 210 ms
  standby replication:  async   lag p99 0.6 ms
  last failover drill:  never
```

Kumud reads it twice. Thirty-one per cent of sessions come from outside India. All the books are in one building in Navi Mumbai. The standby copy is asynchronous. The last line has no date at all.

Then the brass bell rings. Twice.

Shankar stands at his door and holds up his phone. "**Tvara Global.** Crypto licences in three regions: Singapore, the EU, the US. Access points in all three by the end of the year. The board just approved it. Target: one hundred million accounts."

Behind him, Nirmala takes the cap off her red pen and says nothing yet.

Shankar's phone buzzes. It is Bhavesh, on speaker. "I'll want my own server racks in your Navi Mumbai hall, and a multicast feed (one message sent to many at once), not WebSockets. Your p99 decides my profit margin, Shankar. And from Frankfurt, the delay is 128 milliseconds."

Hari looks at the last line of Naveen's board. *Last failover drill: never.*

**→ Next: [Chapter 5 · Two Kings](#sc-s4-c5)**

## The maths, step by step

This section works out the busy core, the queue and the wait.

This section works out every number in this chapter. The money figures belong to this story and are illustrative.

**1. The API mix.**

- Orders 182,000 + REST 104,000 + session 20,000 + WebSocket control 4,000 = **310,000 RPS**.
- Orders: 64,000 new + 92,000 cancel + 26,000 replace = **182,000/s**.
- That is 182 ÷ 310 = **58.7%** of API traffic.
- Cancels are 92 ÷ 182 = **50.5%** of order messages.
- LDOO: 112 ÷ 182 = **61.5%**.

**2. Bandwidth.** (How much data moves over the network.)

- Market data: 900,000 × 11 = **9.9M msgs/s**.
- × 70 B = **693 MB/s**.
- × 8 = 5,544 Mbit/s, about **5.5 Gbit/s**.
- That is about 34.7 Mbit/s on each of 160 pods.
- Inbound: 182,000 × 150 B = **27.3 MB/s** = **218.4 Mbit/s**.

**3. Shard-17 demand and service time.**

- Arrivals: 112,000 + 6,000 + 4,000 = **122,000/s**.
- LDOO work: 112,000 × 11 µs = 1,232,000 µs.
- Other work: 10,000 × 2.5 µs = 25,000 µs.
- Total: **1,257,000 µs of work every second**.
- Average time per message: 1,257,000 ÷ 122,000 = **10.30 µs**.
- Capacity: 1,000,000 ÷ 10.30 ≈ **97,060 msgs/s**.
- How busy: 122,000 ÷ 97,060 = **1.257**.
- Check another way: 1.257 seconds of work each second on one core. Both agree.

**4. Ring fill and wait.**

- Extra arrivals: 122,000 − 97,060 = **24,940/s**.
- Time to fill: 1,048,576 ÷ 24,940 = **42.0 s** (21:01:30 → 21:02:12).
- Wait when the ring is full: 1,048,576 ÷ 97,060 = **10.80 s**.
- Ring memory: 1,048,576 × 128 B = **128 MiB**.
- O-77310452's cancel took 52.1 − 41.2 = **10.9 s** to be handled. That is the ring wait plus gateway and network time.

**5. Money.**

- 4,870 × ₹7,900 = ₹3,84,73,000, about **₹3.85 crore** of fills.
- Payback of ₹1.12 crore (illustrative) over 1,312 customers is about ₹8,537 each.
- LDOO's price: 3.2 × 1.38 = **₹4.4160**, then 4.416 × 0.48 = **₹2.1197**.

**6. After the fix.**

- 11.0 − 4.2 − 2.1 − 1.6 = **3.1 µs**.
- Capacity: 1,000,000 ÷ 3.1 ≈ **322,580 msgs/s**.
- Tonight's traffic: 112,000 × 3.1 = 347,200 µs = **34.7% busy**, inside the 50% target.
- Rehearsal at 1.5×: 168,000 × 3.1 = 520,800 µs = **52% busy**. This is the stress test margin.

**7. Journal.**

- 35,000 inputs/s on average × 86,400 = **3.024B a day**.
- × 128 B ≈ **387 GB/day**.
- Monthly: 387 × 30 = 11,610 GB.
- ÷ 4 = **2.9 TB** archived.

**8. Kafka skew.** (Skew means one part gets much more than the others.)

- 14,000 fills/s ÷ 96 partitions = **146/s** on average.
- One account with 20% of fills: **2,800/s** on one partition.
- That is **19.2 times** the average.

**9. Cost per account.** $1.6M ÷ 10.4M = **$0.154 a month (illustrative)**, down from $0.20 in Chapter 3 (illustrative).

## In plain English

The same problem is told as a sweet shop before Diwali.

Think of a sweet shop in Pune the week before Diwali. Each sweet has its own tray. Each worker serves a queue, strictly in order. To share the work, the owner gave every worker about the same number of trays. The laddoo worker also sells jalebi, peda and 45 others.

Then everyone wants laddoos. Every laddoo order takes a lot of work: weighing, boxing, a ribbon, a receipt. The queue goes out of the door. The man who wants 250 grams of jalebi is stuck in the same queue.

At the same time, the doorman tries to help. When someone shouts that they want to cancel, he says "Your order's cancelled". Inside, the worker is already tying the ribbon on their box.

You cannot split one tray between two counters, or the two workers will argue about who came first. So:

- laddoos get their own counter;
- someone else does the ribbons and receipts;
- the doorman learns to say "I've passed your cancellation to the counter".

Where the comparison stops working: a sweet shop cannot measure every hour how many seconds each tray costs and plan its counters again. Tvara can. Also, a shop queue has no fixed number of places after which people are turned away at the door.

Tvara's ring has that. This is why a bad night did not become a crashed engine.

## Edge cases and exceptions

These cases show where hot items and cancels still need care.

(Edge cases are unusual situations that can still happen.)

- **Cost-aware placement cannot predict a surprise.** It plans from the last 7 days. A new coin or sudden news can still put an unmeasured book on a shared core. That is why new coins start alone for 72 hours.
- **A core of its own still has a limit.** At 3.1 µs, one core can handle a book up to about 322,000 msgs/s. Beyond that, the choices are cheaper messages, rate limits per account and a halt.
- **Sequenced controls wait in the queue.** A `HALT` behind a full ring works only when its turn comes (11 s tonight). Stopping orders at the gateway is the quick action. The sequenced halt is the official one. You need both.
- **"Cancel requested" still promises an answer.** If a shard is overloaded, customers wait for the final state. The app must show how long the request has been waiting. It must never send the cancel again automatically with a new ID.
- **Safe repeats need a key that is unique for ever.** `trade_id = seq × 16 + n` is unique within one engine history. Anything that gives new order numbers (a move, a failover) must keep trade IDs unique. If not, `ON CONFLICT DO NOTHING` will silently throw away a real trade.
- **A band slows a fall; it does not stop it.** Ten five-minute steps, each inside the band, can still take LDOO down 52%, and every trade is valid.
- **The emergency tool is still there.** The live settings command writes to one engine's memory without the journal. A sequenced `CONFIG` command replaces it, but the old way was not removed.

## How to use this in an interview

Use this section to practise explaining hot partitions in an interview.

Busy partitions and "who gives the answer?" come up in every design for an exchange, ticket booking or flash sale. Interviewers want to see two things. You can tell the difference between sharing out names and sharing out load. And you know which part owns each decision.

**Things to say:**

1. "One book per thread, split by symbol. I place symbols by measured cost (msgs/s × µs/msg) with spare capacity, not by hash."
2. "A busy book can't be split without breaking price-time priority. It gets its own core and cheaper messages."
3. "A cancel is a request. Only the engine says 'cancelled' or 'too late to cancel', and a replay rule checks it."
4. "Price bands, halts and kill switches go through the sequencer, so they replay. We test kill switches regularly."
5. "Matching and risk are always exact. After-trade work goes through Kafka to consumers that are safe to repeat. Available to trade and available to withdraw are different balances on purpose."

| Red flag | Strong answer |
|---|---|
| "Use consistent hashing and the load is balanced" | "Hashing shares out names, not cost. I'd measure msgs/s × µs/msg for each symbol. I'd pack them to 50% per core. The top few get their own cores." |
| "Cancel is just a delete in the order table" | "Cancel is a request to the book's one writer. A fill can happen first. The states are: cancel pending, then cancelled or too late." |
| "Make the ledger strongly consistent with the engine in one distributed transaction" | "Keep the engine and risk exact, because money is decided there. Later steps can catch up and are safe to repeat. Withdrawals read settled balances." |

**Bar-raiser follow-up:** *"Your hottest symbol now has its own core. Next week a coin arrives that needs 1.4 cores even at your optimised 3.1 µs. What do you do?"*

**Answer:** 1.4 cores at 3.1 µs is about 450,000 msgs/s, and one book cannot be split. So there are three choices:

- **Make each message cheaper again.** Study the remaining 3.1 µs and memory cache misses. Use a simple array of price levels for the busy price range.
- **Send fewer messages.** Set limits for each user level. Limit how many orders market makers can send for each trade. Use a bigger price step, so there is less cancel-and-replace traffic.
- **Change the market rules for that coin.** For example, frequent batch auctions, which drop strict time order inside each batch.

The last one is a product and legal decision. So it goes to the compliance (legal rules) team, not into a scaling task. Meanwhile, the gateway rejects that symbol's extra traffic at the door, so no other book suffers.

## Mini-challenges

Try these problems to practise the queue sums.

> **Mini-challenge:** Suppose Phase B had moved LDOO to its own core but left its cost at 11 µs per message. At listing night's 112,000 msgs/s, how busy is that core? What is the highest LDOO rate it can handle? What must the cost per message be to keep LDOO under the 50% planning target at 112,000 msgs/s?

<details><summary>Answer</summary>

How busy: 112,000 × 11 µs = 1,232,000 µs of work every second, so **ρ = 1.23**. The core is still overloaded. Its capacity is 1,000,000 ÷ 11 ≈ **90,909 msgs/s**.

So the queue would grow by 112,000 − 90,909 ≈ 21,090 each second. A core of its own helps ETH-INR (which was stuck behind LDOO), but it does not help LDOO.

For 50% at 112,000 msgs/s, you can use 0.5 s of work each second. 0.5 s ÷ 112,000 = **4.46 µs per message**. The Phase B changes reach 3.1 µs, which gives 34.7%, well inside the target.

That is why the fix needed both parts. Separating protects the other books. Cheaper messages protect the busy book itself.

</details>

> **Mini-challenge:** Another shard has a ring with 2^20 slots, and its matcher can handle 80,000 msgs/s. A news event raises arrivals to 110,000 msgs/s. How long until the ring is full? How long does an order wait if it enters a full ring? If the gateway limited each account so that arrivals fell to 85,000 msgs/s, how long would the ring take to fill?

<details><summary>Answer</summary>

Extra: 110,000 − 80,000 = **30,000/s**. Time to fill: 1,048,576 ÷ 30,000 = **35.0 s**. Wait when the ring is full: 1,048,576 ÷ 80,000 = **13.1 s**.

With the limit of 85,000/s, the extra is only 5,000/s. So the ring fills in 1,048,576 ÷ 5,000 = **210 s**, about 3.5 minutes. This does not fix the problem (ρ = 85,000 ÷ 80,000 = 1.06, still above 1).

But it gives time for a halt, a move or a price band to work. To keep ρ under 1, arrivals must fall below 80,000, or the cost per message must fall.

</details>

> **Mini-challenge:** `tvara.trades.v1` has 96 partitions, split by `account_id`. At peak, the exchange makes 14,000 fill events a second. Dhara's one market-making account gets 20% of fills. What is the average rate per partition, the rate on Dhara's partition, and the skew factor? If each ledger consumer handles 1,500 events/s, how fast does the lag grow on Dhara's partition?

<details><summary>Answer</summary>

Average: 14,000 ÷ 96 = **146 events/s** per partition. (To be exact, the other 95 share 11,200, about 118/s each.) Dhara's partition: 14,000 × 0.20 = **2,800/s**. Skew: 2,800 ÷ 146 ≈ **19.2 times** the average.

Lag growth on that partition: 2,800 − 1,500 = **1,300 events/s**, about 4.7M an hour. More partitions do not help, because one key always goes to one partition. Two things help: several workers inside the partition, split by `(account_id, asset)`, which keeps the order for each key; or writing to the ledger in batches.

And this is after matching: the lag delays "available to withdraw", not matching.

</details>

## Check your understanding

1. **What two numbers determine a symbol's load on an engine core, and why doesn't consistent hashing see them?**

<details><summary>Answer</summary>

Messages per second, and microseconds per message. Multiply them to get seconds of core work per second. Consistent hashing uses only the name (key).

So it shares books equally by count and knows nothing about traffic or cost. It gave each shard an equal number of books, 48 on this one, while one of them alone needed 1.23 cores.

</details>

2. **What does FIX tag 102 value 0 mean, and on which message does it appear?**

<details><summary>Answer</summary>

Tag 102 is `CxlRejReason` (the reason a cancel was rejected). It is on the Order Cancel Reject message (MsgType 9). Value 0 means "Too late to cancel": the order was already filled, or otherwise finished, before the cancel was handled.

On listing night the engine sent it 4,870 times, correctly. The bug was that the gateway had already told those customers "Cancelled".

</details>

3. **What happens if a sequenced `HALT` is sent for a symbol whose shard ring is full?**

<details><summary>Answer</summary>

It waits its turn like any other input: about 10.8 s behind a full ring (11 s on listing night). Everything numbered before it still happens. This is right for determinism, but slow in a crisis.

So the gateway also stops accepting that symbol's orders at once. The gateway can refuse work at the door. Only the engine changes the book.

</details>

4. **What happens if `tvara-ledger` falls 4.2 million events behind on `tvara.trades.v1`?**

<details><summary>Answer</summary>

Matching and the risk check before trading are not affected. The bridge reads the engine's output after the work is done, and nothing in Kafka can push back on the engine. Statements, notifications and "available to withdraw" are delayed.

"Available to trade" in `tvara-risk` is not. Because the consumers are safe to repeat, this is only a delay, not wrong data.

</details>

5. **A product manager wants cancels to feel instant again. Would you bring back the fast ack with a shorter timeout, or keep "Cancel requested"? Why?**

<details><summary>Answer</summary>

Keep "Cancel requested". A fast reply from a part that does not own the book is a guess. The guess is wrong exactly when the shard is slow, and that is when people cancel most.

On a healthy shard the true answer arrives in about 3 ms, and a well-designed waiting state hides this. A timeout only changes how often the wrong answer happens, not whether it can happen.

</details>

6. **For a newly listed coin with no history, would you place it by the cost model or on a dedicated core? Why?**

<details><summary>Answer</summary>

A core of its own, with a high assumed cost, for 72 hours. The cost model needs a 7-day peak, and a new coin has none. Listing night is when demand is hardest to predict.

After you have measured it, a sequenced `MOVE` can put it on a shared core if it is quiet. An extra core is cheap. A surprise on a shared core is not.

</details>

7. **Quick calculation: a shard has arrivals of 50,000 msgs/s at 2.5 µs and 20,000 msgs/s at 9 µs. What is its utilisation, and does it meet the 50% planning target?**

<details><summary>Answer</summary>

First group: 50,000 × 2.5 = 125,000 µs. Second group: 20,000 × 9 = 180,000 µs. Total: 305,000 µs of work every second.

So **ρ = 0.305, about 31%**. It meets the 50% target easily. Note that the 20,000 msgs/s symbol is 29% of the messages but 59% of the work. Placing by count cannot see this.

</details>

8. **Quick calculation: take an average of 35,000 inputs a second with 128-byte records.** What is the journal volume per day, and what is the monthly compressed archive at 4:1?

<details><summary>Answer</summary>

35,000 × 86,400 = 3.024 billion inputs a day. × 128 B ≈ **387 GB/day**. Over 30 days: 11,610 GB. With 4:1 compression, about **2.9 TB/month**. The journal is the true record for replay, moves and audits, so the archive is kept and not deleted.

</details>

## Key takeaways

- **Share out load, not names.** A symbol's load is msgs/s × µs/msg. Place by measured cost and keep spare capacity. Hashing only shares out counts.
- **A busy book cannot be split.** Give it its own core and make every message cheaper.
- **Only the owner of the book says what happened in it.** A cancel is a request. Show "Cancel requested", then "Cancelled" or "Too late". Check this with a replay rule.
- **A queue with a fixed size turns overload into clear rejections:** 10.8 s of waiting and clean `SYSTEM_BUSY` messages, not a crashed engine.
- **Safety controls go through the sequencer, and they share the queue.** Stop orders at the gateway for speed. Send the halt through the sequencer for the official record.
- **Be exact where money is decided, and let later steps catch up.** Lag delays statements, not trades.
- **Emergency tools stay after the emergency ends.** Anything that changes the engine outside the sequencer needs an owner and a removal date.

## What next?

- **Next:** [Chapter 5 · Two Kings](#sc-s4-c5). Tvara Global starts in three regions at 3.4 million requests a second. The book is still in one building, and a two-second disk freeze gives one shard group two leaders.
- **Deep dive:**
  - [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem)
  - [Market protections: bands, halts and kill switches](#fin-risk-settlement/h-part-b-market-protections)
  - [Pending, held and available balances](#fin-ledger/h-pending-held-and-available-balances)
  - [Black Friday kill switches nobody has tested](#perf-m02/h-q104-black-friday-kill-switches-nobody-has-tested)
- **Challenge the team:**
  - Your system has a part that answers customers from a saved copy of data it does not own. What does it say when the owner is ten seconds behind, and who decided that?
  - You must choose which mistake to avoid: a wrong halt on a real price move, or a missed halt on a sudden crash. Which do you design against, and how would you explain your choice to a regulator in one paragraph?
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
