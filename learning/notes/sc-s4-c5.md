---
title: Tvara Exchange · Ch 5 · Two kings
track: The Scale Chronicles
date: 2026-12-15
summary: At 3.4 million requests a second, a two-second disk stall makes a hot standby promote itself while the paused primary is still alive, two matchers run the same books for 2.1 seconds, and Tvara learns that failover needs terms, quorum and fencing, not heartbeats and hope.
---

## In short

Tvara Global now serves 104 million accounts from three continents, but every order book still lives in one building in Navi Mumbai, as it must: one book needs one total order. Each group of books has a primary engine and a hot standby, replicated asynchronously, with a watchdog that promotes the standby after 1.5 seconds without a heartbeat. On Thursday night, the primary for shard group G7, home of BTC-USD, doesn't crash. Its journal disk stalls for 2.1 seconds, which silences its heartbeats. The standby promotes itself. Then the disk wakes up, and the old primary carries on matching as if nothing had happened. For 2.1 seconds two engines run the same books, and 9,640 trades have to be busted. The fix is a Raft-replicated log per shard group: an input counts only when a majority has it, every message carries a **term**, and everything downstream rejects a lower term. A paused leader can come back, but it can never act again.

| Scale card | |
|---|---|
| Users | 104M accounts, 21M daily active, 6.2M concurrent at peak |
| Peak RPS | 3.4M API requests a second, of which 1.15M are order messages |
| Data | about 2.9 TB of journal a day per replica |
| Latency target | engine p99 under 150 µs; colocated wire-to-wire p99 under 250 µs |
| Monthly cost | about $9.8M (illustrative) |

**You'll learn:**

- why a heartbeat timeout can't tell a dead leader from a paused one, and what that costs;
- how terms, quorum commits and fencing make "two leaders" harmless instead of catastrophic;
- why one book can't run active-active across regions, and what a global venue does instead;
- how market data reaches colocated firms by multicast and retail users through edge relays;
- how per-account throttles protect the venue from its own customers;
- how to upgrade a matching engine with zero downtime by replaying its log.

> **Related tracks:** [Leader election and split brain](#sd-coordination/h-part-c-leader-election-and-split-brain) covers the general problem. [Leader election with a lease plus an epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing) shows fencing in a simpler setting. [RPO and RTO](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything) defines the two numbers this chapter argues about.

## Previously on Tvara

Chapter 4 ended with Naveen's readiness board: 31% of sessions from outside India, 210 ms from Virginia to the books in Navi Mumbai, an asynchronous standby, and a last line that read *last failover drill: never*. Shankar rang the bell twice for **Tvara Global**, and Bhavesh asked for racks and a multicast feed.

He got both. Seventeen months later, Dhara Liquidity's servers sit in DC1's colocation hall, reading the new **TVX-MD** multicast feeds. Access points in Singapore, Frankfurt and Virginia terminate connections and forward orders home. The engine has grown to 96 shards in 32 shard groups. A Raft-replicated log has been running in shadow for two quarters, scheduled for "next quarter". Kumud's Why Book has reached page 410. The failover drill line still says *never*.

## 1 · The scene and the scale numbers

**Year 4, Month 7. Thursday, 21:10 IST. The Lower Parel operations room.**

This is the busiest hour of Tvara's week. India's evening overlaps the US morning, crypto is moving, and Tvara Global's American customers have just finished their coffee. Naveen has the brick and the night shift. Kumud is shadowing the on-call rotation for the first time and has brought two pens, in case one fails. Hari is at home with a laptop and a chai timer. Sahana is in Singapore, opening the new access point; her face fills one corner of the wall screen.

Shankar is not in the office. He's in a television studio in Worli, under hot lights, about to tell a business channel's prime-time audience how Tvara built "the fastest fair exchange in Asia".

At 21:13, Hari pings the channel to say his chai took 241,880,000 µs. Nobody answers. Everything is green.

| Metric | Value at the 21:14 peak |
|---|---|
| Registered accounts | **104M**; DAU 21M; peak concurrent sessions **6.2M** |
| Instruments | 2,600 stocks (market hours) + 310 crypto pairs (24/7) |
| Peak API | **3.4M RPS** = order messages 1.15M + REST reads 1.6M + auth, session and WebSocket control 0.65M |
| Read/write | REST reads 1.6M : orders 1.15M, about 1.4 : 1. With market data counted as reads, about 120 : 1. **The hard part is still one book's order stream, now with a replication guarantee attached.** |
| Hottest book | **BTC-USD 240,000 msgs/s** on one core at 3.1 µs a message: 74% busy |
| Internal market data | 2.4M msgs/s per multicast feed (A and B); ITCH-style messages of about 40 B → 96 MB/s ≈ **768 Mbit/s per feed**; 35 messages per packet → about 68,600 packets/s |
| Edge market data | 6.2M connections × 22 msgs/s ≈ **136M msgs/s** × 90 B ≈ 12.3 GB/s ≈ **98 Gbit/s**, about 0.1 Tbit/s from edge PoPs |
| Inbound orders | 1.15M × 150 B ≈ 172.5 MB/s ≈ **1.4 Gbit/s** |
| Payloads | journal record 128 B; TBX order 64 B; multicast message about 40 B; edge WebSocket message 90 B |
| Engine | Match v4: **96 shards in 32 shard groups**. Each group has one sequencer and journal, up to three matcher cores, a primary and an async hot standby in DC1, and a warm async replica in DC2 |
| Data | about 22.5B inputs a day × 128 B ≈ **2.9 TB/day per replica** |
| Access latency (RTT to DC1, p50) | Singapore 64 ms, Frankfurt 128 ms, Virginia 210 ms |
| Latency | engine p50 18 µs, p95 55 µs, p99 92 µs (target p99 < 150 µs); colocated wire-to-wire p50 61 µs, p99 190 µs (target < 250 µs) |
| Availability | 99.99%; RTO < 2 s; RPO 0 for acknowledged orders in DC1 (the stated target; see section 3) |
| Team | 420 engineers |
| Monthly cost | **$9.8M (illustrative)**; edge and PoPs are the largest line |

**The business goal.** Tvara Global's pitch to the three regulators was "one fair book, honestly priced access". Bhavesh's firm is now 11% of venue volume. Tonight Shankar plans to say "fair" on live television about eleven times.

## 2 · The architecture before it breaks

A shard group is the unit of replication: one sequencer, one journal, and up to three matcher cores. G7 holds BTC-USD on a dedicated core and 11 smaller books on the others.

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

The hot path and the failover path, numbered:

1. A gateway looks up G7's primary in service discovery (cached, refreshed every second) and sends the order over TBX.
2. The primary's sequencer assigns `seq`, writes the journal with group commit, and only then lets the matcher process the input. Journal first, match second: Chapter 1's rule.
3. After each fsync batch, the primary streams the new records to the hot standby. **The standby treats each replication frame as a heartbeat**; an idle primary sends an empty frame every 500 ms.
4. The matcher's outputs go to `tvara-md` (multicast feeds A and B), back to the gateway as acks and fills, and to `tvara-bridge`. Trade IDs are `seq × 16 + n`.
5. **Failover:** if the standby sees no frame for 1.5 s (three missed heartbeats), it replays any records it holds, promotes itself, and registers as primary in service discovery.
6. Gateways that time out on an order (1 s) re-read discovery and resend the order to whoever is primary now.

The watchdog, as written in the months after the LDOO night:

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

> **Aha!** A heartbeat timeout answers one question: "have I heard from the leader recently?" It can't answer the question that matters: "is the leader still able to act?" A process that is paused, stalled or partitioned looks exactly like a dead one, until it isn't.

## 3 · The mistake and the war room

### The mistake

Two decisions, both reasonable, both made with Bhavesh's microseconds and the board's RTO in mind.

**The watchdog.** After the LDOO night, Naveen and Hari needed an RTO under two seconds for Tvara Global's licence applications. A standby that promotes itself on silence is the simplest design that meets it, and in every test (`kill -9` the primary, pull its network cable) it worked in about 1.6 seconds. Every test killed the primary. None paused it.

**Asynchronous replication.** Synchronous replication to the standby would add a network round trip and a remote fsync to every ack, about 100 µs at the time. Bhavesh's colocated p99 target was 250 µs and the engine was already at 190 µs. Hari approved async, with lag p99 0.6 ms, and the team wrote "RPO effectively zero" in the design doc. Effectively zero is not zero: at G7's rate, 0.6 ms of lag is about 156 acknowledged inputs that only the primary holds.

> **War story:** In October 2020, a memory error hit the No. 1 shared disk device of the Tokyo Stock Exchange's trading system, the automatic switch to the No. 2 device also failed, and the exchange halted trading for the whole day. A failover you have never exercised against the failure you actually get is a hypothesis.

Together, the two allowed a primary that was **paused**, not dead, to come back and keep acting, with nothing to tell it that someone else had taken over. The system allowed two engines to believe they led the same books. The Raft log that would have prevented it was running in shadow, one quarter away from production.

### Live incident timeline

| Time | Event |
|---|---|
| 21:14:07.200 | G7 primary's journal NVMe stalls inside the drive's firmware. A single fsync takes **2,104 ms**. The matcher waits on it, so G7 stops matching, and the replication stream (the heartbeat) stops too. |
| 21:14:08.700 | The standby has heard nothing for 1.5 s. It replays its records, **promotes itself**, and registers as primary in discovery. |
| 21:14:08.900 | Gateways whose orders have waited 1 s start timing out, re-reading discovery and **resending** to the new primary. |
| 21:14:09.300 | The old primary's fsync completes. It processes its 2.1 s backlog and keeps accepting orders from **47 of 112 gateways** that haven't refreshed discovery. It has no idea it has been replaced. |
| 21:14:09.900 | Colocated market makers see two different G7 books on TVX-MD, with two engine IDs and overlapping sequence numbers. |
| 21:14:11.300 | The last gateway switches to the new primary. |
| 21:14:11.400 | **Alert:** `DuplicateTradeId G7 count>100`. |
| 21:14:12.000 | Naveen presses the **G7 kill switch**: a sequenced halt of all 12 G7 symbols. Two matchers have been live for about **2.1 s**. |
| 21:15:00 | Bhavesh, on the shared channel: "I have fills on a book that doesn't exist." |
| 21:16:00 | Old primary power-fenced out of band by Naveen through the hall's power controller. |
| 21:18:00 | Someone suggests clock skew. PTP offsets: 80 ns. |
| 21:20:00 | **CEO interruption.** Shankar, live on air, gets a note slipped under the camera. At the ad break he calls: "Which trades are real?" |
| 21:35:00 | Decision: the new primary's history is canonical. **9,640** old-primary trades after the divergence point are busted; **2,318** of them were double fills. |
| 21:50:00 | Nirmala files the regulator notification. |
| 22:05:00 | G7 resumes. Automatic failover disabled (manual only) until the fix. BTC-USD was dark for 51 minutes. |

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

The bell in Lower Parel stayed silent. Shankar, back on air after the break, did not say "fair" again.

## 4 · Live debugging

Naveen ran the incident. Kumud and Hari ran the evidence, in this order.

### Step 1 · The trade-ID collision detector

`tvara-bridge` checks every trade ID against the last 10 minutes of IDs it has published. A repeat with different contents is a Sev-1.

```plaintext
DUPLICATE TRADE IDS · group G7 · 21:14:00 to 21:14:12
  trade_id range           first seen      second seen     same contents?
  1414606517296 ... 1414606522...   r2 21:14:08.73   r1 21:14:09.31   no
  ...
  total duplicate ids: 9,640   all with different contents
  window: 21:14:09.300 to 21:14:11.400
```

Both engines were numbering trades from the same `seq` space. Same IDs, different trades.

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

Two instances emitted trades for the same books in the same seconds; r1's 9,640 after 09.3 are the busted ones. That's the whole incident in one table.

### Step 3 · The discovery audit log

```plaintext
discovery audit · key /engine/G7/primary
  21:09:02.114  SET  g7-r1  ttl=1s   (renewed every 500 ms)
  21:14:07.613  EXPIRE g7-r1        (no renewal; r1 renewer blocked behind fsync)
  21:14:08.700  SET  g7-r2  ttl=1s   by watchdog on g7-r2
  21:14:09.302  CAS-FAIL g7-r1      (r1 renewer resumes, finds r2, logs error, CONTINUES)
```

The old primary did notice something. Its discovery renewer failed at 09.302 and logged an error. Nothing in the engine was wired to act on that error. Discovery said who should lead; nothing made the old leader stop.

### Step 4 · Why the old primary paused

```bash
$ nvme error-log /dev/nvme0 | tail -3
  error_count: 1  status: 0x0  lba: n/a  vendor: internal GC timeout
$ iostat -x 1 /dev/nvme0   (from the node exporter, 21:14:07 to 21:14:10)
  r_await  w_await   aqu-sz  %util
  0.01     2104.2    41.0    100.0
  0.01        0.02    0.1      3.1
```

A firmware garbage-collection stall on the journal drive: one write took 2,104 ms. The process never crashed. Every thread that touched the journal simply waited, including the one that sent heartbeats.

### Step 5 · The gateway connection map

```plaintext
gateway → G7 target over time (112 gateways)
  21:14:08.700  promoted:          0 on r2   112 on r1
  21:14:09.300  r1 resumes:       38 on r2    74 on r1   (38 switched after 1 s order timeouts)
  21:14:10.300  discovery refresh: 65 on r2    47 on r1
  21:14:11.300  last switch:      112 on r2     0 on r1
  orders resent to r2 after a 1 s timeout: 31,000
```

Gateways switched at two moments: when an order timed out, or when their cached discovery entry refreshed. Forty-seven gateways had live, fast responses from r1 after 09.3, so nothing prompted them to look again until their next refresh.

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

Both engines continued from seq 88,412,907,332 with different inputs. The 31,000 orders that gateways had resent existed in both journals, and those that crossed the book filled twice, once on each. Everything else r1 did after the divergence point simply never happened on r2.

> **Wait, why this?** *"Why can't BTC-USD run active-active, one book in Mumbai and one in Frankfurt? Then a failover wouldn't even be needed."* — Kumud
>
> **Reasoning and trade-offs:**
> - **One book needs one total order.** If Mumbai and Frankfurt both accept orders for BTC-USD, they must agree which came first before either matches, or both may fill the same resting order. That's tonight's incident, built on purpose.
> - **Agreement across 128 ms is slow.** Consensus per order between Mumbai and Frankfurt costs at least one round trip, about 128 ms, on every order. That turns a 92 µs engine into a 130 ms engine.
> - **Last-writer-wins can't express price-time priority.** There's no merge function for "who got the last 0.4 BTC at 64,210.50".
> - **What global venues do instead** is one book in one place, regional access points that forward, and honest, published access latency.
> - **When the alternative wins:** separate books per region (different markets with their own prices, arbitraged by traders), or non-book products such as request-for-quote, where each trade is a bilateral agreement, not a match against shared state.

### Red herring 1: multicast feed B packet loss

At 21:14 the market-data dashboard showed 0.2% packet loss on TVX-MD feed B. With two G7 books appearing on the feed, it looked related.

```plaintext
TVX-MD arbitration · 21:14:00 to 21:15:00
  feed A loss: 0.000%   feed B loss: 0.2% (switch port buffer, hall 2)
  gaps on B filled from A: 1,384     gaps on both A and B: 0
  tvara-retrans requests: 14         tvara-snap fallbacks: 0
```

Every gap on B was filled by the same packet on A, which is exactly what A/B arbitration is for. The 14 retransmission requests came from two clients that don't arbitrate. The "two books" were real messages from two real engines, not corruption. Not the cause.

### Red herring 2: clock skew

`chronyc` was long gone; Tvara runs PTP with hardware timestamping. Offsets across DC1: within 80 ns. More to the point, nothing in the engine orders by time. Both engines assigned the same `seq` numbers to different inputs. "It's never the clocks," Naveen said, for the fifth chapter running. It wasn't.

### The root cause

**A paused primary resumed without knowing it had been replaced, because nothing in the design could tell it.** No term, no quorum, no fencing: the standby could take over, but the old primary could not be stopped except by a human with a power switch.

| 9,640 busted trades, by the old primary's inputs after the divergence point | Inputs | Share |
|---|---|---|
| Backlog accepted before and during the 2.1 s stall, processed after it | 224,750 | 58% |
| New inputs from the 47 gateways that hadn't switched | 131,750 | 34% |
| Orders gateways had also resent to the new primary (the 2,318 double fills come from these) | 31,000 | 8% |
| **Total** | **387,500** | **100%** |

| Contributing factor | What it allowed |
|---|---|
| Heartbeat carried on the replication stream | A disk stall looked like a death |
| No term on outputs or inputs | Gateways, `tvara-md` and clients accepted both engines |
| Async replication | The new primary lacked about 156 acknowledged inputs; RPO wasn't 0 |
| Resend on timeout, no idempotency by gateway message ID | The same order executed on both engines |
| Discovery renew failure only logged | The old primary had evidence and ignored it |

Nirmala's sentence for the regulator: *"For 2.1 seconds, two instances of Tvara's matching engine processed orders for the same 12 instruments; trades from the instance most of the market could see are valid, and 9,640 trades from the other are cancelled under Tvara's clearly-erroneous rule."*

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 21:14:12 | G7 kill switch: sequenced halt of 12 symbols | BTC-USD dark for 51 minutes |
| 21:16 | Power-fence the old primary out of band | Manual; needs a human at the console |
| 21:35 | Canonical history = new primary; bust 9,640 old-primary trades; notify customers | Trust; complaints; a regulator note |
| 21:50 | Regulator notification (Nirmala) | Formal review |
| 22:05 | Resume G7; `auto_failover=false` on all 32 groups | RTO becomes minutes, with a human deciding |
| Next day | Freeze engine releases until Match v5 | Feature roadmap slips a quarter |

```bash
$ tvctl failover policy set --all-groups --mode manual --reason INC-20417
32/32 groups: watchdog promotion disabled; standby will alert, not promote
```

### Phase B · The permanent fix

The Raft-replicated log that had run in shadow for two quarters became the release, Match v5, with three additions the incident taught.

**Design goals:**

1. At most one leader per shard group per term, and a paused leader can never emit.
2. RPO 0 for acknowledged orders in DC1.
3. Every consumer can tell a stale leader's output from the current one.
4. Engine upgrades and config changes without downtime, by replay.

**1. A replicated log with terms.** Each shard group runs three replicas in DC1: the leader, a hot standby, and a **witness** log node in a different hall. The witness stores the log but runs no matcher. An input is **committed** when 2 of 3 replicas have it durably on disk. The matcher processes only committed inputs, and acks leave only after commit. Raft's terms act as a logical clock: a leader that discovers a higher term reverts to follower at once, and a server rejects any request carrying a stale term. Aeron Cluster, which implements Raft and lists hosting central limit order books as a use, is the reference shape the team followed.

Elections use randomised timeouts of 400–800 ms (Tvara's scenario values, tuned in its own tests; Raft doesn't prescribe them). Expected RTO is about one second.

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

**2. Terms as fencing tokens, everywhere.** Every input, output, market-data packet and gateway message carries `term`. Gateways, `tvara-md`, `tvara-bridge` and colocated clients keep the highest term they've seen per group and **reject anything lower**, exactly the fencing-token rule: the server remembers the highest token and refuses a write with token 33 after it has seen 34.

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

Now replay the incident against Match v5. At 07.2 the leader stalls. At about 08.0 the standby's election timeout fires; with the witness's vote it becomes leader for **term 42**. At 09.3 the old leader wakes and tries to replicate its backlog at term 41. The followers reject it and tell it the term is 42; it reverts to follower. It never had a majority for those inputs, so they were never committed, never matched and never acked. Its outputs, had it sent any, would carry term 41 and be dropped by every consumer.

**3. Idempotent resends.** Each gateway message carries `(gateway_id, gw_seq)`. The sequencer keeps a per-gateway high-water mark in replicated state and drops any message it has already sequenced. A gateway can resend after a timeout as often as it likes; an order is sequenced at most once.

> **Wait, why this?** *"Your quorum adds 36 microseconds to my p99. Why should my firm pay for your disk?"* — Bhavesh
>
> **Reasoning and trade-offs:**
> - **The arithmetic:** in-hall round trip to the standby about 30 µs, plus its fsync about 6 µs, is about 36 µs per commit. Engine ack p99 goes from 92 µs to 128 µs, still inside the 150 µs target.
> - **The alternative cost 51 minutes and 9,640 busted trades.** Every one of Dhara's fills in that window was undone. A wider spread for 36 µs is cheaper than a bust.
> - **The witness keeps the hop short.** Commit needs any 2 of 3, so the leader waits for the nearest follower, not the farthest.
> - **RPO 0 becomes true.** With async replication, "effectively zero" meant about 156 inputs at risk in G7 at p99 lag. With a majority commit, an acked order exists on two disks.
> - **When the alternative wins:** async replication is right when losing the last few milliseconds of acknowledged work is acceptable: analytics, caches, a crypto wallet's non-custodial view. For a venue's acknowledged orders, it isn't.

**4. DR, stated honestly.** DC2 in Chennai stays **asynchronous** (RPO up to 20 ms, a scenario figure). Promotion is manual, by a human, with an explicit term bump so that nothing from DC1's old term can be accepted afterwards. Nirmala made the team write "RPO up to 20 ms for a site loss" in the regulator filing, in those words.

**5. Market data with sequence numbers and terms.** `tvara-md` publishes **TVX-MD** on two multicast groups, A and B, with MoldUDP64-style framing: a 10-byte session, an 8-byte sequence number of the first message in the packet, and a 2-byte message count. Idle feeds send heartbeats. `tvara-retrans` answers gap requests over TCP for the last 5 minutes; `tvara-snap` publishes per-symbol snapshots with their last sequence number every second, the CME recovery pattern. The session field now includes the term, so a term change is a new session and clients resynchronise from a snapshot. Colocated firms consume multicast directly. Regional edge relays subscribe and fan out over TCP to edge PoPs, and retail clients get the Chapter 2 WebSocket protocol with conflation.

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

Multicast works inside the venue because Tvara controls the network. The public internet doesn't carry it, and whether a cloud region supports it is something to check in your provider's current docs; [market-data fan-out without multicast in the cloud](#perf-m08/h-q376-market-data-fan-out-without-multicast-in-the-cloud) covers the TCP tree that replaces it.

**6. Per-account throttles in `tvara-gw`.** A token bucket per account per segment:

| Segment | Rate | Burst | Over the limit |
|---|---|---|---|
| Retail | 20 msgs/s | 40 | HTTP 429 with `Retry-After` (REST); reject with retry hint (WebSocket) |
| API tier | 200 msgs/s | 400 | Same |
| Market-maker tiers | 2,000–20,000 msgs/s | 2× rate | TBX reject with retry hint |
| Market makers, daily | order-to-trade ratio cap 50 : 1 | | Fee, then throttle to the lower tier |

The 429-with-`Retry-After` shape is a common public pattern; Binance's REST API, for example, returns 429 on rate-limit breaches and escalates repeated violations to temporary IP bans.

**7. One book, one place.** Every book lives only in DC1. Access points terminate TLS, authenticate, throttle and forward over Tvara's private links; they never match. Fairness is by sequencer arrival, and Tvara publishes median access latency per region on its website, so a trader in Frankfurt knows they are 128 ms away. [Multi-region edge and CDN topologies](#perf-m03/h-multi-region-edge-and-cdn-topologies-q105-q113) covers the access-point pattern.

**8. Zero-downtime engine upgrade by replay.** Match v5 itself shipped this way, group by group:

1. The new version joins the group as a **non-voting learner**, restores the last snapshot and replays the log.
2. It runs in shadow for 48 hours, consuming committed inputs and producing outputs that go nowhere except a hash: every 1M inputs, its output hash is compared with the leader's. Zero mismatches allowed.
3. In a quiet minute, leadership is transferred to it at a term boundary. Pause: about 180 ms (a scenario figure).
4. Rollback is another leadership transfer.

**Configuration changes travel the same way**, as sequenced `CONFIG` inputs in the log, so every replica and every replay sees them. NYSE's July 2015 outage is the reminder: after a software release, gateways weren't loaded with the configuration the release needed, and trading stopped for 3 hours and 38 minutes. Code and config are one release, or the replicas aren't the same machine. The team added a new panel to watch for that: config epoch per replica, per group.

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

A failover under Match v5, end to end:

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

**Rehearsal results.** In staging, with a production replay at 240,000 msgs/s on BTC-USD, Naveen ran `kill -STOP` on the G7 leader for 3 seconds. A new leader was elected at **term 42 in 610 ms**. When the old leader resumed, it saw term 42 and reverted with **0 outputs**. **0 duplicate fills.** Engine ack p99 rose from **92 µs to 128 µs** (the quorum round trip, about 36 µs). **RTO 0.9 s; RPO 0** for acknowledged orders. Then he ran the old test, `kill -9`, and a third: a 3-second write stall injected by a fault-injecting block device under the leader's journal. All three passed.

Kumud wrote in the Why Book: *"kill -9 tests that a process can die. kill -STOP tests that it can come back."*

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why not just make the standby wait longer before taking over?

*Asked by Shankar, who likes simple dials.*

**Reasoning and trade-offs:** Any timeout can be outlived by a pause. Stop-the-world GC pauses have sometimes been known to last minutes, a disk can stall for seconds, a VM can be frozen by its host, and a network can partition one way. Set the watchdog to 5 seconds and a 6-second stall gives you the same two kings, after a longer outage. Timeouts decide **when** to start an election; they're a liveness tool. Safety, meaning never two leaders acting at once, has to come from terms and a majority, which no amount of waiting can provide. **The alternative wins:** never for safety. For liveness alone, longer timeouts are a reasonable trade for fewer false elections.

### Q2. How did you choose which trades were real?

*Asked by Nirmala, who had to write it down.*

**Reasoning and trade-offs:** By a rule that could be stated before knowing who won or lost: the canonical history is the one most of the market could see and act on. The new primary had 65 of 112 gateways, every colocated market maker after 21:14:09.9 and the DR replica; the old primary had 47 gateways for at most 2.1 s. Busting under a published clearly-erroneous rule is painful but explainable. After Match v5 the rule is mechanical: only committed entries in the highest term exist, so there is never a second history to choose between. **The alternative:** there isn't a good one. Keeping both histories means honouring trades against orders that were filled twice.

### Q3. Why multicast inside the venue but WebSockets outside?

*Asked by Hari, playing the sceptic for Kumud's benefit.*

**Reasoning and trade-offs:** Multicast sends each packet once and the switches copy it to every subscriber, so 2.4M msgs/s costs 768 Mbit/s per feed whether 10 firms listen or 400. Tvara owns the hall network, can run two independent feeds on separate switches, and can bound loss. The public internet doesn't carry multicast, and retail users need conflation, per-user subscriptions and TLS anyway. So outside the venue it's a TCP tree: relays per region, then edge PoPs, then conflated WebSockets. **The alternative wins** inside a cloud region without multicast support: a TCP fan-out tree with sequence numbers and snapshots, accepting more hops and more cost.

### Q4. Why not put the book in a managed multi-region database with multi-writer support?

*Asked by Sahana, because a board member asked her.*

**Reasoning and trade-offs:** Multi-writer databases resolve conflicts after the fact, typically last-writer-wins or a custom merge. Price-time priority has no merge: two engines that both filled the same resting sell can't be reconciled into one valid history, only into a bust. And per-order consensus across regions costs a cross-region round trip, 128 ms to Frankfurt, on every order. **The alternative wins** for data that tolerates merges: account profiles, watchlists, notification preferences, and anything where "last edit wins" is an acceptable answer.

## 7 · The cliffhanger

**Four weeks later. A Tuesday, 10:05.**

All 32 shard groups run Match v5, each upgraded by learner, shadow and leadership transfer, with no downtime. The `kill -STOP` drill runs weekly in staging. Automatic failover is back on. Kumud's Why Book has a page headed *Things that can still make two of something*, and it has only one line on it, a question mark.

Naveen's new config-epoch panel has been live for nine days. He built it because Match v5 made config a sequenced input and he wanted proof. Kumud notices it first.

```plaintext
ENGINE CONFIG · epoch consistency · shard groups
  G1 … G2   leader cfg v214   standby v214   witness v214   OK
  G3        leader cfg v212   standby v211   witness v211   DRIFT (12 days)
  G4 … G32  OK
```

G3 is LDOO's group. Twelve days of drift between the leader and both followers, on a system where every config change is supposed to be a sequenced input. Kumud opens a ticket and assigns it to the engine team. The engine team moves it to ops ("config is ops"). Ops moves it back ("the engine reports it"). By lunchtime it belongs to nobody.

At 14:00 Nirmala walks in with a printed letter and puts it on the table without a word. It's from the regulator. Before Tvara Global may add equities to its non-Indian access points, Tvara must run a **production chaos game day with a live failover**, observed by the market-supervision officer, with published abort conditions.

Shankar reads it twice. Then he books the resort in Lonavala for the post-mortem offsite. "We'll do it properly," he says. "Everything we've learned. On one whiteboard."

Nobody mentions the DRIFT row.

**→ Next: [Chapter 6 · The Replay](#sc-s4-c6)**

## The maths, step by step

Every number in this chapter, derived. Money figures are the scenario's own and illustrative.

**1. The API mix.** Orders 1.15M + REST 1.6M + session and control 0.65M = **3.4M RPS**. Orders are 1.15 ÷ 3.4 = **34%** of API requests.

**2. The hottest book.** 240,000 msgs/s × 3.1 µs = 744,000 µs a second = **74.4% busy**. Headroom to saturation: 1,000,000 ÷ 3.1 = 322,580 msgs/s, so BTC-USD can grow 322,580 ÷ 240,000 = **1.34 times** before its core saturates.

**3. Multicast.** 2.4M msgs/s × 40 B = 96,000,000 B/s = **96 MB/s**; × 8 = **768 Mbit/s** per feed. Packets of 35 messages (about 1,400 B of payload): 2,400,000 ÷ 35 = **68,571 packets/s** per feed; A and B together 137,142.

**4. Edge.** 6.2M × 22 = **136.4M msgs/s**; × 90 B = 12,276 MB/s ≈ **12.3 GB/s**; × 8 = **98.2 Gbit/s**, about 0.1 Tbit/s.

**5. Inbound orders.** 1.15M × 150 B = 172.5 MB/s; × 8 = **1.38 Gbit/s**.

**6. Journal.** 22.5B inputs a day ÷ 86,400 = about 260,400 inputs/s on average; × 128 B ≈ **2.88 TB/day per replica**. Three replicas in DC1 plus DC2: about 11.5 TB of journal writes a day.

**7. The failover timeline.**

- Watchdog: 3 × 500 ms = **1.5 s**. Stall began 07.200, so promotion at **08.700**.
- Stall: 07.200 + 2.104 s = **09.304**, the old primary's resume.
- Two live matchers: 09.3 → 11.4 = **2.1 s**. Kill switch at 12.0.
- Dark time: 21:14:12 → 22:05 = **51 minutes**.

**8. Divergence.** Old-primary inputs: 224,750 + 131,750 + 31,000 = **387,500**; shares 58.0%, 34.0%, 8.0%. Busted trades: 2,318 + 7,322 = **9,640**. Double fills are 2,318 ÷ 9,640 = 24% of busted trades but come from 8% of inputs, because timed-out resends were mostly aggressive orders.

**9. What "RPO effectively zero" meant.** G7 at about 260,000 inputs/s × 0.6 ms lag = **156 acknowledged inputs** held only by the primary at p99 lag. With DC2 at up to 20 ms, a site loss risks 1.15M × 0.020 = **23,000 inputs** venue-wide, which is why DC2 promotion is manual and honest.

**10. Quorum cost.** 30 µs round trip + 6 µs follower fsync = **36 µs**. Engine p99 92 + 36 = **128 µs**, inside the 150 µs target with 22 µs to spare.

**11. RTO budget (rehearsal).** Election **610 ms** + gateway switch and resend about 290 ms = **0.9 s**, under the 2 s target.

**12. Cost per account.** $9.8M ÷ 104M = **$0.094 a month (illustrative)**, down from $0.154 in Chapter 4 (illustrative).

## In plain English

Imagine a cricket match where the umpire's radio cuts out for two overs. The match referee, hearing nothing, sends on a substitute umpire, who starts giving decisions. Then the first umpire's radio crackles back. Nobody told him he'd been replaced, and his own radio says nothing about it, so he carries on. For two overs, both umpires give decisions. One says out, the other not out, and the scorer writes down both.

The fix is an armband with a number on it. The match referee hands out armband 42 to the substitute, and the scorer has one rule: write down decisions only from the highest-numbered armband you've seen. When the first umpire comes back wearing armband 41, his decisions are ignored, and the moment he sees armband 42 on the field he walks off. And the referee can't hand out a new armband alone: two of the three officials have to agree.

Where the analogy breaks: in cricket you'd notice two umpires on the field. In a data centre, both look perfectly healthy from the inside, and a paused process can't tell it was paused. That's why the rule lives in the scorer, the gateways and every consumer, not in the umpire's judgement.

## Edge cases and exceptions

- **Losing two of three replicas stops the group.** If the leader dies while the witness hall is down, there's no majority and no new leader. That's correct (safety over availability), but it means the witness hall's network is now on the critical path.
- **DC2 is still asynchronous.** A whole-site loss in DC1 can lose up to about 20 ms of acknowledged orders. The quorum protects against a failed machine, not a failed building.
- **Terms only fence consumers that check them.** A colocated client that ignores the term in TVX-MD's session can still trade on a deposed leader's book for a moment. The SDK enforces it; firms with their own feed handlers must too.
- **A slow follower slows commits.** If the hot standby's disk stalls, the leader waits for the witness instead, which is in the other hall and further away. Commit latency rises until the standby recovers.
- **Leadership transfer isn't free.** About 180 ms of pause per group per upgrade or rollback. Do it in quiet minutes and never on all 32 groups at once.
- **Idempotent resends need durable gateway sequence numbers.** If a gateway restarts and reuses `gw_seq` values, the sequencer will drop real orders as duplicates. Gateway sequence numbers restart only with a new gateway session ID.
- **The new panel only shows drift; it doesn't prevent it.** Config is sequenced when it goes through the log. Anything that writes to an engine's memory directly would still create drift, and the panel would be the only witness.

## How to use this in an interview

Failover for a stateful leader is the make-or-break deep dive for an exchange, a lock service, or any single-writer system. Interviewers listen for whether you separate liveness (timeouts) from safety (terms and quorum).

**Things to say:**

1. "Timeouts can't distinguish a dead leader from a paused one, so I'd never rely on them for safety. They only trigger elections."
2. "I'd use a replicated log with terms, such as Raft: an input commits on a majority, the engine processes only committed inputs, and acks go out after commit."
3. "Every output carries the term, and every consumer fences on it: reject anything below the highest term seen."
4. "One book stays in one place. Global users reach it through access points, and I'd publish access latency rather than pretend it's equal."
5. "Resends must be idempotent, keyed by a gateway message ID, or a failover turns into duplicate orders."

| Red flag | Strong answer |
|---|---|
| "Heartbeats and a timeout are enough for failover" | "Timeouts are for liveness. Safety needs terms and a majority commit, so a paused leader can't act" |
| "Run the order book active-active across regions" | "One book needs one total order; cross-region consensus per order costs a WAN round trip. One book, one place, regional access" |
| "A lock in Redis decides the leader" | "A lock without a fencing token can be outlived by a pause; the resource must reject stale tokens, which is what terms do" |

**Bar-raiser follow-up:** *"Your quorum is three replicas in one building. The regulator asks for RPO 0 across a site loss. What changes, and what does it cost?"*

**Answer:** RPO 0 for a site loss means an ack only after a replica in another site has the input durably, so the commit needs a voter in DC2. Mumbai to Chennai is well over 1,000 km of fibre, so the round trip is in milliseconds, not microseconds; every ack would wait for it, and the engine's p99 would move from about 128 µs to several milliseconds. Options: a five-replica group with two voters in DC2 (higher latency on every order); synchronous commit only for a subset of flows; or keeping DC2 async and stating "RPO up to 20 ms for a site loss" honestly, as Tvara does. It's a business and regulatory trade-off, so I'd quantify it in microseconds and in orders at risk and take it to the regulator with the numbers.

## Mini-challenges

> **Mini-challenge:** G7's quorum is the leader plus its hot standby in the same hall. The in-hall round trip is 30 µs and the standby's fsync takes 6 µs. What does the quorum add to each ack? If the standby is down and commits must wait for the witness in the other hall, with a 70 µs round trip and a 6 µs fsync, what's the engine p99 then, starting from 92 µs?

<details><summary>Answer</summary>

Normal quorum cost: 30 + 6 = **36 µs**, so the engine p99 goes from 92 to **128 µs**, inside the 150 µs target.

With the standby down, the leader's only other voter is the witness: 70 + 6 = **76 µs** per commit. The p99 becomes 92 + 76 = **168 µs**, which breaches the 150 µs target by 18 µs. That's acceptable for a short repair window but not as a steady state, which is why a failed standby is a page, not a ticket. It also shows why the witness lives in another hall: it costs latency only when something has already gone wrong, and it keeps a majority alive when one hall goes dark.

</details>

> **Mini-challenge:** TVX-MD carries 2.4M messages a second per feed, each about 40 bytes, packed 35 to a packet of about 1,400 bytes of payload. How many packets a second does each feed send, and how many in total across A and B? What is each feed's payload bandwidth? If a busy day pushes messages to 3.1M a second, what happens to packets per second?

<details><summary>Answer</summary>

Packets per feed: 2,400,000 ÷ 35 = **68,571/s**. Both feeds: 68,571 × 2 = **137,142/s**. Payload bandwidth: 2.4M × 40 B = 96 MB/s × 8 = **768 Mbit/s** per feed, before UDP, IP and Ethernet headers.

At 3.1M messages a second: 3,100,000 ÷ 35 = **88,571 packets/s** per feed, 177,142 for both, and 3.1M × 40 × 8 = **992 Mbit/s** of payload per feed. That's close to 1 Gbit/s, so any colocated client with a 1 Gbit/s port would start dropping packets on a busy day. The venue should publish peak rates and require 10 Gbit/s ports for full-depth feeds.

</details>

> **Mini-challenge:** Retail market data reaches 6.2M connections at 22 messages a second each, 90 bytes per message. What is the edge egress in Gbit/s? Product wants to relax conflation so each connection gets 30 messages a second. What does that cost in bandwidth, and in extra data per peak hour?

<details><summary>Answer</summary>

Today: 6.2M × 22 = 136.4M msgs/s × 90 B = 12.28 GB/s × 8 = **98.2 Gbit/s**.

At 30: 6.2M × 30 = 186M msgs/s × 90 B = 16.74 GB/s × 8 = **133.9 Gbit/s**, about 134 Gbit/s, an increase of 36%.

Extra data: 16.74 − 12.28 = 4.46 GB/s, × 3,600 = about **16 TB more per peak hour** through the edge PoPs, priced at whatever your CDN contract says. Humans can't read 30 updates a second; conflation exists because the extra 8 a second buy nothing a person can act on. The real question for product is what the customer sees, not the bandwidth.

</details>

## Check your understanding

1. **What does a Raft term do, and what must a leader do when it sees a higher term?**

<details><summary>Answer</summary>

A term is a logical clock that numbers leadership periods. Every message carries it, so servers can detect stale leaders. A leader or candidate that sees a higher term immediately reverts to follower, and any server rejects a request carrying a stale term. In Tvara's design, gateways, `tvara-md`, the bridge and clients also reject outputs from a lower term, which is what makes a deposed leader harmless.

</details>

2. **What is the 2-byte message count of 0 used for in MoldUDP64-style framing, and why do idle feeds need it?**

<details><summary>Answer</summary>

A count of zero marks a heartbeat: a packet with a sequence number but no messages. An idle feed sends heartbeats so receivers can tell "nothing is happening" from "I've lost the feed", and can detect a gap as soon as the next sequence number arrives. Without heartbeats, a silent feed and a broken one look identical.

</details>

3. **What happens under Match v5 if the leader's disk stalls for 2 seconds, exactly as in the incident?**

<details><summary>Answer</summary>

The followers' election timeout fires (400–800 ms) and the standby wins a vote with the witness, becoming leader in a higher term. When the old leader's disk recovers, its appends carry the old term and are rejected; it learns the new term and reverts to follower. Its uncommitted inputs were never matched or acked, and any stray output is fenced. Gateways resend, and the sequencer drops duplicates by gateway message ID.

</details>

4. **What happens if the witness hall loses power while the leader is healthy?**

<details><summary>Answer</summary>

Nothing visible to customers: the leader and the hot standby still form a majority (2 of 3), so inputs keep committing at the normal 36 µs cost. Redundancy is reduced, though: if the leader or standby now fails, there's no majority and the group stops until a replica returns. So a lost witness is an urgent repair, and game days should test it.

</details>

5. **Bhavesh asks you to drop the quorum for his firm's flow only, to save 36 µs. Would you? Why?**

<details><summary>Answer</summary>

No. Every order on a book interacts with every other order, so a book can't be partly replicated: an uncommitted Dhara order that fills a committed retail order creates a trade that might vanish on failover. Either the whole log commits by majority or none of it does. Offer something else instead: colocation, TBX binary, and a published, stable 128 µs p99.

</details>

6. **For a new instrument that trades only in Europe, would you put its book in DC1 or in a Frankfurt site? Why?**

<details><summary>Answer</summary>

If its participants are mostly in Europe and it doesn't need to trade against Indian order flow, a Frankfurt book is reasonable: one book, one place, closer to its users. That makes it a separate market with its own sequencer, replication and DR. If it must share liquidity with DC1's books, it stays in DC1 and Europeans pay the 128 ms, honestly published.

</details>

7. **Quick calculation: at 240,000 msgs/s and 3.1 µs per message, how busy is BTC-USD's core, and how much can its traffic grow before saturating?**

<details><summary>Answer</summary>

240,000 × 3.1 µs = 744,000 µs per second: **74.4% busy**. Capacity is 1,000,000 ÷ 3.1 ≈ 322,580 msgs/s, so traffic can grow by 322,580 ÷ 240,000 ≈ **1.34 times** before saturation. Against the Chapter 4 planning target of 50%, BTC-USD is already over, so its per-message cost needs another round of work.

</details>

8. **Quick calculation: with async replication lag of 0.6 ms at p99 and 260,000 inputs a second in a group, how many acknowledged inputs are at risk if the primary dies?**

<details><summary>Answer</summary>

260,000 × 0.0006 s = **156 inputs**. Every one was acknowledged to a customer and exists only on the primary's disk. On failover they vanish, along with any trades they produced. That's why "RPO effectively zero" was not zero, and why Match v5 acks only after a majority commit.

</details>

## Key takeaways

- **A timeout can't tell dead from paused.** Use timeouts to start elections, never to guarantee there's only one leader.
- **Safety comes from terms and a majority.** Commit on 2 of 3, process only committed inputs, and ack after commit.
- **Fence everywhere.** Every output carries its term, and every consumer rejects a lower term.
- **Make resends idempotent.** Gateway message IDs turn "resend on timeout" from a hazard into a habit.
- **One book, one place.** Global users get honest access latency, not a second book.
- **Say RPO and RTO in numbers.** "Effectively zero" was 156 inputs; DC2's "up to 20 ms" is in the filing.
- **Upgrade by replay.** A learner, a shadow run with output hashes, and a leadership transfer give upgrades without downtime, and config must travel the same road.

## What next?

- **Next:** [Chapter 6 · The Replay](#sc-s4-c6). The post-mortem offsite in Lonavala, a production chaos game day at 03:00 with the regulator watching, a perfect failover that restores the wrong configuration, and the master blueprint.
- **Deep dive:**
  - [Leader election and split brain](#sd-coordination/h-part-c-leader-election-and-split-brain)
  - [RPO and RTO: the two numbers that design everything](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything)
  - [Market-data fan-out without multicast in the cloud](#perf-m08/h-q376-market-data-fan-out-without-multicast-in-the-cloud)
  - [Replay: proving the day was fair](#fin-matching-engine/h-4-replay-proving-the-day-was-fair)
- **Challenge the team:**
  - Which of your systems promotes a standby on silence, and what stops the old primary from acting when it wakes up?
  - If a regulator asked you for RPO 0 across a site loss tomorrow, how many microseconds, and how many orders at risk, would you quote?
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
