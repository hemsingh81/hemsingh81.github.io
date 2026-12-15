---
title: Haat · Ch 6 · The back door
track: The Scale Chronicles
date: 2026-12-15
summary: A chaos game day that evacuates a whole region finds a forgotten "temporary" bridge still writing stock as absolute values, overselling 212 orders in six minutes, and the Coorg offsite turns three years of Haat's scars into a final architecture, twelve design principles and a 45-minute interview answer.
---

## In short

Haat now runs in four regions and 64 cells, with a fenced inventory allocator and an escrow ledger that made C5's split-brain impossible. To prove it, the team runs a **chaos game day**: evacuate the whole in-south region, live, on a normal Thursday. The evacuation works. But it also moves a forgotten service, `compat-bridge`, built in 2027 as a "temporary" way to keep the cooperatives' old stock import working. The bridge loses its saved position, replays three days of imports from the start, and turns absolute stock numbers into increments. It carries a hard-coded "admin override" epoch, so the C5 fence waves it through. The ledger agrees with itself, so its own invariant stays green. 4,180 phantom units appear across 37 SKUs, and 212 orders are oversold before an independent shelf-count check fires, six minutes later. The fix is one stock writer, enforced by database grants, a writer allowlist alarm, invariants checked against independent truth, and "temporary" tickets that expire. Then the offsite turns three years of incidents into one blueprint.

| Scale card | Value |
|---|---|
| Users | 112M registered; Thursday DAU about 8.6M |
| Peak RPS | about 420,000 at the edge (a normal Thursday) |
| Data | orders about 2.0B rows / 5.9 TB in 64 cell clusters; escrow ledger for 41,000 SKUs |
| Latency target | checkout success at least 99.5% and p99 under 1.2 s during the experiment |
| Monthly cost | about $3.9M (illustrative) |

**You'll learn:**

- how to design a game day: steady state, hypothesis, blast radius and abort conditions;
- why a safety mechanism with an override is a skeleton key, and why a self-consistent invariant can be wrong;
- how to find every writer to your most important table, and keep it at one;
- contributing factors instead of a single root cause, told blamelessly;
- the whole season as one architecture, twelve principles and a 45-minute interview answer.

> **Related tracks:** [Game days](#sre-postmortems-chaos/h-gamedays) · [Steady state, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions) · [Contributing factors, not a root cause](#sre-postmortems-chaos/h-contributing-factors-not-a-root-cause) · [The interview framework](#sd-interview-framework)

## Previously on Haat

Utsav Global sold 259,400 pairs of a 250,000-pair shoe. A transit fault cut Mumbai off from the voters, a standby took the allocator's lease, and for 94 seconds two leaders granted from the same reserve, because a lease was treated as proof of leadership and grants carried no fencing token. Phase B put every move of stock into a consensus-replicated escrow ledger, fenced every grant with an epoch at the ledger and at each region, split users into 64 cells, and moved 1.9 billion orders into them without a maintenance window.

Three days later, Bhavani's writer-audit panel showed a second writer to stock: `compat-bridge`, 412 writes in 30 days, ticket HAAT-4471, "temporary", open for 23 months. She wrote: *after the game day*. Then the board asked for a chaos game day: evacuate in-south, live, on Thursday.

## 1 · The scene and the scale numbers

**Thursday 18 January 2029, 10:58 IST. The Drop Room, Bengaluru.**

For once nobody is sprinting. The board observer sits at the side table with a notebook; Shyam sits beside them, hands folded, because Bhavani asked him to sit on them. On the big screen is a single document: **Game Day GD-01: Evacuate in-south**.

Bhavani reads it aloud, the way a station master reads the day's orders. "Steady state, recorded at 10:58. Checkout success 99.93%. Checkout p99 690 milliseconds. Oversell zero. Hypothesis: if we drain all 16 in-south cells into in-west over 10 minutes, and kill the in-south allocator standby and the in-south Redis, checkout success stays at or above 99.5%, p99 stays under 1.2 seconds, and oversell stays at zero."

"Abort conditions," Prabhu says.

"Any `EscrowInvariantViolation`. Any `FulfilmentShortfall`. Checkout success under 99% for one minute. p99 over 2 seconds for three minutes. Any one, and I press the button." She taps a red key on the console. It's a real key; Ajay 3D-printed it. "This is my third coffee," she adds. "That makes it a good day."

Ajay has his notebook open at a page headed *GD-01, things I'd break*. The first line is *compat-bridge?* He meant to ask about it on Monday. He decides to ask after the experiment.

| Metric | Value |
|---|---|
| Users | 112M registered; Thursday DAU about **8.6M** |
| Edge RPS (normal Thursday) | about **420,000** = edge-rendered pages 250,000 + API reads 128,000 + cart writes 26,000 + reserve attempts 9,000 + checkout, payments and order status 7,000 |
| Regional origin RPS | 128,000 + 26,000 + 9,000 + 7,000 = **170,000** |
| Read/write ratio | 378,000 : 42,000 = **9:1** at the edge |
| Data | orders about 2.0B rows / 5.9 TB in 64 cell clusters; ledger for 41,000 SKUs; `inventory_legacy` 1,900 rows across 40 cooperatives |
| Payloads | product JSON 11 KB; a cooperative's weekly CSV about 9 KB (180 rows); a grant row under 1 KB |
| Bandwidth | CDN: 24,000 full loads/s × 1.7 MB = 40.8 GB/s ≈ **326 Gbit/s**. Origin: 170,000 × 11 KB ≈ **15 Gbit/s** |
| Latency SLO | edge page p99 380 ms; checkout API p99 900 ms (game-day abort at 2 s for 3 minutes) |
| Availability SLO | checkout 99.99%, browse 99.95% |
| Steady state before the experiment | checkout success **99.93%**; checkout p99 **690 ms**; oversell **0** |
| Hypothesis | evacuating in-south keeps checkout success **≥ 99.5%**, p99 **< 1.2 s**, oversell **0** |
| Blast radius | in-south's 16 cells, 16/64 = **25% of users**, drained to in-west over 10 minutes |
| in-west load | 24 cells at about 41% utilisation; after the drain about **68%**, under the 85% shedding threshold |
| Abort conditions | any `EscrowInvariantViolation` or `FulfilmentShortfall`; checkout success < 99%; p99 > 2 s for 3 minutes |
| Team | 260 engineers, 34 teams; 14 SLO burn-rate alerts on Bhavani's phone |
| Monthly cost | about $3.9M (illustrative) |

**The business goal.** The board will sign Haat's biggest partnership yet only if Haat can show that losing a region is a non-event. The observer's notebook has one heading: *Does it hold?*

## 2 · The architecture before it breaks

The architecture is C5's: an edge with a waiting room and shedding, a cell router, 64 cells in four regions, a fenced allocator, and an escrow ledger on a Raft-based SQL store across three voting regions. Everything that sells stock goes through `inventory-svc` and the ledger. Almost everything.

```mermaid
flowchart LR
  shop["Shoppers"]
  edge["Edge and cell router"]
  cells["64 cells<br/>reserve via inventory-svc"]
  quota["regional_quota<br/>4 regions, fenced appliers"]
  ledger["Escrow ledger<br/>Raft SQL, 3 voting regions"]
  alloc["allocator<br/>lease plus epoch 57"]
  coop["Cooperative staff<br/>login kanchana.coop"]
  imp["core-legacy admin import<br/>writes absolute values"]
  legacy["inventory_legacy table"]
  topic["CDC topic legacy.inventory<br/>retention 72 h"]
  bridge["compat-bridge in in-south<br/>HAAT-4471, temporary"]
  offs["offset store<br/>in-south Redis"]
  shop --> edge --> cells --> quota
  alloc -- "fenced grants" --> ledger --> quota
  coop --> imp --> legacy --> topic --> bridge
  bridge --- offs
  bridge -- "corrections, override epoch" --> ledger
```

**The forgotten path, step by step:**

1. Twice a week, on Monday and Thursday at 11:30, Kanchana's team uploads the cooperative's CSV (`sku, on_hand, available`) at `/admin/legacy/inventory/import/` in `core`. This screen was built in 2027, before `inventory-svc` existed.
2. The import writes **absolute values**: `UPDATE inventory_legacy SET available = :v WHERE sku_id = :sku AND available IS DISTINCT FROM :v`. Unchanged rows are skipped.
3. CDC publishes each changed row to the Kafka topic `legacy.inventory`, kept for 72 hours.
4. `compat-bridge` consumes it. For each of the **37 cooperative SKUs that are live on Haat**, it computes `delta = new − last_seen[sku]` and sends the delta to the ledger as a **stocktake correction**, split by regional demand into rows of at most 16 units (a 2027 throttle), about one row every 1.3 s.
5. A stocktake correction raises the SKU's `on_hand` and a pool's balance together, so the ledger stays balanced.
6. Corrections carry epoch **9223372036854775807**.

That last number has a history. In December 2028, when C5's fence went live, the bridge's corrections started bouncing: they had no epoch. With the migration deadline days away, a platform engineer gave the bridge the largest 64-bit integer, so that it would "always win", and left a comment: *temporary until HAAT-4471 closes*. It was a sensible patch for a temporary service. The service was 23 months old.

```python
# compat-bridge/bridge.py (February 2027; epoch added December 2028)
OVERRIDE_EPOCH = 2**63 - 1      # "admin override" so the fence accepts us

last_seen = {}                  # sku -> last available value; checkpointed with the offset

def on_change(evt):
    sku, new = evt["sku_id"], evt["after"]["available"]
    if sku not in LIVE_SKUS:
        return
    delta = new - last_seen.get(sku, 0)        # empty cache: the whole value is "new"
    last_seen[sku] = new
    if delta == 0:
        return
    for region, qty in split_by_demand(delta, cap=16):
        ledger.stocktake_correction(sku, region, qty, epoch=OVERRIDE_EPOCH)
        time.sleep(1.3)                        # be gentle with the old table

consumer = Consumer("legacy.inventory",
                    offsets=RedisOffsetStore(IN_SOUTH_REDIS),   # where the bridge was born
                    on_missing_offset="earliest")
```

Every line is defensible on its own. Together they hold three assumptions that the game day is about to test at once: the offset store never disappears, the cache is never empty, and an override is never used by accident.

## 3 · The mistake and the war room

### The mistake

The system allowed a **second writer to stock** to survive for 23 months beside the one everyone knew about. It wrote absolute values, C1's original sin, in a CSV. Its translation into deltas depended on an in-memory cache. And it held a skeleton key to the C5 fence.

When `inventory-svc` took over in 2027, the old table was renamed `inventory_legacy` and kept "read-only for reports". That was a promise in a migration ticket, not a database grant, and the import kept writing to it.

Nobody did anything unreasonable. The bridge was the right call in the 2027 migration crunch. The override epoch was a pragmatic patch under a December deadline. The game-day plan listed every service in in-south, and `compat-bridge` was on the list as "core-legacy, stateless, safe to reschedule", which was true of its code and false of its state. The ticket simply never closed.

And one more thing the system allowed. In 2027, Shyam approved keeping the legacy admin "for the cooperatives", and his own `/admin` superuser, the one from Chapter 1, was never removed either.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 10:58 | Pre-checks. Steady state recorded. Bhavani's third coffee of the day: "a good day". |
| 11:00 | Experiment starts: drain in-south cells 1 to 4. |
| 11:10 | All 16 in-south cells drained to in-west. p99 840 ms. On track. `compat-bridge` rescheduled to in-west, still pointing at the in-south Redis. |
| 11:12 | Planned kills: the in-south allocator standby and the in-south Redis. |
| 11:12:04 | `compat-bridge`: offset store connection refused. Retrying. |
| 11:16:40 | Liveness probe fails 3 times; the pod restarts. Log: `offset store unavailable; starting from earliest`. |
| 11:17 to 11:41 | The bridge replays 3 days of the topic with an empty cache: **+3,560 phantom units** on 32 SKUs. |
| 11:30:02 | `POST /admin/legacy/inventory/import/ user=kanchana.coop`: 180 rows. 5 live SKUs not in the replay window are read as increments from zero: **+620 units**. |
| 11:36 | The first phantom units sell: orders now exceed physical stock on one SKU. |
| 11:37:05 | `FulfilmentShortfall` check runs over orders up to 11:35:00. Clean. |
| 11:42:05 | Alarm: `FulfilmentShortfall sku=50210 (Pochampally ikat stole) committed=702 shelf=640`. The ledger shows issued 1,140 against an on_hand of 1,140. |
| 11:43 | **Shyam, to the room:** "Is this… part of the test?" Bhavani: "It is now." |
| 11:44 | Abort. Drain rolled back. Selling paused on the 37 SKUs. `compat-bridge` scaled to 0. |
| 11:48 | Oversold count: **212 orders** on 19 SKUs. |
| 11:55 | Steady state again: checkout success 99.92%. |
| 12:30 | Root cause written up, with contributing factors. |

### The war room

```plaintext
#gameday-gd01 (created 10:45)

[TRIGGERED] FulfilmentShortfall · sku=50210 committed=702 shelf=640 · ABORT CONDITION
Service: inventory · Urgency: high · 11:42:05 IST · Assigned: bhavani.menon
Note: escrow invariant GREEN (issued 1,140 = on_hand 1,140)

bhavani.menon   11:42  abort condition met. I'm pressing the key. rollback the drain, pause
                       selling on every SKU in that check. nobody "fix" stock by hand
shyam.k         11:43  Is this... part of the test?
bhavani.menon   11:43  it is now.
prabhu.rao      11:43  ledger invariant is green and shelf check is red. the ledger agrees
                       with itself and disagrees with the shelf. something raised on_hand
ajay.nair       11:44  compat-bridge restarted at 11:16 from EARLIEST. it was on my list.
                       I was going to ask after the experiment
bhavani.menon   11:44  that's why we do this on a thursday. scale it to 0. now
janaki.iyer     11:44  bridge at 0 replicas. 37 SKUs paused
prabhu.rao      11:45  before anyone asks: allocator has one leader, epoch 57, zero stale
                       grants rejected. it isn't my split brain. I checked twice
ajay.nair       11:46  "Three years, two hundred and sixty engineers, sixty-four cells, and
                       we oversold handmade stoles with an absolute-value write. Somewhere
                       the Chapter 1 code is laughing at us."
janaki.iyer     11:46  it's not laughing. it's forty-three lines long, and it's proud.
bhavani.menon   11:47  coffee is cancelled. counting orders past shelf
bhavani.menon   11:48  212 orders over physical stock, 19 SKUs. holding
[voice note] kanchana.coop  11:52  (0:21)
                       "Did my CSV do this? We counted six hundred and forty stoles this
                       morning. I counted them myself. We wove six hundred and forty."
```

## 4 · Live debugging

**11:50. Prabhu:** "Rule one: no theories without a graph. Rule two: we prove it before we fix it. And rule three, new today: we say Kanchana's name only to thank her."

### Step 1 · Who wrote to the ledger since 11:00? (Bhavani)

```sql
SELECT writer, epoch, count(*) AS grant_rows, sum(qty) AS units
FROM   escrow_grants
WHERE  created_at >= '2029-01-18 11:00+05:30'
GROUP  BY 1, 2 ORDER BY 3 DESC;

 writer              |        epoch        | grant_rows | units
---------------------+---------------------+------------+-------
 allocator-in-west-0 |                  57 |      3,904 | 88,410
 compat-bridge       | 9223372036854775807 |      1,118 |  4,415
```

(The `writer` column came from C5's writer audit.) 4,415 units from the bridge since 11:00. Of those, 235 are real: genuine restock deltas in today's CSV, such as 140 new stoles finished this week. The other **4,180** are phantom.

### Step 2 · Why did the bridge replay? (Ajay)

```plaintext
compat-bridge-7c9f  11:12:04  WARN  offset store in-south-redis:6379 connection refused (retrying)
compat-bridge-7c9f  11:16:40  ERROR liveness probe failed 3x; container restarting
compat-bridge-7c9f  11:16:40  INFO  offset store unavailable; starting from earliest
compat-bridge-7c9f  11:16:41  WARN  last_seen cache empty (0 SKUs); deltas computed from 0
compat-bridge-7c9f  11:16:41  INFO  replaying legacy.inventory from 2029-01-15T11:16:40+05:30
compat-bridge-7c9f  11:41:12  INFO  caught up; lag 0
```

The evacuation moved the pod to in-west at 11:10, which was fine; it kept reading its offsets across regions. At 11:12 the planned kill of the in-south Redis took its offsets **and** its last-seen checkpoint with it. Four minutes of retries later, the restart chose "earliest" and an empty cache.

Monday's upload had changed 32 live SKUs. Replayed from zero, each one's whole Monday value became an increment: **3,560 units**. Today's upload then changed 5 live SKUs that Monday hadn't touched, so the cache had never seen them: **620 units**.

```mermaid
sequenceDiagram
  participant G as Game day
  participant B as compat-bridge
  participant R as in-south Redis
  participant T as topic legacy.inventory
  participant L as Escrow ledger
  G->>B: 11:10 reschedule pod to in-west
  B->>R: read offsets, still across regions
  G->>R: 11:12 planned kill
  B->>R: checkpoint fails, retry
  Note over B: 11:16 restart, no offsets, empty cache
  B->>T: read from earliest, 72 h back
  T-->>B: Monday rows for 32 SKUs
  B->>L: corrections from zero, override epoch
  L-->>B: accepted, on_hand and pools raised
  T-->>B: 11:30 upload, 5 unseen SKUs
  B->>L: more corrections from zero
  Note over L: 4180 phantom units, ledger balanced
```

### Step 3 · Who writes `inventory_legacy`, and since when? (Janaki)

```bash
$ grep 'legacy/inventory/import' /var/log/core/access.log* | cut -d' ' -f3,4 | sort | uniq -c
    104 kanchana.coop  Mon 11:30
    104 kanchana.coop  Thu 11:30
$ git -C compat-bridge log --format='%ad %s' --date=short | tail -2
2027-02-09 HAAT-4471 temporary bridge: legacy import -> inventory-svc
2027-02-09 initial commit
$ git -C compat-bridge log -S 'OVERRIDE_EPOCH' --format='%ad %s' --date=short
2028-12-19 HAAT-4471 bridge: add override epoch so fenced ledger accepts corrections
```

Two years of uploads, every Monday and Thursday, on time. The cooperative did nothing new. The bridge did something it had never been forced to do before: start from nothing.

> **Wait, why this?** *"The fence worked in C5. 1,312 stale grants rejected. Why didn't it stop the bridge?"* — Ajay
>
> **Reasoning and trade-offs:** Because a fence is only as good as the epochs you let in, and this one had a skeleton key.
> - **An override value is a bypass.** `fence_epoch <= 9223372036854775807` is true for every possible epoch. The check ran on every correction and passed every time. The C5 fence did exactly what it was told.
> - **Safety mechanisms need no-bypass rules.** If a fence can be skipped by configuration, the skip will eventually be used by something nobody remembers. The rule should be enforced where it can't be patched around: here, the ledger rejects any epoch above the current leader's.
> - **And an alarm when someone tries.** A rejected override should page, not log. A bypass attempt is information.
> - **When overrides are acceptable:** audited, time-boxed break-glass access with two-person approval, an expiry measured in hours, and an alert every time it's used. A hard-coded constant in a service's source is none of those.

### Step 4 · How many writers does stock really have? (Prabhu)

Prabhu greps every repository for statements that write any stock table, and every database role that holds write grants on one.

| # | Writer | Table | Documented? |
|---|---|---|---|
| 1 | `inventory-svc` (reserve, release, confirm) | `inventory_bucket`, `regional_quota` | yes |
| 2 | `allocator` via the escrow ledger | `escrow_pool`, `escrow_grants` | yes |
| 3 | `compat-bridge` (stocktake corrections) | `escrow_pool`, `escrow_grants` | no |
| 4 | `core-legacy` CSV import | `inventory_legacy` | no |
| 5 | `core-legacy` single-row edit screen | `inventory_legacy` | no |
| 6 | `restock_returns` cron in `core` | `inventory_legacy` | no |
| 7 | `ops/fix_stock.py`, a 2026 runbook script | `inventory`, later `inventory_bucket` | no |
| 8 | Django `/admin` for superusers, including Shyam's account | `inventory_legacy` | no |

**Eight writers. Two documented.** Writers 4, 5, 6 and 8 all flowed into the ledger through writer 3; writer 7 bypassed even that.

"Rule two," Prabhu says quietly. "We prove it before we fix it. Here's the proof that we never knew what we had."

### Red herring: "The allocator split brain is back" (Prabhu)

Prabhu's first instinct was fear of his own C5 design. He checked it before anyone else could: the lease history shows one holder, `allocator-in-west-0`, **epoch 57**, all morning. The in-south standby was killed at 11:12 as planned. Stale-epoch rejections since 11:00: **0**. Every allocator grant in Step 1 is within the reserve. **Ruled out.** "My design is innocent," he says. "Mine isn't the only design in the building."

### Red herring: "Kanchana's CSV had wrong numbers" (Shyam)

Shyam, kindly, wonders aloud whether the upload had a typo. Janaki opens the file. Row 17: `50210, 640, 640`. The cooperative's physical count this morning was 640 stoles, and the shelf check agrees. **The CSV was correct.** The bug was converting absolute values into deltas after a cache reset. **Ruled out.**

Bhavani calls Kanchana herself. "Your file was right. Your count was right. Our machine read it wrong. Thank you for counting." There is a long pause on the line, and then something that is nearly a laugh.

### The root cause

| Source | Phantom units |
|---|---|
| Bridge replay of 3 days of imports (32 SKUs, from zero) | 3,560 |
| Today's upload read as increments (5 SKUs never seen) | 620 |
| **Total** | **4,180** across 37 SKUs |
| **Oversold orders** (11:36 to 11:42) | **212** across 19 SKUs |

For sku 50210 alone: Monday's value, 500, was replayed from zero (+500 phantom); today's genuine +140 took the ledger to 640 + 500 = **1,140**. Orders committed 702 against a shelf of 640: **62** of the 212.

**Why the escrow invariant stayed green.** Corrections raise `on_hand` and a pool balance together, so Σ pool balances + Σ consumed = on_hand still held. The ledger agreed with itself. Only the **fulfilment shortfall** check compares against something the ledger doesn't control: the cooperative's shelf count. It runs every 5 minutes, over orders committed up to the last 5-minute boundary, so the 11:37:05 run saw orders to 11:35:00, before the first oversale, and the 11:42:05 run caught it.

**Contributing factors.** Remove any one and nothing happens:

1. a second writer to stock that outlived its ticket by 23 months;
2. absolute values, converted to deltas through an in-memory cache;
3. an override epoch that bypassed the fence;
4. an offset store in the region being evacuated, with "earliest" as the fallback;
5. an invariant that only checked the ledger against itself;
6. a game-day inventory that called a stateful service "stateless".

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 11:44 | Abort the experiment; roll back the drain | Steady state again by 11:55. The board observer writes "abort worked" in the notebook. |
| 11:44 | Pause selling on the 37 SKUs | About 40 minutes of lost sales on those SKUs. |
| 11:44 | Scale `compat-bridge` to 0 | Cooperative stock reports and the CSV import stop working until Monday. |
| 12:05 | Revoke the override: the ledger now rejects any epoch above the current leader's | Any other forgotten override breaks loudly, which is the point. |
| 12:20 | Reverse the 4,180 phantom units with audited, signed corrections through `inventory-svc` | One-off script, reviewed by two people, run once. |
| 14:00 | 212 customers: refund or restock, plus a handwritten note from the cooperative | Kanchana insists on writing the notes. 212 of them, in Telugu and English. |

The 12:05 change, the smallest diff of the season:

```sql
-- escrow ledger: a correction may never claim more authority than the current leader
UPDATE escrow_pool
   SET balance = balance + :qty
 WHERE sku_id = :sku AND pool = :pool
   AND :epoch <= (SELECT current_epoch FROM leader_epoch WHERE name = 'allocator')
   AND fence_epoch <= :epoch;          -- override epochs now update 0 rows, and page
```

### Phase B · The permanent fix

**Friday 19 and Saturday 20 January 2029. A coffee-estate resort in Coorg.** Rain on the roof, pepper vines on the shade trees, and the best filter coffee Bhavani has had in three years. She allows herself one tumbler an hour and calls it research.

The post-mortem room has two whiteboards. On one, Janaki writes the design goals. On the other, Ajay sticks every page of his notebook, three years of *Things That Will Bite Us*, and the team ticks the ones that did.

**Design goals:**

1. **One writer to stock.** Not one *documented* writer: one writer that is able to write.
2. **No absolute writes.** Every change to stock is a relative delta or a compare-and-set.
3. **Invariants against independent truth,** not just self-consistency.
4. **Temporary things expire.**
5. **Game days look for forgotten paths on purpose.**

**1. Delete the legacy import, keep the CSV.** The cooperative portal now parses the CSV in the browser and calls `inventory-svc` for each row. Stocktakes become **compare-and-set**: "set on_hand to X *if* it is currently Y".

```plaintext
POST /v1/stock-adjustments
Idempotency-Key: coop-118:2029-01-22:row-17
{
  "sku_id": 50210,
  "kind": "stocktake",
  "expected_on_hand": 640,
  "new_on_hand": 655,
  "reason": "weekly count, 15 stoles finished"
}
```

```sql
-- inventory-svc: the only code that can write this
UPDATE sku_stock
   SET on_hand = :new_on_hand
 WHERE sku_id = :sku AND on_hand = :expected_on_hand;   -- 0 rows -> 409, a human reviews it
INSERT INTO stock_adjustments (idempotency_key, sku_id, delta, reason, actor)
VALUES (:key, :sku, :new_on_hand - :expected_on_hand, :reason, :actor);   -- UNIQUE key
```

A blind overwrite is now impossible: if anything changed since the cooperative counted, the adjustment is rejected and shown to a person. The idempotency key makes a double upload harmless.

> **Wait, why this?** *"Why not just fix the bridge and keep the import? The cooperatives like their CSVs."* — Shyam
>
> **Reasoning and trade-offs:** They keep their CSVs. What goes is the **second writer**.
> - **The bridge can be fixed, but not made safe.** Persist the cache, move the offset store, drop the override, and it still turns absolute values into deltas, so every future bug in that translation becomes phantom stock.
> - **Compare-and-set through the one owner** keeps the cooperative's experience (upload a file) and removes the translation. "Set to 655 if it's 640" can't double-count, and a mismatch goes to a human.
> - **One writer means one place to fence, audit, rate-limit and test.** Every extra writer multiplies the places a rule can be missed, exactly as retries multiplied in C4.
> - **When a separate path wins:** only if it writes to a staging table that a person approves before `inventory-svc` applies it. That is a queue for a human, not a second writer.

**2. Database grants enforce it.** Only the `inventory_svc` role may write stock tables. Every other role, including the migration role, is read-only on them, and no application or staff account keeps superuser rights, because a superuser bypasses grants.

```sql
REVOKE INSERT, UPDATE, DELETE ON sku_stock, inventory_bucket, regional_quota,
       escrow_pool, escrow_grants FROM PUBLIC, core_app, ops_admin, migrator;
GRANT  INSERT, UPDATE ON sku_stock, inventory_bucket, regional_quota TO inventory_svc;
GRANT  INSERT, UPDATE ON escrow_pool, escrow_grants TO escrow_ledger_svc;
DROP TABLE inventory_legacy;           -- after 30 days read-only for the reports team
```

**3. A writer allowlist alarm.** Every write to a stock table is attributed to a role and service through the database's audit logging (check your database's audit options), and any writer not on the two-name allowlist pages the SRE lead. The panel that found `compat-bridge` in C5 becomes an alert, not a weekly report.

**4. An independent invariant, every 60 s.** The ledger's `on_hand` is compared with the cooperatives' declared shelf counts and with orders committed. A ledger that is self-consistent but wrong still alarms, within a minute, not five.

**5. "Temporary" expires.** Every ticket labelled `temporary` gets an owner and an expiry date. An expired temporary ticket pages its owner's manager. 31 such tickets are found at the offsite; 6 touch production data.

**6. Game days run quarterly, and look for forgotten paths.** Each one starts by listing every writer to every critical table, then trying each one in staging, then marking every stateful component in the blast radius, by its state's location, not its code's.

**7. The ceremony.** On Saturday afternoon, in front of the whole team, Bhavani revokes Shyam's superuser access on the big screen. He gets read-only dashboards instead. There is applause; Shyam bows.

"Two hundred pairs," he says, "and three years."

> **War story:** Cloudflare's 18 November 2025 outage started on a side path. A database permissions change made a Bot Management feature file gain duplicate rows and double in size, which exceeded a hard limit in the proxy and turned into HTTP 5xx errors on the hot path. The lesson Haat takes from it: the dangerous changes are often to the files, imports and admin paths nobody thinks of as production.

> **War story:** GitLab's 31 January 2017 outage began with a manual operation on the wrong database server, and the backups that should have saved the day turned out to be empty or not working. Data from roughly 17:20 to 00:00 UTC was lost. Untested recovery paths and hand-run operations are the forgotten paths of operations.

### The architecture after the fix

This is the master blueprint: everything Haat learned in six chapters, as one system. It is drawn in three views so each stays readable.

**View 1 · From a shopper to a cell.** The edge absorbs almost everything; what reaches a region is tagged, deadlined and routed to one cell.

```mermaid
flowchart LR
  user["Shoppers in 4 regions"]
  subgraph edge["Edge"]
    cdn["CDN with origin shield<br/>immutable hashed media"]
    render["Edge-rendered pages<br/>SWR and stale-if-error"]
    wr["Waiting room<br/>signed tokens, per SKU"]
    waf["WAF, bot scoring,<br/>edge rate limits"]
  end
  subgraph gate["Global routing"]
    route["Home region and cell router"]
    gw["API gateway<br/>deadline, criticality tag"]
    bff["bff-web, bff-mobile<br/>no internal retries"]
  end
  cell["One of 64 cells"]
  user --> cdn
  user --> render
  user --> wr --> waf
  render --> waf --> route --> gw --> bff --> cell
```

**View 2 · Inside a region and a cell.** Each cell is a full stack for 1/64 of users; inventory and catalog are shared within the region.

```mermaid
flowchart LR
  subgraph cellbox["Cell, 1 of 64"]
    bff["BFF"]
    cart["cart-svc"]
    chk["checkout-svc<br/>saga orchestrator"]
    ord["orders-svc"]
    pg["Cell Postgres with PgBouncer<br/>carts, orders, outbox"]
    l1["Redis cache plus L1"]
  end
  subgraph regionbox["Region shared"]
    inv["inventory-svc<br/>gate, 16 buckets, quota"]
    rgate["Regional Redis gates"]
    cat["catalog-svc, search-svc"]
    os["OpenSearch, CDC fed"]
  end
  pay["Payments adapter<br/>hosted page, idempotency, webhook inbox"]
  bff --> cart --> pg
  bff --> chk --> inv --> rgate
  chk --> pay
  chk --> ord --> pg
  bff --> cat --> l1
  cat --> os
```

**View 3 · Who may write stock, and how we know.** One writer, fenced moves between pools, and invariants that compare against the outside world.

```mermaid
flowchart LR
  coop["Cooperative portal<br/>CSV parsed in browser"]
  api["POST stock-adjustments<br/>compare-and-set, idempotent"]
  inv["inventory-svc<br/>the only stock writer"]
  alloc["allocator<br/>lease plus fenced epoch"]
  ledger["Escrow ledger<br/>Raft SQL, 3 voting regions"]
  quota["regional_quota<br/>fenced, idempotent apply"]
  outbox["Outbox in every DB"]
  kafka["Regional Kafka, mirrored<br/>DLQs, inbox consumers"]
  models["Read models, notifications,<br/>search indexer"]
  inv2["Invariant monitors<br/>ledger and shelf count"]
  audit["Writer allowlist alarm,<br/>burn-rate SLO alerts"]
  coop --> api --> inv
  alloc --> ledger --> quota
  inv --> quota
  inv --> outbox --> kafka --> models
  ledger --> inv2
  inv --> audit
```

**The blueprint, by layer:**

| Layer | What's there | Learned in |
|---|---|---|
| Edge | CDN with origin shield or tiered cache; immutable, content-hashed media; edge-rendered pages with stale-while-revalidate and stale-if-error; a cache key without tracking parameters; WAF and bot scoring; edge waiting room with signed tokens; edge rate limits | C2, C3, C5 |
| Gateway | home-region and cell routing; API gateway; `bff-web` and `bff-mobile`; deadline propagation; retries only at the edge client, with jitter and a 10% budget; criticality tags and priority shedding | C4, C5 |
| Services | `catalog-svc`, `search-svc`, `cart-svc`; `inventory-svc` (gate, buckets, regional quota, **the only stock writer**); `allocator` (fenced); `checkout-svc` (saga orchestrator); payments adapter (hosted page, idempotency keys, webhook inbox); `orders-svc`; cooperative portal (through the inventory API); notifications | C1 to C6 |
| Data | 64 cell Postgres clusters behind PgBouncer; catalog Postgres with global read replicas; escrow ledger on consensus-replicated SQL across 3 regions; Redis Cluster cache plus L1; per-region Redis gates; OpenSearch; object storage | C2 to C5 |
| Async | outbox in each database, CDC, regional Kafka with mirroring; the Postgres jobs table for in-transaction jobs such as reservation expiry; task workers; DLQs | C1, C2, C4 |
| Observability | SLOs with multi-window burn-rate alerts; **invariant monitors** (issued ≤ on_hand; orders ≤ shelf); per-layer attempt headers; hot-key detection; replica lag; pool saturation; a **writer allowlist alarm** | C1 to C6 |
| Multi-region | 4 regions, 64 cells; home-cell routing; escrow quotas with fencing epochs; RPO 0 within a region and about 2 s or less across regions (illustrative design choices) | C5 |

**Results.** The re-run of GD-01 on Thursday 15 March 2029, with the bridge deleted and grants locked down: in-south evacuated in 10 minutes, checkout success **99.81%**, p99 **870 ms**, oversell **0**. Ajay's "forgotten paths" pass found two more writers in staging (both test fixtures with production grants), and both were removed before the day. Bhavani drank three coffees. A good day.

### The twelve design principles

At 16:00 on Saturday, Janaki turns the whiteboard into a list. Each principle carries the chapter that taught it.

1. **Let the database enforce invariants** (guarded updates, constraints), not application arithmetic. *(C1, C2)*
2. **No network calls inside a transaction;** keep transactions in milliseconds. *(C1)*
3. **Every write path is a product with one owner.** No back doors. *(C1, C6)*
4. **Correctness reads go to the primary;** replicas are for reads that tolerate lag. *(C2)*
5. **Cache what's shared; key on what varies; collapse misses; never `DEL` hot keys.** *(C2, C3)*
6. **Do the connection and Little's-law maths before you autoscale.** *(C1, C3)*
7. **Put a gate in front of the truth:** a cheap "no" first, the authoritative record behind. *(C3)*
8. **Retry at one layer,** with jitter, budgets and deadlines. *(C4)*
9. **Strong consistency where money and stock live; eventual where browsing lives.** Write the map down. *(C4)*
10. **Leases expire; fencing tokens enforce.** No override epochs. *(C5, C6)*
11. **Shed by criticality** to protect checkout's goodput. *(C5)*
12. **Rehearse:** load tests in CI, game days with abort conditions, invariant alarms against independent truth. *(C1 to C6)*

### The journey in one table

| Ch | Users | Peak RPS | Mistake | Fix that created the next problem | Oversold |
|---|---|---|---|---|---|
| 1 | 4,800 | 45 | Lost update, a network call inside the transaction, the admin form | Single inventory row → hot row | 63 |
| 2 | 150K | 4,200 origin | All reads to a lagging replica; origin image URLs | Cache with fixed-TTL warm-up; per-thread connections | 0 (304 duplicates) |
| 3 | 1.15M | 38,000 origin | `DEL` avalanche, pool maths, hot row | Services with per-team retries; a featured hot key | 0 |
| 4 | 11.5M | 310,000 gateway | 27× retry storm on a hot key | Single region | 0 |
| 5 | 112M | 3.8M edge | Lease without a fence: split brain | A temporary compat bridge | 9,400 |
| 6 | 112M | 420,000 (game day) | Forgotten absolute-value writer | Deleted; writer allowlist | 212 (caught) |

Ajay reads down the last column and then up the "Mistake" column. "Every one of these," he says, "is the question from Chapter 1. Who is allowed to write the stock number, and how?"

Nobody argues.

## 6 · Wait, why this? Rapid-fire questions

### Q1. "Why run chaos in production at all, if it found this by breaking things?" (Bhavani)

**Reasoning and trade-offs:** Because it found it on a Thursday, with a hypothesis, a 25% blast radius, abort conditions and the whole team watching, and not on Utsav day with 9.5 million people. The principles of chaos engineering say exactly this: build a hypothesis around steady state, vary real-world events, run in production, and minimise blast radius. Staging would never have found this bug: it had no 72 hours of real imports in the topic, no live cooperative upload at 11:30, and no real offset store in the evacuated region. The 212 oversold orders were the cost of the lesson; the alternative was finding it during a sale. **Staging-only wins** for experiments with irreversible effects you can't bound, such as anything that moves money outside your own systems.

### Q2. "Why do contributing factors matter more than a root cause?" (Janaki)

**Reasoning and trade-offs:** Because there wasn't one cause. The bridge, the absolute writes, the override epoch, the offset store's location, the self-consistent invariant and the never-closed ticket: remove any one and nothing happens. A single "root cause" picks one of those, usually the last human action ("the CSV upload"), and blames it, and the other five stay in production. Listing contributing factors produces six fixes instead of one, and keeps the post-mortem blameless: Kanchana's correct file is a factor only in the sense that it was on time. The SRE track covers the method; [see it there](#sre-postmortems-chaos/h-contributing-factors-not-a-root-cause). **A single root cause is enough** for a simple, local bug with one fix and no system behind it.

### Q3. "Why didn't the 5-second ledger invariant catch it?" (Ajay)

**Reasoning and trade-offs:** Because the bridge's corrections raised `on_hand` together with the pool balances, so the ledger agreed with itself: issued 1,140, on_hand 1,140. A self-consistency check can only find bugs that break the ledger's own arithmetic. It can't find a ledger that is consistently wrong. Only the independent check, the cooperative's shelf count, disagreed, and only once sales passed physical stock. The lessons: an invariant must compare against an **independent** source of truth, and `on_hand` may change only through `inventory-svc`, so the ledger can't be inflated in the first place. **A self-consistency check is enough** only when there is exactly one writer, which is the whole point.

### Q4. "Would one big ledger database have avoided all of this?" (Prabhu)

**Reasoning and trade-offs:** No. The bug was a second writer, not the data store. The bridge would have written to one big database just as happily, with the same phantom increments, and a single store would have made the oversell global instead of regional. Any store with two writers drifts: C1's admin form, C6's bridge. The fix is ownership (one writer, enforced by grants), not topology. **A single store wins** on other grounds, simplicity and strong global consistency at low volume, but it doesn't solve this.

## 7 · The cliffhanger

**Saturday 20 January 2029, 21:40, Coorg.** Rain on the estate roof. Dinner is over. The whiteboards are photographed. Ajay has started a new notebook; its first page is blank except for the title, *Things That Will Bite Us, Vol. 2*.

Shyam stands up with his phone, and nobody panics, which is growth.

"The partnership," he says. "I can tell you now. **Haat Live.** We livestream the next Drop: Kanchana's looms, Yuvan unboxing, and you buy along with the stream. Our partner is **Chitra**, a creator video platform. Their engineers told me something at lunch. They said a live final once pulled more viewers than their CDN contract allowed."

Bhavani puts down her coffee. "Whose pager is that?"

Prabhu: "Theirs. Thank God."

Janaki opens the partner's draft capacity note on the big screen.

```plaintext
Haat Live · partner capacity note (draft)
  expected concurrent viewers      2.5M   (buy-along: 1 checkout per 400 viewers)
  checkout bursts                  6,250 reserves in 10 s after each "Buy now" cue
  video egress (partner side)      not our problem … yet
```

Ajay does the arithmetic out loud: 2.5 million ÷ 400 = 6,250 reserves, landing in ten seconds every time a presenter says "Buy now". That's 625 a second on one SKU, synchronised by a video stream. Haat can handle that; C3's buckets do 4,000 a second.

What Haat can't see is the other side: 2.5 million people watching video at once. That's somebody else's chapter.

Kanchana's voice note arrives at 21:52, mostly laughing. "Live? On video? Then we'll weave on camera. We wove two hundred once. Let them watch us weave."

**→ Next season: [Season 2 · Chapter 1](#sc-s2-c1)**

## The maths, step by step

**1. Thursday traffic.** 250,000 + 128,000 + 26,000 + 9,000 + 7,000 = **420,000/s**. Reads 250,000 + 128,000 = 378,000; writes 26,000 + 9,000 + 7,000 = 42,000; 378,000 ÷ 42,000 = **9:1**. Origin 128,000 + 26,000 + 9,000 + 7,000 = **170,000/s**.

**2. Blast radius.** 16 ÷ 64 = **25%** of users.

**3. in-west after the drain.** in-west's 24 cells take 40 cells' worth of users: 41% × (24 + 16) ÷ 24 = 41% × 1.667 = **68.3%**, under the 85% shedding threshold, so nothing was shed.

**4. Phantom units.** Replay: 32 SKUs, sum of Monday values = **3,560**, an average of 3,560 ÷ 32 = 111.25. Upload: 5 SKUs = **620**, average 124. Total 3,560 + 620 = **4,180** on 32 + 5 = **37** SKUs. Bridge units since 11:00: 4,180 phantom + 235 real = **4,415**. Rows: 4,415 ÷ 1,118 = about 3.9 units per row, under the 16-unit cap.

**5. Replay duration.** 1,118 rows × about 1.3 s = 1,453 s ≈ **24 minutes**: 11:16:41 to about 11:41.

**6. sku 50210.** Shelf 640 (true). Ledger on_hand 640 + 500 phantom = **1,140**. Committed 702; oversold 702 − 640 = **62**.

**7. Oversell rate.** 212 orders ÷ 6 minutes (11:36 to 11:42) = **35.3 per minute**.

**8. Detection lag.** The 5-minute check covers orders to the last 5-minute boundary. First oversale 11:36; 11:37:05 run covers to 11:35:00 (clean); 11:42:05 run covers to 11:40:00 (caught). Lag about **6 minutes**. With the Phase B 60 s independent check: worst case about 35.3 × 1 = **35** orders, and with a 30 s check about **18**.

**9. Writer share.** C5's audit: 412 ÷ 1,840,000,412 = about **0.00002%** of writes. In 28 minutes on game day the bridge wrote 1,118 rows, 2.7 times its whole previous month.

**10. The override epoch.** 2^63 − 1 = **9,223,372,036,854,775,807**, the largest signed 64-bit integer. Every real epoch (57 today) is smaller, so `fence_epoch <= :epoch` is always true.

**11. Haat Live.** 2,500,000 ÷ 400 = **6,250** reserves per cue; ÷ 10 s = **625/s** on one SKU. Against C3's 16 buckets × 250/s = 4,000/s: 625 ÷ 4,000 = **16%** of one SKU's ceiling.

**12. The whole journey.** Peak RPS: 3,800,000 ÷ 45 = about **84,444×** in about 32 months. Cost: $3.9M ÷ $230 = about **16,957×** (illustrative). Users: 112,000,000 ÷ 4,800 = about **23,333×**. Oversold over the season: 63 + 0 + 0 + 0 + 9,400 + 212 = **9,675** units.

## In plain English

A family in Mysuru fits a smart new lock on the front door, with a code, a log of every entry and an alarm. Everyone feels safer. But grandmother still keeps a back-door key under the tulsi pot "for the milkman", as she has for twenty years. The milkman is trustworthy. One morning the family goes away for a day, a relative house-sits, finds the key, lets in a cousin, who lets in a friend, and the new lock's log shows nothing wrong at all, because nobody used the front door. The fix isn't a better front lock. It's walking round the house, listing every door, and bricking up the ones you don't need.

Where it breaks: a house has two doors you can see from the garden. Software back doors are invisible until you list every writer, by searching code and database grants. And unlike grandmother, a forgotten service never mentions it has a key.

## Edge cases and exceptions

- **Database grants stop writes through the database, not around it.** Someone with storage-level access, a restored backup or a logical-replication target can still change data. Protect those paths too.
- **Compare-and-set rejects honest stocktakes during busy hours,** because `on_hand` moved between the count and the upload. Those go to a human queue; staff it.
- **A writer allowlist needs care at deploy time.** A renamed service looks like a new writer and pages someone at 3 a.m. Allowlist by role, not by pod name.
- **Independent invariants need an independent source.** If the cooperative's shelf count is itself typed into Haat's systems by the same import, it isn't independent.
- **Game days can harm real customers.** 212 people got the wrong news. Bound the blast radius, have the abort ready, and plan the apology before you start.
- **Expiring "temporary" tickets creates pressure to rename them "permanent".** Review the label, not just the date.
- **Cells and fences don't protect against a writer that is allowed.** Every mechanism in this season assumes the writer list is correct. That is why principle 3 exists.

## How to use this in an interview

This chapter is the end of a flash-sale interview: "what could still go wrong?", "how would you test it?", and "walk me through the whole design". It's also the source of the best closing question you can ask yourself out loud.

**Things to say:**

1. "The invariant is 'never sell more than we have'. I'd name the single service allowed to write stock and enforce it with database grants, not convention."
2. "No absolute writes to stock from anywhere. Changes are deltas or compare-and-set, with idempotency keys."
3. "I'd check invariants against an independent source, such as shelf counts, not just the ledger against itself."
4. "I'd run game days with a written steady state, hypothesis, blast radius and abort conditions, and each one would start by listing every writer to every critical table."
5. "Post-mortems list contributing factors, blamelessly. One root cause gets you one fix; six factors get you six."

| Red flag | Strong answer |
|---|---|
| A blameful post-mortem: "the cooperative uploaded a bad file". | "The file was correct. The system turned absolute values into deltas after a cache reset; here are the six factors." |
| "Admin override" paths with no audit. | "Break-glass only: two-person approval, time-boxed, audited, and an alert every time it's used." |
| Chaos testing with no abort conditions. | "Steady state, hypothesis, a 25% blast radius, four abort conditions and a person with the key." |

**Bar-raiser follow-up.** *"You've made `inventory-svc` the only writer. It's now the most critical service you have. How do you stop it becoming a single point of failure, or a bottleneck for every team?"*

**Answer:** One *owner* of writes isn't one *instance*. `inventory-svc` runs per region, sells from regional quotas locally, and degrades to "sold out" rather than overselling when the ledger is unreachable. Its write API is small (reserve, release, confirm, adjust) and versioned, so teams don't need to change it to build features; they read stock through events and read models. It gets the strictest deploy policy in the company: one cell first, automatic rollback on any invariant alarm. And the write-through-one-owner rule is what lets every other team move fast, because nothing else can corrupt stock.

### The 45-minute answer: "Design a flash-sale marketplace"

| Minutes | What to cover | From |
|---|---|---|
| 0 to 5 | Requirements and invariants: never oversell, one per person, fairness, and the rest of the site stays up | C1, C2 |
| 5 to 10 | The numbers: concurrency, RPS split by type, read/write ratio, the hot-SKU attempt rate, bandwidth | C1 to C5 |
| 10 to 20 | High-level design: edge (CDN, waiting room), gateway, catalog and search (eventual), inventory (strong), checkout saga, payments with idempotency | C2 to C4 |
| 20 to 35 | Deep dives: inventory correctness (guarded update, constraints, reserve and expire); the hot row (buckets plus gate); the herd (coalescing, SWR); hot keys and retries (one layer, budgets) | C1, C3, C4 |
| 35 to 42 | Multi-region: quota escrow with fencing, cells; failure modes and shedding | C5 |
| 42 to 45 | Observability (invariant alarms against independent truth), rehearsals, a single stock writer, and what you'd build first | C6 |

End with the question this season is built on: *"Who is allowed to write the stock number, and how?"* Then answer it.

## Mini-challenges

> **Mini-challenge:** A CSV row says `available = 640`. The bridge's cache is empty, so it reads the row as an increment from zero. If the true previous value was 610, how many phantom units does that one row create? On game day, 32 replayed SKUs had Monday values averaging 111.25. How many phantom units did the replay create?

<details><summary>Answer</summary>

Read from zero, the row adds 640. The correct delta was 640 − 610 = 30. So the phantom units are 640 − 30 = **610**: exactly the true previous value. That's the general rule: an absolute value read as an increment from an empty cache inflates stock by whatever the value *was*. For the replay: 32 × 111.25 = **3,560** phantom units. Add the 5 never-seen SKUs from the 11:30 upload, 620 units, and the total is 4,180. Notice that the error grows with the size of the stock, not with the size of the change.

</details>

> **Mini-challenge:** Draining 16 of 64 cells moves 25% of users into in-west's 24 cells. If in-west had been running at 55% utilisation instead of 41% that morning, what would its utilisation be after the drain, and what would happen? At what starting utilisation does the drain just hit the 85% shedding threshold?

<details><summary>Answer</summary>

After the drain, in-west serves 40 cells' worth of users with 24 cells' capacity: 55% × 40 ÷ 24 = **91.7%**. That's above the 85% threshold, so gateways would start shedding SHEDDABLE traffic (recommendations, badges), then SHEDDABLE_PLUS browse if needed. Checkout would be protected, but the hypothesis "p99 under 1.2 s" would probably fail. The break-even start is 85% × 24 ÷ 40 = **51%**. Any game day that evacuates in-south when in-west is above 51% should expect shedding, and the plan should say so.

</details>

> **Mini-challenge:** Phantom units sell at about 35 orders a minute. The old shortfall check ran every 5 minutes over orders up to the last 5-minute boundary. What is the worst-case number of oversold orders before detection? How many with Phase B's 60-second independent check, and with a 30-second one?

<details><summary>Answer</summary>

With a 5-minute check that covers up to the last boundary, an oversale just after a boundary can wait up to 5 minutes for the window to close plus up to 5 minutes for the next run: worst case about 10 minutes, so 35 × 10 = **350** orders. If the check saw orders right up to its run time, the worst case would be 35 × 5 = **175**; game day's 6-minute gap gave **212**. With a 60 s check: about 35 × 1 = **35**. With a 30 s check: about 35 × 0.5 ≈ **18**. Faster checks shrink the damage linearly, but only an independent source makes them catch this class of bug at all.

</details>

## Check your understanding

1. **Recall: what four things must a game day define before it starts?**

<details><summary>Answer</summary>

A steady state (here: checkout success 99.93%, p99 690 ms, oversell 0), a hypothesis about how the system behaves under the experiment, a bounded blast radius (16 of 64 cells, 25% of users), and abort conditions with someone empowered to press the button. Haat added a fifth after GD-01: a list of every writer to every critical table, tried in staging first.

</details>

2. **Recall: why did the C5 ledger invariant stay green while 4,180 phantom units appeared?**

<details><summary>Answer</summary>

The bridge's corrections raised the SKU's `on_hand` and a pool balance together, so Σ pool balances + Σ consumed still equalled on_hand. The ledger was self-consistent and wrong. Only the independent fulfilment-shortfall check, which compares orders with the cooperative's physical shelf count, could see it, and only after sales passed physical stock.

</details>

3. **What happens if `compat-bridge` had persisted its last-seen cache in the same Kafka topic as its offsets, but the override epoch stayed?**

<details><summary>Answer</summary>

This replay wouldn't have created phantom stock, because deltas would be computed from the right previous values. But the override epoch would still bypass the fence, and the bridge would still be a second writer converting absolute values. The next bug in that translation, a skipped event or a duplicate, would inflate stock just as silently. Fixing one factor removes this incident, not the class.

</details>

4. **What happens if a cooperative uploads the same CSV twice, by accident, after Phase B?**

<details><summary>Answer</summary>

Nothing changes the second time. Each row carries an idempotency key (`coop-118:2029-01-22:row-17`), which is unique in `stock_adjustments`, so the duplicate is recognised and returns the first result. Even without the key, compare-and-set would fail: the second "set to 655 if 640" finds 655, updates 0 rows, and goes to a human queue instead of adding stock.

</details>

5. **Which would you choose for cooperative stocktakes: a blind `SET on_hand = X`, a relative delta, or compare-and-set? Why?**

<details><summary>Answer</summary>

Compare-and-set for stocktakes, deltas for everything else. A stocktake is naturally absolute ("we have 655"), so compare-and-set keeps that meaning while refusing to overwrite a change it didn't know about. A blind set is C1's lost update. Deltas suit reserves and returns, where the change is what you know. Either way, through `inventory-svc` only.

</details>

6. **Which would you choose: a game day in production with a 25% blast radius, or a full-region failover rehearsal in staging only? Why?**

<details><summary>Answer</summary>

Production, with a bounded blast radius and abort conditions, for anything whose state and traffic staging can't reproduce. This bug needed 72 hours of real imports, a live cooperative upload and a real offset store in the evacuated region. Staging-only is right for irreversible experiments, such as anything that moves money outside your systems, or when you can't bound the impact.

</details>

7. **Quick calculation: in-west runs 24 cells at 41% utilisation. All 16 in-south cells drain into it. What is in-west's utilisation afterwards?**

<details><summary>Answer</summary>

in-west now serves the users of 24 + 16 = 40 cells with the capacity of 24: 41% × 40 ÷ 24 = 41% × 1.667 = **68.3%**. That's under the 85% shedding threshold, so no traffic was shed, which matches the passing p99 of 840 ms during the drain.

</details>

8. **Quick calculation: Haat Live expects 2.5M concurrent viewers and 1 checkout per 400 viewers within 10 s of each "Buy now" cue. What is the reserve rate on that SKU, and what share of C3's 16-bucket ceiling is it?**

<details><summary>Answer</summary>

2,500,000 ÷ 400 = **6,250 reserves** per cue. Over 10 s that's **625/s**. C3's 16 buckets at 250/s each give 4,000/s, so 625 ÷ 4,000 = **16%** of one SKU's ceiling. Haat's side is comfortable. The hard part is the partner's: 2.5 million simultaneous video streams.

</details>

## Key takeaways

- The scariest writer to your most important table is the one nobody remembers. List every writer, then keep it at one, enforced by database grants.
- Never write absolute values to shared counters from a side path. Use deltas or compare-and-set, with idempotency keys.
- A safety mechanism with an override is a skeleton key. Make bypasses audited, time-boxed and loud.
- An invariant that checks a system against itself can't see a consistently wrong system. Compare against independent truth.
- Game days work: steady state, hypothesis, bounded blast radius, abort conditions, and a pass for forgotten paths.
- Post-mortems list contributing factors, blamelessly. The person whose action triggered it is thanked, not blamed.
- The whole season is one question: who is allowed to write the stock number, and how?

## What next?

- **Next:** [Season 2 · Chapter 1](#sc-s2-c1): a creator video platform, a 4 GB upload, and a web worker running ffmpeg.
- **Deep dive:**
  - [The drop-day runbook](#sd-case-flash-sale/h-the-drop-day-runbook)
  - [Burn-rate alerts](#sre-burn-rate)
  - [Steady state, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions)
  - [The 45-minute interview framework](#sd-interview-framework)
- **Challenge the team:**
  - How many writers does your most important table have today? How would you prove the answer, rather than remember it?
  - Name one "temporary" thing in your production system that is older than a year. What would happen if it restarted from nothing?
- **Jump to season:** [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- https://principlesofchaos.org/
- https://blog.cloudflare.com/18-november-2025-outage/ (war story: a side-path file takes down the hot path)
- https://about.gitlab.com/blog/2017/02/10/postmortem-of-database-outage-of-january-31/ (war story: manual operations and untested recovery)
- https://www.postgresql.org/docs/current/logicaldecoding-explanation.html
- https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html
- https://www.postgresql.org/docs/current/transaction-iso.html
- https://docs.aws.amazon.com/wellarchitected/latest/reducing-scope-of-impact-with-cell-based-architecture/what-is-a-cell-based-architecture.html
