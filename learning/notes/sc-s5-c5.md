---
title: Kosh · Ch 5 · Three seconds of money
track: The Scale Chronicles
date: 2026-12-15
summary: At 112M accounts and 3.4M requests a second, Central India goes dark on festival-sale night, a runbook promotes asynchronous DR replicas, and 48,000 acknowledged journals vanish; Kosh rebuilds its ledger on Raft groups placed 2+2+1 across three regions, so RPO 0 costs one round trip.
---

## In short

Kosh now runs the ledger for 112 million accounts and 40 million debit cards. Of 3.4 million requests a second, only 15,000 are money journals, and they are still the hard part. On festival-sale Friday the Central India region loses all outside connectivity. Every ledger cluster had a synchronous standby, but in a second zone of the *same* region, and an asynchronous replica in South India. A runbook, loosened months earlier so a drill would pass, promotes those replicas. They are 1.9 to 3.6 seconds behind, so about 48,000 journals that customers were told had succeeded simply are not there: ₹31.7 crore. Recovering them takes 31 hours and one very close call with `pg_rewind`. The fix is `kosh-ledger-v2`: 64 shards, each a 5-replica Raft group placed 2+2+1 across three Indian regions, so every commit has a copy outside the leader's region. It adds card stand-in, load shedding by criticality, cells for data residency, and a zero-downtime migration.

| Scale card | Value |
|---|---|
| Accounts | 112M (Kosh 38M + six Kosh Core partner banks 74M); 40M Kosh Cards |
| Peak RPS | 3.4M: 3.34M reads, 15,000 money journals, 45,000 non-money writes |
| Data | Ledger 85 TB logical (38 TB hot, 13 months) |
| Latency target | Card auth p99 150 ms; ledger commit p99 38 ms (v2); balance read p99 120 ms |
| Monthly cost | ₹36 crore (about $4.3M) (illustrative) |

**You'll learn:**

- why "we have synchronous replication" says nothing about RPO until you name the failure domain;
- how an asynchronous failover turns seconds of lag into a reconciliation saga, and why `pg_rewind` can delete the evidence;
- how a 5-replica Raft group placed 2+2+1 gives RPO 0 for one cross-region round trip, and what degraded mode costs;
- how card stand-in, criticality-based load shedding and snapshot reads keep a sale alive while a region is down;
- how to migrate a live ledger with a shadow, a dual run, a reconciliation diff and per-shard cutovers.

> **Related tracks:** [RPO and RTO, the two numbers that design everything](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything) · [Synchronous vs asynchronous replication](#sd-replication-sharding/h-synchronous-vs-asynchronous-replication) · [Consensus in plain English](#sd-coordination/h-part-d-consensus-in-plain-english) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control)

## Previously on Kosh

On Dhanteras Saturday in [Chapter 4](#sc-s5-c4), a partner's documented retries met Kosh's de-duplication on a transport ID, and 1,906 remittances were credited twice: ₹5.28 crore. The same morning, REPEATABLE READ let 3,317 joint families overrun their shared overdraft by ₹1.47 crore, through write skew. Vimala gave the family rule a row (`joint_pool`), keyed partner credits on `remittance_ref`, made cross-border payments idempotent sagas, sharded the ledger 64 ways and turned Jaya's spreadsheet into `recon-svc`. Then Mallika noticed the DR panel: asynchronous replicas up to 3.4 seconds behind. Padma arrived with a regulator's letter demanding demonstrable RPO zero, six Kosh Core partner banks and forty million debit cards. "Zero," she said. "Not 'about zero'." Arvind told the board the synchronous standbys gave RPO zero. Vimala's question, zone or region, never made it onto the board's slide.

## 1 · The scene and the scale numbers

**Festival-sale Friday, Year 4, month 10. 19:11:48. The Kosh operations centre, BKC.**

The sale's biggest hour has just begun. On the wall, the card-authorisation panel ticks at 4,500 a second, success rate 99.4%. Merchants across India, the Gulf and Southeast Asia are running "8 p.m. flash" offers, and Kosh Core's six partner banks are pushing their own customers' payments through Kosh's ledger. A second team in Chennai is on the bridge for overnight cover.

Mallika's timer reads `00:00:00`, ready. Subhash's Why Book is at page 240; the newest heading says *"RPO = ? (ask Vimala, which failure)"*. Ketan is watching card-fraud scores. Jaya has brought dinner for everyone and a printed copy of the intraday recon, because she does not trust a screen on sale night.

Earlier that evening Arvind told the room the new ledger, `kosh-ledger-v2`, would be "a formality" by next year: "We already have sync standbys. It's one config flag to point them across regions." Jaya held out the steel jar. He paid.

Padma sits in the glass room with the brass *tijori* paperweight in front of her. She has not touched it all evening.

| Item | Value | Derivation |
|---|---|---|
| Accounts | 112M | Kosh 38M + six Kosh Core partner banks 74M; 40M Kosh Cards issued |
| DAU | 41M | 37% of accounts |
| **Peak RPS** | **3.4M** | 3.34M reads + 60,000 writes |
| Reads | 3.34M | App and partner-bank channels 2.44M (4.88M concurrent sessions × 0.5 a second); merchant and aggregator status 620,000; Kosh Core inquiries 280,000 |
| Writes | 60,000 | Money journals 15,000 + non-money 45,000 |
| **Money journals/s** | **15,000** | Card authorisation holds 4,500, P2P and merchant payments 5,200, incoming collections 3,600, payouts 900, cross-border 300, Kosh Core postings 500 |
| Postings/s | 45,000 | About 3 per journal |
| Read:write | 56:1 | 3.34M ÷ 60,000 |
| Daily journals | 162M (average 1,875/s) | Peak ≈ 8× average, the same ratio as Chapter 4 |
| Per ledger shard | 234 journals/s, about 700 postings/s | 15,000 ÷ 64 |
| Data | Ledger 85 TB logical; 38 TB hot (13 months), the rest in an immutable archive | |
| Payloads | Card auth message about 1 KB; balance read 0.7 KB; average API exchange 2 KB | |
| Bandwidth | API egress about 53 Gbit/s | 3.34M × 2 KB = 6.7 GB/s |
| Latency SLA | Card auth (Kosh's internal budget) p50 45 ms, p95 80 ms, p99 150 ms; ledger commit p99 38 ms (v2 target); balance read p99 120 ms | |
| Availability target | 99.99% for card auth and payments (4.38 minutes a month); 99.95% for the rest | |
| Team | 520 | |
| Cost | ₹36 crore a month (about $4.3M) (illustrative) | |

**The card-auth budget (illustrative, Kosh internal).** Ingress 8 ms + parse and validate 3 ms + fraud score 25 ms + ledger hold commit 30 ms + response 5 ms = **71 ms at p99**, against a 150 ms objective. Card networks' own issuer timeouts are network-specific, so check your network's rules; Kosh designs to its own budget.

**Is 15,000 money journals a second believable?** As a sanity anchor, UPI processed 754.37 million transactions on its record day, 18 October 2025. That is about 8,700 a second averaged across the whole country for a whole day. Kosh's 15,000 is a festival **peak minute** across India, the Gulf and Southeast Asia, about 8× Kosh's own daily average of 1,875 a second. It is big, and it is a peak, not a plateau.

As every season reminds us: 98% of this traffic is reads, served from caches, replicas and snapshots. **The hard part is 15,000 journals a second that must survive the loss of a whole region.** Tonight's business goal is the sale's biggest hour, with every partner bank watching.

## 2 · The architecture before it breaks

Ledger v1 is Chapter 4's design, grown up: 64 shards, now on **16** PostgreSQL clusters (4 shards each). Each cluster has three copies.

```mermaid
flowchart LR
  net["Card network<br/>STIP on timeout"] --> edge["Global traffic manager<br/>and api-gateway"]
  apps["Apps, merchants,<br/>Kosh Core banks"] --> edge
  subgraph ci["Central India"]
    auth["auth-svc leaders"]
    led["ledger-svc leaders"]
    p1[("PG primary, zone 1<br/>16 clusters, 64 shards")]
    s2[("Sync standby, zone 2<br/>FIRST 1 z2")]
  end
  subgraph si["South India"]
    dr[("Async DR replicas<br/>lag 1.9 to 3.6 s")]
    auto["Failover automation<br/>lag threshold 64 MB"]
    ksi["Kafka South India"]
  end
  edge --> auth
  edge --> led
  auth --> led
  led --> p1
  p1 -- "sync WAL" --> s2
  p1 -- "async WAL" --> dr
  auto -.-> dr
```

**Hot path: a card authorisation.**

1. The card network sends an authorisation request (ISO 8583 message type 0100) to `auth-svc` in Central India.
2. `auth-svc` validates it, asks `fraud-svc` for a score (25 ms budget) and calls `ledger-svc.Hold` for the amount.
3. `ledger-svc` writes the hold and its outbox row in one transaction on the shard's primary, in zone 1.
4. PostgreSQL waits until the zone-2 standby has flushed the WAL (`synchronous_commit = on`, `FIRST 1 (z2)`), then commits.
5. The WAL also streams **asynchronously** to the South India replica, typically 0.4 to 1.1 seconds behind; at the sale peak, 1.9 to 3.6 seconds.
6. `auth-svc` answers approve or decline (0110). If Kosh does not answer in time, the network's stand-in processing (STIP) decides on Kosh's behalf using parameters Kosh supplied: approve up to ₹5,000 for low-risk cards.

**The failover path, runbook R-7 ("region down, promote DR").**

1. Confirm Central India is unreachable from two other vantage points.
2. For each ledger cluster, switch off synchronous mode, because the synchronous standby is in the dead region.
3. Promote the South India replica if its lag is under the automation's `maximum_lag_on_failover`.
4. Repoint `ledger-svc` and `auth-svc` to South India.

Here is the configuration that step 3 reads, Patroni-style (shape only; check your tool's docs):

```yaml
# ledger-07 · failover automation (excerpt)
synchronous_mode: true                  # never promote a standby unless it has every commit
maximum_lag_on_failover: 67108864       # 64 MB. Raised from a low value during the DR drill
                                        # five months ago "so the drill would pass". Never reverted.
postgresql:
  parameters:
    synchronous_standby_names: 'FIRST 1 (z2)'    # zone 2, same region
    synchronous_commit: 'on'
```

Each cluster writes about 937 journals a second at peak, about 5 KB of WAL each, so about 4.7 MB a second. 64 MB of permitted lag is therefore about **13.6 seconds of money** that a promotion is allowed to lose.

In Patroni's documented behaviour, `synchronous_mode` means the automation won't promote a standby "unless it is certain that the standby contains all transactions"; in asynchronous mode the cluster "is allowed to lose some committed transactions", bounded by `maximum_lag_on_failover`. Runbook R-7's step 2 is the moment a promise becomes a threshold.

## 3 · The mistake and the war room

### The mistake

Synchronous replication protected Kosh against the loss of a **zone**: a disk, a rack, a building. The regulator's letter and the business needed survival of a **region**. Both copies that mattered lived in Central India; the only copy elsewhere was asynchronous. PostgreSQL's documentation is exact about what that means: with asynchronous replication, "the amount of data loss is proportional to the replication delay at the time of failover".

The lag threshold that turned "promote DR" from forbidden into allowed was a drill shortcut. Five months earlier, the DR drill kept failing its "promote within three minutes" check because lag under load exceeded the original threshold, so someone raised it to 64 MB and the drill went green. The runbook then let a human under pressure press the button. Mallika ran R-7 exactly as written. Arvind approved it, because card-auth success was at 61% on the biggest hour of the year. Neither of them was careless. The system allowed it.

### Live incident timeline

| Time | Event |
|---|---|
| 19:12:04 | Central India loses connectivity to the outside world and to other regions, both zones. DR replica lag at that instant: 1.9 to 3.6 s by cluster, mean 3.2 s |
| 19:12:20 | Alert: `auth-svc success 97% → 61%`. STIP reason codes: issuer unavailable or timeout |
| 19:12:40 | Merchant posts: "cards declining at checkout, festival sale ruined" |
| 19:13:10 | Mallika: SEV-1, timer on. "What do we know: CI is dark. What do we think: region, not us. What do we do: runbook R-7." |
| 19:13:45 | Padma: "The sale's biggest hour. How long?" Arvind: "Runbook says three minutes." |
| 19:14:40 | `promote-dr` runs. 16 South India replicas promoted; every lag check passes, all under 64 MB |
| 19:15:00 | Card-auth success back to 96%. South India has 60% of peak capacity, so load shedding begins |
| 19:21:00 | Jaya: "Card-network clearing shows auths we have no hold for." |
| 19:34:00 | Count: about 48,000 journals acknowledged to clients but absent on the new primaries |
| 20:05:00 | Vimala: "We didn't lose a region. We lost three seconds, sixteen times." |
| 21:03:00 | Central India returns. Automation starts `pg_rewind` on the old primaries. Mallika kills it with 40 s to spare |
| 21:10:00 | Subhash: "So the evidence was going to be deleted by the cleaner." Vimala: "The cleaner was following the runbook too." |
| 21:30:00 | Old primaries fenced: read-only, epoch bumped. Extraction begins |
| Sat 02:30:00 | Replay complete except exceptions |
| Sun 09:00:00 | Exceptions resolved or in collections |

### The war room

```plaintext
#inc-5102-ci-region  (created 19:13 by mallika.d)

[PagerDuty] TRIGGERED  KOSH-INC-5102  P1  (temple bell)
service : auth-svc / card-authorisation
alert   : success rate 61.2% over 60 s (objective 99.99%)
detail  : STIP advices rising; issuer-unavailable reason codes from card network
first   : 19:12:20 IST    acked: 19:12:31 by mallika.d

mallika.d   19:13  SEV-1. Clock's running. KNOW: Central India dark from outside, both
                   zones. THINK: region event, not our code. DO: runbook R-7.
arvind.k    19:13  Sync standbys are in zone 2. Also CI. So promote South India.
vimala.r    19:13  What's the DR lag right now?
mallika.d   19:13  Last scrape before CI went dark: 1.9 to 3.6 s. All under the 64 MB gate.
vimala.r    19:13  Under the gate is not zero. Every second of lag is about 15,000 journals.
padma.c     19:13  The sale's biggest hour. How long?
arvind.k    19:13  Runbook says three minutes.
padma.c     19:14  And if we don't?
mallika.d   19:14  Network stand-in approves small, declines big. 39% of card attempts
                   declining now. Transfers and payouts all failing.
padma.c     19:14  Then do it. Write down what we're choosing.
arvind.k    19:14  Approved. Promote.
mallika.d   19:14  promote-dr started 19:14:40. 16/16 promoted. Shedding non-critical.
ketan.s     19:16  Fraud scores fine in SI. Features 4 min stale, rules-only fallback on.
jaya.p      19:21  Card-network clearing shows auths we have no hold for. Lots.
subhash.m   19:27  Comparing client ack logs from api-gateway against the new primaries.
                   Journals we said "OK" to are missing. Thousands per cluster.
vimala.r    19:34  About 48,000. Same window everywhere: the last few seconds before 19:12:04.
padma.c     19:35  Whose money is it, and where is it right now?
vimala.r    19:35  It's in Central India. On sixteen disks we can't reach. If CI comes back,
                   nobody touches those disks until we've copied every journal off them.
mallika.d   19:36  Noted as a hard rule. Disabling any auto-rejoin when CI returns.
mallika.d   21:03  CI back. ...automation already started pg_rewind on ledger-03. KILLING IT.
mallika.d   21:03  Killed. 40 s before it would have started copying over the old WAL.
                   The other 15 never started.
subhash.m   21:10  So the evidence was going to be deleted by the cleaner.
vimala.r    21:10  The cleaner was following the runbook too.
```

## 4 · Live debugging

### Step 1 · Compare what we said yes to with what the ledger has

Jaya's clearing file was the first clue. Subhash makes it precise: `api-gateway` keeps a client acknowledgement log of every journal ID it returned "OK" for. He compares it with journals per second on the new primaries.

```plaintext
ledger journals/s (new primaries, South India) vs gateway acks/s, by cluster
cluster    last ack seen on new primary   gateway acks after it   gap
ledger-01  19:12:01.9                      2.1 s of acks           missing
ledger-02  19:12:00.8                      3.2 s                   missing
ledger-03  19:12:02.1                      1.9 s                   missing
…
ledger-16  19:12:00.4                      3.6 s                   missing
window of the hole: 19:12:00.4 to 19:12:04.0, varies by cluster, mean 3.2 s
```

### Step 2 · Read the replication state just before the region vanished

The South India metrics store still holds the last scrape from Central India:

```plaintext
pg_stat_replication (scraped 19:12:03 from CI primaries)
application_name   state      sync_state   replay_lag
z2-standby         streaming  sync         00:00:00.004
dr-south           streaming  async        00:00:01.9 … 00:00:03.6   (16 clusters)
```

The zone-2 standby was `sync` and four milliseconds behind: perfect, and in the dead region. The South India replica was `async`. Nothing was wrong with replication. It did exactly what its configuration promised.

> **Wait, why this?** *"We had synchronous replication. Every commit waited for the standby. How did we lose data?"* — Subhash
>
> **Reasoning and trade-offs:** Synchronous to the wrong failure domain. With synchronous commit, data is lost only "if both the primary and the standby suffer crashes at the same time", and a region event is exactly that: zone 1 and zone 2 went together. The only copy outside the region was asynchronous, and asynchronous failover loses exactly the replication delay at that moment. Your RPO is set by the **farthest replica that must acknowledge a commit**, not by the word "synchronous". Moving that acknowledgement to another region costs a cross-region round trip on every commit: about 20 ms between Central India and South India.
>
> *When the alternative wins:* same-region synchronous replication is the right choice when your threat model is a disk, a node or a zone, and when your business can accept a regional RPO of seconds. Many systems can. A core ledger with a regulator asking for zero cannot.

### Step 3 · Find where the commits actually are

```bash
$ cat /pgdata/ledger-07/pg_wal/00000008.history        # on the new primary (South India)
7	2F/8A3C1E28	no recovery target specified
$ psql -h ledger-07-ci-z1 -c "SELECT pg_current_wal_lsn(), (SELECT timeline_id FROM pg_control_checkpoint());"
 pg_current_wal_lsn | timeline_id
--------------------+-------------
 2F/8B5D0A40        |           7          # the old primary, fenced, still on timeline 7
```

The new primary forked onto timeline 8 at LSN `2F/8A3C1E28`. The old primary's WAL runs on to `2F/8B5D0A40`: about 18 MB more, the commits that never reached South India. They exist **only** on the old primary's disk. Which is why the 21:03 `pg_rewind` was so dangerous: it resynchronises a diverged old primary from the new one, so the target ends up like a base backup of the source and its post-fork changes are overwritten.

### Step 4 · Read the automation that allowed it

```bash
$ grep -rn maximum_lag_on_failover deploy/ledger-*/failover.yml | head -3
deploy/ledger-01/failover.yml:4: maximum_lag_on_failover: 67108864
deploy/ledger-02/failover.yml:4: maximum_lag_on_failover: 67108864
$ git log -S 67108864 --format='%h %ad %s' deploy/ | tail -1
4c1e9a0 Year 4 month 5  dr-drill: relax failover lag gate so promotion passes under load
```

Observed lag at failover: up to 3.6 s × 4.7 MB/s ≈ 17 MB, well under the 64 MB gate. Promotion was allowed for every cluster. The commit message is honest, which Vimala points out is more than most.

### Red herring: "the card network is down"

At 19:12 Ketan and half the room assume the card network itself failed, because declines spiked everywhere at once. The network's status page is green, and more importantly the STIP reason codes on the advices say "issuer unavailable / timeout": the network was up and answering *for* Kosh because Kosh was not answering. Ruled out in four minutes.

### Red herring: "Kafka lost the events"

At 19:40, with 48,000 journals missing from the ledger, someone checks whether their events reached Kafka. The South India Kafka cluster is healthy, replication factor 3, no under-replicated partitions, no consumer errors. The missing events were never produced: each journal's outbox row was written in the same transaction as the journal (Chapter 2's lesson), so the events vanished with the commits. That is the outbox working correctly. Ruled out.

### Step 5 · Count what the network decided for us

```plaintext
card network advices (0120) for Kosh BINs, 19:12:04 to 19:14:40 (156 s)
auth attempts            702,000      (4,500/s × 156 s)
approved by STIP         428,000      (61%)   within Kosh's stand-in parameters
declined by STIP         274,000      (39%)
```

Advices report a decision already taken; the receiver "can only accept, not reject". Every one of those 428,000 approvals must be posted to the ledger, whatever the balance now says.

### Step 6 · Extract the lost journals

On each fenced old primary, list journals committed after the fork LSN and anti-join them against the new primary:

```sql
-- on the fenced old primary (read-only), export journal_ids committed after the fork
COPY (SELECT journal_id, client_id, idem_key, kind, created_at
        FROM journal
       WHERE created_at >= '…19:11:58'          -- generous lower bound
     ) TO '/fence/ledger-07-tail.csv' CSV;
-- on the new primary: which of those are missing?
SELECT count(*) FROM tail_import t
 WHERE NOT EXISTS (SELECT 1 FROM journal j WHERE j.journal_id = t.journal_id);
--  3,016          (ledger-07; all 16 clusters: 48,000)
```

### The root cause

The ledger's only out-of-region copy was asynchronous. When Central India vanished, runbook R-7 switched off synchronous mode and promoted South India under a lag gate that a drill had loosened to 64 MB. Each cluster lost its last 1.9 to 3.6 seconds of acknowledged commits.

**Lost journals = 15,000 a second × 3.2 s mean lag = 48,000.**

| Type | Rate (/s) | × 3.2 s |
|---|---|---|
| Card auth holds | 4,500 | 14,400 |
| P2P and merchant payments | 5,200 | 16,640 |
| Incoming collections | 3,600 | 11,520 |
| Payouts | 900 | 2,880 |
| Cross-border | 300 | 960 |
| Kosh Core postings | 500 | 1,600 |
| **Total** | **15,000** | **48,000 (₹31.7 crore; average ₹6,604)** |

Two contributing factors made it worse. Automatic rejoin would have destroyed the only copy of those journals. And nothing alerted on "acks without journals"; Jaya found it from a clearing file.

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| Fri 19:16 | Shed: statements, analytics and marketing off; merchant status polling limited to one per 5 s with `Retry-After` | Merchants complain about slow payment-status screens |
| Fri 19:18 | Balance reads served from cached snapshots labelled "as of hh:mm:ss", at most 5 s stale | Customers see slightly old balances; support scripts explain the label |
| Fri 19:25 | Automated DR promotion frozen; manual and two-person only; lag gate set to 0 | Slower recovery next time, by design |
| Fri 21:03 | Automatic rejoin (`pg_rewind`) disabled on the old primaries | 16 clusters must be rebuilt by hand later |
| Fri 21:30 | Old primaries fenced: read-only, epoch bumped so no service will accept them as leader | Central India unusable for the ledger until rebuilt |
| Sat | Customer communications; the regulator notified (timelines per the regulator's rules; check them, don't assume) | Reputational cost, and a very long letter |

The fencing step is three commands per cluster, run by two people reading each line aloud:

```bash
# on each old primary in Central India, 21:30 onwards
psql -c "ALTER SYSTEM SET default_transaction_read_only = on;" -c "SELECT pg_reload_conf();"
kosh-epoch bump --cluster ledger-07 --reason inc-5102      # services now reject epoch 7 writers
kosh-routing deny --cluster ledger-07-ci --role primary     # no traffic, ever, until rebuilt
```

**Operation Three Seconds: the reconciliation saga.** Vimala's plan fits on the glass:

1. Fence the old primaries (done at 21:30).
2. Extract every journal committed after each cluster's fork LSN.
3. Re-post each one through `ledger-svc` **with its original `journal_id` as the idempotency key**, keeping the original value date, so statements and interest come out right.
4. Send everything that can no longer post cleanly to an exceptions queue for humans.

| Result | Count |
|---|---|
| Re-posted cleanly | 46,250 |
| Already present: the client had retried with the same key after failover, so the ledger answered `exists` (Chapter 1's idempotency keys, paying off) | 410 |
| Exceptions to operations (insufficient funds now, closed merchants, card reversals): ₹1.1 crore | 1,340 |
| **Total** | **48,000** |

It took 31 hours. On the card side, once the 428,000 network stand-in advices were posted as accept-only entries, 3,870 cards went below zero, ₹1.9 crore in total, and went to collections. Vimala pins a printout of GitHub's 2018 post-incident analysis on the wall: a 43-second connectivity loss, a cross-country failover, writes stranded on the old side, and 24 hours of degraded service chosen deliberately to protect data integrity. "Seconds of lag," she says, "become a day of reconciliation. Every time."

### Phase B · The permanent fix

`kosh-ledger-v2` had been in build since the regulator's letter, nineteen months earlier, and was running only in staging on sale night. The incident turned "next year" into "this quarter".

**Design goals:**

1. **RPO 0 for money**, against the loss of any one region, proved by an acknowledgement log and not by a slide.
2. **Ledger writes recover by themselves in seconds**, with no human choosing how much money to lose.
3. **Card authorisation survives anything**, with bounded exposure.
4. **Degrade on purpose**: decide in advance what is shed first.
5. **Residency by design**: Indian payment data stays in India.
6. **Migrate without downtime**, with a tested way back.

**1. `kosh-ledger-v2`: a consensus-replicated ledger.** 64 shards; each shard is a **5-replica Raft group placed 2+2+1** across Central India, South India and Jio India West, the same shape CockroachDB documents for region survival. A commit needs 3 of 5 replicas durable, so at least one acknowledgement always comes from outside the leader's region.

- **Normal latency.** With the leader in Central India, the quorum is the leader, its local follower and the nearest South India replica (RTT 20 ms). Commit ≈ 20 ms + about 1 ms fsync + a 2 ms batching window ≈ 23 ms, so **p50 24 ms and p99 38 ms** with tail effects.
- **Degraded latency.** Lose Central India and South India's 2 + Jio India West's 1 = 3 replicas: still a majority. The new leader in South India must wait for Jio India West (RTT 41 ms), so the floor is about 44 ms and **p99 about 61 ms**.
- **Beyond that, stop.** Lose one more replica while degraded and the shard has no majority, so it refuses writes. That is the CP choice, on purpose; card stand-in covers authorisations.
- **Batching.** Group commit of up to 8,000 postings or a 2 ms window per round, inspired by TigerBeetle's batches of up to 8,190 transfers, where replication cost is paid once per batch.
- **Native two-phase holds** with timeouts, like TigerBeetle's pending transfers; an unclaimed card hold expires and returns its amount.

> **Wait, why this?** *"Five replicas in a 2+2+1 shape is a lot of machines. Why not three replicas, one per region?"* — Arvind
>
> **Reasoning and trade-offs:** Three replicas, one per region, also survive a region: lose one and 2 of 3 remain. Both shapes pay one cross-region round trip per commit; the difference is what happens on a bad day. With one replica per region, a single node failure moves leadership to another region, and after a region loss the very next failure (one disk, one node) stops writes for that shard. With 2+2+1, normal commits need the local follower plus one replica in the nearest other region, a single machine failure leaves a same-region replica to take over leadership, and a region loss still leaves three replicas. It survives a region loss with a majority left, the shape CockroachDB documents for region survival. The cost: 5 copies of 38 TB hot data instead of 3, and more members means slower writes and more to operate.
>
> *When the alternative wins:* three replicas, one per region, win on cost when region loss is the only threat you design for, when write volume is modest, and when you can tolerate a stall if a second failure follows the first.

**2. Fencing epochs everywhere.** Every Raft leader term is an epoch. `ledger-svc`, the outbox relay and the stand-in replayer stamp each request with the epoch they believe in, and replicas reject anything older, the fencing-token idea from Kleppmann. An old leader that wakes up after a pause cannot write.

```go
// kosh-ledger-v2 · replica apply path
func (r *Replica) Accept(req Append) error {
    if req.Epoch < r.currentEpoch {
        return fmt.Errorf("stale epoch %d < %d: fenced", req.Epoch, r.currentEpoch)
    }
    return r.log.Append(req)
}
```

**3. Cells and residency.** Kosh splits into three cells. `cell-in` (Central India, South India, Jio India West) keeps Indian payment data in India; the RBI's FAQ says "the entire payment data shall be stored in systems located only in India", with defined exceptions for the foreign leg of cross-border payments. `cell-ae` and `cell-sg` follow the same shape with three failure domains chosen within what each country's rules and the cloud's region list allow; their round-trip times differ, so check the Azure latency page before you copy the numbers. Money between cells is Chapter 4's cross-border saga, never a cross-cell transaction.

**4. Kosh's own stand-in: `auth-standin`.** Instead of leaving every decision to the network's STIP, Kosh runs stateless deciders in each region.

- A replicated **allowance table**: allowance = min(available balance, ₹5,000 for low-risk cards, ₹1,500 for medium), refreshed every 60 seconds from ledger snapshots.
- Approvals are written as **advices** (accept-only) to an in-region durable log: Kafka, replication factor 3, `acks=all`.
- When the ledger is reachable again, advices are replayed as forced posts keyed by `auth_id`, so a replay twice is harmless.
- Replay is rate-limited so it never crowds out live authorisations, the trap described in [the stand-in replay question](#perf-m10/h-q464-stand-in-replay-crowds-out-live-card-authorisations).

```go
// auth-standin · decide one authorisation without the ledger
func (s *Standin) Decide(a Auth) Decision {
    al, ok := s.allowances.Get(a.CardID)                 // refreshed every 60 s
    if !ok || al.Age() > 5*time.Minute { return Decline(IssuerUnavailable) }
    room := min(al.AvailablePaise, tierCap(al.RiskTier)) - s.spent.Get(a.CardID)
    if a.AmountPaise > room { return Decline(InsufficientStandinLimit) }
    s.spent.Add(a.CardID, a.AmountPaise)
    s.advices.Append(Advice{AuthID: a.ID, CardID: a.CardID, AmountPaise: a.AmountPaise})
    return Approve()
}
```

**5. Load shedding by criticality.** The admission controller `shed` tags every request with one of the four classes from Google's SRE book and drops the lowest first:

| Class | Traffic |
|---|---|
| CRITICAL_PLUS | Card auth, payment confirmations |
| CRITICAL | Transfers, payouts |
| SHEDDABLE_PLUS | Balance reads (fall back to an "as of" snapshot) |
| SHEDDABLE | Statements, analytics, marketing |

Clients use adaptive throttling with K = 2 over a two-minute window, and a per-client retry budget of 10%, so a struggling region is not finished off by its own customers' retries. The pattern is explained in [the resilience track](#sd-resilience/h-load-shedding-and-admission-control).

**6. Zero-downtime migration, v1 to v2.** The approach follows Stripe's online migrations (dual write, change reads, change writes, remove old data) and GitHub's Scientist for comparing reads, adapted to a ledger:

1. **Shadow.** Logical decoding from each v1 cluster feeds v2 in per-account order. v2 serves nothing.
2. **Dual run, 6 weeks.** A reconciliation diff every 5 minutes per shard: balances, journal counts and an hourly hash chain of journal IDs per account. It found three classes of bug: FX half-even rounding applied at a different step, the order of a pending hold and its void, and value dates computed in the wrong time zone. After the fixes: **21 consecutive days, 3.4B journals, 0 diffs**.
3. **Shadow reads.** 1% of balance reads are served by v1 and compared with v2, Scientist-style, always returning v1's answer: 0 mismatches in 14 days.
4. **Cutover, per shard.** Drain (a 350 ms write pause), final diff, epoch bump, routing flip. v1 stays as a **reverse shadow** for 30 days, fed from v2, so rolling back is a routing flip too. 8 shards a night for 8 nights. The rollback idea is the same one in [instant rollback with reverse replication](#db-cloud-migrations/h-step-7-instant-rollback-with-reverse-replication).

Vimala insists on the TSB lesson: a core-banking migration in April 2018 led to months of failures and, later, fines from both UK regulators ([FCA notice](https://www.fca.org.uk/news/press-releases/tsb-fined-48m-operational-resilience-failings)). "Rehearse it, shadow it, and keep a way back," she writes. "Or read about yourself."

### The architecture after the fix

```mermaid
flowchart LR
  edge["CDN, WAF,<br/>global traffic manager"] --> gw["api-gateway<br/>with shed"]
  net["Card network"] --> gw
  gw --> auth["auth-svc"]
  gw --> pay["payments-svc,<br/>fraud-svc"]
  auth --> standin["auth-standin<br/>allowances, advice log"]
  auth --> led["ledger-svc<br/>epoch-stamped"]
  pay --> led
  subgraph cellin["kosh-ledger-v2 in cell-in, 64 Raft groups"]
    ci["Central India<br/>2 replicas, leaders"]
    si["South India<br/>2 replicas"]
    jw["Jio India West<br/>1 replica"]
  end
  led --> ci
  ci -- "quorum, 3 of 5" --> si
  ci --> jw
  led --> kafka["Outbox to Kafka per cell"]
  kafka --> down["Flink, recon-svc, notify-svc"]
  gw --> cells["cell-ae and cell-sg<br/>same shape"]
```

One commit, step by step:

```mermaid
sequenceDiagram
  participant LS as ledger-svc
  participant L as Leader CI-1
  participant F1 as Follower CI-2
  participant F2 as Follower SI-1
  participant F3 as Follower SI-2
  participant F4 as Follower JW-1
  LS->>L: PostJournal batch, epoch 41
  L->>L: append and fsync, about 1 ms
  L->>F1: AppendEntries
  L->>F2: AppendEntries
  L->>F3: AppendEntries
  L->>F4: AppendEntries
  F1-->>L: ack, under 1 ms
  F2-->>L: ack, about 20 ms round trip
  L->>L: 3 of 5 durable, commit
  L-->>LS: committed, p50 24 ms
  F3-->>L: ack, late is fine
  F4-->>L: ack, about 29 ms
```

And one shard's journey from v1 to v2:

```mermaid
stateDiagram-v2
  [*] --> Shadow: logical decoding feeds v2
  Shadow --> DualRun: diff every 5 min
  DualRun --> DualRun: diff found, fix, replay
  DualRun --> ShadowReads: 21 days with 0 diffs
  ShadowReads --> Draining: 14 days, 0 mismatches
  Draining --> ShadowReads: final diff not zero, abort
  Draining --> Cutover: writes paused 350 ms, final diff zero
  Cutover --> ReverseShadow: epoch bump, routing flip
  ReverseShadow --> [*]: 30 days, v1 retired
```

**Rehearsal result.** A region-kill game day on staging-at-scale at 15,000 journals a second: leader elections p99 2.6 s; **lost commits 0**, checked with a client-side acknowledgement log of 4.1M acknowledged journals against the ledger, 0 missing; card-auth success 99.1% during failover, with `auth-standin` covering the gap; commit p99 38 ms before, 61 ms after, exactly as predicted.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why not active-active writes in all three regions?

*Asked by Padma.*

**Reasoning and trade-offs:** Money needs **one order of events per account**. With writers in three regions, two debits for the same wallet can commit in two places at once, and someone has to resolve the conflict afterwards, by which time both payments have left. There is no "merge" for a balance that went below its floor. Managed databases say the same thing in their own way: Azure Cosmos DB, for example, does not allow Strong consistency on an account with multiple write regions. With Raft, every shard still has one leader at a time, and reads can be served locally from snapshots. *When the alternative wins:* active-active wins for data that merges cleanly: preferences, device lists, counters, analytics. Kosh uses it for exactly those.

### Q2. Isn't stand-in just approving fraud blind?

*Asked by Ketan.*

**Reasoning and trade-offs:** It is bounded, not blind. The allowance caps exposure per card (₹5,000 low risk, ₹1,500 medium), the risk tier comes from the last fraud score, the allowance table is at most a few minutes old, and every approval is an advice that replays into the ledger. The worst case is measurable: allowance × cards active during the outage. Declining everything has a price too: even with the network's STIP, 39% of card attempts in those 156 seconds were declined, at the sale's peak, and some of those customers never came back. *When the alternative wins:* decline-all wins for high-risk merchant categories, for cards flagged in the last day, and for amounts above the tier cap.

### Q3. Why ban automatic DR promotion at all?

*Asked by Mallika.*

**Reasoning and trade-offs:** The ban applies only to **asynchronous** promotion paths, where promoting is a business decision about how much money to lose. A threshold like "64 MB" hides that decision inside a config file. With consensus, failover is automatic **and** safe: a new leader can only be elected from replicas that hold every committed entry, so there is no lag to choose. Kosh keeps the manual, two-person async path only for the non-ledger databases with a written, signed RPO. *When the alternative wins:* automation wins whenever the protocol itself guarantees RPO 0, which is exactly what v2 provides.

### Q4. Why a custom ledger engine instead of more PostgreSQL?

*Asked by Subhash.*

**Reasoning and trade-offs:** v2 does one thing: append balanced journals to a replicated log, with batching, native holds and consensus built in, so every commit is a few kilobytes and one quorum round. That makes the latency budget predictable. The cost is a new system to own: its on-call, its upgrades, its bugs, and a migration that took months. *When the alternative wins:* PostgreSQL can reach RPO 0 across regions too, with quorum synchronous replication (`ANY 2 (…)`) and Patroni's quorum mode. If the team would rather own a well-known database than a new engine, that is the better choice, as long as the second acknowledgement is in another region.

## 7 · The cliffhanger

**Year 4, month 12. Thursday, 16:40. Two weeks after the last shard cut over.**

The migration finished on the eighth night with a 350 ms pause nobody outside the war room noticed. The region-kill rehearsal passed. Padma sent the regulator the acknowledgement-log evidence, not a slide. Subhash's Why Book is at page 240, and Ketan has started leaving questions in it.

Mallika is clearing her wall of mystery alerts, retiring `WAL_SHIP_SKEW` now that nothing ships WAL across regions any more, when a panel from the shared-services team catches her eye:

```plaintext
eod-scheduler · lease holder: Central India · lease TTL 30 s
lease renewals failed last drill: 2 · GC pause max last week: 34 s
jobs started per business date: interest-accrual ×1 (expected ×1)
```

A 34-second pause. A 30-second lease. She opens a ticket, marks it P3, and writes "next quarter" in the due date. It is, after all, only the end-of-day batch.

Padma calls the leadership team into the glass room and taps the *tijori* twice.

"Two things," she says. "The regulator's inspection team will **observe a live region-failover game day** on the 1st. They want to see it at midnight, across the business-date rollover, with real traffic. And the board has approved three Gulf partner banks on Kosh Core."

Arvind starts to say "It's one game day", catches Jaya's eye, and stops.

Vimala is already drawing a timeline on the glass. At 00:00 she writes **EOD** and circles it twice.

**→ Next: [Chapter 6 · The books close](#sc-s5-c6)**

## The maths, step by step

**1. Peak RPS.**
- App and partner-bank channels: 4.88M sessions × 0.5 a second = 2.44M.
- Reads: 2.44M + 620,000 + 280,000 = **3.34M**.
- Writes: 15,000 + 45,000 = 60,000. Total: 3.34M + 0.06M = **3.4M**.
- Read:write: 3.34M ÷ 60,000 = 55.7, so **56:1**.

**2. Money journals.** 4,500 + 5,200 + 3,600 + 900 + 300 + 500 = **15,000** a second. Postings: 15,000 × 3 = **45,000**.

**3. Daily average and peak.** 162M ÷ 86,400 = **1,875** a second. Peak ÷ average: 15,000 ÷ 1,875 = **8×**. UPI's record day: 754.37M ÷ 86,400 ≈ **8,700** a second.

**4. Per shard and per cluster (v1).** 15,000 ÷ 64 = **234** journals a second per shard, about 700 postings. Per cluster: 15,000 ÷ 16 = **937.5** journals a second.

**5. WAL and the lag gate.**
- WAL per cluster: 937.5 × 5 KB ≈ **4.7 MB/s**.
- Gate: 64 MB ÷ 4.7 MB/s ≈ **13.6 s** of permitted loss.
- Worst observed: 3.6 s × 4.7 MB/s ≈ **17 MB**, under the gate.

**6. Lost journals and their value.**
- 15,000 × 3.2 s = **48,000** journals; per cluster about 3,000.
- ₹31.7 crore ÷ 48,000 = **₹6,604** average.
- By type: 14,400 + 16,640 + 11,520 + 2,880 + 960 + 1,600 = 48,000.
- Recovery: 46,250 + 410 + 1,340 = 48,000.

**7. Stand-in.**
- 19:12:04 to 19:14:40 = 156 s. Attempts: 4,500 × 156 = **702,000**.
- Approved by STIP: 61% × 702,000 = 428,220, about **428,000**. Declined: about 274,000.

**8. Card-auth budget.** 8 + 3 + 25 + 30 + 5 = **71 ms** at p99, leaving 79 ms of the 150 ms objective. With degraded commits (61 ms instead of 30 ms), 8 + 3 + 25 + 61 + 5 = **102 ms**: still inside.

**9. Raft commit latency.**
- Normal: 20 ms RTT + 1 ms fsync + 2 ms batching = **23 ms** floor; p50 24 ms, p99 38 ms.
- Degraded: 41 + 1 + 2 = **44 ms** floor; p99 about 61 ms under full load.

**10. Bandwidth.** 3.34M × 2 KB = 6.68 GB/s × 8 = **53.4 Gbit/s**.

**11. Availability.** 30.4 days × 1,440 minutes = 43,800 minutes a month; × 0.0001 = **4.38 minutes** allowed for 99.99%.

**12. Migration.** 21 days × 162M journals = **3.4B** journals compared with 0 diffs. Cutover: 8 shards × 8 nights = **64**.

**13. Cost (illustrative).** ₹36 crore ÷ 112M accounts = about **₹3.21 per account per month**, cheaper per account than Chapter 4's ₹3.62.

## In plain English

The Mumbai dabbawalas are famous for almost never losing a tiffin. Imagine a version of the route where a tiffin counts as "delivered" the moment it leaves Churchgate, not when it reaches the office. On a normal day nobody notices. Then the train stops dead at Dadar for the evening, and three seconds' worth of tiffins, already marked "delivered", are sitting in a carriage nobody can reach. Kosh's old ledger said "delivered" when two copies were safe *in the same station*. RPO 0 means one copy must already be at another station before you say the word. Raft's majority rule is the dabbawala rule written down: no tiffin is delivered until three of the five carriers on three different trains have it.

Where the analogy breaks: tiffins are physical, so there is no copy; ledger entries are copied, and the whole trick is deciding which copies must exist before you tell the customer "done". And a stuck train eventually moves; a region may come back with its disks wiped, or never.

## Edge cases and exceptions

- **Two regions lost.** 2+2+1 survives one region. Lose Central India and South India together and every shard is down by design; only stand-in authorisations continue.
- **Stand-in in two regions at once.** Each region tracks its own spending against the allowance, so during a split a card could spend up to twice its stand-in allowance. The exposure is bounded and replay will show it, but it is real.
- **Grey failures.** A region that is slow but not dead keeps its leaders and drags every commit; leaders need health-based moves, not just election on death. Visa Europe's partial switch failure in June 2018 is the classic warning ([Bank of England notice](https://www.bankofengland.co.uk/news/2019/march/boe-announces-supervisory-action-over-visa-europes-june-2018-partial-outage-incident)).
- **Snapshot balances during shedding** can be up to 5 seconds old. A customer who just paid may see the old balance; the "as of" label is the honest fix, not a technical one.
- **Advice replay can fail on business rules.** A closed card or a now-negative balance still has to accept the advice; those land in collections, not in errors.
- **The reverse shadow is only as good as its feed.** If the v2-to-v1 feed lags at the moment of rollback, rolling back loses data; the 30-day window needs its own lag alarm.
- **Cross-cell payments** still depend on partner settlement and the Chapter 4 saga; RPO 0 inside a cell says nothing about a partner bank's ledger.

## How to use this in an interview

This chapter is the "make it survive a region" follow-up that ends many senior design interviews.

**Things to say:**
1. "RPO is set by the farthest replica that must acknowledge a commit. Name the failure domain first: disk, zone or region."
2. "RPO 0 across regions costs at least one cross-region round trip per commit. Here's the budget: 20 ms RTT plus fsync plus batching."
3. "Consensus placed 2+2+1 survives a region with one remote acknowledgement; after a loss, commits slow to the next-nearest region."
4. "Asynchronous promotion is a business decision about losing money. Never hide it in an automatic threshold."
5. "Degrade on purpose: criticality classes, card stand-in with bounded exposure, snapshot reads with an 'as of' label."

| Red flag | Strong answer |
|---|---|
| "We have sync replication, so RPO is 0." | "Synchronous to which failure domain? Zone-level sync gives zero RPO for a zone and seconds for a region." |
| "Auto-failover to the DR region." | "With async replicas, failover loses the lag. I'd use consensus across three regions so failover is automatic and lossless." |
| "Multi-master for balances." | "Balances need one order per account. One leader per shard; active-active only for data that merges." |

**Bar-raiser follow-up.** *"Your commit p99 is 38 ms in normal mode. The card network gives you a fixed time to answer. What happens to card auth if Central India is degraded, not dead, and every commit takes 400 ms?"*

**Answer.** The 71 ms budget breaks, auth times out and the network's STIP takes over, which is the worst of both worlds: Kosh is up but slow. Two defences. First, an auth hold does not need to wait for the ledger in the slow case: `auth-svc` can decide from `auth-standin` allowances and write an advice, then replay, so the auth path has a hard internal deadline (say 60 ms for the ledger call) after which it falls back to stand-in. Second, treat sustained slowness as failure: move Raft leadership away from a region whose commit latency breaches a threshold for N seconds, rather than waiting for it to die.

## Mini-challenges

> **Mini-challenge:** At the moment Central India went dark, the ledger was committing 15,000 journals a second, and the asynchronous South India replicas were on average 3.2 seconds behind. How many acknowledged journals were lost? At an average of ₹6,604, what was their value? If the mean lag had been the drill-relaxed maximum of 13.6 seconds instead, how many would it have been?

<details><summary>Answer</summary>

Lost journals = rate × lag = 15,000 × 3.2 = 48,000. Value: 48,000 × ₹6,604 = ₹31,69,92,000, about ₹31.7 crore. At 13.6 seconds of lag, the maximum the 64 MB gate allowed: 15,000 × 13.6 = 204,000 journals, about ₹134.7 crore at the same average. The lesson is that a lag gate is not a safety limit; it is the amount of loss you have pre-approved. Kosh's lag happened to be small that night because WAL shipping was healthy; nothing in the design guaranteed it. With v2, the loss on a region failure is zero regardless of load, because a commit is only acknowledged once a replica outside the region has it.

</details>

> **Mini-challenge:** Each v1 cluster wrote about 937 journals a second at peak, each about 5 KB of WAL. The failover automation allowed promotion if the DR replica was less than 64 MB behind. How many seconds of commits did that gate permit you to lose? The worst cluster was 3.6 seconds behind: how many megabytes was that, and did it pass?

<details><summary>Answer</summary>

WAL rate: 937 × 5 KB ≈ 4,685 KB/s, about 4.7 MB/s. Seconds permitted: 64 MB ÷ 4.7 MB/s ≈ 13.6 s. Worst cluster: 3.6 s × 4.7 MB/s ≈ 16.9 MB, about 17 MB, far under 64 MB, so it passed and was promoted. Every cluster passed. Notice the units trap: the gate is in bytes, but the business cares about seconds of money, and the conversion depends on load. At a quiet 3 a.m. with a tenth of the WAL rate, the same 64 MB is more than two minutes of commits. A threshold expressed in bytes silently changes its meaning with traffic, which is one more reason to remove the choice altogether for money.

</details>

> **Mini-challenge:** After a region failover, the v2 leader in South India must wait for Jio India West, 41 ms away, to make a majority. Add about 1 ms of fsync and a 2 ms batching window. What is the commit-latency floor? Why does p99 land nearer 61 ms? And does the card-auth budget of 150 ms still hold?

<details><summary>Answer</summary>

Floor: 41 + 1 + 2 = 44 ms. Normal mode's floor was 20 + 1 + 2 = 23 ms, so degraded commits cost about 21 ms more at minimum. p99 lands near 61 ms because there is now exactly one remote link that every commit depends on, under full load: queueing on the leader, network jitter on that single path and the occasional slower fsync all add up, and there is no second remote replica whose quicker reply could mask a slow one. The card-auth budget: 8 + 3 + 25 + 61 + 5 = 102 ms at p99, still inside 150 ms with 48 ms to spare. That is why Kosh plans the budget for degraded mode, not just the happy path.

</details>

## Check your understanding

1. **What does `sync_state = async` in `pg_stat_replication` tell you about a replica's role in RPO?**

<details><summary>Answer</summary>

That commits on the primary do not wait for it. If the primary is lost and this replica is promoted, every transaction it had not yet received is lost; the loss is proportional to the replication delay at the moment of failover. `sync` or `quorum` replicas are the ones whose acknowledgement a commit waits for.

</details>

2. **Why did `pg_rewind` at 21:03 threaten the lost journals?**

<details><summary>Answer</summary>

`pg_rewind` resynchronises an old primary with the new one after their timelines diverge, so the target ends up like a base backup of the source. The old primaries held the only copies of the 48,000 post-fork commits. Rewinding them would have overwritten those changes, deleting the evidence that Operation Three Seconds needed to re-post.

</details>

3. **What happens to a v2 shard if Central India is lost and then one South India replica's disk fails?**

<details><summary>Answer</summary>

After Central India, 3 of 5 replicas remain (2 South India, 1 Jio India West), a bare majority. Losing one more leaves 2 of 5, no majority, so the shard refuses writes. It stays consistent, by design (the CP choice). Card authorisations continue through `auth-standin` and its advice log; transfers on that shard fail until a replica is restored.

</details>

4. **What happens if stand-in advices replay at full speed into the ledger as soon as it recovers?**

<details><summary>Answer</summary>

They compete with live traffic for the same shard leaders and commit capacity, so live card authorisations slow down or time out just as the system recovers, and the network may fall back to its own STIP again. Replay must be rate-limited and placed below live authorisations in priority, exactly the trap the stand-in replay question in the performance track describes.

</details>

5. **For a new ledger needing RPO 0 across regions, would you choose PostgreSQL with quorum synchronous replication or a purpose-built consensus engine? Why?**

<details><summary>Answer</summary>

Default to PostgreSQL with `ANY 2` quorum replication across regions and quorum-aware automation, if the team knows PostgreSQL well; it reaches RPO 0 with a familiar tool. Choose a purpose-built engine when you also need batching, native holds and very predictable commit latency at high write rates, and you are willing to own a new system.

</details>

6. **For balance reads during a regional failover, would you serve them from the new leaders or from snapshots? Why?**

<details><summary>Answer</summary>

From snapshots labelled "as of", during the failover window. Balance reads are SHEDDABLE_PLUS: they matter to customers but decide no money. Sending them to newly elected leaders adds load exactly when commit capacity is scarcest. Money decisions still read the authoritative ledger; display reads accept up to a few seconds of staleness, with the timestamp shown.

</details>

7. **In normal mode, commit p99 is 38 ms. Using Little's law, about how many journals are in flight at 15,000 a second?**

<details><summary>Answer</summary>

L = λ × W = 15,000 × 0.038 = 570 journals in flight at p99 latency. With batching of up to 8,000 postings per round across 64 shards, that is under 9 journals per shard in flight on average, which is why group commit keeps the per-shard queue short and the batching window small.

</details>

8. **Network stand-in decided 702,000 attempts in 156 seconds and approved 61%. How many approvals had to be posted afterwards, and at 4,500 attempts a second, how long would a 60-second outage produce?**

<details><summary>Answer</summary>

Approvals: 0.61 × 702,000 = 428,220, about 428,000 advices, each to be posted as accept-only. A 60-second outage at 4,500 attempts a second gives 270,000 attempts; at the same 61%, about 164,700 approvals to replay. Shorter outages mean proportionally fewer advices, but each one still needs an idempotent replay keyed by its authorisation ID.

</details>

## Key takeaways

- **RPO is a choice of failure domain.** "Synchronous" to a replica in the same region is zero for a zone and seconds for a region.
- **RPO 0 across regions costs one round trip per commit.** Budget it (20 ms here) and plan for degraded mode (61 ms here).
- **An asynchronous promotion threshold is pre-approved data loss.** Never hide that decision in a config file or a drill shortcut.
- **After a failover, protect the old primary's disk.** It may hold the only copy of acknowledged commits.
- **Consensus placed 2+2+1 makes failover automatic and lossless**, with one leader per shard and fencing epochs so an old leader cannot write.
- **Degrade on purpose**: criticality classes, bounded stand-in, snapshot reads with an "as of" time.
- **Migrate a ledger like a bank**: shadow, dual run with diffs, shadow reads, per-shard cutover and a reverse shadow.

## What next?

- **Next:** [Chapter 6 · The books close](#sc-s5-c6)
- **Deep dive:** [Failover runbooks, split-brain and who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button) · [Raft commit latency across three regions](#perf-m01/h-q10-raft-commit-latency-across-three-regions) · [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [Stand-in replay crowds out live card authorisations](#perf-m10/h-q464-stand-in-replay-crowds-out-live-card-authorisations)
- **Challenge the team:**
  - Write down your own system's RPO for a disk, a zone and a region. Which replica's acknowledgement sets each number?
  - If your regulator asked you to *demonstrate* RPO 0 tomorrow, what evidence would you show that is not a diagram?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [The series map](#sc-story)

## Sources

- PostgreSQL, High Availability and Log-Shipping Standby Servers: https://www.postgresql.org/docs/current/warm-standby.html
- PostgreSQL, pg_rewind: https://www.postgresql.org/docs/current/app-pgrewind.html
- Patroni, Replication modes: https://patroni.readthedocs.io/en/latest/replication_modes.html
- The Raft consensus algorithm: https://raft.github.io/
- CockroachDB, Multi-region survival goals: https://docs.cockroachlabs.com/docs/stable/multiregion-survival-goals
- Microsoft, Azure network round-trip latency statistics: https://learn.microsoft.com/en-us/azure/networking/azure-network-latency
- RBI, FAQ on storage of payment system data: https://www.rbi.org.in/Scripts/FAQView.aspx?Id=130
- Marqeta, stand-in processing (STIP) in card payments: https://www.marqeta.com/blog/keeping-transactions-moving-the-critical-role-of-stand-in-processing-stip-in-modern-card-payments
- Google SRE book, Handling Overload: https://sre.google/sre-book/handling-overload/
- Stripe, Online migrations at scale: https://stripe.com/blog/online-migrations
- GitHub, October 21 post-incident analysis: https://github.blog/2018-10-30-oct21-post-incident-analysis/
- Business Today, UPI record day (NPCI data): https://www.businesstoday.in/personal-finance/banking/story/upi-hits-record-754-mn-transactions-in-a-single-day-monthly-volume-surges-to-207-bn-in-october-500469-2025-11-01
