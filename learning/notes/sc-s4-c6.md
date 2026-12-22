---
title: Tvara Exchange · Ch 6 · The replay
track: The Scale Chronicles
date: 2026-12-15
summary: At a team meeting in Lonavala, Tvara reviews four years of incidents. Then it runs a live failure test for the regulator. The takeover works perfectly in 640 ms, but it brings back last month's settings. The season ends with the full exchange design, twelve principles and a 45-minute interview plan.
---

A regulator wants to see Tvara switch to its standby on the live system. You'll learn what must be true for a takeover to bring back the right data.

## Learning objectives

After reading this page, you'll be able to:

- Plan a failure test on a live system with stop rules and an observer.
- Explain why the log must be the only way to change data.
- Find every route that goes around the sequencer.
- Check results against what customers were told.
- Present the full exchange design in an interview.

## In short

Here's the whole chapter in brief. A **failover** is when a standby takes over from the leader.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

For four years Tvara has been answering one question: **who decides the order?** The problems came from threads, then a queue with no limit, then memory clean-up. Then they came from a gateway, then two engines at once. Each time the answer became the same:

- one sequencer (the part that gives every input a number);
- one writer for each book;
- every change goes in as a numbered input.

Now the regulator (the government body that checks exchanges) wants proof: a live failover (takeover by the standby) on the real system, at 03:00 on a Sunday, with an officer watching.

- The failover is perfect: a new leader in 640 ms, nothing lost, no duplicates.
- But the new leader runs LDOO with a ±10% price band and a very small price step.
- The market had been told the band was ±5%.
- Five weeks earlier, an emergency admin tool from the Laddoo night had changed only the old leader's memory. It never wrote to the log.
- Replay brought back exactly what the log said, and the log did not know about the change.
- In 3 minutes 10 seconds, 312 trades happen outside the published band.

The fix is a "single door": nothing changes the engine's data except a command through the sequencer. Then the team draws the whole design, the principles and the interview plan on one whiteboard.

| Scale card | |
|---|---|
| Users | 104M accounts, 21M daily active, 6.2M at the same time at peak |
| Peak RPS | 3.4M API requests a second, 1.15M of them order messages; 41,000 order msgs/s at 03:00 on game day |
| Data | about 2.9 TB of journal a day per replica (copy) |
| Latency target | engine p99 under 150 µs; game-day RTO under 2 s |
| Monthly cost | about $9.8M (illustrative) |

> **Related tracks:** [GameDays](#sre-postmortems-chaos/h-gamedays) covers how to run one. [Contributing factors, not a root cause](#sre-postmortems-chaos/h-contributing-factors-not-a-root-cause) explains the review style used here (many causes, not one). [Determinism: why one thread beats many](#fin-matching-engine/h-determinism-why-one-thread-beats-many) is the base for every chapter of this season.

## Words you need

| Word | Simple meaning |
|---|---|
| Game day | A planned test where you break something on purpose |
| Chaos test | Another name for breaking things on purpose to see what happens |
| Failover | The standby takes over from the leader |
| Replica | A copy of the data and the program |
| Journal / log | The saved list of every input, in order |
| Replay | Run the saved inputs again to get the same result |
| Config | Settings, such as price limits |
| Drift | Copies that should match but are different |
| Price band | The highest and lowest price allowed at a given moment |
| Tick | The smallest price step allowed |
| Abort condition | A rule that says "stop the test now" |
| Blast radius | How much can be harmed if something goes wrong |
| Hash | A short fingerprint of data. Different data gives a different fingerprint. |
| Determinism | The same inputs always give the same result |
| Bust a trade | Cancel a trade after it happened |

## Previously on Tvara

Here's what was left open at the end of Chapter 5.

Chapter 5 ended with two things on the table.

**First:** Naveen's new config version panel showed one red row. It was shard group G3, LDOO's group. The leader ran config **v212**. The standby and witness ran **v211**. They had been different for twelve days. The ticket moved between the engine team and operations until nobody owned it.

**Second:** a letter from the regulator. Before Tvara Global may offer shares outside India, it must run a **chaos game day on the live system with a live failover**. The market supervision officer will watch it.

Shankar booked a resort in Lonavala for a team meeting away from the office. Nobody mentioned the DRIFT row.

## 1 · The scene and the scale numbers

The team meets at a rainy hill resort before the big test.

**Year 4, Month 8. Friday, 10:00. A resort in Lonavala.**

It is raining the way it only rains in the Western Ghats hills during the monsoon. The meeting room smells of wet umbrellas and vada pav. A sales team used the whiteboard last, and it will not fully clean. A faint "Q3 PIPELINE!!" shows through everything written on it all weekend.

Sahana takes the cap off a marker and writes one line across the top: **Who decided the order?** Under it she writes five chapter names from the team's own history. Then she gives the marker to Kumud.

Kumud has brought the Why Book, volume two. Volume one, 410 pages, is in her bag "for reference". Out of habit, Hari checks the page count of volume two: 3.

By 11:00, the board is full.

| Night | Who decided | What broke | What decides now |
|---|---|---|---|
| The Double Fill (KESARAGRO) | Eight threads competing for database rows | 23 double fills, 11,400 extra shares, ₹2.17 lakh to buy them | One sequencer per shard, one thread per book |
| The Slow Reader | One customer's queue with no limit | Gateways ran out of memory; one connection held 1.62 GB | Queues with limits, combined updates, snapshots with sequence numbers |
| Stop the World (CHAKRAEV) | Java's memory clean-up (garbage collector) | 2.9 s full pause; trades at prices that screens did not show | A queue that creates no garbage, risk checks in memory, short-pause clean-up |
| The Hot Core (LDOO) | The gateway's saved copy | 4,870 "cancelled" orders were filled | Only the engine announces results; placement by cost |
| Two Kings (BTC-USD) | Two engines at once | 9,640 trades cancelled | Terms, majority, fencing |

"Six," Kumud says. "There's room for a sixth row."

"There's always room for a sixth row," Hari says.

**The exchange at the time of this meeting** (Chapter 5's size; Match v5 everywhere):

| Metric | Value |
|---|---|
| Accounts | **104M**; DAU (daily active users) 21M; most at the same time 6.2M |
| Peak API | **3.4M RPS** = order messages 1.15M + REST reads 1.6M + session and control 0.65M |
| Read/write | REST 1.6M : orders 1.15M, about 1.4 : 1; if market data counts as reads, about 120 : 1 |
| Market data | 2.4M msgs/s per multicast feed (A and B), about 768 Mbit/s each; 136M msgs/s at the edge (towards users), about 98 Gbit/s |
| Message sizes | journal record 128 B; TBX order 64 B; multicast message about 40 B; edge message 90 B |
| Data | about 2.9 TB/day of journal per replica; snapshots every 10 minutes; archive in cloud file storage |
| Engine | Match v5: 96 shards in 32 Raft groups (leader, hot standby, witness), Java (JDK) with the ZGC memory clean-up (`-XX:+UseZGC`; its generational mode is the only mode as of JDK 24) |
| Latency | engine p50 20 µs, p95 70 µs, p99 128 µs with majority commit (target < 150 µs); colocated wire-to-wire p99 210 µs (target < 250 µs) |
| Availability | 99.99%; RTO (recovery time) < 2 s; RPO (data lost) 0 for confirmed orders in DC1; up to 20 ms if a whole site is lost and DC2 takes over |
| Team | 420 engineers |
| Monthly cost | **$9.8M (illustrative)** |

**The game day** runs on Sunday at 03:00 IST. This is the quietest hour of Tvara's 24x7 week. The market supervision officer is on the call.

| Game-day item | Value |
|---|---|
| Real traffic at 03:00 | 41,000 order msgs/s across the exchange; G3 (LDOO + 30 symbols) **6,800/s**, of which LDOO **5,100/s** |
| Fault | `kill -9` (force stop) on G3's leader, copy r1 |
| Hypothesis (what we expect) | RTO < 2 s, RPO 0, 0 duplicate fills, market-making firms in the building recover missed data cleanly |
| Abort conditions | any trade outside the published band; any duplicate trade ID; RTO > 5 s; market-maker recovery of missed data > 10 s |
| Blast radius | one shard group of 32; 31 symbols; the quietest hour |

**The business goal.** If Tvara passes, Tvara Global can offer shares in three more regions. If it fails in front of the officer, the expansion waits at least three months, maybe a year.

## 2 · The architecture before it breaks

This is the design that the live test will exercise.

Match v5 is the Chapter 5 design:

- a Raft group (copies that agree by majority) for each shard group;
- a term (leader number) on everything;
- settings sent as sequenced `CONFIG` inputs.

The diagram in the design document did not show one thing: the dotted line that Kumud added on Saturday afternoon.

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

This is how a settings change should work:

1. An operations engineer writes a config change (for LDOO: band, tick, collar) and Nirmala approves it in the change tool.
2. The operations screen sends it as a `CONFIG` command to the group's leader. The leader adds it to the log. When a majority has it, it is committed.
3. Every copy applies the committed `CONFIG` at the same `seq` number. A replay applies it at the same place. The public market notice list is updated with the config version.

This is how it really worked once, five weeks before game day:

1. In Year 4, Month 7, news made LDOO's price jump. The bands had to be made tighter at once.
2. An operations engineer had Nirmala's approval for the **content**. The engineer used `AdminOps.applyConfig(symbol, version)` on G3's leader. It is the `setBand` command from Chapter 4. In Year 4 it was extended to load a whole versioned config file, because it was faster than the operations screen.
3. The leader's memory now said v212. The log still said v211. The engineer updated the market notice list to v212, because as far as anyone could see, v212 was in use.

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

The panel that Naveen built in Chapter 5 saw the result: a leader at v212 and followers at v211. It showed this as DRIFT. It could not say why, and nobody owned the question.

> **Aha!** A copied log promises that every copy that replays it ends in the same state. It promises nothing about data that the log never saw. "The journal is the truth" is true only if the journal is the **only** way in.

## 3 · The mistake and the war room

The test runs at 03:00 on a Sunday. Watch what an earlier emergency tool left behind.

### The mistake

The live settings command was created at 21:45 on the Laddoo night. Hari and an operations engineer wrote it in 15 minutes, and it saved that night. Two weeks later, a proper sequenced `CONFIG` command replaced it.

The ticket to delete the old command was changed to "won't do: keep as emergency lever". A tool that had saved the night felt like insurance.

Five weeks before game day, someone used it again. By every written rule, this was correct:

- the approval was real;
- the config version was real;
- the change worked on the leader;
- the panel showed it, and the market notice said so.

Nobody had written a rule that said "the engine has exactly one input". Nobody owned "routes that go around the sequencer".

Tvara knew the principle. It is on the first page of [the matching-engine track](#fin-matching-engine): settings must be a sequenced input, or replay cannot repeat the day. Tvara kept one route that broke this rule, and the system allowed it. The DRIFT row was the warning. The game day was the test that would show it.

> **War story:** Knight Capital, a US trading firm, August 2012. A technician did not copy new code to one of eight servers. The eighth server still had old, unused code. The new release reused the setting that used to switch on that old code. In about 45 minutes Knight made more than 4 million trades in 154 stocks and lost more than 460 million US dollars. A system that is only partly updated is a second, different system. So is a leader whose memory is different from its log.

### Live incident timeline

| Time | Event |
|---|---|
| Fri 10:00 | The team meeting opens. Sahana writes "Who decided the order?" above five chapter names; the board is full in an hour. |
| Sat 16:00 | Nirmala and the market supervision officer approve the game day plan. The stop rules are printed and taped to the wall. |
| Sun 02:55:00 | Checks before the test are all green: all 32 groups healthy, commit times normal, the kill switch (emergency stop) tested on a test symbol. Shankar puts the brass bell on the table, "for later". |
| 03:00:00.000 | Naveen runs `kill -9` on G3's leader, copy r1 (term 77). |
| 03:00:00.640 | r2 is elected leader, **term 78**. Gateways and colocated market makers follow. The board is green. People on the call clap. |
| 03:00:02.700 | Colocated market makers finish getting missed data from `tvara-snap`: 2.1 s after the election. |
| 03:00:52 | First LDOO trade outside ±5%, at +6.1% from the reference price. The automatic stop check says nothing. |
| 03:01:30 | Bhavesh's price program rejects trade prices smaller than the tick (₹18.4137 on a ₹0.01 tick). Dhara removes its LDOO prices. |
| 03:02:40 | **Alert:** `ConfigEpochMismatch G3 LDOO expected v212 got v211`. The drift alarm, at last, calls someone. |
| 03:02:55 | **CEO interruption.** Shankar, awake on the call in pyjamas: "Why is the officer frowning?" |
| 03:03:10 | A stop rule is declared broken. `tvara-guard` halts LDOO. r2 ran v211 for 3 min 10 s. |
| 03:20:00 | 312 trades are cancelled; customers are told; the officer writes it down. |
| 03:44:10 | v212 is applied as a sequenced `CONFIG` on G3; LDOO restarts. It was closed for 41 minutes. |
| 05:30:00 | Root cause confirmed: the live settings route. The command was deleted the same morning. |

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

The brass bell sat on the table, not rung, next to a plate of biscuits that nobody touched.

## 4 · Live debugging

The team first checks that the takeover did its job. Then they look for what differs.

The game day had a plan only for success. For this problem, Naveen, Hari and Kumud worked from the Lonavala meeting room until 05:30, in this order.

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

Every expected result happened. Chapter 5's fix worked exactly as designed.

### Step 2 · The band audit

After each trade, `tvara-guard` checks the price against the **published** band in the market notice list.

```plaintext
BAND AUDIT · LDOO-INR · 03:00:00 to 03:03:10   published: v212 band ±5% tick ₹0.01
  prints:                     87,210
  outside ±5% of reference:   312     worst +8.7%   first at 03:00:52 (+6.1%)
  orders at sub-tick prices:  4,410   accepted by the engine
  inside ±10% (v211 band):    87,210  <- the engine's own check saw nothing wrong
```

The engine had applied a band perfectly. It was the wrong band.

### Step 3 · Config epoch per replica

(Config epoch is the version number of the settings.)

```bash
$ tvctl engine config --group G3 --symbol LDOO-INR --replicas all
replica  role        term  cfg     cfg_hash      source
g3-r1    (dead)      77    v212    9a41...7c02   memory (last report 02:59:59)
g3-r2    leader      78    v211    51e0...b3d9   log seq 61,220,418,007
g3-r3    witness     78    v211    51e0...b3d9   log seq 61,220,418,007
```

The two copies still running agreed with each other and with the log. Only the stopped copy had ever had v212.

> **Wait, why this?** *"Why not just forbid config changes during trading hours? Then nobody would reach for a hot tool at night."* — Kumud
>
> **Reasoning and trade-offs:**
> - **Crypto has no trading hours.** Tvara 24x7 never closes. The LDOO change five weeks ago was a real emergency: a news event needed a tighter band at once.
> - **Emergencies need changes.** If the door is locked at 3 a.m., someone builds a window. That is exactly how `AdminOps` was created on the Laddoo night.
> - **The answer is one door, not a locked door.** If a sequenced `CONFIG` command is as fast as the JMX tool (a few seconds from start to end), there is no reason to go around it.
> - **When another choice is better:** share markets that close each day can do most settings changes at night, and freeze changes during trading hours. During the day they keep only halts and kill switches.

### Step 4 · Search the journal, then the audit log

(The audit log records who did what and when.)

```bash
$ tvreplay grep --group G3 --type CONFIG --symbol LDOO-INR --since "-90d"
seq 48,107,552,190  CONFIG LDOO-INR v211  (band 1000 bps, tick 1 minor unit = ₹0.0001)
# no other CONFIG for LDOO-INR in 90 days

$ tvaudit search --op AdminOps.applyConfig --since "-90d"
Y4-M7    g3-r1  AdminOps.applyConfig("LDOO-INR", 212)  user=ops.oncall  change=CHG-88214 (approved)
```

v212 never entered the log. It was in one copy's memory, in an approved change ticket, and in the market notice list. Two of those three are only paperwork.

### Step 5 · Every path to state

If one door was open, were there others? Kumud and Hari searched the code for anything that changes the engine's data, or the saved views of it, without going through the sequencer.

```bash
$ rg -n --type java '@ManagedOperation|@PutMapping|@PostMapping' services/tvara-match services/tvara-seq
services/tvara-match/src/main/java/tvara/match/AdminOps.java:31   applyConfig   <- writes memory
services/tvara-match/src/main/java/tvara/match/AdminOps.java:58   dumpBook      (read only)
$ rg -n 'UPDATE fills|DELETE FROM fills|UPDATE trades' scripts/ tools/
scripts/ops/bust_trades.py:44   UPDATE fills SET status='BUSTED' ...   (C1-era, writes PostgreSQL directly)
```

They found two routes:

1. The live settings command (JMX), which changed the engine.
2. An old hand-run script for cancelling trades, from the Double Fill days. It wrote straight into the PostgreSQL saved views. It did not harm the engine. But cancelled trades never appeared in the journal, so Kafka consumers and replay did not agree with the database. It had been run 19 times in four years.

### Red herring: "the new leader replayed the log wrong"

A red herring is a clue that leads the wrong way. The first idea on the call, at 03:05, was a bug in Match v5's log replay: r2 must have missed an entry. It was a natural guess, because replay was the new thing.

```bash
$ tvreplay run --group G3 --from-snapshot latest --to-seq 61,233,904,551 --engine match-v5.0.3 --fresh
replayed 13,486,544 inputs in 41.2 s
output hash (fresh):   e7c3...19aa
output hash (r2 live): e7c3...19aa    MATCH, byte-identical
```

A fresh engine given the same log made outputs exactly the same as r2, byte for byte. Replay was perfect. The input was not complete. "Replay proves consistency," Hari said. "It can't prove the log contains what you think it contains."

### The root cause

**The leader that was stopped had settings that the log did not have, because an admin command changed its memory directly.** Failover worked. It brought back the state that the log described, and the log described v211.

| 312 out-of-band trades and 4,410 sub-tick orders | Share |
|---|---|
| Leader r2 running LDOO config v211 while the market had been told v212 | 100% |
| Election, copying or replay | 0% |
| Server clocks showing different times | 0% ("It's never the clocks," Naveen said, before anyone asked) |

Contributing factors, in the no-blame style that the team now uses:

| Factor | Why it mattered |
|---|---|
| A route to the engine's data that skipped the log | The only way v212 could exist on just one copy |
| The drift panel had no owner and did not call anyone | It was red for twelve days before anyone looked, then for three more weeks |
| The automatic stop check read the leader's band | It checked the engine against itself, not against what the market was told |
| The market notice was updated by hand | Paperwork said v212; the log said v211 |
| No list of all routes that change data | The old trade-cancel script from Chapter 1 days was a second door that nobody remembered |

## 5 · The two-phase fix

Phase A halts trading in one item. Phase B leaves a single door for every change.

> [!IMPORTANT]
> The log is only the truth if it's the only way in. Changes made outside it are lost on replay.

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 03:03 | Halt LDOO using `tvara-guard` | LDOO customers cannot trade for 41 minutes |
| 03:20 | Cancel 312 trades under the "clearly wrong trade" rule; tell customers and the officer | Lost trust; a note in the regulator's file |
| 03:44 | Apply v212 again as a sequenced `CONFIG` input on G3 (its number is recorded); restart LDOO | None |
| 05:30 | Delete the live settings command; delete the old trade-cancel script | Operations lose a fast tool until the sequenced ones are as fast |
| +14 days | Run the game day again with the officer | Passes: 0 trades outside the band, RTO 0.7 s |

```bash
$ tvctl config submit --group G3 --symbol LDOO-INR --version 212 --change CHG-88214 --reason GD-03
CONFIG LDOO-INR v212 committed at seq 61,233,904,602 (term 78, 2/3 replicas)
replicas: r2 v212  r3 v212  (r1 rebuilt from snapshot + log: v212)
$ git rm services/tvara-match/src/main/java/tvara/match/AdminOps.java scripts/ops/bust_trades.py
```

At 09:30, after three hours of sleep, Shankar picked up the brass bell and rang it, once and loudly, for the deleted command. It was the first time it had rung in a room where something had just gone wrong.

### Phase B · The permanent fix

**Design goals:**

1. The engine has exactly one input: the sequenced log.
2. A copy whose data differs from what the log says cannot lead.
3. Every output says which settings produced it.
4. All routes that change data are listed and checked, not just remembered.
5. The engine and its failover are tested against faults that nobody thought of writing down.

**1. The single door.** Orders, cancels, settings, halts, kill switches, symbol moves and trade cancels are all sequenced commands. The emergency route is the normal route, made fast.

`tvctl config submit` commits in under 3 seconds, including the approval check. Trade cancels become `BUST` commands in the log, so Kafka consumers, PostgreSQL saved views and replay all see them.

```java
// tvara-seq: the only command types the engine accepts, all from the committed log
sealed interface Command permits NewOrder, Cancel, Replace,
        Config, Halt, Resume, KillSwitch, Move, Bust {}

record Config(int symbolId, int version, byte[] body, long changeId) implements Command {}
record Bust(long tradeId, int reasonCode, long changeId) implements Command {}
```

**2. Config epoch on every output, and a leader that checks itself.**

- Every output event carries the symbol's config version.
- Every 1M inputs, and at the start of every term, the engine makes a hash (short fingerprint) of the settings in its memory. It compares it with the hash that the log says it should have.
- If they differ, something wrote to memory directly. The copy refuses to lead, steps down and calls a person.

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

**3. Stop checks read what the market was told.** The game day stop monitor and `tvara-guard`'s live check compare trade prices with the market notice list. This list is now created **from** the log and not typed by hand.

**4. The drift alarm gets an owner and calls a person.** `ConfigEpochMismatch` calls the engine engineer on duty within 60 seconds. The first line of the runbook (the written steps) is "find the write that didn't go through the log".

**5. A "routes that change data" audit every three months.** There is a checklist and a rule in CI (the automatic build and test system). Any new code that writes engine memory, journals or saved views outside the command route fails the build, unless it is on a reviewed list of exceptions. That list is empty.

> **Wait, why this?** *"Why run chaos in production at all? We just showed the officer a failure."* — Nirmala
>
> **Reasoning and trade-offs:**
> - **The test system never had the forgotten route's data.** Staging (the test copy) was rebuilt from the log every night. So it never had a copy with settings the log did not know. Only the live system had the drift, and only the live system could show it.
> - **The possible harm was limited.** It was one group of 32, the quietest hour, stop rules taped to the wall, a halt that worked in milliseconds, and an observer who saw the stop work. Cancelling 312 trades is painful. Finding the same drift through a real hardware failure in a busy hour would have been far worse.
> - **The regulator asked for it, and was right.** If you have never tested a failover, you do not know that it works. In October 2020, the Tokyo Stock Exchange stopped for a full day after an automatic switch to a backup device also failed. That is the public reminder.
> - **When another choice is better:** before a design has passed in staging, or when you cannot make the stop fast and automatic. Then you do not run it on the live system yet.

**6. Deterministic simulation testing.** This means running the whole system in a pretend world that you fully control. The engine, the Raft log and the gateways run in a single-thread simulator.

The clock, network and disk are fake and start from a fixed random number (seed), so any run can be repeated exactly. The simulator creates:

- paused leaders and slow disks;
- lost and reordered messages;
- network splits;
- and, new after Lonavala, direct writes to data.

It checks the rules that must always be true after every step. TigerBeetle, a database company, describes the same method: a whole cluster runs real code under network, storage and process faults, much faster than real time, day and night. Tvara runs it on 256 cores all the time.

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

This is the master design: the whole of Tvara Exchange after four years, shown in three views.

**View 1 · Edge and access.** How 104M accounts and 41 colocated firms (with servers in the same building) reach one set of books.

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

**View 2 · The core in DC1.** One door into each shard group. Everything that changes data is a command in the log.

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

**View 3 · Data, post-trade, DR and proof.** Data is exact where money is decided. Later steps can catch up, are safe to repeat and can be replayed.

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

**The design in one table:**

| Layer | Components | Consistency and guarantees |
|---|---|---|
| Edge | Edge PoPs (local server sites) with WebSocket relays and combined updates (Chapter 2 protocol: sequence number per symbol, snapshots, heartbeats, price age); protection against flood attacks (DDoS) and a web firewall (WAF); access points in Singapore, Frankfurt, Virginia | Combined updates for people; access points forward and never match |
| Gateway | `tvara-gw`: REST, WebSocket, TBX; login; rate limits per account; limits on orders for each trade; kill switch checks; term fence; safe resend by gateway sequence number | Rejects at the door; never announces results in a book |
| Core | `tvara-risk`, `tvara-seq` with Raft per shard group, `tvara-match` (one thread per book, a queue that creates no garbage), `tvara-router`, `tvara-guard`, `tvara-md`, `tvara-retrans`, `tvara-snap` | Strong: committed on 2 of 3; one leader per term |
| Data | Journals (3 copies), snapshots, an archive that cannot be changed; PostgreSQL saved views; `tvara-ledger`, a double-entry store (every money move is written twice, once out and once in) | The journal is the truth; everything else is built from it |
| Async (runs later) | `tvara-bridge` → Kafka → `tvara-clearing`, `tvara-settle`, `tvara-ledger`, `tvara-wallet`, `tvara-notify`, `tvara-surveil` | Catches up later, safe to repeat using `trade_id` |
| Observability (watching the system) | Exact hardware timestamps at each step; time charts up to p99.9; replay hash checks every night and all the time; programs that check the rules; drift alarm with an owner; game days | Every rule that must be true is a running check, not a document |
| Multi-region | One book, one place (DC1); DC2 asynchronous, switched by hand with a new term | RPO 0 in DC1; up to 20 ms lost if a site is lost and DC2 takes over (a figure for this story) |

**The twelve principles the season taught.** Sahana wrote them on the board on Sunday afternoon, over the faint "Q3 PIPELINE!!", and Kumud copied them into volume two.

1. **Someone must decide the order:** a sequencer, never threads, locks or clocks.
2. **One writer per book.** Grow by splitting up books between shards, never by sharing one book.
3. **The journal is the truth; the book is a cache** (a copy that can be rebuilt).
4. **Every change is a sequenced input:** orders, cancels, settings, halts, kill switches, moves, trade cancels.
5. **Determinism makes replay possible.** Replay proves fairness, rebuilds data, moves symbols, does failover and does upgrades.
6. **Put a limit on every queue and buffer.** Decide before what happens when it is full.
7. **Combine updates that people read; never combine data that money depends on.**
8. **Every stream has sequence numbers, snapshots, heartbeats and a way to recover missed data.**
9. **Creating memory costs time.** Make the main path create no garbage, and measure p99.9.
10. **Be exact where money is decided** (engine, risk). Later consumers can catch up and must be safe to repeat.
11. **A busy book cannot be split.** Give it a core and make each message cheaper.
12. **Leadership needs terms, a majority and fencing.** A paused leader must never act, and only the owner of the book answers.

**Rehearsal results.** Fourteen days later, at 03:00 on a Sunday, with the same officer on the call, Naveen ran `kill -9` on G3's leader again.

- Failover took **0.7 s** (term 81 → 82).
- **RPO 0. 0 duplicate trade IDs. 0 trades outside** the published band.
- Market makers got their missed data in 1.9 s.
- Settings hashes matched on all three copies before and after.

Then, without warning anyone, he ran the second test the officer had asked for: a direct memory write on a follower in a test group. The follower's settings check failed within 1M inputs. It refused to stand for election, and the alarm called someone in 41 seconds. The officer's note said: *"Passed. Abort conditions credible."*

## 6 · Wait, why this? Rapid-fire questions

These questions cover emergency tools, replay and testing.

### Q1. Why delete a tool that saved us in Chapter 4?

*Asked by Shankar, who has good memories of the Laddoo night, except for the laddoos.*

**Reasoning and trade-offs:** It saved one night. Later it cost 312 trades, a regulator's note and three months of trust. Its job was to change the safety controls of a live book in seconds. A sequenced `CONFIG` command now does that just as fast, and it can be replayed.

Keeping the old door "for emergencies" means keeping a route that makes the log wrong. And emergencies are exactly when nobody checks which door they used. Speed was the only good thing about the old tool, and the new one is as fast.

**Another choice:** there is none here. A read-only emergency tool (print a book, show a queue) is fine. A tool that writes and skips the log never is.

### Q2. Why should I trust replay as proof of anything?

*Asked by Bhavesh, who lost money at 03:01 because the log was "right".*

**Reasoning and trade-offs:** Replay proves **consistency**: the same inputs make the same outputs, byte for byte, checked by hash. Alone, it does not prove that the inputs were complete or that the rules were right. Tonight it repeated a wrong setting faithfully. So Tvara uses it with three other things:

- rule checkers that test **correctness** (no order filled more than its size, no trade outside the published band, one leader per term);
- a published rule book that says what correct means;
- the single door, so the log is the complete input.

Replay, rule checks and one door together give proof that someone can check.

**Another choice:** trust the logs of an engine that is not deterministic. Those logs can say what happened but can never run it again.

### Q3. Why simulation testing instead of more integration tests?

*Asked by Hari, who had written most of the integration tests.*

**Reasoning and trade-offs:** Integration tests (tests of parts working together) check failures that someone thought of: `kill -9` the leader, cut a network link. Every serious incident this season came from a mix of events in an order nobody wrote down:

- a disk freeze that stopped heartbeats;
- a gateway cache that was wrong for ten seconds;
- settings that were only in one copy's memory.

A deterministic simulator tries millions of mixes of faults. A seed number lets you repeat any failure exactly. It checks the rules after every step. TigerBeetle's public description is the model: real code, a pretend world, faults at high speed, all the time.

The cost is a large effort at the start: the code must run the same way every time with a fake clock, network and disk. **Another choice is better** for small systems with few ways to fail, where tests written by hand can cover them.

### Q4. Would you build it the same way again?

*Asked by Sahana, of herself, on the last evening.*

**Reasoning and trade-offs:** Yes to the sequencer, the journal and terms. All of these were right, and each incident happened where they were missing or skipped.

No to three things:

- placing symbols by hash (place them by cost from day one);
- the fast cancel ack (only the owner answers);
- the live settings door (one door, always).

She would also add limits on queues on day one, before the first WebSocket. If you do not decide on a limit, you have decided to have none.

**Another choice is better** for a small internal trading book with a few trades a day. A database with conditional updates is enough. You build the sequencer when you promise fairness.

## 7 · The cliffhanger

The season closes over lunch in Mumbai.

**Two weeks later. A Wednesday, 13:30. A restaurant in Fort, Mumbai.**

The second game day passed. Tvara Global's application to offer shares went in with the officer's note attached. Kumud's Why Book volume two is on page 19. The last entry says: *"Who decides that the money arrived?"*

She wrote it because of a panel that Naveen put on the wall that morning. It is the first panel in four years that is not about the engine at all.

```plaintext
SETTLEMENT · INR payouts · last 30 days
  payout instructions/day:      4.1M     unsettled at cut-off: 4.1%
  partner bank API:             429s at 09:15 and 15:30 daily
  client-money reconciliation:  manual, 3 people, 2 days behind
```

Four per cent of payouts miss the daily cut-off time. The partner bank limits Tvara's requests when the market opens and closes, exactly when customers want their money. And checking that customer money matches the records, the thing that keeps Nirmala awake, is done by three people with spreadsheets, two days behind.

Across town, Shankar is having lunch with **Padma Chatterjee**. She is about to start **Kosh**, a core banking and worldwide payments ledger. She wants Tvara as her first big settlement customer.

She talks about double-entry journals, idempotency keys (keys that make repeats safe) and zero data loss. Shankar has spent four years learning what "one door" means, and he nods at all of it.

He calls Nirmala from the car. "She says her ledger never loses a rupee."

Nirmala has her red pen in her hand. She does not look up from the money-matching sheet. "Everyone says that on day one."

Season 5 goes back to Kosh's first day.

**→ Next season: [Season 5, Chapter 1](#sc-s5-c1)**

## The maths, step by step

This section works out the season's growth, the test's reach and the closed time.

This section works out every number in this chapter. The money figures belong to this story and are illustrative.

**1. The season in one table.**

| Ch | Accounts | Peak API | Order msgs/s | Market data out | Engine | Key p99 after the fix | Cost/month (illustrative) |
|---|---|---|---|---|---|---|---|
| 1 | 3,200 | 42 RPS | 7 | polling | v1 → v2 | matcher 40 µs; reply 6 ms | $2,400 (illustrative) |
| 2 | 180,000 | 5,000 RPS | 400 (2,700 at the open) | 290K → 220K msgs/s | v2 | screen 38 ms | $38,000 (illustrative) |
| 3 | 1.05M | 47,000 | 38,000 | 2.1M msgs/s | v3 | engine 92 µs | $210,000 (illustrative) |
| 4 | 10.4M | 310,000 | 182,000 | 9.9M msgs/s | v4 | engine 140 µs (LDOO core) | $1.6M (illustrative) |
| 5 | 104M | 3.4M | 1.15M | 136M edge + 2.4M per feed | v5 | engine 128 µs with majority commit | $9.8M (illustrative) |

**2. How much things grew, Chapter 1 to Chapter 5.**

- Accounts: 104,000,000 ÷ 3,200 = **32,500 times**.
- Order messages: 1,150,000 ÷ 7 = 164,286, about **164,000 times**.
- Peak API: 3,400,000 ÷ 42 = about **81,000 times**.
- Cost: 9,800,000 ÷ 2,400 = 4,083, about **4,100 times** (illustrative).
- Cost grew 40 times more slowly than the number of orders.

**3. Cost per account per month (illustrative).**

- C1: $2,400 ÷ 3,200 = **$0.75** (illustrative).
- C2: $38,000 ÷ 180,000 = **$0.21** (illustrative).
- C3: $210,000 ÷ 1,050,000 = **$0.20** (illustrative).
- C4: $1,600,000 ÷ 10,400,000 = **$0.154, about $0.15** (illustrative).
- C5: $9,800,000 ÷ 104,000,000 = **$0.094** (illustrative).

**4. Game-day blast radius.**

- Time with the wrong settings: 03:00:00.640 → 03:03:10 = **3 min 9.4 s, about 3 min 10 s** (190 s).
- G3 messages in that time: 6,800 × 190 = **1,292,000**, about 1.29M.
- LDOO's share: 5,100 ÷ 6,800 = **75%**.
- At a 9% fill ratio (share of messages that make a trade), G3 made about 1.29M × 0.09 ≈ **116,000 trades**.
- Only 312 were outside ±5%. LDOO stayed within ±5% of its reference price for most of the time. It went past 5% only from 03:00:52, after a burst of forced sales.
- LDOO's trades: 116,280 × 0.75 ≈ **87,210** trades, matching the band audit.
- Outside the published band: 312 ÷ 87,210 = **0.36%**.

**5. RTO budget.**

- Election 640 ms + gateway reconnect 200 ms + market maker loading a snapshot 300 ms = **1,140 ms** until orders can go to a correct book, against the 2 s target.
- Getting all missed data took 2.1 s, because `tvara-snap` publishes every second and some firms waited one more cycle. This is still well inside the 10 s stop rule.
- Second run: **0.7 s** RTO.

**6. Closed time.** LDOO halted at 03:03 → restarted at 03:44 = **41 minutes**.

**7. Simulation size (figures for this story).** 256 cores, each running a pretend cluster at about 200 times real speed, give about 51,200 cluster-seconds of simulation every second. That is roughly **14 simulated hours every real second**.

## In plain English

The same lesson is told as a temple kitchen with a recipe register.

Think of a temple kitchen that makes prasad (the sweet offered to God and then shared). The recipe is kept in a register by the door, and every change is written there: "Month 7: less sugar, finer semolina." Any cook who takes over the kitchen reads the register and makes it exactly as written. So the prasad tastes the same, whoever is cooking.

One night the head cook was in a hurry. He reduced the sugar from memory and told the priest, who told the devotees about the new recipe. He never wrote it in the register.

Five weeks later, there was a planned change of cooks, with the temple trustee watching. A substitute cook took over, read the register carefully, and made the old, sweeter version. The handover was smooth. The prasad was wrong. The trustee frowned.

The fix is not a better substitute cook. It is a rule: a recipe change counts only when it is in the register. And the head cook checks every hour that the register matches what he is really making.

Where the comparison stops working: a cook can taste the difference. An engine cannot "taste" its settings. It applies whatever it holds, perfectly. That is why the check must be a hash compared with the log, not a person's opinion.

## Edge cases and exceptions

These are the gaps that replay and tests can still miss.

(Edge cases are unusual situations that can still happen.)

- **The single door does not make a setting correct.** A sequenced `CONFIG` with a wrong band replays faithfully and wrongly. Approval, and checks against the published rules, still matter.
- **The settings hash check runs every 1M inputs.** On a quiet group that could be minutes. Leaders are also checked at the start of a term, so a copy that differs cannot be elected. But a leader that is already running can hold different data until the next check.
- **Breaking things on the live system needs a fast, reliable stop.** If the halt depended on the system being tested, the game day would be gambling. Tvara's halt goes through `tvara-guard` into the log. It was tested on a test symbol at 02:55.
- **An empty exception list is a rule, not a fact.** The CI rule finds new writes in code it knows about. Scripts on laptops, tools from other companies and database screens need access limits, not only code review.
- **Simulation finds only the faults it can create.** Direct writes to data were not included until Lonavala. The list of faults must grow after every incident.
- **DC2 is still asynchronous.** Losing a whole site can lose up to about 20 ms of confirmed orders. The game day tested one copy, not a whole building.
- **Cancelling trades is now a command too.** So a wrong `BUST` also replays. Trade cancels need the same two-person approval as settings.

## How to use this in an interview

Use this section to turn the season into an exchange design answer.

"Design a stock or crypto exchange" is a well-known 45-minute question. This season is the long answer. Here is the short one, with timings. [The time-boxed framework](#sd-interview-framework/h-the-time-boxed-framework) shows the general plan.

| Minutes | Step | What to cover |
|---|---|---|
| 0–4 | Requirements | Order types (limit, market, cancel, replace), price-time priority, the zero-slippage promise (never worse than your limit price; never an old book), levels of market data, 24/7 or fixed hours, fairness and audit |
| 4–10 | Estimates | Accounts → daily users → order messages/s (many cancels), market data msgs/s, busiest book msgs/s × µs/msg, data sent out, journal bytes a day |
| 10–13 | API | New, cancel, replace using the customer's own order IDs; replies, fills, cancel rejects; subscribe to market data with sequence numbers and snapshots |
| 13–23 | Core | Gateway → risk → sequencer and journal → matcher with one thread per book → outputs. Why not a database, why not many threads |
| 23–30 | Market data | Snapshot plus changes plus sequence numbers plus recovery of missed data; multicast inside, combined updates to users outside; slow readers |
| 30–35 | Risk and post-trade | Holding money in memory; Kafka for later steps; available to trade and available to withdraw |
| 35–42 | Availability | Copied log, terms, majority, fencing; honest disaster recovery; upgrades by replay |
| 42–45 | Wrap-up | Busy symbols, safety controls (price bands, halts, kill switches), and what you would test on a game day |

**Things to say:**

1. "The engine has exactly one input, a sequenced log. Everything that changes data, including settings and trade cancels, is a command in it."
2. "Replay proves consistency; rule checkers prove correctness. I'd run both all the time."
3. "I'd test failover with pauses and slow disks, not just kills. After staging passes, I'd test on the live system at a quiet hour with stop rules."
4. "My drift alarms would have owners and would call a person, because a dashboard with no owner is only a diary."

| Red flag | Strong answer |
|---|---|
| "Chaos in production is reckless, never do it" | "Staging proves the design; production proves the data. A quiet hour, a small area of harm, stop rules, an observer." |
| "Replay proves the engine is correct" | "Replay proves the same input gives the same result. Correctness needs rule checks against published rules, and the log must be the only input." |
| "Admin tools don't need to go through the main path" | "Any tool that changes data is a command in the log. If not, replay and failover will bring back the wrong world." |

**Bar-raiser follow-up:** *"Your engine is deterministic and replicated by Raft. Name a way two replicas can still disagree, and how you'd catch it."*

**Answer:** Anything that changes one copy without going through the log:

- an admin write;
- a file edited by hand;
- a Java startup setting that changes behaviour;
- a different software version on one server (Knight's eighth server);
- or a source of randomness inside the engine: reading the real clock, going through a hash map whose order can change, or reading a settings file directly.

Aeron's cluster guide names these exact traps. It says to send settings in as messages and to use the cluster's time.

To catch it: take a hash of the data and outputs regularly, and compare across copies and against a fresh replay. Refuse to lead if they differ. And run deterministic simulation with "write directly to data" as a fault, so the check itself is tested.

## Mini-challenges

Try these problems to check what you've learnt from the season.

> **Mini-challenge:** Work out Tvara's cost per account per month at the end of each chapter (all illustrative). The figures are $2,400 for 3,200 accounts, $38,000 for 180,000, $210,000 for 1.05M, $1.6M for 10.4M, and $9.8M for 104M.

> By what factor did cost per account fall from Chapter 1 to Chapter 5? Between which two chapters did it barely move, and why might that be?

<details><summary>Answer</summary>

C1 $0.75, C2 $0.211, C3 $0.20, C4 $0.154, C5 $0.094 per account per month (all illustrative). The fall from C1 to C5 is 0.75 ÷ 0.094 ≈ **8.0 times**.

It barely moved from C2 ($0.21) to C3 ($0.20) (illustrative). In that chapter Tvara paid for a new engine and a much bigger team (18 to 46 engineers), while accounts grew six times. These fixed costs took away most of the savings from size.

The big falls come when the design stops changing shape and more traffic runs on it: C4 and C5.

Note also that cost per account is not cost per order. Orders grew 164,000 times, while cost grew about 4,100 times (illustrative). So cost per order message fell about 40 times further.

</details>

> **Mini-challenge:** For the 3 minutes 10 seconds that the wrong settings were live, G3 handled 6,800 order messages a second. If 9% of messages make a trade, about how many trades did G3 make, and why were only 312 outside the band? Suppose the same drift had hit BTC-USD's group at 240,000 msgs/s, with the same 9% fill ratio and the same 0.36% of trades outside the band. How many trades would have been cancelled?

<details><summary>Answer</summary>

G3: 6,800 × 190 s = 1,292,000 messages, × 0.09 ≈ **116,000 trades**. Only 312 were outside ±5%, because the band matters only when the price moves more than 5% from the reference price. LDOO stayed inside that for most of the time and crossed it only after 03:00:52, during a burst of forced sales. 312 out of LDOO's roughly 87,210 trades is 0.36%.

BTC-USD's group: 240,000 × 190 = 45.6M messages, × 0.09 ≈ 4.10M trades, × 0.0036 ≈ **14,800 cancelled trades**. That is about 47 times the 312 on game day. That is why the game day used G3 at 03:00: the harm from an unknown fault grows with the traffic you expose to it.

</details>

> **Mini-challenge:** The RTO target is 2 seconds. On game day the election took 640 ms, gateways reconnected in 200 ms, and a colocated market maker needs 300 ms to load a snapshot. What is the RTO until orders reach a correct book, and how much spare time is there? If the election wait were raised from 400–800 ms to 1,000–2,000 ms to avoid false elections, what is the worst case?

<details><summary>Answer</summary>

640 + 200 + 300 = **1,140 ms**, leaving 2,000 − 1,140 = **860 ms** spare. (Getting all missed data took 2.1 s, because snapshots are sent every second and some firms waited one more cycle. That is measured against the separate 10 s stop rule.)

With a wait of 1,000–2,000 ms, the worst-case election alone is about 2,000 ms plus voting. So worst case ≈ 2,000 + 200 + 300 = **2,500 ms**, which misses the target. A longer wait means fewer false elections but longer outages.

Safety does not change either way, because safety comes from terms and the majority. So the wait is tuned for recovery time, not for correctness.

</details>

## Check your understanding

1. **What does replay prove, and what doesn't it prove?**

<details><summary>Answer</summary>

Replay proves determinism: the same log makes exactly the same outputs, byte for byte. So the history can be repeated and checked. It does not prove that the log is complete (the live settings change never entered it).

It does not prove that the rules were right (a wrong `CONFIG` replays faithfully). Correctness needs rule checkers against published rules. Completeness needs the single door.

</details>

2. **Name the four abort conditions from Tvara's game day.**

<details><summary>Answer</summary>

Any trade outside the published band; any duplicate trade ID; RTO above 5 seconds; and colocated market makers taking more than 10 seconds to get missed data. They were agreed with the market supervision officer before the test and taped to the wall.

The first one happened. The automatic check missed it, because it read the band from the leader and not from the published notice.

</details>

3. **What happens under the Phase B design if someone writes a config value directly into a follower's memory?**

<details><summary>Answer</summary>

Within the next 1M inputs, the follower's regular check finds that the settings hash in its memory differs from the hash the log says it should be. It calls a person, refuses to stand for election, and steps down if it is leader.

Direct writes now need code that fails the CI build, so this should be impossible. But the check catches the case where "impossible" turns out to be wrong.

</details>

4. **What happens if the game-day halt itself has to queue behind a backlog, as the Laddoo halt did?**

<details><summary>Answer</summary>

The stop would happen late, and the harm would keep growing while it waited. That is why the check at 02:55 tested the halt on a test symbol and measured how long it took. And that is why the game day ran at 03:00, when queues were almost empty.

On game day the halt was applied in the same millisecond it got its number. If you cannot stop quickly, your stop rule does not work.

</details>

5. **A colleague proposes keeping the JMX tool but logging every call loudly. Would you accept it? Why?**

<details><summary>Answer</summary>

No. Logging tells you that someone went around the system. It does not put the change into the copied log, so failover and replay still bring back the wrong data.

The 11 warnings in Chapter 4 and the 12-day DRIFT row show that people ignore loud logs. Make the sequenced command as fast as the tool, and delete the tool.

</details>

6. **Before a new engine version goes to production, would you rely on integration tests or deterministic simulation? Why?**

<details><summary>Answer</summary>

Both, for different jobs. Integration tests check known behaviour cheaply and are easy to read. Simulation tries mixes of faults that nobody wrote down, such as freezes, pauses, network splits and direct writes.

You can repeat them from a seed number, and it checks the rules after every step. Every serious incident this season was a mix nobody had written down. So for the engine and failover, you must not skip simulation.

</details>

7. **Quick calculation: by what factor did order messages per second grow from Chapter 1 to Chapter 5, and by what factor did monthly cost grow?**

<details><summary>Answer</summary>

Order messages: 1,150,000 ÷ 7 ≈ **164,000 times**. Cost: $9.8M ÷ $2,400 ≈ **4,100 times** (illustrative). Cost grew about 40 times more slowly than the number of orders. This is because with the sequencer and one writer per book, each extra message costs a few microseconds of one core, not a trip to the database.

</details>

8. **Quick calculation: G3 ran 6,800 order messages a second for 190 seconds on the wrong config. How many messages is that, and what share came from LDOO?**

<details><summary>Answer</summary>

6,800 × 190 = **1,292,000 messages**, about 1.29M. LDOO was 5,100 of the 6,800 each second, so 5,100 ÷ 6,800 = **75%**, about 969,000 messages. The other 30 symbols in G3 had correct settings the whole time. Only LDOO's settings were different.

</details>

## Key takeaways

- **The journal is the truth only if it is the only door.** Any change made outside the log will be lost at the next failover or replay.
- **Replay proves consistency; rule checks prove correctness.** Run both all the time, and check against what the market was told.
- **Drift alarms need owners and must call a person.** A red row that nobody owns is a diary, not a monitor.
- **Test failover with the failures you really get:** pauses, freezes and copies that differ, not only kills. Then do it on the live system, carefully.
- **Emergency tools must be the normal route, made fast.** If not, the emergency route becomes a second system.
- **No blame means fixing the door, not the person who walked through it.** The engineer, the approver and the writer of the tool all acted sensibly. The system allowed the way around.
- **The season in one sentence:** one sequencer, one writer per book, every change a sequenced input, and terms that block old leaders.

## What next?

- **Next:** [Season 5, Chapter 1](#sc-s5-c1). Kosh's first day: a bank ledger where a balance is a number that gets overwritten, a transfer is two updates, and a retry sends money twice.
- **Deep dive:**
  - [GameDays](#sre-postmortems-chaos/h-gamedays)
  - [Steady state, hypothesis, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions)
  - [Chaos engineering and failover performance](#perf-m04/h-chaos-engineering-and-failover-performance-q175-q182)
  - [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days)
- **Challenge the team:**
  - List every way data in your most important system can change. How many of them go through the route that your failover and replay depend on?
  - Which of your dashboards shows a red row today that nobody owns, and what will it look like on the night when it matters?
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
