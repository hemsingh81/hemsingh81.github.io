---
title: Haat · Ch 5 · Two leaders, one warehouse
track: The Scale Chronicles
date: 2026-12-15
summary: Haat's first global sale gets 3.8 million requests a second in four regions. A network break of 152 seconds lets two stock allocators give out the same reserve stock. Haat oversells 9,400 pairs. Fencing tokens, an escrow ledger and cells then stop this from happening again.
---

Haat now sells in four regions at the same time. This chapter shows what can happen when two parts of a system both believe they're in charge.

## Learning objectives

After reading this page, you'll be able to:

- Explain how regional quotas let you share stock safely.
- Explain why a time limit on leadership isn't enough to stop an old leader.
- Use fencing tokens to make storage reject old writes.
- Describe how cells limit the damage of a failure.
- Plan a data move with no downtime.

## In short

Here's the whole chapter in brief. A **lease** is permission to lead for a limited time.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Utsav Global is Haat's first sale in four regions at the same time. There are 112 million users and 3.8 million requests a second at the edge (the servers closest to users). There are 250,000 pairs of Yuvan's World Capsule.

How selling works:

- Each region sells from its own **quota** (its own share of the stock). This keeps checkout fast everywhere.
- A central **allocator** (a program that shares out stock) moves units from a global reserve to the region that sells fastest.

What went wrong:

- The allocator's leader holds a 10-second lease (permission to lead for a limited time).
- It checked the lease only at the start of each rebalancing cycle (one round of moving stock).
- Under sale load, one cycle took 120 seconds.
- A network fault cut Mumbai off from the other voters. A standby (backup) in Hyderabad took the lease.
- For 94 seconds, two leaders gave out stock from the same 20,000-pair reserve.
- They gave out 29,400. So Haat sold **9,400 pairs it did not have**.

The fix:

- A fencing token (a rising number) on every grant. The storage checks it.
- An escrow ledger (one record of all stock pools) on SQL that is copied by consensus (most copies must agree).
- Cells (small separate copies of the system). One failure then touches only 1/64 of users.
- Moving 1.9 billion orders into those cells with no downtime.

| Scale card | Value |
|---|---|
| Users | 112M registered, 41M DAU (daily active users) on Utsav day, 9.5M concurrent (at the same time) |
| Peak RPS (requests per second) | 3.8M at the edge; 1.1M at regional origins (the main servers) |
| Data | orders 1.9B rows / 5.6 TB; Kafka 38 TB a day; media 22 TB |
| Latency target (how fast it should be) | edge page p50 45 / p95 140 / p99 380 ms; checkout API p99 900 ms |
| Monthly cost | about $3.9M (illustrative); Utsav month about $5.6M (illustrative) |

> **Related tracks:** [Lease plus epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing) · [Split brain and failover runbooks](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button) · [Deployment stamps](#dp-geode-stamps/h-pattern-deployment-stamps) · [Load shedding](#sd-resilience/h-load-shedding-and-admission-control)

## Words you need

| Word | Simple meaning |
|---|---|
| Region | A group of data centres in one part of the world |
| Edge | Servers close to users that answer first |
| Quota / escrow | A share of stock a region can sell without asking anyone |
| Allocator | The program that moves reserve stock to regions |
| Grant | One instruction: "give this region this many units" |
| Lease | Permission to be leader for a fixed time |
| Epoch / fencing token | A number that goes up each time a new leader is chosen |
| Partition | A network break. Some servers cannot reach others. |
| Split brain | Two servers both believe they are the leader |
| Quorum | Most of the voters. They must agree. |
| Load shedding | Refusing less important requests to protect important ones |
| Cell | One separate full copy of the system for some users |
| Backfill | Copying old data into the new store |
| Shadow read | Reading the new store too, only to compare answers |
| Invariant | A fact that must always be true |

## Previously on Haat

A short recap of the Black Friday sale comes first.

At the Black Friday Bazaar, Haat learned that retries multiply. Three layers each retried three times. One very busy Redis key then caused a 22-minute slowdown.

The fix was:

- retries at the edge only, with jitter (random delay), budgets and deadlines;
- an L1 cache (in the server's own memory) and copies of busy keys;
- orders split by user across 16 clusters;
- an outbox (a table of messages to send) into Kafka;
- a checkout saga (a chain of steps with undo steps), run by one coordinator.

Then, in March 2028, a report for the board showed a problem. US shoppers waited 1,460 ms at checkout. Indian shoppers waited 410. One weak region also broke 31% of checkouts for 47 minutes.

Shyam, with Yuvan on video, announced **Utsav Global**: one sale, four regions, a hundred million users, and 250,000 pairs of the World Capsule. The board had one condition: "No single region can take us down."

## 1 · The scene and the scale numbers

You're in the Drop Room on sale night. The numbers now cover four regions.

**Friday 24 November 2028, 20:22 IST. Haat HQ, Bengaluru. The Drop Room.**

The Drop Room used to be a meeting room. Now it has:

- a wall of screens;
- a map of four regions;
- a filter-coffee machine. Bhavani bought it and claimed it as "incident tooling".

Video tiles show the on-call engineers in Hyderabad, Dublin and Virginia. One more tile shows a production assistant at a mall in Dubai. Yuvan Malhotra is about to walk on stage there.

Utsav Global opens everywhere at once, at **20:30 IST**. That is 15:00 UTC, 15:00 in London and 10:00 in New York.

The main product is **sku 310500, Yuvan's World Capsule** (sku means product code). Kanchana's cooperative and 31 partner cooperatives wove 250,000 pairs over eight months. The price is ₹9,999, $129 or €119 (illustrative).

Prabhu stands at the map with a marker. Over the summer he designed the **allocator**, and he is very proud of it. It moves stock between regions as demand changes.

"Each region sells from its own quota," he tells the board observer, who has no other part in the story. "Checkout does not need to cross the ocean. The allocator moves pairs from the reserve to where they sell fastest, every five seconds."

"And if the allocator dies?" the observer asks.

"A standby in Hyderabad takes over in ten seconds. Leadership uses a lease. We practised it 40 times."

Ajay sits in the corner and opens page 14 of his notebook. In October he wrote one line there: *lease = promise about time. who checks it?* He never fully worked out what he meant.

| Metric | Value |
|---|---|
| Registered users | **112M** |
| DAU (daily active users) | normal about 9M; Utsav day **41M** |
| Peak concurrent (users at the same time) | **9.5M** |
| Edge RPS | **3.8M** in total. Edge-made pages 2.1M. Waiting-room status checks 600,000. API reads to regions 820,000. Cart writes 140,000. Reserve attempts 90,000. Checkout, payments, webhooks and order status 50,000. |
| Regional origin RPS | 820,000 + 140,000 + 90,000 + 50,000 = **1.1M** |
| Orders saved, peak | **24,000/s** in the whole world |
| Read/write ratio | at the edge about 12.5:1 (3.52M : 280,000); at origin about 3:1 (820,000 : 280,000) |
| Main SKU 310500 | 250,000 pairs = in-west 80,000 + in-south 60,000 + eu-west 40,000 + us-east 50,000 + **global reserve 20,000** |
| Data | orders 1.9B rows / 5.6 TB on 16 clusters split by user; Kafka 38 TB a day; media 22 TB |
| Payload sizes | product JSON 11 KB; edge-made page HTML 48 KB; grant message under 1 KB |
| Bandwidth | CDN (network of cache servers): 210,000 full loads/s × 1.7 MB = 357 GB/s ≈ **2.9 Tbit/s**. Origin: 1.1M × 11 KB = 12.1 GB/s ≈ **97 Gbit/s** |
| Latency SLO (speed target) | edge page p50 45 / p95 140 / p99 380 ms; checkout API p99 900 ms |
| Availability SLO (uptime target) | checkout 99.99%, browse 99.95% |
| RPO (how much data may be lost; design) | 0 for confirmed orders inside a region (synchronous standby: copied before we say "done"). About 2 s or less across regions (asynchronous: copied later). Illustrative design choices |
| Time between regions, there and back | in-west↔in-south 22 ms, in-west↔eu-west 120 ms, in-west↔us-east 190 ms, eu-west↔us-east 75 ms (illustrative; measure your own) |
| Team | 260 engineers in 34 teams |
| Monthly cost | about $3.9M (illustrative); Utsav month about $5.6M (illustrative) |

**The business goal.** Meet the board's condition. No single region can stop the sale, and the sale feels local in every region. Two global retailers are watching. One has offered to sell Haat goods in 300 stores if Utsav goes well.

**The spike.** 9.5 million people at the same time, in four time zones, for one shoe.

## 2 · The architecture before it breaks

This shows how a buyer reserves a pair, and how stock is shared between regions.

```mermaid
flowchart LR
  user["Shoppers in 4 regions"]
  edge["Edge: rendered pages, waiting room,<br/>WAF, routing to home region"]
  subgraph inw["in-west, Mumbai"]
    rw["Region stack<br/>gateway, BFF, cart, checkout, orders"]
    qw["inventory-svc<br/>regional_quota rows"]
    alw["allocator leader<br/>lease holder, epoch 42"]
  end
  subgraph ins["in-south, Hyderabad"]
    rs["Region stack and quota"]
    als["allocator standby"]
  end
  eu["eu-west: stack and quota"]
  us["us-east: stack and quota"]
  coord["Coordination store, 3 nodes<br/>in-west, in-south, eu-west"]
  mirror["Kafka mesh<br/>escrow.grants mirrored"]
  user --> edge --> rw
  edge --> rs
  edge --> eu
  edge --> us
  rw --> qw
  alw -- "renew lease" --> coord
  als -- "watch lease" --> coord
  alw -- "grants" --> mirror
  mirror --> qw
  mirror --> rs
  mirror --> eu
  mirror --> us
```

**The busiest path, a reserve, step by step:**

1. The edge sends each user to a **home region**, based on speed and health.
2. For the main SKU, the shopper first passes the **edge waiting room**. It gives a signed entry ticket (HMAC, a secret-key signature) for each region and each SKU. The System Design case study explains the lottery; [see it there](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery).
3. Every request gets an importance label, like in Google SRE:

| Class | Traffic |
|---|---|
| CRITICAL_PLUS | payment webhooks, checkout confirm |
| CRITICAL | reserve, cart writes |
| SHEDDABLE_PLUS | browse API, search |
| SHEDDABLE | recommendations, badges |

   When servers are more than 85% busy, the gateways drop requests, least important first. This protects goodput (the work that really becomes orders). **Backpressure** (slowing the input when the next step is slow):

   - the waiting room lets people in based on each region's checkout queue length;
   - Kafka readers pause when the system after them is slow.

4. In the home region, `inventory-svc` lowers the region's `regional_quota` row for the SKU, using C3's gate and buckets. A reserve never leaves the region. That is why quotas exist. This is **escrow**: each region holds units it may sell without asking anyone.
5. The checkout saga from C4 runs inside the region: reserve, payment page hosted by the provider, confirm on the user's order shard (database part).

**The allocator loop, every 5 s:**

1. The leader reads how fast each region is selling.
2. It makes a plan: how many units each region gets from the **global reserve**. The reserve is held back until regions are 60% sold.
3. It writes each grant to its own database (the reserve balance).
4. It publishes the grant to the `escrow.grants` topic (message channel). Kafka copies it to every region. A program in each region adds the grant to `regional_quota`.

**The allocator's saved data** is in a Postgres cluster in in-west.

- A synchronous standby is in the same region.
- An asynchronous replica (a copy that is a little behind) is in in-south.
- If the standby allocator takes the lease, it makes the in-south replica the main copy and continues.

**Leadership.**

- The leader holds a lease with a 10 s TTL (time before it ends).
- The lease is kept in a 3-node coordination store, spread over in-west, in-south and eu-west.
- Every new lease raises the **epoch**. On the day it was 42.

This is the loop Prabhu wrote in June. It passed 40 practice failovers (switches to the backup).

```go
// allocator/loop.go (June 2028)
for {
    if !a.lease.Held() {              // checked ONCE per cycle
        a.becomeFollower()
        continue
    }
    plan := a.computePlan(ctx)        // 41,000 SKUs x 4 regions
    for _, g := range plan.Grants {
        a.store.DebitReserve(g.SKU, g.Qty)         // allocator's own DB
        a.bus.Publish("escrow.grants", g)          // no epoch on the grant
        a.waitApplied(g, 2*time.Second)            // slow regions slow the loop
    }
    time.Sleep(5 * time.Second)
}
```

In practice runs, one cycle took about **4 s**, well inside the 10 s lease. Under Utsav load there were 41,000 SKUs × 4 regions. The regional programs were slow because of sale traffic.

So one cycle could take **120 s**. The code checked the lease at the start of the loop, and then trusted it for two minutes.

## 3 · The mistake and the war room

The sale opens. You'll see two weak points and what happens minute by minute.

A war room is the emergency meeting where the team solves a live problem.

### The mistake

The system had two weak points:

- A leader treated a lease as **proof that it was leader for a whole cycle**.
- Regional stores accepted a grant from anyone.

Grants had no epoch. So the regions could not tell a current leader from an old one.

The design was reasonable. The cycle was 4 s and the lease 10 s, so there was 2.5× spare time. In practice runs, the leader was killed cleanly every time.

The practice runs never tested one case: the old leader is **still running**, cannot reach the voters, but can still reach a region. A lease is a promise about time, made to the coordinator. The leader does not know it has ended until it asks again.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 20:30:00 | Utsav opens. Edge 3.8M RPS. Load shedding keeps browse at 85% use. Checkout success 99.8%. Yuvan, on stage in Dubai: "Ten… nine…" |
| 20:46:43 | The in-west allocator starts rebalancing cycle 211. It checks its lease: held, epoch 42. |
| 20:46:58 | A fault at a network provider: **in-west cannot reach in-south and eu-west**. The path to us-east still works, on another provider. |
| 20:47:08 | The lease ends at the coordination quorum (in-south and eu-west). |
| 20:47:09 | The in-south standby takes the lease: **epoch 42 → 43**. It makes its copy of the allocator data the main one, reserve 20,000, and starts giving grants. |
| 20:47:09 to 20:48:43 | **Both allocators give out "the" reserve for 94 s.** The in-west leader's grants reach eu-west through us-east's copy link. |
| 20:48:43 | The old leader finishes cycle 211, checks its lease, sees it is lost, and stops leading. |
| 20:49:30 | The network break ends. |
| 20:58:00 | eu-west sells all of its quota. us-east keeps selling far past the expected point. |
| 21:06:12 | Alarm: `EscrowInvariantViolation sku=310500 issued=259,400 global_on_hand=250,000`. The check reads an analytics model fed by Kafka. It is **18 minutes behind** because copying was delayed. |
| 21:07:00 | Bhavani declares SEV-1 (the most serious incident level). Coffee tumbler 11. |
| 21:08:00 | Rebalancing is stopped. |
| 21:09:00 | **Shyam:** Yuvan is counting down "last pairs" on stage. |
| 21:10:00 | The main SKU is paused everywhere. |
| 21:12:00 | Checkouts already started are finished. Final count: **259,400 orders** for 250,000 pairs. |
| 21:30:00 | Allocator fixed: it checks the lease before **every** grant; grants carry the epoch; regional stores refuse old epochs. |

### The war room

```plaintext
#incident-utsav-310500 (created 21:07)

[TRIGGERED] EscrowInvariantViolation · sku=310500 issued=259,400 global_on_hand=250,000
Service: escrow · Urgency: high · SEV-1 · 21:06:12 IST · Assigned: bhavani.menon
Note: source model lag 18m 04s

bhavani.menon   21:07  seen. SEV-1. I am incident lead. if that number is true, we oversold 9,400 pairs.
                       first: stop it getting worse. prabhu, can you stop rebalancing?
prabhu.rao      21:08  allocator is now in --dry-run. no more grants. regions sell what they hold
ajay.nair       21:08  the invariant model is 18 min behind. so this happened at about 20:48
bhavani.menon   21:08  noted. janaki, get allocator logs from both regions 20:45-20:50
shyam.k         21:09  Yuvan is on stage in Dubai, counting down to "last pairs".
                       Should I tell him to stop counting?
bhavani.menon   21:09  yes. pause the main SKU everywhere, now. Shyam: tell his
                       manager "sold out, thank you", nothing else
shyam.k         21:09  doing it 🙏
ajay.nair       21:10  main product paused. checkouts already started are finishing
janaki.iyer     21:11  two leaders. look:
                       20:47:55.204 allocator-in-west-0  epoch=42 grant reserve->us-east 4000
                       20:47:55.311 allocator-in-south-0 epoch=43 grant reserve->in-south 3000
prabhu.rao      21:12  that is my code. the loop checks the lease once per cycle. a cycle
                       took two minutes today. I have seen this problem before. I just
                       did not see it in my own code.
bhavani.menon   21:12  noted, and it is not your fault. the system used a lease as if it
                       was a fence. we fix the system. ajay, compare the grant records please
ajay.nair       21:13  "We've achieved eventual consistency. Eventually, 9,400 people
                       will be disappointed."
bhavani.menon   21:13  ajay
ajay.nair       21:13  sorry. comparison in 10 min
[voice note] kanchana.coop  21:20  (0:14, not laughing)
                       "Sixty-three pairs three years ago, Shyam. Nine thousand four
                       hundred now. Same mistake, but much bigger."
```

## 4 · Live debugging

The team compares what each region received with what was planned. Then they test every other theory.

### Step 1 · What did each region actually receive? (Bhavani)

Bhavani compares two things for each region:

- the grants the region really applied;
- the plan the allocator *meant* to run. She rebuilds it from the in-south leader's log after it took over.

```sql
-- per-region applied grants from the reserve, 20:45-20:55, sku 310500
SELECT region, sum(qty) AS received, max(planned) AS planned
FROM   applied_grant_log
WHERE  sku_id = 310500 AND from_pool = 'reserve'
GROUP  BY region ORDER BY region;

 region   | received | planned
----------+----------+---------
 eu-west  |    6,000 |       0
 in-south |    9,000 |   9,000
 us-east  |   14,400 |   6,400
```

us-east received **14,400**, but the plan said **6,400**. eu-west received 6,000 that no current plan contains.

### Step 2 · Two leaders, one log (Janaki)

```plaintext
20:47:09.002 allocator-in-south-0 lease acquired epoch=43 (previous holder in-west-0)
20:47:09.410 allocator-in-south-0 promoted state replica, reserve sku=310500 balance=20000
20:47:12.880 allocator-in-west-0  epoch=42 grant sku=310500 reserve→us-east  qty=4000
20:47:31.517 allocator-in-west-0  epoch=42 grant sku=310500 reserve→eu-west  qty=6000  (via mirror us-east)
20:47:55.204 allocator-in-west-0  epoch=42 grant sku=310500 reserve→us-east  qty=4000
20:47:55.311 allocator-in-south-0 epoch=43 grant sku=310500 reserve→in-south qty=3000
...
20:48:43.120 allocator-in-west-0  cycle 211 done in 120.4 s; lease check: NOT HELD; stepping down
```

There were two processes, two epochs and two copies of the reserve. Both gave grants. Each believed it was taking from *the* reserve.

- The in-west leader took from its own database in in-west.
- The in-south leader took from the replica it had just made the main copy.

Both started with the same balance. Then they had two different histories.

### Step 3 · The lease history (Prabhu)

```plaintext
$ coordctl lease history allocator/leader --since 20:40
20:40:01  holder=in-west-0   epoch=42  renewed  (every 3 s)
20:46:58  holder=in-west-0   epoch=42  renewed  (last renewal to reach the quorum)
20:47:08  holder=in-west-0   epoch=42  EXPIRED  (no renewal seen by quorum in-south,eu-west)
20:47:09  holder=in-south-0  epoch=43  GRANTED
```

The coordination store worked correctly. It never had two leaders. The **allocator** had two, because the old leader was busy inside cycle 211 and never asked.

> **Wait, why this?** *"The lease expired at 20:47:08. Why didn't that stop the old leader?"* — Ajay
>
> **Reasoning and trade-offs:** A lease is a promise about time, made to the coordinator. The coordinator knew at 20:47:08 that it had ended. The old leader would learn this only at its next check. It checked once per cycle.
> - **Guesses about time fail.** A process can run past its lease without noticing. The cause may be a long loop, a GC pause (the program stops to clean memory) or a slow network. Kleppmann's essay on distributed locking says exactly this, using a pause instead of a long loop.
> - **Checking more often helps but does not solve it.** You may check before every grant. There is still a gap between "I checked" and "my write arrived".
> - **A fencing token solves it.** The coordinator gives a number that goes up with each new lease, 42 then 43. Every write carries it. The **storage** refuses any write with a number lower than one it has already seen. So the check moves from the writer, who can be wrong about time, to the data store, which cannot.
> - **When a lease alone is enough:** when doing the work twice does no harm and only wastes effort. An example is C3's cache rebuild lock. Two rebuilders waste a query. Two allocators sell shoes that do not exist.

### Step 4 · The network (Bhavani)

```bash
$ mtr -rwc 100 alloc-coord.in-south.haat.internal   # from in-west, replayed from flow logs
HOST                                    Loss%  Snt   Avg
  1. in-west-edge-1                      0.0%  100   0.4
  2. transit-a.mum.example               0.0%  100   1.1
  3. transit-a.core.example            100.0%  100   0.0
# in-west -> in-south: 100% loss 20:46:58-20:49:30
# in-west -> eu-west : 100% loss 20:46:58-20:49:30
# in-west -> us-east : 0% loss, 191 ms (carrier B)
```

This was a **partial partition** (only some links broke). in-west could still reach us-east. Through us-east's copy link, it could reach eu-west. It could not reach the voters. This is the worst case. A fully cut-off leader would be harmless. This one could still write.

### Step 5 · The grant ledger diff (Ajay)

| Grants from the global reserve, 20:47:09 to 20:48:43 | Units |
|---|---|
| New leader, epoch 43: in-south +9,000, us-east +6,400 | 15,400 |
| Old leader, epoch 42: us-east +8,000, eu-west +6,000 | 14,000 |
| Given out in total | **29,400** |
| Reserve available | 20,000 |
| **Given out too much = oversold** | **9,400** |

Check: regional quotas 230,000 + 29,400 granted = 259,400 = orders. Every unit given out as quota was sold.

```mermaid
sequenceDiagram
  participant W as allocator in-west, epoch 42
  participant Q as coordination quorum
  participant S as allocator in-south
  participant U as us-east quota
  participant E as eu-west quota
  W->>Q: last lease renewal at 20:46:58
  Note over W,Q: 20:46:58 partition, W cannot reach Q
  Q->>Q: lease expires 20:47:08
  S->>Q: acquire lease
  Q-->>S: granted, epoch 43
  W->>U: grant 4000, no epoch, accepted
  W->>E: grant 6000 via us-east mirror, accepted
  S->>U: grant 6400, accepted
  W->>U: grant 4000, accepted
  Note over W: 20:48:43 cycle ends, lease lost, steps down
  Note over U,E: 29400 granted from a 20000 reserve
```

### Red herring: "Clock skew made the reconciler double-count" (Ajay)

A red herring is a clue that looks right but is wrong. Clock skew means server clocks do not agree. The reconciler is the program that counts and compares records.

`chronyc tracking` shows that every allocator and applier server is within **2 ms**. Also, the reconciler counts by `grant_id`, not by time window. So clock differences cannot cause double counting. **Ruled out.**

### Red herring: "The waiting room over-admitted" (Shyam)

The waiting room only decides who may *try*. It cannot create stock. Orders are exactly equal to the quota given out: 259,400 = 259,400. **Ruled out.**

### Red herring: "A bot farm bought extra" (Janaki)

Bots (automatic buying programs) can change *who* bought, never *how many*. The quota limits the count, and the quota was wrong. **Ruled out**. The bot team still gets a ticket.

> **War story:** GitHub had a similar incident on 21 October 2018. The connection was lost for 43 seconds. Automatic tools then moved the main databases across the country. A few seconds of writes on the first side had not been copied. Service was weak for just over 24 hours while the team joined the two histories [incident write-up in Sources].

### The root cause

The allocator treated a lease as proof of leadership for a whole 120 s cycle. Its grants had no fencing token. So an old leader, cut off by a partial network break, kept giving grants from its own copy of the reserve. At the same time, the new leader gave grants from another copy.

**Other causes that helped the problem:**

- the cycle grew from 4 s to 120 s under load;
- the reserve data had two copies and no single owner;
- a safety feature (sending messages through us-east) kept the old leader's grants moving;
- the check read an analytics model that was 18 minutes behind.

## 5 · The two-phase fix

Phase A limits the harm that night. Phase B changes who can move stock, and how.

> [!IMPORTANT]
> A lease doesn't stop an old leader. The storage itself must refuse old writes.

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 21:08 | Stop rebalancing: allocator to `--dry-run` (plan only, change nothing) | Regions cannot borrow stock. us-east sells out of other SKUs early while in-west has unused units. |
| 21:10 | Pause the main SKU everywhere | About 2 minutes of lost sales on the main product. Yuvan stops his countdown at "four". |
| 21:15 | Find the 9,400 extra orders: the newest orders in the regions that got grants with old epochs | People argue if this is fair. "Last in" can be defended, but nobody likes it. |
| 21:30 | Quick allocator fix: check the lease before **each** grant, put the epoch on every grant, and make regional appliers refuse `epoch < last_epoch` | A quick fence without a ledger. The reserve still has two copies, and only the appliers check. |
| Next day | 9,400 customers are offered a full refund plus a ₹2,000 / $25 voucher (illustrative), or a restock in 12 weeks | Refunds go through the provider with idempotency keys (so a repeat does nothing). 312 cases with two currencies need manual work. |
| Next day | The invariant check stops using the analytics model. It reads the allocator's own records every 5 s | Adds read load to the allocator database. |

The 21:30 quick fix to the regional applier:

```sql
-- quota-applier, per grant message (hotfix, 24 Nov 2028)
ALTER TABLE regional_quota ADD COLUMN last_epoch bigint NOT NULL DEFAULT 0;

UPDATE regional_quota
   SET available  = available + :qty,
       last_epoch = :epoch
 WHERE sku_id = :sku
   AND last_epoch <= :epoch;          -- a grant from epoch 42 after 43 → 0 rows → rejected
```

Twelve cooperatives offered to weave extra pairs for the restock. Kanchana's cooperative took 2,400 of them. "We wove two hundred once," she told Shyam on the phone. "We can weave two thousand four hundred. Don't make me do it again."

### Phase B · The permanent fix

Phase B ran from December 2028 to 12 January 2029.

**Design goals:**

1. **One owner of the reserve.** Stock moves between pools in exactly one store, which cannot have two histories.
2. **Fence everything.** Every grant carries an epoch. The ledger **and** the regional store both check it.
3. **Find problems in seconds, from the real data,** not from an analytics model.
4. **Make the damage area smaller than a region,** so a bad release or bad data touches only a few per cent of users.
5. **Move 1.9 billion orders into the new design with no planned downtime.**

#### 1. The escrow ledger

The reserve and every regional pool now live in an **escrow ledger**. It is a distributed SQL database that uses Raft (a method for servers to agree). It has three voting regions: in-west, in-south and eu-west.

A grant is saved only if most voters agree. So a small cut-off group cannot save anything. There is only one history.

```sql
CREATE TABLE escrow_pool (
  sku_id       bigint  NOT NULL,
  pool         text    NOT NULL,                 -- 'reserve' or a region name
  balance      integer NOT NULL CHECK (balance >= 0),
  fence_epoch  bigint  NOT NULL,
  PRIMARY KEY (sku_id, pool)
);

CREATE TABLE escrow_grants (
  grant_id   uuid PRIMARY KEY,
  sku_id     bigint  NOT NULL,
  from_pool  text    NOT NULL,
  to_region  text    NOT NULL,
  qty        integer NOT NULL CHECK (qty > 0),
  epoch      bigint  NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- one grant = one transaction
UPDATE escrow_pool
   SET balance = balance - :qty, fence_epoch = :epoch
 WHERE sku_id = :sku AND pool = 'reserve'
   AND balance >= :qty
   AND fence_epoch <= :epoch;        -- 0 rows → stale leader or empty reserve → abort
INSERT INTO escrow_grants VALUES (:grant_id, :sku, 'reserve', :region, :qty, :epoch, now());
```

The `fence_epoch <= :epoch` condition is the fencing token. After epoch 43 writes to the reserve, epoch 42 changes zero rows, forever. The `CHECK (balance >= 0)` is C1's basic lesson: the database refuses to go below zero, whoever asks.

#### 2. Regional apply, fenced and idempotent

Grants still go to regions as messages. So the applier must handle repeated messages and old leaders. It must be idempotent (safe to repeat):

```sql
BEGIN;
INSERT INTO applied_grants (grant_id) VALUES (:grant_id);         -- PK: a replay fails here
UPDATE regional_quota
   SET available = available + :qty, last_epoch = :epoch
 WHERE sku_id = :sku AND last_epoch <= :epoch;                   -- stale epoch → 0 rows → ROLLBACK
COMMIT;
```

The fence is checked twice: at the ledger, where the grant is made, and at the region, where it is used. This gives two layers of protection for the most important number.

#### 3. A ledger invariant, every 5 seconds

```text
  for each hot SKU, every 5 s, on the ledger itself:

  sum(pool balances) + sum(units consumed from grants)
      ==  global on_hand

  any mismatch -> pause the SKU automatically, page SRE
```

No Kafka, no analytics model, no 18-minute delay. In the practice run, the problem was found in 5 s.

> **Wait, why this?** *"Why not one global inventory database? No quotas, no allocator, nothing to split."* — Shyam
>
> **Reasoning and trade-offs:** Then every reserve would cross an ocean, and every reserve would wait for one row.
> - **Delay.** A reserve from us-east to a database in Mumbai takes about 190 ms there and back (illustrative), plus a consensus write. Distance alone uses much of the 900 ms checkout p99 target.
> - **One very busy row again.** 90,000 reserve attempts a second on one global row is C3's diya problem, 360 times faster. Buckets help, but all buckets are still in one place.
> - **Availability.** If us-east loses its link to the database, it cannot sell at all. With escrow, us-east keeps selling the quota it already has, even during a network break.
> - **The cost of escrow:** regional balances are only approximate. Units can get stuck in a region that stops selling. You need an allocator, and that is what caused this problem.
> - **When one global database is better:** low volume, one main region, or goods where even a short oversell is not allowed and buyers will wait. Season 5's ledger makes that choice for money.

#### 4. Cells

Haat stops thinking in regions and starts thinking in **cells**. A cell is a separate copy of the whole system. It serves some of the users and shares no data with other cells. Bhavani quotes AWS's example: with 10 cells, if one fails, 90% of requests are not affected.

- **64 cells**: in-west 24, in-south 16, eu-west 10, us-east 14.
- Each cell is a full system: BFF (backend for the app screens), cart, checkout, an orders Postgres cluster with PgBouncer (a connection pool), and Redis.
- `hash(user_id)` gives each user a fixed cell in their home region. Shopify's pods are the known public example: groups of shops on fully separate databases, behind a router.
- Some services are shared by all cells: catalog (read copies everywhere), identity, and the escrow ledger.
- A bad release or bad data reaches 1/64 of users, about 1.6%, before the canary (small first release) stops it.

#### 5. Moving 1.9 billion orders without a window

A "window" here means planned downtime. The orders were on C4's 16 clusters split by user. They had to move into 64 cell clusters. Janaki used Stripe's four-step method, with GitHub's Scientist method for shadow reads:

1. **Dual write.** The old clusters are still the true source. Every order write also goes to its new cell, as a copy.
2. **CDC backfill** (CDC means copying database changes). 1.9 billion old rows are copied over three nights. The speed is limited so replica delay stays under 1 s.
3. **Shadow reads.** Each read runs on both stores, like Scientist does: return the old result, compare the new one, log differences. It starts with 1% of reads and goes up to 100%.
   - First difference rate **0.8%**: a time zone bug in `created_at`.
   - Then **0.002%**: a rounding bug in a currency column.
   - Then **0** for 7 days.
4. **Cut-over per cell** (switch to the new store). Writes pause for 4 seconds per cell. Then that cell's routing epoch is changed.
5. Old clusters are read-only for 30 days, then deleted.

The move finished on **12 January 2029**. One thing was left open. A temporary service called `compat-bridge` kept the cooperatives' old bulk stock import working during the move. It had a ticket, HAAT-4471, marked "temporary". Nobody checked it during Phase B, because it was not on the orders path.

### The architecture after the fix

```mermaid
flowchart LR
  user["Shoppers"]
  edge["Edge: pages, waiting room,<br/>shedding by criticality"]
  router["Cell router<br/>hash of user id to home cell"]
  subgraph region["One region, for example in-west"]
    c1["Cell 1 of 24<br/>BFF, cart, checkout, orders DB"]
    c2["Cell 2 of 24"]
    cn["Cells 3 to 24"]
    qa["quota-applier<br/>fenced, idempotent"]
    rq["regional_quota"]
  end
  subgraph glob["Global services"]
    ledger["Escrow ledger<br/>Raft SQL, 3 voting regions"]
    alloc["allocator<br/>lease plus epoch"]
    cat["catalog read replicas"]
  end
  user --> edge --> router
  router --> c1
  router --> c2
  router --> cn
  c1 --> rq
  alloc -- "fenced grant" --> ledger
  ledger -- "grant message" --> qa --> rq
  c1 --> cat
```

This is how a fenced grant behaves if the same network break happens again:

```mermaid
sequenceDiagram
  participant W as allocator in-west, epoch 42
  participant S as allocator in-south, epoch 43
  participant L as escrow ledger, majority
  participant A as us-east applier
  Note over W,L: partition, W cut off from the voters
  S->>L: debit reserve 6400, epoch 43
  L-->>S: committed, fence_epoch now 43
  S->>A: grant message, epoch 43
  A->>A: last_epoch 43, applied
  W->>L: debit reserve 4000, epoch 42
  L-->>W: no quorum reachable, write fails
  W->>A: stale grant replayed via mirror, epoch 42
  A->>A: last_epoch 43 is newer, 0 rows, rejected
  Note over W: next check before grant fails, steps down
```

**Results.** On Tuesday 9 January 2029 the team did a network-break test under load. They cut in-west off from the quorum for **180 s**, and left both allocators running on purpose.

- Grants with old epochs refused: **1,312 of 1,312**. **Oversold: 0.**
- Time for the invariant check to find a problem: **5 s** (tested with a test SKU that was broken on purpose).
- Load: **4.2M** edge RPS. Checkout success **99.6%**.
- During load shedding, **31%** of browse traffic got slightly old pages from the edge, and nobody complained.

Prabhu reads the 1,312 line twice. "Every one of those," he says, "is a pair we would have sold twice."

## 6 · Wait, why this? Rapid-fire questions

These questions test the big choices, such as cells and dual write.

### Q1. "Why cells instead of bigger regions?" (Bhavani)

**Reasoning and trade-offs:** A region failure affects many users. in-west alone is 24/64 = 37.5% of users. A cell is 1/64, about 1.6%.

- Bad releases, bad data and very heavy users stay inside one cell.
- You can release a change to one cell first.

The costs are real:

- 64 deployments to manage;
- a routing layer that must never fail;
- more spare capacity in each cell;
- global services (catalog, identity, the ledger) that all cells still share, so they need their own care.

**Bigger regions are better** at small scale. There, running 64 systems costs more in people time than the risk it removes.

### Q2. "Why shed browse before checkout? Browsing is how people find things." (Ajay)

**Reasoning and trade-offs:** We measure success in orders.

- One checkout request is worth hundreds of browse requests.
- Checkout requests are fewer, so protecting them needs little capacity.
- Browse can get a bit worse safely. A product page that is 60 seconds old is almost as good as a new one. A checkout either finishes or fails.

**Protecting browse is better** at the very start of a sale, when people are looking and checkout queues are still empty. So Haat's shedding follows live server load and queue length, not a fixed order.

### Q3. "Why dual write and CDC backfill instead of a weekend maintenance window?" (Janaki)

**Reasoning and trade-offs:** With four regions there is no shared weekend. Saturday night in Mumbai is Saturday morning in Virginia. A 6-hour stop would lose more orders and trust than three months of engineering cost.

Shadow reads also **prove** the new store is correct before anyone depends on it. Comparing found two real bugs (time zone and rounding), not customers.

**A window is better** when:

- the data is small;
- the schema change is too big to run old and new side by side;
- the business can really accept a short outage.

### Q4. "Why not active-passive: one region live, one warm?" (Prabhu, devil's advocate)

Active-passive means one region serves users and the other waits. Active-active means all regions serve users. Prabhu argues the other side on purpose.

**Reasoning and trade-offs:** With active-passive, you can use only half the capacity. Failover becomes a rare, scary event that nobody has practised under real load. Active-active uses every region every day. With escrow, each region can sell locally.

The price is this chapter's problem: you must design for two writers, network breaks and data matching.

**Active-passive is better** when strong global consistency (everyone sees the same data) matters more than local speed, and every write must go through one place. Season 5's ledger, where the unit is money, makes that choice.

## 7 · The cliffhanger

The review is signed, but one line in it matters for the next chapter.

**Monday 15 January 2029, 09:40.** The data move finished three days ago. The Utsav incident review is signed. Weavers are making the restock pairs.

One line in that review gave Bhavani a new weekly task: a "writer audit" (a list of everything that changes stock). She opens it with her first coffee of the week.

```plaintext
Writers to stock (last 30 days)       writes      share
  escrow-ledger / inventory-svc       1.84B       99.99998%
  compat-bridge (core-legacy)         412         0.00002%   last write 2029-01-11 11:31
  ticket HAAT-4471 "temporary, remove after reports migrate"   status: Open (23 months)
```

412 writes out of 1.84 billion. It is a very tiny part. She almost moves on. Then she reads the writer's name again: `compat-bridge`, talking to something called `core-legacy`. The ticket is 23 months old.

She writes in her own notes: *who else writes stock? after the game day.*

Ajay reads over her shoulder. He opens a new page in his notebook and writes the same question.

At 10:00 Shyam walks in with the board observer.

"Good news," he says. "The board wants a **chaos game day** (breaking things on purpose to test) before we sign our biggest partnership yet. I can't say who yet. On Thursday we switch off a whole region, live. On Friday we have an incident-review trip to Coorg."

"Which region?" Bhavani asks.

"in-south. Sixteen cells. The board observer will be in the room."

"Is there coffee in Coorg?" Bhavani asks.

"It's a coffee estate," Shyam says.

"Then I'll come."

**→ Next: [Chapter 6 · The Back Door](#sc-s1-c6)**

## The maths, step by step

This section works out the traffic, stock, timing and cell numbers.

**1. Edge RPS.**

- 2,100,000 + 600,000 + 820,000 + 140,000 + 90,000 + 50,000 = **3,800,000/s**.
- Check in millions: 2.1 + 0.6 = 2.7; + 0.82 = 3.52; + 0.14 = 3.66; + 0.09 = 3.75; + 0.05 = 3.80.

**2. Regional origin.** 820,000 + 140,000 + 90,000 + 50,000 = **1,100,000/s**.

**3. Read/write.**

- Edge reads = 2.1M + 0.6M + 0.82M = 3.52M.
- Writes = 140,000 + 90,000 + 50,000 = 280,000.
- 3,520,000 ÷ 280,000 = **12.57**, about 12.5:1.
- At origin: 820,000 ÷ 280,000 = **2.93**, about 3:1.

**4. Main product stock.** 80,000 + 60,000 + 40,000 + 50,000 + 20,000 = **250,000**. Regional quotas alone = 230,000.

**5. Split brain.**

- New leader: 9,000 + 6,400 = 15,400.
- Old leader: 8,000 + 6,000 = 14,000.
- Total: 15,400 + 14,000 = **29,400**.
- Given out too much: 29,400 − 20,000 = **9,400**.
- Orders: 230,000 + 29,400 = **259,400** = 250,000 + 9,400.

**6. Timing.**

- Network break 20:46:58 to 20:49:30 = **152 s**.
- The last lease renewal reached the quorum at 20:46:58. With a 10 s TTL, the lease ended at **20:47:08**.
- Two leaders from 20:47:09 to 20:48:43 = **94 s**.
- Cycle 211 began at 20:46:43 and took about 120 s. It ended at 20:48:43.
- In practice runs, a 4 s cycle against a 10 s lease gave 2.5× spare time.
- On Utsav day the cycle was 120 ÷ 10 = **12×** the lease.

**7. Bandwidth.**

- CDN: 210,000 × 1.7 MB = 357,000 MB/s = 357 GB/s.
- × 8 = **2,856 Gbit/s ≈ 2.9 Tbit/s**.
- Origin: 1,100,000 × 11 KB = 12,100,000 KB/s = 12.1 GB/s.
- × 8 = **96.8 Gbit/s**.

**8. Detection delay.** The extra grants started about 20:47:12. The alarm was at 21:06:12, so about **19 minutes** later. Almost all of it was the analytics model's 18-minute delay. With the ledger check every 5 s, it takes at most 5 s plus the time the check runs.

**9. Cells.** 24 + 16 + 10 + 14 = **64**. One cell = 1 ÷ 64 = **1.56%** of users. in-west = 24 ÷ 64 = **37.5%**.

**10. Backfill.**

- 1,500 rows/s per cell × 64 cells = 96,000 rows/s.
- 1,900,000,000 ÷ 96,000 = 19,792 s.
- ÷ 3,600 = **5.5 hours** of copy time, spread over 3 nights.

**11. Cut-over pause.** 4 s per cell, one cell at a time. Each user sees at most one 4 s pause. 64 × 4 s = 256 s of total pause time, spread across a week of cut-overs.

**12. Cost (illustrative).** $5.6M ÷ $3.9M = about **1.44×** in the Utsav month (illustrative).

## In plain English

The same idea is told with a single railway track and a token.

Think of a single railway track between two stations. Two trains must never meet on it. So only the station master who holds the **token** for that track may send a train.

One evening the phone line between the stations is cut. The district office tells the master at one end that he now holds the token. The master at the other end is still busy sending a train he planned two minutes ago. He still *believes* he holds the token. Both send trains.

Indian railways solved this long ago with a real token: a metal tablet. The driver must carry it onto the track, and a machine gives out only one. Fencing is the software version. The track itself checks the token's number and refuses an older one.

Where the example fails: a metal token cannot be copied. A number in software protects you only if **every** gate checks it. If one gate does not check, an old token gets through. Remember that sentence.

## Edge cases and exceptions

These cases show what fencing and cells don't solve on their own.

- **Fencing protects only storage that checks the epoch.** A system that accepts writes without checking (an email, a partner API, an old table) is not protected.
- **Escrow can leave stock stuck.** One region has 3,000 unsold pairs while another is sold out. Sales are lost until the allocator moves them, and the allocator stops during network breaks.
- **A Raft ledger needs most voters.** If two of the three voting regions cannot be reached, no grants are saved anywhere. Regions keep selling what they have, but nobody gets more.
- **Cells do not separate shared global services.** A bad catalog release or a ledger outage still affects every cell.
- **Shadow reads compare only what you read.** Columns that no read uses can still be wrong after a move. Checksums (a total used to compare data) during backfill cover what reads do not.
- **"Last in gets refunded" is a rule you choose.** Some customers who paid first in a region with old-epoch grants were still refunded. Write the fairness rule before you need it.
- **Shedding protects orders, not every user.** One person's browse request was dropped so another person's checkout worked. This is on purpose, and a dashboard should show it.

## How to use this in an interview

Here's how to explain global stock and failover in an interview.

This chapter is the "now make it multi-region" part of an interview about flash sales, ticketing or inventory. It usually comes in the last 15 minutes.

**Things to say:**

1. "I would not put one global stock row behind a slow trip across the ocean. I would split stock into regional quotas plus a reserve, so each region sells locally."
2. "A lease tells the coordinator who leads. It does not stop an old leader that is paused or cut off. Every grant carries an epoch. The store refuses anything older than the newest it has seen."
3. "The reserve is in one store that is copied by consensus, so a small group cannot save changes. I check a rule against it every few seconds."
4. "I would put users in cells. Then a bad release or bad data hits about 1.6% of them, not a whole region."
5. "To move the orders, I would write to both stores, backfill with CDC, and compare shadow reads until there are zero differences for a week. Then I switch cell by cell."

| Red flag | Strong answer |
|---|---|
| "Use a distributed lock" with no fencing. | "A lock or lease plus a token that only goes up. The storage checks it on every write." |
| Active-active in many regions with a single global stock row. | "Regional quotas plus a reserve, a fenced allocator, and one ledger with one history for moves between pools." |
| A move all at once, or a move with no shadow-read step. | "Dual write, backfill, shadow reads until zero differences, switch per cell, old store read-only for 30 days." |

**Bar-raiser follow-up.** (A harder extra question.) *"Your escrow ledger has three voting regions, and us-east isn't one of them. us-east is partitioned from all three for ten minutes during the sale. What does a us-east shopper see?"*

**Answer:** They keep buying until us-east's own quota runs out. A reserve in us-east lowers the regional quota locally. Checkout does not need the ledger.

During the break, us-east cannot *receive* new grants. If its quota reaches zero, us-east shows sold out while other regions may still have stock. This is the choice escrow makes on purpose: keep selling locally within a fixed limit, never oversell, and accept some stuck or uneven stock.

When the break ends, the allocator balances the stock again. If the business dislikes stuck stock, it can give us-east a bigger quota at the start. Or it can make us-east a voter, but then every save gets slower for everyone.

## Mini-challenges

Practise with these short problems, then compare your answers.

> **Mini-challenge:** A reserve holds 30,000 units. During a network break, the new leader gives 21,000 from its copy of the reserve. An old leader gives 16,000 from its own copy before it stops. All given units sell. How many units are oversold? What would fencing at the regional applier alone have stopped, and what would it have missed?

<details><summary>Answer</summary>

Given out in total: 21,000 + 16,000 = 37,000. The reserve had 30,000. So **7,000 are oversold**.

Fencing at the applier refuses any grant with an epoch older than one the region has already applied. If the new leader's first grant arrived before the old leader's grant, that region refuses all later old grants.

But a region that never got a new-epoch grant would still accept old grants. It has never seen a newer epoch. So Phase B also fences at the **ledger**: there is one reserve, and the old epoch cannot take from it at all.

</details>

> **Mini-challenge:** Haat runs 64 cells. A bad config release reaches 3 cells before the canary stops it. What share of users is affected? Compare it with a bad release to all of in-west, and with one cell.

<details><summary>Answer</summary>

- 3 cells ÷ 64 = **4.7%** of users.
- All of in-west is 24 ÷ 64 = **37.5%**, eight times worse.
- One cell is 1 ÷ 64 = **1.56%**.

So Haat releases to one cell first, then three, then a region. The release reaches more users only after each step has worked. The 3-cell number also shows why the canary must stop automatically. If a person noticed after 10 minutes, the release would reach many more cells.

</details>

> **Mini-challenge:** The backfill copies 1.9 billion order rows at 1,500 rows a second per cell, in 64 cells at the same time. How long is the copy? Replica delay must stay under 1 s, and during the day the speed must be cut in half. How many nights of 6 hours are needed?

<details><summary>Answer</summary>

- Total speed: 1,500 × 64 = **96,000 rows/s**.
- Time: 1,900,000,000 ÷ 96,000 = **19,792 s**, about **5.5 hours** at full speed.
- If the copy runs only at night at full speed, 5.5 hours fits in one 6-hour night, with little spare time.
- At half speed it takes 11 hours, so two nights.

Haat chose three nights on purpose. The third night covered a pause when shadow reads found the time zone bug. The speed limit kept the delay under 1 s the whole time.

</details>

## Check your understanding

1. **Recall: what is a fencing token, and where is it checked?**

<details><summary>Answer</summary>

It is a number that goes up each time the lease or lock is given: 42, then 43. Every write carries it. The **storage** refuses writes with a token lower than the highest it has seen. At Haat it is checked in the escrow ledger (`fence_epoch <= :epoch`) and in each region's `regional_quota` (`last_epoch <= :epoch`).

</details>

2. **Recall: what are Haat's four criticality classes, from most to least protected?**

<details><summary>Answer</summary>

These follow Google SRE's classes:

- CRITICAL_PLUS (payment webhooks, checkout confirm)
- CRITICAL (reserve, cart writes)
- SHEDDABLE_PLUS (browse API, search)
- SHEDDABLE (recommendations, badges)

Above 85% load, gateways drop requests starting from SHEDDABLE, so checkout keeps working.

</details>

3. **What happens if the allocator checks its lease before every grant but grants still carry no epoch?**

<details><summary>Answer</summary>

The gap gets smaller but does not close. Between "lease still held" and "grant applied" there can be a pause, a slow network or a long queue. A grant checked at 20:47:07 might arrive at 20:47:12, after epoch 43 exists.

Without an epoch on the grant, the region cannot know it is old, and accepts it. The check must be in the storage.

</details>

4. **What happens to us-east's sales if the escrow ledger loses its majority (two voting regions down)?**

<details><summary>Answer</summary>

No new grants can be saved anywhere, so no region gets more stock from the reserve. But every region keeps selling the quota it already has, because a reserve only changes `regional_quota` locally. Sales slow as quotas run out, and some SKUs show sold out early.

Nothing is oversold. The system stays available, up to a fixed limit.

</details>

5. **Which would you choose for a 4-region sale of 250,000 limited items: one global inventory database, or regional quotas with a fenced allocator? Why?**

<details><summary>Answer</summary>

Regional quotas with a fenced allocator. A global database adds a trip across the ocean to every reserve (about 190 ms illustrative from us-east). It puts 90,000 attempts a second on one place.

A network break also stops a whole region from selling. Quotas sell locally and keep selling during breaks. Choose the global database only for low volume, one main region, or when even a short oversell is not allowed.

</details>

6. **Which would you choose for detecting oversell: an invariant on a Kafka-fed analytics model, or a check on the ledger every 5 s? Why?**

<details><summary>Answer</summary>

The ledger check. The analytics model was 18 minutes behind when copying was delayed, exactly when it mattered. So 9,400 orders went through before the alarm. The check should read the real data, almost live, and pause the SKU automatically. Analytics models are fine for trends, not for alarms that must stop money moving.

</details>

7. **Quick calculation: the reserve is 20,000. The new leader grants 15,400 and a stale leader grants 14,000. How many are oversold, and how many orders exist for 250,000 pairs?**

<details><summary>Answer</summary>

- Given out: 15,400 + 14,000 = 29,400.
- Oversold: 29,400 − 20,000 = **9,400**.
- Regional quotas were 230,000, so orders = 230,000 + 29,400 = **259,400**.
- That is 250,000 + 9,400.

Every given unit sold. That is why the number of orders is exactly equal to the quota given out.

</details>

8. **Quick calculation: what is the CDN bandwidth for 210,000 full page loads a second at 1.7 MB each?**

<details><summary>Answer</summary>

- 210,000 × 1.7 MB = 357,000 MB/s = **357 GB/s**.
- Multiply by 8 for bits: 357 × 8 = 2,856 Gbit/s, about **2.9 Tbit/s**.

That is why pages are made at the edge. The origin servers send only 97 Gbit/s, about 3% of what users download.

</details>

## Key takeaways

- Stock in many regions needs escrow: each region sells from its own quota, and a reserve moves between them.
- A lease tells the coordinator who leads. It does not stop an old leader that is paused, slow or cut off.
- Fencing tokens move the check into the storage. Every write carries an epoch, and every gate refuses older epochs.
- Keep one history for anything that moves stock: a ledger copied by consensus, with a rule checked against it every few seconds.
- Drop requests by importance, so checkout keeps working. Let browse show slightly old edge copies.
- Cells make the damage area smaller than a region. They do not protect shared global services.
- Move data with dual write, backfill, shadow reads and a switch per cell. Expect shadow reads to find real bugs.

## What next?

- **Next:** [Chapter 6 · The Back Door](#sc-s1-c6): a chaos game day, a forgotten writer, and the main design plan for the whole season.
- **Deep dive:**
  - [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases)
  - [One global inventory or one per region?](#sd-case-flash-sale/h-deep-dive-7-one-global-inventory-or-one-per-region)
  - [Deployment stamps](#dp-geode-stamps/h-pattern-deployment-stamps)
  - [Leader election with a lease plus an epoch](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing)
- **Challenge the team:**
  - Your fence is checked at the ledger and the regional store. List every other place that writes stock in your own system. Do they all check it?
  - You must choose between a 9,400-pair oversell once, and 6 minutes where no region can sell during each network break. Which would the business choose, and who should decide?
- **Jump to season:** [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html
- https://github.blog/news-insights/company-news/oct21-post-incident-analysis/
- https://docs.aws.amazon.com/wellarchitected/latest/reducing-scope-of-impact-with-cell-based-architecture/what-is-a-cell-based-architecture.html
- https://shopify.engineering/a-pods-architecture-to-allow-shopify-to-scale
- https://sre.google/sre-book/handling-overload/
- https://builder.aws.com/content/3Eun1EEyX6p2e3VYNyRLSJzLuMV/using-load-shedding-to-avoid-overload
- https://stripe.com/blog/online-migrations
- https://github.com/github/scientist
- https://developers.cloudflare.com/waiting-room/
