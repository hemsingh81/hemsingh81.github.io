---
title: Haat · Ch 5 · Two leaders, one warehouse
track: The Scale Chronicles
date: 2026-12-15
summary: Haat's first global sale runs at 3.8 million requests a second across four regions, and a 152-second network partition lets two inventory allocators grant the same reserve stock, overselling 9,400 pairs until fencing tokens, an escrow ledger and cells make it impossible.
---

## In short

Utsav Global is Haat's first sale in four regions at once: 112 million users, 3.8 million requests a second at the edge, and 250,000 pairs of Yuvan's World Capsule. To keep checkout fast everywhere, each region sells from its own **quota** of stock, and a central **allocator** moves units from a global reserve to whichever region is selling fastest. The allocator's leader holds a 10-second lease, but it checked the lease only at the start of each rebalancing cycle, and under sale load a cycle took 120 seconds. When a transit fault cut Mumbai off from the other voters, a standby in Hyderabad took the lease, and for 94 seconds two leaders granted from the same 20,000-pair reserve. They granted 29,400, so Haat sold **9,400 pairs it didn't have**. The fix is a fencing token on every grant, checked by the storage, an escrow ledger on consensus-replicated SQL, cells that shrink the blast radius to 1/64, and a zero-downtime move of 1.9 billion orders into those cells.

| Scale card | Value |
|---|---|
| Users | 112M registered, 41M DAU on Utsav day, 9.5M concurrent |
| Peak RPS | 3.8M at the edge; 1.1M at regional origins |
| Data | orders 1.9B rows / 5.6 TB; Kafka 38 TB a day; media 22 TB |
| Latency target | edge page p50 45 / p95 140 / p99 380 ms; checkout API p99 900 ms |
| Monthly cost | about $3.9M (illustrative); Utsav month about $5.6M (illustrative) |

**You'll learn:**

- why multi-region inventory needs escrow (regional quotas), and what a central allocator buys you;
- why a lease alone cannot stop a stale leader, and how fencing tokens move the check into storage;
- priority load shedding, backpressure and an edge waiting room at millions of requests a second;
- cells as a blast-radius tool, and how they differ from regions;
- a zero-downtime migration of 1.9 billion rows: dual write, backfill, shadow reads, cut-over.

> **Related tracks:** [Lease plus epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing) · [Split brain and failover runbooks](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button) · [Deployment stamps](#dp-geode-stamps/h-pattern-deployment-stamps) · [Load shedding](#sd-resilience/h-load-shedding-and-admission-control)

## Previously on Haat

The Black Friday Bazaar taught Haat that kindness multiplies: three layers of three retries turned one hot Redis key into a 22-minute brownout. The cure was retries at the edge only, with jitter, budgets and deadlines; an L1 cache and key replicas for hot keys; orders sharded by user across 16 clusters; an outbox into Kafka; and an orchestrated checkout saga.

Then, in March 2028, a board-pack panel showed US shoppers waiting 1,460 ms at checkout against India's 410, and one degraded region taking out 31% of checkouts for 47 minutes. Shyam, with Yuvan on video, announced **Utsav Global**: one sale, four regions, a hundred million users, and 250,000 pairs of the World Capsule. The board's condition: "No single region can take us down."

## 1 · The scene and the scale numbers

**Friday 24 November 2028, 20:22 IST. Haat HQ, Bengaluru. The Drop Room.**

The Drop Room used to be a meeting room. Now it has a wall of screens, a map of four regions, and a filter-coffee machine that Bhavani had installed by expensing it as "incident tooling". On video tiles along the bottom: the regional on-call engineers in Hyderabad, Dublin and Virginia, and a production assistant at a mall in Dubai, where Yuvan Malhotra is about to walk on stage.

At **20:30 IST** it will be 15:00 UTC, 15:00 in London and 10:00 in New York. Utsav Global opens everywhere at once. The hero is **sku 310500, Yuvan's World Capsule**: 250,000 pairs woven by Kanchana's cooperative and 31 partner cooperatives over eight months, priced at ₹9,999, $129 or €119 (illustrative).

Prabhu stands at the map with a marker. Over the summer he designed the piece of the system he's proudest of: the **allocator**, which moves stock between regions as demand shifts. "Each region sells from its own quota," he explains to the board observer, who is role-only and polite. "No transatlantic round trip per checkout. The allocator moves pairs from the reserve to wherever they're selling fastest, every five seconds."

"And if the allocator dies?" the observer asks.

"A standby in Hyderabad takes over in ten seconds. Lease-based leadership. We rehearsed it 40 times."

Ajay, in the corner, turns to page 14 of his notebook. It has one line from October: *lease = promise about time. who checks it?* He has never quite worked out what he meant.

| Metric | Value |
|---|---|
| Registered users | **112M** |
| DAU | normal about 9M; Utsav day **41M** |
| Peak concurrent | **9.5M** |
| Edge RPS | **3.8M** = edge-rendered pages 2.1M + waiting-room polls 600,000 + API reads to regions 820,000 + cart writes 140,000 + reserve attempts 90,000 + checkout, payments, webhooks and order status 50,000 |
| Regional origin RPS | 820,000 + 140,000 + 90,000 + 50,000 = **1.1M** |
| Orders committed, peak | **24,000/s** globally |
| Read/write ratio | at the edge about 12.5:1 (3.52M : 280,000); at origin about 3:1 (820,000 : 280,000) |
| Hero SKU 310500 | 250,000 pairs = in-west 80,000 + in-south 60,000 + eu-west 40,000 + us-east 50,000 + **global reserve 20,000** |
| Data | orders 1.9B rows / 5.6 TB on 16 user-sharded clusters; Kafka 38 TB a day; media 22 TB |
| Payloads | product JSON 11 KB; edge-rendered page HTML 48 KB; grant message under 1 KB |
| Bandwidth | CDN: 210,000 full loads/s × 1.7 MB = 357 GB/s ≈ **2.9 Tbit/s**. Origin: 1.1M × 11 KB = 12.1 GB/s ≈ **97 Gbit/s** |
| Latency SLO | edge page p50 45 / p95 140 / p99 380 ms; checkout API p99 900 ms |
| Availability SLO | checkout 99.99%, browse 99.95% |
| RPO (design) | 0 for confirmed orders within a region (synchronous standby); about 2 s or less across regions (asynchronous). Illustrative design choices |
| Inter-region RTT | in-west↔in-south 22 ms, in-west↔eu-west 120 ms, in-west↔us-east 190 ms, eu-west↔us-east 75 ms (illustrative; measure your own) |
| Team | 260 engineers in 34 teams |
| Monthly cost | about $3.9M (illustrative); Utsav month about $5.6M (illustrative) |

**The business goal.** Prove the board's condition: a sale that no single region can take down, and that feels local in every region. Two global retailers are watching; one has offered to stock Haat goods in 300 stores if Utsav goes cleanly.

**The spike.** 9.5 million people at once, in four timezones, for one shoe.

## 2 · The architecture before it breaks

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

**The hot path for a reserve, step by step:**

1. The edge routes each user to a **home region** by latency and health. For the hero SKU the shopper first passes the **edge waiting room**, which issues an HMAC-signed admission token per region and per SKU (the System Design case study covers the lottery; [see it there](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery)).
2. Every request is tagged with a criticality class, in the style of Google SRE:

| Class | Traffic |
|---|---|
| CRITICAL_PLUS | payment webhooks, checkout confirm |
| CRITICAL | reserve, cart writes |
| SHEDDABLE_PLUS | browse API, search |
| SHEDDABLE | recommendations, badges |

   Above 85% utilisation, gateways shed from the bottom up, protecting goodput, the throughput that actually becomes orders. **Backpressure**: waiting-room admission follows each region's checkout queue depth, and Kafka consumers pause when their downstream is slow.
3. In the home region, `inventory-svc` decrements the region's `regional_quota` row for the SKU through C3's gate and buckets. A reserve never leaves the region. That's the point of quotas: **escrow**, where each region holds units it may sell without asking anyone.
4. The checkout saga from C4 runs locally: reserve, hosted payment page, confirm on the user's order shard.

**The allocator loop, every 5 s:**

1. The leader reads regional sell-through rates.
2. It computes a plan: which regions get how many units from the **global reserve**, held back until regions are 60% sold.
3. It writes each grant to its own allocator database (the reserve balance) and publishes it to the `escrow.grants` topic, which Kafka mirrors to every region. A regional applier adds the grant to `regional_quota`.

**The allocator's state** lives in a Postgres cluster in in-west with a synchronous standby in the same region, plus an asynchronous replica in in-south. If the standby allocator takes the lease, it promotes the in-south replica and carries on.

**Leadership.** The leader holds a lease with a 10 s TTL in a 3-node coordination store spread over in-west, in-south and eu-west. Every lease grant bumps an **epoch**: 42 on the day.

Here is the loop Prabhu wrote in June. It passed 40 failover rehearsals.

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

In rehearsals a cycle took about **4 s**, well inside the 10 s lease. Under Utsav load, with 41,000 SKUs × 4 regions and regional appliers slowed by sale traffic, a cycle could take **120 s**. The lease was checked at the top of the loop, and then believed for two minutes.

## 3 · The mistake and the war room

### The mistake

The system allowed a leader to treat a lease as **proof of leadership for a whole cycle**, and allowed regional stores to accept a grant from anyone. Grants carried no epoch, so nothing downstream could tell a current leader from a former one.

It was a reasonable design. The cycle was 4 s and the lease 10 s, with 2.5× headroom, and rehearsals killed the leader cleanly every time. What rehearsals never did was leave the old leader **alive but cut off from the voters**, while still able to reach a region. A lease is a promise about time made to the coordinator; the leader itself doesn't learn it has expired until it next asks.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 20:30:00 | Utsav opens. Edge 3.8M RPS. Shedding holds browse at 85% utilisation. Checkout success 99.8%. Yuvan, on stage in Dubai: "Ten… nine…" |
| 20:46:43 | The in-west allocator starts rebalancing cycle 211. It checks its lease: held, epoch 42. |
| 20:46:58 | A transit-provider fault: **in-west loses connectivity to in-south and eu-west**. The path to us-east stays up on another carrier. |
| 20:47:08 | The lease expires at the coordination quorum (in-south and eu-west). |
| 20:47:09 | The in-south standby acquires the lease: **epoch 42 → 43**. It promotes its replica of the allocator state, reserve 20,000, and starts granting. |
| 20:47:09 to 20:48:43 | **Both allocators grant from "the" reserve for 94 s.** The in-west leader's grants to eu-west re-route through us-east's mirror link. |
| 20:48:43 | The old leader finishes cycle 211, checks its lease, finds it lost, and steps down. |
| 20:49:30 | The partition heals. |
| 20:58:00 | eu-west sells out its quota. us-east keeps selling well past its expected point. |
| 21:06:12 | Alarm: `EscrowInvariantViolation sku=310500 issued=259,400 global_on_hand=250,000`. The invariant job reads a Kafka-fed analytics model that is **18 minutes behind** after the mirroring backlog. |
| 21:07:00 | Bhavani declares SEV-1. Coffee tumbler 11. |
| 21:08:00 | Rebalancing frozen. |
| 21:09:00 | **Shyam:** Yuvan is counting down "last pairs" on stage. |
| 21:10:00 | Hero SKU paused globally. |
| 21:12:00 | In-flight checkouts drain. Final count: **259,400 orders** for 250,000 pairs. |
| 21:30:00 | Allocator patched: lease checked before **every** grant; grants carry the epoch; regional stores reject stale epochs. |

### The war room

```plaintext
#incident-utsav-310500 (created 21:07)

[TRIGGERED] EscrowInvariantViolation · sku=310500 issued=259,400 global_on_hand=250,000
Service: escrow · Urgency: high · SEV-1 · 21:06:12 IST · Assigned: bhavani.menon
Note: source model lag 18m 04s

bhavani.menon   21:07  ack. SEV-1. I'm IC. if that number is real we've oversold 9,400 pairs.
                       first: stop it getting worse. prabhu, can you freeze rebalancing?
prabhu.rao      21:08  allocator in --dry-run. no more grants. regions sell what they hold
ajay.nair       21:08  the invariant model is 18 min behind. so this happened ~20:48
bhavani.menon   21:08  noted. janaki, pull allocator logs both regions 20:45-20:50
shyam.k         21:09  Yuvan is on stage in Dubai doing a countdown to "last pairs".
                       Do I tell him to stop counting?
bhavani.menon   21:09  yes. pause the hero SKU globally, everywhere, now. Shyam: tell his
                       manager "sold out, thank you", nothing else
shyam.k         21:09  doing it 🙏
ajay.nair       21:10  hero paused. in-flight checkouts finishing
janaki.iyer     21:11  two leaders. look:
                       20:47:55.204 allocator-in-west-0  epoch=42 grant reserve->us-east 4000
                       20:47:55.311 allocator-in-south-0 epoch=43 grant reserve->in-south 3000
prabhu.rao      21:12  that's mine. the loop checks the lease once per cycle. a cycle
                       took two minutes today. I've seen this movie. I just didn't
                       recognise myself in it.
bhavani.menon   21:12  noted, and not on you. the system let a lease stand in for a fence.
                       we fix the system. ajay, grant ledger diff please
ajay.nair       21:13  "We've achieved eventual consistency. Eventually, 9,400 people
                       will be disappointed."
bhavani.menon   21:13  ajay
ajay.nair       21:13  sorry. diff in 10 min
[voice note] kanchana.coop  21:20  (0:14, not laughing)
                       "Sixty-three pairs three years ago, Shyam. Nine thousand four
                       hundred now. Same mistake, bigger loom."
```

## 4 · Live debugging

### Step 1 · What did each region actually receive? (Bhavani)

Bhavani compares each region's applied grants with the plan the allocator *meant* to execute, reconstructed from the in-south leader's log after it took over.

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

us-east received **14,400**, against a plan of **6,400**. eu-west received 6,000 that no current plan contains.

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

Two processes, two epochs, two copies of the reserve, both granting. Each believed it was debiting *the* reserve. The in-west leader was debiting its own database in in-west. The in-south leader was debiting the replica it had just promoted. Same starting balance, two histories.

### Step 3 · The lease history (Prabhu)

```plaintext
$ coordctl lease history allocator/leader --since 20:40
20:40:01  holder=in-west-0   epoch=42  renewed  (every 3 s)
20:46:58  holder=in-west-0   epoch=42  renewed  (last renewal to reach the quorum)
20:47:08  holder=in-west-0   epoch=42  EXPIRED  (no renewal seen by quorum in-south,eu-west)
20:47:09  holder=in-south-0  epoch=43  GRANTED
```

The coordination store did its job perfectly. It never had two leaders. The **allocator** did, because the old leader was busy inside cycle 211 and never asked.

> **Wait, why this?** *"The lease expired at 20:47:08. Why didn't that stop the old leader?"* — Ajay
>
> **Reasoning and trade-offs:** Because a lease is a promise about time, made to the coordinator. The coordinator knew at 20:47:08. The old leader would only find out the next time it checked, and it checked once per cycle.
> - **Timing assumptions break.** A long loop, a GC pause or a slow network can all carry a process past its lease without it noticing. Kleppmann's essay on distributed locking makes exactly this point, with a pause instead of a long loop.
> - **Checking more often helps but can't close the gap.** Even checking before every grant leaves a window between "I checked" and "my write landed".
> - **A fencing token closes it.** The coordinator hands out a number that increases with every grant of the lease, 42 then 43. Every write carries it, and the **storage** rejects any write with a number lower than one it has already seen. The check moves from the writer, who can be wrong about time, to the data, which can't.
> - **When leases alone are enough:** efficiency-only work where a duplicate is harmless, such as C3's cache rebuild lock. Two rebuilders waste a query. Two allocators sell shoes that don't exist.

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

A **partial partition**: in-west could still reach us-east, and through us-east's mirror link, eu-west. It couldn't reach the voters. That's the worst shape. A fully isolated leader would have been harmless; this one could still write.

### Step 5 · The grant ledger diff (Ajay)

| Grants from the global reserve, 20:47:09 to 20:48:43 | Units |
|---|---|
| New leader, epoch 43: in-south +9,000, us-east +6,400 | 15,400 |
| Stale leader, epoch 42: us-east +8,000, eu-west +6,000 | 14,000 |
| Granted in total | **29,400** |
| Reserve available | 20,000 |
| **Over-allocation = oversold** | **9,400** |

Check: regional quotas 230,000 + 29,400 granted = 259,400 = orders. Every unit of quota issued was sold.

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

`chronyc tracking` on every allocator and applier host shows offsets under **2 ms**. And the reconciler counts by `grant_id`, not by time window, so skew can't double-count. **Ruled out.**

### Red herring: "The waiting room over-admitted" (Shyam)

Admission decides who may *try*. It cannot create stock. Orders equal quota issued, exactly: 259,400 = 259,400. **Ruled out.**

### Red herring: "A bot farm bought extra" (Janaki)

Bots can change *who* bought, never *how many*: the count is bounded by quota, and quota is what was wrong. **Ruled out**, though the bot team gets a ticket anyway.

> **War story:** GitHub's 21 October 2018 incident had the same shape. A 43-second loss of connectivity led automated tooling to fail over database primaries across the country; a few seconds of writes on the original side hadn't replicated, and service was degraded for just over 24 hours while the two histories were reconciled [incident write-up in Sources].

### The root cause

The allocator treated a lease as proof of leadership for a whole 120 s cycle, and its grants carried no fencing token, so a stale leader behind a partial partition could keep granting from its own copy of the reserve while a new leader granted from another.

**Contributing factors:** a cycle that stretched from 4 s to 120 s under load; reserve state with two copies and no single owner; a resilience feature (mirror re-routing via us-east) that kept the stale leader's grants flowing; and an invariant that read an analytics model 18 minutes behind.

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 21:08 | Freeze rebalancing: allocator to `--dry-run` | Regions can't borrow. us-east sells out of other SKUs early while in-west has spare units sitting idle. |
| 21:10 | Pause the hero SKU globally | About 2 minutes of lost sales on the hero. Yuvan stops his countdown at "four". |
| 21:15 | Identify the 9,400 over-allocated orders: the latest commits in the regions that received stale-epoch grants | A fairness debate. "Last in" is defensible, but nobody loves it. |
| 21:30 | Allocator hotfix: check the lease before **each** grant, put the epoch on every grant, and make regional appliers reject `epoch < last_epoch` | A quick fence without a ledger: the reserve still has two copies, and only the appliers check. |
| Next day | 9,400 customers offered a full refund plus a ₹2,000 / $25 voucher (illustrative), or a 12-week restock | Refunds go through the provider with idempotency keys. 312 cross-currency cases need manual handling. |
| Next day | The invariant check moves off the analytics model and reads the allocator's ledger directly, every 5 s | Adds read load to the allocator database. |

The 21:30 hotfix to the regional applier:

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

1. **One owner of the reserve.** Stock moves between pools in exactly one store, which can't have two histories.
2. **Fence everything.** Every grant carries an epoch, checked at the ledger **and** at the regional store.
3. **Detect in seconds, from the source of truth,** not from an analytics model.
4. **Shrink the blast radius below a region,** so a bad deploy or bad data touches a few per cent of users.
5. **Move 1.9 billion orders into that new shape without a maintenance window.**

#### 1. The escrow ledger

The reserve and every regional pool now live in an **escrow ledger** on a Raft-based distributed SQL database with three voting regions: in-west, in-south and eu-west. A grant commits only with a majority of voters, so a partitioned minority can't commit anything. There is one history.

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

The `fence_epoch <= :epoch` predicate is the fencing token. Once epoch 43 has written to the reserve, epoch 42 updates zero rows, forever. The `CHECK (balance >= 0)` is C1's lesson in its oldest form: the database refuses to go negative, whoever asks.

#### 2. Regional apply, fenced and idempotent

Grants still travel to regions as messages, so the applier must survive duplicates and stale leaders:

```sql
BEGIN;
INSERT INTO applied_grants (grant_id) VALUES (:grant_id);         -- PK: a replay fails here
UPDATE regional_quota
   SET available = available + :qty, last_epoch = :epoch
 WHERE sku_id = :sku AND last_epoch <= :epoch;                   -- stale epoch → 0 rows → ROLLBACK
COMMIT;
```

The fence is checked twice: at the ledger, where the grant is created, and at the region, where it is spent. Defence in depth for the one number that matters.

#### 3. A ledger invariant, every 5 seconds

```text
  for each hot SKU, every 5 s, on the ledger itself:

  sum(pool balances) + sum(units consumed from grants)
      ==  global on_hand

  any mismatch -> pause the SKU automatically, page SRE
```

No Kafka, no analytics model, no 18-minute lag. Time to detect in the rehearsal: 5 s.

> **Wait, why this?** *"Why not one global inventory database? No quotas, no allocator, nothing to split."* — Shyam
>
> **Reasoning and trade-offs:** Because every reserve would cross an ocean, and every reserve would queue on one row.
> - **Latency.** A reserve from us-east to a database in Mumbai pays the round trip, about 190 ms (illustrative), plus a consensus write. Checkout p99 of 900 ms gets eaten by physics.
> - **The hot row again.** 90,000 reserve attempts a second on one global row is C3's diya problem at 360 times the rate. Buckets help, but every bucket still lives in one place.
> - **Availability.** If us-east loses its link to the database, it can't sell at all. With escrow, us-east keeps selling the quota it already holds, even during a partition.
> - **The cost of escrow:** per-region balances are approximate, units can be stranded in a region that stops selling, and you need an allocator, which is exactly what bit us.
> - **When one global database wins:** low volume, one dominant region, or goods where even a brief oversell is unacceptable and buyers will wait. Season 5's ledger makes that choice for money.

#### 4. Cells

Haat stops thinking in regions and starts thinking in **cells**: many isolated copies of the stack, each serving a subset of users and sharing no state with the others. AWS's example is the one Bhavani quotes: with 10 cells, one failing cell leaves 90% of requests unaffected.

- **64 cells**: in-west 24, in-south 16, eu-west 10, us-east 14.
- Each cell is a full stack: BFF, cart, checkout, an orders Postgres cluster with PgBouncer, and Redis.
- Users are homed by `hash(user_id)` to a cell in their home region. Shopify's pods, sets of shops on fully isolated datastores behind a routing layer, are the public precedent.
- Shared global services: catalog (read replicas everywhere), identity, and the escrow ledger.
- A bad deploy or bad data reaches 1/64 of users, about 1.6%, before the canary stops it.

#### 5. Moving 1.9 billion orders without a window

The orders lived on C4's 16 user-sharded clusters. They had to move into 64 cell clusters. Janaki ran the migration with Stripe's four-step pattern, with GitHub's Scientist approach for shadow reads:

1. **Dual write.** Old clusters stay authoritative; every order write also goes to its new cell, as a shadow.
2. **CDC backfill.** 1.9 billion historical rows copied over three nights, throttled to keep replication lag under 1 s.
3. **Shadow reads.** Each read runs against both stores, Scientist-style: return the old result, compare the new one, log mismatches. Sampled from 1% up to 100%.
   - First mismatch rate **0.8%**: a timezone bug in `created_at`.
   - Then **0.002%**: a rounding bug in a currency column.
   - Then **0** for 7 days.
4. **Cut-over per cell.** A 4-second write pause per cell, then flip that cell's routing epoch.
5. Old clusters read-only for 30 days, then dropped.

The migration finished on **12 January 2029**. One loose end: a temporary service called `compat-bridge` kept the cooperatives' old bulk stock import working while the orders moved. It had a ticket, HAAT-4471, marked "temporary". Nobody looked at it during Phase B, because it wasn't on the orders path.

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

How a fenced grant now behaves when the same partition happens again:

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

**Results.** On Tuesday 9 January 2029 the team ran a partition drill under load. in-west was cut off from the quorum for **180 s**, with both allocators deliberately left running.

- Stale-epoch grants rejected: **1,312 of 1,312**. **Oversold: 0.**
- Invariant time-to-detect: **5 s** (it was checked with a deliberately corrupted test SKU).
- Load: **4.2M** edge RPS. Checkout success **99.6%**.
- During shedding, **31%** of browse traffic was served from stale edge copies, and nobody complained.

Prabhu reads the 1,312 line twice. "Every one of those," he says, "is a pair we'd have sold twice."

## 6 · Wait, why this? Rapid-fire questions

### Q1. "Why cells instead of bigger regions?" (Bhavani)

**Reasoning and trade-offs:** A region is a big blast radius: in-west alone is 24/64 = 37.5% of users. A cell is 1/64, about 1.6%. Bad deploys, poison data and noisy tenants stay inside one cell, and you can canary a change to one cell before the rest. The cost is real: 64 deployments to orchestrate, a routing layer that must never fail, more capacity headroom per cell, and global services (catalog, identity, the ledger) that every cell still shares and that therefore need their own care. **Bigger regions win** at small scale, where running 64 stacks costs more in people than the risk they remove.

### Q2. "Why shed browse before checkout? Browsing is how people find things." (Ajay)

**Reasoning and trade-offs:** Goodput is measured in orders. One checkout request is worth hundreds of browse requests, and checkout is rarer, so protecting it costs little capacity. Browse also degrades gracefully: a 60-second-old edge copy of a product page is nearly as good as a fresh one, while a checkout either completes or doesn't. **Browse first wins** at the very start of a sale, when discovery drives everything and checkout queues are still empty. That's why Haat's shedding is driven by live utilisation and queue depth, not a fixed order.

### Q3. "Why dual write and CDC backfill instead of a weekend maintenance window?" (Janaki)

**Reasoning and trade-offs:** There is no weekend across four regions: Saturday night in Mumbai is Saturday morning in Virginia. A 6-hour freeze would cost more in lost orders and trust than three months of engineering. And shadow reads **prove** the new store is correct before anyone depends on it: two real bugs (timezone and rounding) were found by comparison, not by customers. **A window wins** for small data, for a schema change too large to run both shapes side by side, or when a short outage is genuinely acceptable to the business.

### Q4. "Why not active-passive: one region live, one warm?" (Prabhu, devil's advocate)

**Reasoning and trade-offs:** Active-passive halves usable capacity and turns failover into a rare, frightening event that nobody has practised under real load. Active-active exercises every region every day, and with escrow each region can sell locally. The price is exactly this chapter: you must design for two writers, partitions and reconciliation. **Active-passive wins** when strong global consistency matters more than local latency, and every write must go through one place. Season 5's ledger, where the unit is money, makes that choice.

## 7 · The cliffhanger

**Monday 15 January 2029, 09:40.** Three days after the migration finished. The Utsav post-mortem is signed. The restock pairs are on the looms. Bhavani, who now owns a weekly "writer audit" because of a line in that post-mortem, opens her panel with her first tumbler of the week.

```plaintext
Writers to stock (last 30 days)       writes      share
  escrow-ledger / inventory-svc       1.84B       99.99998%
  compat-bridge (core-legacy)         412         0.00002%   last write 2029-01-11 11:31
  ticket HAAT-4471 "temporary, remove after reports migrate"   status: Open (23 months)
```

412 writes out of 1.84 billion. A rounding error. She almost scrolls past. Then she reads the name of the writer again: `compat-bridge`, talking to something called `core-legacy`. The ticket is 23 months old.

She types into her own notes: *who else writes stock? after the game day.*

Ajay, reading over her shoulder, opens his notebook to a new page and writes the same question.

At 10:00 Shyam walks in with the board observer. "Good news," he says. "The board wants a **chaos game day** before we sign our biggest partnership yet. I can't say who yet. Thursday, we evacuate a whole region, live. Friday, post-mortem offsite in Coorg."

"Which region?" Bhavani asks.

"in-south. Sixteen cells. The board observer will be in the room."

"Is there coffee in Coorg?" Bhavani asks.

"It's a coffee estate," Shyam says.

"Then I'll come."

**→ Next: [Chapter 6 · The Back Door](#sc-s1-c6)**

## The maths, step by step

**1. Edge RPS.** 2,100,000 + 600,000 + 820,000 + 140,000 + 90,000 + 50,000 = **3,800,000/s**. Check: 2.1 + 0.6 = 2.7; + 0.82 = 3.52; + 0.14 = 3.66; + 0.09 = 3.75; + 0.05 = 3.80 million.

**2. Regional origin.** 820,000 + 140,000 + 90,000 + 50,000 = **1,100,000/s**.

**3. Read/write.** Edge reads = 2.1M + 0.6M + 0.82M = 3.52M; writes = 140,000 + 90,000 + 50,000 = 280,000. 3,520,000 ÷ 280,000 = **12.57**, about 12.5:1. At origin: 820,000 ÷ 280,000 = **2.93**, about 3:1.

**4. Hero stock.** 80,000 + 60,000 + 40,000 + 50,000 + 20,000 = **250,000**. Regional quotas alone = 230,000.

**5. Split brain.** New leader 9,000 + 6,400 = 15,400. Stale leader 8,000 + 6,000 = 14,000. Total 15,400 + 14,000 = **29,400**. Over-allocation 29,400 − 20,000 = **9,400**. Orders 230,000 + 29,400 = **259,400** = 250,000 + 9,400.

**6. Timing.** Partition 20:46:58 to 20:49:30 = **152 s**. The last renewal reached the quorum at 20:46:58, so with a 10 s TTL the lease expired at **20:47:08**. Dual leadership 20:47:09 to 20:48:43 = **94 s**. Cycle 211 began at 20:46:43 and took about 120 s, ending at 20:48:43. Rehearsal cycle 4 s against a 10 s lease gave 2.5× headroom; the Utsav cycle was 120 ÷ 10 = **12×** the lease.

**7. Bandwidth.** CDN: 210,000 × 1.7 MB = 357,000 MB/s = 357 GB/s × 8 = **2,856 Gbit/s ≈ 2.9 Tbit/s**. Origin: 1,100,000 × 11 KB = 12,100,000 KB/s = 12.1 GB/s × 8 = **96.8 Gbit/s**.

**8. Detection lag.** Over-allocation started about 20:47:12; alarm at 21:06:12, so about **19 minutes**, almost all of it the analytics model's 18-minute lag. With the ledger invariant every 5 s, detection is at most 5 s plus the check's run time.

**9. Cells.** 24 + 16 + 10 + 14 = **64**. One cell = 1 ÷ 64 = **1.56%** of users. in-west = 24 ÷ 64 = **37.5%**.

**10. Backfill.** At 1,500 rows/s per cell × 64 cells = 96,000 rows/s. 1,900,000,000 ÷ 96,000 = 19,792 s ÷ 3,600 = **5.5 hours** of copy time, spread over 3 nights.

**11. Cut-over pause.** 4 s per cell, one cell at a time; each user sees at most one 4 s pause. 64 × 4 s = 256 s of total pause time, spread across a week of cut-overs.

**12. Cost (illustrative).** $5.6M ÷ $3.9M = about **1.44×** in the Utsav month (illustrative).

## In plain English

Two station masters on a single-track railway line. To stop two trains meeting head-on, only the station master holding the **token** for the section may send a train onto it. One evening the phone line between the two stations is cut. The master at one end has been told by the district office that he now holds the token. The master at the other end is still in the middle of signalling a train he scheduled two minutes ago, and he still *believes* he holds it. Both send trains. The Indian railways solved this long ago with a physical token: a metal tablet that a driver must carry onto the section, and a machine that releases only one. Fencing is the software version: the track itself checks the token's number and refuses an older one.

Where it breaks: a metal token can't be copied, but a number in software only protects you if **every** gate checks it. Miss one gate, and an old token walks through. Hold on to that sentence.

## Edge cases and exceptions

- **Fencing protects storage that checks the epoch, and nothing else.** A downstream system that accepts writes without checking (an email, a partner API, a legacy table) is unprotected.
- **Escrow can strand stock.** A region with 3,000 unsold pairs while another sells out means lost sales until the allocator moves them, and the allocator stops during partitions.
- **A Raft ledger needs a majority.** If two of the three voting regions are unreachable, no grants commit anywhere. Regions keep selling what they hold, but nobody gets more.
- **Cells don't isolate shared global services.** A bad catalog deploy or a ledger outage still touches every cell.
- **Shadow reads compare what you read.** Columns no read path touches can still be wrong after a migration. Backfill checksums cover what reads don't.
- **"Last in, refunded" is a policy, not a law.** Some customers who paid first in a stale-granted region were still refunded. Write the fairness rule down before you need it.
- **Shedding protects goodput, not every user.** Someone's browse request was shed so someone else's checkout succeeded. That trade is deliberate, and it should be visible on a dashboard.

## How to use this in an interview

This chapter is the "now make it multi-region" part of a flash-sale, ticketing or inventory interview, usually in the last 15 minutes.

**Things to say:**

1. "I wouldn't put one global inventory row behind a cross-ocean round trip. I'd split stock into regional quotas plus a reserve, so each region sells locally."
2. "A lease tells the coordinator who leads. It doesn't stop a paused or partitioned old leader. Every grant carries an epoch, and the store rejects anything older than the newest it has seen."
3. "The reserve lives in one consensus-replicated store, so a minority can't commit, and I check an invariant against it every few seconds."
4. "I'd put users in cells, so a bad deploy or bad data hits about 1.6% of them, not a region."
5. "To move the orders, I'd dual-write, backfill through CDC, compare shadow reads until mismatches are zero for a week, then cut over cell by cell."

| Red flag | Strong answer |
|---|---|
| "Use a distributed lock" with no fencing. | "A lock or lease plus a monotonically increasing token, checked by the storage on every write." |
| Multi-region active-active with a single global inventory row. | "Regional quotas plus a reserve, a fenced allocator, and a single-history ledger for moves between pools." |
| A big-bang migration, or one with no shadow-read phase. | "Dual write, backfill, shadow reads to zero mismatches, per-cell cut-over, old store read-only for 30 days." |

**Bar-raiser follow-up.** *"Your escrow ledger has three voting regions, and us-east isn't one of them. us-east is partitioned from all three for ten minutes during the sale. What does a us-east shopper see?"*

**Answer:** They keep buying, until us-east's own quota runs out. Reserves in us-east decrement the regional quota locally; nothing on the checkout path needs the ledger. What us-east can't do during the partition is *receive* new grants, so if its quota hits zero, the SKU shows sold out in us-east while other regions may still have stock. That's escrow's deliberate trade: local availability within a bounded budget, never an oversell, at the cost of some stranded or unevenly spread stock. When the partition heals, the allocator rebalances. If the business hates the stranding, it can give us-east a bigger quota up front, or make it a voter, at the price of a slower commit for everyone.

## Mini-challenges

> **Mini-challenge:** A reserve holds 30,000 units. During a partition, the new leader grants 21,000 from its copy of the reserve, and a stale leader grants 16,000 from its own copy, before it steps down. Assuming every granted unit sells, how many units are oversold? What would fencing at the regional applier alone have prevented, and what would it have missed?

<details><summary>Answer</summary>

Granted in total: 21,000 + 16,000 = 37,000, against 30,000 in the reserve, so **7,000 oversold**. Fencing at the applier rejects any grant with an epoch older than one the region has already applied. If the new leader's first grant reached a region before the stale one's, that region rejects every later stale grant. But a region that never received a new-epoch grant (the new leader didn't give it any) would still accept stale grants, because it has never seen a newer epoch. That's why Phase B fences at the **ledger** too: there is one reserve, and the stale epoch can't debit it at all.

</details>

> **Mini-challenge:** Haat runs 64 cells. A bad config deploy reaches 3 cells before the canary halts it. What share of users is affected? Compare that with the blast radius of a bad deploy to the whole of in-west, and with one cell.

<details><summary>Answer</summary>

3 cells ÷ 64 = **4.7%** of users. The whole of in-west is 24 ÷ 64 = **37.5%**, eight times worse. One cell is 1 ÷ 64 = **1.56%**. That's why Haat deploys to one cell first, then three, then a region: the canary's blast radius grows only after each step has proved itself. The 3-cell figure is also why the canary has to stop automatically: a human noticing after 10 minutes would let the deploy reach many more cells.

</details>

> **Mini-challenge:** The backfill copies 1.9 billion order rows at 1,500 rows a second per cell, across 64 cells in parallel. How long is the copy? If replication lag must stay under 1 s and the throttle has to halve the rate during the day, how many nights of 6 hours does it need?

<details><summary>Answer</summary>

Total rate: 1,500 × 64 = **96,000 rows/s**. Time: 1,900,000,000 ÷ 96,000 = **19,792 s**, about **5.5 hours** at full rate. If the copy runs only at night at full rate, 5.5 hours fits in one 6-hour night, with little margin. At half rate it would take 11 hours, so two nights. Haat chose three nights, deliberately: the third night absorbed a pause when shadow reads found the timezone bug, and the throttle held lag under 1 s throughout.

</details>

## Check your understanding

1. **Recall: what is a fencing token, and where is it checked?**

<details><summary>Answer</summary>

A number that increases every time the lease or lock is granted: 42, then 43. Every write carries it, and the **storage** rejects writes whose token is lower than the highest it has seen. At Haat it's checked in the escrow ledger (`fence_epoch <= :epoch`) and in each region's `regional_quota` (`last_epoch <= :epoch`).

</details>

2. **Recall: what are Haat's four criticality classes, from most to least protected?**

<details><summary>Answer</summary>

CRITICAL_PLUS (payment webhooks, checkout confirm), CRITICAL (reserve, cart writes), SHEDDABLE_PLUS (browse API, search) and SHEDDABLE (recommendations, badges), following Google SRE's classes. Above 85% utilisation, gateways shed from SHEDDABLE upwards, so checkout's goodput is protected.

</details>

3. **What happens if the allocator checks its lease before every grant but grants still carry no epoch?**

<details><summary>Answer</summary>

The window shrinks but doesn't close. Between "lease still held" and "grant applied" there can be a pause, a slow network or a long queue. A grant checked at 20:47:07 might land at 20:47:12, after epoch 43 exists. Without an epoch on the grant, the region has no way to tell it's stale, and accepts it. The check must live in the storage.

</details>

4. **What happens to us-east's sales if the escrow ledger loses its majority (two voting regions down)?**

<details><summary>Answer</summary>

No new grants can commit anywhere, so no region gets more stock from the reserve. But every region keeps selling the quota it already holds, because reserves only touch `regional_quota` locally. Sales slow as quotas empty, and some SKUs show sold out early. Nothing is oversold. That's availability within a budget.

</details>

5. **Which would you choose for a 4-region sale of 250,000 limited items: one global inventory database, or regional quotas with a fenced allocator? Why?**

<details><summary>Answer</summary>

Regional quotas with a fenced allocator. A global database adds a cross-ocean round trip to every reserve (about 190 ms illustrative from us-east) and puts 90,000 attempts a second on one place, and a partition stops a whole region from selling. Quotas sell locally and keep selling during partitions. Choose the global database only for low volume, one dominant region, or when even a brief oversell is unacceptable.

</details>

6. **Which would you choose for detecting oversell: an invariant on a Kafka-fed analytics model, or a check on the ledger every 5 s? Why?**

<details><summary>Answer</summary>

The ledger check. The analytics model was 18 minutes behind during the mirroring backlog, exactly when it mattered, so 9,400 orders went through before the alarm. An invariant should read the source of truth, close to real time, and pause the SKU automatically. Analytics models are fine for trends, not for alarms that must stop money moving.

</details>

7. **Quick calculation: the reserve is 20,000. The new leader grants 15,400 and a stale leader grants 14,000. How many are oversold, and how many orders exist for 250,000 pairs?**

<details><summary>Answer</summary>

Granted: 15,400 + 14,000 = 29,400. Oversold: 29,400 − 20,000 = **9,400**. Regional quotas were 230,000, so orders = 230,000 + 29,400 = **259,400**, which is 250,000 + 9,400. Every issued unit sold, which is why the count of orders equals the quota issued exactly.

</details>

8. **Quick calculation: what is the CDN bandwidth for 210,000 full page loads a second at 1.7 MB each?**

<details><summary>Answer</summary>

210,000 × 1.7 MB = 357,000 MB/s = **357 GB/s**. Multiply by 8 for bits: 357 × 8 = 2,856 Gbit/s, about **2.9 Tbit/s**. That's why pages are edge-rendered: origins see 97 Gbit/s, about 3% of what users download.

</details>

## Key takeaways

- Multi-region inventory means escrow: each region sells from its own quota, and a reserve moves between them.
- A lease tells the coordinator who leads. It does not stop an old leader that is paused, slow or partitioned.
- Fencing tokens move the check into the storage: every write carries an epoch, and older epochs are rejected, at every gate.
- Keep one history for anything that moves stock: a consensus-replicated ledger, with an invariant checked against it every few seconds.
- Shed by criticality, so checkout's goodput survives; let browse degrade to stale edge copies.
- Cells shrink the blast radius below a region; they don't protect shared global services.
- Migrate by dual write, backfill, shadow reads and per-cell cut-over, and expect shadow reads to find real bugs.

## What next?

- **Next:** [Chapter 6 · The Back Door](#sc-s1-c6): a chaos game day, a forgotten writer, and the master blueprint for the whole season.
- **Deep dive:**
  - [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases)
  - [One global inventory or one per region?](#sd-case-flash-sale/h-deep-dive-7-one-global-inventory-or-one-per-region)
  - [Deployment stamps](#dp-geode-stamps/h-pattern-deployment-stamps)
  - [Leader election with a lease plus an epoch](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing)
- **Challenge the team:**
  - Your fence is checked at the ledger and the regional store. List every other place stock is written in your own system. Do they all check it?
  - If you had to choose between a 9,400-pair oversell once and 6 minutes of every region unable to sell during each partition, which would the business choose, and who should decide?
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
