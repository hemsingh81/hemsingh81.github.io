---
title: Kosh · Ch 4 · Two wallets, one limit
track: The Scale Chronicles
date: 2026-12-15
summary: On Dhanteras Saturday, at 11.6M accounts, Kosh credits 1,906 Gulf remittances twice because it de-duplicates on a transport ID, and lets 3,317 joint accounts overrun their shared overdraft because REPEATABLE READ cannot see write skew.
---

## In short

At 11.6 million accounts, the hard part of Kosh is still a thin stream of money writes: 4,200 journals a second, against 261,000 reads. On Dhanteras Saturday two old decisions bite at once. A UAE partner retries timed-out remittance credits with a fresh message ID, as its contract says; Kosh de-duplicates on that transport ID and credits 1,906 remittances twice: ₹5.28 crore. Meanwhile the new joint accounts check "both wallets plus the shared limit" and then debit only the payer's wallet. Under REPEATABLE READ, two simultaneous gold-savings debits each see enough room, write different rows, and both commit. That is write skew, and 3,317 families end up ₹1.47 crore beyond their limit. The fix puts the conflict in one row (`joint_pool`), keys inbound credits on the partner's business reference, runs cross-border payments as idempotent sagas, shards the ledger 64 ways, moves fraud features onto a stream and turns Jaya's spreadsheet into `recon-svc`.

| Scale card | Value |
|---|---|
| Accounts | 11.6M, including 2.1M joint accounts (4.2M member wallets) |
| Peak RPS | 268,000: 261,000 reads, 4,200 money journals, 2,800 non-money writes |
| Data | Ledger 14 TB (9.8B journals, 28B postings) |
| Latency target | Payment p50 80 ms, p95 160 ms, p99 300 ms |
| Monthly cost | ₹4.2 crore (about $500,000) (illustrative) |

**You'll learn:**

- why REPEATABLE READ stops lost updates but not write skew, and the two honest fixes;
- how to de-duplicate partner retries on the business reference, not a transport ID;
- how to run a cross-border payment as a saga with a pivot, status inquiries and idempotent compensations;
- why 64 logical shards on 8 clusters beat 8 shards;
- why fraud features belong on a stream, and how three-way reconciliation finds what totals cannot.

> **Related tracks:** [Isolation levels and the anomalies they allow](#db-concurrency/h-isolation-levels-and-the-anomalies-they-allow) · [Saga transaction types and isolation countermeasures](#dp-saga/h-pattern-transaction-types-and-isolation-countermeasures) · [The rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys) · [Reconciliation: proving the money actually moved](#fin-payments/h-reconciliation-proving-the-money-actually-moved)

## Previously on Kosh

On salary day in [Chapter 3](#sc-s5-c3), one ₹2 fee stopped the company. Every payout locked the fee-income row `900001` and P-0042's payroll locked employer row `700042`; a row takes only 312.5 transactions a second, demand was over 1,600, and 2,000 connections were gone in about 1.2 seconds. Vimala made house accounts append-only, batched salaries, added PgBouncer and split the monolith, so `ledger-svc` became the ledger's only writer. One amber line on a beta dashboard was acknowledged and forgotten: three joint accounts sat ₹1,240 below their shared overdraft floor, status "rounding?". Then Padma announced Kosh Global (money in from the UAE and Singapore) and Kosh Together (joint family accounts with one shared ₹50,000 overdraft), with a target of 10 million accounts in twelve months. They got there in thirteen.

## 1 · The scene and the scale numbers

**Dhanteras Saturday, Year 3, month 2. 09:58:40. The Kosh floor in BKC, Mumbai.**

The big screen shows a countdown that marketing insisted on: **KOSH GOLD · 00:01:20**. 820,000 customers have a standing instruction to buy a sliver of digital gold at exactly 10:00:00 on the most auspicious shopping morning of the year. 410,000 of them are members of joint family accounts, and the app's "Gift gold together" button sets up one instruction per member, so 205,000 pairs of debits will fire in the same second.

Mallika Deshpande, now SRE lead, has a timer in the corner of the screen out of habit. Behind her is her wall of mystery alerts, names nobody can explain; she retires one a chapter. Today's candidate, circled in red, is `ISO_ROUND_DRIFT`.

Subhash Mishra has his Why Book open at page 160. Page 95's "rounding?" is still open; under it: *"RR = no lost updates. Arvind says. Check?"*

Arvind Kamath leans back. "Relax. Every gold buy is one journal. It's one UPDATE."

Jaya Pandit, without looking up, pushes a steel jar across the desk. On masking tape, in her neat accountant's hand: **₹100 · "It's one UPDATE"**. Arvind stares at it, then drops in a note. The room applauds.

On a second screen the Dubai team waves: Diwali week is the Gulf corridor's peak, and UAE remittances will run at about 20 a second all afternoon. On the client wall hangs a new logo: Tvara Exchange, the trading venue that has just moved its settlement accounts to Kosh Core.

Padma Chatterjee is at home for the family *puja* later. Her last message in `#leadership` reads: *"Whose money is it, and where is it right now? I want that answer to be boring today."*

| Item | Value | Derivation |
|---|---|---|
| Accounts | 11.6M | Includes 2.1M joint accounts with 4.2M member wallets |
| DAU | 4.3M | 37% of accounts |
| **Peak RPS** | **268,000** | 261,000 reads + 7,000 writes |
| Reads | 261,000 | App 121,000 (balance polls 64,500 = 645,000 sessions × 0.1 a second; other 56,500); merchant payment-status polls 96,000 (240,000 terminals ÷ 2.5 s); partner and aggregator APIs 44,000 (FX quotes, account validation) |
| Writes | 7,000 | Money journals 4,200 + non-money 2,800 (logins, device binding, hold lifecycle) |
| **Money journals/s** | **4,200** | Customer payments 1,500, incoming merchant collections 1,900, payouts 380, bills 260, cross-border 160 |
| Read:write | 37:1 | 261,000 ÷ 7,000 |
| Journals per day | 45M normally (average 520/s); 92M on Dhanteras | Peak 4,200 ÷ (92M ÷ 86,400 = 1,065) ≈ 3.9×; ≈ 8× a normal day's average |
| Postings/s | 12,200 | 4,200 × 2.9 postings per journal |
| Data | Ledger 14 TB | 9.8B journals, 28B postings |
| Payloads | Balance response 0.7 KB; payment request 0.6 KB; inbound credit 1.1 KB; journal event 1.5 KB | About 1.8 KB on the wire per request, averaged |
| Bandwidth | about 3.9 Gbit/s | 268,000 × 1.8 KB |
| Kafka | `ledger.journal.v1`: 256 partitions, about 6.3 MB/s at peak. All topics: 38,000 msg/s, about 45 MB/s, replication factor 3 | |
| Fraud | 5,300 synchronous scores/s (2,300 money movements + 3,000 login and device), p99 budget 40 ms; 74,200 feature lookups/s | 14 lookups per score |
| Latency SLA | Payment p50 80 ms, p95 160 ms, p99 300 ms | |
| Availability target | 99.95% | 21.9 minutes a month |
| Team | 160 | |
| Cost | ₹4.2 crore a month (about $500,000) (illustrative) | |

Ninety-seven per cent of the traffic is reads, and caches and replicas could serve every one. **The hard part is the 4,200 money journals a second**: each must be balanced, durable, applied exactly once and correct under concurrency. And today some of those writes are triggered by systems Kosh does not own: a partner's retry logic in Dubai, and a scheduler that fires both halves of a family at the same instant. The business goal: a clean Dhanteras makes Kosh Gold, Kosh Together and Kosh Global the story of the quarter.

## 2 · The architecture before it breaks

Kosh has services now, but the ledger is still **one** PostgreSQL cluster: 96 vCPU, 78% CPU at last Diwali's peak.

```mermaid
flowchart LR
  apps["Kosh apps and merchant terminals<br/>via CDN and WAF"] --> gw["api-gateway"]
  xh["UAE exchange-house partner"] --> pgw["Partner gateway<br/>10 s timeout"]
  pgw --> inb["partner-ae<br/>inbound credit handler<br/>sanctions screening inline"]
  gw --> pay["payments-svc<br/>saga-orchestrator"]
  pay --> fx["fx-svc"]
  pay --> fraud["fraud-svc"]
  fraud --> redis["Redis feature store"]
  pay --> led["ledger-svc<br/>REPEATABLE READ"]
  inb --> led
  led --> db[("Ledger PostgreSQL<br/>one cluster, 96 vCPU")]
  db --> kafka["Kafka<br/>via outbox poller"]
  kafka --> flink["Flink fraud-features"]
  flink --> redis
  kafka --> recon["Recon scripts plus<br/>RECON_FINAL_v7_REALFINAL.xlsx"]
```

**Hot path A: an inbound remittance from the UAE.**

1. The exchange house sends `POST /inbound/credit` with a header `X-Message-Id` (a transport ID, new for every HTTP message) and a body field `remittance_ref` (the business reference on the sender's receipt).
2. The partner gateway forwards it with a 10-second timeout. If the handler takes longer, the partner gets `504`, but the handler keeps running; nobody cancels it.
3. `partner-ae` checks a de-duplication table keyed on `X-Message-Id`, then calls sanctions screening **synchronously** (normal p99 0.8 s).
4. It calls `ledger-svc.PostJournal`: debit `H-PARTNER-PREFUND-AE`, credit the beneficiary. Idempotency key: the `X-Message-Id`.
5. Documented partner behaviour on a `504`: wait 15 seconds, retry **with a new `X-Message-Id`**.

**Hot path B: a joint-member debit.**

1. A member pays (or a standing instruction fires) for amount X. `ledger-svc` opens a REPEATABLE READ transaction.
2. It reads both member wallets and the shared limit.
3. If `wallet_A + wallet_B + limit ≥ X`, it debits **only the payer's wallet**, with an optimistic version check on that row.
4. Chapter 2's CHECK is per row: `posted_paise - held_paise >= floor_paise`. Each member's floor is −₹50,000, because either member may use the whole shared limit.

Here is the joint debit in `ledger-svc`, after Arvind's isolation change:

```go
// ledger-svc · joint.go (as shipped). tx is REPEATABLE READ.
func DebitJointMember(ctx context.Context, tx pgx.Tx, j JointDebit) error {
    var sumPaise, limitPaise int64
    err := tx.QueryRow(ctx, `
        SELECT COALESCE(SUM(b.posted_paise - b.held_paise), 0), MAX(m.overdraft_limit_paise)
          FROM joint_member m JOIN account_balance b USING (account_id)
         WHERE m.joint_id = $1`, j.JointID).Scan(&sumPaise, &limitPaise)
    if err != nil { return err }
    if sumPaise+limitPaise < j.AmountPaise {
        return ErrInsufficientFunds
    }
    // optimistic check on the PAYER's row only
    tag, err := tx.Exec(ctx, `
        UPDATE account_balance
           SET posted_paise = posted_paise - $1, version = version + 1
         WHERE account_id = $2 AND version = $3`, j.AmountPaise, j.PayerID, j.PayerVersion)
    if err != nil { return err }
    if tag.RowsAffected() == 0 { return ErrRetry }
    return insertPostings(ctx, tx, j)
}
```

Tidy, tested, and wrong in a way no unit test shows.

## 3 · The mistake and the war room

### The mistake

There are two, and both were reasonable when they were made.

**The first is an isolation level that promised less than people heard.** A month before Diwali, Arvind moved `ledger-svc` from READ COMMITTED with `SELECT … FOR UPDATE` to REPEATABLE READ with optimistic version checks, to cut lock waits. He was right as far as it went: in PostgreSQL, if a concurrent transaction commits an update to a row this transaction then tries to update, REPEATABLE READ fails with `could not serialize access due to concurrent update`, so lost updates on the **same row** cannot happen. But the joint rule reads two wallets and writes one. Jepsen describes write skew as transactions that "read overlapping state, modify disjoint sets of objects, then commit", and snapshot isolation allows it. The PostgreSQL wiki's SSI page even has the banking version: an "overdraft protection" example with two accounts and one combined limit.

The C3 cliffhanger's three accounts were the same bug under READ COMMITTED. **REPEATABLE READ did not cause the bug. It failed to fix it, and everyone believed it had.** The per-row CHECK could not help: each member's floor was −₹50,000, so −₹28,000 and −₹29,000 were both legal rows. The rule belonged to the family, and no row held it. The system allowed it.

**The second is de-duplicating on the wrong identifier.** The partner's guide said `X-Message-Id` is unique per message, which is true. Nobody asked whether a retry is a new message. In the partner's world it is. The business event carries `remittance_ref`, which stays the same across retries. On a normal day the question never came up, because screening answered in under a second and nothing timed out.

### Live incident timeline

| Time | Event |
|---|---|
| 10:00:00 | Gold instructions fire: 820,000 debits by 10:05:30 (about 2,485 a second), including 205,000 joint pairs, both halves in the same second. Every dashboard green |
| 12:40:00 | Sanctions-screening p99 rises from 0.8 s to 9.6 s as Diwali remittance volume peaks and fuzzy name-matching queues grow |
| 13:05:00 | Gateway `504`s on `/inbound/credit`: 2.1% and rising. The partner starts retrying after 15 s with new message IDs |
| 13:22:04 | Alert: `inbound credits/min vs partner instructed/min ratio 1.016 (threshold 1.005)` |
| 13:40:00 | Support ticket: "My brother got my money twice." Beneficiaries are withdrawing instantly to their banks |
| 13:58:00 | Jaya, from `recon-svc` beta (intraday recon v0): "UAE partner prefund draw exceeds instructions by ₹2.9 crore" |
| 14:05:00 | Mallika declares SEV-1. Timer on |
| 14:12:00 | Ketan: "Fraud features are 1.4M messages behind. Screening was blind." |
| 14:30:00 | Padma joins from home, mid-*puja*: "Is the money leaving faster than we're finding it?" Mallika: "Yes, at about ₹55 lakh every ten minutes." |
| 14:41:00 | Inbound API from the UAE partner paused. The partner queues instructions on its side |
| 14:55:00 | Hotfix: idempotency on `(partner_id, remittance_ref)` |
| 15:10:00 | Holds placed on still-unspent duplicate credits: ₹2.06 crore secured |
| 16:20:00 | Vimala: "Two correct systems, ₹5 crore." Subhash writes it in the Why Book |
| 18:30:00 | Credit-risk end-of-day report: **3,317 joint accounts beyond the shared limit, ₹1.47 crore** |
| Mon 10:00:00 | Joint-account hotfix ships; Gold standing instructions for joint accounts paused |

### The war room

```plaintext
#inc-4471-inbound-dupes  (created 14:05 by mallika.d)

[PagerDuty] TRIGGERED  KOSH-INC-4471  P1
service : partner-ae / inbound-credits
alert   : inbound credits/min vs partner instructed/min = 1.016 (threshold 1.005)
first   : 13:22:04 IST    acked: 13:24:40 by mallika.d    escalated: SEV-1 at 14:05

mallika.d   14:05  SEV-1. Clock's running. What do we know, what do we think, what do we do?
                   KNOW: UAE credits exceed partner instructions. +₹2.9 crore at 13:58.
jaya.p      14:06  Growing. Matching by remittance_ref: hundreds of refs have two journals.
ketan.s     14:07  Same beneficiaries, money in twice, withdrawn in minutes. That is a
                   mule pattern. I want the corridor shut.
subhash.m   14:09  Pulled one ref, R-AE-7731. Two X-Message-Ids, 15.2 s apart. Same
                   sender, same amount, same beneficiary. Two journals.
arvind.k    14:09  We dedupe on X-Message-Id. That's their unique ID. Their bug.
vimala.r    14:10  Their guide, section 6: "on 504, retry after 15 s with a new
                   X-Message-Id". It's documented. Is our handler finishing AFTER the 504?
mallika.d   14:11  Gateway timeout 10 s. Sanctions p99 9.6 s. So yes.
ketan.s     14:12  And fraud features are 1.4M messages behind on Kafka. Screening was
                   blind all afternoon. That's how this got through.
mallika.d   14:13  THINK: partner retry + our dedupe on the wrong key + slow sanctions.
                   Subhash, take Ketan's lag. Prove or kill.
padma.c     14:30  Joining from home, aarti plate in one hand. Is the money leaving
                   faster than we're finding it?
mallika.d   14:30  Yes. About ₹55 lakh every ten minutes. Recommending we pause the UAE
                   inbound API now. Partner queues on their side; nothing is lost.
padma.c     14:31  Then pause it. And call their CTO yourself, Arvind. Politely.
arvind.k    14:33  Calling.
mallika.d   14:41  DO: UAE inbound paused. Partner confirms they're queueing.
subhash.m   14:48  Lag is real, rebalance at 11:52. BUT both copies of every duplicate were
                   screened. Screening isn't dedupe.
ketan.s     14:50  Fine. Wrong about the cause. The money still walked. Freeze the walkers.
vimala.r    14:55  Hotfix live: idempotency on (partner_id, remittance_ref), plus a 7-day
                   replay check.
mallika.d   15:10  Holds placed on unspent duplicates: ₹2.06 crore secured.
vimala.r    16:20  For the post-mortem. The partner retried exactly as documented. We
                   de-duplicated exactly as documented. Two correct systems, ₹5 crore.
subhash.m   16:21  Writing that down. Page 163.
mallika.d   16:22  Retiring ISO_ROUND_DRIFT from the wall. It's the FX rounding monitor,
                   firing on ₹41.37. The only thing today exactly as small as it looks.
```

At 18:30 the credit-risk report lands in the same channel, and the second incident of the day begins without an alert at all:

```plaintext
[credit-risk-eod 18:30]  joint accounts below shared overdraft floor
accounts: 3,317    excess beyond limit: ₹1,47,01,000    first seen: 10:00:00
oldest similar finding: 3 accounts, ₹1,240, ack'd "rounding?" (Kosh Together beta)
```

Mallika types: *"Second SEV. Nobody touch joint accounts by hand. Vimala, Subhash: war room, now."*

## 4 · Live debugging

Mallika runs both threads on the glass: duplicates on the left, joint accounts on the right, Vimala's T-account down the middle.

### Step 1 · Reconcile by business reference, not by total

Jaya matches instructions against credits by `remittance_ref`, because a duplicate is a *count* problem before it is a *sum* problem.

```sql
-- recon-svc beta · 13:05 to 14:41, UAE corridor (window filters omitted)
WITH cred AS (SELECT remittance_ref, count(*) AS n FROM inbound_credit
               WHERE partner_id = 'ae-01' GROUP BY remittance_ref)
SELECT (SELECT count(*) FROM partner_instruction WHERE partner_id = 'ae-01') AS instructions,
       (SELECT sum(n) FROM cred) AS credits,
       count(*) FILTER (WHERE n = 2) AS refs_credited_twice,
       count(*) FILTER (WHERE n > 2) AS refs_more_than_twice
  FROM cred;

 instructions | credits | refs_credited_twice | refs_more_than_twice
--------------+---------+---------------------+----------------------
       115200 |  117106 |                1906 |                    0
```

115,200 instructions is exactly 96 minutes × 60 seconds × 20 a second. 117,106 − 115,200 = 1,906. No reference was credited three times, which already hints at a single retry per failure.

### Step 2 · Count the gateway timeouts and ask which ones committed

```bash
$ kosh-logs gateway --route /inbound/credit --since 13:05 --until 14:41 --status 504 | wc -l
2744
$ kosh-logs gateway --route /inbound/credit --status 504 --join ledger.journal_by_idem \
    --since 13:05 --until 14:41 | awk '{print $NF}' | sort | uniq -c
   1906 committed_after_504
    838 rolled_back_server_deadline
```

Of 2,744 timeouts, 1,906 (69%) had already committed by the time the partner retried. The other 838 hit the handler's own 20-second deadline and rolled back, so their retry was the only credit. Originals committed: 115,200 − 838 = 114,362; plus 2,744 retries = 117,106 credits. The arithmetic closes to the rupee, which is the most frustrating kind of wrong.

### Step 3 · Trace one reference end to end

```plaintext
trace remittance_ref=R-AE-7731   partner=ae-01   amount AED 1,212.00 → ₹27,718.44
13:31:02.114  gw   POST /inbound/credit  X-Message-Id=7f0c…e1   dedupe miss
13:31:12.114  gw   504 to partner (10 s)          handler still running
13:31:13.931  led  PostJournal idem=inbound:ae-01:7f0c…e1  committed  (screen 11.78 s)
13:31:17.322  gw   POST /inbound/credit  X-Message-Id=a44d…9b   dedupe miss  (retry, +15.2 s)
13:31:26.902  led  PostJournal idem=inbound:ae-01:a44d…9b  committed  (screen 9.54 s)
13:33:40.551  led  payout to beneficiary bank  ₹55,000.00  (both credits spent)
```

Two transport IDs, one business reference, two journals. Every component did what it was told.

### Red herring: Kafka lag on `fraud-features`

Ketan's theory deserves a real test, because a blind fraud screen is a serious thing. Subhash pulls the consumer group:

```bash
$ kafka-consumer-groups --bootstrap-server kafka:9092 --describe --group fraud-features
GROUP           TOPIC              PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG
fraud-features  ledger.journal.v1  0          88120341        88125870        5529
fraud-features  ledger.journal.v1  1          87990112        87995401        5289
…               (256 partitions)
TOTAL LAG                                                                     1,402,880
last rebalance: 11:52:07 (broker kafka-5 restart), consumers rejoined 11:58:40
```

The lag is real: 1.4 million messages, from a rebalance at 11:52. But it does not explain the duplicates:

- Sanctions screening is synchronous and reads no stream features. Both copies of every duplicate were screened and both passed, because both were copies of a legitimate remittance.
- `fraud-svc` scores *outgoing* money; the duplicates were *incoming* credits. Stale features let 52 of the later withdrawals skip a step-up they should have had. That changed how fast the money left, not why it arrived.
- Screening is not de-duplication. An honest identical remittance must pass twice.

Ruled out as the cause, kept as a contributing factor. Ketan writes "Wrong about the cause, right about the consequence (again)" on the glass himself.

### Red herring: the FX rounding residue

At 15:40 `ISO_ROUND_DRIFT` fires on the mystery wall: ₹41.37 of residue across all corridors. For ten minutes it looks like the thread that unravels everything. It is not: each FX conversion rounds the INR leg half-even to the paisa, and the residues are posted daily to an FX rounding account (the method is in [the ledger track](#fin-ledger)). Unrelated, and finally explained.

### Step 4 · Find every joint account over its limit

Subhash writes the invariant as a query. Vimala's rule: if you can't write it as SQL, you don't know the rule.

```sql
SELECT j.joint_id,
       sum(b.posted_paise - b.held_paise)                       AS combined_paise,
       -j.overdraft_limit_paise                                 AS floor_paise,
       -(sum(b.posted_paise - b.held_paise) + j.overdraft_limit_paise) AS excess_paise
  FROM joint_account j
  JOIN joint_member m USING (joint_id)
  JOIN account_balance b USING (account_id)
 GROUP BY j.joint_id, j.overdraft_limit_paise
HAVING sum(b.posted_paise - b.held_paise) < -j.overdraft_limit_paise;

-- 3317 rows
SELECT count(*), sum(excess_paise)/100 AS excess_rupees, avg(excess_paise)/100 AS avg_rupees FROM (…) t;
 count | excess_rupees | avg_rupees
-------+---------------+------------
  3317 |   14701000.00 |    4432.02
```

Every one has the same fingerprint: two member debits whose transactions overlapped, median overlap 6 ms. 3,317 is 1.6% of the 205,000 pairs; the rest had enough for both debits or didn't overlap. Vimala draws the worst case on the glass:

```text
  Joint J-88412     shared limit 50,000 (rupees)
  +------------------+------------------+
  | Wallet A         | Wallet B         |
  | 2,000            | 1,000            |
  +------------------+------------------+
  T1 reads A+B+L = 53,000 >= 30,000  ok
  T2 reads A+B+L = 53,000 >= 30,000  ok
  T1 writes A only:  A = -28,000
  T2 writes B only:  B = -29,000
  A + B = -57,000    floor = -50,000
  beyond the limit by 7,000
```

### Step 5 · Reproduce it in two terminals

```sql
-- session 1                                  -- session 2
BEGIN ISOLATION LEVEL REPEATABLE READ;        BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT sum(posted_paise) FROM account_balance SELECT sum(posted_paise) FROM account_balance
 WHERE account_id IN (501,502);                 WHERE account_id IN (501,502);
--  300000   (A 2,000 + B 1,000)              --  300000
UPDATE account_balance                        UPDATE account_balance
   SET posted_paise = posted_paise - 3000000     SET posted_paise = posted_paise - 3000000
 WHERE account_id = 501;                       WHERE account_id = 502;
COMMIT;   -- ok                               COMMIT;   -- ok   ← both committed

-- same script, BEGIN ISOLATION LEVEL SERIALIZABLE:
COMMIT;   -- ok                               COMMIT;
                                              -- ERROR:  could not serialize access due to
                                              --   read/write dependencies among transactions
                                              -- SQLSTATE 40001
```

Under REPEATABLE READ both commit. Under SERIALIZABLE, PostgreSQL's predicate locks spot the read-write dependency cycle and abort one with SQLSTATE `40001`.

> **Wait, why this?** *"Postgres REPEATABLE READ is snapshot isolation. Snapshot isolation is supposed to be strong. Why didn't it stop this?"* — Subhash
>
> **Reasoning and trade-offs:** Snapshot isolation gives every transaction a consistent picture of the past and refuses two concurrent writes to the **same** row. That kills lost updates. In write skew each transaction writes a **different** row, so there is no write-write conflict to refuse; Jepsen says snapshot isolation "is strictly weaker than serializability". You need either SERIALIZABLE (PostgreSQL's Serializable Snapshot Isolation), which tracks read-write dependencies and aborts one of a dangerous pair, or a design where both transactions must write a **shared** row. The first is general but costs retries and predicate-lock bookkeeping. The second is cheap and explicit, but you must find every such rule.
>
> *When the alternative wins:* plain snapshot isolation is fine, and faster, whenever every invariant lives inside one row: a single wallet's floor, a single order's state.

### The root cause

Two independent causes, one Saturday.

**Inbound duplicates.** Kosh de-duplicated on the partner's transport ID. Synchronous screening ran past the gateway's 10-second timeout; the handler carried on and committed; the partner, as documented, retried with a new transport ID. 69% of timeouts had already committed, so 1,906 remittances were credited twice.

**Joint-account write skew.** The family rule was checked by reading two rows and enforced by writing one. Under snapshot isolation both members' simultaneous debits passed and committed, and per-row CHECKs could not see a per-family rule.

| Cause | Count | Amount |
|---|---|---|
| Inbound duplicates (transport-ID de-duplication + gateway `504` + partner retry) | 1,906 remittances | ₹5.28 crore (AED 2,310,072 at ₹22.87; average AED 1,212) |
| Joint-account write skew (snapshot isolation + per-member rows) | 3,317 accounts | ₹1.47 crore beyond limits (credit exposure, not a recon gap) |
| FX rounding residue | — | ₹41.37 (unrelated, explained) |

The two are different kinds of loss. The ₹5.28 crore is money no partner funded: a hole in the books. The ₹1.47 crore is credit Kosh never meant to give: an exposure Jaya's recon could never see, because every journal balanced.

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| Sat 14:41 | Pause the UAE partner's inbound API; the partner queues | Diwali remittances delayed about 2 hours |
| Sat 14:55 | Idempotency on `(partner_id, remittance_ref)` in a new table; a 7-day replay check finds no other duplicates | References must be truly unique. One Singapore partner reuses them yearly, so the key gains a year |
| Sat 15:10 | Holds on still-unspent duplicate credits | ₹2.06 crore secured (39%); the other 61% goes to collections |
| Sat 15:30 | Inbound returns `202 Accepted` with a status URL; screening runs before *release*, not before the response | Credits are "pending" for seconds; the app and support must explain it |
| Mon 10:00 | Joint-member debits first bump the joint parent row's version | Joint-payment p99 about +12 ms |
| Mon 10:30 | Gold standing instructions for joint accounts paused | Product unhappy |

The 14:55 hotfix had a false start: a unique index on `inbound_credit` would not build, because the 1,906 duplicates already violated it. So it became a new table, written in the credit's transaction:

```sql
-- Sat 14:55 hotfix
CREATE TABLE inbound_dedupe (
  partner_id      text    NOT NULL,
  ref_year        int     NOT NULL,
  remittance_ref  text    NOT NULL,
  journal_id      uuid    NOT NULL,
  PRIMARY KEY (partner_id, ref_year, remittance_ref));
-- in the handler's transaction, before PostJournal:
INSERT INTO inbound_dedupe VALUES ($1, $2, $3, $4)
ON CONFLICT DO NOTHING RETURNING journal_id;
-- no row returned → this business reference was already credited: return the stored receipt
```

If two copies arrive at once, the unique index makes the second insert wait or conflict (check the INSERT docs); either way only one credit commits.

Monday's joint-account hotfix is one line before the old check: `UPDATE joint_account SET version = version + 1 WHERE joint_id = $1`. `SELECT … FOR UPDATE` would not do at REPEATABLE READ: PostgreSQL raises a serialization error only if the first transaction *updated* the row, not merely locked it, so the second debit would read its old snapshot. With the update, it gets `could not serialize access due to concurrent update` and retries. "It's one UPDATE," Arvind says. Jaya slides the jar across.

### Phase B · The permanent fix

Vimala writes the design goals on the glass, under the T-account:

1. **Every rule that spans rows gets a row**, or runs SERIALIZABLE with retries.
2. **Every partner request is idempotent on its business reference**, with a hash of the request.
3. **No blind resends across a company boundary.** An unknown outcome means a status inquiry.
4. **The ledger scales out without re-hashing**, and families stay on one shard.
5. **Fraud features are fresh within seconds and fail safe**, never open, for large amounts.
6. **Reconciliation proves the money moved**, every 15 minutes, by count and by value.

**1. Materialise the conflict: `joint_pool`.** The joint pool becomes the authoritative balance for a family. Member wallets stay, but as spending sub-ledgers for display and statements; the money decision is made on one row.

```sql
CREATE TABLE joint_pool (
  joint_id      bigint PRIMARY KEY,
  posted_paise  bigint NOT NULL,
  held_paise    bigint NOT NULL DEFAULT 0,
  floor_paise   bigint NOT NULL,             -- -5,000,000 for a ₹50,000 shared overdraft
  version       bigint NOT NULL,
  CHECK (posted_paise - held_paise >= floor_paise));
```

```go
// ledger-svc · every member debit updates the family's pool row
func DebitJointMember(ctx context.Context, tx pgx.Tx, j JointDebit) error {
    tag, err := tx.Exec(ctx, `
        UPDATE joint_pool
           SET posted_paise = posted_paise - $1, version = version + 1
         WHERE joint_id = $2`, j.AmountPaise, j.JointID)
    if err != nil {
        return mapCheckViolation(err)          // CHECK fails → ErrInsufficientFunds
    }
    if tag.RowsAffected() != 1 { return ErrNoSuchJoint }
    return insertPostings(ctx, tx, j)          // member sub-ledger + gold merchant postings
}
```

Now the two members' debits write the **same** row. Under REPEATABLE READ the second gets `could not serialize access due to concurrent update` and retries, seeing the first debit; under READ COMMITTED it would wait and re-evaluate. Either way the CHECK is the last line of defence. The family rule finally lives where the data lives.

> **Wait, why this?** *"Why add a pool row and touch every debit path? Couldn't we just switch `ledger-svc` to SERIALIZABLE and keep the code?"* — Arvind
>
> **Reasoning and trade-offs:** SERIALIZABLE would make the old code correct. But it applies to every transaction at that level: PostgreSQL's SSI keeps predicate locks and aborts one transaction of any dangerous read-write pattern, including some false positives, and a sequential scan takes a relation-level predicate lock. Ports and Grittner report throughput "only slightly below" snapshot isolation, and Kosh's staging replay agrees. What moves is **p99**: every abort is a full retry of a money transaction, and aborts cluster exactly when traffic does. The pool row makes the one conflict that matters explicit and cheap, with a retry rate you can measure (0.8% in rehearsal). Its cost is design work: a missed cross-row rule fails silently.
>
> *When the alternative wins:* SERIALIZABLE wins when invariants span many rows or tables you can't restructure, when rules change faster than you can model them, or at low volume. Kosh uses it exactly there, next.

**2. SERIALIZABLE where the rules are irregular.** Changing a family's limit or membership reads and writes several rows, a few hundred times an hour. Kosh runs these at SERIALIZABLE, `READ ONLY` where possible, retrying `40001` up to three times, then alerting.

**3. Inbound idempotency on the business reference.** The Saturday table grows into a proper contract:

```sql
CREATE TABLE inbound_request (
  partner_id text, ref_year int, remittance_ref text,
  request_hash bytea NOT NULL,      -- sender, beneficiary, amount, currency, value date
  state text NOT NULL CHECK (state IN ('received','screening','released','rejected')),
  journal_id uuid, response jsonb, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (partner_id, ref_year, remittance_ref));   -- retention 30 days, published
```

- A retry **while the original is in flight** gets `409 Conflict` and `Retry-After`; the **same key with a different hash** gets `422`; a retry after completion gets the stored response.
- The handler answers `202 Accepted` in about 40 ms with a status URL, so the partner's timeout no longer races the sanctions vendor. The credit is released for spending only when screening passes.
- The contract now requires a stable `remittance_ref` across retries, and a fault-injecting partner simulator tests it before every release.

**4. The outbound saga, orchestrated and persistent.** Outbound Kosh Global payments were already a saga; now each step is idempotent and the pivot is explicit.

1. Hold INR on the customer's wallet.
2. Lock an FX quote for 10 minutes in `fx-svc`.
3. Post the INR debit and the FX legs.
4. **Pivot:** instruct the partner payout. Before this step every action can be compensated; after it, the money has left Kosh.
5. Await the partner's callback or its statement line.
6. Finalise.

Each step's key is `"{saga_id}:{step}"`, persisted **before** the first call. Compensations are idempotent and needn't run in reverse order. The rule Vimala underlines twice:

```kotlin
// payments-svc · saga-orchestrator · the pivot step
suspend fun pivot(s: Saga) {
    val key = "${s.id}:payout"                         // persisted before the first attempt
    when (val r = partner.payout(key, s.instruction)) {
        is Accepted -> s.advance(SENT, r.partnerRef)
        is Rejected -> s.compensate(r.reason)          // definite no: reverse FX, void hold
        is Unknown  -> s.advance(INQUIRY)              // timeout or 5xx: NEVER resend blind
    }
}

// inquire(): PAID → Settled; PENDING → retry later with jitter;
// NOT_FOUND → partner.cancel(key): CANCELLED → compensate, ALREADY_PAID → Settled
```

This is Saturday in the mirror: there, Kosh finished after the caller gave up; here, Kosh is the caller.

**5. Outbox to Kafka with Debezium.** The C2 poller is replaced by change data capture. Debezium's outbox event router reads `outbox_event` from each cluster's write-ahead log; by default the topic is `outbox.event.<aggregatetype>` and the key is `aggregateid`. Kosh routes to `ledger.journal.v1`, keyed by `account_id`, so one account's events stay in order on one of 256 partitions. Consumers keep an inbox table of processed event IDs, which is what the event `id` is for.

**6. The ledger, sharded.** **64 logical shards** on **8 PostgreSQL clusters**, each shard a separate database so it can move as a unit. `shard = hash(shard_key) mod 64`, where `shard_key` is `account_id`, or `joint_id` for joint members, so a family's pool and wallets share a shard and stay one local transaction.

Subhash computes the price on the glass: two random accounts share a shard only 1 time in 64, so about 98.4% of transfers become **cross-shard**. They use holds and deterministic IDs, not a distributed transaction:

1. On the source shard: `Hold(payer, amount)`, ID `xfer:{transfer_id}:hold`.
2. On the destination shard: `PostJournal` debit `H-XSHARD-CLEARING`, credit payee, ID `xfer:{transfer_id}:credit`. Each shard's journal balances on its own shard.
3. On the source shard: `PostHold`, which debits the payer and credits `H-XSHARD-CLEARING`.
4. If step 2 fails definitively: `VoidHold`. If its outcome is unknown, retry step 2 with the same ID; the ledger answers `exists` if it already happened.

The clearing account is append-only (Chapter 3's lesson), and `recon-svc` checks every 15 minutes that it nets to zero across all 64 shards.

**7. Fraud features on a stream.** The Flink job `fraud-features` is keyed by `account_id`, with keyed state and checkpoints for exactly-once state on recovery. It computes counts and sums over 1-minute, 10-minute and 24-hour windows, per-device distinct accounts over an hour, and per-beneficiary distinct senders over 24 hours (the mule pattern). `fraud-svc` reads 14 features per score from Redis within 40 ms at p99. Kosh's thresholds (illustrative, in the spirit of Stripe Radar's defaults): 80 or above blocks, 60 to 79 steps up. Every feature carries a watermark; if it is more than 60 seconds old, `fraud-svc` drops to rules-only with **lower** amount limits. Never fail-open for large amounts ([velocity rules](#fin-compliance/h-fraud-velocity-checks-and-risk-scores)).

**8. `recon-svc`.** Jaya's spreadsheet becomes a service: three-way matching (ledger ↔ partner statements ↔ saga state) every 15 minutes, by **count** and **value** per business reference, plus invariants (no pool below its floor, `H-XSHARD-CLEARING` nets to zero). It pages above ₹1 lakh or 50 unmatched items. Jaya saves one last copy, `RECON_FINAL_v7_REALFINAL_ARCHIVED.xlsx`, and holds a two-minute silence that is only partly a joke.

### The architecture after the fix

```mermaid
flowchart LR
  apps["Apps, terminals, partners<br/>via CDN, WAF, partner gateway"] --> gw["api-gateway"]
  gw --> pay["payments-svc<br/>saga-orchestrator"]
  gw --> inb["partner-ae, partner-sg<br/>idempotent on remittance_ref"]
  pay --> fx["fx-svc"]
  pay --> fraud["fraud-svc<br/>p99 40 ms"]
  pay --> led["ledger-svc<br/>joint_pool, holds, cross-shard"]
  inb --> led
  led --> shards[("8 PostgreSQL clusters<br/>64 logical shards")]
  shards --> dbz["Debezium outbox router"]
  dbz --> kafka["Kafka ledger.journal.v1<br/>256 partitions by account_id"]
  kafka --> flink["Flink fraud-features"]
  flink --> redis["Redis feature store"]
  fraud --> redis
  kafka --> recon["recon-svc<br/>three-way, every 15 min"]
  kafka --> notify["notify-svc and analytics"]
```

The inbound path, with a retry that is now harmless:

```mermaid
sequenceDiagram
  participant XH as UAE partner
  participant GW as Partner gateway
  participant AE as partner-ae
  participant LS as ledger-svc
  XH->>GW: POST inbound credit, ref R-AE-7731, msg M1
  GW->>AE: forward
  AE->>AE: insert key ae-01 plus R-AE-7731, state received
  AE-->>XH: 202 Accepted with status URL, 40 ms
  AE->>AE: sanctions screening, 9.6 s
  XH->>GW: status poll or retry, same ref, msg M2
  GW->>AE: forward
  AE-->>XH: 409 in flight, Retry-After 5
  AE->>LS: PostJournal, key inbound.ae-01.2028.R-AE-7731
  LS-->>AE: posted, journal J-9.81e9
  XH->>GW: retry, same ref, msg M3
  AE-->>XH: 200, stored receipt, no new credit
```

And the outbound saga's states, including the inquiry path that replaces blind resends:

```mermaid
stateDiagram-v2
  [*] --> Held: hold INR
  Held --> Quoted: lock FX quote for 10 min
  Quoted --> Posted: post INR debit and FX legs
  Posted --> Sent: pivot, partner payout accepted
  Sent --> Settled: callback or statement line
  Held --> Voided: quote fails or fraud block
  Quoted --> Voided: quote expires
  Posted --> Reversed: partner rejects
  Posted --> Inquiry: outcome unknown
  Inquiry --> Settled: partner says paid
  Inquiry --> Reversed: partner confirms cancelled
  Settled --> [*]
  Voided --> [*]
  Reversed --> [*]
```

**Rehearsal result.** Dhanteras replayed at 1.5× on staging-at-scale, with a partner simulator that times out 5% of calls at 30 seconds and retries with new message IDs: **0 duplicate credits**. Two million concurrent joint-debit pairs: **0 limit breaches**, with a 0.8% retry rate on `joint_pool`. `recon-svc` matched 99.97% of items within 15 minutes. Payment p99 240 ms, inside the 300 ms target.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why can't the partner just not retry?

*Asked by Padma, on the Monday review call.*

**Reasoning and trade-offs:** Kosh controls only its own side of the wire. A `504` tells the partner nothing about whether the credit happened, so a partner that never retries loses real remittances whenever a network blinks. Exactly-once delivery between two companies does not exist; at-least-once delivery plus an idempotent receiver does. And every new corridor brings its own retry habits. The durable fix is on the receiving side: a stable business key, a stored response, `409` in flight, `422` on a mismatch. *When the alternative wins:* "don't retry" never wins for money. "Retry slower, poll status first" is a fine courtesy to ask for, as long as correctness does not depend on it.

### Q2. Why orchestration and not choreography for the saga?

*Asked by Mallika.*

**Reasoning and trade-offs:** In choreography each service reacts to the previous one's events, and no one place knows the whole state. That is elegant for loose reactions and painful when Jaya asks "where is saga 7c1e, and who owns undoing it?" at 2 a.m. Money sagas need one state machine, one table of saga rows with their step keys, one place that compensates and one place to page when a saga sits in `Inquiry` for 30 minutes. The cost is a central component that must be durable: `saga-orchestrator` persists every transition with its outbox event and can restart anywhere. *When the alternative wins:* choreography wins for side effects like notifications and analytics, where nothing needs compensating ([orchestration](#dp-saga/h-pattern-orchestration)).

### Q3. Why compute fraud features on a stream instead of querying the ledger at scoring time?

*Asked by Ketan.*

**Reasoning and trade-offs:** 5,300 scores × 14 features = 74,200 aggregate queries a second against the ledger shards, many of them 24-hour range scans, on the same primaries that commit money. A stream computes each feature once per event and serves it from Redis in under a millisecond. The cost is freshness: a rebalance like Saturday's leaves features stale, so every feature needs a watermark and every score a stale-data rule. *When the alternative wins:* direct queries win at low volume, for deep investigations, and for features that need full history rather than a window.

### Q4. Why 64 logical shards on 8 clusters instead of just 8 shards?

*Asked by Subhash.*

**Reasoning and trade-offs:** With 8 shards, growing to 16 clusters means changing `mod 8` to `mod 16`, which moves about half of all accounts: a re-hash of a 14 TB ledger. With 64 logical shards, growth moves whole shards (about 220 GB each today) to new clusters: a copy and a routing flip. 64 leaves room for 64 clusters. The cost: 64 databases to back up, monitor and migrate. *When the alternative wins:* fewer shards win when growth is flat, the team is small, or the data fits one cluster with room to spare.

## 7 · The cliffhanger

**Thursday, three weeks later. 11:15. The BKC war room, now permanently booked.**

The post-mortem is done and blameless. The partner's CTO sent a gracious note and a new integration guide. Families have their Gold instructions back. Mallika is reviewing the disaster-recovery panel for the quarterly audit:

```plaintext
ledger DR (async replica per cluster, South India)
replay_lag  p50 0.4 s   p99 1.1 s   max 3.4 s (Dhanteras peak)
effective RPO (async): up to 3.4 s
clusters: 8 → 16 (plan, Q3)    sync standby: zone 2, same region
```

She taps the last line with a pen. A synchronous standby in a second zone of the same region, and an asynchronous copy in South India. At the Dhanteras peak, 3.4 seconds is about 14,000 journals that lived in only one region.

Padma walks in with a letter on the regulator's letterhead (role-only, fictional), sets it beside her brass *tijori* paperweight and taps the paperweight twice.

"Three things," she says. "One: the regulator requires **demonstrable RPO zero** for the core ledger. Demonstrable, as in they watch us prove it. Two: Kosh Core has signed six partner banks. Their accounts come onto our ledger over the next nine months. Three: Kosh Card launches forty million debit cards before the national festival sale."

Arvind does the maths aloud. "Over a hundred million accounts. Card authorisations, a whole new traffic shape. And every commit waits for another region." He pauses. "Postgres can do that."

Vimala doesn't look up. "Postgres can do that, *if we tell it the rule*. Which failure domain? Zone or region?"

Padma picks up the paperweight. "Zero. Not 'about zero'."

**→ Next: [Chapter 5 · Three seconds of money](#sc-s5-c5)**

## The maths, step by step

**1. Peak RPS.**
- Balance polls: 645,000 sessions × 0.1 a second = 64,500. App total: 64,500 + 56,500 = 121,000.
- Merchant status polls: 240,000 terminals ÷ 2.5 s = 96,000.
- Reads: 121,000 + 96,000 + 44,000 = 261,000.
- Writes: 4,200 + 2,800 = 7,000. Total: 261,000 + 7,000 = **268,000**.
- Read:write: 261,000 ÷ 7,000 = 37.3, so **37:1**.

**2. Money journals and postings.**
- 1,500 + 1,900 + 380 + 260 + 160 = **4,200** a second.
- Postings: 4,200 × 2.9 = 12,180, so about **12,200** a second.
- Synchronously scored money movements: everything Kosh customers initiate, 1,500 + 380 + 260 + 160 = **2,300**. Incoming collections (1,900) are not scored synchronously.

**3. Peak to average.**
- Dhanteras average: 92M ÷ 86,400 = 1,065 a second. Peak ÷ average: 4,200 ÷ 1,065 = **3.9×**.
- Normal day average: 45M ÷ 86,400 = 521, about 520 a second. Peak ÷ normal average: 4,200 ÷ 520 = **8.1×**.

**4. Bandwidth, Kafka, fraud.**
- API: 268,000 × 1.8 KB = 482 MB/s × 8 = **3.86 Gbit/s**, about 3.9.
- `ledger.journal.v1`: 4,200 × 1.5 KB = **6.3 MB/s**. All topics at replication factor 3: 45 × 3 = 135 MB/s to broker disks.
- Fraud: 5,300 scores × 14 lookups = **74,200** operations a second.

**5. Storage.**
- 28B postings × about 500 bytes with indexes = **14 TB**; ÷ 64 shards ≈ 220 GB each.
- Normal-day growth: 45M × 2.9 = 130.5M postings × 500 B ≈ 65 GB a day, about **2 TB a month**.

**6. The duplicates.**
- Instructions in the window: 96 min × 60 s × 20 a second = **115,200**.
- Timeouts: 2,744. Committed after the timeout: 1,906 ÷ 2,744 = **69%**. Rolled back: 838. Check: 1,906 + 838 = 2,744.
- Credits: originals committed 115,200 − 838 = 114,362; plus 2,744 retries = **117,106**. Duplicates: 117,106 − 115,200 = **1,906**.
- Value: 1,906 × AED 1,212 = AED 2,310,072. × ₹22.87 = ₹5,28,31,347, about **₹5.28 crore**.
- At 13:58 (53 of 96 minutes): 53 ÷ 96 × ₹5.28 crore = **₹2.9 crore**.
- Per ten minutes: ₹5.28 crore ÷ 9.6 = **₹55 lakh**.
- Holds: ₹2.06 crore ÷ ₹5.28 crore = **39%** secured; 61% to collections.

**7. The write skew.**
- Each transaction sees 2,000 + 1,000 + 50,000 = 53,000 ≥ 30,000, so both pass.
- A: 2,000 − 30,000 = −28,000. B: 1,000 − 30,000 = −29,000. Combined: **−57,000**, which is **₹7,000** beyond the −₹50,000 floor.
- All families: 3,317 × ₹4,432 = ₹1,47,00,944, about **₹1.47 crore**. 3,317 ÷ 205,000 pairs = **1.6%**.

**8. Sharding.**
- Per shard: 4,200 ÷ 64 = **65.6** journals a second. Per cluster: 65.6 × 8 = **525**.
- Two random accounts share a shard 1 time in 64 (1.6%), so **98.4%** of transfers are cross-shard.
- Little's law per cluster: 525 journals/s × 6 ms = **3.2** connections busy on average.
- A `joint_pool` row tops out at 1 ÷ 0.0032 s = **312.5** updates a second, far above what one family does.

**9. The cliffhanger.** 4,200 journals/s × 3.4 s = **14,280** journals exposed at the worst lag.

**10. Cost (illustrative).** ₹4.2 crore ÷ 11.6M accounts = about **₹3.62 per account per month**.

## In plain English

A joint family keeps its rice in one big steel drum. Two people cook tonight; each walks in from a different door, peeks in, sees enough for their own pot and scoops it out. Each was right about what they saw. Together they took more than the drum held. The fix is not to peek harder. It is one ladle, kept in the drum, so the second cook waits for the first to hand it over and then sees what is really left. That ladle is `joint_pool`. The remittances are the same story at the front door: the postman rang twice, and Kosh signed twice because it checked the postman's slip number instead of the parcel's tracking number.

Where the analogy breaks: real cooks can see each other; transactions under snapshot isolation cannot see each other's uncommitted work, by design. And a row lock is held for milliseconds, so the "wait" costs about 12 ms, not a family argument.

## Edge cases and exceptions

- **A rule nobody modelled.** `joint_pool` fixes the one cross-row rule the team found. Any other (a merchant's daily refund limit) has the same hole until it gets a row or runs SERIALIZABLE.
- **Partners without a stable reference.** Derive a key from content (sender, beneficiary, amount, value date) within a short window, and send near-duplicates to manual review, because an honest identical remittance is possible.
- **References reused over time.** The key includes `ref_year`; a partner that recycles monthly needs a tighter scope, and retention must outlast any partner's retry horizon.
- **Cross-shard transfers that stall.** A hold whose credit never completes ties up the payer's money, so holds expire and `recon-svc` alerts on old ones.
- **Stream lag during an attack.** Lower rules-only limits protect large amounts, but a patient fraudster can stay under them. It is a seatbelt, not a replacement.
- **SERIALIZABLE retries that never succeed.** After three aborts an admin flow must fail loudly, not loop.
- **`202 Accepted` credits** can show "arriving" money that later fails screening; UI copy and support scripts matter as much as code.

## How to use this in an interview

"Design a wallet with joint accounts" or "integrate a partner bank" sets exactly this trap.

**Things to say:**
1. "Which rules span more than one row? Each gets a row every writer updates, or runs at SERIALIZABLE with retries."
2. "Snapshot isolation stops lost updates, not write skew. I'll name the anomaly my isolation level allows."
3. "Idempotency keys on the business reference plus a request hash: `409` in flight, `422` on a mismatch."
4. "Across a company boundary, an unknown outcome means a status inquiry, never a blind resend."
5. "Reconciliation counts items per business reference, because duplicates don't change sums."

| Red flag | Strong answer |
|---|---|
| "We use Repeatable Read, so we're safe." | "RR stops same-row lost updates. This rule reads two wallets and writes one, so it's write skew: I'll add a pool row or use SERIALIZABLE." |
| "We de-dupe on the request ID." | "Whose ID? The partner's transport ID changes on retry. I key on their business reference, scoped by partner and year." |
| "The saga retries until it works." | "Retries are safe only before the pivot or with the partner's idempotency. After a timeout at the pivot, I ask for status and compensate only on a definite answer." |

**Bar-raiser follow-up.** *"Your joint pool row is now a hot spot for a family of six who all pay at once at a festival. And what about a corporate account with 5,000 employee cards sharing one limit?"*

**Answer.** For six people the pool row is fine: 312.5 updates a second per row is far above what a family can do. For 5,000 cards it is a genuine hot row. Split the limit into sub-pools (say 16 sixteenths), route each card by hash, and run a rebalancer that moves headroom between them, like Chapter 3's split prefund account. The trade-off: a card can be declined while a sibling sub-pool has headroom, so the decline path may borrow from a sibling under a lock.

## Mini-challenges

> **Mini-challenge:** A joint account has wallets of ₹2,000 and ₹1,000 and a shared overdraft limit of ₹50,000. Both members fire a ₹30,000 debit in the same millisecond under REPEATABLE READ, and each debit writes only the payer's wallet. What is the final combined balance, and how far beyond the limit is the family? Then: with `joint_pool`, what happens to the second debit?

<details><summary>Answer</summary>

Each transaction reads the same snapshot: 2,000 + 1,000 + 50,000 = 53,000 ≥ 30,000, so each passes. A becomes 2,000 − 30,000 = −28,000 and B becomes 1,000 − 30,000 = −29,000. Different rows, so snapshot isolation sees no conflict. Combined: −57,000, which is ₹7,000 beyond the −50,000 floor. With `joint_pool`, both debits update one row that starts at ₹3,000. The first commits and leaves −27,000. The second gets "could not serialize access due to concurrent update" and retries. Now it sees −27,000; another −30,000 would make −57,000, below the floor, so the CHECK rejects it and the member sees "insufficient funds".

</details>

> **Mini-challenge:** On Saturday the gateway returned 2,744 `504`s, and 69% of those requests had already committed before the partner retried with a new message ID. How many remittances were credited twice? At AED 1,212 average and ₹22.87 per AED, what did it cost, and how much was secured if holds caught 39%?

<details><summary>Answer</summary>

Duplicates: 2,744 × 0.69 = 1,893; the exact log count is 1,906 (69.5%). Each committed-then-retried request produced one extra credit, because the retry was itself a new, successful credit. The other 838 had rolled back, so their retry was the first credit, not a second. Value: 1,906 × AED 1,212 = AED 2,310,072; × 22.87 = ₹5,28,31,347, about ₹5.28 crore. Holds secured 39%: 0.39 × ₹5.28 crore ≈ ₹2.06 crore. The other ₹3.22 crore had been withdrawn and went to collections. A totals-only recon shows the gap but not the references; only matching by `remittance_ref` lists them.

</details>

> **Mini-challenge:** `fraud-svc` scores 5,300 events a second, reading 14 features each from Redis. How many feature-store operations a second is that? If each feature were instead an aggregate SQL query against the ledger, spread evenly over 8 clusters, how many would each cluster serve, against its 525 money journals a second?

<details><summary>Answer</summary>

Feature-store operations: 5,300 × 14 = 74,200 a second. Redis serves these as key lookups in well under a millisecond, and pipelining turns a score's 14 reads into one round trip. Against the ledger: 74,200 ÷ 8 = 9,275 aggregate queries a second per cluster, against only 525 money journals a second per cluster (4,200 ÷ 8). Fraud reads would be about 17.7 times the write rate, many of them 24-hour range scans touching hundreds of posting rows, on the same primaries that must commit money within 300 ms at p99. A stream turns those 9,275 scans into zero, at the cost of watermarks and a stale-data rule.

</details>

## Check your understanding

1. **What does PostgreSQL's REPEATABLE READ guarantee about two transactions that update the same row?**

<details><summary>Answer</summary>

Each transaction sees a snapshot taken at its first statement. If one commits an update to a row the other then tries to update, the second fails with "could not serialize access due to concurrent update" and must retry. So same-row lost updates cannot happen. Write skew, where transactions read shared rows and write different ones, still can.

</details>

2. **What are the two identifiers on a Kosh inbound remittance, and which one is the idempotency key?**

<details><summary>Answer</summary>

`X-Message-Id` is a transport identifier, unique per HTTP message, so a retry gets a new one. `remittance_ref` is the business reference on the sender's receipt, stable across retries. The idempotency key is `(partner_id, ref_year, remittance_ref)` plus a request hash; the transport ID is kept for tracing.

</details>

3. **What happens if the Debezium outbox router delivers the same journal event twice to `notify-svc`?**

<details><summary>Answer</summary>

Nothing visible, if the consumer is built as designed. Delivery is at-least-once, so duplicates are expected after a connector restart. Each consumer keeps an inbox table of processed event IDs, which is what Debezium's event `id` is for. The second copy finds its ID in the inbox and is skipped: one SMS, not two.

</details>

4. **What happens if the partner payout call in the outbound saga times out and the orchestrator simply resends it with a new key?**

<details><summary>Answer</summary>

It risks paying twice. The first call may have succeeded after Kosh stopped waiting, so a new key looks like a new payment. That is Saturday's bug with Kosh in the partner's shoes. Persist `{saga_id}:payout` before the first attempt, move to `Inquiry` on an unknown outcome, ask for status or cancel by that key, and compensate only on a definite "not paid".

</details>

5. **A merchant account must never refund more than ₹2 lakh a day across all its stores. Would you add a counter row or run the refund flow at SERIALIZABLE? Why?**

<details><summary>Answer</summary>

A counter row if refunds are frequent: `merchant_refund_day(merchant_id, day, refunded_paise)` with a CHECK of at most ₹2 lakh, updated by every refund in the same transaction. That makes the rule a cheap same-row conflict. SERIALIZABLE also works but adds predicate-lock overhead and retries to every refund; it is simpler only if refunds are rare and the rules keep changing.

</details>

6. **For a payment network with 3 corridors and 2 partners per corridor, would you build the cross-border flow as choreography or orchestration? Why?**

<details><summary>Answer</summary>

Orchestration. Money flows need one place holding saga state, step keys and compensation logic, and one place to answer "where is this payment?" during an incident. With six partner adapters, choreography scatters that state and hides stuck payments. Use choreography for side effects around the saga, such as notifications, where nothing needs compensating.

</details>

7. **The ledger takes 4,200 journals a second, spread evenly over 64 shards on 8 clusters. How many journals a second does each shard and each cluster take?**

<details><summary>Answer</summary>

Per shard: 4,200 ÷ 64 = 65.6 journals a second. Per cluster (8 shards): 65.6 × 8 = 525, or about 1,520 postings a second at 2.9 per journal. Real shards vary with big merchants and partner accounts, so plan headroom from the busiest shard, not the average.

</details>

8. **Remittances arrive at 20 a second for 96 minutes. What fraction of instructions was duplicated if 1,906 were credited twice?**

<details><summary>Answer</summary>

Instructions: 20 × 96 × 60 = 115,200. Duplicated: 1,906 ÷ 115,200 = 1.65%. That small share is why dashboards looked healthy: the ratio alert fired at 1.016 against a 1.005 threshold. At an average of ₹27,718 each, 1.65% of the corridor was still ₹5.28 crore.

</details>

## Key takeaways

- **Name the anomaly your isolation level allows.** REPEATABLE READ stops lost updates on a row, not write skew across rows.
- **Give every cross-row rule a row**, like `joint_pool`, or run it at SERIALIZABLE with bounded retries.
- **Partners retry, as documented.** Be idempotent on their business reference, never a transport ID.
- **Unknown outcome means ask, never resend.**
- **Shard by account, co-locate what must be atomic**, with more logical shards than clusters.
- **Reconcile by count per business reference**; duplicates don't change sums.

## What next?

- **Next:** [Chapter 5 · Three seconds of money](#sc-s5-c5)
- **Deep dive:** [Isolation levels are not consistency models](#sd-consistency/h-isolation-levels-are-not-consistency-models) · [Debezium outbox variant](#messaging-outbox/h-7-variant-b-debezium-azure-sql-cdc-and-event-hubs) · [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) · [Per-card ordering caps fraud stream parallelism](#perf-m06/h-q261-per-card-ordering-caps-fraud-stream-parallelism)
- **Challenge the team:**
  - Your ledger runs at READ COMMITTED with `FOR UPDATE` on the payer row. List three rules in your own product that read more than one row and write one. Which of them has a row?
  - If a partner's API offers no status inquiry at all, how do you design the pivot step so that a timeout never pays twice and never strands a customer's money?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [The series map](#sc-story)

## Sources

- PostgreSQL, Transaction Isolation: https://www.postgresql.org/docs/current/transaction-iso.html
- PostgreSQL wiki, Serializable Snapshot Isolation: https://wiki.postgresql.org/wiki/SSI
- Jepsen, Snapshot Isolation: https://jepsen.io/consistency/models/snapshot-isolation
- Ports and Grittner, Serializable Snapshot Isolation in PostgreSQL: https://arxiv.org/abs/1208.4179
- IETF draft, The Idempotency-Key HTTP Header Field: https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/
- Debezium, Outbox Event Router: https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html
- microservices.io, Pattern: Saga: https://microservices.io/patterns/data/saga.html
- Microsoft, Compensating Transaction pattern: https://learn.microsoft.com/en-us/azure/architecture/patterns/compensating-transaction
- Apache Flink, Stateful Stream Processing: https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/stateful-stream-processing/
- Stripe, Radar risk evaluation: https://docs.stripe.com/radar/risk-evaluation
- ACIDRain, summarised by The Morning Paper: https://blog.acolyer.org/2017/08/07/acidrain-concurrency-related-attacks-on-database-backed-web-applications/
