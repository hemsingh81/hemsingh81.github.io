---
title: Tvara Exchange · Ch 5 · Two kings
track: The Scale Chronicles
date: 2026-12-15
summary: Tvara now handles 3.4 million requests a second. A disk freezes for two seconds, and the standby server takes over while the main server is only paused. Two matching engines run the same books for 2.1 seconds. Tvara learns that a safe takeover needs terms, a majority and fencing, not just heartbeats and hope.
---

Tvara now serves the world, but each order book still lives in one building. This chapter shows why a paused server is harder to handle than a dead one.

## Learning objectives

After reading this page, you'll be able to:

- Explain why a missed heartbeat can't tell dead from paused.
- Describe how terms and majority commits make two leaders harmless.
- Say why one book can't run in two regions at once.
- Fence old leaders at every receiver.
- Upgrade an engine with no downtime.

## In short

Here's the whole chapter in brief. A **hot standby** is a second copy that is ready to take over.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Tvara Global now serves 104 million accounts on three continents. But every order book (the list of waiting orders for one item) is still in one building in Navi Mumbai. It must be, because one book needs one single order of events.

Each group of books has:

- a primary (main) engine;
- a hot standby (a ready second copy), which gets the data a moment later;
- a watchdog program that makes the standby take over after 1.5 seconds without a heartbeat (an "I am alive" signal).

On Thursday night, the primary for shard group G7 has a problem. G7 holds BTC-USD. The primary does not crash. Its journal disk (the disk that saves every order) freezes for 2.1 seconds. So its heartbeats stop.

- The standby takes over.
- Then the disk wakes up.
- The old primary keeps matching orders as if nothing happened.
- For 2.1 seconds, two engines run the same books.
- 9,640 trades have to be cancelled.

The fix is a shared, copied log for each shard group, using Raft (a method for servers to agree):

- an input counts only when a majority of servers has it;
- every message carries a **term** (the leader's number);
- everything that receives messages rejects a lower term.

A paused leader can come back, but it can never act again.

| Scale card | |
|---|---|
| Users | 104M accounts, 21M daily active, 6.2M at the same time at peak |
| Peak RPS | 3.4M API requests a second, of which 1.15M are order messages |
| Data | about 2.9 TB of journal a day per replica (copy) |
| Latency target | engine p99 under 150 µs; wire-to-wire p99 under 250 µs for firms with servers in the same building |
| Monthly cost | about $9.8M (illustrative) |

> **Related tracks:** [Leader election and split brain](#sd-coordination/h-part-c-leader-election-and-split-brain) covers the general problem. [Leader election with a lease plus an epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing) shows fencing in a simpler case. [RPO and RTO](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything) defines the two numbers that people argue about in this chapter.

## Words you need

| Word | Simple meaning |
|---|---|
| Primary / leader | The server that is in charge now |
| Standby | A second server, ready to take over |
| Failover | The standby takes over from the primary |
| Split brain | Two servers both think they are the leader |
| Watchdog | A program that watches for signs of life |
| Term | A number for each period of leadership. A higher number is newer. |
| Quorum | The majority needed to agree, such as 2 of 3 |
| Fencing | Blocking an old leader so it cannot act |
| Commit | An input is safely saved and now counts |
| fsync | Force the data onto the disk, so a power cut cannot lose it |
| RPO | How much recent data you can lose in a failure |
| RTO | How long it takes to recover |
| Multicast | One message sent once and received by many |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| Colocated | A customer's server placed in the same building as the exchange |

## Previously on Tvara

A short recap of the board from last chapter comes first.

Chapter 4 ended with Naveen's readiness board:

- 31% of sessions came from outside India;
- it took 210 ms to get from Virginia to the books in Navi Mumbai;
- the standby copy was asynchronous (the primary does not wait for it);
- the last line said *last failover drill: never*.

Shankar rang the bell twice for **Tvara Global**. Bhavesh asked for his own server racks and a multicast feed.

He got both. Seventeen months later:

- Dhara Liquidity's servers are in the DC1 (data centre 1) customer hall, reading the new **TVX-MD** multicast price feeds.
- Access points in Singapore, Frankfurt and Virginia receive connections and send orders home.
- The engine has grown to 96 shards in 32 shard groups.
- A Raft log has been running in shadow (running alongside, with no real effect) for six months. It is planned for "next quarter".
- Kumud's Why Book has reached page 410.

The failover drill line still says *never*.

## 1 · The scene and the scale numbers

It's the busiest hour of the week, in India and abroad at once.

**Year 4, Month 7. Thursday, 21:10 IST. The Lower Parel operations room.**

This is the busiest hour of Tvara's week. It is evening in India and morning in the US. Crypto prices are moving, and Tvara Global's American customers have just finished their coffee.

- Naveen has the brick and the night shift.
- Kumud is learning the on-call duty for the first time. She has brought two pens, in case one stops working.
- Hari is at home with a laptop and a chai timer.
- Sahana is in Singapore, opening the new access point. Her face fills one corner of the wall screen.

Shankar is not in the office. He is in a television studio in Worli, under hot lights. He is about to tell a business channel's evening audience how Tvara built "the fastest fair exchange in Asia".

At 21:13, Hari writes in the chat that his chai took 241,880,000 µs. Nobody answers. Everything is green.

| Metric | Value at the 21:14 peak |
|---|---|
| Registered accounts | **104M**; DAU (daily active users) 21M; most sessions at the same time **6.2M** |
| Instruments (things to trade) | 2,600 stocks (market hours) + 310 crypto pairs (24/7) |
| Peak API | **3.4M RPS** = order messages 1.15M + REST reads 1.6M + login, session and WebSocket control 0.65M |
| Read/write | REST reads 1.6M : orders 1.15M, about 1.4 : 1. If market data counts as reads, about 120 : 1. **The hard part is still the stream of orders for one book, and now it must also be safely copied.** |
| Hottest book | **BTC-USD 240,000 msgs/s** on one core at 3.1 µs a message: 74% busy |
| Internal market data | 2.4M msgs/s on each multicast feed (A and B); ITCH-style messages (a compact binary format) of about 40 B → 96 MB/s ≈ **768 Mbit/s per feed**; 35 messages per packet → about 68,600 packets/s |
| Edge market data (to users) | 6.2M connections × 22 msgs/s ≈ **136M msgs/s** × 90 B ≈ 12.3 GB/s ≈ **98 Gbit/s**, about 0.1 Tbit/s from edge PoPs (local server sites) |
| Inbound orders | 1.15M × 150 B ≈ 172.5 MB/s ≈ **1.4 Gbit/s** |
| Message sizes | journal record 128 B; TBX order 64 B; multicast message about 40 B; edge WebSocket message 90 B |
| Engine | Match v4: **96 shards in 32 shard groups**. Each group has one sequencer (gives every input a number) and journal, up to three matcher cores, a primary and an async hot standby in DC1, and a warm async copy in DC2 |
| Data | about 22.5B inputs a day × 128 B ≈ **2.9 TB/day per replica** |
| Access delay (round trip to DC1, p50) | Singapore 64 ms, Frankfurt 128 ms, Virginia 210 ms |
| Latency | engine p50 18 µs, p95 55 µs, p99 92 µs (target p99 < 150 µs); colocated wire-to-wire p50 61 µs, p99 190 µs (target < 250 µs) |
| Availability | 99.99%; RTO < 2 s; RPO 0 for orders already confirmed in DC1 (the stated target; see section 3) |
| Team | 420 engineers |
| Monthly cost | **$9.8M (illustrative)**; edge and PoPs are the biggest part |

**The business goal.** Tvara Global told the three regulators (government bodies that check exchanges) that it offers "one fair book, honestly priced access". Bhavesh's firm is now 11% of the trading on the exchange. Tonight Shankar plans to say "fair" on live television about eleven times.

## 2 · The architecture before it breaks

This shows one group of books, its engines and the watchdog.

A shard group is the unit that gets copied. It has one sequencer, one journal, and up to three matcher cores. (A matcher matches buyers with sellers.) G7 holds BTC-USD on its own core and 11 smaller books on the other cores.

```mermaid
flowchart LR
    MM["Colocated market makers<br/>in DC1"] --> GW["tvara-gw<br/>112 gateways"]
    AP["Access points<br/>Singapore, Frankfurt, Virginia"] --> GW
    GW --> Disc["Service discovery<br/>who is primary, TTL 1 s"]
    GW --> P["G7 primary<br/>sequencer, journal, matchers"]
    P -- "async journal stream" --> S["G7 hot standby<br/>DC1, lag p99 0.6 ms"]
    S -- "watchdog: 3 missed<br/>500 ms heartbeats" --> Disc
    P -- "async" --> DR["DC2 Chennai<br/>warm replica"]
    P --> MD["tvara-md<br/>TVX-MD feeds A and B"]
    MD --> MM
    MD --> Edge["Edge relays and PoPs<br/>6.2M WebSockets"]
    P --> Bridge["tvara-bridge to Kafka"]
```

The normal path and the failover path, step by step:

1. A gateway (the front door service) looks up G7's primary in service discovery (a directory of who is where). It keeps the answer and refreshes it every second. It sends the order using TBX.
2. The primary's sequencer gives the input a `seq` number. It writes it to the journal, saving several together (group commit). Only then may the matcher process it. Journal first, match second: this is Chapter 1's rule.
3. After each save to disk (fsync), the primary sends the new records to the hot standby. **The standby treats each of these sends as a heartbeat.** A primary with no work sends an empty one every 500 ms.
4. The matcher's outputs go to `tvara-md` (multicast feeds A and B), back to the gateway as replies and fills (completed trades), and to `tvara-bridge`. Trade IDs are `seq × 16 + n`.
5. **Failover:** say the standby gets nothing for 1.5 s (three missed heartbeats). It replays any records it has, makes itself the leader, and registers as primary in service discovery.
6. A gateway that waits more than 1 s for a reply reads discovery again and sends the order again to whoever is primary now.

The watchdog code, as written in the months after the LDOO night:

```java
// tvara-standby: Watchdog.java
void tick(long nowNanos) {
    if (nowNanos - lastFrameNanos > 3 * HEARTBEAT_NANOS) {     // 3 x 500 ms
        log.warn("primary silent for {} ms, promoting", (nowNanos - lastFrameNanos) / 1_000_000);
        engine.replayPending();
        engine.becomePrimary();                                // start sequencing
        discovery.register(group, self, ttlSeconds(1));        // tell the world
        // nothing tells the old primary to stop
    }
}
```

The last comment was added later, in red pen.

> **Aha!** A missed heartbeat answers only one question: "have I heard from the leader recently?" It cannot answer the important question: "can the leader still act?" A process may be paused, frozen or cut off from the network. It looks exactly like a dead one, until it comes back.

## 3 · The mistake and the war room

A disk freezes. You'll see two decisions that were both made for good reasons.

### The mistake

There were two decisions. Both were sensible. Both were made to meet Bhavesh's speed needs and the board's recovery time.

**The watchdog.**

- After the LDOO night, Naveen and Hari needed an RTO (recovery time) under two seconds. Tvara Global's licence applications required it.
- A standby that takes over when it hears nothing is the simplest design that does this.
- In every test it took about 1.6 seconds. The tests were `kill -9` (force the primary to stop) and pulling its network cable.
- Every test killed the primary. No test paused it.

**Asynchronous copying.**

- With synchronous copying, every reply would wait for a network round trip and a disk save on the standby. At that time this was about 100 µs.
- Bhavesh's target for colocated p99 was 250 µs, and the engine was already at 190 µs.
- So Hari approved asynchronous copying, with a p99 delay of 0.6 ms. The design document said "RPO effectively zero".
- Effectively zero is not zero. At G7's rate, 0.6 ms of delay is about 156 confirmed inputs that only the primary has.

> **War story:** In October 2020, the Tokyo Stock Exchange had a memory error on the No. 1 shared disk device of its trading system. The automatic switch to the No. 2 device also failed. The exchange stopped trading for the whole day. If you have never tested a failover against the kind of failure you really get, you do not know that it works.

Together, the two decisions allowed this: a primary that was **paused**, not dead, could come back and keep acting. Nothing told it that another server had taken over. So two engines could both believe they led the same books.

The Raft log would have stopped this. It was running in shadow, one quarter away from real use.

### Live incident timeline

| Time | Event |
|---|---|
| 21:14:07.200 | The journal disk (NVMe) on the G7 primary freezes inside the drive's own software. One save to disk takes **2,104 ms**. The matcher waits for it, so G7 stops matching. The stream to the standby (the heartbeat) stops too. |
| 21:14:08.700 | The standby has heard nothing for 1.5 s. It replays its records, **makes itself the leader**, and registers as primary in discovery. |
| 21:14:08.900 | Gateways whose orders have waited 1 s start to time out. They read discovery again and **send the orders again** to the new primary. |
| 21:14:09.300 | The old primary's disk save finishes. It processes its 2.1 s of waiting work. It keeps accepting orders from **47 of 112 gateways** that have not refreshed discovery. It does not know it has been replaced. |
| 21:14:09.900 | Market-making firms in the building see two different G7 books on TVX-MD, with two engine IDs and overlapping sequence numbers. |
| 21:14:11.300 | The last gateway switches to the new primary. |
| 21:14:11.400 | **Alert:** `DuplicateTradeId G7 count>100`. |
| 21:14:12.000 | Naveen presses the **G7 kill switch** (emergency stop): all 12 G7 symbols halt through the sequencer. Two matchers were running for about **2.1 s**. |
| 21:15:00 | Bhavesh, on the shared chat: "I have fills on a book that doesn't exist." |
| 21:16:00 | Naveen cuts the old primary's power from outside, using the hall's power controller. |
| 21:18:00 | Someone suggests that server clocks differ. The measured difference: 80 ns. |
| 21:20:00 | **CEO interruption.** Shankar is live on air. Someone slips a note under the camera. At the advert break he calls: "Which trades are real?" |
| 21:35:00 | Decision: the new primary's history is the official one. **9,640** trades by the old primary, made after the two split, are cancelled; **2,318** of them were double fills. |
| 21:50:00 | Nirmala sends the report to the regulator. |
| 22:05:00 | G7 starts again. Automatic failover is turned off (by hand only) until the fix. BTC-USD was closed for 51 minutes. |

### The war room

```plaintext
#inc-g7-two-primaries (created 21:14 by naveen.naidu)

[PagerDuty] TRIGGERED  #20417  tvara-match-prod  SEV-1
  DuplicateTradeId  group=G7  count=112 in 2s   threshold: >100
  engine_ids emitting for G7: 2   (g7-r1, g7-r2)
  since: 21:14:11.400      assigned: naveen.naidu (the brick)

naveen.naidu       21:14  IC. Two engine IDs emitting for G7. Kill switch G7 at 21:14:12. Halt confirmed.
kumud.patil        21:14  two?? the standby promoted at 08.7. why is r1 still emitting?
naveen.naidu       21:14  Timestamps or it didn't happen. r1 stopped at 07.2, resumed at 09.3. Getting why.
hari.iyengar       21:15  r1 didn't die. It paused. The watchdog can't tell the difference.
bhavesh.mehta      21:15  (Dhara, shared) I have fills on a book that doesn't exist. Two G7 books on
                          TVX-MD from 21:14:09.9. Which one am I short on?
sahana.s           21:15  Bhavesh, both until we say otherwise. You'll have a ruling on which trades stand within the hour.
naveen.naidu       21:16  r1 power-fenced via the hall PDU. It can't come back now even if it wants to.
hari.iyengar       21:16  We built high availability. Now we have it twice.
kumud.patil        21:17  r1 iostat: one fsync 2,104 ms at 21:14:07.2. NVMe log says firmware GC stall.
ops.engineer       21:18  could this be clock skew between r1 and r2? the timestamps overlap
naveen.naidu       21:18  It's never the clocks. PTP offsets 80 ns. And we order by seq, not time.
nirmala.chawla     21:19  I need a sentence by 21:45: which trades exist. Not which engine is nicer.
shankar.agarwal    21:20  I am ON AIR. Someone slipped me a note that says "G7 two primaries".
                          I said "fair" nine times tonight. Which trades are real?
sahana.s           21:21  Working on it. You'll have it before the next break.
kumud.patil        21:24  replaying both journals from the last common seq 88,412,907,331
hari.iyengar       21:31  r2 history: seen by 65 of 112 gateways, all colocated MMs after 09.9, and
                          the DC2 replica. r1 history: 47 gateways for up to 2.1s. r2 is the market.
naveen.naidu       21:35  Decision: r2 canonical. Bust 9,640 r1 trades after the divergence point.
                          2,318 of those were double fills of orders r2 also filled.
naveen.naidu       21:35  Two kings, one kingdom, 2.1 seconds of civil war.
nirmala.chawla     21:50  Regulator notified. Clearly-erroneous rule cited. Letters drafted.
naveen.naidu       22:05  G7 resumed. auto_failover=false on all 32 groups. Failover is a human now.
```

The bell in Lower Parel stayed silent. After the break, Shankar was back on air, and he did not say "fair" again.

## 4 · Live debugging

The team collects evidence in order, starting with the trade IDs.

A **heartbeat** is a regular "I am alive" signal.

Naveen led the incident. Kumud and Hari collected the evidence, in this order.

### Step 1 · The trade-ID collision detector

`tvara-bridge` checks every trade ID against the IDs it sent in the last 10 minutes. If an ID repeats with different contents, it is a Sev-1 (the most serious kind of incident).

```plaintext
DUPLICATE TRADE IDS · group G7 · 21:14:00 to 21:14:12
  trade_id range           first seen      second seen     same contents?
  1414606517296 ... 1414606522...   r2 21:14:08.73   r1 21:14:09.31   no
  ...
  total duplicate ids: 9,640   all with different contents
  window: 21:14:09.300 to 21:14:11.400
```

Both engines were numbering trades from the same `seq` numbers. Same IDs, different trades.

### Step 2 · Fills by engine ID

```plaintext
G7 trades by engine_id (1-second buckets)
  second        g7-r1 (old primary)   g7-r2 (standby, promoted)
  21:14:07      1,180                 0
  21:14:08      0                     2,940   <- promoted at 08.700
  21:14:09      4,412                 6,105   <- r1 resumes at 09.300
  21:14:10      3,960                 6,820
  21:14:11      1,268                 2,871   <- last gateway switches at 11.300
  21:14:12      0                     0       <- G7 kill switch
```

Two copies of the engine made trades for the same books in the same seconds. The 9,640 trades from r1 after 09.3 are the cancelled ones. This one table shows the whole incident.

### Step 3 · The discovery audit log

```plaintext
discovery audit · key /engine/G7/primary
  21:09:02.114  SET  g7-r1  ttl=1s   (renewed every 500 ms)
  21:14:07.613  EXPIRE g7-r1        (no renewal; r1 renewer blocked behind fsync)
  21:14:08.700  SET  g7-r2  ttl=1s   by watchdog on g7-r2
  21:14:09.302  CAS-FAIL g7-r1      (r1 renewer resumes, finds r2, logs error, CONTINUES)
```

The old primary did notice something. At 09.302 it failed to renew its entry in discovery and logged an error. Nothing in the engine was built to act on that error. Discovery said who should lead. Nothing made the old leader stop.

### Step 4 · Why the old primary paused

```bash
$ nvme error-log /dev/nvme0 | tail -3
  error_count: 1  status: 0x0  lba: n/a  vendor: internal GC timeout
$ iostat -x 1 /dev/nvme0   (from the node exporter, 21:14:07 to 21:14:10)
  r_await  w_await   aqu-sz  %util
  0.01     2104.2    41.0    100.0
  0.01        0.02    0.1      3.1
```

The disk's own software stopped to clean up its storage (garbage collection). One write took 2,104 ms. The program never crashed. Every thread that used the journal just waited, including the one that sent heartbeats.

### Step 5 · The gateway connection map

```plaintext
gateway → G7 target over time (112 gateways)
  21:14:08.700  promoted:          0 on r2   112 on r1
  21:14:09.300  r1 resumes:       38 on r2    74 on r1   (38 switched after 1 s order timeouts)
  21:14:10.300  discovery refresh: 65 on r2    47 on r1
  21:14:11.300  last switch:      112 on r2     0 on r1
  orders resent to r2 after a 1 s timeout: 31,000
```

A gateway switched only at two moments: when an order timed out, or when it refreshed its saved discovery entry. Forty-seven gateways were getting fast replies from r1 after 09.3. So nothing made them check again until their next refresh.

### Step 6 · Replay both journals from the last common seq

```bash
$ tvreplay diverge --group G7 --a r1.journal --b r2.journal
last common seq:     88,412,907,331
r1 inputs after it:  387,500   (backlog 224,750 · unswitched gateways 131,750 · also resent to r2 31,000)
r1 trades after it:  9,640
  of which double fills (same aggressor order filled on both r1 and r2):   2,318
  of which exist only on r1:                                               7,322
r2 trades after it:  canonical
```

Both engines continued from seq 88,412,907,332 with different inputs. Gateways had sent 31,000 orders a second time, so these were in both journals. The ones that could trade were filled twice, once on each engine. Everything else r1 did after the split never happened on r2.

> **Wait, why this?** *"Why can't BTC-USD run active-active, one book in Mumbai and one in Frankfurt? Then a failover wouldn't even be needed."* — Kumud
>
> (Active-active means both sites do the work at the same time.)
>
> **Reasoning and trade-offs:**
> - **One book needs one single order of events.** Say Mumbai and Frankfurt both accept orders for BTC-USD. They must agree which came first before either one matches. Otherwise both may fill the same waiting order. That is tonight's incident, built on purpose.
> - **Agreeing across 128 ms is slow.** To agree on each order, Mumbai and Frankfurt need at least one round trip, about 128 ms, for every order. That turns a 92 µs engine into a 130 ms engine.
> - **"The last write wins" cannot express price-time priority.** (Best price first, then earliest first.) There is no way to combine two answers to "who got the last 0.4 BTC at 64,210.50".
> - **What worldwide exchanges do instead:** one book in one place, access points in each region that forward orders, and an honest, published delay.
> - **When another choice is better:** separate books for each region (different markets with their own prices, and traders who balance them). Also products without an order book, such as request-for-quote. There, each trade is an agreement between two parties and not a match against shared data.

### Red herring 1: multicast feed B packet loss

A red herring is a clue that looks important but leads the wrong way. At 21:14 the market data dashboard showed 0.2% lost packets on TVX-MD feed B. Two G7 books were appearing on the feed, so it looked connected.

```plaintext
TVX-MD arbitration · 21:14:00 to 21:15:00
  feed A loss: 0.000%   feed B loss: 0.2% (switch port buffer, hall 2)
  gaps on B filled from A: 1,384     gaps on both A and B: 0
  tvara-retrans requests: 14         tvara-snap fallbacks: 0
```

Every packet missing on B arrived on A. That is exactly why there are two feeds. The 14 requests to send again came from two customers who do not combine the two feeds. The "two books" were real messages from two real engines, not damaged data. This was not the cause.

### Red herring 2: clock skew

(Clock skew means server clocks show different times.) Tvara no longer uses `chronyc`. It uses PTP (a very exact clock-sync method) with hardware timestamps. All clocks in DC1 were within 80 ns.

More important, nothing in the engine sorts by time. Both engines gave the same `seq` numbers to different inputs. "It's never the clocks," Naveen said, for the fifth chapter in a row. It was not the clocks.

### The root cause

**A paused primary started working again without knowing it had been replaced, because nothing in the design could tell it.**

- There was no term, no majority and no fencing.
- The standby could take over.
- But nothing could stop the old primary except a person with a power switch.

| 9,640 busted trades, by the old primary's inputs after the divergence point | Inputs | Share |
|---|---|---|
| Waiting work accepted before and during the 2.1 s freeze, processed after it | 224,750 | 58% |
| New inputs from the 47 gateways that had not switched | 131,750 | 34% |
| Orders that gateways had also sent again to the new primary (the 2,318 double fills come from these) | 31,000 | 8% |
| **Total** | **387,500** | **100%** |

| Contributing factor | What it allowed |
|---|---|
| The heartbeat travelled on the data copy stream | A disk freeze looked like a death |
| No term on outputs or inputs | Gateways, `tvara-md` and customers accepted both engines |
| Asynchronous copying | The new primary did not have about 156 confirmed inputs; RPO was not 0 |
| Sending again after a timeout, with no check by gateway message ID | The same order ran on both engines |
| A failed discovery renewal was only logged | The old primary had a clue and ignored it |

Nirmala's sentence for the regulator: *"For 2.1 seconds, two instances of Tvara's matching engine processed orders for the same 12 instruments. Trades from the instance most of the market could see are valid. 9,640 trades from the other are cancelled under Tvara's clearly-erroneous rule."*

## 5 · The two-phase fix

Phase A halts the affected items. Phase B makes a majority agree before anything counts.

> [!IMPORTANT]
> A timeout can't tell a dead leader from a paused one. Every receiver must refuse old leaders.

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 21:14:12 | G7 kill switch: 12 symbols halted through the sequencer | BTC-USD closed for 51 minutes |
| 21:16 | Cut the old primary's power from outside | Done by hand; needs a person at the controls |
| 21:35 | Official history = new primary; cancel 9,640 trades from the old primary; tell customers | Lost trust; complaints; a note to the regulator |
| 21:50 | Report to the regulator (Nirmala) | Formal review |
| 22:05 | Restart G7; `auto_failover=false` on all 32 groups | Recovery now takes minutes, with a person deciding |
| Next day | No new engine releases until Match v5 | Planned features are delayed by a quarter |

```bash
$ tvctl failover policy set --all-groups --mode manual --reason INC-20417
32/32 groups: watchdog promotion disabled; standby will alert, not promote
```

### Phase B · The permanent fix

The Raft log had run in shadow for six months. Now it became the release, Match v5, with three additions that the incident taught them.

**Design goals:**

1. At most one leader per shard group per term, and a paused leader can never send anything out.
2. RPO 0 (no data lost) for confirmed orders in DC1.
3. Every receiver can tell an old leader's output from the current one.
4. Engine upgrades and setting changes without downtime, using replay.

**1. A replicated log with terms.** Each shard group runs three copies in DC1:

- the leader;
- a hot standby;
- a **witness**, a log server in a different hall. It saves the log but runs no matcher.

An input is **committed** when 2 of 3 copies have it safely on disk. The matcher processes only committed inputs. Replies go out only after the commit.

Raft's terms work like a counter for leadership. A leader that sees a higher term becomes a follower at once. A server rejects any request with an old term. The team followed the design of Aeron Cluster, a product that uses Raft and lists hosting central order books as one use.

Elections (votes for a new leader) use a random wait of 400–800 ms. Tvara chose these values and tuned them in its own tests; Raft does not fix them. The expected RTO is about one second.

```mermaid
stateDiagram-v2
    [*] --> Follower
    Follower --> Candidate: no valid leader message within timeout
    Candidate --> Leader: votes from a majority for term T
    Candidate --> Follower: sees a leader with term T or higher
    Leader --> Follower: sees any message with a higher term
    Candidate --> Candidate: split vote, new term
    Leader --> Leader: appends commit only with a majority
```

**2. Terms as fencing tokens, everywhere.** Every input, output, market data packet and gateway message carries `term`. Gateways, `tvara-md`, `tvara-bridge` and colocated customers remember the highest term they have seen for each group.

They **reject anything lower**. This is the fencing token rule: the server remembers the highest number, and after it has seen 34, it refuses a write with 33.

```java
// shared by tvara-gw, tvara-md, tvara-bridge (and published in the TBX client SDK)
final class TermFence {
    private final long[] highestTerm = new long[GROUPS];
    boolean accept(int group, long term) {
        long seen = highestTerm[group];
        if (term < seen) { metrics.staleTermRejected(group); return false; }   // a deposed leader
        if (term > seen) highestTerm[group] = term;                            // a new leader
        return true;
    }
}
```

Now run the incident again with Match v5:

1. At 07.2 the leader freezes.
2. At about 08.0 the standby's election timer runs out. With the witness's vote, it becomes leader for **term 42**.
3. At 09.3 the old leader wakes up and tries to copy its waiting work under term 41.
4. The followers reject it and tell it the term is now 42. It becomes a follower.

It never had a majority for those inputs. So they were never committed, never matched and never confirmed. If it had sent any output, it would carry term 41, and every receiver would drop it.

**3. Idempotent resends.** Each gateway message carries `(gateway_id, gw_seq)`. The sequencer remembers the highest number seen from each gateway, in the copied data. It drops any message it has already numbered. So a gateway can send again after a timeout as often as it likes. Each order gets a number at most once.

> **Wait, why this?** *"Your quorum adds 36 microseconds to my p99. Why should my firm pay for your disk?"* — Bhavesh
>
> **Reasoning and trade-offs:**
> - **The maths:** a round trip to the standby inside the hall takes about 30 µs. Its disk save takes about 6 µs. So each commit costs about 36 µs. The engine reply p99 goes from 92 µs to 128 µs, still inside the 150 µs target.
> - **The other choice cost 51 minutes and 9,640 cancelled trades.** Every one of Dhara's fills in that time was undone. A slightly larger buy-sell price gap to cover 36 µs is cheaper than cancelled trades.
> - **The witness keeps the wait short.** A commit needs any 2 of 3. So the leader waits for the nearest follower, not the farthest.
> - **RPO 0 becomes true.** With asynchronous copying, "effectively zero" meant about 156 inputs at risk in G7 at p99 delay. With a majority commit, a confirmed order is on two disks.
> - **When another choice is better:** asynchronous copying is right when you can accept losing the last few milliseconds of confirmed work. Examples: analytics, caches, or a read-only view of a crypto wallet held elsewhere. For an exchange's confirmed orders, it is not acceptable.

**4. DR, stated honestly.** (DR means disaster recovery.) DC2 in Chennai stays **asynchronous** (RPO up to 20 ms, a figure for this story). A person must switch to it by hand and must also raise the term.

Then nothing from DC1's old term can be accepted later. Nirmala made the team write "RPO up to 20 ms for a site loss" in the report to the regulator, in exactly those words.

**5. Market data with sequence numbers and terms.** `tvara-md` sends **TVX-MD** on two multicast groups, A and B.

- The packet format is like MoldUDP64. Each packet starts with a 10-byte session ID, an 8-byte sequence number of its first message, and a 2-byte message count.
- A feed with no data sends heartbeats.
- `tvara-retrans` sends missing packets again over TCP, for the last 5 minutes.
- `tvara-snap` sends a snapshot (full current state) of each symbol every second, with the last sequence number. CME, a US exchange, uses the same recovery method.
- The session ID now includes the term. So a new term means a new session, and customers reload from a snapshot.

Colocated firms read multicast directly. Relay servers in each region receive it and send it over TCP to edge sites. Normal users get the WebSocket protocol from Chapter 2, with conflation (several updates combined into one).

```mermaid
flowchart LR
    Leader["G7 leader<br/>term 42"] --> MDp["tvara-md"]
    MDp --> FA["TVX-MD feed A<br/>multicast, hall network"]
    MDp --> FB["TVX-MD feed B<br/>multicast, separate switches"]
    FA --> Colo["Colocated MMs<br/>arbitrate A and B, fence on term"]
    FB --> Colo
    Colo -- "gaps" --> Retr["tvara-retrans<br/>TCP, last 5 min"]
    Snap["tvara-snap<br/>per-symbol, every 1 s"] --> Colo
    FA --> Relay["Regional edge relays<br/>Singapore, Frankfurt, Virginia"]
    Relay --> PoP["Edge PoPs<br/>conflated WebSockets"]
    PoP --> Retail["6.2M retail sessions"]
```

Multicast works inside the exchange because Tvara controls the network. The public internet does not carry it. Check your cloud provider's current docs to see whether a region supports it. [Market-data fan-out without multicast in the cloud](#perf-m08/h-q376-market-data-fan-out-without-multicast-in-the-cloud) covers the TCP tree that replaces it.

**6. Per-account throttles in `tvara-gw`.** Each account has a token bucket (a simple rate limit) based on its group:

| Segment | Rate | Burst | Over the limit |
|---|---|---|---|
| Retail (normal users) | 20 msgs/s | 40 | HTTP 429 with `Retry-After` (REST); reject with a hint to retry (WebSocket) |
| API tier | 200 msgs/s | 400 | Same |
| Market-maker tiers | 2,000–20,000 msgs/s | 2× rate | TBX reject with a hint to retry |
| Market makers, daily | at most 50 : 1 orders for each trade | | A fee, then slowed to the lower tier |

The 429 code with `Retry-After` is a common public method. For example, Binance's REST API returns 429 when you break a rate limit, and bans the IP address for a time after repeated breaks.

**7. One book, one place.** Every book is only in DC1. Access points handle the secure connection (TLS), check the user, limit the rate and forward over Tvara's private links.

They never match orders. Fairness is by the order of arrival at the sequencer. Tvara publishes the typical access delay for each region on its website, so a trader in Frankfurt knows they are 128 ms away.

[Multi-region edge and CDN topologies](#perf-m03/h-multi-region-edge-and-cdn-topologies-q105-q113) covers the access point pattern.

**8. Zero-downtime engine upgrade by replay.** Match v5 itself was released this way, one group at a time:

1. The new version joins the group as a **learner** that cannot vote. It loads the last snapshot and replays the log.
2. It runs in shadow for 48 hours. It reads committed inputs, and its outputs go nowhere except into a hash (a short fingerprint). Every 1M inputs, its hash is compared with the leader's. No differences are allowed.
3. In a quiet minute, leadership moves to it when a new term starts. The pause is about 180 ms (a figure for this story).
4. To go back, move leadership again.

**Setting changes travel the same way**, as sequenced `CONFIG` inputs in the log. So every copy and every replay sees them.

Remember NYSE's outage in July 2015. After a software release, gateways did not get the settings that the release needed, and trading stopped for 3 hours and 38 minutes. Code and settings are one release, or the copies are not really the same machine.

The team added a new dashboard panel to watch this: the config version of each copy, for each group.

### The architecture after the fix

```mermaid
flowchart TB
    GW["tvara-gw<br/>term fence, idempotent resend,<br/>per-account buckets"]
    subgraph G7["Shard group G7, DC1"]
        L["Leader r2<br/>term 42, sequencer, matchers"]
        F["Hot standby r3<br/>votes, hall 1"]
        W["Witness log node<br/>votes, hall 2, no matcher"]
    end
    GW --> L
    L -- "append, commit on 2 of 3" --> F
    L -- "append" --> W
    L --> MD["tvara-md<br/>TVX-MD A and B, term in session"]
    L --> BR["tvara-bridge<br/>term fence to Kafka"]
    L -- "async, manual promotion" --> DR["DC2 Chennai replica"]
    Learner["Match v5.1 learner<br/>shadow, hash compare"] -.-> L
```

A failover with Match v5, from start to end:

```mermaid
sequenceDiagram
    participant R1 as Old leader r1
    participant R2 as Standby r2
    participant W as Witness
    participant G as Gateways
    Note over R1: fsync stalls at 07.2, term 41
    R2->>R2: election timeout, start term 42
    R2->>W: RequestVote term 42
    W-->>R2: vote granted
    R2->>G: leader for term 42
    G->>R2: resend timed-out orders, deduplicated by gateway seq
    Note over R1: fsync completes at 09.3
    R1->>R2: AppendEntries term 41
    R2-->>R1: reject, current term is 42
    R1->>R1: revert to follower, discard uncommitted inputs
    R1->>G: any output stamped term 41
    G->>G: rejected by term fence
```

**Rehearsal results.** In staging (a test copy of the system), Naveen replayed real traffic at 240,000 msgs/s on BTC-USD. He ran `kill -STOP` (freeze a process) on the G7 leader for 3 seconds.

- A new leader was chosen at **term 42 in 610 ms**.
- When the old leader woke, it saw term 42 and became a follower with **0 outputs**.
- **0 duplicate fills.**
- Engine reply p99 rose from **92 µs to 128 µs** (the majority round trip, about 36 µs).
- **RTO 0.9 s; RPO 0** for confirmed orders.

Then he ran the old test, `kill -9`. Then a third test: a tool made the disk under the leader's journal stop writing for 3 seconds. All three tests passed.

Kumud wrote in the Why Book: *"kill -9 tests that a process can die. kill -STOP tests that it can come back."*

## 6 · Wait, why this? Rapid-fire questions

The team asks about timeouts, multicast and multi-region databases.

### Q1. Why not just make the standby wait longer before taking over?

*Asked by Shankar, who likes simple settings.*

**Reasoning and trade-offs:** A pause can last longer than any waiting time.

- Memory clean-up that stops a program has sometimes lasted minutes.
- A disk can freeze for seconds.
- The host server can freeze a virtual machine.
- A network can stop working in one direction only.

Set the watchdog to 5 seconds, and a 6-second freeze gives you the same two leaders, after a longer outage. A timeout only decides **when** to start an election. It helps the system keep working.

Safety means never two leaders acting at once. That must come from terms and a majority, and no amount of waiting can give it.

**Another choice is better:** never for safety. If you only care about keeping the system running, longer timeouts are a fair way to get fewer false elections.

### Q2. How did you choose which trades were real?

*Asked by Nirmala, who had to write it down.*

**Reasoning and trade-offs:** By a rule that could be stated before anyone knew who won or lost. The rule is that the official history is the one that most of the market could see and act on.

- The new primary had 65 of 112 gateways, every colocated market maker after 21:14:09.9, and the disaster copy.
- The old primary had 47 gateways, for at most 2.1 s.

Cancelling trades under a published "clearly wrong trade" rule is painful, but you can explain it. With Match v5 the rule is automatic. Only committed entries in the highest term exist, so there is never a second history to choose from.

**Another choice:** there is no good one. Keeping both histories means accepting trades for orders that were filled twice.

### Q3. Why multicast inside the venue but WebSockets outside?

*Asked by Hari, asking hard questions so that Kumud can learn.*

**Reasoning and trade-offs:** Multicast sends each packet once, and the network switches copy it to every subscriber. So 2.4M msgs/s costs 768 Mbit/s per feed whether 10 firms listen or 400. Tvara owns the hall network. It can run two separate feeds on separate switches and can keep packet loss low.

The public internet does not carry multicast. And normal users need combined updates, their own choice of symbols and secure connections anyway. So outside the exchange it is a TCP tree: relay servers in each region, then edge sites, then combined WebSocket updates.

**Another choice is better** inside a cloud region with no multicast: a TCP tree with sequence numbers and snapshots. You accept more steps and more cost.

### Q4. Why not put the book in a managed multi-region database with multi-writer support?

*Asked by Sahana, because a board member asked her.*

**Reasoning and trade-offs:** A multi-writer database (many places can write) fixes conflicts after they happen, usually by "last write wins" or a custom rule. Price-time priority cannot be combined like that. If two engines both filled the same waiting sell order, there is no one valid history.

You can only cancel trades. And agreeing on each order across regions costs a round trip, 128 ms to Frankfurt, on every order.

**Another choice is better** for data where combining is fine: account profiles, watch lists, notification settings, and anything where "the last edit wins" is an acceptable answer.

## 7 · The cliffhanger

Weeks later the upgrade is finished. One red row is still on a screen.

**Four weeks later. A Tuesday, 10:05.**

All 32 shard groups now run Match v5. Each was upgraded using a learner, a shadow run and a leadership move, with no downtime. The `kill -STOP` drill runs every week in staging.

Automatic failover is on again. Kumud's Why Book has a page titled *Things that can still make two of something*. It has only one line: a question mark.

Naveen's new config version panel has been running for nine days. He built it because Match v5 made settings a sequenced input, and he wanted proof. Kumud notices it first.

```plaintext
ENGINE CONFIG · epoch consistency · shard groups
  G1 … G2   leader cfg v214   standby v214   witness v214   OK
  G3        leader cfg v212   standby v211   witness v211   DRIFT (12 days)
  G4 … G32  OK
```

G3 is LDOO's group. The leader and both followers have had different settings for twelve days. This is a system where every setting change should be a sequenced input.

Kumud opens a ticket and gives it to the engine team. The engine team moves it to operations ("config is ops"). Operations moves it back ("the engine reports it"). By lunchtime nobody owns it.

At 14:00 Nirmala walks in with a printed letter and puts it on the table without a word. It is from the regulator. Tvara Global wants to offer shares (equities) at its access points outside India. Before that, Tvara must run a **chaos game day in production** (break things on purpose on the live system) with a live failover.

A market supervision officer will watch. The rules for stopping the test must be published.

Shankar reads it twice. Then he books the resort in Lonavala for a team meeting away from the office to review what happened. "We'll do it properly," he says. "Everything we've learned. On one whiteboard."

Nobody mentions the DRIFT row.

**→ Next: [Chapter 6 · The Replay](#sc-s4-c6)**

## The maths, step by step

This section works out traffic, the takeover timeline and the split.

This section works out every number in this chapter. The money figures belong to this story and are illustrative.

**1. The API mix.**

- Orders 1.15M + REST 1.6M + session and control 0.65M = **3.4M RPS**.
- Orders are 1.15 ÷ 3.4 = **34%** of API requests.

**2. The hottest book.**

- 240,000 msgs/s × 3.1 µs = 744,000 µs every second = **74.4% busy**.
- The core is full at 1,000,000 ÷ 3.1 = 322,580 msgs/s.
- So BTC-USD can grow 322,580 ÷ 240,000 = **1.34 times** before its core is full.

**3. Multicast.**

- 2.4M msgs/s × 40 B = 96,000,000 B/s = **96 MB/s**.
- × 8 = **768 Mbit/s** per feed.
- Packets of 35 messages (about 1,400 B of data): 2,400,000 ÷ 35 = **68,571 packets/s** per feed.
- A and B together: 137,142.

**4. Edge.**

- 6.2M × 22 = **136.4M msgs/s**.
- × 90 B = 12,276 MB/s ≈ **12.3 GB/s**.
- × 8 = **98.2 Gbit/s**, about 0.1 Tbit/s.

**5. Inbound orders.** 1.15M × 150 B = 172.5 MB/s; × 8 = **1.38 Gbit/s**.

**6. Journal.**

- 22.5B inputs a day ÷ 86,400 = about 260,400 inputs/s on average.
- × 128 B ≈ **2.88 TB/day per replica**.
- Three copies in DC1 plus DC2: about 11.5 TB of journal written each day.

**7. The failover timeline.**

- Watchdog: 3 × 500 ms = **1.5 s**. The freeze began at 07.200, so the standby took over at **08.700**.
- Freeze: 07.200 + 2.104 s = **09.304**, when the old primary woke.
- Two matchers running: 09.3 → 11.4 = **2.1 s**. Kill switch at 12.0.
- Closed time: 21:14:12 → 22:05 = **51 minutes**.

**8. Divergence.** (Divergence is when the two histories split.)

- Old primary inputs: 224,750 + 131,750 + 31,000 = **387,500**.
- Shares: 58.0%, 34.0%, 8.0%.
- Cancelled trades: 2,318 + 7,322 = **9,640**.
- Double fills are 2,318 ÷ 9,640 = 24% of cancelled trades. But they come from only 8% of inputs, because the orders sent again were mostly ones ready to trade at once.

**9. What "RPO effectively zero" meant.**

- G7 at about 260,000 inputs/s × 0.6 ms delay = **156 confirmed inputs** that only the primary had, at p99 delay.
- With DC2 up to 20 ms behind, losing a whole site risks 1.15M × 0.020 = **23,000 inputs** across the exchange. That is why a person decides about switching to DC2, and the risk is stated honestly.

**10. Quorum cost.** 30 µs round trip + 6 µs follower disk save = **36 µs**. Engine p99: 92 + 36 = **128 µs**, inside the 150 µs target with 22 µs to spare.

**11. RTO budget (rehearsal).** Election **610 ms** + gateway switch and resend about 290 ms = **0.9 s**, under the 2 s target.

**12. Cost per account.** $9.8M ÷ 104M = **$0.094 a month (illustrative)**, down from $0.154 in Chapter 4 (illustrative).

## In plain English

The same idea is told as a cricket match with a substitute umpire.

Think of a cricket match where the umpire's radio stops for two overs. The match referee hears nothing, so he sends a substitute umpire, who starts giving decisions.

Then the first umpire's radio works again. Nobody told him he was replaced, and his radio does not say it. So he carries on. For two overs, both umpires give decisions. One says out, the other says not out, and the scorer writes down both.

The fix is an armband with a number on it:

- The match referee gives armband 42 to the substitute.
- The scorer has one rule: write down decisions only from the highest armband number you have seen.
- When the first umpire comes back wearing armband 41, his decisions are ignored.
- As soon as he sees armband 42 on the field, he walks off.
- The referee cannot give out a new armband alone: two of the three officials must agree.

Where the comparison stops working: in cricket you would notice two umpires on the field. In a data centre, both look healthy from the inside, and a paused process cannot tell that it was paused.

That is why the rule is checked by the scorer, the gateways and every receiver, and not left to the umpire.

## Edge cases and exceptions

These are the harder cases for agreement and failover.

(Edge cases are unusual situations that can still happen.)

- **If two of three copies are lost, the group stops.** If the leader dies while the witness hall is down, there is no majority and no new leader. This is correct (safety comes before being available). But now the network to the witness hall is very important.
- **DC2 is still asynchronous.** Losing all of DC1 can lose up to about 20 ms of confirmed orders. The majority rule protects against a failed machine, not a failed building.
- **Terms only protect receivers that check them.** A colocated customer that ignores the term in the TVX-MD session can still trade for a moment on an old leader's book. Tvara's code library (SDK) checks it. Firms with their own feed programs must check it too.
- **A slow follower slows commits.** If the hot standby's disk freezes, the leader waits for the witness instead. The witness is in the other hall, farther away. Commit time goes up until the standby recovers.
- **Moving leadership has a cost.** About 180 ms of pause per group for each upgrade or rollback. Do it in quiet minutes and never on all 32 groups at once.
- **Safe resends need gateway numbers that are saved.** If a gateway restarts and uses the same `gw_seq` values again, the sequencer will drop real orders as repeats. Gateway numbers may start again only with a new gateway session ID.
- **The new panel only shows the difference; it does not prevent it.** Settings are sequenced when they go through the log. Anything that writes straight into an engine's memory would still cause a difference, and only the panel would show it.

## How to use this in an interview

Here's how to explain split brain and Raft in an interview.

Failover for a leader that holds data is the key deep question for an exchange, a lock service, or any system with a single writer. Interviewers listen for one thing. Do you separate liveness (the system keeps working, using timeouts) from safety (nothing wrong happens, using terms and a majority)?

**Things to say:**

1. "A timeout can't tell a dead leader from a paused one, so I'd never depend on it for safety. It only starts elections."
2. "I'd use a replicated log with terms, such as Raft. An input commits on a majority, the engine processes only committed inputs, and replies go out after the commit."
3. "Every output carries the term, and every receiver checks it: reject anything below the highest term seen."
4. "One book stays in one place. Users around the world reach it through access points, and I'd publish the delay and not pretend it's equal."
5. "Sending again must be safe, using a gateway message ID as the key. If not, a failover creates duplicate orders."

| Red flag | Strong answer |
|---|---|
| "Heartbeats and a timeout are enough for failover" | "Timeouts keep the system working. Safety needs terms and a majority commit, so a paused leader can't act." |
| "Run the order book active-active across regions" | "One book needs one single order. Agreeing across regions on each order costs a long-distance round trip. One book, one place, regional access." |
| "A lock in Redis decides the leader" | "A pause can last longer than a lock. Without a fencing token, that's unsafe. The resource must reject old tokens, which is what terms do." |

**Bar-raiser follow-up:** *"Your quorum is three replicas in one building. The regulator asks for RPO 0 across a site loss. What changes, and what does it cost?"*

**Answer:** RPO 0 for a lost site means you reply only after a copy in another site has the input safely on disk. So the commit needs a voting copy in DC2. Mumbai to Chennai is well over 1,000 km of fibre cable.

So the round trip takes milliseconds, not microseconds. Every reply would wait for it, and the engine's p99 would go from about 128 µs to several milliseconds. There are three options:

- a group of five copies with two voters in DC2 (higher delay on every order);
- waiting for DC2 only for some kinds of requests;
- keeping DC2 asynchronous and saying honestly "RPO up to 20 ms for a site loss", as Tvara does.

This is a business and legal trade-off. So I would measure it in microseconds and in orders at risk, and take those numbers to the regulator.

## Mini-challenges

Practise with these problems, then compare your answers.

> **Mini-challenge:** G7's quorum is the leader plus its hot standby in the same hall. The round trip inside the hall is 30 µs, and the standby's disk save takes 6 µs. What does the quorum add to each reply? If the standby is down, commits must wait for the witness in the other hall, with a 70 µs round trip and a 6 µs disk save. What is the engine p99 then, starting from 92 µs?

<details><summary>Answer</summary>

Normal quorum cost: 30 + 6 = **36 µs**. So the engine p99 goes from 92 to **128 µs**, inside the 150 µs target.

With the standby down, the only other voter is the witness: 70 + 6 = **76 µs** per commit. The p99 becomes 92 + 76 = **168 µs**, which is 18 µs over the 150 µs target.

This is acceptable for a short repair time, but not all the time. So a failed standby should wake someone up, not just create a ticket.

It also shows why the witness is in another hall. It adds delay only when something has already gone wrong, and it keeps a majority alive when one hall goes down.

</details>

> **Mini-challenge:** TVX-MD carries 2.4M messages a second on each feed. Each is about 40 bytes, and 35 are packed into a packet of about 1,400 bytes of data. How many packets a second does each feed send, and how many in total for A and B? What is each feed's data bandwidth? If a busy day raises messages to 3.1M a second, what happens to packets per second?

<details><summary>Answer</summary>

Packets per feed: 2,400,000 ÷ 35 = **68,571/s**. Both feeds: 68,571 × 2 = **137,142/s**. Data bandwidth: 2.4M × 40 B = 96 MB/s × 8 = **768 Mbit/s** per feed, not counting UDP, IP and Ethernet headers.

At 3.1M messages a second: 3,100,000 ÷ 35 = **88,571 packets/s** per feed, and 177,142 for both. 3.1M × 40 × 8 = **992 Mbit/s** of data per feed. That is close to 1 Gbit/s.

So any colocated customer with a 1 Gbit/s port would start losing packets on a busy day. The exchange should publish peak rates and require 10 Gbit/s ports for the full feeds.

</details>

> **Mini-challenge:** Market data for normal users reaches 6.2M connections at 22 messages a second each, 90 bytes per message. How much data leaves the edge, in Gbit/s? The product team wants less combining, so that each connection gets 30 messages a second. What does that cost in bandwidth, and in extra data per peak hour?

<details><summary>Answer</summary>

Today: 6.2M × 22 = 136.4M msgs/s × 90 B = 12.28 GB/s × 8 = **98.2 Gbit/s**.

At 30: 6.2M × 30 = 186M msgs/s × 90 B = 16.74 GB/s × 8 = **133.9 Gbit/s**, about 134 Gbit/s. That is 36% more.

Extra data: 16.74 − 12.28 = 4.46 GB/s, × 3,600 = about **16 TB more per peak hour** through the edge sites, at the price in your CDN (content delivery network) contract.

People cannot read 30 updates a second. Combining exists because the extra 8 a second give nothing a person can use. The real question for the product team is what the customer sees, not the bandwidth.

</details>

## Check your understanding

1. **What does a Raft term do, and what must a leader do when it sees a higher term?**

<details><summary>Answer</summary>

A term is a counter that numbers each period of leadership. Every message carries it, so servers can spot old leaders. A leader, or a server asking for votes, that sees a higher term becomes a follower at once.

Any server rejects a request with an old term. In Tvara's design, gateways, `tvara-md`, the bridge and customers also reject outputs with a lower term. That is what makes a removed leader harmless.

</details>

2. **What is the 2-byte message count of 0 used for in MoldUDP64-style framing, and why do idle feeds need it?**

<details><summary>Answer</summary>

A count of zero marks a heartbeat: a packet with a sequence number but no messages. A feed with no data sends heartbeats. Then receivers can tell the difference between "nothing is happening" and "I have lost the feed".

They can also spot a gap as soon as the next sequence number arrives. Without heartbeats, a quiet feed and a broken feed look the same.

</details>

3. **What happens under Match v5 if the leader's disk stalls for 2 seconds, exactly as in the incident?**

<details><summary>Answer</summary>

The followers' election timer runs out (400–800 ms). The standby wins a vote with the witness and becomes leader in a higher term. When the old leader's disk recovers, its writes carry the old term and are rejected.

It learns the new term and becomes a follower. Its uncommitted inputs were never matched or confirmed, and any late output is blocked. Gateways send again, and the sequencer drops repeats by gateway message ID.

</details>

4. **What happens if the witness hall loses power while the leader is healthy?**

<details><summary>Answer</summary>

Customers see nothing. The leader and the hot standby are still a majority (2 of 3), so inputs keep committing at the normal 36 µs cost. But there is less safety.

If the leader or standby now fails, there is no majority, and the group stops until a copy returns. So a lost witness is an urgent repair, and game days should test it.

</details>

5. **Bhavesh asks you to drop the quorum for his firm's flow only, to save 36 µs. Would you? Why?**

<details><summary>Answer</summary>

No. Every order on a book affects every other order, so you cannot copy only part of a book. Suppose an uncommitted Dhara order fills a committed normal user's order.

That creates a trade that might disappear in a failover. Either the whole log commits by majority, or none of it does. Offer other things instead: colocation, the TBX binary format, and a published, steady 128 µs p99.

</details>

6. **For a new instrument that trades only in Europe, would you put its book in DC1 or in a Frankfurt site? Why?**

<details><summary>Answer</summary>

Say most of its traders are in Europe, and it does not need to trade with Indian orders. Then a Frankfurt book is sensible: one book, one place, closer to its users. It then becomes a separate market with its own sequencer, copies and disaster recovery.

If it must share buyers and sellers with DC1's books, it stays in DC1. Europeans then have the 128 ms delay, published honestly.

</details>

7. **Quick calculation: at 240,000 msgs/s and 3.1 µs per message, how busy is BTC-USD's core, and how much can its traffic grow before saturating?**

<details><summary>Answer</summary>

240,000 × 3.1 µs = 744,000 µs every second: **74.4% busy**. Capacity is 1,000,000 ÷ 3.1 ≈ 322,580 msgs/s. So traffic can grow 322,580 ÷ 240,000 ≈ **1.34 times** before the core is full. BTC-USD is already above the 50% planning target from Chapter 4, so its cost per message needs more work.

</details>

8. **Quick calculation: take async replication lag of 0.6 ms at p99 and 260,000 inputs a second in a group.** How many acknowledged inputs are at risk if the primary dies?

<details><summary>Answer</summary>

260,000 × 0.0006 s = **156 inputs**. Each one was confirmed to a customer and is only on the primary's disk. In a failover they disappear, with any trades they made. That is why "RPO effectively zero" was not zero, and why Match v5 replies only after a majority commit.

</details>

## Key takeaways

- **A timeout cannot tell dead from paused.** Use timeouts to start elections, never to promise there is only one leader.
- **Safety comes from terms and a majority.** Commit on 2 of 3, process only committed inputs, and reply after the commit.
- **Fence everywhere.** Every output carries its term, and every receiver rejects a lower term.
- **Make sending again safe.** Gateway message IDs make "send again after a timeout" a safe habit and not a danger.
- **One book, one place.** Users around the world get an honest delay, not a second book.
- **Say RPO and RTO in numbers.** "Effectively zero" was 156 inputs; DC2's "up to 20 ms" is in the report.
- **Upgrade by replay.** A learner, a shadow run with output hashes, and a leadership move give upgrades without downtime. Settings must travel the same way.

## What next?

- **Next:** [Chapter 6 · The Replay](#sc-s4-c6). It has the team review meeting in Lonavala and a chaos game day in production at 03:00 with the regulator watching. It also has a perfect failover that brings back the wrong settings, and the master blueprint.
- **Deep dive:**
  - [Leader election and split brain](#sd-coordination/h-part-c-leader-election-and-split-brain)
  - [RPO and RTO: the two numbers that design everything](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything)
  - [Market-data fan-out without multicast in the cloud](#perf-m08/h-q376-market-data-fan-out-without-multicast-in-the-cloud)
  - [Replay: proving the day was fair](#fin-matching-engine/h-4-replay-proving-the-day-was-fair)
- **Challenge the team:**
  - Which of your systems makes a standby take over when it hears nothing, and what stops the old primary from acting when it wakes up?
  - Say a regulator asked you tomorrow for RPO 0 even if a whole site is lost. How many microseconds, and how many orders at risk, would you quote?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- Ongaro and Ousterhout, "In Search of an Understandable Consensus Algorithm" (Raft; terms, stale leaders, majorities): https://raft.github.io/raft.pdf
- Martin Kleppmann, "How to do distributed locking" (fencing tokens; process pauses): https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html
- Aeron Cluster overview (Raft, replicated log, central limit order books): https://aeron.io/docs/aeron-cluster/overview/
- Aeron Cluster tutorial (deterministic application logic, config as messages): https://github.com/real-logic/aeron/wiki/Cluster-Tutorial
- Databento, Nasdaq TotalView-ITCH dataset notes (MoldUDP64 over UDP multicast): https://databento.com/docs/venues-and-datasets/xnas-itch
- Wireshark MoldUDP64 dissector (header fields, heartbeat and end-of-session counts): https://raw.githubusercontent.com/wireshark/wireshark/master/epan/dissectors/packet-moldudp64.c
- CME Group, MDP 3.0 recovery services (A/B feeds, sequence gaps, snapshot recovery): https://cmegroupclientsite.atlassian.net/wiki/spaces/EPICSANDBOX/pages/457325847/MDP+3.0+-+Recovery+Services
- Binance spot REST API (HTTP 429, `Retry-After`, IP bans): https://raw.githubusercontent.com/binance/binance-spot-api-docs/master/rest-api.md
- Data Center Knowledge, the Tokyo Stock Exchange outage of October 2020: https://www.datacenterknowledge.com/uptime/how-one-piece-of-hardware-took-down-a-6-trillion-stock-market
- Fortune, NYSE explains its July 2015 outage: https://fortune.com/2015/07/09/nyse-explains-why-it-went-down-wednesday/
