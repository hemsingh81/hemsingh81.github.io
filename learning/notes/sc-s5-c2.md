---
title: Kosh · Ch 2 · The replica said yes
track: The Scale Chronicles
date: 2026-12-15
summary: On Kosh's first salary day, 180,000 riders see their wages and tap withdraw, a payout fast path checks funds on a read replica that has fallen 29.6 seconds behind, and with no floor in the database 1,140 accounts go overdrawn by ₹38.6 lakh; the fix is authoritative checks on the primary, holds, a CHECK constraint and reads split by what they decide.
---

## In short

Three months after Chapter 1, Kosh pays the salaries of 180,000 delivery riders for its first payroll client. At 09:00 on the 1st, the riders see their wages and tap **Withdraw**. To save CPU, every read in the app now goes to a read replica, including the balance check that decides whether a withdrawal is allowed. Payslip reports on that replica make WAL replay pause for up to 30 seconds, so the replica falls 29.6 seconds behind.

A rider with ₹18,000 withdraws ₹15,000. The replica still says ₹18,000, so the second tap is allowed too. The payout worker skips the funds check ("the API already checked"), and nothing in the database forbids a negative balance. By 11:30, 1,140 accounts are overdrawn by ₹38.6 lakh on an instant rail that can't be recalled.

The fix: money decisions only on the primary, a hold the moment the rider taps, a CHECK constraint so the database refuses any overdraft, reads split into three classes, and two replicas with opposite settings.

| Scale card | Value |
|---|---|
| Accounts | 212,000 (140,000 active on salary day) |
| Peak RPS | 3,900 (465 money journals a second) |
| Data | 38 GB |
| Latency target | Balance p99 300 ms; payout API p99 800 ms |
| Monthly cost | ₹6.8 lakh, about $8,100 (illustrative) |

**You'll learn:**

- why "reads go to replicas, writes go to the primary" is wrong for any read that decides money;
- how a hot standby's conflict handling (`max_standby_streaming_delay`) turns long report queries into seconds of replica lag;
- the hold-then-post pattern that makes a second tap fail in 40 ms;
- how to put the overdraft rule in a CHECK constraint, and what to do about accounts that are already negative;
- how to route reads by class: authoritative, session-consistent and stale-OK.

> **Related tracks:** [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them) · [Read replicas: take the reading elsewhere](#db-postgres-scale/h-read-replicas-take-the-reading-elsewhere) · [Pending, held and available balances](#fin-ledger/h-pending-held-and-available-balances) · [The outbox: make it one write](#messaging-outbox/h-the-insight-make-it-one-write)

## Previously on Kosh

In [Chapter 1](#sc-s5-c1), two separately committed `UPDATE`s and a slow SMS gateway destroyed ₹1,89,200, a fix script created ₹18,400, and Kosh rebuilt itself on an immutable double-entry journal: one transaction per movement, idempotency keys created on the phone, corrections only as signed reversals. One thing was left undone. 212 accounts were still negative after the rebuild, so the balance CHECK constraint couldn't be added; ticket **KOSH-212** went into the backlog, and the funds check lived only inside `post_journal()`. Then Arvind added a read replica "for statements", and it showed a 6.8-second lag during a report batch. Nobody minded. And Padma signed **client P-0042**: 180,000 riders paid into Kosh from the 1st, with "Instant withdraw to any bank" on day one.

## 1 · The scene and the scale numbers

**The 1st, 08:55. A small rented floor in Andheri.**

Kosh has moved twice in three months. The new floor has a real meeting room, a wall screen and a coffee machine that Jaya, now full-time, has already labelled "reconciled daily". Ketan Sinha, Head of Fraud and Risk, joined two weeks ago from a bank's fraud unit. He sits facing the door, out of habit.

On the wall screen, a counter: **P-0042 SALARY FILE · 0 / 180,000 credited**. On the speakerphone, P-0042's HR head, who has told 180,000 riders that their wages will be in Kosh at 09:00 and withdrawable "in seconds". Padma promised that sentence personally.

At 08:55 the file is accepted. Credits begin posting at 250 a second. At 09:00 the riders' phones start buzzing, and 58,000 of them open the app at once.

| Item | Value | How we got it |
|---|---|---|
| Accounts | 212,000 | 180,000 P-0042 riders + 32,000 organic |
| Daily active users | 140,000 on salary day (66%); 61,000 normally | |
| Peak RPS (09:00–09:15) | **3,900** | Reads 3,420 + writes 480 |
| Reads | 3,420 | Balance polls 2,900 (58,000 concurrent sessions × 1 poll per 20 s), history 380, statements 40, other 100 |
| Writes | 480 | Salary credits 250 (180,000 in 12 min: 180,000 ÷ 720 s), payouts 140, internal transfers 55, bill pay 20, login and OTP 15 |
| Money journals a second | 465 | 250 + 140 + 55 + 20 |
| Read:write | 7.1:1 | 3,420 ÷ 480 |
| Data | 38 GB | 4.1M journals and 9.4M postings (14 GB with indexes), logs and audit 15 GB, the rest sessions and payslips |
| Payloads | Balance 0.7 KB; payout request 0.5 KB; statement PDF 180 KB | |
| Bandwidth | about 120 Mbit/s | API 3,900 × 2 KB = 7.8 MB/s, about 62 Mbit/s; statements 40 × 180 KB = 7.2 MB/s, about 58 Mbit/s |
| Latency SLA | Balance p50 35 ms, p95 120 ms, p99 300 ms; payout API p99 800 ms | |
| Availability target | 99.9% | 43.8 minutes a month |
| Database | Primary scaled vertically from 8 to 32 vCPU in month 5 (46% CPU at 09:05); replica 16 vCPU | |
| Team | 14 | |
| Monthly cost | ₹6.8 lakh, about $8,100 (illustrative) | |

Look at the split. Of 3,900 requests a second, 3,420 are reads. Of the 480 writes, 465 move money. And of all the reads, only about 215 a second (the funds checks behind payouts, transfers and bill pay) actually *decide* anything about money. That small slice is the hard part. It's 6% of the traffic and 100% of today's risk.

**The business goal.** P-0042 is a pilot. Eleven other payroll clients are waiting to see how the 1st goes. If salary morning works, Kosh grows fivefold next quarter. If it doesn't, P-0042's HR head has a competitor's number saved in her phone.

## 2 · The architecture before it breaks

In month 5 the primary hit 70% CPU on a Monday morning. Arvind did two sensible things: he scaled it from 8 to 32 vCPU, and he added a Django database router that sends **every** read to the replica. CPU fell to 40%. It was a good week.

```mermaid
flowchart LR
  app["Rider app<br/>polls balance every 20 s"] --> cdn["CDN<br/>static assets and config"]
  app --> api["kosh-api<br/>6 VMs, Django"]
  api -- "all reads via router<br/>incl. get_available_balance" --> rep[("kosh-db-replica-1<br/>16 vCPU, async")]
  api -- "writes, post_journal" --> pri[("kosh-db primary<br/>32 vCPU")]
  pri -- "WAL stream" --> rep
  slips["Payslip and statement jobs<br/>40 a second"] --> rep
  api -- "enqueue" --> celery["Celery workers<br/>Redis broker"]
  celery -- "post_payout fast path" --> pri
  celery -- "instant payout" --> rail["Sponsor bank<br/>instant rail"]
```

**The payout hot path**, built by Subhash last month:

1. The rider taps **Withdraw ₹15,000**. The app sends an idempotency key, as Chapter 1 taught.
2. `kosh-api` calls `get_available_balance()`. The router sends it to **the replica**.
3. If the replica says there's enough, the API inserts a `payout_request` row on the primary and returns "Processing".
4. A Celery worker picks it up and calls `post_payout()`: a fast path that writes the journal (debit the customer, credit `900002 H-PAYOUT-CLEARING`) **without** calling `post_journal()`'s funds check, because "the API already checked".
5. The worker calls the sponsor bank's instant rail. Instant push payments are final: once sent, the bank can't pull them back ([the Finance Domain track explains push rails](#fin-payments/h-bank-rails-how-money-moves-without-a-card)).

```python
# db/router.py (month 5)
class ReadReplicaRouter:
    def db_for_read(self, model, **hints):
        return "replica"            # every read, no exceptions
    def db_for_write(self, model, **hints):
        return "default"

# payouts/api.py
def request_payout(account_id, amount_paise, idem_key):
    if get_available_balance(account_id) < amount_paise:      # → replica
        return error(402, "insufficient funds")
    pr = PayoutRequest.objects.create(account_id=account_id,
            amount_paise=amount_paise, idem_key=idem_key)     # → primary
    process_payout.delay(pr.id)
    return accepted(pr.id)

# payouts/tasks.py
def post_payout(pr):                                          # "the API already checked"
    write_journal_unchecked(pr.account_id, 900002, pr.amount_paise)
    sponsor_rail.send(pr)
```

Notice what the idempotency key does here: nothing useful. Each tap is a genuinely new intent with a new key. Keys stop *one* intent from happening twice. They can't stop two intents that the data should never have allowed.

## 3 · The mistake and the war room

### The mistake

Three reasonable decisions met on salary morning, and the system allowed it.

- **"All reads go to the replica"** was the right move for CPU in month 5. Nobody had written down that some reads *decide money*, so the router couldn't know.
- **The fast path trusted a check made elsewhere.** Subhash copied a pattern from the transfers code, deleted the funds check because it was "duplicated", and the reviewer agreed. In Chapter 1 the check and the write were in one transaction; here the check was in one process on one database, and the write in another process on another database, seconds later.
- **Nothing in the database backed it up.** KOSH-212, the CHECK constraint on balances, was still in the backlog.

And the replica was slower than anyone expected, for a documented reason. On a hot standby, a WAL record that would remove row versions a running query still needs *conflicts* with that query. PostgreSQL then pauses replay for up to `max_standby_streaming_delay`, 30 seconds by default, before cancelling the query. On salary morning, 250 credits a second were churning `account_balance` rows on the primary while 40 payslip queries a second ran long scans on the replica. Replay kept pausing. The lag climbed in a sawtooth, up to 29.6 seconds.

Mallika's runbook for the replica-lag alert said: *"Impact: statements may be delayed. Low urgency."* That was true when the runbook was written.

### Live incident timeline

| Time | Event |
|---|---|
| 08:55:00 | P-0042 bulk salary file accepted: 180,000 credits, posting at 250 a second |
| 09:00:30 | Payslip generation fires 40 statement jobs a second on the replica |
| 09:02:00 | `replay_lag` 4.1 s |
| 09:06:02 | Alert: `PG replica lag > 10s (kosh-db-replica-1) = 18.2s`. Mallika acks it; the runbook says "statements only" |
| 09:09:00 | Lag 29.6 s; payouts at 140 a second |
| 09:14:00 | Jaya's intraday check: `customer balances below zero: 214` (9 legacy + 205 new) |
| 09:18:00 | Ketan: "Same accounts, two withdrawals in seconds. This is a ring." |
| 09:23:00 | Mallika opens the incident and starts her timer |
| 09:31:00 | Overdrawn accounts: 640, ₹19.8 lakh |
| 09:41:00 | A Telegram post: "Kosh glitch: tap withdraw twice". Deliberate double taps begin |
| 09:44:00 | Padma: "Are we paying out money we don't hold? Yes or no." Vimala: "Yes." Padma: "Then stop paying." |
| 09:52:00 | Kill switch: instant payouts paused |
| 10:20:00 | Hotfix: the worker calls `post_journal()` with the funds check under `FOR UPDATE` on the primary |
| 10:40:00 | Payouts resume at a 50% rate limit; balance checks on the primary |
| 11:30:00 | Final tally: **1,140 accounts overdrawn, ₹38.6 lakh** |

### The war room

```plaintext
#inc-0011-salary-overdrafts   (created 09:23 by mallika.deshpande)

[PagerDuty] TRIGGERED  INC-0011  PG replica lag > 10s (kosh-db-replica-1) = 18.2s
  service: kosh-db   urgency: low   runbook: "Impact: statements may be delayed"
  09:06:02 triggered · 09:06:40 acked by mallika.deshpande

jaya.pandit        09:14  Intraday check: 214 customer balances below zero. 9 are the old
                          KOSH-212 accounts. 205 are new since 09:00. All riders, all payouts.
ketan.sinha        09:18  Same accounts, two withdrawals in seconds. Same amounts. This is a
                          ring. Freeze the accounts.
mallika.deshpande  09:23  Clock's running: 00:00. What do we know: 205+ new overdrafts, all on
                          payouts, replica lag 29 s. What do we think: two theories, Ketan's
                          ring and stale reads. What do we do: Jaya keeps counting, Vimala and
                          Subhash trace one payout end to end, Ketan pulls device data.
arvind.kamath      09:24  router sends reads to the replica. if it's lag I can add an exception
                          for balance reads. it's one UPDATE to the settings file.
vimala.ranganathan 09:25  Before anyone changes anything: which database did the funds check
                          for those 205 run on?
subhash.mishra     09:27  …the replica. and the worker doesn't check again. I wrote that bit.
                          the API already checked, so I thought
vimala.ranganathan 09:27  You thought what the code told you. Keep tracing.
mallika.deshpande  09:29  For the record, the lag alert fired at 09:06. Runbook said
                          "statements only". I acked it. The runbook is now wrong.
mallika.deshpande  09:30  The replica isn't lying. It's just reading yesterday's newspaper out
                          loud.
jaya.pandit        09:31  640 accounts, ₹19.8 lakh. Every one is a rider. Every one went to the
                          rider's own bank account.
ketan.sinha        09:42  Telegram: "Kosh glitch: tap withdraw twice". 1,400 views. Now it's a
                          ring, even if it wasn't one at 09:18.
padma.chatterjee   09:44  Are we paying out money we don't hold? Yes or no.
vimala.ranganathan 09:44  Yes.
padma.chatterjee   09:44  Then stop paying.
mallika.deshpande  09:45  Kill switch needs a deploy, the flag isn't wired to payouts. 7 min.
padma.chatterjee   09:46  Do it. I'll call P-0042's HR head myself.
```

Padma puts her phone down, taps the brass *tijori* paperweight twice, and picks it up again to make the hardest call of her year.

## 4 · Live debugging

**09:25 to 10:15, the meeting room.** Mallika's timer is on the wall screen next to Jaya's overdraft counter.

### Step 1 · The invariant query

First, size it. Jaya runs the query that should always return zero rows:

```sql
SELECT count(*), sum(posted_paise) / 100 AS rupees
  FROM account_balance JOIN ledger_account USING (account_id)
 WHERE kind = 'customer' AND posted_paise < 0;

 count |   rupees
-------+-------------
  1149 | -3901300.00
```

That's the final count at 11:30: 1,140 new accounts plus the 9 legacy KOSH-212 accounts (₹41,300). The new ones total ₹38,60,000, which is ₹38.6 lakh.

### Step 2 · How far behind is the replica?

On the primary:

```sql
SELECT application_name, replay_lag, sync_state FROM pg_stat_replication;

 application_name |   replay_lag    | sync_state
------------------+-----------------+------------
 replica-1        | 00:00:27.812044 | async
```

`replay_lag` is the delay before the standby has replayed (and made visible) what the primary committed. `async` means the primary never waits for it. On the replica:

```sql
SELECT datname, confl_snapshot, confl_lock, confl_bufferpin
  FROM pg_stat_database_conflicts WHERE datname = 'kosh';
--  kosh | 1,912 | 0 | 14       (09:00: 0 | 0 | 0)

SELECT count(*), max(now() - query_start) FROM pg_stat_activity
 WHERE state = 'active' AND application_name = 'payslip-gen';
--  64 | 00:00:41
```

Snapshot conflicts are climbing: replay keeps needing to remove row versions that a payslip query can still see. Each time, replay waits up to 30 seconds, cancels the query, catches up, and hits the next one. The lag graph is a sawtooth with teeth just under 30 seconds.

### Step 3 · Trace one payout end to end

Subhash pulls the trace for one overdrawn rider:

```plaintext
trace 7d2f…  POST /payouts  account=10582417  amount=15000.00
  09:07:41.204  kosh-api  get_available_balance   db.instance=kosh-db-replica-1   18,000.00  3 ms
  09:07:41.219  kosh-api  insert payout_request    db.instance=kosh-db             pr=88213
  09:07:41.802  celery    post_payout              db.instance=kosh-db  (no funds check)
  09:07:42.910  celery    sponsor_rail.send        status=ACCEPTED
trace 9a11…  POST /payouts  account=10582417  amount=15000.00
  09:07:53.660  kosh-api  get_available_balance   db.instance=kosh-db-replica-1   18,000.00  3 ms
  09:07:53.671  kosh-api  insert payout_request    db.instance=kosh-db             pr=88871
  09:07:54.240  celery    post_payout              db.instance=kosh-db  (no funds check)
  09:07:55.120  celery    sponsor_rail.send        status=ACCEPTED
account 10582417 on primary now: −12,000.00
```

Twelve seconds apart. Both checks read ₹18,000 from the replica, which had replayed the salary credit (from 08:59) but not the first withdrawal (from 09:07:41). The rider saw ₹18,000 still on screen, also from the replica, decided the first withdrawal had failed, and tapped again. Each payout was its own request with its own idempotency key, so nothing de-duplicated it, correctly.

> **Wait, why this?** *"Why not just make the replica synchronous, so it's never stale?"* — Subhash Mishra
>
> **Reasoning and trade-offs** (Vimala):
> - PostgreSQL can do it. With `synchronous_commit = remote_apply`, every commit waits until the standby has replayed it and made it visible to queries. Then a read on the replica after a commit sees that commit.
> - But you pay on **every write**: each of the 465 money journals a second waits a network round trip plus the standby's replay. And the payslip conflicts don't go away; they now stall the *primary's* commits, because replay is what the primary is waiting for.
> - If the synchronous standby stalls or dies, commits on the primary wait. The docs say plainly they "may never be completed" until it's back or the configuration changes. You've coupled the availability of the ledger to the health of a reporting box.
> - The bug is a routing bug: a money decision read the wrong copy. Fix the routing, not the physics.
> - *When the alternative wins:* when you genuinely need read-anywhere linearizability (any replica, any read, always current) and you have the latency budget and dedicated replicas that run nothing heavy. Chapter 5 pays that price, deliberately, for a different reason.

### Step 4 · Correlation

Mallika overlays two series: overdraft events per minute (from Jaya's query, re-run every minute) and `replay_lag`.

```plaintext
minute   replay_lag(max)  overdrafts/min   second-tap gap (median, max)
09:02        4.1 s              6            3 s,  4 s
09:05       14.0 s             31            9 s, 14 s
09:09       29.6 s             58           11 s, 29 s
09:20       27.8 s             61           11 s, 27 s
09:35       28.9 s             57           12 s, 29 s
correlation(lag, overdrafts/min) = 0.94
```

Every second tap landed inside the lag window. None landed after it. The gap between first and second payout has a median of 11 seconds and a maximum of 29: a human looking at a stale balance, waiting, and trying again.

### Step 5 · The control group

If stale reads are the cause, a path that reads the primary should be clean. Internal transfers (55 a second) still go through `post_journal()`, whose funds check runs under `FOR UPDATE` on the primary:

```sql
SELECT j.kind, count(DISTINCT p.account_id) AS overdrawn
  FROM journal j JOIN posting p USING (journal_id)
  JOIN account_balance b USING (account_id)
 WHERE j.created_at >= '…09:00' AND b.posted_paise < 0 AND p.direction = 'D'
 GROUP BY 1;

  kind    | overdrawn
----------+-----------
 payout   |      1140
 p2p      |         0
 billpay  |         0
```

Zero. Same database, same customers, same morning, same Arvind-era router; the only difference is where the check ran.

### Red herring: "A fraud ring"

Ketan's instinct is professional and his evidence isn't bad: the same accounts, two withdrawals in seconds, the same amounts. He asks for device data, and Vimala asks for it too:

```plaintext
overdrawn accounts (1,140)
  usual device (seen ≥ 30 days) ............... 1,103
  usual cell area (home or delivery zone) ..... 1,103
  new beneficiary added today ................. 0     (all payouts to own registered bank)
  repeat-tap gap: min 8 s, median 11 s, max 29 s (human speed)
  first tap before 09:41 ...................... 1,103
  first tap after the Telegram post (09:41) ... 37    (new devices: 22, repeat taps: 3–6 each)
```

For 1,103 accounts, there's no ring. No new devices, no mule accounts, no new beneficiaries: riders sending their own salary to their own bank, twice, because the screen lied. **Ruled out as the cause.**

But the last line matters. After 09:41, 37 accounts tapped three to six times, from new devices, following a public post. Those were deliberate, ₹4.1 lakh of them. Ketan was wrong about the cause and right about the consequence: a correctness bug, once public, becomes a fraud vector within minutes. He'll mention this in every chapter from now on, and he'll be right to.

### Red herring: "Celery ran the payout twice"

Subhash's own theory: Celery's Redis broker redelivers a task if a worker doesn't acknowledge it in time, so maybe each payout ran twice.

```sql
SELECT count(*) AS payouts, count(DISTINCT idem_key) AS keys,
       count(DISTINCT celery_task_id) AS tasks
  FROM payout_request WHERE account_id IN (SELECT account_id FROM overdrawn_today);

 payouts | keys | tasks
---------+------+-------
    2380 | 2380 |  2380
```

Every payout request has its own idempotency key from the phone and its own task. No task ran twice; two requests each ran once. **Ruled out.** (Subhash adds a task-level de-duplication note to his Why Book anyway: "redelivery is real, just not today".)

### The root cause

A money decision read a replica lagging up to 29.6 seconds; the worker that moved the money didn't re-check; and the database had no floor to refuse the result. A public post then turned the bug into an exploit.

| Cause | Accounts | Amount |
|---|---|---|
| Stale replica check, no database floor, honest re-tap | 1,103 | ₹34.5 lakh |
| Deliberate exploit after the 09:41 post | 37 | ₹4.1 lakh |
| **Total** | **1,140** | **₹38.6 lakh** |

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 09:52 | Kill switch on instant payouts (a 7-minute deploy, because the flag wasn't wired) | 14,000 riders blocked for 48 minutes; angry posts; P-0042's HR head on the phone |
| 10:05 | Router exception: every `account_balance` read, including polls, goes to the primary | Primary CPU 46% → 61%. Blunt, but safe |
| 10:12 | Pause payslip generation; queue it | Payslips 3 hours late |
| 10:20 | Worker calls `post_journal()` with the locked funds check; the fast path is deleted | One code path for all debits again |
| 10:40 | Payouts resume at a 50% rate limit | The withdraw queue drains by 11:25 |
| Day 2 | Collections: holds on future credits for 1,140 accounts; 37 referred to Ketan's team | Estimated write-off ₹6.2 lakh (illustrative) |

The 10:05 and 10:20 hotfixes:

```python
# db/router.py, 10:05
MONEY_MODELS = {"AccountBalance", "Hold", "LedgerAccount"}
class KoshRouter:
    def db_for_read(self, model, **hints):
        return "default" if model.__name__ in MONEY_MODELS else "replica"

# payouts/tasks.py, 10:20
@shared_task(acks_late=True)
def process_payout(pr_id):
    pr = PayoutRequest.objects.using("default").get(id=pr_id)
    try:
        jid = post_journal(client_id=pr.account_id, idem_key=f"payout:{pr.id}",
                           req=pr.as_request(),
                           postings=[(pr.account_id, "D", pr.amount_paise),
                                     (900002, "C", pr.amount_paise)])
    except InsufficientFunds:
        pr.mark_failed("insufficient funds")          # rider gets a push, no money moves
        return
    sponsor_rail.send(pr, reference=str(jid))
```

At 10:40 a second tap still *starts* a payout request, but the worker refuses it under a lock on the primary. The rider gets "Withdrawal failed: insufficient funds" a second later instead of a negative balance. That's safe, but it's ugly, and Phase B makes it fail at the tap.

### Phase B · The permanent fix

**Design goals** (Vimala, on the meeting-room glass):

1. **Money is decided only on authoritative data.** No replica, no cache, no "the API already checked".
2. **The database refuses an overdraft**, whatever code path asks.
3. **A withdrawal reserves the money the instant the rider taps**, so the second tap fails immediately and no lock is held across a network call.
4. **Replicas still carry the reading,** but each read knows what it's for.
5. **Every side effect is reliable**: if the money moved, the notification and payslip will happen, exactly as far as the outbox can promise.

**1. Close KOSH-212: a floor in the database.** The balance table gains a held amount, a floor and a constraint:

```sql
ALTER TABLE account_balance
  ADD COLUMN held_paise  bigint NOT NULL DEFAULT 0,
  ADD COLUMN floor_paise bigint NOT NULL DEFAULT 0;

-- accounts already below zero get a floor equal to their current balance,
-- so the constraint holds today and they can't go any lower:
UPDATE account_balance SET floor_paise = posted_paise WHERE posted_paise < 0;   -- 1,149 rows

ALTER TABLE account_balance
  ADD CONSTRAINT available_above_floor
  CHECK (posted_paise - held_paise >= floor_paise);
```

The 9 legacy accounts and today's 1,140 get a floor equal to their negative balance. A nightly job raises each floor towards zero as credits arrive (`floor_paise = GREATEST(floor_paise, LEAST(0, posted_paise - held_paise))`), so they recover and can never dig deeper. Every other customer account has a floor of 0. House accounts get floors set by policy: `900010 H-POOL-SPONSOR` mirrors an asset, so in Kosh's credit-positive convention its balance runs negative by design and its floor sits at the minimum. Now an overdraft is not a bug in someone's Python; it's a constraint violation, `SQLSTATE 23514`, and the transaction doesn't commit.

**2. Hold, then post or void.** This is the two-phase pattern [the Finance Domain track explains as pending, held and available balances](#fin-ledger/h-pending-held-and-available-balances), and the same shape as TigerBeetle's pending transfers, which reserve an amount and are later posted or voided, with an optional timeout after which the amount returns.

```sql
CREATE TABLE hold (
  hold_id      uuid PRIMARY KEY,            -- derived from (client_id, idem_key): a retry finds it
  account_id   bigint NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  state        text NOT NULL CHECK (state IN ('held','posted','voided','expired')),
  expires_at   timestamptz NOT NULL
);
```

```sql
-- hold(): on the primary, when the rider taps Withdraw. One short transaction.
BEGIN;
INSERT INTO hold (hold_id, account_id, amount_paise, state, expires_at)
VALUES (:hold_id, :acct, :amount, 'held', now() + interval '15 minutes')
ON CONFLICT (hold_id) DO NOTHING
RETURNING hold_id;                          -- no row back: a retry; stop here, return the stored hold
UPDATE account_balance
   SET held_paise = held_paise + :amount, version = version + 1
 WHERE account_id = :acct;                  -- available_above_floor rejects an overdraft
INSERT INTO outbox_event (event_id, aggregate_id, type, payload)
VALUES (gen_random_uuid(), :acct, 'payout.held', :payload);
COMMIT;
```

```sql
-- post_hold(): the payout worker, before it calls the rail
BEGIN;
SELECT account_id, amount_paise FROM hold
 WHERE hold_id = :hold_id AND state = 'held' FOR UPDATE;      -- 0 rows: already done, stop
INSERT INTO journal (journal_id, client_id, idem_key, request_hash, kind)
VALUES (:hold_id, :acct, 'post:' || :hold_id, :hash, 'payout');
INSERT INTO posting (journal_id, account_id, direction, amount_paise) VALUES
  (:hold_id, :acct,  'D', :amount),
  (:hold_id, 900002, 'C', :amount);                           -- H-PAYOUT-CLEARING
UPDATE account_balance SET posted_paise = posted_paise - :amount,
       held_paise = held_paise - :amount, version = version + 1
 WHERE account_id = :acct;                                    -- available unchanged
UPDATE account_balance SET posted_paise = posted_paise + :amount, version = version + 1
 WHERE account_id = 900002;
UPDATE hold SET state = 'posted' WHERE hold_id = :hold_id;
INSERT INTO outbox_event (event_id, aggregate_id, type, payload)
VALUES (gen_random_uuid(), :acct, 'payout.ready', :payload);
COMMIT;
```

The rest of the lifecycle:

- `void_hold()` releases the held amount if the rider cancels or a fraud check declines before sending.
- An expiry job, using `FOR UPDATE SKIP LOCKED` so several workers can share it, marks holds `expired` after 15 minutes if no worker ever posted them, and gives the money back to `available`.
- After `post_hold()`, the money sits in `H-PAYOUT-CLEARING` until the rail confirms. A definite rail failure posts a reversal back to the customer; an unknown outcome triggers a status inquiry, never a resend.

```mermaid
stateDiagram-v2
  [*] --> held: rider taps, available drops at once
  held --> posted: post_hold, customer to H-PAYOUT-CLEARING
  held --> voided: rider cancels or fraud declines
  held --> expired: 15 min, never sent
  posted --> settled: rail confirms
  posted --> reversed: rail fails, money back
  voided --> [*]
  expired --> [*]
  settled --> [*]
  reversed --> [*]
```

> **Wait, why this?** *"Why a hold at all? Now that the worker checks on the primary under `FOR UPDATE`, isn't that enough?"* — Arvind Kamath
>
> **Reasoning and trade-offs** (Vimala):
> - **Timing.** The 10:20 fix decides in the worker, a second or more after the tap. Meanwhile the rider's screen says "Processing" and their available balance still shows the full ₹18,000. A hold drops `available` in the same transaction that answers the tap, so the second tap fails in 40 ms with a clear message.
> - **Locks and networks.** The payout itself is slow and external. With a hold, no row lock is ever held across the rail call: `hold()` and `post_hold()` are each a few milliseconds.
> - **Honest balances.** Statements and the balance screen can show "₹15,000 on hold" instead of pretending nothing happened.
> - **Cost:** a new table, an expiry job, and three states to test. Holds that expire are a new failure mode to watch.
> - *When the alternative wins:* a direct locked debit is simpler and better when the movement is internal and instant, like a P2P transfer between two Kosh wallets. There's nothing to wait for, so there's nothing to hold.

**3. Three read classes.** Every read in the code is now tagged with what it's for:

| Class | Goes to | Examples |
|---|---|---|
| **Authoritative** | Primary, always | Funds checks, holds, anything that decides money |
| **Session-consistent** | `replica-app` if it has replayed the client's last write, otherwise the primary | Balance screen, history right after your own payout |
| **Stale-OK** | `replica-reports` | Statements, payslips, analytics |

Session consistency uses a log sequence number (LSN) as a token, a version of the read-your-writes fix [the System Design track describes](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them):

```python
# after any money write on the primary
def remember_write(request):
    with connections["default"].cursor() as c:
        c.execute("SELECT pg_current_wal_lsn()::text")
        request.session["last_write_lsn"] = c.fetchone()[0]

def db_for(request, read_class):
    if read_class == "authoritative":
        return "default"
    if read_class == "stale_ok":
        return "replica_reports"
    token = request.session.get("last_write_lsn")
    if token is None:
        return "replica_app"
    with connections["replica_app"].cursor() as c:
        c.execute("SELECT pg_last_wal_replay_lsn() >= %s::pg_lsn", [token])
        caught_up = c.fetchone()[0]
    return "replica_app" if caught_up else "default"
```

**4. Two replicas with opposite settings.** One replica can't be both fresh and good at long reports, so Kosh runs two:

```ini
# replica-app: short queries only, must stay fresh
max_standby_streaming_delay = 1s     # cancel a conflicting query after 1 s, keep replaying
hot_standby_feedback = on            # ask the primary not to clean up rows we still need

# replica-reports: long queries welcome, may fall behind
max_standby_streaming_delay = 300s   # let reports finish; lag of minutes is fine here
hot_standby_feedback = off           # don't bloat the primary for a report
```

`hot_standby_feedback` prevents most cleanup conflicts, at the cost of possible table bloat on the primary, which is why it's on only for the replica that runs short queries.

**5. Async, reliably: the outbox.** Chapter 1 left a debt: `on_commit` loses the SMS if the process dies between commit and enqueue. Now every money transaction writes an `outbox_event` row in the same transaction, as you saw in `hold()` and `post_hold()`. A poller publishes them:

```sql
CREATE TABLE outbox_event (
  event_id     uuid PRIMARY KEY,
  aggregate_id bigint NOT NULL,
  type         text NOT NULL,
  payload      jsonb NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);

-- poller, several workers in parallel:
SELECT event_id, type, payload FROM outbox_event
 WHERE published_at IS NULL
 ORDER BY created_at
 FOR UPDATE SKIP LOCKED
 LIMIT 200;
```

`SKIP LOCKED` skips rows another worker has locked. The PostgreSQL docs warn that it gives "an inconsistent view of the data", which is exactly right for a queue table and wrong for anything else. Notifications and payslips now run as queued jobs with rate limits, so salary morning's payslips can't flood anything. Consumers de-duplicate on `event_id`, because an outbox delivers at least once ([the Messaging track covers why](#messaging-outbox/h-the-insight-make-it-one-write)).

**6. Redis: sessions and rate limits. Never balances.** Arvind's proposal to "cache balances in Redis" is answered in section 6.

### The architecture after the fix

```mermaid
flowchart LR
  app["Rider app"] --> cdn["CDN<br/>static assets and config"]
  app --> api["kosh-api<br/>6 VMs"]
  api -- "hold, post, funds checks" --> pri[("kosh-db primary<br/>CHECK available above floor")]
  api -- "session-consistent reads<br/>LSN token check" --> rapp[("replica-app<br/>max delay 1 s")]
  jobs["Statements and payslips<br/>queued, rate-limited"] --> rrep[("replica-reports<br/>max delay 300 s")]
  pri -- "WAL" --> rapp
  pri -- "WAL" --> rrep
  pri -- "outbox_event poller" --> celery["Celery workers"]
  celery --> notify["SMS, push, payslips"]
  celery -- "post_hold, then send" --> rail["Sponsor bank<br/>instant rail"]
  api --- redis["Redis<br/>sessions and rate limits<br/>never balances"]
```

The same rider, the same two taps, after the fix:

```mermaid
sequenceDiagram
  participant R as Rider app
  participant API as kosh-api
  participant P as Primary
  participant W as Payout worker
  participant B as Sponsor bank rail
  R->>API: Withdraw 15,000 with key K1
  API->>P: hold, available 18,000 to 3,000
  P-->>API: committed with outbox event
  API-->>R: 15,000 on hold, sending
  R->>API: Withdraw 15,000 with key K2
  API->>P: hold, available would be minus 12,000
  P-->>API: CHECK available_above_floor fails
  API-->>R: Insufficient available funds, in 40 ms
  W->>P: post_hold K1, customer to clearing
  W->>B: send 15,000 to the rider's bank
  B-->>W: accepted
```

**The rehearsal.** Two weeks later, the salary morning is replayed against a copy of production at 1.5× load (5,850 RPS), with the payslip jobs running at full rate:

- **0 overdrafts.** 2,310 second taps got "insufficient available funds" in 40 ms.
- Primary CPU 58% (the 10:05 blunt exception is gone; polls are back on `replica-app`).
- Balance p99 210 ms, inside the 300 ms target.
- `replica-reports` lag peaked at 41 seconds, with no effect on money. `replica-app` lag stayed under 1.2 seconds.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why not cache balances in Redis and take the load off Postgres?

*Asked by Padma Chatterjee.*

**Reasoning and trade-offs:** A cache is another replica, with weaker guarantees than the one that just cost ₹38.6 lakh. It's updated after the database, sometimes late, sometimes never (a failed invalidation), and on failover it can lose recent writes. For *display* that's tolerable if the screen says "as of 09:07:41". For a *decision* it's the same bug as today, with a new place to hide. The 2,900 polls a second are better served by `replica-app` with an LSN check, which is at most a second stale and knows when it's behind. *When the alternative wins:* read-heavy, non-decisional screens at much larger scale (a home-screen balance widget polled every few seconds by millions), with an explicit "as of" time and no code path allowed to decide on it.

### Q2. Why not just add a fraud rule that blocks two withdrawals within 30 seconds?

*Asked by Ketan Sinha.*

**Reasoning and trade-offs:** It treats the symptom. Honest riders split withdrawals (₹10,000 to their bank, ₹5,000 to a family member's) within seconds, so the rule would block legitimate money on salary morning, the worst possible moment. Replica lag isn't bounded at 30 seconds either; on a worse day it could be 60. And it leaves the real bug in place: a debit decided on stale data with no floor behind it. Fix the invariant in the database, then keep velocity rules for real fraud patterns, such as many accounts paying one new beneficiary ([the Finance Domain track covers velocity checks](#fin-compliance/h-fraud-velocity-checks-and-risk-scores)). *When the alternative wins:* as a temporary brake while the real fix ships, or for genuinely risky patterns (new device plus new beneficiary plus large amount), where blocking an honest customer for a minute is a fair price.

### Q3. If every money decision goes to the primary, why keep replicas at all?

*Asked by Subhash Mishra.*

**Reasoning and trade-offs:** Because only about 6% of reads decide money. Polls, history and statements are well over 85% of read traffic, and none of them need the primary if they're routed by class. Replicas also take the long report queries that would otherwise compete with money writes for CPU and buffer cache, and each replica is a warm copy for disaster recovery (an async one, which Chapter 5 will show is not the same as zero data loss). The cost is routing logic and two more machines to run. *When the alternative wins:* below about 1,000 RPS, a single well-sized primary is simpler, has no lag to reason about, and is usually enough.

### Q4. Why lower `max_standby_streaming_delay` instead of just turning on `hot_standby_feedback` everywhere?

*Asked by Mallika Deshpande.*

**Reasoning and trade-offs:** They solve the conflict from opposite ends. `hot_standby_feedback` tells the primary not to clean up row versions the standby's queries still need, which prevents most snapshot conflicts but lets dead rows pile up on the primary, bloating the very tables taking 465 money writes a second. A low `max_standby_streaming_delay` keeps replay moving by cancelling conflicting queries quickly, which is fine for 5 ms balance reads and terrible for a 40-second payslip. One replica can't serve both workloads, so split them: a fresh replica with short queries, feedback on and a 1-second delay; a reports replica with feedback off and a 300-second delay, allowed to fall behind. *When the alternative wins:* if you only have one workload on the replica, one setting is enough, and you should pick the one that matches it.

## 7 · The cliffhanger

**Five weeks later. A Thursday, 16:10.**

Salary day two went cleanly: 0 overdrafts, 0 payslip delays, and a thank-you voice note from P-0042's HR head that Padma played twice in the all-hands. Mallika has rewritten the replica-lag runbook and retired a mystery alert called `replica_ok_v0`, which turned out to check that the replica *existed*. Subhash's Why Book has 40 pages. Jaya has added an intraday tab to `RECON_FINAL_v7_REALFINAL.xlsx` and refuses to rename the file.

Product has two launches for next quarter: a **₹2 fee per instant payout**, and twelve more payroll clients. Subhash runs a load test of the new fee flow on Thursday afternoon. Payouts at 300 a second, each now with a third posting: ₹2 to the fees account.

```plaintext
load test: payouts 300/s + fee ₹2 per payout (from the 1st)
row 900001 H-FEES-INCOME   lock wait p99 177 ms   waiters 41
row 700042 P-0042 employer  lock wait p99 95 ms during salary batch (250/s)
```

Subhash frowns at the first line. Forty-one transactions waiting on a single row. "That's a load test artefact, right? Three hundred a second is a lot."

"It's a lot today," Vimala says, and doesn't look away from the screen.

Padma walks in with a printed list and puts it on the table. "Twelve payroll clients. Signed. The 1st of next quarter. That's **1.14 million accounts** on one salary morning. And the ₹2 fee goes live the same day."

Arvind looks at the list, then at the load test. "Postgres can do that," he says. "It's one more INSERT."

Vimala picks up a marker and starts drawing a T-account on the meeting-room glass. It has one row on the credit side, and forty-one arrows pointing at it.

**→ Next: [Chapter 3 · Payday gridlock](#sc-s5-c3)**

## The maths, step by step

**1. Accounts and DAU.** 180,000 + 32,000 = **212,000**. Salary-day DAU 140,000 ÷ 212,000 = **66%**.

**2. Reads.**
- Balance polls: 58,000 concurrent sessions ÷ 20 s = **2,900 a second**.
- Total: 2,900 + 380 + 40 + 100 = **3,420**.

**3. Writes and money journals.**
- Salary credits: 180,000 ÷ 720 s (12 minutes) = **250 a second**.
- Writes: 250 + 140 + 55 + 20 + 15 = **480**. Money journals: 250 + 140 + 55 + 20 = **465**.
- Peak: 3,420 + 480 = **3,900 RPS**. Read:write 3,420 ÷ 480 = **7.1:1**.
- Money-deciding reads: funds checks for payouts, transfers and bill pay, 140 + 55 + 20 = 215 a second = 215 ÷ 3,420 = **6% of reads**.

**4. Bandwidth.**
- API: 3,900 × 2 KB = 7.8 MB/s × 8 = 62.4 Mbit/s.
- Statements: 40 × 180 KB = 7.2 MB/s × 8 = 57.6 Mbit/s.
- Total: **about 120 Mbit/s**.

**5. Availability.** 99.9% allows 0.1% of about 43,800 minutes a month = **43.8 minutes**.

**6. Stale decisions in flight.** At 140 payouts a second and a lag of 27.8 s, the payouts decided on a replica that hadn't yet seen at least 27.8 seconds of the primary's commits: 140 × 27.8 = **3,892**. Most were harmless (enough money either way); the dangerous ones were second taps by the same rider inside that window.

**7. The rider.**
- Without a hold: ₹18,000 − ₹15,000 − ₹15,000 = **−₹12,000**.
- With a hold: available ₹18,000 − ₹15,000 = ₹3,000; second tap needs ₹15,000 > ₹3,000; the CHECK fails; final balance **₹3,000**.

**8. The money.**
- New overdrafts: ₹34.5 lakh (1,103 accounts) + ₹4.1 lakh (37) = **₹38.6 lakh** across **1,140** accounts, an average of about ₹3,386.
- Invariant query: ₹38,60,000 + ₹41,300 (9 legacy) = **₹39,01,300** across 1,149 rows. ✔
- Overdraft pace at 09:31: 640 accounts, ₹19.8 lakh; it nearly doubled again by 11:30.

**9. Lag sawtooth.** Replay pauses for up to `max_standby_streaming_delay` = 30 s per conflict, then cancels and catches up, so lag tops out just under 30 s: the observed maximum is **29.6 s**.

**10. Primary CPU.**
- Before: 46% at 09:05 on 32 vCPU.
- 10:05 blunt exception (all 2,900 polls a second to the primary): **61%**, so about 15 percentage points, about 0.5 points per 100 polls a second.
- Rehearsal at 1.5× with classes: **58%**, because polls are back on `replica-app` and only about 320 authoritative reads a second (215 × 1.5) hit the primary.

**11. Kill-switch impact.** 14,000 riders blocked from 09:52 to 10:40 = **48 minutes**, longer than the whole month's 43.8-minute budget for this one feature.

**12. Polling sensitivity.** At one poll every 5 s instead of 20: 58,000 ÷ 5 = **11,600 polls a second**, about 3× today's entire peak.

**13. Cost.** ₹6.8 lakh = ₹6,80,000 ÷ ₹84 = **about $8,100 a month (illustrative)**.

## In plain English

Picture the boy who changes the numbers on a cricket ground's old manual scoreboard. He's honest and quick, but he's always a few balls behind the play: when the batter hits a four, it takes him a while to climb up and swap the tin plates.

For the crowd, that's fine. Nobody's harmed by a score that's thirty seconds old. But if the umpire looked at the scoreboard to decide whether the batting side had already won, he'd sometimes call the match early, or late, and no appeal can undo it.

Kosh's replica was the scoreboard. The balance screen is the crowd: a few seconds' delay is acceptable if it says "as of". The withdrawal check is the umpire: it must look at the real scorebook, the primary, every time. And the CHECK constraint is the rule that no umpire, however rushed, can declare a score that's impossible.

Where the analogy breaks: a scoreboard boy's delay is visible and fairly steady. A replica's lag can jump from half a second to 29 seconds without warning when one long report query conflicts with replay, and the scoreboard never tells you how old its numbers are unless you ask (that's what the LSN token does).

## Edge cases and exceptions

- **Holds that never post.** If the payout worker is down for 15 minutes, every hold expires and the money returns to `available`. That's safe, but riders see "withdrawal cancelled" and retry in a wave. Alert on the hold-expiry ratio, not just errors.
- **Session tokens fall back to the primary.** If `replica-app` falls behind badly, every session with a recent write reads from the primary. On a bad salary morning that's a sudden load shift; cap it with a rate limit and serve an "as of" balance when the cap is hit.
- **The floor for already-negative accounts is a ratchet, not a cure.** It stops them going deeper; it doesn't recover the ₹38.6 lakh. Collections is a business process, not a constraint.
- **The CHECK protects one row at a time.** A rule that spans rows, such as a shared limit across two family wallets, isn't covered by a per-row CHECK. That gap is Chapter 4.
- **The outbox gives at least once, not exactly once.** A poller that crashes after publishing and before marking `published_at` sends the event again. Every consumer must de-duplicate on `event_id`.
- **Instant rails are final.** Nothing in this fix recovers money already sent. The only defence on a push rail is deciding correctly before you push.
- **Replica promotion still loses the lag.** Both replicas are asynchronous. If the primary is lost, promoting a replica loses whatever WAL it hadn't yet received: seconds of committed money. GitHub's 2018 incident shows how seconds of unreplicated writes can become a day of degraded service. Kosh will meet this in Chapter 5.

## How to use this in an interview

This chapter appears in interviews as "you added read replicas and users see stale data; what do you do?", or hidden inside "design a wallet with instant withdrawals".

**Things to say:**

1. "Before routing reads, I classify them: which reads *decide* something? Those are authoritative and go to the primary, whatever it costs."
2. "For read-your-writes, I'd use a token: the client's last write LSN or version, and fall back to the primary if the replica hasn't reached it."
3. "Withdrawals should hold the money in the same transaction that answers the request; the external payout posts or voids the hold later. No lock across a network call."
4. "The database enforces the floor with a CHECK constraint, so a forgotten code path fails loudly instead of overdrawing."
5. "Replica lag isn't a constant. Long queries on a hot standby can pause replay, so I'd separate report replicas from app replicas."

| Red flag | Strong answer |
|---|---|
| "Reads go to replicas, writes go to the primary." | "Reads that decide money go to the primary. Other reads go to replicas, with a token for read-your-writes and an 'as of' time for display." |
| "We'll cache the balance." | "A cache is a replica with weaker guarantees. Fine for display with a timestamp, never for decisions." |
| "Make the replica synchronous." | "`remote_apply` makes every commit wait for replay, and a stalled replica stalls the primary. Fix the routing first; pay for synchronous replicas only when you need read-anywhere consistency." |

**Bar-raiser follow-up:** *"Your hold expires after 15 minutes. The worker posts the hold and calls the rail, and the rail times out with no answer. What now?"*

**Answer:** The hold is already posted, so the money sits in `H-PAYOUT-CLEARING`, and the customer's available balance is correctly reduced. An unknown outcome is not a failure: the worker must **not** resend (that risks paying twice) and must **not** reverse (that risks giving the money back after it left). It records the payout as "unknown" and asks the rail for the status using its own reference, repeatedly with backoff, until it gets a definite answer; it posts a reversal only on a definite failure. Recon against the bank's statement is the final net.

## Mini-challenges

> **Mini-challenge:** On salary morning, 58,000 riders keep the app open and it polls the balance every 20 seconds. How many balance reads a second does that create? Product wants the balance to feel "live" and proposes polling every 5 seconds. What would that do to read traffic, and what would you propose instead?

<details><summary>Answer</summary>

At one poll per 20 seconds: 58,000 ÷ 20 = **2,900 reads a second**, already 74% of the 3,900 RPS peak.

At one poll per 5 seconds: 58,000 ÷ 5 = **11,600 reads a second**, which is 4× the current polls and nearly 3× the entire peak load, just to show a number that changes a few times a month for most riders.

Better options:
- Push, don't poll: send a balance-changed event (from the outbox) over a push notification or a lightweight long-lived connection, and refresh only then.
- Poll adaptively: every 20 s normally, every 5 s only for 60 seconds after the rider's own payout, then back off.
- Serve polls from `replica-app` with an "as of" time.

Either way, "feels live" is a product requirement about freshness after the rider's own action, which read-your-writes already gives.

</details>

> **Mini-challenge:** At 09:20 on salary morning, payouts run at 140 a second, every funds check reads the replica, and the replica's `replay_lag` is 27.8 seconds. How many payout decisions were made against a replica that was at least 27.8 seconds behind the primary at that moment? Why were most of them harmless, and which ones weren't?

<details><summary>Answer</summary>

Decisions per second × seconds of staleness: 140 × 27.8 = **3,892** payouts were being decided on data 27.8 seconds old at any instant.

Most were harmless because the stale read still told the truth for that rider: the salary credit had replayed, and the rider hadn't made any other withdrawal in the last 27.8 seconds, so "₹18,000 available" was correct.

The harmful ones were a rider's *second* withdrawal inside the lag window. The replica hadn't replayed the first withdrawal's debit, so it reported the pre-withdrawal balance and approved a debit the primary couldn't cover. That's why every overdraft had a second tap 8–29 seconds after the first: entirely inside the lag. Staleness is only dangerous when the stale data includes your own recent write.

</details>

> **Mini-challenge:** A rider has ₹18,000 after the salary credit and taps "Withdraw ₹15,000" twice, 12 seconds apart, while the replica lags by 20 seconds. Work out the final balance (a) under the morning's code, (b) under the 10:20 hotfix, and (c) under Phase B with holds and the CHECK constraint. Say when the second tap fails in (b) and (c).

<details><summary>Answer</summary>

(a) Both checks read ₹18,000 from the replica; both payouts post; nothing refuses them. Final: 18,000 − 15,000 − 15,000 = **−₹12,000**, and ₹30,000 has left on a final rail.

(b) The API still checks the replica and accepts both taps. The worker then runs `post_journal()`, which locks the row on the primary: the first payout leaves ₹3,000, the second finds ₹3,000 < ₹15,000 and raises `InsufficientFunds`. Final: **₹3,000**. The second tap fails about a second later, in the worker, as a push notification.

(c) The first tap's `hold()` drops available to ₹3,000 in the same transaction that answers it. The second tap's `hold()` would make available −₹12,000, so `available_above_floor` fails and the API answers "insufficient available funds" in about **40 ms**, while the rider is still looking at the screen. Final after the payout posts: **₹3,000**.

</details>

## Check your understanding

1. **What does `max_standby_streaming_delay` control, and what's its default?**

<details><summary>Answer</summary>

On a hot standby, when replaying WAL would conflict with a running query, replay waits up to this long before cancelling the query. The default is 30 seconds. While it waits, the replica falls further behind, which is how payslip queries produced 29.6 seconds of lag.

</details>

2. **What are Kosh's three read classes, and where does each go?**

<details><summary>Answer</summary>

Authoritative reads (anything that decides money) go to the primary. Session-consistent reads go to `replica-app` only if it has replayed the client's last-write LSN, otherwise to the primary. Stale-OK reads (statements, payslips, analytics) go to `replica-reports`, which may lag by minutes.

</details>

3. **What happens if a new engineer adds a "quick withdraw" endpoint that writes postings directly and skips `hold()`?**

<details><summary>Answer</summary>

If it would take an account below its floor, the update to `account_balance` violates `available_above_floor` and the transaction is rolled back. The endpoint fails loudly instead of overdrawing. That's the point of moving the invariant into the database: code paths you haven't reviewed are still protected.

</details>

4. **What happens if the payout workers are down for 20 minutes on salary morning?**

<details><summary>Answer</summary>

Taps still create holds, so available balances drop correctly and no second tap can overdraw. After 15 minutes the unposted holds expire and the money returns to available. Riders see cancelled withdrawals and retry, creating a wave when workers return. Nothing is lost, but alert on hold expiries, not just errors.

</details>

5. **For the balance shown on the home screen, would you read the primary or `replica-app`? Why?**

<details><summary>Answer</summary>

`replica-app` with the LSN token check. The home-screen balance is display, not a decision, so a second of staleness is fine, and polls are most of the read load. The token makes it fall back to the primary only when the rider's own recent write hasn't replayed yet, which gives read-your-writes without loading the primary.

</details>

6. **For a P2P transfer between two Kosh wallets, would you use a hold or a direct locked debit? Why?**

<details><summary>Answer</summary>

A direct locked debit through `post_journal()`: lock both rows in id order, check funds, post, commit, all in a few milliseconds. Nothing external must happen in between, so there's nothing to hold. Holds earn their complexity when the movement depends on something slow or external, like a bank rail or a card network.

</details>

7. **Salary credits: 180,000 in 12 minutes. What rate is that, and what fraction of the 465 money journals a second does it represent?**

<details><summary>Answer</summary>

12 minutes = 720 seconds; 180,000 ÷ 720 = 250 credits a second. 250 ÷ 465 = about 54% of all money journals at the peak. The rest are payouts (140), internal transfers (55) and bill pay (20). Salary credits are the biggest slice, which is why Chapter 3 starts there.

</details>

8. **The invariant query returns 1,149 rows totalling −₹39,01,300. The 9 legacy accounts hold −₹41,300. What's today's new overdraft, and what's the average per new account?**

<details><summary>Answer</summary>

New: ₹39,01,300 − ₹41,300 = ₹38,60,000, which is ₹38.6 lakh, across 1,149 − 9 = 1,140 accounts. Average: ₹38,60,000 ÷ 1,140 = about ₹3,386 per account. That's far lower than the −₹12,000 example, because many second taps were for smaller amounts than the first.

</details>

## Key takeaways

- **A read that decides money is part of the write.** It reads the primary. Route reads by what they decide, not by whether they're a `SELECT`.
- **Replica lag isn't a constant.** On a hot standby, long queries can pause replay for up to `max_standby_streaming_delay`; separate report replicas from app replicas.
- **Never trust a check made elsewhere.** The check and the write belong in the same transaction, on the same database, under the same lock.
- **Put the floor in the database.** A CHECK constraint protects every code path, including the ones written next year.
- **Hold, then post.** Reserve money in the transaction that answers the tap; settle with the slow external system later.
- **Idempotency keys stop duplicate intents, not bad decisions.** Two taps are two intents; only an authoritative check can refuse the second.
- **A bug that becomes public becomes fraud.** Ketan was wrong about the cause and right about what came next.

## What next?

- **Next:** [Chapter 3 · Payday gridlock](#sc-s5-c3). Twelve payroll clients, 1.14 million accounts, a ₹2 fee, and one row that every payout must touch.
- **Deep dive:**
  - [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them)
  - [Read-your-writes in the System Design interview bank](#sd-interview-tier2/h-q20-a-user-posts-something-refreshes-and-it-s-gone-explain-replication-lag-and-how-you-d-give-read-your-writes-consistency)
  - [Pending, held and available balances](#fin-ledger/h-pending-held-and-available-balances)
  - [Fraud velocity checks and risk scores](#fin-compliance/h-fraud-velocity-checks-and-risk-scores)
- **Challenge the team:**
  - A rider's employer pays salary at 09:00 and the rider's rent is debited by a standing instruction at 09:00:01. Which read class does the standing instruction use, and what should happen if the salary credit hasn't committed yet?
  - Your auditor asks you to prove that no money decision in the last month read a replica. What would you log today so you can answer that question in a year?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [The series map](#sc-story)

## Sources

- PostgreSQL documentation, *Hot standby* (query conflicts, `max_standby_streaming_delay`, `hot_standby_feedback`): https://www.postgresql.org/docs/current/hot-standby.html
- PostgreSQL documentation, *Replication settings* (`synchronous_commit` levels, standby settings): https://www.postgresql.org/docs/current/runtime-config-replication.html
- PostgreSQL documentation, *Log-shipping standby servers* (asynchronous by default, synchronous replication): https://www.postgresql.org/docs/current/warm-standby.html
- PostgreSQL documentation, *Monitoring statistics* (`pg_stat_replication`, `replay_lag`, `sync_state`, `pg_stat_database_conflicts`): https://www.postgresql.org/docs/current/monitoring-stats.html
- PostgreSQL documentation, *SELECT* (`FOR UPDATE`, `SKIP LOCKED`): https://www.postgresql.org/docs/current/sql-select.html
- TigerBeetle, *Two-phase transfers* (pending, post, void, timeout): https://docs.tigerbeetle.com/coding/two-phase-transfers/
- GitHub, *October 21 post-incident analysis* (unreplicated writes and a long recovery): https://github.blog/2018-10-30-oct21-post-incident-analysis/
