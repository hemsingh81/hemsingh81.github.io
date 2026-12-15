---
title: Tvara Exchange · Ch 6 · The replay
track: The Scale Chronicles
date: 2026-12-15
summary: At a Lonavala offsite Tvara reviews four years of incidents, then runs a production chaos game day for the regulator in which a flawless 640 ms failover restores last month's configuration, and the season ends with the complete exchange blueprint, twelve principles and a 45-minute interview plan.
---

## In short

Tvara has spent four years answering one question: **who decides the order?** Threads, then an unbounded buffer, then the garbage collector, then a gateway, then two engines at once. Each time the answer became "one sequencer, one writer per book, every state change a sequenced input". The regulator now wants proof: a live failover in production, at 03:00 on a Sunday, with an officer watching. The failover is perfect: a new leader in 640 ms, nothing lost, no duplicates. But the new leader runs LDOO with a ±10% price band and a tiny tick, while the market was told ±5%. Five weeks earlier an emergency admin tool from the Laddoo night had changed only the old leader's memory, never the log. Replay restored exactly what the log said, and the log didn't know. In 3 minutes 10 seconds, 312 trades land outside the published band. The fix is a "single door": nothing changes engine state except a sequenced command. Then the whole architecture, the principles and the interview plan, on one whiteboard.

| Scale card | |
|---|---|
| Users | 104M accounts, 21M daily active, 6.2M concurrent at peak |
| Peak RPS | 3.4M API requests a second, 1.15M of them order messages; 41,000 order msgs/s at 03:00 on game day |
| Data | about 2.9 TB of journal a day per replica |
| Latency target | engine p99 under 150 µs; game-day RTO under 2 s |
| Monthly cost | about $9.8M (illustrative) |

**You'll learn:**

- why a perfect failover can still restore the wrong state, and what "the journal is the truth" really demands;
- how to plan a production game day: steady state, abort conditions, blast radius and an observer;
- how to find every path that changes state without going through the sequencer;
- the complete architecture of a stock and crypto exchange, from edge to ledger, in three diagrams;
- twelve design principles that tie the season together;
- how to run a 45-minute "design an exchange" interview from requirements to game day.

> **Related tracks:** [GameDays](#sre-postmortems-chaos/h-gamedays) covers how to run one. [Contributing factors, not a root cause](#sre-postmortems-chaos/h-contributing-factors-not-a-root-cause) explains the post-mortem style used here. [Determinism: why one thread beats many](#fin-matching-engine/h-determinism-why-one-thread-beats-many) is the foundation under every chapter of this season.

## Previously on Tvara

Chapter 5 ended with two things on the table. The first was Naveen's new config-epoch panel, showing one red row: shard group G3, LDOO's group, whose leader ran config **v212** while its standby and witness ran **v211**, a drift twelve days old. The ticket bounced between the engine team and ops until it belonged to nobody. The second was a letter from the regulator: before Tvara Global may add equities abroad, Tvara must run a **production chaos game day with a live failover**, observed by the market-supervision officer. Shankar booked a resort in Lonavala for the post-mortem offsite. Nobody mentioned the DRIFT row.

## 1 · The scene and the scale numbers

**Year 4, Month 8. Friday, 10:00. A resort in Lonavala.**

It's raining in the way only the Western Ghats in monsoon can manage. The conference room smells of wet umbrellas and vada pav. The whiteboard was clearly last used by a sales team, and it won't fully erase: a faint "Q3 PIPELINE!!" ghosts through everything written on it all weekend.

Sahana uncaps a marker and writes one line across the top: **Who decided the order?** Below it, five chapter names from the team's own history. Then she hands the marker to Kumud, who has brought the Why Book, volume two. Volume one, 410 pages, is in her bag "for reference". Hari checks the page count of volume two out of habit: 3.

By 11:00, the board is full.

| Night | Who decided | What broke | What decides now |
|---|---|---|---|
| The Double Fill (KESARAGRO) | Eight threads racing for rows | 23 double fills, 11,400 excess shares, ₹2.17 lakh buy-in | One sequencer per shard, one thread per book |
| The Slow Reader | One client's unbounded buffer | Gateway OOMs; one socket held 1.62 GB | Bounded queues, conflation, snapshots with sequence numbers |
| Stop the World (CHAKRAEV) | The garbage collector | 2.9 s Full GC; fills at prices screens didn't show | Garbage-free ring, in-memory risk, low-pause GC |
| The Hot Core (LDOO) | The gateway's cache | 4,870 "cancelled" orders filled | Only the engine announces outcomes; placement by cost |
| Two Kings (BTC-USD) | Two engines at once | 9,640 trades busted | Terms, quorum, fencing |

"Six," Kumud says. "There's room for a sixth row."

"There's always room for a sixth row," Hari says.

**The venue at offsite time** (Chapter 5's scale; Match v5 everywhere):

| Metric | Value |
|---|---|
| Accounts | **104M**; DAU 21M; peak concurrent 6.2M |
| Peak API | **3.4M RPS** = order messages 1.15M + REST reads 1.6M + session and control 0.65M |
| Read/write | REST 1.6M : orders 1.15M, about 1.4 : 1; with market data as reads, about 120 : 1 |
| Market data | 2.4M msgs/s per multicast feed (A and B), about 768 Mbit/s each; 136M msgs/s at the edge, about 98 Gbit/s |
| Payloads | journal record 128 B; TBX order 64 B; multicast message about 40 B; edge message 90 B |
| Data | about 2.9 TB/day of journal per replica; snapshots every 10 minutes; archive in object storage |
| Engine | Match v5: 96 shards in 32 Raft groups (leader, hot standby, witness), JDK with ZGC (`-XX:+UseZGC`; generational is the only mode as of JDK 24) |
| Latency | engine p50 20 µs, p95 70 µs, p99 128 µs with quorum (target < 150 µs); colocated wire-to-wire p99 210 µs (target < 250 µs) |
| Availability | 99.99%; RTO < 2 s; RPO 0 for acknowledged orders in DC1; up to 20 ms for a DC2 site loss |
| Team | 420 engineers |
| Monthly cost | **$9.8M (illustrative)** |

**The game day** runs on Sunday at 03:00 IST, the quietest hour of Tvara's 24x7 week, with the market-supervision officer on the call.

| Game-day item | Value |
|---|---|
| Real traffic at 03:00 | 41,000 order msgs/s venue-wide; G3 (LDOO + 30 symbols) **6,800/s**, of which LDOO **5,100/s** |
| Fault | `kill -9` G3's leader, replica r1 |
| Hypothesis | RTO < 2 s, RPO 0, 0 duplicate fills, colocated market makers recover gaps cleanly |
| Abort conditions | any trade outside the published band; any duplicate trade ID; RTO > 5 s; market-maker gap recovery > 10 s |
| Blast radius | one shard group of 32; 31 symbols; the quietest hour |

**The business goal.** Pass, and Tvara Global can offer equities in three more regions. Fail in front of the officer, and the expansion waits at least a quarter, maybe a year.

## 2 · The architecture before it breaks

Match v5 is the Chapter 5 design: a Raft group per shard group, terms on everything, and config as sequenced `CONFIG` inputs. What the diagram in the design doc didn't show is the dotted line Kumud added on Saturday afternoon.

```mermaid
flowchart LR
    GW["tvara-gw<br/>term fence"] --> L["G3 leader r1<br/>term 77, cfg v212 in memory"]
    Guard["tvara-guard<br/>bands, halts"] --> L
    Ops["Ops console<br/>sequenced CONFIG"] --> L
    L -- "commit on 2 of 3" --> F["Standby r2<br/>cfg v211 from the log"]
    L -- "append" --> W["Witness r3<br/>cfg v211 from the log"]
    JMX["AdminOps hot-config<br/>JMX, from the Laddoo night"] -. "writes memory directly" .-> L
    Notice["Market notice registry<br/>published: LDOO v212"] -. "told the market" .-> MM["Market makers and customers"]
    L --> MD["tvara-md<br/>TVX-MD A and B"]
    MD --> MM
```

The configuration path, as it should work:

1. An ops engineer drafts a config change (for LDOO: band, tick, collar) and Nirmala approves it in the change tool.
2. The ops console submits it as a `CONFIG` command to the group's leader. The leader appends it to the log; once a majority has it, it's committed.
3. Every replica applies the committed `CONFIG` at the same `seq`. A replay applies it at the same place. The market notice registry is updated with the config version.

The configuration path, as it actually worked once, five weeks before game day:

1. LDOO spiked on news in Year 4, Month 7. Bands needed tightening at once.
2. An ops engineer, with Nirmala's approval of the **content**, used `AdminOps.applyConfig(symbol, version)` on G3's leader. It's the Chapter 4 `setBand` operation, extended in Year 4 to load a whole versioned config file, because it was faster than the console.
3. The leader's memory now said v212. The log still said v211. The ops engineer updated the market notice registry to v212, because as far as anyone could see, v212 was live.

```java
// tvara-match: AdminOps.java (as found on game day)
@ManagedOperation(description = "Emergency: apply a config version to a live book")
public String applyConfig(String symbol, int version) {
    SymbolConfig cfg = configStore.load(symbol, version);   // from the config repo
    books.bySymbol(symbol).apply(cfg);                      // this replica's memory only
    metrics.configEpoch(symbol, version);                   // the panel shows v212
    return symbol + " now at v" + version;                  // no log entry, no replication
}
```

The panel Naveen built in Chapter 5 saw the result, a leader at v212 and followers at v211, and showed it as DRIFT. It couldn't say why, and nobody owned the question.

> **Aha!** A replicated log guarantees that every replica that replays it ends up in the same state. It guarantees nothing about state the log never saw. "The journal is the truth" is only true if the journal is the **only** way in.

## 3 · The mistake and the war room

### The mistake

The hot-config operation was born at 21:45 on the Laddoo night, written in 15 minutes by Hari and an ops engineer, and it saved that night. Its replacement, a sequenced `CONFIG` command, shipped two weeks later. The ticket to delete the old operation was moved to "won't do: keep as emergency lever", because a tool that had saved the night felt like insurance.

Five weeks before game day, it was used again, correctly by every rule anyone had written down. The approval was real. The config version was real. The change worked on the leader, the panel showed it, and the market notice said so. Nobody had written a rule that said "the engine has exactly one input". Nobody owned "paths that bypass the sequencer".

Tvara knew the principle. It's on the first page of [the matching-engine track](#fin-matching-engine): configuration must be a sequenced input, or replay can't reproduce the day. Tvara kept one path that broke it, and the system allowed it. The DRIFT row was the warning. The game day was the test it had been waiting for.

> **War story:** Knight Capital, August 2012. A technician didn't copy new code to one of eight servers; the eighth still had dormant code, and the new release repurposed the flag that used to activate it. In about 45 minutes Knight received more than 4 million executions in 154 stocks and lost more than 460 million US dollars. A partially deployed system is a second, different system. So is a leader whose memory differs from its log.

### Live incident timeline

| Time | Event |
|---|---|
| Fri 10:00 | Offsite opens. Sahana writes "Who decided the order?" over five chapter names; the board is full in an hour. |
| Sat 16:00 | Game-day plan signed off by Nirmala and the market-supervision officer. Abort conditions printed and taped to the wall. |
| Sun 02:55:00 | Pre-checks green: all 32 groups healthy, quorum latency normal, the kill switch tested on a test symbol. Shankar puts the brass bell on the table, "for later". |
| 03:00:00.000 | Naveen runs `kill -9` on G3's leader, replica r1 (term 77). |
| 03:00:00.640 | r2 elected leader, **term 78**. Gateways and colocated market makers follow. Board green. Applause on the call. |
| 03:00:02.700 | Colocated market makers finish gap recovery from `tvara-snap`: 2.1 s after the election. |
| 03:00:52 | First LDOO trade outside ±5%, at +6.1% from the reference price. Automated abort check: silent. |
| 03:01:30 | Bhavesh's quoting model rejects sub-tick prints (₹18.4137 on a ₹0.01 tick). Dhara pulls its LDOO quotes. |
| 03:02:40 | **Alert:** `ConfigEpochMismatch G3 LDOO expected v212 got v211`, the drift alarm, finally paging. |
| 03:02:55 | **CEO interruption.** Shankar, awake on the call in pyjamas: "Why is the officer frowning?" |
| 03:03:10 | Abort condition declared. LDOO halted by `tvara-guard`. r2 ran v211 for 3 min 10 s. |
| 03:20:00 | 312 trades busted; customers notified; the officer notes it for the record. |
| 03:44:10 | v212 applied as a sequenced `CONFIG` on G3; LDOO resumes. Dark for 41 minutes. |
| 05:30:00 | Root cause confirmed: the hot-config path. Endpoint deleted the same morning. |

### The war room

```plaintext
#gameday-g3 (created Sat 16:10 by naveen.naidu)   observers: market-supervision officer

[PagerDuty] TRIGGERED  #31188  tvara-config-prod  SEV-2 -> SEV-1
  ConfigEpochMismatch  group=G3 symbol=LDOO-INR
  expected: v212 (market notice registry)   leader reports: v211   for: 2m
  since: 03:00:40           assigned: naveen.naidu (the brick)

naveen.naidu       03:00  kill -9 g3-r1 sent. Timestamps or it didn't happen: 03:00:00.000.
naveen.naidu       03:00  r2 leader, term 78, 640 ms. RPO 0. Dup trade IDs 0. All gateways on r2.
shankar.agarwal    03:00  (applause emoji x 14)
hari.iyengar       03:00  MM gap recovery done 03:00:02.7. Everything inside the hypothesis.
kumud.patil        03:01  LDOO print at +6.1% from reference 03:00:52. published band is 5%?
naveen.naidu       03:01  Abort check is green.
kumud.patil        03:01  abort check reads the band from the leader. the leader says 10%.
bhavesh.mehta      03:01  (Dhara, shared) Pulling LDOO. Your book is printing ₹18.4137.
                          Your tick is a paisa. Either you changed the tick or you're lying.
sahana.s           03:02  We didn't change the tick. Not since v212. Naveen, config epoch on r2?
naveen.naidu       03:02  r2 v211. r3 v211. r1 was v212. r1 is dead because we killed it.
hari.iyengar       03:02  The failover restored the log. The log never had v212.
naveen.naidu       03:02  The failover was perfect. It perfectly restored last month's opinion.
shankar.agarwal    03:02  I'm in pyjamas. Why is the officer frowning?
nirmala.chawla     03:02  Because "any trade outside the published band" is an abort condition,
                          and we have trades outside the published band.
nirmala.chawla     03:03  Calling it. Abort. Halt LDOO.
naveen.naidu       03:03  HALT LDOO-INR sequenced 03:03:10.2, applied 03:03:10.2. Game day aborted.
officer            03:05  Noted. Please send the band audit and the cause when you have it.
kumud.patil        03:06  admin audit log: one AdminOps.applyConfig LDOO v212 on g3-r1, 5 weeks ago.
sahana.s           03:07  So the DRIFT row was this. For twelve days before anyone looked, and three
                          weeks after.
hari.iyengar       03:07  It was me who wrote that operation. On the Laddoo night. It saved us then.
sahana.s           03:08  And we kept a door open that the system should never have had. That's on
                          the system, not on you or on the engineer who used it.
```

The brass bell sat on the table, unrung, next to a plate of untouched biscuits.

## 4 · Live debugging

The game day had a script for success. For this, Naveen, Hari and Kumud worked from the Lonavala conference room until 05:30, in this order.

### Step 1 · Did the failover do what it promised?

```plaintext
FAILOVER REPORT · G3 · term 77 -> 78
  fault:                kill -9 g3-r1 at 03:00:00.000
  election:             r2 elected term 78 at 03:00:00.640   (votes: r2, r3)
  committed log:        r2 last seq = r1 last committed seq  (RPO 0)
  duplicate trade IDs:  0
  stale-term outputs:   0 accepted, 0 rejected (r1 was dead, not paused)
  gateways on r2:       112/112 by 03:00:00.84
  MM gap recovery:      max 2.1 s (snapshot cycle), all 41 colocated firms
```

Every line of the hypothesis held. Chapter 5's fix worked exactly as designed.

### Step 2 · The band audit

`tvara-guard` audits every print against the **published** band in the market notice registry, after the fact.

```plaintext
BAND AUDIT · LDOO-INR · 03:00:00 to 03:03:10   published: v212 band ±5% tick ₹0.01
  prints:                     87,210
  outside ±5% of reference:   312     worst +8.7%   first at 03:00:52 (+6.1%)
  orders at sub-tick prices:  4,410   accepted by the engine
  inside ±10% (v211 band):    87,210  <- the engine's own check saw nothing wrong
```

The engine had enforced a band perfectly. It was the wrong band.

### Step 3 · Config epoch per replica

```bash
$ tvctl engine config --group G3 --symbol LDOO-INR --replicas all
replica  role        term  cfg     cfg_hash      source
g3-r1    (dead)      77    v212    9a41...7c02   memory (last report 02:59:59)
g3-r2    leader      78    v211    51e0...b3d9   log seq 61,220,418,007
g3-r3    witness     78    v211    51e0...b3d9   log seq 61,220,418,007
```

The two survivors agreed with each other and with the log. Only the dead replica had ever held v212.

> **Wait, why this?** *"Why not just forbid config changes during trading hours? Then nobody would reach for a hot tool at night."* — Kumud
>
> **Reasoning and trade-offs:**
> - **Crypto has no trading hours.** Tvara 24x7 never closes, and the LDOO change five weeks ago was a genuine emergency: a news spike that needed a tighter band at once.
> - **Emergencies need changes.** A locked door at 3 a.m. means someone builds a window, which is exactly how `AdminOps` was born on the Laddoo night.
> - **The answer is one door, not a locked door.** A sequenced `CONFIG` command that's as fast as the JMX tool (a few seconds end to end) removes the reason to bypass it.
> - **When the alternative wins:** equities venues with a closing bell can schedule most configuration for the overnight window, and freeze changes during the session, keeping only halts and kill switches for intraday use.

### Step 4 · Search the journal, then the audit log

```bash
$ tvreplay grep --group G3 --type CONFIG --symbol LDOO-INR --since "-90d"
seq 48,107,552,190  CONFIG LDOO-INR v211  (band 1000 bps, tick 1 minor unit = ₹0.0001)
# no other CONFIG for LDOO-INR in 90 days

$ tvaudit search --op AdminOps.applyConfig --since "-90d"
Y4-M7    g3-r1  AdminOps.applyConfig("LDOO-INR", 212)  user=ops.oncall  change=CHG-88214 (approved)
```

v212 never entered the log. It existed in one replica's memory, an approved change ticket, and the market notice registry. Two of those three are paperwork.

### Step 5 · Every path to state

If one door was open, were there others? Kumud and Hari searched the codebase for anything that mutates engine or projection state without going through the sequencer.

```bash
$ rg -n --type java '@ManagedOperation|@PutMapping|@PostMapping' services/tvara-match services/tvara-seq
services/tvara-match/src/main/java/tvara/match/AdminOps.java:31   applyConfig   <- writes memory
services/tvara-match/src/main/java/tvara/match/AdminOps.java:58   dumpBook      (read only)
$ rg -n 'UPDATE fills|DELETE FROM fills|UPDATE trades' scripts/ tools/
scripts/ops/bust_trades.py:44   UPDATE fills SET status='BUSTED' ...   (C1-era, writes PostgreSQL directly)
```

Two paths. The hot-config JMX operation, which changed the engine. And a manual trade-bust script from the Double Fill days that wrote straight into the PostgreSQL projections: harmless to the engine, but it meant busted trades never appeared in the journal, so Kafka consumers and replay disagreed with the database. It had been run 19 times in four years.

### Red herring: "the new leader replayed the log wrong"

The first theory on the call, at 03:05, was a bug in Match v5's log replay: r2 must have missed an entry. It was the natural suspicion; replay was the new thing.

```bash
$ tvreplay run --group G3 --from-snapshot latest --to-seq 61,233,904,551 --engine match-v5.0.3 --fresh
replayed 13,486,544 inputs in 41.2 s
output hash (fresh):   e7c3...19aa
output hash (r2 live): e7c3...19aa    MATCH, byte-identical
```

A fresh engine fed the same log produced byte-identical outputs to r2. Replay was perfect. The input was incomplete. "Replay proves consistency," Hari said. "It can't prove the log contains what you think it contains."

### The root cause

**The leader that died held configuration the log didn't have, because an admin operation changed its memory directly.** Failover worked; it restored the state the log described, and the log described v211.

| 312 out-of-band trades and 4,410 sub-tick orders | Share |
|---|---|
| Leader r2 running LDOO config v211 while the market had been told v212 | 100% |
| Election, replication or replay | 0% |
| Clock skew | 0% ("It's never the clocks," Naveen said, before anyone asked) |

Contributing factors, in the blameless format the team now uses:

| Factor | Why it mattered |
|---|---|
| A path to engine state that bypassed the log | The only way v212 could exist on one replica |
| The drift panel had no owner and no page | Twelve days of red before anyone looked, then three more weeks |
| The automated abort check read the leader's band | It checked the engine against itself, not against what the market was told |
| The market notice was updated by hand | Paperwork said v212; the log said v211 |
| No "paths to state" inventory | The C1-era bust script was a second door nobody remembered |

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 03:03 | Halt LDOO via `tvara-guard` | LDOO customers locked out for 41 minutes |
| 03:20 | Bust 312 trades under the clearly-erroneous rule; notify customers and the officer | Trust; a note in the regulator's file |
| 03:44 | Re-apply v212 as a sequenced `CONFIG` input on G3 (seq recorded); resume LDOO | None |
| 05:30 | Delete the hot-config endpoint; delete the C1-era bust script | Ops lose a fast lever until the sequenced replacements are as fast |
| +14 days | Re-run the game day with the officer | Passes: 0 band breaches, RTO 0.7 s |

```bash
$ tvctl config submit --group G3 --symbol LDOO-INR --version 212 --change CHG-88214 --reason GD-03
CONFIG LDOO-INR v212 committed at seq 61,233,904,602 (term 78, 2/3 replicas)
replicas: r2 v212  r3 v212  (r1 rebuilt from snapshot + log: v212)
$ git rm services/tvara-match/src/main/java/tvara/match/AdminOps.java scripts/ops/bust_trades.py
```

At 09:30, after three hours of sleep, Shankar picked up the brass bell and rang it, once, loudly, for the deleted endpoint. It was the first time it had rung in a room where something had just gone wrong.

### Phase B · The permanent fix

**Design goals:**

1. The engine has exactly one input: the sequenced log.
2. A replica whose state differs from what the log says can't lead.
3. Every output says which config produced it.
4. Paths to state are inventoried and audited, not remembered.
5. The engine and its failover are tested against faults nobody thought to write down.

**1. The single door.** Orders, cancels, config, halts, kill switches, symbol moves and trade busts are all sequenced commands. The emergency path is the normal path, made fast: `tvctl config submit` commits in under 3 seconds including approval lookup. Busts become `BUST` commands in the log, so Kafka consumers, PostgreSQL projections and replay all see them.

```java
// tvara-seq: the only command types the engine accepts, all from the committed log
sealed interface Command permits NewOrder, Cancel, Replace,
        Config, Halt, Resume, KillSwitch, Move, Bust {}

record Config(int symbolId, int version, byte[] body, long changeId) implements Command {}
record Bust(long tradeId, int reasonCode, long changeId) implements Command {}
```

**2. Config epoch on every output, and a leader that checks itself.** Every output event carries the symbol's config version. Every 1M inputs, and at the start of every term, the engine hashes its in-memory config and compares it with the config hash the log implies. A mismatch means something wrote memory directly: the replica refuses to lead, steps down, and pages.

```java
// tvara-match: on becoming leader, and every 1,000,000 inputs
void verifyConfig() {
    byte[] live = configs.hashInMemory();
    byte[] logged = log.configHashAt(lastAppliedSeq);     // derived by applying CONFIG commands only
    if (!Arrays.equals(live, logged)) {
        metrics.configDivergence(group);
        raft.stepDown("config hash differs from log");    // never lead with state the log can't explain
    }
}
```

**3. Abort checks read what the market was told.** The game-day abort monitor and `tvara-guard`'s live audit compare prints with the market notice registry, which is now generated **from** the log, not edited by hand.

**4. The drift alarm gets an owner and a page.** `ConfigEpochMismatch` pages the engine on-call within 60 seconds, and the runbook's first line is "find the write that didn't go through the log".

**5. A quarterly "paths to state" audit.** A checklist and a CI rule: any new code that writes engine memory, journals or projections outside the command path fails the build unless it's on a reviewed allowlist. The allowlist is empty.

> **Wait, why this?** *"Why run chaos in production at all? We just showed the officer a failure."* — Nirmala
>
> **Reasoning and trade-offs:**
> - **Staging never had the forgotten path's state.** Staging was rebuilt from the log every night, so it never contained a replica with config the log didn't know. Only production had the drift, and only production could reveal it.
> - **The blast radius was controlled.** One group of 32, the quietest hour, an abort list taped to the wall, a halt that landed in milliseconds, and an observer who saw the abort work. 312 trades busted is painful; the same drift discovered by a real hardware failure during a busy hour would have been far worse.
> - **The regulator asked for it, and was right to.** A failover you've never exercised is a hypothesis; the Tokyo Stock Exchange's full-day halt in October 2020, after an automatic switch to a backup device also failed, is the public reminder.
> - **When the alternative wins:** before a design has passed in staging, or when an abort can't be made fast and automatic. Then you don't run it in production yet.

**6. Deterministic simulation testing.** The engine, the Raft log and the gateways run in a single-threaded simulator with a seeded clock, network and disk. The simulator injects paused leaders, slow disks, dropped and reordered messages, partitions, and, new after Lonavala, direct state writes, and checks the invariants after every step. It follows the approach TigerBeetle describes: a whole cluster running real code under network, storage and process faults at far faster than real time, around the clock. Tvara runs it on 256 cores, continuously.

```python
# sim/invariants.py · checked after every simulated step
INVARIANTS = [
    no_overfill,              # Chapter 1: filled_qty <= qty, always
    no_cancel_after_fill,     # Chapter 4
    no_trade_outside_band,    # against the config the LOG says, not the replica
    one_leader_per_term,      # Chapter 5
    outputs_carry_max_term,   # every consumer would accept it
    replica_config_matches_log,   # Chapter 6
]
```

### The architecture after the fix

This is the master blueprint: the whole of Tvara Exchange after four years, in three views.

**View 1 · Edge and access.** How 104M accounts and 41 colocated firms reach one set of books.

```mermaid
flowchart LR
    Retail["Tvara app and Pro<br/>6.2M sessions"] --> WAF["DDoS and WAF"]
    WAF --> PoP["Edge PoPs<br/>WebSocket relays, conflation"]
    API["API traders"] --> AP["Regional access points<br/>Singapore, Frankfurt, Virginia"]
    PoP --> AP
    AP -- "private links, forward only" --> GW["tvara-gw<br/>auth, token buckets, term fence"]
    Colo["Colocated market makers<br/>DC1 hall"] --> CGW["Colocation gateways<br/>TBX binary"]
    CGW --> GW
    Relay["Regional edge relays"] --> PoP
    TVX["TVX-MD A and B<br/>multicast in DC1"] --> Colo
    TVX --> Relay
```

**View 2 · The core in DC1.** One door into each shard group; everything that changes state is a command in the log.

```mermaid
flowchart LR
    GW["tvara-gw"] --> Risk["tvara-risk<br/>16 partitions, sequenced,<br/>available to trade"]
    Risk --> Seq["tvara-seq<br/>the single door"]
    Guard["tvara-guard<br/>bands, halts, collars,<br/>kill switches"] --> Seq
    Router["tvara-router<br/>cost-aware placement, MOVE"] --> Seq
    Ops["tvctl<br/>CONFIG and BUST commands"] --> Seq
    subgraph RG["Raft group x 32"]
        Leader["Leader<br/>matchers, one thread per book"]
        Standby["Hot standby"]
        Witness["Witness log node,<br/>other hall"]
    end
    Seq --> Leader
    Leader -- "commit on 2 of 3" --> Standby
    Leader --> Witness
    Leader --> MD["tvara-md, tvara-retrans,<br/>tvara-snap"]
```

**View 3 · Data, post-trade, DR and proof.** Strong where money is decided; eventual, idempotent and replayable downstream.

```mermaid
flowchart LR
    Log["Replicated journals<br/>3 replicas per group"] --> Snap["Snapshots<br/>every 10 min"]
    Log --> Arch["Immutable archive<br/>object storage"]
    Log --> Bridge["tvara-bridge<br/>term fence"]
    Bridge --> Kafka["Kafka<br/>tvara.trades.v1, tvara.orders.v1"]
    Kafka --> Post["clearing, settle,<br/>wallet, notify, surveil"]
    Kafka --> Ledger["tvara-ledger<br/>double entry, available to withdraw"]
    Kafka --> PG["PostgreSQL projections<br/>orders, fills, statements"]
    Log --> Replay["Continuous replay<br/>hashes and invariants"]
    Log -- "async, manual promotion,<br/>term bump" --> DC2["DC2 Chennai<br/>RPO up to 20 ms"]
    Sim["Deterministic simulator<br/>256 cores"] --> Replay
```

**The blueprint in one table:**

| Layer | Components | Consistency and guarantees |
|---|---|---|
| Edge | Edge PoPs with WebSocket relays and conflation (Chapter 2 protocol: per-symbol seq, snapshots, heartbeats, price age); DDoS and WAF; access points in Singapore, Frankfurt, Virginia | Conflated for humans; access points forward, never match |
| Gateway | `tvara-gw`: REST, WebSocket, TBX; auth; per-account token buckets; order-to-trade caps; kill-switch enforcement; term fence; idempotent resend by gateway seq | Rejects at the door; never announces book outcomes |
| Core | `tvara-risk`, `tvara-seq` with Raft per shard group, `tvara-match` (one thread per book, garbage-free ring), `tvara-router`, `tvara-guard`, `tvara-md`, `tvara-retrans`, `tvara-snap` | Strong: committed on 2 of 3; one leader per term |
| Data | Journals (3 replicas), snapshots, immutable archive; PostgreSQL projections; `tvara-ledger` double-entry store | The journal is the truth; everything else is derived |
| Async | `tvara-bridge` → Kafka → `tvara-clearing`, `tvara-settle`, `tvara-ledger`, `tvara-wallet`, `tvara-notify`, `tvara-surveil` | Eventual, idempotent on `trade_id` |
| Observability | Per-hop hardware timestamps; histograms to p99.9; nightly and continuous replay hashes; invariant checkers; config-epoch drift alarm with an owner; game days | Every invariant is a running check, not a document |
| Multi-region | One book, one place (DC1); DC2 async with manual promotion and a term bump | RPO 0 in DC1; up to 20 ms for a DC2 site loss (scenario figure) |

**The twelve principles the season taught.** Sahana wrote them on the board on Sunday afternoon, over the ghost of "Q3 PIPELINE!!", and Kumud copied them into volume two.

1. **Someone must decide the order:** a sequencer, never threads, locks or clocks.
2. **One writer per book;** scale by sharding books, never by sharing one.
3. **The journal is the truth; the book is a cache.**
4. **Every state change is a sequenced input:** orders, cancels, config, halts, kill switches, moves, busts.
5. **Determinism makes replay possible,** and replay proves fairness, rebuilds state, moves symbols, fails over and upgrades.
6. **Bound every queue and buffer;** decide in advance what happens when it's full.
7. **Conflate what humans read; never conflate what money reads.**
8. **Every stream has sequence numbers, snapshots, heartbeats and gap recovery.**
9. **Allocation is latency:** make the hot path garbage-free, and measure p99.9.
10. **Strong consistency where money is decided** (engine, risk); eventual, idempotent consumers downstream.
11. **A hot book can't be split:** give it a core and make each message cheaper.
12. **Leadership needs terms, quorum and fencing;** a paused leader must never act, and only the owner of the book answers.

**Rehearsal results.** Fourteen days later, at 03:00 on a Sunday, with the same officer on the call, Naveen ran `kill -9` on G3's leader again. Failover in **0.7 s** (term 81 → 82). **RPO 0. 0 duplicate trade IDs. 0 band breaches** against the published band. Market-maker gap recovery 1.9 s. Config hashes matched on all three replicas before and after. Then, unannounced, he ran the second scenario the officer had asked for: a direct memory write injected on a follower in a test group. The follower's config check failed within 1M inputs, it refused to stand for election, and the alarm paged in 41 seconds. The officer's note read: *"Passed. Abort conditions credible."*

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why delete a tool that saved us in Chapter 4?

*Asked by Shankar, who remembers the Laddoo night fondly, apart from the laddoos.*

**Reasoning and trade-offs:** It saved one night and cost 312 trades, a regulator's note and a quarter of trust later. Its job, changing a live book's protections in seconds, is now done by a sequenced `CONFIG` command that's just as fast and replays. Keeping the old door "for emergencies" means keeping a path that makes the log lie, and emergencies are exactly when nobody checks which door they used. Speed is the only thing the old tool offered, and the new one matches it. **The alternative wins:** n/a. A read-only emergency tool (dump a book, show a queue) is fine; a writing one that bypasses the log never is.

### Q2. Why should I trust replay as proof of anything?

*Asked by Bhavesh, who lost money at 03:01 because the log was "right".*

**Reasoning and trade-offs:** Replay proves **consistency**: the same inputs produce the same outputs, byte for byte, hashed. On its own it proves nothing about whether the inputs were complete or the rules were right; tonight it faithfully reproduced a wrong config. So Tvara pairs it with three other things: invariant checkers that test **correctness** (no over-fill, no trade outside the published band, one leader per term); a published rulebook that says what correct means; and the single door, so the log is the complete input. Replay plus invariants plus one door is proof you can audit. **The alternative:** trusting a non-deterministic engine's logs, which can describe what happened but never re-run it.

### Q3. Why simulation testing instead of more integration tests?

*Asked by Hari, who had written most of the integration tests.*

**Reasoning and trade-offs:** Integration tests check the failures someone imagined: `kill -9` the leader, drop a link. Every serious incident this season came from an interleaving nobody wrote down: a disk stall that silenced heartbeats, a gateway cache wrong for ten seconds, a config in one replica's memory. A deterministic simulator explores millions of interleavings of faults, with a seed that reproduces any failure exactly, and checks invariants after every step. TigerBeetle's public description is the model: real code, a simulated world, faults at high speed, continuously. The cost is a big up-front investment: the code must run deterministically under a simulated clock, network and disk. **The alternative wins** for small systems with few failure modes, where hand-written tests cover the space.

### Q4. Would you build it the same way again?

*Asked by Sahana, of herself, on the last evening.*

**Reasoning and trade-offs:** Yes on the sequencer, the journal and terms: every one of those was right, and each incident was a place they were missing or bypassed. No on three things: hash placement (place by cost from day one), the fast cancel ack (only the owner answers) and the hot-config door (one door, always). And she'd add bounded queues on day one, before the first WebSocket, because unbounded is a decision you make by not deciding. **The alternative wins:** for a small internal crossing book with a few trades a day, a database with conditional updates is enough; you build the sequencer when fairness becomes a promise.

## 7 · The cliffhanger

**Two weeks later. A Wednesday, 13:30. A restaurant in Fort, Mumbai.**

The second game day passed. Tvara Global's equities application went in with the officer's note attached. Kumud's Why Book volume two is on page 19. The last entry says: *"Who decides that the money arrived?"*

She wrote it because of a panel Naveen put on the wall that morning, the first one in four years that isn't about the engine at all.

```plaintext
SETTLEMENT · INR payouts · last 30 days
  payout instructions/day:      4.1M     unsettled at cut-off: 4.1%
  partner bank API:             429s at 09:15 and 15:30 daily
  client-money reconciliation:  manual, 3 people, 2 days behind
```

Four per cent of payouts miss the cut-off every day. The partner bank throttles Tvara at the market open and close, exactly when customers want their money. And the reconciliation of client money, the thing Nirmala loses sleep over, is three people with spreadsheets, two days behind.

Across town, Shankar is having lunch with **Padma Chatterjee**. She's about to launch **Kosh**, a core-banking and global payments ledger, and she wants Tvara as her anchor settlement client. She talks about double-entry journals, idempotency keys and zero data loss, and Shankar, who has spent four years learning what "one door" means, finds himself nodding at all of it.

He calls Nirmala from the car. "She says her ledger never loses a rupee."

Nirmala, red pen in hand, doesn't look up from the reconciliation sheet. "Everyone says that on day one."

Season 5 rewinds to Kosh's first day.

**→ Next season: [Season 5, Chapter 1](#sc-s5-c1)**

## The maths, step by step

Every number in this chapter, derived. Money figures are the scenario's own and illustrative.

**1. The season in one table.**

| Ch | Accounts | Peak API | Order msgs/s | Market data out | Engine | Key p99 after the fix | Cost/month (illustrative) |
|---|---|---|---|---|---|---|---|
| 1 | 3,200 | 42 RPS | 7 | polling | v1 → v2 | matcher 40 µs; ack 6 ms | $2,400 (illustrative) |
| 2 | 180,000 | 5,000 RPS | 400 (2,700 at the open) | 290K → 220K msgs/s | v2 | screen 38 ms | $38,000 (illustrative) |
| 3 | 1.05M | 47,000 | 38,000 | 2.1M msgs/s | v3 | engine 92 µs | $210,000 (illustrative) |
| 4 | 10.4M | 310,000 | 182,000 | 9.9M msgs/s | v4 | engine 140 µs (LDOO core) | $1.6M (illustrative) |
| 5 | 104M | 3.4M | 1.15M | 136M edge + 2.4M per feed | v5 | engine 128 µs with quorum | $9.8M (illustrative) |

**2. Growth multiples, Chapter 1 to Chapter 5.**

- Accounts: 104,000,000 ÷ 3,200 = **32,500 times**.
- Order messages: 1,150,000 ÷ 7 = 164,286, about **164,000 times**.
- Peak API: 3,400,000 ÷ 42 = about **81,000 times**.
- Cost: 9,800,000 ÷ 2,400 = 4,083, about **4,100 times** (illustrative). Cost grew 40 times slower than order flow.

**3. Cost per account per month (illustrative).**

- C1: $2,400 ÷ 3,200 = **$0.75** (illustrative).
- C2: $38,000 ÷ 180,000 = **$0.21** (illustrative).
- C3: $210,000 ÷ 1,050,000 = **$0.20** (illustrative).
- C4: $1,600,000 ÷ 10,400,000 = **$0.154, about $0.15** (illustrative).
- C5: $9,800,000 ÷ 104,000,000 = **$0.094** (illustrative).

**4. Game-day blast radius.**

- Time on the wrong config: 03:00:00.640 → 03:03:10 = **3 min 9.4 s, about 3 min 10 s** (190 s).
- G3 messages in that window: 6,800 × 190 = **1,292,000**, about 1.29M. LDOO's share: 5,100 ÷ 6,800 = **75%**.
- At a 9% fill ratio, G3 produced about 1.29M × 0.09 ≈ **116,000 trades**. Only 312 were outside ±5%, because LDOO stayed inside ±5% of its reference for most of the window; it moved past 5% only from 03:00:52, after a liquidation burst.
- LDOO's trades: 116,280 × 0.75 ≈ **87,210** prints, matching the band audit. Outside the published band: 312 ÷ 87,210 = **0.36%**.

**5. RTO budget.**

- Election 640 ms + gateway reconnect 200 ms + market-maker snapshot load 300 ms = **1,140 ms** for order entry on a correct book, against the 2 s target.
- Full gap recovery took 2.1 s because `tvara-snap` publishes every second and some firms waited one extra cycle: still well inside the 10 s abort condition.
- Re-run: **0.7 s** RTO.

**6. Dark time.** LDOO halted 03:03 → resumed 03:44 = **41 minutes**.

**7. Simulation scale (scenario figures).** 256 cores, each simulating a cluster at about 200 times real time, is about 51,200 simulated cluster-seconds per second, roughly **14 simulated hours every real second**.

## In plain English

Picture a temple's prasad kitchen. The recipe for the sweet is kept in a register by the door, and every change is written there: "Month 7: less sugar, finer semolina." Any cook who takes over the kitchen reads the register and makes it exactly as written, which is how the prasad tastes the same whichever cook is on duty.

One night the head cook, rushed, cut the sugar from memory and told the priest, who announced the new recipe to the devotees. He never wrote it in the register. Five weeks later, during a planned changeover with the temple trustee watching, a substitute cook took over, read the register faithfully, and made it the old, sweeter way. The changeover was smooth. The prasad was wrong. The trustee frowned.

The fix isn't a better substitute cook. It's a rule: a recipe change exists only when it's in the register, and the head cook checks the register against what he's actually making every hour.

Where the analogy breaks: a cook can taste the difference. An engine can't "taste" its config; it applies whatever it holds, perfectly, which is why the check has to be a hash compared with the log, not a person's judgement.

## Edge cases and exceptions

- **The single door doesn't make a config right.** A sequenced `CONFIG` with a wrong band replays faithfully and wrongly. Approval and invariant checks against the published rules still matter.
- **The config hash check runs every 1M inputs.** On a quiet group that could be minutes. Leaders also check at term start, so a divergent replica can't be elected, but a running leader can hold divergent state until the next check.
- **Chaos in production needs a fast, reliable abort.** If the halt itself depended on the system under test, the game day would be gambling. Tvara's halt goes through `tvara-guard` into the log and was tested on a test symbol at 02:55.
- **An empty allowlist is a policy, not a fact.** The CI rule finds new writes in known repos. Scripts on laptops, vendor tools and database consoles need access controls, not just code review.
- **Simulation finds what its fault model includes.** Direct state writes weren't in the model until Lonavala. The model must grow after every incident.
- **DC2 is still asynchronous.** A site loss can lose up to about 20 ms of acknowledged orders; the game day tested a replica, not a building.
- **Busting trades is itself a command now,** which means a wrong `BUST` replays too. Busts need the same two-person approval as config.

## How to use this in an interview

"Design a stock or crypto exchange" is a classic 45-minute question. This season is the long answer; here is the short one, timed. [The time-boxed framework](#sd-interview-framework/h-the-time-boxed-framework) has the general shape.

| Minutes | Step | What to cover |
|---|---|---|
| 0–4 | Requirements | Order types (limit, market, cancel, replace), price-time priority, the zero-slippage promise (never worse than the limit; never a stale book), market-data levels, 24/7 or sessions, fairness and audit |
| 4–10 | Estimates | Accounts → DAU → order messages/s (cancel-heavy), market-data msgs/s, hottest book msgs/s × µs/msg, egress, journal bytes a day |
| 10–13 | API | New, cancel, replace with client order IDs; acks, fills, cancel rejects; market-data subscribe with sequence numbers and snapshots |
| 13–23 | Core | Gateway → risk → sequencer and journal → one-thread-per-book matcher → outputs. Why not a database, why not threads |
| 23–30 | Market data | Snapshot plus delta plus seq plus gap recovery; multicast inside, edge fan-out with conflation outside; slow consumers |
| 30–35 | Risk and post-trade | In-memory reservations; Kafka downstream; available to trade versus available to withdraw |
| 35–42 | Availability | Replicated log, terms, quorum, fencing; honest DR; upgrades by replay |
| 42–45 | Wrap-up | Hot symbols, protections (bands, halts, kill switches), and what you'd test on a game day |

**Things to say:**

1. "The engine has exactly one input, a sequenced log, and everything that changes state, including config and busts, is a command in it."
2. "Replay proves consistency; invariant checkers prove correctness. I'd run both continuously."
3. "I'd test failover with pauses and slow disks, not just kills, and in production at a quiet hour with abort conditions once staging passes."
4. "My drift and divergence alarms would have owners and pages, because a dashboard nobody owns is a diary."

| Red flag | Strong answer |
|---|---|
| "Chaos in production is reckless, never do it" | "Staging proves the design; production proves the state. Quiet hour, small blast radius, abort conditions, an observer" |
| "Replay proves the engine is correct" | "Replay proves determinism. Correctness needs invariants against published rules, and the log must be the only input" |
| "Admin tools don't need to go through the main path" | "Any tool that changes state is a command in the log, or replay and failover will restore the wrong world" |

**Bar-raiser follow-up:** *"Your engine is deterministic and replicated by Raft. Name a way two replicas can still disagree, and how you'd catch it."*

**Answer:** Anything that changes one replica's state without going through the log: an admin write, a hand-edited file, a JVM flag that changes behaviour, a different build on one host (Knight's eighth server), or non-determinism inside the engine itself, such as reading the wall clock, iterating a hash map whose order varies, or reading a config file directly. Aeron's cluster guidance names exactly these traps and says to push config in as messages and use the cluster's timestamp. To catch it: hash the state and the outputs periodically and compare across replicas and against a fresh replay; refuse leadership on a mismatch; and run deterministic simulation with "direct state write" as an injected fault, so the detector is itself tested.

## Mini-challenges

> **Mini-challenge:** Work out Tvara's cost per account per month at the end of each chapter: $2,400 for 3,200 accounts, $38,000 for 180,000, $210,000 for 1.05M, $1.6M for 10.4M, and $9.8M for 104M (all illustrative). By what factor did cost per account fall from Chapter 1 to Chapter 5? Between which two chapters did it barely move, and why might that be?

<details><summary>Answer</summary>

C1 $0.75, C2 $0.211, C3 $0.20, C4 $0.154, C5 $0.094 per account per month (all illustrative). The fall from C1 to C5 is 0.75 ÷ 0.094 ≈ **8.0 times**.

It barely moved from C2 ($0.21) to C3 ($0.20) (illustrative). That's the chapter where Tvara paid for a new engine generation and a much bigger team (18 to 46 engineers) while accounts grew six-fold; fixed investment ate most of the economies of scale. The big falls come when the architecture stops changing shape and volume rides on it: C4 and C5. Note too that cost per account isn't cost per order: order flow grew 164,000 times while cost grew about 4,100 times (illustrative), so cost per order message fell about 40 times further.

</details>

> **Mini-challenge:** During the 3 minutes 10 seconds the wrong config was live, G3 handled 6,800 order messages a second. If 9% of messages produce a trade, about how many trades did G3 produce, and why were only 312 outside the band? If the same drift had hit BTC-USD's group at 240,000 msgs/s, with the same 9% fill ratio and the same 0.36% of prints outside the band, how many trades would have been busted?

<details><summary>Answer</summary>

G3: 6,800 × 190 s = 1,292,000 messages, × 0.09 ≈ **116,000 trades**. Only 312 were outside ±5% because the band only bites when the price moves more than 5% from the reference. LDOO stayed inside that for most of the window and crossed it only after 03:00:52, during a liquidation burst; 312 of LDOO's roughly 87,210 prints is 0.36%.

BTC-USD's group: 240,000 × 190 = 45.6M messages, × 0.09 ≈ 4.10M trades, × 0.0036 ≈ **14,800 busted trades**, about 47 times the game day's 312. That's why the game day picked G3 at 03:00: the blast radius of an unknown fault scales with the traffic you expose to it.

</details>

> **Mini-challenge:** The RTO target is 2 seconds. On game day the election took 640 ms, gateways reconnected in 200 ms, and a colocated market maker needs 300 ms to load a snapshot. What's the RTO for order entry on a correct book, and the headroom? If the election timeout range were raised from 400–800 ms to 1,000–2,000 ms to avoid false elections, what's the worst case?

<details><summary>Answer</summary>

640 + 200 + 300 = **1,140 ms**, leaving 2,000 − 1,140 = **860 ms** of headroom. (Full gap recovery took 2.1 s because snapshots publish every second and some firms waited an extra cycle; that's measured against the separate 10 s abort condition.)

With a 1,000–2,000 ms timeout, the worst-case election alone is about 2,000 ms plus voting, so worst case ≈ 2,000 + 200 + 300 = **2,500 ms**, which breaks the target. Longer timeouts trade availability for fewer false elections; safety doesn't change either way, because safety comes from terms and quorum. So the timeout is tuned for RTO, not for correctness.

</details>

## Check your understanding

1. **What does replay prove, and what doesn't it prove?**

<details><summary>Answer</summary>

Replay proves determinism: the same log produces byte-identical outputs, so the history can be reproduced and audited. It doesn't prove the log is complete (the hot-config change never entered it) or that the rules were right (a wrong `CONFIG` replays faithfully). Correctness needs invariant checkers against published rules, and completeness needs the single door.

</details>

2. **Name the four abort conditions from Tvara's game day.**

<details><summary>Answer</summary>

Any trade outside the published band; any duplicate trade ID; RTO above 5 seconds; and colocated market-maker gap recovery above 10 seconds. They were agreed with the market-supervision officer in advance and taped to the wall. The first one fired, though the automated check missed it because it read the band from the leader instead of the published notice.

</details>

3. **What happens under the Phase B design if someone writes a config value directly into a follower's memory?**

<details><summary>Answer</summary>

Within the next 1M inputs, the follower's periodic check finds its in-memory config hash differs from the hash the log implies. It pages, refuses to stand for election and steps down if it is leader. Since direct writes now need code that fails CI, this should be impossible, but the check catches the case where "impossible" is wrong.

</details>

4. **What happens if the game-day halt itself has to queue behind a backlog, as the Laddoo halt did?**

<details><summary>Answer</summary>

The abort would land late, and the blast radius would keep growing while it waited. That's why the pre-check at 02:55 tested the halt on a test symbol and measured its latency, and why the game day ran at 03:00 when queues were nearly empty. On game day the halt applied in the same millisecond it was sequenced. An abort you can't land quickly isn't an abort condition.

</details>

5. **A colleague proposes keeping the JMX tool but logging every call loudly. Would you accept it? Why?**

<details><summary>Answer</summary>

No. Logging tells you a bypass happened; it doesn't put the change in the replicated log, so failover and replay still restore the wrong state. The 11 warnings in Chapter 4 and the 12-day DRIFT row show that loud logs get ignored. Make the sequenced command as fast as the tool, and delete the tool.

</details>

6. **Before a new engine version goes to production, would you rely on integration tests or deterministic simulation? Why?**

<details><summary>Answer</summary>

Both, for different jobs. Integration tests check known behaviour cheaply and are easy to read. Simulation explores fault interleavings nobody wrote down, such as stalls, pauses, partitions and direct writes, reproducibly from a seed, and checks invariants after every step. Every serious incident this season was an unwritten interleaving, so for the engine and failover, simulation is the one you can't skip.

</details>

7. **Quick calculation: by what factor did order messages per second grow from Chapter 1 to Chapter 5, and by what factor did monthly cost grow?**

<details><summary>Answer</summary>

Order messages: 1,150,000 ÷ 7 ≈ **164,000 times**. Cost: $9.8M ÷ $2,400 ≈ **4,100 times** (illustrative). Cost grew about 40 times more slowly than order flow, because the sequencer and single-writer design make each extra message cost microseconds of one core, not database round trips.

</details>

8. **Quick calculation: G3 ran 6,800 order messages a second for 190 seconds on the wrong config. How many messages is that, and what share came from LDOO?**

<details><summary>Answer</summary>

6,800 × 190 = **1,292,000 messages**, about 1.29M. LDOO was 5,100 of the 6,800 per second, so 5,100 ÷ 6,800 = **75%**, about 969,000 messages. The other 30 symbols in G3 ran on correct config throughout; only LDOO's settings had diverged.

</details>

## Key takeaways

- **The journal is the truth only if it's the only door.** Anything that changes state outside the log will be undone by the next failover or replay.
- **Replay proves consistency; invariants prove correctness.** Run both continuously, and check against what the market was told.
- **Drift alarms need owners and pages.** A red row nobody owns is a diary, not a monitor.
- **Test failover with the failures you actually get:** pauses, stalls and divergent state, not just kills. Then do it in production, carefully.
- **Emergency tools must be the normal path, made fast.** Otherwise the emergency path becomes the second system.
- **Blameless means fixing the door, not the person who walked through it.** The engineer, the approver and the author all acted reasonably; the system allowed the bypass.
- **The season in one sentence:** one sequencer, one writer per book, every state change a sequenced input, and terms that fence stale leaders.

## What next?

- **Next:** [Season 5, Chapter 1](#sc-s5-c1). Kosh's first day: a core-banking ledger where a balance is a mutable column, a transfer is two updates, and a retry sends money twice.
- **Deep dive:**
  - [GameDays](#sre-postmortems-chaos/h-gamedays)
  - [Steady state, hypothesis, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions)
  - [Chaos engineering and failover performance](#perf-m04/h-chaos-engineering-and-failover-performance-q175-q182)
  - [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days)
- **Challenge the team:**
  - List every way state in your most important system can change. How many of them go through the path your failover and replay rely on?
  - Which of your dashboards shows a red row today that nobody owns, and what will it look like on the night it matters?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- Martin Fowler, "The LMAX Architecture" (event-sourced in-memory state, nightly snapshots, restart by replay): https://martinfowler.com/articles/lmax.html
- Aeron Cluster tutorial (deterministic logic; config pushed in as messages; cluster timestamps): https://github.com/real-logic/aeron/wiki/Cluster-Tutorial
- Martin Kleppmann, "How to do distributed locking" (fencing tokens, process pauses): https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html
- Ongaro and Ousterhout, Raft paper (terms, stale leaders, majorities): https://raft.github.io/raft.pdf
- TigerBeetle, safety (simulation testing under network, storage and process faults): https://docs.tigerbeetle.com/concepts/safety/
- SEC, order in the Knight Capital matter (2013): https://www.sec.gov/litigation/admin/2013/34-70694.pdf
- SEC press release on Knight Capital (2013): https://www.sec.gov/newsroom/press-releases/2013-222
- Data Center Knowledge, the Tokyo Stock Exchange outage of October 2020: https://www.datacenterknowledge.com/uptime/how-one-piece-of-hardware-took-down-a-6-trillion-stock-market
- Fortune, NYSE explains its July 2015 outage: https://fortune.com/2015/07/09/nyse-explains-why-it-went-down-wednesday/
