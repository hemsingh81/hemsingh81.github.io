---
title: Kosh · Ch 5 · Three seconds of money
track: The Scale Chronicles
date: 2026-12-15
summary: With 112M accounts and 3.4M requests a second, the Central India region goes offline on the night of a festival sale. An emergency script switches to backup databases that are a few seconds behind, and 48,000 saved money records that customers were told about go missing. Kosh rebuilds its ledger so that copies sit in three regions (2+2+1), and no confirmed data can be lost, at the cost of one network trip between regions.
---

Kosh now runs money records for over a hundred million accounts, and a whole region drops away. You'll learn why having a copy doesn't mean you've lost nothing.

## Learning objectives

After reading this page, you'll be able to:

- Explain how much data you can lose with different kinds of copies.
- Say why switching to a delayed copy can cost data.
- Describe how a group of voting copies keeps data safe across regions.
- Choose what to weaken on purpose during an outage.
- Move a live ledger to a new system with no downtime.

## In short

Here's the whole chapter in brief. **RPO** means how much recent data you can afford to lose.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Kosh now runs the ledger (the book of all money records) for 112 million accounts and 40 million debit cards. It gets 3.4 million requests a second. Only 15,000 of them are money journals (money records), and these are still the hard part.

**What happens:**

- On festival-sale Friday, the Central India region loses all connection to the outside.
- Every ledger database had a synchronous standby (a copy updated before each save finishes). But it was in another zone (building) of the *same* region.
- There was also an asynchronous replica (a copy updated a little later) in South India.
- A runbook (a written emergency plan) switches to that South India copy. Months earlier, its safety limit was loosened so that a practice test would pass.
- The copies are 1.9 to 3.6 seconds behind. So about 48,000 journals that customers were told had succeeded are not there: ₹31.7 crore.
- Getting them back takes 31 hours. A tool called `pg_rewind` almost deletes them.

**The fix** is a new ledger, `kosh-ledger-v2`:

- 64 shards (data parts). Each one is a Raft group (copies that vote) of 5 replicas, placed 2+2+1 across three Indian regions.
- So every saved record has a copy outside the main region.
- It also adds card stand-in (approving cards while the ledger is away).
- It drops less important traffic first, and uses separate cells to keep data inside a country.
- The move to the new system has no downtime.

| Scale card | Value |
|---|---|
| Accounts | 112M (Kosh 38M + six Kosh Core partner banks 74M); 40M Kosh Cards |
| Peak RPS | 3.4M: 3.34M reads, 15,000 money journals, 45,000 non-money writes |
| Data | Ledger 85 TB logical (38 TB hot, 13 months) |
| Latency target | Card auth p99 150 ms; ledger commit p99 38 ms (v2); balance read p99 120 ms |
| Monthly cost | ₹36 crore (about $4.3M) (illustrative) |

> **Related tracks:** [RPO and RTO, the two numbers that design everything](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything) · [Synchronous vs asynchronous replication](#sd-replication-sharding/h-synchronous-vs-asynchronous-replication) · [Consensus in plain English](#sd-coordination/h-part-d-consensus-in-plain-english) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control)

## Words you need

| Word | Simple meaning |
|---|---|
| Ledger | The book of all money records |
| Journal | One money event, written as matching plus and minus lines |
| Region / zone | A region is a city-sized area of data centres. A zone is one building or group inside it. |
| Replica / standby | A spare copy of the database |
| Synchronous | The save waits until the copy also has the data |
| Asynchronous | The copy is updated later, so it can be behind |
| Failover / promote | Switch to a spare copy and make it the main one |
| RPO | Recovery Point Objective: how much recent data you can afford to lose |
| WAL | Write-ahead log: the database's own list of changes |
| Raft | A method where copies vote, and most of them must agree |
| Epoch | A number that goes up with each new leader. Old leaders are refused. |
| Stand-in | Someone else approves a card payment when the bank cannot answer |
| Load shedding | Dropping less important requests to protect important ones |
| Runbook | A written list of steps for an emergency |
| p99 | 99 out of 100 requests are faster than this time |

## Previously on Kosh

A short recap of the festival Saturday comes first.

On Dhanteras Saturday, in [Chapter 4](#sc-s5-c4), two things went wrong:

- A partner retried payments as its documents said. Kosh checked for repeats using a transport ID, so it paid 1,906 remittances twice: ₹5.28 crore.
- REPEATABLE READ (a database isolation level) let 3,317 joint families spend ₹1.47 crore past their shared overdraft. This was write skew.

Kavita fixed it:

- The family rule got its own row (`joint_pool`).
- Partner payments are now checked by `remittance_ref`.
- Payments to other countries became sagas (chains of steps with undo) that are safe to repeat.
- The ledger was split into 64 shards.
- Seema's spreadsheet became `recon-svc`.

Then Kiran noticed the DR (disaster recovery) screen: the backup copies were up to 3.4 seconds behind. Sunita arrived with a letter from the regulator. It asked for demonstrable RPO zero (proof that no data is lost).

There were also six Kosh Core partner banks and forty million debit cards. "Zero," she said. "Not 'about zero'."

Vikram told the board that the synchronous standbys gave RPO zero. Kavita's question, "zone or region?", never appeared on the board's slide.

## 1 · The scene and the scale numbers

It's a sale night in the operations centre. The numbers are very large now.

**Festival-sale Friday, Year 4, month 10. 19:11:48. The Kosh operations centre, BKC.**

The biggest hour of the sale has just started.

- The card approval screen on the wall shows 4,500 a second, with 99.4% success.
- Shops across India, the Gulf and Southeast Asia are running "8 p.m. flash" offers.
- Kosh Core's six partner banks are also sending their customers' payments through Kosh's ledger.
- A second team in Chennai is on the call for night cover.

Kiran's timer shows `00:00:00`, ready to start. Rohan's Why Book is at page 240. The newest heading says *"RPO = ? (ask Kavita, which failure)"*. Prakash is watching card fraud scores. Seema has brought dinner for everyone and a printed copy of the same-day recon, because she does not trust a screen on sale night.

Earlier that evening, Vikram said the new ledger, `kosh-ledger-v2`, would be "a formality" (an easy last step) by next year: "We already have sync standbys. It's one config flag (one setting) to point them across regions." Seema held out the steel fine jar. He paid.

Sunita sits in the glass meeting room with the brass *tijori* (safe) paperweight in front of her. She has not touched it all evening.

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

**The card approval time budget (illustrative, Kosh's own).** All values are at p99:

- Incoming request: 8 ms.
- Read and check it: 3 ms.
- Fraud score: 25 ms.
- Save the hold in the ledger: 30 ms.
- Send the reply: 5 ms.

Total: 8 + 3 + 25 + 30 + 5 = **71 ms at p99**. The goal is 150 ms. Each card network has its own time limit for banks to reply, so check your network's rules. Kosh designs to its own budget.

**Is 15,000 money journals a second believable?** Compare it with UPI (India's payment system). On its record day, 18 October 2025, it did 754.37 million transactions. That is about 8,700 a second, averaged over the whole country for a whole day.

Kosh's 15,000 is the **busiest minute** of a festival, across India, the Gulf and Southeast Asia. It is about 8× Kosh's own daily average of 1,875 a second. It is big, but it is a short peak, not a constant level.

As in every season: 98% of this traffic is reads. Caches, replicas and snapshots (saved copies) answer them. **The hard part is 15,000 journals a second that must survive the loss of a whole region.** Tonight's business goal is the biggest hour of the sale, with every partner bank watching.

## 2 · The architecture before it breaks

This shows the ledger and its copies before anything fails.

Ledger v1 is Chapter 4's design, now bigger: 64 shards on **16** PostgreSQL clusters (database server groups), 4 shards each. Each cluster has three copies.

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

**Busy path: approving a card payment.**

1. The card network sends a request to `auth-svc` (the approval service) in Central India. It uses a standard card message (ISO 8583 type 0100).
2. `auth-svc` checks it, asks `fraud-svc` for a fraud score (25 ms limit) and calls `ledger-svc.Hold` to freeze the amount.
3. `ledger-svc` saves the hold and its outbox row (a message waiting to be sent) in one transaction, on the shard's main database (primary) in zone 1.
4. PostgreSQL waits until the zone 2 standby has written the WAL to disk (`synchronous_commit = on`, `FIRST 1 (z2)`). Then it commits (saves for good).
5. The WAL also goes **asynchronously** (without waiting) to the South India replica. That copy is usually 0.4 to 1.1 seconds behind. At the sale peak it was 1.9 to 3.6 seconds behind.
6. `auth-svc` replies approve or decline (message 0110). If Kosh does not answer in time, the card network's stand-in processing (STIP) decides for Kosh. It uses rules that Kosh gave it: approve up to ₹5,000 for low-risk cards.

**The switch-over path, runbook R-7 ("region down, promote DR").**

1. Check from two other places that Central India cannot be reached.
2. For each ledger cluster, turn off synchronous mode, because the synchronous standby is in the dead region.
3. Promote (make main) the South India replica if its delay is under the script's limit, `maximum_lag_on_failover`.
4. Point `ledger-svc` and `auth-svc` to South India.

Here is the setting that step 3 reads, in the style of Patroni (a failover tool). It only shows the shape; check your tool's documents:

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

At peak, each cluster writes about 937 journals a second. Each needs about 5 KB of WAL, so that is about 4.7 MB a second. A limit of 64 MB behind therefore means about **13.6 seconds of money** that a switch-over is allowed to lose.

Patroni's documents say this. In `synchronous_mode`, the tool will not promote a standby "unless it is certain that the standby contains all transactions". In asynchronous mode, the cluster "is allowed to lose some committed transactions", up to the limit `maximum_lag_on_failover`.

Step 2 of runbook R-7 is the moment when a promise ("nothing is lost") turns into a number ("lose up to this much").

## 3 · The mistake and the war room

A region loses its connection. Watch what the emergency plan does.

### The mistake

Synchronous replication protected Kosh against losing a **zone**: a disk, a server rack or a building. But the regulator's letter and the business needed to survive losing a whole **region**.

Both important copies were in Central India. The only copy elsewhere was asynchronous. PostgreSQL's documents are clear about this: with asynchronous replication, "the amount of data loss is proportional to the replication delay at the time of failover". In simple words: the further behind the copy, the more you lose.

The limit that made "promote DR" allowed was a shortcut from a practice test.

- Five months earlier, the DR drill kept failing its check: "switch over within three minutes".
- The reason: under load, the delay was bigger than the original limit.
- Someone raised the limit to 64 MB, and the drill passed.
- Then the runbook let a person under pressure press the button.

Kiran ran R-7 exactly as written. Vikram approved it, because card approval success was at 61% in the biggest hour of the year. Neither of them was careless. The system allowed it.

### Live incident timeline

| Time | Event |
|---|---|
| 19:12:04 | Central India loses its connection to the outside world and to other regions, both zones. The DR copies are 1.9 to 3.6 s behind (different per cluster), 3.2 s on average |
| 19:12:20 | Alert: `auth-svc success 97% → 61%`. STIP reason codes: issuer unavailable or timeout |
| 19:12:40 | A merchant posts: "cards declining at checkout, festival sale ruined" |
| 19:13:10 | Kiran declares SEV-1 (most serious incident) and starts her timer. "What do we know: CI is dark. What do we think: region, not us. What do we do: runbook R-7." |
| 19:13:45 | Sunita: "It is the biggest hour of the sale. How long?" Vikram: "Runbook says three minutes." |
| 19:14:40 | `promote-dr` runs. 16 South India copies become the main ones. Every delay check passes, all under 64 MB |
| 19:15:00 | Card approval success is back to 96%. South India can handle only 60% of peak traffic, so load shedding (dropping less important work) starts |
| 19:21:00 | Seema: "Card-network clearing shows auths we have no hold for." This means the card network approved payments that Kosh has no record of |
| 19:34:00 | Count: about 48,000 journals that clients were told had succeeded are missing on the new main databases |
| 20:05:00 | Kavita: "We didn't lose a region. We lost three seconds, sixteen times." |
| 21:03:00 | Central India comes back. The script starts `pg_rewind` on the old main databases. Kiran stops it with 40 s to spare |
| 21:10:00 | Rohan: "So the cleaner was going to delete the proof." Kavita: "The cleaner was following the runbook too." |
| 21:30:00 | The old main databases are fenced (locked out): read-only, with a new epoch number. Copying out the missing data begins |
| Sat 02:30:00 | All records are replayed, except the problem cases |
| Sun 09:00:00 | Problem cases are fixed or sent to debt collection |

### The war room

```plaintext
#inc-5102-ci-region  (created 19:13 by kiran)

[PagerDuty] TRIGGERED  KOSH-INC-5102  P1  (temple bell)
service : auth-svc / card-authorisation
alert   : success rate 61.2% over 60 s (objective 99.99%)
detail  : STIP advices rising; issuer-unavailable reason codes from card network
first   : 19:12:20 IST    acked: 19:12:31 by kiran

kiran       19:13  SEV-1. The clock is running. KNOW: Central India cannot be reached
                   from outside, both zones. THINK: a region problem, not our code.
                   DO: runbook R-7.
vikram      19:13  The sync standbys are in zone 2. Also in CI. So promote South India.
kavita      19:13  How far behind is DR right now?
kiran       19:13  Last reading before CI went dark: 1.9 to 3.6 s. All under the
                   64 MB limit.
kavita      19:13  Under the limit is not zero. Every second of delay is about
                   15,000 journals.
sunita      19:13  It is the biggest hour of the sale. How long?
vikram      19:13  Runbook says three minutes.
sunita      19:14  And if we don't?
kiran       19:14  The network's stand-in approves small payments and declines big ones.
                   39% of card attempts are being declined now. All transfers and
                   payouts are failing.
sunita      19:14  Then do it. Write down what we are choosing.
vikram      19:14  Approved. Promote.
kiran       19:14  promote-dr started 19:14:40. 16/16 promoted. Dropping non-critical
                   traffic.
prakash     19:16  Fraud scores are fine in SI. Fraud data is 4 min old, so we are
                   using fixed rules only.
seema       19:21  Card-network clearing shows auths we have no hold for. Lots.
rohan       19:27  I am comparing api-gateway's client reply logs with the new main
                   databases. Journals we said "OK" to are missing. Thousands per
                   cluster.
kavita      19:34  About 48,000. The same time window everywhere: the last few seconds
                   before 19:12:04.
sunita      19:35  Whose money is it, and where is it right now?
kavita      19:35  It is in Central India. On sixteen disks we cannot reach. If CI comes
                   back, nobody touches those disks until we have copied every journal
                   off them.
kiran       19:36  Noted as a hard rule. I am turning off any auto-rejoin for when CI
                   returns.
kiran       21:03  CI is back. ...the script has already started pg_rewind on ledger-03.
                   STOPPING IT.
kiran       21:03  Stopped. 40 s before it would have started writing over the old WAL.
                   The other 15 never started.
rohan       21:10  So the cleaner was going to delete the proof.
kavita      21:10  The cleaner was following the runbook too.
```

## 4 · Live debugging

The team compares what was promised with what is stored. Then they find the missing records.

### Step 1 · Compare what we said yes to with what the ledger has

Seema's clearing file was the first clue. Rohan checks it exactly. `api-gateway` keeps a log of every journal ID it replied "OK" for. He compares that log with the journals on the new main databases.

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

The metrics store (saved measurements) in South India still has the last reading from Central India:

```plaintext
pg_stat_replication (scraped 19:12:03 from CI primaries)
application_name   state      sync_state   replay_lag
z2-standby         streaming  sync         00:00:00.004
dr-south           streaming  async        00:00:01.9 … 00:00:03.6   (16 clusters)
```

The zone 2 standby was `sync` and only four milliseconds behind: perfect, but in the dead region. The South India copy was `async`. Replication was not broken. It did exactly what its settings promised.

> **Wait, why this?** *"We had synchronous replication. Every commit waited for the standby. How did we lose data?"* — Rohan
>
> **Reasoning and trade-offs:** It was synchronous, but to the wrong place.
>
> - With synchronous commit, data is lost only "if both the primary and the standby suffer crashes at the same time". A region failure is exactly that: zone 1 and zone 2 failed together.
> - The only copy outside the region was asynchronous. Switching to an asynchronous copy loses exactly the delay at that moment.
> - Your RPO is decided by the **farthest copy that must confirm a save**, not by the word "synchronous".
> - Making a copy in another region confirm costs a network trip between regions on every save: about 20 ms between Central India and South India.
>
> *When the alternative wins:* synchronous copies in the same region are right when you only fear a failed disk, server or zone. The business must also accept losing a few seconds if a region fails. Many systems can. A core ledger with a regulator asking for zero cannot.

### Step 3 · Find where the commits actually are

```bash
$ cat /pgdata/ledger-07/pg_wal/00000008.history        # on the new primary (South India)
7	2F/8A3C1E28	no recovery target specified
$ psql -h ledger-07-ci-z1 -c "SELECT pg_current_wal_lsn(), (SELECT timeline_id FROM pg_control_checkpoint());"
 pg_current_wal_lsn | timeline_id
--------------------+-------------
 2F/8B5D0A40        |           7          # the old primary, fenced, still on timeline 7
```

The new main database started a new timeline (timeline 8, a new branch of history) at WAL position (LSN) `2F/8A3C1E28`. The old main database's WAL continues to `2F/8B5D0A40`. That is about 18 MB more: saves that never reached South India.

They exist **only** on the old database's disk. That is why the 21:03 `pg_rewind` was so dangerous. It makes an old, split-off database match the new one again. The old one ends up like a fresh copy of the new one, so everything it saved after the split is written over.

### Step 4 · Read the automation that allowed it

```bash
$ grep -rn maximum_lag_on_failover deploy/ledger-*/failover.yml | head -3
deploy/ledger-01/failover.yml:4: maximum_lag_on_failover: 67108864
deploy/ledger-02/failover.yml:4: maximum_lag_on_failover: 67108864
$ git log -S 67108864 --format='%h %ad %s' deploy/ | tail -1
4c1e9a0 Year 4 month 5  dr-drill: relax failover lag gate so promotion passes under load
```

The delay seen at switch-over was at most 3.6 s × 4.7 MB/s ≈ 17 MB, well under the 64 MB limit. So every cluster was allowed to be promoted. The commit message (the note on the code change) is honest. Kavita points out that this is better than most.

### Red herring: "the card network is down"

At 19:12 Prakash and half the room think the card network itself has failed, because declines jumped everywhere at once. But the network's status page is green. More important, the reason codes on the STIP messages say "issuer unavailable / timeout".

So the network was working and answering *for* Kosh, because Kosh was not answering. This idea is ruled out in four minutes.

### Red herring: "Kafka lost the events"

At 19:40, with 48,000 journals missing, someone checks if their events reached Kafka. The South India Kafka cluster is healthy: replication factor 3, no partitions short of copies, no reader errors.

The missing events were never sent. Each journal's outbox row was saved in the same transaction as the journal (the lesson of Chapter 2). So the events disappeared together with the journals. That is the outbox working correctly. Ruled out.

### Step 5 · Count what the network decided for us

```plaintext
card network advices (0120) for Kosh BINs, 19:12:04 to 19:14:40 (156 s)
auth attempts            702,000      (4,500/s × 156 s)
approved by STIP         428,000      (61%)   within Kosh's stand-in parameters
declined by STIP         274,000      (39%)
```

Advices (messages that report a decision already made) cannot be refused: the receiver "can only accept, not reject". So all 428,000 approvals must be recorded in the ledger, whatever the balance says now.

### Step 6 · Extract the lost journals

On each fenced old database, list the journals saved after the split point. Then remove the ones that are already on the new database (an anti-join):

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

The ledger's only copy outside the region was asynchronous. When Central India disappeared, runbook R-7 turned off synchronous mode. It promoted South India under a delay limit that a drill had loosened to 64 MB. Each cluster lost its last 1.9 to 3.6 seconds of saves that clients had been told about.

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

Two other things made it worse or riskier. Automatic rejoin would have destroyed the only copy of those journals. And no alert checked for "replied OK but journal missing". Seema found it from a clearing file.

## 5 · The two-phase fix

Phase A keeps the sale going. Phase B moves to a ledger with copies that vote.

> [!IMPORTANT]
> A copy in the same region can't protect you when the whole region fails.

### Phase A · Stop the bleeding

| Time | Action | Side effect, or problem it leaves for later |
|---|---|---|
| Fri 19:16 | Drop less important work: statements, analytics and marketing off. Merchant status checks limited to one every 5 s, with `Retry-After` (how long to wait) | Merchants complain that payment status screens are slow |
| Fri 19:18 | Balances are read from saved copies, labelled "as of hh:mm:ss", at most 5 s old | Customers see slightly old balances. Support scripts explain the label |
| Fri 19:25 | Automatic DR switch-over is frozen. Only by hand, with two people. The delay limit is set to 0 | Recovery is slower next time, on purpose |
| Fri 21:03 | Automatic rejoin (`pg_rewind`) is turned off on the old main databases | 16 clusters must be rebuilt by hand later |
| Fri 21:30 | Old main databases are fenced: read-only, and the epoch is raised so no service accepts them as leader | Central India cannot be used for the ledger until rebuilt |
| Sat | Messages to customers. The regulator is told (deadlines follow the regulator's rules; check them, don't assume) | Damage to reputation, and a very long letter |

Fencing takes three commands per cluster. Two people run them, reading each line aloud:

```bash
# on each old primary in Central India, 21:30 onwards
psql -c "ALTER SYSTEM SET default_transaction_read_only = on;" -c "SELECT pg_reload_conf();"
kosh-epoch bump --cluster ledger-07 --reason inc-5102      # services now reject epoch 7 writers
kosh-routing deny --cluster ledger-07-ci --role primary     # no traffic, ever, until rebuilt
```

**Operation Three Seconds: the reconciliation saga.** Kavita's plan fits on the glass wall:

1. Fence the old main databases (done at 21:30).
2. Copy out every journal saved after each cluster's split point.
3. Record each one again through `ledger-svc`, **using its original `journal_id` as the idempotency key** (the key that stops repeats). Keep the original value date (the date the money counts from), so statements and interest come out right.
4. Send anything that can no longer be recorded cleanly to a problem list for people to handle.

| Result | Count |
|---|---|
| Recorded again with no problem | 46,250 |
| Already there: the client had retried with the same key after the switch, so the ledger replied `exists` (Chapter 1's idempotency keys, now helping) | 410 |
| Problem cases for the operations team (not enough money now, closed merchants, card reversals): ₹1.1 crore | 1,340 |
| **Total** | **48,000** |

It took 31 hours. On the card side, the 428,000 stand-in advices were recorded as accept-only entries. After that, 3,870 cards were below zero, ₹1.9 crore in total, and went to debt collection.

Kavita pins a printout of GitHub's 2018 incident report on the wall. A 43-second network cut led to a switch across the country. Some writes were left on the old side.

GitHub chose 24 hours of weaker service on purpose, to protect the data. "Seconds of lag," she says, "become a day of reconciliation. Every time."

### Phase B · The permanent fix

The team had been building `kosh-ledger-v2` since the regulator's letter, nineteen months earlier. On sale night it was running only in staging (the test system). The incident changed "next year" into "this quarter".

**Design goals:**

1. **RPO 0 for money** if any one region is lost. Prove it with a log of replies to clients, not with a slide.
2. **Ledger writes recover by themselves in seconds.** No person has to choose how much money to lose.
3. **Card approval keeps working through anything**, with a limited risk.
4. **Weaken on purpose**: decide ahead of time what is dropped first.
5. **Data stays in the right country by design**: Indian payment data stays in India.
6. **Move with no downtime**, with a tested way to go back.

**1. `kosh-ledger-v2`: a consensus-replicated ledger.** Consensus means the copies agree by voting. There are 64 shards.

Each shard is a **5-replica Raft group placed 2+2+1** across Central India, South India and Jio India West. CockroachDB (a database) documents the same shape for surviving a region. A save needs 3 of the 5 copies to have it safely on disk.

So at least one confirmation always comes from outside the leader's region.

- **Normal speed.** The leader is in Central India. The quorum (the needed majority) is the leader, its local follower and the nearest South India copy. The round trip (RTT) is 20 ms. Commit ≈ 20 ms + about 1 ms to write to disk (fsync) + a 2 ms wait to group requests ≈ 23 ms. With slow cases included: **p50 24 ms and p99 38 ms**.
- **Speed when a region is down.** Lose Central India, and South India's 2 + Jio India West's 1 = 3 copies remain: still a majority. The new leader in South India must wait for Jio India West (RTT 41 ms). So the minimum is about 44 ms, and **p99 is about 61 ms**.
- **Worse than that: stop.** If one more copy is lost, the shard has no majority, so it refuses writes. This is the CP choice (stay correct rather than stay open), made on purpose. Card stand-in covers approvals.
- **Batching.** Writes are saved in groups: up to 8,000 postings, or whatever arrives in 2 ms. So the cost of copying is paid once per group. The idea comes from TigerBeetle (a ledger database), which batches up to 8,190 transfers.
- **Built-in two-step holds** with time limits, like TigerBeetle's pending transfers. A card hold that nobody claims ends by itself and returns the amount.

> **Wait, why this?** *"Five copies in a 2+2+1 shape is a lot of machines. Why not three copies, one per region?"* — Vikram
>
> **Reasoning and trade-offs:** Three copies, one per region, also survive a region: lose one and 2 of 3 remain. Both shapes pay one network trip between regions per save. The difference shows on a bad day.
>
> - With one copy per region, one failed server moves the leader to another region. After losing a region, the very next failure (one disk, one server) stops writes for that shard.
> - With 2+2+1, a normal save needs the local follower plus one copy in the nearest other region.
> - If one machine fails, a copy in the same region can become leader.
> - If a region is lost, three copies remain, which is still a majority. CockroachDB documents this shape for surviving a region.
>
> The cost: 5 copies of 38 TB of active data instead of 3. More members also means slower writes and more machines to run.
>
> *When the alternative wins:* three copies, one per region, are cheaper in this case. Losing a region is the only threat you plan for, and write traffic is modest. You can also accept a stop if a second failure follows.

**2. Fencing epochs everywhere.** Every time Raft gets a new leader, the epoch number goes up. `ledger-svc`, the outbox relay and the stand-in replayer put the epoch they believe in on each request. Copies refuse anything older. This is Kleppmann's fencing token idea. An old leader that wakes up after a pause cannot write.

```go
// kosh-ledger-v2 · replica apply path
func (r *Replica) Accept(req Append) error {
    if req.Epoch < r.currentEpoch {
        return fmt.Errorf("stale epoch %d < %d: fenced", req.Epoch, r.currentEpoch)
    }
    return r.log.Append(req)
}
```

**3. Cells and residency.** Residency means keeping data inside a country. Kosh splits into three cells (separate copies of the whole system).

- `cell-in` (Central India, South India, Jio India West) keeps Indian payment data in India. The RBI's FAQ says "the entire payment data shall be stored in systems located only in India", with some defined exceptions for the foreign part of cross-border payments.
- `cell-ae` and `cell-sg` follow the same shape. Each uses three separate failure areas, chosen within what the country's rules and the cloud's region list allow.
- Their network delays differ, so check the Azure latency page before you copy the numbers.

Money moves between cells using Chapter 4's cross-border saga, never one transaction across cells.

**4. Kosh's own stand-in: `auth-standin`.** Kosh no longer leaves every decision to the network's STIP. It runs its own small decision services in each region. They keep no data of their own inside them (stateless).

- A copied **allowance table**: allowance = the smaller of the available balance and a cap (₹5,000 for low-risk cards, ₹1,500 for medium). It is updated every 60 seconds from saved ledger copies.
- Approvals are written as **advices** (accept-only records) to a safe log in the same region: Kafka, replication factor 3, `acks=all`.
- When the ledger is reachable again, the advices are replayed as forced entries, using `auth_id` as the key. So replaying twice does no harm.
- Replay speed is limited, so it never pushes out live approvals. This trap is described in [the stand-in replay question](#perf-m10/h-q464-stand-in-replay-crowds-out-live-card-authorisations).

> **Why Kafka for the advices, and not Service Bus?** A replay can stop in the middle. Kafka keeps the records after reading, so the reader can go back and start again. `auth_id` makes the repeat safe. A queue such as Service Bus deletes a message when it's done. In return, it puts one bad message aside by itself. **I'd change when** each advice needs its own retry, and nobody wants a replay. [Duel in detail](#why-messaging/h-service-bus-or-kafka-and-event-hubs)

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

**5. Load shedding by criticality** (how important a request is). A gatekeeper called `shed` gives every request one of four classes from Google's SRE book. It drops the lowest class first:

| Class | Traffic |
|---|---|
| CRITICAL_PLUS | Card auth, payment confirmations |
| CRITICAL | Transfers, payouts |
| SHEDDABLE_PLUS | Balance reads (fall back to an "as of" snapshot) |
| SHEDDABLE | Statements, analytics, marketing |

Client apps use adaptive throttling (they slow themselves down when many requests fail), with K = 2 over a two-minute window. Each client may retry only up to 10% extra. So a struggling region is not finished off by its own customers' retries. [The resilience track](#sd-resilience/h-load-shedding-and-admission-control) explains the pattern.

**6. Zero-downtime migration, v1 to v2.** The method follows Stripe's online migrations (write to both, change reads, change writes, remove old data). It also uses the idea of GitHub's Scientist tool for comparing reads. Kosh adapts them for a ledger:

1. **Shadow.** Changes from each v1 cluster (read from its log, called logical decoding) are sent to v2, in order for each account. v2 serves nothing.
2. **Dual run, 6 weeks.** Both systems run. Every 5 minutes, each shard is compared: balances, journal counts and an hourly hash chain (a chained fingerprint) of journal IDs per account. This found three kinds of bug:
   - FX half-even rounding done at a different step;
   - the order of a pending hold and its cancel;
   - value dates calculated in the wrong time zone.
   After the fixes: **21 days in a row, 3.4B journals, 0 differences**.
3. **Shadow reads.** 1% of balance reads are answered by v1 and also compared with v2, in the Scientist style. v1's answer is always the one returned. There were 0 mismatches in 14 days.
4. **Cutover, one shard at a time.** Stop writes for 350 ms, do a final check, raise the epoch, send traffic to v2. v1 then stays as a **reverse shadow** (fed from v2) for 30 days. So going back is also just a change of traffic. 8 shards a night for 8 nights. The same idea is in [instant rollback with reverse replication](#db-cloud-migrations/h-step-7-instant-rollback-with-reverse-replication).

Kavita insists on the lesson from TSB, a UK bank. It moved its core banking system in April 2018. This led to months of failures and, later, fines from both UK regulators ([FCA notice](https://www.fca.org.uk/news/press-releases/tsb-fined-48m-operational-resilience-failings)). "Rehearse it, shadow it, and keep a way back," she writes. "Or read about yourself."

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

One save, step by step:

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

And one shard's path from v1 to v2:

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

**Practice run result.** The team "killed" a region in a full-size test system at 15,000 journals a second.

- New leaders were chosen within 2.6 s (p99).
- **Lost saves: 0.** They checked 4.1M journals that clients had been told about against the ledger: 0 missing.
- Card approval success was 99.1% during the switch, with `auth-standin` covering the gap.
- Commit p99 was 38 ms before and 61 ms after, exactly as predicted.

## 6 · Wait, why this? Rapid-fire questions

These questions cover writing in all regions, fraud and automatic switching.

### Q1. Why not active-active writes in all three regions?

*Asked by Sunita.*

**Reasoning and trade-offs:** Money needs **one order of events for each account**.

- With writers in three regions, two payments from the same wallet can be saved in two places at once.
- Someone must fix the clash afterwards, and by then both payments have left.
- You cannot "merge" a balance that went below its floor.
- Managed databases say this too. For example, Azure Cosmos DB does not allow Strong consistency on an account with more than one write region.
- With Raft, every shard still has one leader at a time. Reads can be answered locally from saved copies.

*When the alternative wins:* active-active (writing in all places) is better for data that merges cleanly: preferences, device lists, counters, analytics. Kosh uses it for exactly those.

### Q2. Isn't stand-in just approving fraud blind?

*Asked by Prakash.*

**Reasoning and trade-offs:** The risk is limited; it is not blind.

- The allowance limits the risk per card: ₹5,000 for low risk, ₹1,500 for medium.
- The risk level comes from the last fraud score.
- The allowance table is at most a few minutes old.
- Every approval is an advice that is later recorded in the ledger.
- You can measure the worst case: allowance × cards used during the outage.

Declining everything also has a price. Even with the network's STIP, 39% of card attempts in those 156 seconds were declined, at the sale's peak. Some of those customers never came back.

*When the alternative wins:* declining everything is better for high-risk shop types, for cards flagged in the last day, and for amounts above the cap.

### Q3. Why ban automatic DR promotion at all?

*Asked by Kiran.*

**Reasoning and trade-offs:** The ban is only for switching to **asynchronous** copies. There, switching is a business decision about how much money to lose. A limit like "64 MB" hides that decision in a settings file.

With consensus, failover is automatic **and** safe. Only a copy that has every saved entry can become leader, so there is no delay to choose. Kosh keeps the manual, two-person switch only for databases that are not the ledger, each with a written and signed RPO.

*When the alternative wins:* automation is right whenever the method itself guarantees RPO 0. v2 does exactly that.

### Q4. Why a custom ledger engine instead of more PostgreSQL?

*Asked by Rohan.*

**Reasoning and trade-offs:** v2 does one thing: it adds balanced journals to a copied log. Batching, holds and consensus are built in. So every save is a few kilobytes and one round of voting. That makes the time budget easy to predict.

The cost is a new system to own: on-call duty, upgrades, bugs, and a move that took months.

*When the alternative wins:* PostgreSQL can also reach RPO 0 across regions, with quorum synchronous replication (`ANY 2 (…)`, wait for any two copies) and Patroni's quorum mode. If the team prefers a well-known database to a new engine, that is the better choice, as long as the second confirmation comes from another region.

## 7 · The cliffhanger

The move finishes quietly. A question for the last chapter remains.

**Year 4, month 12. Thursday, 16:40. Two weeks after the last shard cut over.**

The migration finished on the eighth night. Nobody outside the war room noticed the 350 ms pause. The region-kill practice passed. Sunita sent the regulator the reply log as proof, not a slide. Rohan's Why Book is at page 240, and Prakash has started writing questions in it too.

Kiran is cleaning up her wall of strange alerts. She removes `WAL_SHIP_SKEW`, because nothing sends WAL between regions any more. Then a screen from the shared services team catches her eye:

```plaintext
eod-scheduler · lease holder: Central India · lease TTL 30 s
lease renewals failed last drill: 2 · GC pause max last week: 34 s
jobs started per business date: interest-accrual ×1 (expected ×1)
```

A 34-second pause, but the lease (a time-limited right to run the job) lasts only 30 seconds. She opens a ticket, marks it P3 (low priority) and writes "next quarter" as the due date. After all, it is only the end-of-day batch job.

Sunita calls the leadership team into the glass room and taps the *tijori* twice.

"Two things," she says.

- "The regulator's inspectors will **watch a live region failover practice** on the 1st. They want it at midnight, while the business date changes, with real traffic.
- And the board has approved three Gulf partner banks on Kosh Core."

Vikram starts to say "It's one game day" (one practice), sees Seema looking at him, and stops.

Kavita is already drawing a timeline on the glass wall. At 00:00 she writes **EOD** (end of day) and circles it twice.

**→ Next: [Chapter 6 · The books close](#sc-s5-c6)**

## The maths, step by step

This section works out traffic, lost records and save times.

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

## What the story left out: taking back the emergency changes

The story shows the changes Kosh made to stop the damage. It doesn't show who keeps track of them, or when each one is taken back. That is where the story stops, and this is the missing skill.

Think of a plumber who closes a valve to stop a leak. If nobody writes it down, you find out weeks later that one bathroom has had no water.

An emergency change is safe for one night, and can be harmful if it stays. For example, a frozen automatic switch-over means that the next failure waits for two people to wake up.

So keep a **change register**: one list of everything that is now different from normal. Google's SRE book gives this tracking job to a named role during the incident. Use it like this:

1. **Write the line when you make the change,** not the next day.
2. **Name one owner.** A team name isn't an owner.
3. **Write how to undo it,** with the old value.
4. **Write the condition for undoing it.** "When things are calm" can't be checked.
5. **Set a review time.** At that time the owner removes the change, or says why it stays.
6. **Keep the incident open** until each line is removed or has become a normal, approved change.

This table shows three lines for Kosh. The owners, conditions and times are for illustration.

| Change | Owner | Undo when | Review |
|---|---|---|---|
| Statements and analytics off | Kiran | Payment errors stay normal through one busy period | Saturday 10:00 |
| Automatic switch-over frozen | Kavita | The new promotion rule has passed a drill | Every Monday |
| Automatic rejoin turned off | Kavita | The lost journals are saved and checked, and the old databases are rebuilt | Every Monday |

Undo one change at a time, and watch the system after each one. If you turn everything on together, you can't tell which one caused a new problem. Some work, such as statements that were not sent, also leaves a backlog. Release it slowly, so that it doesn't become a second peak.

Not every change should be undone. A new limit may turn out to be better than the old one. Then make it a proper change: review it, put it in the code or configuration, and close the line.

**When to use it:** in any incident where you change a setting, turn a feature off or work by hand. It takes one minute for each line.

**The mistake people make:** they close the incident when the graphs turn green. The switches stay off, and the next on-call person doesn't know they exist.

## In plain English

The same idea is told with Mumbai's lunch box carriers.

The dabbawalas of Mumbai carry lunch boxes (tiffins) and are famous for almost never losing one. Now imagine a rule where a tiffin counts as "delivered" as soon as it leaves Churchgate station, not when it reaches the office.

On a normal day nobody notices. Then one evening the train stops at Dadar and cannot move. Three seconds' worth of tiffins, already marked "delivered", sit in a carriage nobody can reach.

Kosh's old ledger said "delivered" when two copies were safe *in the same station*. RPO 0 means one copy must already be at another station before you say it. Raft's majority rule is this rule written down: no tiffin is delivered until three of five carriers, on three different trains, have it.

Where the comparison stops working: a tiffin is one physical thing with no copy. Ledger entries are copied, and the key question is which copies must exist before you tell the customer "done". Also, a stuck train moves again later. A region may come back with its disks wiped, or never.

## Edge cases and exceptions

These are the cases that voting copies don't fully cover.

- **Two regions lost.** 2+2+1 survives the loss of one region. If Central India and South India fail together, every shard is down, on purpose. Only stand-in approvals continue.
- **Stand-in in two regions at once.** Each region counts its own spending against the allowance. If the regions are cut off from each other, a card could spend up to twice its stand-in allowance. The risk is limited and the replay will show it, but it is real.
- **Grey failures.** A region that is slow but not dead keeps its leaders and slows every save. Leaders must be moved based on health, not only when they die. Visa Europe's partial switch failure in June 2018 is the well-known warning ([Bank of England notice](https://www.bankofengland.co.uk/news/2019/march/boe-announces-supervisory-action-over-visa-europes-june-2018-partial-outage-incident)).
- **Saved balance copies during load shedding** can be up to 5 seconds old. A customer who just paid may see the old balance. The "as of" label is the honest answer; there is no technical fix.
- **Replaying advices can break business rules.** A closed card or a balance that is now below zero must still accept the advice. These go to debt collection, not to errors.
- **The reverse shadow is only as good as its data feed.** If the v2-to-v1 feed is behind when you go back, data is lost. The 30-day period needs its own delay alarm.
- **Payments between cells** still depend on partner settlement and Chapter 4's saga. RPO 0 inside one cell says nothing about a partner bank's ledger.

## How to use this in an interview

Here's how to explain regions and data loss in an interview.

This chapter is the "make it survive a region failure" follow-up question. Many senior design interviews end with it.

**Things to say:**
1. "RPO is set by the farthest copy that must confirm a save. First name what can fail: disk, zone or region."
2. "RPO 0 across regions costs at least one network trip between regions per save. The budget is: 20 ms round trip, plus disk write, plus batching."
3. "Consensus placed 2+2+1 survives a region with one distant confirmation. After a loss, saves slow down to the speed of the next nearest region."
4. "Switching to an asynchronous copy is a business decision to lose money. Never hide it in an automatic limit."
5. "Weaken on purpose: importance classes, card stand-in with limited risk, saved balances with an 'as of' label."

| Red flag | Strong answer |
|---|---|
| "We have sync replication, so RPO is 0." | "Synchronous to where? Sync to another zone gives zero loss for a zone failure, and seconds of loss for a region failure." |
| "Auto-failover to the DR region." | "With async copies, switching loses the delayed data. I would use consensus across three regions, so failover is automatic and loses nothing." |
| "Multi-master for balances." | "Balances need one order per account. One leader per shard. Writing in all places is only for data that merges." |

**Bar-raiser follow-up** (a harder extra question). *"Your commit p99 is 38 ms in normal mode. The card network gives you a fixed time to answer. What happens to card approval if Central India is slow, not dead, and every save takes 400 ms?"*

**Answer.** The 71 ms budget breaks. Approval times out and the network's STIP takes over. That is the worst of both: Kosh is up but slow. There are two defences.

- An approval hold does not have to wait for the ledger in the slow case. `auth-svc` can decide using `auth-standin` allowances, write an advice and replay it later. So the approval path has a hard time limit of its own (say 60 ms for the ledger call), and then it uses stand-in.
- Treat long slowness as a failure. If a region's save time stays above a limit for N seconds, move the Raft leaders away. Do not wait for the region to die.

## Mini-challenges

Practise these problems and then compare your working.

> **Mini-challenge:** When Central India went dark, the ledger was saving 15,000 journals a second. The South India copies were 3.2 seconds behind on average. How many journals that clients were told about were lost? At an average of ₹6,604, what were they worth? If the average delay had been 13.6 seconds (the most the drill limit allowed), how many would it have been?

<details><summary>Answer</summary>

Lost journals = rate × delay = 15,000 × 3.2 = 48,000. Value: 48,000 × ₹6,604 = ₹31,69,92,000, about ₹31.7 crore.

At 13.6 seconds of delay (the most the 64 MB limit allowed): 15,000 × 13.6 = 204,000 journals, about ₹134.7 crore at the same average.

The lesson: a delay limit does not keep you safe. It is the amount of loss you have approved in advance. Kosh's delay was small that night only because WAL copying was healthy; nothing in the design promised that.

With v2, a region failure loses nothing, whatever the load, because a save is confirmed only after a copy outside the region has it.

</details>

> **Mini-challenge:** Each v1 cluster wrote about 937 journals a second at peak, each about 5 KB of WAL. The script allowed a switch if the DR copy was less than 64 MB behind. How many seconds of saves did that limit allow you to lose? The worst cluster was 3.6 seconds behind: how many megabytes was that, and did it pass?

<details><summary>Answer</summary>

WAL rate: 937 × 5 KB ≈ 4,685 KB/s, about 4.7 MB/s. Seconds allowed: 64 MB ÷ 4.7 MB/s ≈ 13.6 s. Worst cluster: 3.6 s × 4.7 MB/s ≈ 16.9 MB, about 17 MB. That is far under 64 MB, so it passed and was promoted. Every cluster passed.

Watch the units trap:

- The limit is in bytes, but the business cares about seconds of money.
- Converting one to the other depends on the load.
- At a quiet 3 a.m., with a tenth of the WAL rate, the same 64 MB is more than two minutes of saves.

So a limit in bytes changes its meaning as traffic changes. That is one more reason to remove this choice completely for money.

</details>

> **Mini-challenge:** After a region failover, the v2 leader in South India must wait for Jio India West, 41 ms away, to get a majority. Add about 1 ms to write to disk and a 2 ms batching wait. What is the lowest possible save time? Why is p99 closer to 61 ms? And does the card approval budget of 150 ms still hold?

<details><summary>Answer</summary>

Lowest time: 41 + 1 + 2 = 44 ms. In normal mode it was 20 + 1 + 2 = 23 ms, so saves cost at least about 21 ms more.

p99 is near 61 ms because every save now depends on exactly one distant connection, under full load. These add up:

- requests waiting in line on the leader;
- small changes in network delay on that one path;
- a slower disk write now and then.

There is no second distant copy whose faster reply could hide a slow one.

Card approval budget: 8 + 3 + 25 + 61 + 5 = 102 ms at p99. That is still inside 150 ms, with 48 ms spare. This is why Kosh plans the budget for the bad case, not only the good one.

</details>

## Check your understanding

1. **What does `sync_state = async` in `pg_stat_replication` tell you about a copy's role in RPO?**

<details><summary>Answer</summary>

It tells you that saves on the main database do not wait for this copy. If the main database is lost and this copy is promoted, every transaction it had not yet received is lost.

The loss grows with the delay at the moment of switching. A save waits only for confirmation from `sync` or `quorum` copies.

</details>

2. **Why did `pg_rewind` at 21:03 threaten the lost journals?**

<details><summary>Answer</summary>

`pg_rewind` makes an old main database match the new one after their histories (timelines) split. The old one ends up like a fresh copy of the new one. The old databases held the only copies of the 48,000 journals saved after the split.

Rewinding them would have written over those changes, and deleted the data that Operation Three Seconds needed to record again.

</details>

3. **What happens to a v2 shard if Central India is lost and then one South India replica's disk fails?**

<details><summary>Answer</summary>

After Central India is lost, 3 of 5 copies remain (2 South India, 1 Jio India West), just a majority. Losing one more leaves 2 of 5, which is no majority. So the shard refuses writes.

It stays correct, on purpose (the CP choice). Card approvals continue through `auth-standin` and its advice log. Transfers on that shard fail until a copy is restored.

</details>

4. **What happens if stand-in advices are replayed at full speed into the ledger as soon as it recovers?**

<details><summary>Answer</summary>

They compete with live traffic for the same shard leaders and saving capacity. So live card approvals slow down or time out just as the system recovers, and the network may start its own STIP again.

Replay must have a speed limit and a lower priority than live approvals. This is the trap in the stand-in replay question in the performance track.

</details>

5. **For a new ledger that needs RPO 0 across regions, would you choose PostgreSQL with quorum synchronous replication, or an engine built for consensus? Why?**

<details><summary>Answer</summary>

By default, choose PostgreSQL with `ANY 2` quorum replication across regions, and switching scripts that understand quorum, if the team knows PostgreSQL well. It reaches RPO 0 with a familiar tool.

Choose a specially built engine when you also need batching, built-in holds and very predictable save times at high write rates. You must also be willing to own a new system.

</details>

6. **For balance reads during a region failover, would you read from the new leaders or from saved copies? Why?**

<details><summary>Answer</summary>

From saved copies labelled "as of", while the switch is happening. Balance reads are SHEDDABLE_PLUS: they matter to customers but decide no money. Sending them to the new leaders adds load exactly when saving capacity is lowest.

Money decisions still read the true ledger. Screen reads can be a few seconds old, with the time shown.

</details>

7. **In normal mode, commit p99 is 38 ms. Using Little's law, about how many journals are in progress at once at 15,000 a second?**

<details><summary>Answer</summary>

Little's law: number in progress (L) = arrivals per second (λ) × time each takes (W). So L = 15,000 × 0.038 = 570 journals in progress at p99 time. With groups of up to 8,000 postings per round across 64 shards, that is under 9 journals per shard on average.

So group commit keeps each shard's queue short and the batching wait small.

</details>

8. **Network stand-in decided 702,000 attempts in 156 seconds and approved 61%. How many approvals had to be posted afterwards, and at 4,500 attempts a second, how long would a 60-second outage produce?**

<details><summary>Answer</summary>

Approvals: 0.61 × 702,000 = 428,220, about 428,000 advices, each recorded as accept-only. A 60-second outage at 4,500 attempts a second gives 270,000 attempts. At the same 61%, that is about 164,700 approvals to replay.

A shorter outage means fewer advices, but each one still needs a replay that is safe to repeat, keyed by its authorisation ID.

</details>

## Key takeaways

- **RPO depends on what can fail.** A "synchronous" copy in the same region loses nothing if a zone fails, and loses seconds if the region fails.
- **RPO 0 across regions costs one network trip per save.** Plan for it (20 ms here) and for the bad case (61 ms here).
- **A limit for switching to a delayed copy is data loss approved in advance.** Never hide that decision in a settings file or a drill shortcut.
- **After a failover, protect the old main database's disk.** It may hold the only copy of saves that clients were told about.
- **Consensus placed 2+2+1 makes failover automatic with no loss.** Each shard has one leader, and fencing epochs stop an old leader from writing.
- **Weaken on purpose**: importance classes, limited stand-in, saved balances with an "as of" time.
- **Move a ledger to a new system carefully**: shadow, run both and compare, shadow reads, switch one shard at a time, and keep a reverse shadow.

## What next?

- **Next:** [Chapter 6 · The books close](#sc-s5-c6)
- **Deep dive:** [Failover runbooks, split-brain and who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button) · [Raft commit latency across three regions](#perf-m01/h-q10-raft-commit-latency-across-three-regions) · [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [Stand-in replay crowds out live card authorisations](#perf-m10/h-q464-stand-in-replay-crowds-out-live-card-authorisations)
- **Challenge the team:**
  - Write down your own system's RPO for a disk, a zone and a region. Which copy's confirmation decides each number?
  - If your regulator asked you to *prove* RPO 0 tomorrow, what evidence would you show that is not a diagram?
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
- Google SRE book, Managing Incidents (tracking changes to undo after an incident): https://sre.google/sre-book/managing-incidents/
