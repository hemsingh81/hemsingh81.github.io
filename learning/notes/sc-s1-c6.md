---
title: Haat · Ch 6 · The back door
track: The Scale Chronicles
date: 2026-12-15
summary: A chaos game day switches off a whole region. It finds an old "temporary" bridge that still writes stock and oversells 212 orders in six minutes. An offsite in Coorg then turns three years of problems into one final design, twelve design rules and a 45-minute interview answer.
---

In the season finale, the team breaks its own system on purpose to see if it holds. You'll learn how to test safely, and how forgotten code can hurt you.

## Learning objectives

After reading this page, you'll be able to:

- Plan a safe failure test, with a prediction and a point where you stop.
- Explain why a check can agree with itself and still be wrong.
- Find every program that writes to your most important data.
- List all the causes of an incident without blaming people.
- Present the whole season as one design in an interview.

## In short

Here's the whole chapter in brief. A **game day** is a planned test where you break things on purpose.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Haat now runs in four regions and 64 cells. It has a fenced stock allocator and an escrow ledger. These make C5's split-brain (two leaders at once) impossible.

To prove it, the team runs a **chaos game day** (breaking things on purpose to test). They switch off the whole in-south region, live, on a normal Thursday.

Moving out of the region works. But it also moves a forgotten service, `compat-bridge`. It was built in 2027 as a "temporary" way to keep the cooperatives' old stock import working.

Then this happens:

- The bridge loses its saved position.
- It reads three days of imports again from the start.
- It turns full stock numbers into added amounts.
- It carries a fixed "admin override" epoch, so the C5 fence lets it through.
- The ledger agrees with itself, so its own check stays green.
- 4,180 units that do not exist appear across 37 SKUs (product codes).
- 212 orders are oversold before a separate shelf-count check raises an alarm, six minutes later.

The fix:

- only one program writes stock, and the database enforces this;
- an alarm if any other program writes;
- checks against real data from outside the system;
- "temporary" tickets that expire.

Then the offsite turns three years of incidents into one design plan.

| Scale card | Value |
|---|---|
| Users | 112M registered; Thursday DAU (daily active users) about 8.6M |
| Peak RPS (requests per second) | about 420,000 at the edge (a normal Thursday) |
| Data | orders about 2.0B rows / 5.9 TB in 64 cell clusters; escrow ledger for 41,000 SKUs |
| Latency target (speed) | checkout success at least 99.5% and p99 under 1.2 s during the test |
| Monthly cost | about $3.9M (illustrative) |

> **Related tracks:** [Game days](#sre-postmortems-chaos/h-gamedays) · [Steady state, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions) · [Contributing factors, not a root cause](#sre-postmortems-chaos/h-contributing-factors-not-a-root-cause) · [The interview framework](#sd-interview-framework)

## Words you need

| Word | Simple meaning |
|---|---|
| Game day | A planned test where the team breaks something on purpose |
| Steady state | What "normal" looks like, in numbers |
| Hypothesis | What you expect to happen |
| Blast radius | How many users a failure can affect |
| Abort condition | A sign that means "stop the test now" |
| Drain | Move users away from servers before switching them off |
| Ledger | The one record of all stock pools |
| Epoch / fence | A rising number. Storage refuses writes with an old number. |
| Override | A way to skip a safety check |
| Offset | A saved bookmark: how far a program has read in a queue |
| CDC | Sending every database change as a message |
| Delta | The change amount, like +5 or -2 |
| Phantom units | Stock that exists in the computer but not on the shelf |
| Compare-and-set | "Change it to X only if it is still Y" |
| Invariant | A fact that must always be true |

## Previously on Haat

Here's what happened at Haat's global sale.

Utsav Global sold 259,400 pairs of a 250,000-pair shoe.

- A network fault cut Mumbai off from the voters.
- A standby (backup) took the allocator's lease (permission to lead).
- For 94 seconds, two leaders gave out stock from the same reserve.
- This happened because a lease was treated as proof of leadership, and grants had no fencing token.

Phase B fixed this:

- every stock move goes into an escrow ledger that is copied by consensus (most copies must agree);
- every grant is fenced with an epoch, at the ledger and at each region;
- users are split into 64 cells (separate copies of the system);
- 1.9 billion orders moved into the cells with no planned downtime.

Three days later, Bhavani's writer-audit screen showed a second writer to stock: `compat-bridge`. It made 412 writes in 30 days. Its ticket was HAAT-4471, "temporary", open for 23 months. She wrote: *after the game day*.

Then the board asked for a chaos game day: switch off in-south, live, on Thursday.

## 1 · The scene and the scale numbers

It's a normal Thursday, chosen on purpose. See what the team expects from the test.

**Thursday 18 January 2029, 10:58 IST. The Drop Room, Bengaluru.**

For once nobody is running around. The board observer sits at the side table with a notebook. Shyam sits next to the observer with folded hands, because Bhavani asked him to sit on them. The big screen shows one document: **Game Day GD-01: Evacuate in-south**.

Bhavani reads it aloud, the way a station master reads the day's orders.

"Normal state, recorded at 10:58. Checkout success 99.93%. Checkout p99 690 milliseconds. Oversell zero.

Our prediction: we move all 16 in-south cells into in-west over 10 minutes. We also switch off the in-south standby allocator and the in-south Redis. Checkout success stays at or above 99.5%. p99 stays under 1.2 seconds. Oversell stays at zero."

"Abort conditions," Prabhu says.

"Any `EscrowInvariantViolation`. Any `FulfilmentShortfall` (we promised more than the shelf has). Checkout success under 99% for one minute. p99 over 2 seconds for three minutes. If any one happens, I press the button."

She taps a red key on the console. It is a real key; Ajay 3D-printed it. "This is my third coffee," she adds. "That makes it a good day."

Ajay has his notebook open at a page titled *GD-01, things I'd break*. The first line is *compat-bridge?* He wanted to ask about it on Monday. He decides to ask after the test.

| Metric | Value |
|---|---|
| Users | 112M registered; Thursday DAU about **8.6M** |
| Edge RPS (normal Thursday) | about **420,000** in total. Edge-made pages 250,000. API reads 128,000. Cart writes 26,000. Reserve attempts 9,000. Checkout, payments and order status 7,000. |
| Regional origin RPS (main servers) | 128,000 + 26,000 + 9,000 + 7,000 = **170,000** |
| Read/write ratio | 378,000 : 42,000 = **9:1** at the edge |
| Data | orders about 2.0B rows / 5.9 TB in 64 cell clusters; ledger for 41,000 SKUs; `inventory_legacy` 1,900 rows across 40 cooperatives |
| Payload sizes | product JSON 11 KB; a cooperative's weekly CSV file about 9 KB (180 rows); a grant row under 1 KB |
| Bandwidth | CDN (cache servers): 24,000 full loads/s × 1.7 MB = 40.8 GB/s ≈ **326 Gbit/s**. Origin: 170,000 × 11 KB ≈ **15 Gbit/s** |
| Latency SLO (speed target) | edge page p99 380 ms; checkout API p99 900 ms (game day stops if 2 s for 3 minutes) |
| Availability SLO (uptime target) | checkout 99.99%, browse 99.95% |
| Normal state before the test | checkout success **99.93%**; checkout p99 **690 ms**; oversell **0** |
| Prediction | switching off in-south keeps checkout success **≥ 99.5%**, p99 **< 1.2 s**, oversell **0** |
| Blast radius | in-south's 16 cells, 16/64 = **25% of users**, moved to in-west over 10 minutes |
| in-west load | 24 cells about 41% busy; after the move about **68%**, under the 85% line where load shedding (dropping requests) starts |
| Abort conditions | any `EscrowInvariantViolation` or `FulfilmentShortfall`; checkout success < 99%; p99 > 2 s for 3 minutes |
| Team | 260 engineers, 34 teams; 14 SLO burn-rate alerts (alerts when errors come too fast) on Bhavani's phone |
| Monthly cost | about $3.9M (illustrative) |

**The business goal.** The board will sign Haat's biggest partnership only if Haat can show that losing a region causes no problem. The observer's notebook has one title: *Does it hold?*

## 2 · The architecture before it breaks

This is the design from the last chapter, just before the test.

The design is the same as in C5:

- an edge (servers close to users) with a waiting room and load shedding;
- a cell router;
- 64 cells in four regions;
- a fenced allocator;
- an escrow ledger on a SQL store that uses Raft (a method for servers to agree), across three voting regions.

Everything that sells stock goes through `inventory-svc` and the ledger. Almost everything.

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

1. Twice a week, on Monday and Thursday at 11:30, Kanchana's team uploads the cooperative's CSV file (`sku, on_hand, available`). They use `/admin/legacy/inventory/import/` in `core`. This screen was built in 2027, before `inventory-svc` existed.
2. The import writes **absolute values** (the full number, not the change): `UPDATE inventory_legacy SET available = :v WHERE sku_id = :sku AND available IS DISTINCT FROM :v`. Rows that did not change are skipped.
3. CDC sends each changed row to the Kafka topic (message channel) `legacy.inventory`. Messages are kept for 72 hours.
4. `compat-bridge` reads them. It does this for the **37 cooperative SKUs that are live on Haat**:
   - it works out `delta = new − last_seen[sku]` (the change);
   - it sends the change to the ledger as a **stocktake correction** (fix after counting stock);
   - it splits it by regional demand into rows of at most 16 units (a speed limit from 2027);
   - it sends about one row every 1.3 s.
5. A stocktake correction raises the SKU's `on_hand` and one pool's balance together. So the ledger stays balanced.
6. Corrections carry epoch **9223372036854775807**.

That last number has a story. In December 2028, C5's fence went live. The bridge's corrections started being refused, because they had no epoch.

The migration deadline was only days away. So a platform engineer gave the bridge the largest 64-bit whole number, so it would "always win". The engineer left a comment: *temporary until HAAT-4471 closes*.

It was a sensible quick fix for a temporary service. The service was 23 months old.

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

Each line is reasonable on its own. Together they rest on three guesses. The game day will test all three at once:

- the offset store (where the bridge saves its bookmark) never disappears;
- the cache is never empty;
- the override is never used by accident.

## 3 · The mistake and the war room

The test starts. You'll see the mistake, the timeline and the war room.

A war room is the emergency meeting where the team solves a live problem.

### The mistake

A **second writer to stock** stayed alive for 23 months, next to the one everyone knew about.

- It used absolute values from a CSV file. This is C1's first and oldest mistake.
- It turned them into changes using a cache held in memory.
- It had a master key that opened the C5 fence.

In 2027, `inventory-svc` took over. The old table was renamed `inventory_legacy` and kept "read-only for reports". That was only a promise in a ticket. The database did not enforce it, and the import kept writing to the table.

Nobody did anything unreasonable.

- The bridge was the right choice during the rushed 2027 migration.
- The override epoch was a practical quick fix under a December deadline.
- The game-day plan listed every service in in-south. `compat-bridge` was on the list as "core-legacy, stateless, safe to reschedule" (stateless means it saves nothing). That was true of its code, but false of its saved data.

The ticket simply never closed.

The system also allowed one more thing. In 2027, Shyam approved keeping the old admin screen "for the cooperatives". His own `/admin` superuser account (all rights) from Chapter 1 was also never removed.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 10:58 | Checks before the test. Normal state recorded. Bhavani's third coffee of the day: "a good day". |
| 11:00 | Test starts: move users out of in-south cells 1 to 4. |
| 11:10 | All 16 in-south cells moved to in-west. p99 840 ms. On track. `compat-bridge` is restarted in in-west, still using the in-south Redis. |
| 11:12 | Planned switch-off: the in-south standby allocator and the in-south Redis. |
| 11:12:04 | `compat-bridge`: cannot connect to the offset store. Trying again. |
| 11:16:40 | The health check fails 3 times; the pod (running copy) restarts. Log: `offset store unavailable; starting from earliest`. |
| 11:17 to 11:41 | The bridge reads 3 days of messages again with an empty cache: **+3,560 phantom units** (stock that does not exist) on 32 SKUs. |
| 11:30:02 | `POST /admin/legacy/inventory/import/ user=kanchana.coop`: 180 rows. 5 live SKUs not seen in the re-read are counted as additions from zero: **+620 units**. |
| 11:36 | The first phantom units sell. Orders are now more than the real stock on one SKU. |
| 11:37:05 | The `FulfilmentShortfall` check runs on orders up to 11:35:00. Clean. |
| 11:42:05 | Alarm: `FulfilmentShortfall sku=50210 (Pochampally ikat stole) committed=702 shelf=640`. The ledger shows 1,140 issued and 1,140 on hand. |
| 11:43 | **Shyam, to the room:** "Is this… part of the test?" Bhavani: "It is now." |
| 11:44 | Stop the test. Move users back. Pause selling the 37 SKUs. `compat-bridge` set to 0 copies. |
| 11:48 | Oversold count: **212 orders** on 19 SKUs. |
| 11:55 | Back to normal: checkout success 99.92%. |
| 12:30 | Root cause written down, with the other causes. |

### The war room

```plaintext
#gameday-gd01 (created 10:45)

[TRIGGERED] FulfilmentShortfall · sku=50210 committed=702 shelf=640 · ABORT CONDITION
Service: inventory · Urgency: high · 11:42:05 IST · Assigned: bhavani.menon
Note: escrow invariant GREEN (issued 1,140 = on_hand 1,140)

bhavani.menon   11:42  a stop condition is met. I am pressing the key. undo the move, pause
                       selling on every SKU in that check. nobody "fix" stock by hand
shyam.k         11:43  Is this... part of the test?
bhavani.menon   11:43  it is now.
prabhu.rao      11:43  ledger check is green and shelf check is red. the ledger agrees
                       with itself but not with the shelf. something raised on_hand
ajay.nair       11:44  compat-bridge restarted at 11:16 from EARLIEST. it was on my list.
                       I was going to ask after the test
bhavani.menon   11:44  that is why we do this on a thursday. set it to 0 copies. now
janaki.iyer     11:44  bridge at 0 replicas. 37 SKUs paused
prabhu.rao      11:45  before anyone asks: allocator has one leader, epoch 57, zero old
                       grants refused. it is not my split brain. I checked twice
ajay.nair       11:46  "Three years, two hundred and sixty engineers, sixty-four cells, and
                       we oversold handmade stoles with an absolute-value write. Somewhere
                       the Chapter 1 code is laughing at us."
janaki.iyer     11:46  it is not laughing. it is forty-three lines long, and it is proud.
bhavani.menon   11:47  no more coffee for now. counting orders above shelf stock
bhavani.menon   11:48  212 orders over real stock, 19 SKUs. keeping things paused
[voice note] kanchana.coop  11:52  (0:21)
                       "Did my CSV do this? We counted six hundred and forty stoles this
                       morning. I counted them myself. We wove six hundred and forty."
```

## 4 · Live debugging

The team finds who wrote to the stock records, and why. It also rules out tempting theories.

**11:50. Prabhu:** "Rule one: no theories without a graph. Rule two: we prove it before we fix it. And a new rule three today: we say Kanchana's name only to thank her."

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

(The `writer` column came from C5's writer audit.) The bridge wrote 4,415 units since 11:00.

- 235 are real. These are true restock changes in today's CSV, such as 140 new stoles finished this week.
- The other **4,180** are phantom.

### Step 2 · Why did the bridge replay? (Ajay)

```plaintext
compat-bridge-7c9f  11:12:04  WARN  offset store in-south-redis:6379 connection refused (retrying)
compat-bridge-7c9f  11:16:40  ERROR liveness probe failed 3x; container restarting
compat-bridge-7c9f  11:16:40  INFO  offset store unavailable; starting from earliest
compat-bridge-7c9f  11:16:41  WARN  last_seen cache empty (0 SKUs); deltas computed from 0
compat-bridge-7c9f  11:16:41  INFO  replaying legacy.inventory from 2029-01-15T11:16:40+05:30
compat-bridge-7c9f  11:41:12  INFO  caught up; lag 0
```

What happened:

1. At 11:10 the test moved the pod to in-west. That was fine. It kept reading its offsets from the other region.
2. At 11:12 the planned switch-off of the in-south Redis removed its offsets **and** its saved last-seen values.
3. After four minutes of retries, the pod restarted. It chose "earliest" and an empty cache.

Monday's upload had changed 32 live SKUs. Read again from zero, each full Monday value was added as new stock: **3,560 units**. Today's upload then changed 5 live SKUs that Monday had not touched. The cache had never seen them: **620 units**.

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

Uploads ran for two years, every Monday and Thursday, on time. The cooperative did nothing new. The bridge did something it had never had to do before: start from nothing.

> **Wait, why this?** *"The fence worked in C5. 1,312 stale grants rejected. Why didn't it stop the bridge?"* — Ajay
>
> **Reasoning and trade-offs:** A fence is only as good as the epochs you let through, and this one had a master key.
> - **An override value is a way around the check.** `fence_epoch <= 9223372036854775807` is true for every possible epoch. The check ran on every correction and passed every time. The C5 fence did exactly what it was told.
> - **Safety checks need a "no way around" rule.** If configuration can skip a fence, something forgotten will one day use the skip. Put the rule where nobody can patch around it: here, the ledger refuses any epoch higher than the current leader's.
> - **And raise an alarm when someone tries.** A refused override should call a person, not only write a log. An attempt to skip the check is important information.
> - **When an override is acceptable:** emergency "break-glass" access that is logged, limited in time (hours), approved by two people, and alerts every time it is used. A fixed number written into a service's code is none of these.

### Step 4 · How many writers does stock really have? (Prabhu)

Prabhu searches all the code for statements that write to any stock table. He also lists every database role that is allowed to write one.

| # | Writer | Table | Documented? |
|---|---|---|---|
| 1 | `inventory-svc` (reserve, release, confirm) | `inventory_bucket`, `regional_quota` | yes |
| 2 | `allocator` via the escrow ledger | `escrow_pool`, `escrow_grants` | yes |
| 3 | `compat-bridge` (stocktake corrections) | `escrow_pool`, `escrow_grants` | no |
| 4 | `core-legacy` CSV import | `inventory_legacy` | no |
| 5 | `core-legacy` single-row edit screen | `inventory_legacy` | no |
| 6 | `restock_returns` cron (timed job) in `core` | `inventory_legacy` | no |
| 7 | `ops/fix_stock.py`, a 2026 runbook script | `inventory`, later `inventory_bucket` | no |
| 8 | Django `/admin` for superusers, including Shyam's account | `inventory_legacy` | no |

**Eight writers. Two documented.** Writers 4, 5, 6 and 8 all reached the ledger through writer 3. Writer 7 skipped even that.

"Rule two," Prabhu says quietly. "We prove it before we fix it. Here is the proof that we never knew what we had."

### Red herring: "The allocator split brain is back" (Prabhu)

A red herring is a clue that looks right but is wrong.

Prabhu first feared that his own C5 design had failed. He checked it before anyone else could:

- the lease history shows one holder all morning, `allocator-in-west-0`, **epoch 57**;
- the in-south standby was switched off at 11:12, as planned;
- old-epoch refusals since 11:00: **0**;
- every allocator grant in Step 1 is within the reserve.

**Ruled out.** "My design is innocent," he says. "Mine isn't the only design in the building."

### Red herring: "Kanchana's CSV had wrong numbers" (Shyam)

Shyam asks kindly if the upload had a typing mistake. Janaki opens the file. Row 17: `50210, 640, 640`. The cooperative counted 640 stoles by hand this morning, and the shelf check agrees. **The CSV was correct.** The bug was turning full values into changes after the cache was reset. **Ruled out.**

Bhavani calls Kanchana herself. "Your file was right. Your count was right. Our machine read it wrong. Thank you for counting." There is a long silence on the line, and then something close to a laugh.

### The root cause

| Source | Phantom units |
|---|---|
| Bridge reading 3 days of imports again (32 SKUs, from zero) | 3,560 |
| Today's upload read as additions (5 SKUs never seen) | 620 |
| **Total** | **4,180** across 37 SKUs |
| **Oversold orders** (11:36 to 11:42) | **212** across 19 SKUs |

For sku 50210 alone:

- Monday's value, 500, was read again from zero (+500 phantom).
- Today's real +140 took the ledger to 640 + 500 = **1,140**.
- 702 orders were taken against 640 on the shelf: **62** of the 212.

**Why the escrow invariant stayed green.** Corrections raise `on_hand` and a pool balance together. So "Σ pool balances + Σ consumed = on_hand" was still true (Σ means "the total of"). The ledger agreed with itself.

Only the **fulfilment shortfall** check compares with something the ledger does not control: the cooperative's shelf count. It runs every 5 minutes, on orders up to the last 5-minute mark. So the 11:37:05 run saw orders up to 11:35:00, before the first extra sale. The 11:42:05 run caught the problem.

**Contributing factors** (all the causes). Remove any one, and nothing happens:

1. a second writer to stock that stayed 23 months after it should have gone;
2. full values turned into changes through a cache in memory;
3. an override epoch that went around the fence;
4. an offset store in the region being switched off, with "earliest" as the backup choice;
5. a check that only compared the ledger with itself;
6. a game-day list that called a service with saved data "stateless".

## 5 · The two-phase fix

Phase A stops the damage. Phase B ends with one design for everything Haat learned.

> [!IMPORTANT]
> Know every program that can write stock. Keep only one, and let database permissions enforce it.

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 11:44 | Stop the test; move users back | Normal again by 11:55. The board observer writes "abort worked" in the notebook. |
| 11:44 | Pause selling the 37 SKUs | About 40 minutes of lost sales on those SKUs. |
| 11:44 | Set `compat-bridge` to 0 copies | Cooperative stock reports and the CSV import do not work until Monday. |
| 12:05 | Remove the override: the ledger now refuses any epoch higher than the current leader's | Any other forgotten override now fails loudly. That is what we want. |
| 12:20 | Reverse the 4,180 phantom units with logged, signed corrections through `inventory-svc` | A one-time script, checked by two people, run once. |
| 14:00 | 212 customers: refund or restock, plus a handwritten note from the cooperative | Kanchana insists on writing the notes. 212 of them, in Telugu and English. |

The 12:05 change is the smallest code change of the season:

```sql
-- escrow ledger: a correction may never claim more authority than the current leader
UPDATE escrow_pool
   SET balance = balance + :qty
 WHERE sku_id = :sku AND pool = :pool
   AND :epoch <= (SELECT current_epoch FROM leader_epoch WHERE name = 'allocator')
   AND fence_epoch <= :epoch;          -- override epochs now update 0 rows, and page
```

### Phase B · The permanent fix

**Friday 19 and Saturday 20 January 2029. A resort on a coffee estate in Coorg.** Rain on the roof, pepper plants on the trees, and the best filter coffee Bhavani has had in three years. She allows herself one tumbler an hour and calls it research.

The review room has two whiteboards. On one, Janaki writes the design goals. On the other, Ajay sticks every page of his notebook: three years of *Things That Will Bite Us*. The team ticks the ones that did happen.

**Design goals:**

1. **One writer to stock.** Not one *documented* writer: only one program is able to write.
2. **No absolute writes.** Every stock change is a relative change (+ or −) or a compare-and-set.
3. **Check against outside truth,** not only against itself.
4. **Temporary things expire.**
5. **Game days look for forgotten paths on purpose.**

**1. Delete the legacy import, keep the CSV.** The cooperative website now reads the CSV in the browser and calls `inventory-svc` for each row. Stock counts become **compare-and-set**: "set on_hand to X *if* it is now Y".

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

Blind overwriting is now impossible. If anything changed since the cooperative counted, the change is refused and shown to a person. The idempotency key (a unique ID for this request) makes a double upload harmless.

> **Wait, why this?** *"Why not just fix the bridge and keep the import? The cooperatives like their CSVs."* — Shyam
>
> **Reasoning and trade-offs:** They keep their CSVs. We only remove the **second writer**.
> - **The bridge can be fixed, but not made safe.** You can save the cache, move the offset store and remove the override. It still turns full values into changes. So every future bug in that step creates phantom stock.
> - **Compare-and-set through the one owner** keeps the same experience for the cooperative (upload a file) and removes the conversion. "Set to 655 if it's 640" cannot count twice. A mismatch goes to a person.
> - **One writer means one place to fence, log, limit and test.** Every extra writer adds places where a rule can be missed, just as retries multiplied in C4.
> - **When a separate path is fine:** only if it writes to a waiting table that a person approves before `inventory-svc` applies it. That is a queue for a person, not a second writer.

**2. Database grants (permissions) enforce it.** Only the `inventory_svc` role may write stock tables. All other roles, including the migration role, can only read them. No app or staff account keeps superuser rights, because a superuser ignores grants.

```sql
REVOKE INSERT, UPDATE, DELETE ON sku_stock, inventory_bucket, regional_quota,
       escrow_pool, escrow_grants FROM PUBLIC, core_app, ops_admin, migrator;
GRANT  INSERT, UPDATE ON sku_stock, inventory_bucket, regional_quota TO inventory_svc;
GRANT  INSERT, UPDATE ON escrow_pool, escrow_grants TO escrow_ledger_svc;
DROP TABLE inventory_legacy;           -- after 30 days read-only for the reports team
```

**3. A writer allowlist alarm.** An allowlist is a list of who is allowed. The database's audit log records which role and service made every write to a stock table (check your database's audit options).

Any writer not on the two-name allowlist calls the SRE lead (the lead for keeping the site running). The screen that found `compat-bridge` in C5 becomes an alert, not a weekly report.

**4. A separate check, every 60 s.** The ledger's `on_hand` is compared with the cooperatives' shelf counts and with orders taken. A ledger that agrees with itself but is wrong still raises an alarm, within one minute, not five.

**5. "Temporary" expires.** Every ticket marked `temporary` gets an owner and an end date. A temporary ticket past its date calls the owner's manager. The offsite finds 31 such tickets; 6 touch live data.

**6. Game days run every three months, and look for forgotten paths.** Each one starts like this:

- list every writer to every important table;
- try each one in staging (the test system);
- mark every part that saves data inside the blast radius, by where its data is, not where its code is.

**7. The ceremony.** On Saturday afternoon, in front of the whole team, Bhavani removes Shyam's superuser access on the big screen. He gets read-only dashboards instead. People clap; Shyam bows.

"Two hundred pairs," he says, "and three years."

> **War story:** Cloudflare's 18 November 2025 outage started on a side path. A change to database permissions made a Bot Management feature file get duplicate rows and become twice as big. That passed a fixed limit in the proxy and caused HTTP 5xx errors on the main traffic path. Haat's lesson: the dangerous changes are often in files, imports and admin paths that nobody thinks of as production (the live system).

> **War story:** GitLab's 31 January 2017 outage started with a manual action on the wrong database server. The backups that should have saved the day were empty or not working. Data from about 17:20 to 00:00 UTC was lost. Untested recovery steps and hand-run actions are the forgotten paths of operations.

### The architecture after the fix

This is the main design plan: everything Haat learned in six chapters, as one system. It is shown in three pictures so each is easy to read.

**View 1 · From a shopper to a cell.** The edge handles almost everything. Requests that reach a region get a label and a time limit, and go to one cell.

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

**View 2 · Inside a region and a cell.** Each cell is a full system for 1/64 of users. Inventory and catalog are shared inside the region.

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

**View 3 · Who may write stock, and how we know.** One writer, fenced moves between pools, and checks that compare with the outside world.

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
| Edge | CDN with origin shield or tiered cache (an extra cache layer that protects the main servers); media files that never change, named by their content; edge-made pages with stale-while-revalidate and stale-if-error (show the old page while fetching, or on error); a cache key without tracking parameters; WAF (web firewall) and bot scoring; edge waiting room with signed tickets; edge rate limits | C2, C3, C5 |
| Gateway | routing to home region and cell; API gateway; `bff-web` and `bff-mobile` (backends for the web and phone screens); passing the time limit along; retries only at the client's edge, with jitter (random delay) and a 10% budget; importance labels and dropping less important requests first | C4, C5 |
| Services | `catalog-svc`, `search-svc`, `cart-svc`; `inventory-svc` (gate, buckets, regional quota, **the only stock writer**); `allocator` (fenced); `checkout-svc` (saga: chain of steps with undo); payments adapter (provider-hosted page, idempotency keys, webhook inbox); `orders-svc`; cooperative portal (through the inventory API); notifications | C1 to C6 |
| Data | 64 cell Postgres clusters behind PgBouncer (connection pool); catalog Postgres with read copies around the world; escrow ledger on consensus SQL across 3 regions; Redis Cluster cache plus L1 (cache inside the server); Redis gates per region; OpenSearch; object storage | C2 to C5 |
| Async (background work) | outbox (table of messages to send) in each database, CDC, regional Kafka with copying; the Postgres jobs table for jobs saved in the same transaction, such as ending a reservation; task workers; DLQs (queues for failed messages) | C1, C2, C4 |
| Observability (seeing inside the system) | SLOs with burn-rate alerts over several time windows; **invariant monitors** (issued ≤ on_hand; orders ≤ shelf); headers that count attempts at each layer; busy-key detection; replica delay; full connection pools; a **writer allowlist alarm** | C1 to C6 |
| Multi-region | 4 regions, 64 cells; routing to the home cell; escrow quotas with fencing epochs; RPO (data we may lose) 0 inside a region and about 2 s or less across regions (illustrative design choices) | C5 |

**Results.** GD-01 ran again on Thursday 15 March 2029, with the bridge deleted and permissions locked:

- in-south moved out in 10 minutes;
- checkout success **99.81%**;
- p99 **870 ms**;
- oversell **0**.

Ajay's search for forgotten paths found two more writers in staging. Both were test setups with production permissions. Both were removed before the day. Bhavani drank three coffees. A good day.

### The twelve design principles

At 16:00 on Saturday, Janaki turns the whiteboard into a list. Each rule shows the chapter that taught it.

1. **Let the database enforce the rules** (guarded updates, constraints), not maths in the app code. *(C1, C2)*
2. **No network calls inside a transaction;** keep transactions to milliseconds. *(C1)*
3. **Every way of writing data is a product with one owner.** No back doors. *(C1, C6)*
4. **Reads that must be correct go to the main database;** copies are for reads that can be a little old. *(C2)*
5. **Cache shared things; put in the key what changes; merge identical cache misses; never `DEL` busy keys.** *(C2, C3)*
6. **Calculate connections and Little's law before you autoscale** (add servers automatically). *(C1, C3)*
7. **Put a gate in front of the true data:** a cheap "no" first, the official record behind it. *(C3)*
8. **Retry at one layer only,** with jitter, budgets and deadlines. *(C4)*
9. **Strong consistency (always up to date) for money and stock; eventual (up to date a bit later) for browsing.** Write down which is which. *(C4)*
10. **Leases end; fencing tokens enforce it.** No override epochs. *(C5, C6)*
11. **Drop requests by importance** to protect checkout. *(C5)*
12. **Practise:** load tests in CI (automatic build checks), game days with abort conditions, alarms that check against outside truth. *(C1 to C6)*

### The journey in one table

| Ch | Users | Peak RPS | Mistake | Fix that created the next problem | Oversold |
|---|---|---|---|---|---|
| 1 | 4,800 | 45 | Lost update, a network call inside the transaction, the admin form | One stock row → very busy row | 63 |
| 2 | 150K | 4,200 origin | All reads to a slow copy; image links pointing at the main server | Cache with fixed expiry time when warming up; one connection per thread | 0 (304 duplicates) |
| 3 | 1.15M | 38,000 origin | Many cache misses after `DEL`, connection pool maths, busy row | Services where each team retries; one featured busy key | 0 |
| 4 | 11.5M | 310,000 gateway | 27× retry storm on a busy key | Single region | 0 |
| 5 | 112M | 3.8M edge | Lease without a fence: split brain | A temporary compat bridge | 9,400 |
| 6 | 112M | 420,000 (game day) | Forgotten absolute-value writer | Deleted; writer allowlist | 212 (caught) |

Ajay reads down the last column and then up the "Mistake" column. "Every one of these," he says, "is the question from Chapter 1. Who is allowed to write the stock number, and how?"

Nobody argues.

## 6 · Wait, why this? Rapid-fire questions

The team asks hard questions about testing and root causes.

### Q1. "Why run chaos in production at all, if it found this by breaking things?" (Bhavani)

**Reasoning and trade-offs:** It found the bug on a Thursday, with a prediction, only 25% of users at risk, stop conditions and the whole team watching. It did not happen on Utsav day with 9.5 million people.

The principles of chaos engineering say exactly this:

- make a prediction about the normal state;
- change things that can happen in real life;
- run in production;
- keep the blast radius small.

Staging would never have found this bug. It had no 72 hours of real imports, no live cooperative upload at 11:30, and no real offset store in the switched-off region. The 212 oversold orders were the price of the lesson. The other choice was finding it during a sale.

**Staging only is better** for tests whose damage cannot be undone or limited, such as anything that moves money outside your own systems.

### Q2. "Why do contributing factors matter more than a root cause?" (Janaki)

**Reasoning and trade-offs:** There was not one cause. There were six:

- the bridge;
- the absolute writes;
- the override epoch;
- where the offset store was;
- the check that only agreed with itself;
- the ticket that never closed.

Remove any one and nothing happens. One "root cause" picks only one, usually the last human action ("the CSV upload"), and blames it. Then the other five stay in production.

Listing all the causes gives six fixes instead of one. It also keeps the review free of blame: Kanchana's correct file is a factor only because it arrived on time. The SRE track explains the method; [see it there](#sre-postmortems-chaos/h-contributing-factors-not-a-root-cause).

**One root cause is enough** for a simple, local bug with one fix and no larger system behind it.

### Q3. "Why didn't the 5-second ledger invariant catch it?" (Ajay)

**Reasoning and trade-offs:** The bridge's corrections raised `on_hand` together with the pool balances. So the ledger agreed with itself: issued 1,140, on_hand 1,140. A self-check can only find bugs that break the ledger's own maths.

It cannot find a ledger that is wrong in a consistent way. Only the outside check, the cooperative's shelf count, disagreed, and only after sales passed the real stock.

The lessons:

- a check must compare with a **separate** source of truth;
- only `inventory-svc` may change `on_hand`, so nobody can inflate the ledger.

**A self-check is enough** only when there is exactly one writer. That is the whole point.

### Q4. "Would one big ledger database have avoided all of this?" (Prabhu)

**Reasoning and trade-offs:** No. The bug was a second writer, not the database. The bridge would have written to one big database in the same way, with the same phantom additions.

One store would also have spread the oversell to the whole world instead of one region. Any store with two writers goes wrong: C1's admin form, C6's bridge. The fix is ownership (one writer, enforced by permissions), not where servers are.

**One store is better** for other reasons, such as simplicity and strong global consistency at low volume. But it does not solve this problem.

## 7 · The cliffhanger

The season closes in the hills of Coorg. You also get a 45-minute interview plan.

**Saturday 20 January 2029, 21:40, Coorg.** Rain on the estate roof. Dinner is over. Photos of the whiteboards are taken. Ajay has started a new notebook. Its first page has only the title, *Things That Will Bite Us, Vol. 2*.

Shyam stands up with his phone, and nobody panics. That is progress.

"The partnership," he says. "I can tell you now. **Haat Live.** We stream the next Drop live: Kanchana's looms, Yuvan opening the box, and you buy while you watch. Our partner is **Chitra**, a video platform for creators. Their engineers told me something at lunch. A live cricket final once had more viewers than their CDN contract allowed."

Bhavani puts down her coffee. "Whose pager is that?" (Who gets woken up for that problem?)

Prabhu: "Theirs. Thank God."

Janaki opens the partner's draft capacity note (expected load) on the big screen.

```plaintext
Haat Live · partner capacity note (draft)
  expected concurrent viewers      2.5M   (buy-along: 1 checkout per 400 viewers)
  checkout bursts                  6,250 reserves in 10 s after each "Buy now" cue
  video egress (partner side)      not our problem … yet
```

Ajay does the maths aloud: 2.5 million ÷ 400 = 6,250 reserves. They arrive in ten seconds every time a presenter says "Buy now". That is 625 a second on one SKU, all at the same moment because of the video. Haat can handle that; C3's buckets do 4,000 a second.

What Haat cannot see is the other side: 2.5 million people watching video at once. That is someone else's chapter.

Kanchana's voice note arrives at 21:52, mostly laughing. "Live? On video? Then we'll weave on camera. We wove two hundred once. Let them watch us weave."

**→ Next season: [Season 2 · Chapter 1](#sc-s2-c1)**

## The maths, step by step

Here the test's numbers are worked out, from the area affected to the extra units.

**1. Thursday traffic.**

- 250,000 + 128,000 + 26,000 + 9,000 + 7,000 = **420,000/s**.
- Reads: 250,000 + 128,000 = 378,000.
- Writes: 26,000 + 9,000 + 7,000 = 42,000.
- 378,000 ÷ 42,000 = **9:1**.
- Origin: 128,000 + 26,000 + 9,000 + 7,000 = **170,000/s**.

**2. Blast radius.** 16 ÷ 64 = **25%** of users.

**3. in-west after the move.**

- in-west's 24 cells now serve 40 cells' worth of users.
- 41% × (24 + 16) ÷ 24 = 41% × 1.667 = **68.3%**.
- That is under the 85% shedding line, so no requests were dropped.

**4. Phantom units.**

- Replay: 32 SKUs, total of Monday values = **3,560**. Average: 3,560 ÷ 32 = 111.25.
- Upload: 5 SKUs = **620**. Average 124.
- Total: 3,560 + 620 = **4,180** on 32 + 5 = **37** SKUs.
- Bridge units since 11:00: 4,180 phantom + 235 real = **4,415**.
- Per row: 4,415 ÷ 1,118 = about 3.9 units, under the limit of 16.

**5. Replay time.** 1,118 rows × about 1.3 s = 1,453 s ≈ **24 minutes**: from 11:16:41 to about 11:41.

**6. sku 50210.**

- Shelf: 640 (true).
- Ledger on_hand: 640 + 500 phantom = **1,140**.
- Orders: 702. Oversold: 702 − 640 = **62**.

**7. Oversell speed.** 212 orders ÷ 6 minutes (11:36 to 11:42) = **35.3 per minute**.

**8. Detection delay.**

- The 5-minute check covers orders up to the last 5-minute mark.
- First extra sale: 11:36.
- The 11:37:05 run covers up to 11:35:00 (clean).
- The 11:42:05 run covers up to 11:40:00 (caught). Delay about **6 minutes**.
- With Phase B's 60 s outside check: worst case about 35.3 × 1 = **35** orders.
- With a 30 s check: about **18**.

**9. Writer share.** C5's audit: 412 ÷ 1,840,000,412 = about **0.00002%** of writes. In 28 minutes on game day the bridge wrote 1,118 rows. That is 2.7 times its whole previous month.

**10. The override epoch.** 2^63 − 1 = **9,223,372,036,854,775,807**, the largest signed 64-bit whole number. Every real epoch (57 today) is smaller, so `fence_epoch <= :epoch` is always true.

**11. Haat Live.**

- 2,500,000 ÷ 400 = **6,250** reserves per "Buy now".
- ÷ 10 s = **625/s** on one SKU.
- C3's limit is 16 buckets × 250/s = 4,000/s.
- 625 ÷ 4,000 = **16%** of one SKU's limit.

**12. The whole journey.**

- Peak RPS: 3,800,000 ÷ 45 = about **84,444×** in about 32 months.
- Cost: $3.9M ÷ $230 = about **16,957×** (illustrative).
- Users: 112,000,000 ÷ 4,800 = about **23,333×**.
- Oversold over the season: 63 + 0 + 0 + 0 + 9,400 + 212 = **9,675** units.

## In plain English

The same lesson is told as a family with a new smart lock.

A family in Mysuru puts a smart new lock on the front door. It has a code, a record of every entry and an alarm. Everyone feels safer.

But grandmother still keeps a back-door key under the tulsi pot "for the milkman", as she has for twenty years. The milkman can be trusted.

One day the family goes away, and a relative stays in the house. The relative finds the key and lets in a cousin, who lets in a friend. The new lock's record shows nothing wrong, because nobody used the front door.

The fix is not a better front lock. It is walking around the house, listing every door, and closing the ones you do not need for good.

Where the example fails: you can see a house's doors from the garden. Software back doors are invisible until you list every writer, by searching the code and database permissions. And unlike grandmother, a forgotten service never tells you it has a key.

## Edge cases and exceptions

These are the gaps to keep watching, even with the new rules.

- **Database permissions stop writes that go through the database, not around it.** Someone with access to the disk storage, a restored backup or a copy target can still change data. Protect those paths too.
- **Compare-and-set refuses honest stock counts during busy hours,** because `on_hand` changed between counting and uploading. These go to a queue for people; make sure someone handles it.
- **A writer allowlist needs care during releases.** A renamed service looks like a new writer and wakes someone at 3 a.m. List by role, not by pod name.
- **Separate checks need a separate source.** If the same import types the cooperative's shelf count into Haat, the count is not separate.
- **Game days can hurt real customers.** 212 people got bad news. Limit the blast radius, have the stop ready, and plan the apology before you start.
- **Ending "temporary" tickets may make people rename them "permanent".** Review the label, not only the date.
- **Cells and fences do not protect against an allowed writer.** Everything in this season assumes the writer list is correct. That is why rule 3 exists.

## How to use this in an interview

Use this section to practise game days and incident reviews in an interview.

This chapter is the end of a flash-sale interview: "what could still go wrong?", "how would you test it?", and "explain the whole design". It also gives you the best final question to ask yourself aloud.

**Things to say:**

1. "The rule that must always be true is 'never sell more than we have'. I would name the one service allowed to write stock, and enforce it with database permissions, not just an agreement."
2. "Nothing writes a full stock number. Changes are +/− amounts or compare-and-set, with idempotency keys."
3. "I would check the rules against a separate source, such as shelf counts, not only the ledger against itself."
4. "I would run game days with a written normal state, prediction, blast radius and stop conditions. Each one starts by listing every writer to every important table."
5. "Incident reviews list all the causes, without blame. One root cause gives one fix; six causes give six fixes."

| Red flag | Strong answer |
|---|---|
| A review that blames people: "the cooperative uploaded a bad file". | "The file was correct. The system turned full values into changes after a cache reset. Here are the six causes." |
| "Admin override" paths with no record. | "Emergency access only: two people approve, limited time, logged, and an alert every time." |
| Chaos testing with no stop conditions. | "Normal state, prediction, a 25% blast radius, four stop conditions and a person with the key." |

**Bar-raiser follow-up.** (A harder extra question.) *"You've made `inventory-svc` the only writer. It's now the most critical service you have. How do you stop it becoming a single point of failure, or a bottleneck for every team?"*

**Answer:** One *owner* of writes does not mean one *copy* of the service.

- `inventory-svc` runs in each region and sells from regional quotas locally.
- If it cannot reach the ledger, it shows "sold out" instead of overselling.
- Its write API is small (reserve, release, confirm, adjust) and has versions. Teams do not need to change it to build features. They read stock through events and read models (copies made for reading).
- It has the strictest release rules in the company: one cell first, and automatic undo on any rule alarm.

Writing through one owner also lets every other team move fast, because nothing else can damage stock.

### The 45-minute answer: "Design a flash-sale marketplace"

| Minutes | What to cover | From |
|---|---|---|
| 0 to 5 | Needs and rules: never oversell, one per person, fairness, and the rest of the site stays up | C1, C2 |
| 5 to 10 | The numbers: users at once, RPS by type, read/write ratio, attempts per second on the busy SKU, bandwidth | C1 to C5 |
| 10 to 20 | Overall design: edge (CDN, waiting room), gateway, catalog and search (eventual consistency), inventory (strong), checkout saga, payments with idempotency | C2 to C4 |
| 20 to 35 | Details: correct stock (guarded update, constraints, reserve and expire); the busy row (buckets plus gate); many requests at once (merge them, show old data while refreshing); busy keys and retries (one layer, budgets) | C1, C3, C4 |
| 35 to 42 | Many regions: quota escrow with fencing, cells; failures and load shedding | C5 |
| 42 to 45 | Monitoring (alarms against outside truth), practice tests, one stock writer, and what you would build first | C6 |

End with the question this season is built on: *"Who is allowed to write the stock number, and how?"* Then answer it.

## Mini-challenges

Try these problems to check what you've learnt from the finale.

> **Mini-challenge:** A CSV row says `available = 640`. The bridge's cache is empty, so it reads the row as an addition from zero. The true previous value was 610. How many phantom units does this one row create? On game day, 32 replayed SKUs had Monday values with an average of 111.25. How many phantom units did the replay create?

<details><summary>Answer</summary>

- Read from zero, the row adds 640.
- The correct change was 640 − 610 = 30.
- So the phantom units are 640 − 30 = **610**, exactly the true previous value.

This is the general rule: when an empty cache reads a full value as an addition, stock grows by whatever the value *was*.

For the replay: 32 × 111.25 = **3,560** phantom units. Add the 5 never-seen SKUs from the 11:30 upload, 620 units, and the total is 4,180. The error grows with the size of the stock, not with the size of the change.

</details>

> **Mini-challenge:** Moving 16 of 64 cells sends 25% of users into in-west's 24 cells. Suppose in-west was 55% busy that morning, not 41%. How busy would it be after the move, and what would happen? At what starting level does the move just reach the 85% shedding line?

<details><summary>Answer</summary>

After the move, in-west serves 40 cells' worth of users with 24 cells: 55% × 40 ÷ 24 = **91.7%**. That is above 85%. So gateways would drop SHEDDABLE traffic (recommendations, badges), then SHEDDABLE_PLUS browse if needed. Checkout would be protected, but the prediction "p99 under 1.2 s" would probably fail.

The break-even start is 85% × 24 ÷ 40 = **51%**. A game day that switches off in-south while in-west is above 51% should expect dropped requests, and the plan should say so.

</details>

> **Mini-challenge:** Phantom units sell at about 35 orders a minute. The old shortfall check ran every 5 minutes on orders up to the last 5-minute mark. What is the worst number of oversold orders before the check finds it? How many with Phase B's 60-second check, and with a 30-second one?

<details><summary>Answer</summary>

With the 5-minute check, an extra sale just after a mark can wait up to 5 minutes for the window to close. It can then wait up to 5 minutes for the next run. Worst case about 10 minutes: 35 × 10 = **350** orders.

If the check saw orders right up to its run time, the worst case would be 35 × 5 = **175**. Game day's 6-minute gap gave **212**.

- With a 60 s check: about 35 × 1 = **35**.
- With a 30 s check: about 35 × 0.5 ≈ **18**.

Faster checks reduce the damage in proportion. But only a separate source can find this kind of bug at all.

</details>

## Check your understanding

1. **Recall: what four things must a game day define before it starts?**

<details><summary>Answer</summary>

- A normal state (here: checkout success 99.93%, p99 690 ms, oversell 0).
- A prediction of how the system behaves during the test.
- A limited blast radius (16 of 64 cells, 25% of users).
- Stop conditions, with a person who has the power to press the button.

After GD-01, Haat added a fifth: a list of every writer to every important table, tried in staging first.

</details>

2. **Recall: why did the C5 ledger invariant stay green while 4,180 phantom units appeared?**

<details><summary>Answer</summary>

The bridge's corrections raised the SKU's `on_hand` and a pool balance together. So "Σ pool balances + Σ consumed" still equalled on_hand. The ledger agreed with itself and was wrong. Only the separate fulfilment-shortfall check could see it. It compares orders with the cooperative's real shelf count, and only after sales pass the real stock.

</details>

3. **What happens if `compat-bridge` had persisted its last-seen cache in the same Kafka topic as its offsets, but the override epoch stayed?**

<details><summary>Answer</summary>

This replay would not have made phantom stock, because changes would be worked out from the right old values. But the override epoch would still go around the fence. The bridge would still be a second writer that converts full values.

The next bug in that step, such as a skipped or repeated event, would inflate stock just as quietly. Fixing one cause removes this incident, not the whole type of problem.

</details>

4. **What happens if a cooperative uploads the same CSV twice, by accident, after Phase B?**

<details><summary>Answer</summary>

Nothing changes the second time. Each row has an idempotency key (`coop-118:2029-01-22:row-17`), which is unique in `stock_adjustments`. So the repeat is recognised and returns the first result.

Even without the key, compare-and-set would fail. The second "set to 655 if 640" finds 655, changes 0 rows, and goes to a queue for people. It does not add stock.

</details>

5. **Which would you choose for cooperative stocktakes: a blind `SET on_hand = X`, a relative delta, or compare-and-set? Why?**

<details><summary>Answer</summary>

Compare-and-set for stock counts, changes (deltas) for everything else. A stock count is naturally a full number ("we have 655"). Compare-and-set keeps that meaning and refuses to overwrite a change it did not know about.

A blind set is C1's lost update. Deltas suit reserves and returns, where you know the change. Both go through `inventory-svc` only.

</details>

6. **Which would you choose: a game day in production with a 25% blast radius, or a full-region failover rehearsal in staging only? Why?**

<details><summary>Answer</summary>

Production, with a limited blast radius and stop conditions, when staging cannot copy the saved data and traffic. This bug needed 72 hours of real imports, a live cooperative upload and a real offset store in the switched-off region.

Staging only is right for tests that cannot be undone, such as moving money outside your systems, or when you cannot limit the damage.

</details>

7. **Quick calculation: in-west runs 24 cells at 41% utilisation. All 16 in-south cells drain into it. What is in-west's utilisation afterwards?**

<details><summary>Answer</summary>

in-west now serves the users of 24 + 16 = 40 cells with the capacity of 24. 41% × 40 ÷ 24 = 41% × 1.667 = **68.3%**. That is under the 85% shedding line, so no traffic was dropped. This matches the good p99 of 840 ms during the move.

</details>

8. **Quick calculation: Haat Live expects 2.5M concurrent viewers and 1 checkout per 400 viewers within 10 s of each "Buy now" cue. What is the reserve rate on that SKU, and what share of C3's 16-bucket ceiling is it?**

<details><summary>Answer</summary>

- 2,500,000 ÷ 400 = **6,250 reserves** per "Buy now".
- Over 10 s that is **625/s**.
- C3's 16 buckets at 250/s each give 4,000/s.
- 625 ÷ 4,000 = **16%** of one SKU's limit.

Haat's side is comfortable. The hard part is the partner's: 2.5 million video streams at the same time.

</details>

## Key takeaways

- The most dangerous writer to your most important table is the one nobody remembers. List every writer, then keep only one, enforced by database permissions.
- Never write full values to shared counters from a side path. Use changes or compare-and-set, with idempotency keys.
- A safety check with an override is a master key. Make every skip logged, limited in time and loud.
- A check that compares a system with itself cannot see a system that is wrong in a consistent way. Compare with outside truth.
- Game days work: normal state, prediction, limited blast radius, stop conditions, and a search for forgotten paths.
- Incident reviews list all the causes, without blame. Thank the person whose action started it; do not blame them.
- The whole season is one question: who is allowed to write the stock number, and how?

## What next?

- **Next:** [Season 2 · Chapter 1](#sc-s2-c1): a video platform for creators, a 4 GB upload, and a web server worker running ffmpeg (a video tool).
- **Deep dive:**
  - [The drop-day runbook](#sd-case-flash-sale/h-the-drop-day-runbook)
  - [Burn-rate alerts](#sre-burn-rate)
  - [Steady state, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions)
  - [The 45-minute interview framework](#sd-interview-framework)
- **Challenge the team:**
  - How many writers does your most important table have today? How would you prove the answer, not just remember it?
  - Name one "temporary" thing in your live system that is older than a year. What would happen if it restarted from nothing?
- **Jump to season:** [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- https://principlesofchaos.org/
- https://blog.cloudflare.com/18-november-2025-outage/ (war story: a side-path file breaks the main traffic path)
- https://about.gitlab.com/blog/2017/02/10/postmortem-of-database-outage-of-january-31/ (war story: manual actions and untested recovery)
- https://www.postgresql.org/docs/current/logicaldecoding-explanation.html
- https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html
- https://www.postgresql.org/docs/current/transaction-iso.html
- https://docs.aws.amazon.com/wellarchitected/latest/reducing-scope-of-impact-with-cell-based-architecture/what-is-a-cell-based-architecture.html
