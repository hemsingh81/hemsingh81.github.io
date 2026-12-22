---
title: Kosh · Ch 4 · Two wallets, one limit
track: The Scale Chronicles
date: 2026-12-15
summary: On a busy festival Saturday, with 11.6M accounts, Kosh pays 1,906 money transfers from the Gulf twice, because it checks for repeats using the wrong ID. It also lets 3,317 joint accounts spend past their shared overdraft limit, because a database setting (REPEATABLE READ) cannot see this kind of clash (write skew).
---

On a big festival Saturday, Kosh faces two money problems at once. This chapter shows how repeated requests and shared limits can go wrong.

## Learning objectives

After reading this page, you'll be able to:

- Explain write skew and two ways to stop it.
- Detect repeats using a business reference.
- Run a payment to another country as a saga.
- Say why many small logical shards are useful.
- Check records one by one, not only by totals.

## In short

Here's the whole chapter in brief. A **saga** is a chain of steps where each step has an undo.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Kosh is a banking system that has grown to 11.6 million accounts. Most requests only read data: 261,000 a second. The hard part is the much smaller stream of money writes: 4,200 journals (money records) a second.

On Dhanteras Saturday (a big shopping festival), two old decisions cause problems at the same time.

**Problem 1: money paid twice.**

- A UAE partner gets a timeout (no reply in time). It sends the same money transfer again with a new message ID. Its contract says to do this.
- Kosh checks for repeats using that message ID, so it does not notice the repeat.
- Kosh pays 1,906 remittances (money sent home from abroad) twice: ₹5.28 crore.

**Problem 2: joint accounts spend too much.**

- A joint account has two wallets and one shared limit. Kosh checks "both wallets plus the shared limit", then takes money only from the payer's wallet.
- Under REPEATABLE READ (a database isolation level), two gold purchases can run at the same moment. Each one sees enough money. Each one changes a different row. Both are saved.
- This is called write skew. 3,317 families end up ₹1.47 crore past their limit.

**The fix:**

- Both members now change the same single row (`joint_pool`).
- Money coming in is checked using the partner's business reference (the number on the receipt).
- Payments to other countries run as sagas (a chain of steps, each with an undo), and are safe to repeat.
- The ledger (the book of all money records) is split into 64 parts.
- Fraud data is updated all the time from a live stream of events.
- Jaya's spreadsheet becomes a service called `recon-svc`.

| Scale card | Value |
|---|---|
| Accounts | 11.6M, including 2.1M joint accounts (4.2M member wallets) |
| Peak RPS | 268,000: 261,000 reads, 4,200 money journals, 2,800 non-money writes |
| Data | Ledger 14 TB (9.8B journals, 28B postings) |
| Latency target | Payment p50 80 ms, p95 160 ms, p99 300 ms |
| Monthly cost | ₹4.2 crore (about $500,000) (illustrative) |

> **Related tracks:** [Isolation levels and the anomalies they allow](#db-concurrency/h-isolation-levels-and-the-anomalies-they-allow) · [Saga transaction types and isolation countermeasures](#dp-saga/h-pattern-transaction-types-and-isolation-countermeasures) · [The rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys) · [Reconciliation: proving the money actually moved](#fin-payments/h-reconciliation-proving-the-money-actually-moved)

## Words you need

| Word | Simple meaning |
|---|---|
| Ledger | The book of all money records |
| Journal | One money event, written as matching plus and minus lines (postings) |
| Transaction | A group of database steps that all succeed or all fail |
| Commit | Save a transaction permanently |
| Isolation level | How much running transactions are hidden from each other |
| Snapshot | A frozen picture of the data, as it was when the transaction started |
| Write skew | Two transactions read the same data, then change different rows, and break a rule |
| Lost update | One change silently overwrites another change |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| Remittance | Money sent home from another country |
| Saga | A chain of steps. If one fails, earlier steps are undone. |
| Pivot | The step after which you cannot undo |
| Shard | One part of the data, when the data is split across databases |
| Reconciliation (recon) | Comparing two or more records to check that they match |
| p99 | 99 out of 100 requests are faster than this time |

## Previously on Kosh

Here's a short recap of the fee problem.

In [Chapter 3](#sc-s5-c3), on salary day, one ₹2 fee stopped the company.

- Every payout locked the fee-income row `900001`. P-0042's payroll locked employer row `700042`.
- One row can take only 312.5 transactions a second. Demand was over 1,600.
- All 2,000 connections were used up in about 1.2 seconds.

Vimala fixed it:

- Kosh's own accounts now only add new lines and never update one shared row.
- Salaries are processed in groups (batches).
- She added PgBouncer (a tool that shares database connections).
- She split the single large app, so only `ledger-svc` writes to the ledger.

One warning on a test (beta) dashboard was marked as seen and then forgotten. Three joint accounts were ₹1,240 below their shared overdraft floor (the lowest balance allowed). Its status said "rounding?".

Then Padma announced two new products:

- **Kosh Global:** money coming in from the UAE and Singapore.
- **Kosh Together:** joint family accounts with one shared ₹50,000 overdraft (permission to go below zero).

The target was 10 million accounts in twelve months. They reached it in thirteen.

## 1 · The scene and the scale numbers

It's a festival morning and a countdown is on screen. Note the size Kosh has reached.

**Dhanteras Saturday, Year 3, month 2. 09:58:40. The Kosh floor in BKC, Mumbai.**

A countdown is on the big screen because the marketing team asked for it: **KOSH GOLD · 00:01:20**.

- 820,000 customers have a standing instruction (a payment set to run by itself) to buy a tiny amount of digital gold.
- It runs at exactly 10:00:00, on the luckiest shopping morning of the year.
- 410,000 of them are members of joint family accounts.
- The app's "Gift gold together" button makes one instruction for each member. So 205,000 pairs of payments will start in the same second.

Mallika Deshpande is now the SRE lead (she leads the team that keeps the system running). Out of habit, she keeps a timer in the corner of the screen. Behind her is a wall of strange alerts with names nobody can explain. She removes one in each chapter. Today's target, circled in red, is `ISO_ROUND_DRIFT`.

Subhash Mishra has his Why Book (his notebook of open questions) open at page 160. The "rounding?" note on page 95 is still open. Under it he wrote: *"RR = no lost updates. Arvind says. Check?"* (RR means REPEATABLE READ.)

Arvind Kamath leans back. "Relax. Every gold buy is one journal. It's one UPDATE."

Jaya Pandit does not look up. She pushes a steel jar across the desk. A label in her neat accountant's writing says: **₹100 · "It's one UPDATE"**. It is a fine for saying that sentence. Arvind looks at it, then puts in a note. Everyone in the room claps.

A second screen shows the Dubai team. This is Diwali week, the busiest time for money sent from the Gulf. UAE remittances will come in at about 20 a second all afternoon.

There is a new client logo on the wall: Tvara Exchange. This trading company has just moved its settlement accounts (accounts used to pay for trades) to Kosh Core.

Padma Chatterjee will be at home later for the family *puja* (prayer ceremony). Her last message in `#leadership` says: *"Whose money is it, and where is it right now? I want that answer to be boring today."* In other words, she wants no surprises.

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

97% of the requests only read data. Caches and replicas (copies of the database) could answer all of them.

**The hard part is the 4,200 money journals a second.** Each one must:

- be balanced;
- be saved safely;
- be applied exactly once;
- stay correct when many run at the same time.

Today, systems outside Kosh start some of these writes:

- a partner's retry code in Dubai;
- a scheduler (timer program) that starts both family members' payments at the same moment.

The business goal: if Dhanteras goes well, Kosh Gold, Kosh Together and Kosh Global will be the big success of the quarter.

## 2 · The architecture before it breaks

Kosh now has separate services. This shows the design before the rush.

Kosh now has separate services. But the ledger is still **one** PostgreSQL cluster (database server group). It has 96 vCPU (processor cores), and it reached 78% CPU at last Diwali's busiest time.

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

**Busy path A: money coming in from the UAE.**

1. The exchange house (money transfer company) sends `POST /inbound/credit`. It has two IDs:
   - a header `X-Message-Id`: a transport ID. Every new message gets a new one.
   - a body field `remittance_ref`: the business reference, printed on the sender's receipt.
2. The partner gateway passes the request on, with a 10-second timeout (time limit). If the handler takes longer, the partner gets `504` (a timeout error). But the handler keeps running. Nobody stops it.
3. `partner-ae` looks for repeats in a table that uses `X-Message-Id`. Then it calls sanctions screening (a check against banned people) and **waits** for the answer. Normally 99 in 100 checks take under 0.8 s.
4. It calls `ledger-svc.PostJournal`: take money from `H-PARTNER-PREFUND-AE` (the partner's money paid in advance) and give it to the receiver. The idempotency key (the key that stops repeats) is the `X-Message-Id`.
5. The partner's documented rule after a `504`: wait 15 seconds, then try again **with a new `X-Message-Id`**.

**Busy path B: a payment by a joint account member.**

1. A member pays amount X, or a standing instruction starts. `ledger-svc` opens a REPEATABLE READ transaction.
2. It reads both members' wallets and the shared limit.
3. If `wallet_A + wallet_B + limit ≥ X`, it takes money from **only the payer's wallet**. It uses an optimistic version check on that row (save only if nobody changed the row since it was read).
4. The CHECK rule from Chapter 2 works on one row at a time: `posted_paise - held_paise >= floor_paise`. Each member's floor is −₹50,000, because either member may use the whole shared limit.

Here is the joint payment code in `ledger-svc`, after Arvind changed the isolation level:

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

The code is clean and tested. It is also wrong, and no unit test (a test of one small piece of code) can show it.

## 3 · The mistake and the war room

Two decisions that made sense cause two separate problems today.

### The mistake

There are two mistakes. Both decisions made sense at the time.

**The first mistake: the isolation level promised less than people thought.**

- A month before Diwali, Arvind changed `ledger-svc`. Before, it used READ COMMITTED with `SELECT … FOR UPDATE` (lock the row while reading it).
- After, it used REPEATABLE READ with optimistic version checks. The goal was less waiting for locks.
- He was partly right. In PostgreSQL, another transaction may save a change to a row that this transaction then tries to change. REPEATABLE READ then fails with `could not serialize access due to concurrent update`. So two changes to the **same row** can never silently overwrite each other (no lost updates).
- But the joint rule reads two wallets and writes only one.
- Jepsen (a group that tests databases) describes write skew as transactions that "read overlapping state, modify disjoint sets of objects, then commit". This means they read the same data, change different rows, and both save.
- Snapshot isolation (each transaction sees a frozen picture of the data) allows this.
- The PostgreSQL wiki's page on SSI (a stricter method) even has a banking example: an "overdraft protection" case with two accounts and one shared limit.

At the end of Chapter 3, three accounts were already below the limit. That was the same bug under READ COMMITTED. **REPEATABLE READ did not cause the bug. It did not fix it, but everyone believed it had.**

The CHECK rule on each row could not help. Each member's floor was −₹50,000, so −₹28,000 and −₹29,000 were both allowed rows. The rule was for the whole family, and no row stored it. So the system allowed it.

**The second mistake: checking for repeats with the wrong ID.**

- The partner's guide said `X-Message-Id` is unique for each message. That is true.
- Nobody asked: is a retry a new message? For the partner, it is.
- The business event carries `remittance_ref`. It stays the same on every retry.
- On a normal day this did not matter. Screening answered in under a second, so nothing timed out.

### Live incident timeline

| Time | Event |
|---|---|
| 10:00:00 | Gold instructions start: 820,000 payments by 10:05:30 (about 2,485 a second). This includes 205,000 joint pairs, both halves in the same second. All dashboards are green |
| 12:40:00 | The slowest sanctions checks (p99) grow from 0.8 s to 9.6 s. Diwali money transfers reach their peak, and the queues for close name matching grow |
| 13:05:00 | The gateway returns `504` on `/inbound/credit` for 2.1% of requests, and the number is rising. The partner starts retrying after 15 s with new message IDs |
| 13:22:04 | Alert: `inbound credits/min vs partner instructed/min ratio 1.016 (threshold 1.005)` |
| 13:40:00 | Support ticket: "My brother got my money twice." Receivers are moving the money to their banks at once |
| 13:58:00 | Jaya reports from the test version of `recon-svc` (same-day recon v0): "UAE partner prefund draw exceeds instructions by ₹2.9 crore". This means Kosh took more from the partner's advance money than the partner asked it to pay |
| 14:05:00 | Mallika declares SEV-1 (the most serious level of incident). She starts her timer |
| 14:12:00 | Ketan: "Fraud features are 1.4M messages behind. Screening was blind." Fraud features are the facts used to spot fraud |
| 14:30:00 | Padma joins from home, during the *puja*: "Is the money leaving faster than we're finding it?" Mallika: "Yes, at about ₹55 lakh every ten minutes." |
| 14:41:00 | The team pauses the UAE partner's inbound API. The partner holds its requests in a queue on its side |
| 14:55:00 | Hotfix (urgent fix): check for repeats using `(partner_id, remittance_ref)` |
| 15:10:00 | Holds (freezes) are placed on repeat payments not yet spent: ₹2.06 crore saved |
| 16:20:00 | Vimala: "Two correct systems, ₹5 crore." Subhash writes it in the Why Book |
| 18:30:00 | Credit-risk end-of-day report: **3,317 joint accounts beyond the shared limit, ₹1.47 crore** |
| Mon 10:00:00 | The joint account hotfix goes live. Gold standing instructions for joint accounts are paused |

### The war room

```plaintext
#inc-4471-inbound-dupes  (created 14:05 by mallika.d)

[PagerDuty] TRIGGERED  KOSH-INC-4471  P1
service : partner-ae / inbound-credits
alert   : inbound credits/min vs partner instructed/min = 1.016 (threshold 1.005)
first   : 13:22:04 IST    acked: 13:24:40 by mallika.d    escalated: SEV-1 at 14:05

mallika.d   14:05  SEV-1. The clock is running. What do we know, what do we think,
                   what do we do?
                   KNOW: UAE credits are more than the partner asked for.
                   +₹2.9 crore at 13:58.
jaya.p      14:06  It is growing. I matched by remittance_ref: hundreds of refs have
                   two journals.
ketan.s     14:07  The same receivers got money twice and took it out in minutes.
                   That looks like mule accounts (accounts used to move stolen money).
                   I want the UAE route closed.
subhash.m   14:09  I checked one ref, R-AE-7731. It has two X-Message-Ids, 15.2 s apart.
                   Same sender, same amount, same receiver. Two journals.
arvind.k    14:09  We remove repeats by X-Message-Id. That is their unique ID.
                   It is their bug.
vimala.r    14:10  Their guide, section 6, says: "on 504, retry after 15 s with a new
                   X-Message-Id". So it is documented. Does our handler finish
                   AFTER the 504?
mallika.d   14:11  Gateway timeout is 10 s. Sanctions p99 is 9.6 s. So yes.
ketan.s     14:12  Also, fraud features are 1.4M messages behind on Kafka. Screening
                   was blind all afternoon. That is how this got through.
mallika.d   14:13  THINK: partner retry + we check repeats with the wrong key + slow
                   sanctions checks.
                   Subhash, check Ketan's delay. Prove it or rule it out.
padma.c     14:30  Joining from home, with the prayer plate in one hand. Is the money
                   leaving faster than we're finding it?
mallika.d   14:30  Yes. About ₹55 lakh every ten minutes. I suggest we pause the UAE
                   inbound API now. The partner queues on their side. Nothing is lost.
padma.c     14:31  Then pause it. And call their CTO yourself, Arvind. Politely.
arvind.k    14:33  Calling.
mallika.d   14:41  DO: UAE inbound is paused. The partner confirms they are queueing.
subhash.m   14:48  The delay is real. It started with a rebalance (consumers sharing out
                   work again) at 11:52. BUT both copies of every repeat were screened.
                   Screening does not remove repeats.
ketan.s     14:50  Fine. I was wrong about the cause. The money still left. Freeze the
                   accounts that took it out.
vimala.r    14:55  Hotfix is live: idempotency on (partner_id, remittance_ref), plus a
                   check for repeats over the last 7 days.
mallika.d   15:10  Holds placed on repeat money not yet spent: ₹2.06 crore saved.
vimala.r    16:20  For the post-mortem (incident review). The partner retried exactly
                   as documented. We checked repeats exactly as documented.
                   Two correct systems, ₹5 crore.
subhash.m   16:21  I am writing that down. Page 163.
mallika.d   16:22  I am removing ISO_ROUND_DRIFT from the wall. It is the FX (currency
                   exchange) rounding monitor, showing ₹41.37. It is the only thing
                   today that is really as small as it looks.
```

At 18:30 the credit risk report arrives in the same channel. The second incident of the day starts with no alert at all:

```plaintext
[credit-risk-eod 18:30]  joint accounts below shared overdraft floor
accounts: 3,317    excess beyond limit: ₹1,47,01,000    first seen: 10:00:00
oldest similar finding: 3 accounts, ₹1,240, ack'd "rounding?" (Kosh Together beta)
```

Mallika types: *"Second SEV. Nobody change joint accounts by hand. Vimala, Subhash: war room, now."*

## 4 · Live debugging

The team puts both problems side by side and checks them one at a time.

Mallika puts both problems on the glass wall: repeat payments on the left, joint accounts on the right. Vimala's T-account (a two-column money sketch) is in the middle.

### Step 1 · Reconcile by business reference, not by total

Jaya matches the partner's instructions to the credits using `remittance_ref`. A repeat payment is first a problem of *how many*, and only then a problem of *how much*.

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

115,200 instructions is exactly 96 minutes × 60 seconds × 20 a second. 117,106 − 115,200 = 1,906. No reference was paid three times. This already suggests there was one retry for each failure.

### Step 2 · Count the gateway timeouts and ask which ones committed

```bash
$ kosh-logs gateway --route /inbound/credit --since 13:05 --until 14:41 --status 504 | wc -l
2744
$ kosh-logs gateway --route /inbound/credit --status 504 --join ledger.journal_by_idem \
    --since 13:05 --until 14:41 | awk '{print $NF}' | sort | uniq -c
   1906 committed_after_504
    838 rolled_back_server_deadline
```

There were 2,744 timeouts. In 1,906 of them (69%), the payment had already been saved when the partner retried. The other 838 reached the handler's own 20-second limit and were rolled back (cancelled). So for those, the retry was the only credit.

- Original requests that were saved: 115,200 − 838 = 114,362.
- Add the 2,744 retries: 117,106 credits.

The numbers match to the rupee. That is very frustrating, because everything adds up and it is still wrong.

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

Two transport IDs, one business reference, two journals. Every part of the system did what it was told.

### Red herring: Kafka lag on `fraud-features`

Ketan's idea needs a real test. A fraud check that cannot see new data is serious. Subhash looks at the Kafka consumer group (the programs that read the messages together):

```bash
$ kafka-consumer-groups --bootstrap-server kafka:9092 --describe --group fraud-features
GROUP           TOPIC              PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG
fraud-features  ledger.journal.v1  0          88120341        88125870        5529
fraud-features  ledger.journal.v1  1          87990112        87995401        5289
…               (256 partitions)
TOTAL LAG                                                                     1,402,880
last rebalance: 11:52:07 (broker kafka-5 restart), consumers rejoined 11:58:40
```

The delay (lag) is real: 1.4 million messages, since a rebalance at 11:52. But it does not explain the repeat payments:

- Sanctions screening runs while the request waits. It does not use any stream data. Both copies of every repeat were screened and both passed, because both were copies of a real, legal remittance.
- `fraud-svc` checks money going *out*. The repeats were money coming *in*. Old data let 52 of the later withdrawals skip an extra identity check (step-up) they should have had. That changed how fast the money left, not why it arrived.
- Screening does not remove repeats. Two honest remittances that look the same must both pass.

So the delay is not the cause, but it made things worse. Ketan himself writes "Wrong about the cause, right about the consequence (again)" on the glass wall.

### Red herring: the FX rounding residue

At 15:40 the `ISO_ROUND_DRIFT` alert fires on the wall of strange alerts. It shows ₹41.37 left over across all country routes. For ten minutes it looks like the clue that explains everything. It is not.

- Each currency exchange rounds the rupee side to the nearest paisa (using "half-even" rounding).
- The small leftovers are recorded every day in an FX rounding account. The method is in [the ledger track](#fin-ledger).

It has nothing to do with today, and now it is explained.

### Step 4 · Find every joint account over its limit

Subhash writes the invariant (a rule that must always be true) as a query. Vimala's rule: if you cannot write it as SQL, you do not know the rule.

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

All of them show the same pattern: two members' payments ran at overlapping times. The middle (median) overlap was 6 ms. 3,317 is 1.6% of the 205,000 pairs. The other pairs had enough money for both payments, or did not overlap. Vimala draws the worst case on the glass wall:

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

Under REPEATABLE READ, both save. Under SERIALIZABLE (the strictest level), PostgreSQL uses predicate locks (notes of what each transaction read). It sees that the two depend on each other in a circle. It stops one of them with error code (SQLSTATE) `40001`.

> **Wait, why this?** *"Postgres REPEATABLE READ is snapshot isolation. People say snapshot isolation is strong. Why did it not stop this?"* — Subhash
>
> **Reasoning and trade-offs:**
>
> - Snapshot isolation gives every transaction a consistent picture of the past. It refuses two changes at the same time to the **same** row. That stops lost updates.
> - In write skew, each transaction writes a **different** row. So there is no write clash to refuse. Jepsen says snapshot isolation "is strictly weaker than serializability" (that is, weaker than acting as if transactions ran one at a time).
>
> You have two honest fixes:
>
> - **SERIALIZABLE** (PostgreSQL calls it Serializable Snapshot Isolation). It tracks who read and wrote what, and stops one of a risky pair. It works everywhere, but costs retries and extra record keeping.
> - **A design where both transactions must write one shared row.** It is cheap and clear, but you must find every rule like this yourself.
>
> *When the alternative wins:* plain snapshot isolation is fine, and faster, when every rule fits inside one row. Examples: one wallet's floor, or one order's state.

### The root cause

There were two separate causes on the same Saturday.

**Repeat payments coming in.**

- Kosh checked for repeats using the partner's transport ID.
- Kosh waited for screening, which took longer than the gateway's 10-second time limit.
- The handler kept running and saved the payment.
- The partner, as documented, tried again with a new transport ID.
- 69% of timed-out requests had already been saved, so 1,906 remittances were paid twice.

**Joint account write skew.** The family rule was checked by reading two rows, but only one row was written. Under snapshot isolation, both members' payments at the same moment passed and saved. CHECK rules on single rows could not see a rule about the whole family.

| Cause | Count | Amount |
|---|---|---|
| Repeat payments coming in (checking by transport ID + gateway `504` + partner retry) | 1,906 remittances | ₹5.28 crore (AED 2,310,072 at ₹22.87; average AED 1,212) |
| Joint account write skew (snapshot isolation + one row per member) | 3,317 accounts | ₹1.47 crore past limits (money at risk, not a mismatch in the books) |
| FX rounding residue | — | ₹41.37 (unrelated, explained) |

These are two different kinds of loss.

- ₹5.28 crore is money no partner paid for. It is a hole in the books.
- ₹1.47 crore is credit (lending) Kosh never meant to give. It is money at risk. Jaya's recon could never see it, because every journal was balanced.

## 5 · The two-phase fix

Phase A limits the harm. Phase B changes how shared limits and repeats are handled.

> [!IMPORTANT]
> Partners will retry. Spot repeats with the business reference, never with a message ID.

### Phase A · Stop the bleeding

| Time | Action | Side effect, or problem it leaves for later |
|---|---|---|
| Sat 14:41 | Pause the UAE partner's inbound API. The partner queues requests | Diwali money transfers are delayed about 2 hours |
| Sat 14:55 | Stop repeats using `(partner_id, remittance_ref)` in a new table. A check of the last 7 days finds no other repeats | References must be truly unique. One Singapore partner uses them again each year, so the key also gets the year |
| Sat 15:10 | Freeze repeat money that is not yet spent | ₹2.06 crore saved (39%). The other 61% goes to the debt collection team |
| Sat 15:30 | Inbound now replies `202 Accepted` (received, still working) with a status link. Screening runs before the money is *released*, not before the reply | Money shows as "pending" for a few seconds. The app and support staff must explain this |
| Mon 10:00 | A joint member's payment first updates the version of the shared joint parent row | The slowest joint payments (p99) take about 12 ms more |
| Mon 10:30 | Gold standing instructions for joint accounts are paused | The product team is unhappy |

The first try at the 14:55 hotfix failed. A unique index (a rule that blocks repeat values) on `inbound_credit` could not be built, because the 1,906 repeats already broke it. So the team made a new table instead. It is written in the same transaction as the credit:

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

If two copies arrive at once, the unique index makes the second insert wait or conflict (check the INSERT docs). Either way, only one credit is saved.

Monday's hotfix for joint accounts is one line, added before the old check: `UPDATE joint_account SET version = version + 1 WHERE joint_id = $1`.

`SELECT … FOR UPDATE` would not work at REPEATABLE READ. PostgreSQL raises an error only if the first transaction *changed* the row, not just locked it. So the second payment would still read its old snapshot. With the update, the second payment gets `could not serialize access due to concurrent update` and tries again.

"It's one UPDATE," Arvind says. Jaya pushes the fine jar towards him.

### Phase B · The permanent fix

Vimala writes the design goals on the glass wall, under the T-account:

1. **Every rule that covers more than one row gets its own row.** Or it runs as SERIALIZABLE, with retries.
2. **Every partner request is safe to repeat, using its business reference.** It also stores a hash (short fingerprint) of the request.
3. **Never resend blindly to another company.** If you do not know the result, ask for the status.
4. **The ledger can grow without moving data by a new formula**, and each family stays on one shard.
5. **Fraud data is at most a few seconds old.** If it fails, large amounts are blocked or limited, never just allowed.
6. **Reconciliation proves the money moved**, every 15 minutes, by number of items and by amount.

**1. Materialise the conflict: `joint_pool`.** "Materialise the conflict" means: give both transactions one shared row, so that they clash. `joint_pool` now holds the true balance of a family. Member wallets stay, but only to show spending on screens and statements. The money decision is made on one row.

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

Now both members' payments write the **same** row.

- Under REPEATABLE READ, the second gets `could not serialize access due to concurrent update`. It retries and sees the first payment.
- Under READ COMMITTED, it would wait and then check again.
- Either way, the CHECK rule is the last protection.

The family rule is now stored where the data is.

> **Wait, why this?** *"Why add a pool row and change every payment path? Could we just switch `ledger-svc` to SERIALIZABLE and keep the code?"* — Arvind
>
> **Reasoning and trade-offs:** SERIALIZABLE would make the old code correct. But it has costs:
>
> - It affects every transaction at that level. PostgreSQL's SSI keeps predicate locks. It stops one transaction in any risky read-write pattern, including some that were actually safe.
> - A full table scan (reading every row) takes a predicate lock on the whole table.
> - Ports and Grittner report speed (throughput) "only slightly below" snapshot isolation. Kosh's test replay agrees.
> - What gets worse is **p99**, the time of the slowest requests. Every stopped transaction means a full retry of a money transaction. These stops happen most exactly when traffic is high.
>
> The pool row makes the one clash that matters clear and cheap. You can measure how often it retries (0.8% in the practice run). Its cost is design work: if you miss a rule across rows, it fails silently.
>
> *When the alternative wins:* SERIALIZABLE is better in three cases. Rules cover many rows or tables you cannot change. Rules change faster than you can design for them. Or traffic is low. Kosh uses it exactly there, next.

**2. SERIALIZABLE where the rules are irregular.** Changing a family's limit or members reads and writes several rows. It happens a few hundred times an hour. Kosh runs these as SERIALIZABLE, and marks them `READ ONLY` where possible. It retries error `40001` up to three times, then raises an alert.

**3. Inbound idempotency on the business reference.** Saturday's small table grows into a full agreement:

```sql
CREATE TABLE inbound_request (
  partner_id text, ref_year int, remittance_ref text,
  request_hash bytea NOT NULL,      -- sender, beneficiary, amount, currency, value date
  state text NOT NULL CHECK (state IN ('received','screening','released','rejected')),
  journal_id uuid, response jsonb, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (partner_id, ref_year, remittance_ref));   -- retention 30 days, published
```

- A retry **while the first request is still running** gets `409 Conflict` and `Retry-After` (how long to wait). The **same key with a different hash** gets `422` (the request is not valid). A retry after the work is done gets the saved reply.
- The handler replies `202 Accepted` with a status link in about 40 ms. So the partner's time limit no longer depends on how fast the sanctions company is. The money can be spent only after screening passes.
- The contract now says `remittance_ref` must stay the same on every retry. A fake partner that causes errors on purpose tests this before every release.

**4. The outbound saga, orchestrated and persistent.** "Orchestrated" means one central service controls the steps. "Persistent" means it saves its progress. Payments going out in Kosh Global were already a saga. Now every step is safe to repeat, and the pivot (point of no return) is clear.

1. Hold the rupees in the customer's wallet.
2. Lock an exchange rate quote for 10 minutes in `fx-svc`.
3. Record the rupee payment and the currency exchange lines.
4. **Pivot:** tell the partner to pay out. Before this step, every action can be undone (compensated). After it, the money has left Kosh.
5. Wait for the partner's callback (message back) or the line on its statement.
6. Finish.

Each step has a key, `"{saga_id}:{step}"`, and it is saved **before** the first call. The undo steps (compensations) are safe to repeat and do not need to run in reverse order. Vimala underlines one rule twice: never resend blindly.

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

This is Saturday's problem from the other side. On Saturday, Kosh finished after the caller stopped waiting. Here, Kosh is the caller.

**5. Outbox to Kafka with Debezium.** An outbox is a table of messages waiting to be sent. The program that kept checking it (the C2 poller) is replaced by change data capture (reading changes from the database log).

- Debezium's outbox event router reads `outbox_event` from each cluster's write-ahead log (the database's own change log).
- By default the topic is `outbox.event.<aggregatetype>` and the key is `aggregateid`.
- Kosh sends events to `ledger.journal.v1`, using `account_id` as the key. So one account's events stay in order, on one of 256 partitions.
- Each reader keeps an inbox table of event IDs it has already handled. That is what the event `id` is for.

**6. The ledger, sharded.** There are **64 logical shards** on **8 PostgreSQL clusters**. Each shard is a separate database, so it can be moved as one unit.

The rule is `shard = hash(shard_key) mod 64`. The `shard_key` is `account_id`, or `joint_id` for joint members. So a family's pool and wallets are on the same shard, and can use one local transaction.

Subhash works out the price on the glass wall. Two random accounts are on the same shard only 1 time in 64. So about 98.4% of transfers are **cross-shard** (between two shards). These use holds and fixed, predictable IDs, not one transaction across both databases:

1. On the sender's shard: `Hold(payer, amount)`, ID `xfer:{transfer_id}:hold`.
2. On the receiver's shard: `PostJournal` takes from `H-XSHARD-CLEARING` (a temporary in-between account) and gives to the receiver, ID `xfer:{transfer_id}:credit`. Each shard's journal balances on its own shard.
3. On the sender's shard: `PostHold`. This takes the money from the payer and puts it into `H-XSHARD-CLEARING`.
4. If step 2 surely failed: `VoidHold` (cancel the hold). If you do not know the result, run step 2 again with the same ID. The ledger replies `exists` if it already happened.

The clearing account only gets new lines added (the lesson from Chapter 3). Every 15 minutes, `recon-svc` checks that it adds up to zero across all 64 shards.

**7. Fraud features on a stream.** The Flink job `fraud-features` (Flink is a stream processing tool) groups data by `account_id`. It saves checkpoints, so after a crash each event still counts exactly once. It calculates:

- counts and totals over the last 1 minute, 10 minutes and 24 hours;
- for each device, how many different accounts it used in one hour;
- for each receiver, how many different senders paid them in 24 hours (the mule pattern).

`fraud-svc` reads 14 features from Redis for each score, within 40 ms at p99. Kosh's score limits are (illustrative, similar to Stripe Radar's defaults):

- 80 or above: block.
- 60 to 79: ask for an extra check (step-up).

Every feature has a watermark (a time stamp that shows how fresh it is). If it is more than 60 seconds old, `fraud-svc` uses only fixed rules, with **lower** amount limits. It never just allows large amounts when it fails ([velocity rules](#fin-compliance/h-fraud-velocity-checks-and-risk-scores)).

**8. `recon-svc`.** Jaya's spreadsheet becomes a service. Every 15 minutes it does a three-way match: ledger, partner statements and saga state.

It compares the **number** and the **amount** for each business reference. It also checks fixed rules: no pool is below its floor, and `H-XSHARD-CLEARING` adds up to zero. It pages (calls the on-call person) above ₹1 lakh or 50 unmatched items.

Jaya saves one last copy, `RECON_FINAL_v7_REALFINAL_ARCHIVED.xlsx`. Then she holds a two-minute silence for the spreadsheet. She is only partly joking.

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

The path for incoming money. Now a retry does no harm:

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

And here are the states of the outgoing payment saga. It asks for the status instead of resending blindly:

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

**Practice run result.** The team replayed Dhanteras traffic at 1.5× on a full-size test system. A fake partner made 5% of calls time out at 30 seconds and retried with new message IDs.

- **0 repeat credits.**
- Two million pairs of joint payments at the same moment: **0 limit breaks**, with 0.8% retries on `joint_pool`.
- `recon-svc` matched 99.97% of items within 15 minutes.
- Payment p99 was 240 ms, within the 300 ms target.

## 6 · Wait, why this? Rapid-fire questions

The team asks about retries, sagas, fraud data and shards.

### Q1. Why can't the partner just not retry?

*Asked by Padma, on the Monday review call.*

**Reasoning and trade-offs:**

- Kosh controls only its own side of the connection.
- A `504` does not tell the partner whether the credit happened. A partner that never retries loses real remittances each time the network has a short problem.
- Between two companies, you cannot promise that a message arrives exactly once. You can send it at least once, and make the receiver safe against repeats.
- Every new country route brings its own retry habits.

The lasting fix is on the receiving side: a fixed business key, a saved reply, `409` while still running, and `422` if the details do not match.

*When the alternative wins:* "do not retry" is never right for money. You may politely ask the partner to "retry more slowly and check the status first", as long as correct results do not depend on it.

### Q2. Why orchestration and not choreography for the saga?

*Asked by Mallika.*

**Reasoning and trade-offs:**

- **Choreography** means each service reacts to events from the one before. No single place knows the whole state. This is neat for loose reactions. It is painful when Jaya asks at 2 a.m., "where is saga 7c1e, and who must undo it?"
- **Orchestration** means one central controller. Money sagas need one set of states, one table of sagas with their step keys, and one place that undoes steps. They need one place to alert when a saga stays in `Inquiry` (checking status) for 30 minutes.

The cost: this central part must not lose data. `saga-orchestrator` saves every state change together with its outbox event, and can restart anywhere.

*When the alternative wins:* choreography is better for extra actions such as notifications and reports, where nothing needs to be undone ([orchestration](#dp-saga/h-pattern-orchestration)).

### Q3. Why compute fraud features on a stream instead of querying the ledger at scoring time?

*Asked by Ketan.*

**Reasoning and trade-offs:**

- 5,300 scores × 14 features = 74,200 summary queries a second on the ledger shards.
- Many of them read 24 hours of rows.
- They would run on the same main databases that save money.

A stream calculates each feature once per event, and Redis serves it in under a millisecond. The cost is freshness. A rebalance like Saturday's leaves features old. So every feature needs a watermark, and every score needs a rule for old data.

*When the alternative wins:* direct queries are better at low traffic, for deep investigations, and for features that need the full history, not just a recent time window.

### Q4. Why 64 logical shards on 8 clusters instead of just 8 shards?

*Asked by Subhash.*

**Reasoning and trade-offs:**

- With 8 shards, growing to 16 clusters means changing `mod 8` to `mod 16`. That moves about half of all accounts. You would have to reorganise a 14 TB ledger.
- With 64 logical shards, you grow by moving whole shards (about 220 GB each today) to new clusters. You copy the shard, then change where requests are sent.
- 64 shards leave room for 64 clusters.

The cost: 64 databases to back up, watch and upgrade.

*When the alternative wins:* fewer shards are better when there is no growth, the team is small, or the data fits easily in one cluster.

## 7 · The cliffhanger

Weeks later the review is done. A larger risk comes next.

**Thursday, three weeks later. 11:15. The BKC war room, now permanently booked.**

The post-mortem (incident review) is finished and blameless (it blames no person). The partner's CTO sent a kind note and a new integration guide. Families have their Gold instructions back. Mallika is checking the disaster recovery (DR) screen for the quarterly audit:

```plaintext
ledger DR (async replica per cluster, South India)
replay_lag  p50 0.4 s   p99 1.1 s   max 3.4 s (Dhanteras peak)
effective RPO (async): up to 3.4 s
clusters: 8 → 16 (plan, Q3)    sync standby: zone 2, same region
```

She taps the last line with a pen. There is a standby copy in a second zone of the same region, which is updated before each save finishes (synchronous). There is another copy in South India, which is updated a little later (asynchronous).

At the busiest Dhanteras moment, 3.4 seconds is about 14,000 journals that existed in only one region.

Padma walks in with a letter from the regulator (role only, fictional). She puts it next to her brass *tijori* (safe) paperweight and taps the paperweight twice.

"Three things," she says.

- "One: the regulator requires **demonstrable RPO zero** for the core ledger. RPO zero means no saved data is lost in a disaster. Demonstrable means they watch us prove it.
- Two: Kosh Core has signed six partner banks. Their accounts move onto our ledger over the next nine months.
- Three: Kosh Card launches forty million debit cards before the national festival sale."

Arvind does the maths out loud. "Over a hundred million accounts. Card approvals, a completely new kind of traffic. And every save waits for another region." He stops. "Postgres can do that."

Vimala does not look up. "Postgres can do that, *if we tell it the rule*. Which failure do we protect against? A zone or a whole region?"

Padma picks up the paperweight. "Zero. Not 'about zero'."

**→ Next: [Chapter 5 · Three seconds of money](#sc-s5-c5)**

## The maths, step by step

This section works out traffic, the repeat payments, write skew and storage.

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
- 28B postings × about 500 bytes, including indexes = **14 TB**; ÷ 64 shards ≈ 220 GB each.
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

The same idea is told as two cooks sharing one drum of rice.

A joint family keeps its rice in one big steel drum. Two people cook tonight. Each comes in through a different door, looks inside, sees enough rice for their own pot, and takes it. Each was right about what they saw. Together they took more than the drum had.

Looking more carefully does not fix this. The fix is one spoon that stays in the drum. The second cook must wait for the first to hand over the spoon. Then the second cook sees what is really left. That spoon is `joint_pool`.

The remittances are the same problem at the front door. The postman rang twice, and Kosh signed twice. Kosh checked the number on the postman's slip instead of the parcel's tracking number.

Where the comparison stops working: real cooks can see each other. Transactions under snapshot isolation cannot see each other's unsaved work, on purpose. Also, a row lock lasts only milliseconds. So the "wait" costs about 12 ms, not a family argument.

## Edge cases and exceptions

These cases show where repeats and shared limits still need care.

- **A rule nobody wrote down.** `joint_pool` fixes the one cross-row rule the team found. Any other rule (such as a merchant's daily refund limit) has the same gap until it gets its own row or runs as SERIALIZABLE.
- **Partners without a fixed reference.** Build a key from the content (sender, receiver, amount, value date) within a short time window. Send near-repeats to a person to check, because two honest, identical remittances are possible.
- **References used again later.** The key includes `ref_year`. A partner that reuses them every month needs a smaller time range. You must keep the records longer than any partner may keep retrying.
- **Cross-shard transfers that get stuck.** If the credit never finishes, the hold keeps the payer's money locked. So holds expire, and `recon-svc` alerts on old ones.
- **Delayed stream data during an attack.** Lower fixed-rule limits protect large amounts. A patient fraudster can still stay below them. It is like a seatbelt, not a full replacement.
- **SERIALIZABLE retries that never succeed.** After three failures, an admin task must show a clear error and not keep looping.
- **`202 Accepted` credits** can show money as "arriving" that later fails screening. The words on the screen and the support scripts matter as much as the code.

## How to use this in an interview

Use this section to practise explaining isolation and retries in an interview.

Questions like "design a wallet with joint accounts" or "connect a partner bank" set exactly this trap.

**Things to say:**
1. "Which rules cover more than one row? Each one gets a row that every writer updates, or runs as SERIALIZABLE with retries."
2. "Snapshot isolation stops lost updates, not write skew. I will name the problem my isolation level still allows."
3. "I use the business reference as the idempotency key, plus a hash of the request: `409` if still running, `422` if the details differ."
4. "When calling another company, if I do not know the result, I ask for the status. I never resend blindly."
5. "Reconciliation counts items for each business reference, because totals alone may not show repeats."

| Red flag | Strong answer |
|---|---|
| "We use Repeatable Read, so we're safe." | "RR stops lost updates on the same row. This rule reads two wallets and writes one, so it is write skew. I will add a pool row or use SERIALIZABLE." |
| "We de-dupe on the request ID." | "Whose ID? The partner's transport ID changes on a retry. I use their business reference, per partner and year." |
| "The saga retries until it works." | "Retries are safe only before the pivot, or if the partner is safe against repeats. If the pivot times out, I ask for the status. I undo only when the answer is certain." |

**Bar-raiser follow-up** (a harder extra question). *"Now your joint pool row is a hot spot (one row that everyone writes) when a family of six all pay at once at a festival. And what about a company account with 5,000 staff cards sharing one limit?"*

**Answer.**

- For six people the pool row is fine. One row can take 312.5 updates a second, far more than a family can create.
- For 5,000 cards it really is a hot row. Split the limit into smaller pools (say 16 parts, each one sixteenth).
- Use a hash to send each card to one pool.
- Run a rebalancer (a job that moves spare limit between pools), like the split prefund account in Chapter 3.

The trade-off: a card can be refused while another small pool still has spare limit. So before refusing, the system may borrow from another pool, using a lock.

## Mini-challenges

Try these problems to check what you've learnt about both faults.

> **Mini-challenge:** A joint account has wallets of ₹2,000 and ₹1,000 and a shared overdraft limit of ₹50,000. Under REPEATABLE READ, both members start a ₹30,000 payment in the same millisecond. Each payment writes only the payer's wallet. What is the final total balance, and how far past the limit is the family? Then: with `joint_pool`, what happens to the second payment?

<details><summary>Answer</summary>

Each transaction reads the same snapshot: 2,000 + 1,000 + 50,000 = 53,000 ≥ 30,000, so each one passes.

- A becomes 2,000 − 30,000 = −28,000.
- B becomes 1,000 − 30,000 = −29,000.
- They are different rows, so snapshot isolation sees no clash.
- Total: −57,000. That is ₹7,000 past the −50,000 floor.

With `joint_pool`, both payments update one row that starts at ₹3,000. The first saves and leaves −27,000. The second gets "could not serialize access due to concurrent update" and retries. Now it sees −27,000. Another −30,000 would make −57,000, which is below the floor. So the CHECK rejects it, and the member sees "insufficient funds".

</details>

> **Mini-challenge:** On Saturday the gateway returned 2,744 `504` errors. 69% of those requests were already saved before the partner retried with a new message ID. How many remittances were paid twice? With an average of AED 1,212 and ₹22.87 per AED, what did it cost? How much was saved if holds caught 39%?

<details><summary>Answer</summary>

Repeats: 2,744 × 0.69 = 1,893. The exact count in the logs is 1,906 (69.5%). Each request that was saved and then retried made one extra credit, because the retry was a new, successful credit. The other 838 had been rolled back, so their retry was the first credit, not a second one.

- Value: 1,906 × AED 1,212 = AED 2,310,072.
- × 22.87 = ₹5,28,31,347, about ₹5.28 crore.
- Holds saved 39%: 0.39 × ₹5.28 crore ≈ ₹2.06 crore.
- The other ₹3.22 crore was already withdrawn and went to the debt collection team.

A recon that checks only totals shows the gap but not which payments. Only matching by `remittance_ref` lists them.

</details>

> **Mini-challenge:** `fraud-svc` scores 5,300 events a second and reads 14 features for each from Redis. How many operations a second is that on the feature store? Now suppose each feature was a summary SQL query on the ledger, spread evenly over 8 clusters. How many would each cluster get, compared with its 525 money journals a second?

<details><summary>Answer</summary>

Feature store operations: 5,300 × 14 = 74,200 a second. Redis answers these simple lookups in well under a millisecond. Pipelining (sending many reads together) turns a score's 14 reads into one network trip.

On the ledger:

- 74,200 ÷ 8 = 9,275 summary queries a second on each cluster.
- Each cluster has only 525 money journals a second (4,200 ÷ 8).
- So fraud reads would be about 17.7 times the write rate.
- Many of them read 24 hours of data, touching hundreds of posting rows.
- They would hit the same main databases that must save money within 300 ms at p99.

A stream removes those 9,275 queries. The cost is that you need watermarks and a rule for old data.

</details>

## Check your understanding

1. **What does PostgreSQL's REPEATABLE READ guarantee about two transactions that update the same row?**

<details><summary>Answer</summary>

Each transaction sees a snapshot taken at its first statement. One transaction may save a change to a row that the other then tries to change. The second then fails with "could not serialize access due to concurrent update" and must retry.

So lost updates on the same row cannot happen. Write skew can still happen: transactions read shared rows and write different ones.

</details>

2. **What are the two identifiers on a Kosh inbound remittance, and which one is the idempotency key?**

<details><summary>Answer</summary>

`X-Message-Id` is a transport ID. It is unique for each HTTP message, so a retry gets a new one. `remittance_ref` is the business reference on the sender's receipt, and it stays the same on every retry.

The idempotency key is `(partner_id, ref_year, remittance_ref)` plus a hash of the request. The transport ID is kept only for tracing.

</details>

3. **What happens if the Debezium outbox router sends the same journal event twice to `notify-svc`?**

<details><summary>Answer</summary>

Nothing you can see, if the reader is built as planned. Messages are delivered at least once, so repeats are expected after a connector restart. Each reader keeps an inbox table of handled event IDs.

That is what Debezium's event `id` is for. The second copy finds its ID in the inbox and is skipped: one SMS, not two.

</details>

4. **What happens if the partner payout call in the outgoing saga times out, and the controller just sends it again with a new key?**

<details><summary>Answer</summary>

It may pay twice. The first call may have worked after Kosh stopped waiting, so a new key looks like a new payment. That is Saturday's bug, with Kosh in the partner's place. Instead:

- Save `{saga_id}:payout` before the first try.
- If the result is unknown, move to `Inquiry`.
- Ask for the status, or cancel, using that key.
- Undo only when the answer is clearly "not paid".

</details>

5. **A merchant account must never refund more than ₹2 lakh a day across all its stores. Would you add a counter row or run the refund flow at SERIALIZABLE? Why?**

<details><summary>Answer</summary>

Use a counter row if refunds happen often: `merchant_refund_day(merchant_id, day, refunded_paise)`, with a CHECK of at most ₹2 lakh. Every refund updates it in the same transaction. This turns the rule into a cheap clash on one row.

SERIALIZABLE also works, but it adds predicate lock cost and retries to every refund. It is simpler only if refunds are rare and the rules keep changing.

</details>

6. **For a payment network with 3 country routes and 2 partners per route, would you build the cross-border flow as choreography or orchestration? Why?**

<details><summary>Answer</summary>

Orchestration. Money flows need one place that holds the saga state, step keys and undo logic. During an incident, one place must answer "where is this payment?".

With six partner connectors, choreography spreads that state around and hides stuck payments. Use choreography for extra actions around the saga, such as notifications, where nothing needs to be undone.

</details>

7. **The ledger takes 4,200 journals a second, spread evenly over 64 shards on 8 clusters. How many journals a second do each shard and each cluster take?**

<details><summary>Answer</summary>

Per shard: 4,200 ÷ 64 = 65.6 journals a second. Per cluster (8 shards): 65.6 × 8 = 525, or about 1,520 postings a second at 2.9 per journal. Real shards differ because of big merchants and partner accounts. So plan spare capacity for the busiest shard, not the average one.

</details>

8. **Remittances arrive at 20 a second for 96 minutes. What fraction of instructions was repeated if 1,906 were paid twice?**

<details><summary>Answer</summary>

Instructions: 20 × 96 × 60 = 115,200. Repeated: 1,906 ÷ 115,200 = 1.65%. This small share is why dashboards looked healthy. The ratio alert fired at 1.016, against a limit of 1.005. But with an average of ₹27,718 each, 1.65% of the route was still ₹5.28 crore.

</details>

## Key takeaways

- **Name the problem your isolation level still allows.** REPEATABLE READ stops lost updates on one row, not write skew across rows.
- **Give every rule across rows its own row**, like `joint_pool`, or run it as SERIALIZABLE with a fixed number of retries.
- **Partners retry, as documented.** Use their business reference to stop repeats, never a transport ID.
- **If you do not know the result, ask. Never resend.**
- **Split data by account. Keep together what must change together.** Use more logical shards than clusters.
- **Check by count for each business reference.** Totals alone may not show repeats.

## What next?

- **Next:** [Chapter 5 · Three seconds of money](#sc-s5-c5)
- **Deep dive:** [Isolation levels are not consistency models](#sd-consistency/h-isolation-levels-are-not-consistency-models) · [Debezium outbox variant](#messaging-outbox/h-7-variant-b-debezium-azure-sql-cdc-and-event-hubs) · [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) · [Per-card ordering caps fraud stream parallelism](#perf-m06/h-q261-per-card-ordering-caps-fraud-stream-parallelism)
- **Challenge the team:**
  - Your ledger runs at READ COMMITTED with `FOR UPDATE` on the payer row. List three rules in your own product that read more than one row and write one. Which of them has its own row?
  - A partner's API has no way to ask for status. How do you design the pivot step so that a timeout never pays twice, and a customer's money never gets stuck?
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
