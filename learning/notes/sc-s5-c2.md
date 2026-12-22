---
title: Kosh · Ch 2 · The replica said yes
track: The Scale Chronicles
date: 2026-12-15
summary: On Kosh's first salary day, 180,000 riders see their pay and tap withdraw. A shortcut in the payout code checks the money on a read replica (a copy of the database) that is 29.6 seconds behind. The database has no lower limit, so 1,140 accounts go below zero by ₹38.6 lakh. The fix is checks on the primary, holds, a CHECK constraint and reads split by what they decide.
---

Kosh now pays salaries, and everyone wants their money at the same moment. This chapter shows why a copy of the database mustn't decide who can withdraw.

## Learning objectives

After reading this page, you'll be able to:

- Explain why a money decision mustn't read from a replica.
- Describe why a replica can fall behind.
- Hold money before sending it, so a second tap fails.
- Put the overdraft rule inside the database.
- Sort reads by how fresh they need to be.

## In short

Here's the whole chapter in brief. A **hold** is money set aside so it can't be spent twice.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

It is three months after Chapter 1. Kosh now pays the salaries of 180,000 delivery riders for its first payroll client. At 09:00 on the 1st, the riders see their pay and tap **Withdraw**.

What went wrong:

- To save CPU, every read in the app now goes to a read replica (a copy of the database used only for reading). This includes the check that decides if a withdrawal is allowed.
- Payslip reports on that replica make it pause copying changes for up to 30 seconds. So the replica falls 29.6 seconds behind.
- A rider with ₹18,000 withdraws ₹15,000. The replica still says ₹18,000, so the second tap is allowed too.
- The payout worker does not check the money again ("the API already checked").
- Nothing in the database stops a balance going below zero.
- By 11:30, 1,140 accounts are overdrawn (below zero) by ₹38.6 lakh. The money left on an instant rail (instant bank payment system), so it cannot be called back.

The fix:

- Decisions about money use only the primary (main) database.
- A hold (money set aside) the moment the rider taps.
- A CHECK constraint (a database rule), so the database refuses any overdraft.
- Reads split into three types.
- Two replicas with opposite settings.

| Scale card | Value |
|---|---|
| Accounts | 212,000 (140,000 active on salary day) |
| Peak RPS | 3,900 (465 money journals a second) |
| Data | 38 GB |
| Latency target (latency means response time) | Balance p99 300 ms; payout API p99 800 ms |
| Monthly cost | ₹6.8 lakh, about $8,100 (illustrative) |

> **Related tracks:** [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them) · [Read replicas: take the reading elsewhere](#db-postgres-scale/h-read-replicas-take-the-reading-elsewhere) · [Pending, held and available balances](#fin-ledger/h-pending-held-and-available-balances) · [The outbox: make it one write](#messaging-outbox/h-the-insight-make-it-one-write)

## Words you need

| Word | Simple meaning |
|---|---|
| Primary | The main database. All writes go here. |
| Replica / standby | A copy of the primary. It can answer reads. |
| Replica lag | How far behind the copy is, in time |
| Stale | Old, not the latest |
| WAL | The database's log of all changes. The replica copies it. |
| Replay | The replica applying those logged changes to itself |
| Overdraft | A balance that goes below zero |
| Hold | Money set aside for a payment that is not finished yet |
| CHECK constraint | A rule the database enforces on every row |
| Payout | Sending money from a wallet to a bank account |
| Instant rail | A bank system that sends money at once, with no undo |
| Idempotency key | A unique ID that lets the server spot a repeat |
| Outbox | A table of "messages to send", saved with the money change |
| Celery worker | A program that runs background jobs |
| LSN | A position number in the database's change log |
| Lock | "I am changing this row. Others must wait." |

## Previously on Kosh

A short recap of the missing money comes first.

In [Chapter 1](#sc-s5-c1), two `UPDATE`s saved separately and a slow SMS gateway destroyed ₹1,89,200. A fix script then created ₹18,400. Kosh rebuilt itself on a double-entry journal that is never edited:

- one transaction per money movement;
- idempotency keys created on the phone;
- corrections only as signed reversals.

One thing was left undone. 212 accounts were still below zero after the rebuild, so the balance CHECK constraint could not be added. Ticket **KOSH-212** went into the to-do list. The check for enough money lived only inside `post_journal()`.

Then Arvind added a read replica "for statements". It was 6.8 seconds behind during a report batch. Nobody minded. And Padma signed **client P-0042**: 180,000 riders are paid into Kosh from the 1st, with "Instant withdraw to any bank" on day one.

## 1 · The scene and the scale numbers

It's salary day, just before nine. Note how quickly Kosh has grown.

**The 1st, 08:55. A small rented floor in Andheri.**

Kosh has moved office twice in three months. The new floor has a real meeting room, a wall screen and a coffee machine. Jaya, now full-time, has already labelled it "reconciled daily".

Ketan Sinha, Head of Fraud and Risk, joined two weeks ago from a bank's fraud team. Out of habit, he sits facing the door.

The wall screen shows a counter: **P-0042 SALARY FILE · 0 / 180,000 credited**. On the speakerphone is P-0042's HR head. She has told 180,000 riders that their pay will be in Kosh at 09:00 and can be withdrawn "in seconds". Padma promised her this herself.

At 08:55 the file is accepted. Credits start being written at 250 a second. At 09:00 the riders' phones start buzzing, and 58,000 of them open the app at the same time.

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
| Bandwidth (network traffic) | about 120 Mbit/s | API 3,900 × 2 KB = 7.8 MB/s, about 62 Mbit/s; statements 40 × 180 KB = 7.2 MB/s, about 58 Mbit/s |
| Latency SLA | Balance p50 35 ms, p95 120 ms, p99 300 ms; payout API p99 800 ms | |
| Availability target | 99.9% | 43.8 minutes a month |
| Database | Primary made bigger (scaled up) from 8 to 32 vCPU (virtual processors) in month 5 (46% CPU at 09:05); replica 16 vCPU | |
| Team | 14 | |
| Monthly cost | ₹6.8 lakh, about $8,100 (illustrative) | |

Look at how the traffic splits:

- Of 3,900 requests a second, 3,420 are reads.
- Of the 480 writes, 465 move money.
- Of all the reads, only about 215 a second actually *decide* anything about money. These are the money checks behind payouts, transfers and bill pay.

That small part is the hard part. It is 6% of the traffic and 100% of today's risk.

**The business goal.** P-0042 is a trial client. Eleven other payroll clients are waiting to see how the 1st goes. If salary morning works, Kosh grows five times next quarter. If it does not, P-0042's HR head already has a competitor's phone number.

## 2 · The architecture before it breaks

This shows the changes made to save the main database some work.

In month 5 the primary reached 70% CPU on a Monday morning. Arvind did two sensible things. He made it bigger, from 8 to 32 vCPU.

And he added a Django database router (code that picks which database to use) that sends **every** read to the replica. CPU fell to 40%. It was a good week.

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

**The main payout path**, built by Subhash last month:

1. The rider taps **Withdraw ₹15,000**. The app sends an idempotency key, as Chapter 1 taught.
2. `kosh-api` calls `get_available_balance()`. The router sends it to **the replica**.
3. If the replica says there is enough, the API adds a `payout_request` row on the primary and returns "Processing".
4. A Celery worker picks it up and calls `post_payout()`. This is a shortcut that writes the journal (debit the customer, credit `900002 H-PAYOUT-CLEARING`) **without** `post_journal()`'s money check, because "the API already checked".
5. The worker calls the sponsor bank's instant rail. Instant push payments are final. Once sent, the bank cannot pull them back ([the Finance Domain track explains push rails](#fin-payments/h-bank-rails-how-money-moves-without-a-card)).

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

The idempotency key does nothing useful here. Each tap is a real new request with a new key. Keys stop *one* request from happening twice. They cannot stop two requests that the data should never have allowed.

## 3 · The mistake and the war room

Riders start to withdraw. See how three sensible decisions meet.

### The mistake

Three sensible decisions met on salary morning, and the system allowed the result.

- **"All reads go to the replica"** was the right way to save CPU in month 5. Nobody had written down that some reads *decide money*, so the router could not know.
- **The shortcut trusted a check done somewhere else.** Subhash copied a pattern from the transfers code and deleted the money check because it was "duplicated". The reviewer agreed. In Chapter 1, the check and the write were in one transaction. Here the check was in one process on one database. The write was in another process on another database, seconds later.
- **Nothing in the database protected against this.** KOSH-212, the CHECK constraint on balances, was still on the to-do list.

The replica was also slower than anyone expected, for a documented reason:

- On a hot standby, a change from the primary may remove old row versions that a running query still needs. This is a *conflict*.
- PostgreSQL then pauses replay for up to `max_standby_streaming_delay` (30 seconds by default) before it cancels the query.
- On salary morning, 250 credits a second kept changing `account_balance` rows on the primary.
- At the same time, 40 payslip queries a second ran long scans on the replica.
- Replay kept pausing. The lag went up and down like the teeth of a saw, up to 29.6 seconds.

Mallika's runbook (written steps for an alert) for replica lag said: *"Impact: statements may be delayed. Low urgency."* That was true when the runbook was written.

### Live incident timeline

| Time | Event |
|---|---|
| 08:55:00 | P-0042 salary file accepted: 180,000 credits, written at 250 a second |
| 09:00:30 | Payslip creation starts 40 statement jobs a second on the replica |
| 09:02:00 | `replay_lag` 4.1 s |
| 09:06:02 | Alert: `PG replica lag > 10s (kosh-db-replica-1) = 18.2s`. Mallika accepts it. The runbook says "statements only" |
| 09:09:00 | Lag 29.6 s; payouts at 140 a second |
| 09:14:00 | Jaya's check during the day: `customer balances below zero: 214` (9 old + 205 new) |
| 09:18:00 | Ketan: "Same accounts, two withdrawals in seconds. This is a ring." (a fraud group) |
| 09:23:00 | Mallika opens the incident and starts her timer |
| 09:31:00 | Overdrawn accounts: 640, ₹19.8 lakh |
| 09:41:00 | A Telegram post: "Kosh glitch: tap withdraw twice". People start double tapping on purpose |
| 09:44:00 | Padma: "Are we paying out money we don't hold? Yes or no." Vimala: "Yes." Padma: "Then stop paying." |
| 09:52:00 | Kill switch (emergency off switch): instant payouts paused |
| 10:20:00 | Urgent fix: the worker calls `post_journal()`, which checks the money on the primary with the row locked (`FOR UPDATE`) |
| 10:40:00 | Payouts start again at a 50% rate limit; balance checks use the primary |
| 11:30:00 | Final count: **1,140 accounts overdrawn, ₹38.6 lakh** |

### The war room

```plaintext
#inc-0011-salary-overdrafts   (created 09:23 by mallika.deshpande)

[PagerDuty] TRIGGERED  INC-0011  PG replica lag > 10s (kosh-db-replica-1) = 18.2s
  service: kosh-db   urgency: low   runbook: "Impact: statements may be delayed"
  09:06:02 triggered · 09:06:40 acked by mallika.deshpande

jaya.pandit        09:14  Check during the day: 214 customer balances below zero. 9 are the old
                          KOSH-212 accounts. 205 are new since 09:00. All riders, all payouts.
ketan.sinha        09:18  Same accounts, two withdrawals in seconds. Same amounts. This is a
                          fraud ring. Freeze the accounts.
mallika.deshpande  09:23  Clock's running: 00:00. What we know: 205+ new overdrafts, all on
                          payouts, replica lag 29 s. What we think: two ideas, Ketan's ring
                          and old data reads. What we do: Jaya keeps counting, Vimala and
                          Subhash follow one payout from start to end, Ketan gets device data.
arvind.kamath      09:24  router sends reads to the replica. if it's lag I can add an exception
                          for balance reads. it's one UPDATE to the settings file.
vimala.ranganathan 09:25  Before anyone changes anything: which database did the money check
                          for those 205 run on?
subhash.mishra     09:27  …the replica. and the worker doesn't check again. I wrote that bit.
                          the API already checked, so I thought
vimala.ranganathan 09:27  You thought what the code told you. Keep tracing.
mallika.deshpande  09:29  For the record, the lag alert fired at 09:06. The runbook said
                          "statements only". I accepted it. The runbook is now wrong.
mallika.deshpande  09:30  The replica isn't lying. It's just telling us old news.
jaya.pandit        09:31  640 accounts, ₹19.8 lakh. Every one is a rider. All the money went to
                          the rider's own bank account.
ketan.sinha        09:42  Telegram: "Kosh glitch: tap withdraw twice". 1,400 views. Now it is
                          a ring, even if it was not one at 09:18.
padma.chatterjee   09:44  Are we paying out money we don't hold? Yes or no.
vimala.ranganathan 09:44  Yes.
padma.chatterjee   09:44  Then stop paying.
mallika.deshpande  09:45  The kill switch needs a deploy. The flag is not connected to payouts.
                          7 min.
padma.chatterjee   09:46  Do it. I'll call P-0042's HR head myself.
```

Padma puts her phone down and taps the brass *tijori* paperweight twice. Then she picks the phone up again to make the hardest call of her year.

## 4 · Live debugging

The team measures the damage first. Then they trace one payment from start to end.

**09:25 to 10:15, the meeting room.** Mallika's timer is on the wall screen next to Jaya's overdraft counter.

### Step 1 · The invariant query

First, measure the size of the problem. An invariant is a rule that must always be true. Jaya runs the query that should always return zero rows:

```sql
SELECT count(*), sum(posted_paise) / 100 AS rupees
  FROM account_balance JOIN ledger_account USING (account_id)
 WHERE kind = 'customer' AND posted_paise < 0;

 count |   rupees
-------+-------------
  1149 | -3901300.00
```

This is the final count at 11:30: 1,140 new accounts plus the 9 old KOSH-212 accounts (₹41,300). The new ones add up to ₹38,60,000, which is ₹38.6 lakh.

### Step 2 · How far behind is the replica?

On the primary:

```sql
SELECT application_name, replay_lag, sync_state FROM pg_stat_replication;

 application_name |   replay_lag    | sync_state
------------------+-----------------+------------
 replica-1        | 00:00:27.812044 | async
```

`replay_lag` is how long it takes before the replica has applied and can show what the primary saved. `async` (asynchronous) means the primary never waits for the replica. On the replica:

```sql
SELECT datname, confl_snapshot, confl_lock, confl_bufferpin
  FROM pg_stat_database_conflicts WHERE datname = 'kosh';
--  kosh | 1,912 | 0 | 14       (09:00: 0 | 0 | 0)

SELECT count(*), max(now() - query_start) FROM pg_stat_activity
 WHERE state = 'active' AND application_name = 'payslip-gen';
--  64 | 00:00:41
```

The number of snapshot conflicts keeps going up. Replay keeps needing to remove old row versions that a payslip query can still see. Each time, replay waits up to 30 seconds, cancels the query, catches up, and meets the next one. The lag graph looks like saw teeth, each just under 30 seconds.

### Step 3 · Trace one payout end to end

Subhash gets the trace (step-by-step record) for one overdrawn rider:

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

The taps were twelve seconds apart. Both checks read ₹18,000 from the replica. The replica had the salary credit (from 08:59) but not yet the first withdrawal (from 09:07:41).

The rider's screen also read from the replica and still showed ₹18,000. So the rider thought the first withdrawal had failed and tapped again. Each payout was its own request with its own idempotency key.

So nothing removed it as a duplicate, and that was correct.

> **Wait, why this?** *"Why not just make the replica synchronous, so it is never behind?"* — Subhash Mishra
>
> **Reasoning and trade-offs** (Vimala):
> - PostgreSQL can do it. With `synchronous_commit = remote_apply`, every commit waits until the replica has applied it and queries can see it. Then a read on the replica after a commit sees that commit.
> - But you pay on **every write**. Each of the 465 money journals a second waits for a network round trip plus the replica's replay. The payslip conflicts also stay. Now they stop the *primary's* commits, because the primary is waiting for replay.
> - If that replica stops or dies, commits on the primary wait. The docs say clearly they "may never be completed" until it returns or the settings change. The ledger would then depend on the health of a reporting server.
> - The bug is a routing bug: a money decision read the wrong copy. Fix the routing. Do not try to remove all delay between servers.
> - *When the other choice is better:* when you really need every replica to give current data on every read. You must also accept the extra delay and have dedicated replicas that run nothing heavy. Chapter 5 pays that price on purpose, for a different reason.

### Step 4 · Correlation

Mallika puts two graphs on top of each other: overdrafts per minute (from Jaya's query, run again every minute) and `replay_lag`.

```plaintext
minute   replay_lag(max)  overdrafts/min   second-tap gap (median, max)
09:02        4.1 s              6            3 s,  4 s
09:05       14.0 s             31            9 s, 14 s
09:09       29.6 s             58           11 s, 29 s
09:20       27.8 s             61           11 s, 27 s
09:35       28.9 s             57           12 s, 29 s
correlation(lag, overdrafts/min) = 0.94
```

Correlation (how closely two things move together) is 0.94, which is very high. Every second tap happened inside the lag time. None happened after it.

The time between the first and second payout has a median (middle value) of 11 seconds and a maximum of 29. This is a person looking at an old balance, waiting, and trying again.

### Step 5 · The control group

If old reads are the cause, a path that reads the primary should have no problem. This is the control group (the unaffected group used for comparison). Internal transfers (55 a second) still go through `post_journal()`. It checks the money on the primary with the row locked (`FOR UPDATE`):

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

Zero. It was the same database, the same customers, the same morning and the same router from Arvind. The only difference is where the check ran.

### Red herring: "A fraud ring"

Ketan reacts as a fraud expert, and his evidence is not bad: the same accounts, two withdrawals in seconds, the same amounts. He asks for device data, and Vimala asks for it too:

```plaintext
overdrawn accounts (1,140)
  usual device (seen ≥ 30 days) ............... 1,103
  usual cell area (home or delivery zone) ..... 1,103
  new beneficiary added today ................. 0     (all payouts to own registered bank)
  repeat-tap gap: min 8 s, median 11 s, max 29 s (human speed)
  first tap before 09:41 ...................... 1,103
  first tap after the Telegram post (09:41) ... 37    (new devices: 22, repeat taps: 3–6 each)
```

For 1,103 accounts, there is no fraud ring. There are no new devices, no mule accounts (accounts used to pass on stolen money) and no new receivers. These are riders sending their own salary to their own bank twice, because the screen showed old data. **Ruled out as the cause.**

But the last line matters. After 09:41, 37 accounts tapped three to six times, from new devices, after a public post. Those were on purpose, ₹4.1 lakh in total.

Ketan was wrong about the cause and right about what happened next. Once a bug like this is public, people use it for fraud within minutes. He will say this in every chapter from now on, and he will be right.

### Red herring: "Celery ran the payout twice"

Subhash has his own idea. Celery uses Redis to hand out tasks. If a worker does not confirm a task in time, the task is sent again. So maybe each payout ran twice.

```sql
SELECT count(*) AS payouts, count(DISTINCT idem_key) AS keys,
       count(DISTINCT celery_task_id) AS tasks
  FROM payout_request WHERE account_id IN (SELECT account_id FROM overdrawn_today);

 payouts | keys | tasks
---------+------+-------
    2380 | 2380 |  2380
```

Every payout request has its own idempotency key from the phone and its own task. No task ran twice. There were two requests, and each ran once. **Ruled out.** (Subhash still adds a note to his Why Book about removing duplicate tasks: "redelivery is real, just not today".)

### The root cause

A money decision read a replica that was up to 29.6 seconds behind. The worker that moved the money did not check again. The database had no lower limit to refuse the result. Then a public post turned the bug into a way to steal.

| Cause | Accounts | Amount |
|---|---|---|
| Check on an old replica, no database limit, honest second tap | 1,103 | ₹34.5 lakh |
| Deliberate misuse after the 09:41 post | 37 | ₹4.1 lakh |
| **Total** | **1,140** | **₹38.6 lakh** |

## 5 · The two-phase fix

Phase A stops instant payouts. Phase B moves every money decision to the true data.

> [!IMPORTANT]
> A read that decides money is part of the write. It must use the primary database.

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 09:52 | Kill switch on instant payouts (a 7-minute deploy, because the flag was not connected) | 14,000 riders blocked for 48 minutes. Angry posts. P-0042's HR head calls. |
| 10:05 | Router exception: every `account_balance` read, including polls, goes to the primary | Primary CPU rises from 46% to 61%. Rough, but safe. |
| 10:12 | Pause payslip creation and queue it | Payslips are 3 hours late |
| 10:20 | The worker calls `post_journal()`, with the money check under a lock. The shortcut is deleted. | All debits use one code path again |
| 10:40 | Payouts start again at a 50% rate limit | The waiting withdrawals are cleared by 11:25 |
| Day 2 | Collections (getting money back): holds on future credits for 1,140 accounts; 37 sent to Ketan's team | Estimated loss ₹6.2 lakh (illustrative) |

The urgent fixes made at 10:05 and 10:20:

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

From 10:40, a second tap still *starts* a payout request. But the worker refuses it, with the row locked on the primary. A second later the rider gets "Withdrawal failed: insufficient funds", and the balance does not go below zero.

This is safe but ugly. Phase B makes it fail at the moment of the tap.

### Phase B · The permanent fix

**Design goals** (Vimala, writing on the meeting-room glass):

1. **Money is decided only on the true, current data.** No replica, no cache, no "the API already checked".
2. **The database refuses an overdraft**, whatever code asks.
3. **A withdrawal sets the money aside the moment the rider taps.** So the second tap fails at once, and no lock is held during a network call.
4. **Replicas still do most of the reading,** but each read knows what it is for.
5. **Every extra action is reliable**: if the money moved, the message and payslip will happen, as far as the outbox can promise.

**1. Close KOSH-212: a lower limit in the database.** The balance table gets a held amount, a floor (the lowest allowed value) and a constraint:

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

- The 9 old accounts and today's 1,140 get a floor equal to their current negative balance.
- A nightly job moves each floor up towards zero as money arrives (`floor_paise = GREATEST(floor_paise, LEAST(0, posted_paise - held_paise))`). So these accounts recover and can never go lower.
- Every other customer account has a floor of 0.
- House accounts get floors set by company policy. `900010 H-POOL-SPONSOR` copies an asset (money the bank holds). In Kosh's system, where credits count as positive, its balance is negative on purpose, so its floor is set at the minimum.

Now an overdraft is not just a bug in someone's Python. It breaks a database rule (`SQLSTATE 23514`), and the transaction is not saved.

**2. Hold, then post or void (cancel).** This is the two-phase pattern [the Finance Domain track explains as pending, held and available balances](#fin-ledger/h-pending-held-and-available-balances). TigerBeetle's pending transfers have the same shape: they set an amount aside and later post or void it. They can also have a time limit, after which the amount comes back.

**2. Hold, then post or void.** This is the two-phase pattern [the Finance Domain track explains as pending, held and available balances](#fin-ledger/h-pending-held-and-available-balances). It has the same shape as TigerBeetle's pending transfers. Those reserve an amount and are later posted or voided. They have an optional timeout after which the amount returns.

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

The rest of a hold's life:

- `void_hold()` frees the held amount if the rider cancels, or a fraud check says no before sending.
- An expiry job marks a hold `expired` after 15 minutes if no worker posted it, and gives the money back to `available`. It uses `FOR UPDATE SKIP LOCKED`, so several workers can share the job.
- After `post_hold()`, the money stays in `H-PAYOUT-CLEARING` until the rail confirms. If the rail clearly fails, a reversal gives the money back to the customer. If the result is unknown, ask the rail for the status. Never send again.

- `void_hold()` releases the held amount if the rider cancels or a fraud check declines before sending.
- An expiry job marks holds `expired` after 15 minutes if no worker ever posted them. It gives the money back to `available`. It uses `FOR UPDATE SKIP LOCKED` so several workers can share it.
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

> **Wait, why this?** *"Why a hold at all? The worker now checks on the primary under `FOR UPDATE`. Isn't that enough?"* — Arvind Kamath
>
> **Reasoning and trade-offs** (Vimala):
> - **Timing.** The 10:20 fix decides in the worker, a second or more after the tap. Until then, the rider's screen says "Processing" and the available balance still shows the full ₹18,000. A hold lowers `available` in the same transaction that answers the tap. So the second tap fails in 40 ms with a clear message.
> - **Locks and networks.** The payout itself is slow and uses an outside system. With a hold, no row is ever locked while calling the rail. `hold()` and `post_hold()` each take only a few milliseconds.
> - **Honest balances.** Statements and the balance screen can show "₹15,000 on hold" instead of acting as if nothing happened.
> - **Cost:** a new table, an expiry job, and three states to test. Expiring holds are a new kind of failure to watch.
> - *When the other choice is better:* for an instant transfer inside Kosh, like P2P (person to person) between two wallets. There, a direct locked debit is simpler and better. There is nothing to wait for, so there is nothing to hold.

**3. Three types of read.** Every read in the code is now labelled with what it is for:

| Class | Goes to | Examples |
|---|---|---|
| **Authoritative** (must be the true value) | Primary, always | Money checks, holds, anything that decides money |
| **Session-consistent** (a user sees their own writes) | `replica-app` if it already has this user's last write, otherwise the primary | Balance screen, history just after your own payout |
| **Stale-OK** (old data is fine) | `replica-reports` | Statements, payslips, analytics |

Session consistency uses an LSN (log sequence number) as a token. It says how far the database's log had reached after the user's last write. This is one form of the read-your-writes fix (you always see your own changes) [that the System Design track describes](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them):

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

**4. Two replicas with opposite settings.** One replica cannot stay fresh and also run long reports well. So Kosh runs two:

```ini
# replica-app: short queries only, must stay fresh
max_standby_streaming_delay = 1s     # cancel a conflicting query after 1 s, keep replaying
hot_standby_feedback = on            # ask the primary not to clean up rows we still need

# replica-reports: long queries welcome, may fall behind
max_standby_streaming_delay = 300s   # let reports finish; lag of minutes is fine here
hot_standby_feedback = off           # don't bloat the primary for a report
```

`hot_standby_feedback` stops most cleanup conflicts. The cost is that the primary's tables may grow with old rows (bloat). So it is on only for the replica that runs short queries.

**5. Reliable background work: the outbox.** Chapter 1 left a debt: with `on_commit`, the SMS is lost if the process dies between commit and queuing. Now every money transaction writes an `outbox_event` row in the same transaction, as you saw in `hold()` and `post_hold()`.

A poller (a job that keeps checking the table) sends them out:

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

`SKIP LOCKED` skips rows that another worker has locked. The PostgreSQL docs warn that it gives "an inconsistent view of the data". That is fine for a queue table and wrong for anything else.

Messages and payslips now run as queued jobs with rate limits, so salary-morning payslips cannot flood anything. An outbox delivers each event at least once, so the receivers remove repeats using `event_id` ([the Messaging track explains why](#messaging-outbox/h-the-insight-make-it-one-write)).

**6. Redis: sessions and rate limits. Never balances.** Arvind suggests "cache balances in Redis". Section 6 answers this.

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

**The practice test.** Two weeks later, the team replays salary morning on a copy of production at 1.5× the load (5,850 RPS), with payslip jobs at full speed:

- **0 overdrafts.** 2,310 second taps got "insufficient available funds" in 40 ms.
- Primary CPU 58%. The rough 10:05 exception is removed, and polls are back on `replica-app`.
- Balance p99 210 ms, inside the 300 ms target.
- `replica-reports` lag reached 41 seconds at most, with no effect on money. `replica-app` lag stayed under 1.2 seconds.

## 6 · Wait, why this? Rapid-fire questions

The team asks about caches, fraud rules and why to keep replicas.

### Q1. Why not cache balances in Redis and take the load off Postgres?

*Asked by Padma Chatterjee.*

**Reasoning and trade-offs:** A cache is just another copy, with weaker promises than the replica that just cost ₹38.6 lakh.

- It is updated after the database: sometimes late, sometimes never (if removing the old value fails).
- When it switches to a backup server, it can lose recent writes.
- For *showing* a balance, that is acceptable if the screen says "as of 09:07:41".
- For a *decision*, it is today's bug again, hidden in a new place.

The 2,900 polls a second are better served by `replica-app` with an LSN check. It is at most a second old and knows when it is behind.

*When the other choice is better:* screens that are read a lot and decide nothing, at a much bigger size. An example is a home-screen balance widget checked every few seconds by millions. It needs a clear "as of" time and no code allowed to decide from it.

### Q2. Why not just add a fraud rule that blocks two withdrawals within 30 seconds?

*Asked by Ketan Sinha.*

**Reasoning and trade-offs:** This treats the sign of the problem, not the cause.

- Honest riders split withdrawals within seconds (₹10,000 to their own bank, ₹5,000 to a family member's). The rule would block real money on salary morning, the worst time.
- Replica lag does not stop at 30 seconds. On a worse day it could be 60.
- The real bug stays: a debit decided on old data with no lower limit behind it.

First enforce the rule in the database. Then keep velocity rules (limits on how often or how fast) for real fraud patterns, such as many accounts paying one new receiver. For more, see [the Finance Domain track covers velocity checks](#fin-compliance/h-fraud-velocity-checks-and-risk-scores).

*When the other choice is better:* as a short-term brake while the real fix is being released. It also suits truly risky cases (new device plus new receiver plus large amount), where blocking an honest customer for a minute is a fair price.

### Q3. If every money decision goes to the primary, why keep replicas at all?

*Asked by Subhash Mishra.*

**Reasoning and trade-offs:** Because only about 6% of reads decide money.

- Polls, history and statements are well over 85% of read traffic. None of them need the primary if you route reads by type.
- Replicas also take the long report queries. Otherwise those would compete with money writes for CPU and memory (buffer cache).
- Each replica is also a ready copy for disaster recovery. It is an async copy, and Chapter 5 shows that this is not the same as zero data loss.
- The cost is the routing code and two more servers to run.

*When the other choice is better:* below about 1,000 RPS, one well-sized primary is simpler, has no lag to think about, and is usually enough.

### Q4. Why lower `max_standby_streaming_delay` instead of just turning on `hot_standby_feedback` everywhere?

*Asked by Mallika Deshpande.*

**Reasoning and trade-offs:** They solve the conflict from opposite sides.

- `hot_standby_feedback` tells the primary not to remove old rows that the replica's queries still need. This prevents most conflicts. But dead rows pile up on the primary, in the same tables that take 465 money writes a second.
- A low `max_standby_streaming_delay` keeps replay moving by cancelling conflicting queries quickly. That is fine for 5 ms balance reads and terrible for a 40-second payslip.

One replica cannot serve both kinds of work, so split them:

- a fresh replica with short queries, feedback on and a 1-second delay;
- a reports replica with feedback off and a 300-second delay, allowed to fall behind.

*When the other choice is better:* if the replica does only one kind of work, one setting is enough. Pick the one that fits that work.

## 7 · The cliffhanger

The next salary day goes well. Something else is already on the way.

**Five weeks later. A Thursday, 16:10.**

The second salary day went well: 0 overdrafts, 0 payslip delays, and a thank-you voice note from P-0042's HR head. Padma played it twice in the all-hands (whole company meeting).

Mallika has rewritten the replica-lag runbook. She has removed a mystery alert called `replica_ok_v0`, which turned out to check only that the replica *existed*. Subhash's Why Book has 40 pages. Jaya has added a tab for daytime checks to `RECON_FINAL_v7_REALFINAL.xlsx` and refuses to rename the file.

Product has two launches for next quarter: a **₹2 fee per instant payout**, and twelve more payroll clients. On Thursday afternoon, Subhash runs a load test (a test with heavy traffic) of the new fee. There are 300 payouts a second, and each now has a third posting: ₹2 to the fees account.

```plaintext
load test: payouts 300/s + fee ₹2 per payout (from the 1st)
row 900001 H-FEES-INCOME   lock wait p99 177 ms   waiters 41
row 700042 P-0042 employer  lock wait p99 95 ms during salary batch (250/s)
```

Subhash frowns at the first line. Forty-one transactions are waiting for a single row. "That's just the test causing it, right? Three hundred a second is a lot."

"It's a lot today," Vimala says, and keeps looking at the screen.

Padma walks in with a printed list and puts it on the table. "Twelve payroll clients. Signed. The 1st of next quarter. That's **1.14 million accounts** on one salary morning. And the ₹2 fee starts the same day."

Arvind looks at the list, then at the load test. "Postgres can do that," he says. "It's one more INSERT."

Vimala takes a marker and starts drawing a T-account on the meeting-room glass. It has one row on the credit side, and forty-one arrows pointing at it.

**→ Next: [Chapter 3 · Payday gridlock](#sc-s5-c3)**

## The maths, step by step

This section works out traffic, the replica delay and the money lost.

**1. Accounts and DAU.** 180,000 + 32,000 = **212,000**. Salary-day DAU 140,000 ÷ 212,000 = **66%**.

**2. Reads.**
- Balance polls: 58,000 users online at once ÷ 20 s = **2,900 a second**.
- Total: 2,900 + 380 + 40 + 100 = **3,420**.

**3. Writes and money journals.**
- Salary credits: 180,000 ÷ 720 s (12 minutes) = **250 a second**.
- Writes: 250 + 140 + 55 + 20 + 15 = **480**.
- Money journals: 250 + 140 + 55 + 20 = **465**.
- Peak: 3,420 + 480 = **3,900 RPS**.
- Read:write: 3,420 ÷ 480 = **7.1:1**.
- Reads that decide money: checks for payouts, transfers and bill pay. 140 + 55 + 20 = 215 a second. 215 ÷ 3,420 = **6% of reads**.

**4. Bandwidth.**
- API: 3,900 × 2 KB = 7.8 MB/s × 8 = 62.4 Mbit/s.
- Statements: 40 × 180 KB = 7.2 MB/s × 8 = 57.6 Mbit/s.
- Total: **about 120 Mbit/s**.

**5. Availability.** 99.9% allows 0.1% of about 43,800 minutes a month = **43.8 minutes**.

**6. Decisions made on old data.** Payouts run at 140 a second and the lag is 27.8 s. So the payouts in that window were decided on a replica missing at least 27.8 seconds of the primary's commits: 140 × 27.8 = **3,892**.

Most did no harm, because there was enough money either way. The dangerous ones were second taps by the same rider inside that window.

**7. The rider.**
- Without a hold: ₹18,000 − ₹15,000 − ₹15,000 = **−₹12,000**.
- With a hold: available is ₹18,000 − ₹15,000 = ₹3,000.
- The second tap needs ₹15,000, which is more than ₹3,000.
- The CHECK fails. The final balance is **₹3,000**.

**8. The money.**
- New overdrafts: ₹34.5 lakh (1,103 accounts) + ₹4.1 lakh (37) = **₹38.6 lakh** across **1,140** accounts. That is about ₹3,386 each on average.
- Rule check query: ₹38,60,000 + ₹41,300 (9 old) = **₹39,01,300** across 1,149 rows. ✔
- Speed of overdrafts: at 09:31 there were 640 accounts and ₹19.8 lakh. It nearly doubled again by 11:30.

**9. Lag saw-tooth pattern.** For each conflict, replay pauses for up to `max_standby_streaming_delay` = 30 s. Then it cancels the query and catches up. So lag stays just under 30 s. The highest value seen is **29.6 s**.

**10. Primary CPU.**
- Before: 46% at 09:05 on 32 vCPU.
- 10:05 rough exception (all 2,900 polls a second go to the primary): **61%**. That is about 15 percentage points more, or about 0.5 points per 100 polls a second.
- Practice test at 1.5× with read types: **58%**. Polls are back on `replica-app`, and only about 320 authoritative reads a second (215 × 1.5) go to the primary.

**11. Effect of the kill switch.** 14,000 riders were blocked from 09:52 to 10:40 = **48 minutes**. That is longer than a whole month's allowed downtime of 43.8 minutes, for this one feature.

**12. Effect of faster polling.** One poll every 5 s instead of 20: 58,000 ÷ 5 = **11,600 polls a second**. That is about 3× today's whole peak.

**13. Cost.** ₹6.8 lakh = ₹6,80,000 ÷ ₹84 = **about $8,100 a month (illustrative)**.

## In plain English

The same problem is told as a boy updating a cricket scoreboard.

Think of the boy who changes the numbers on an old manual cricket scoreboard. He is honest and quick, but he is always a few balls behind. When the batter hits a four, he needs some time to climb up and change the number plates.

For the crowd, that is fine. Nobody is harmed by a score that is thirty seconds old. But suppose the umpire used the scoreboard to decide if the batting side had already won. He might end the match too early or too late, and it cannot be undone.

In this comparison:

- Kosh's replica is the scoreboard.
- The balance screen is the crowd. A few seconds' delay is fine if it says "as of".
- The withdrawal check is the umpire. It must look at the real scorebook, the primary, every time.
- The CHECK constraint is the rule that no umpire, however hurried, can declare an impossible score.

Where the comparison fails: the scoreboard boy's delay is easy to see and fairly steady. A replica's lag can jump from half a second to 29 seconds with no warning, when one long report query blocks replay.

And the scoreboard never tells you how old its numbers are unless you ask. The LSN token is how you ask.

## Edge cases and exceptions

These cases show where holds and replicas still need care.

- **Holds that never post.** If the payout worker is down for 15 minutes, every hold expires and the money returns to `available`. That is safe. But riders see "withdrawal cancelled" and many retry at once. Set an alert on the share of holds that expire, not just on errors.
- **Session tokens fall back to the primary.** If `replica-app` falls far behind, every user with a recent write reads from the primary. On a bad salary morning, that moves a lot of load suddenly. Limit it with a rate limit, and show an "as of" balance when the limit is reached.
- **The floor for already-negative accounts only stops things getting worse.** They cannot go lower, but the ₹38.6 lakh is not recovered. Collecting it is a business job, not a database rule.
- **The CHECK protects one row at a time.** It does not cover a rule across several rows, such as a shared limit for two family wallets. That gap is Chapter 4.
- **The outbox delivers at least once, not exactly once.** If a poller crashes after sending and before marking `published_at`, it sends the event again. Every receiver must remove repeats using `event_id`.
- **Instant rails are final.** Nothing in this fix gets back money already sent. The only protection on a push rail is to decide correctly before you send.
- **Making a replica the new primary still loses the lag.** Both replicas are asynchronous. If the primary is lost, the promoted replica is missing any WAL it had not yet received: seconds of saved money movements. In GitHub's 2018 incident, a few seconds of writes not yet copied led to a day of poor service. Kosh will meet this in Chapter 5.

## How to use this in an interview

Use this section to practise explaining fresh reads in an interview.

In interviews, this chapter appears as "you added read replicas and users see old data; what do you do?". It can also be hidden inside "design a wallet with instant withdrawals".

**Things to say:**

1. "Before routing reads, I sort them: which reads *decide* something? Those are authoritative and go to the primary, whatever it costs."
2. "For read-your-writes, I would use a token: the LSN or version of the client's last write. If the replica has not reached it, I read the primary."
3. "A withdrawal should hold the money in the same transaction that answers the request. The outside payout posts or voids the hold later. No lock is held during a network call."
4. "The database enforces the lower limit with a CHECK constraint. So a forgotten code path fails loudly instead of overdrawing."
5. "Replica lag is not fixed. Long queries on a hot standby can pause replay, so I would keep report replicas separate from app replicas."

| Red flag | Strong answer |
|---|---|
| "Reads go to replicas, writes go to the primary." | "Reads that decide money go to the primary. Other reads go to replicas, with a token for read-your-writes and an 'as of' time on screen." |
| "We'll cache the balance." | "A cache is a replica with weaker promises. Fine for showing a value with a time on it, never for decisions." |
| "Make the replica synchronous." | "`remote_apply` makes every commit wait for replay, and a stuck replica stops the primary. Fix the routing first. Pay for synchronous replicas only when you need current data from any replica." |

**Bar-raiser (extra hard) follow-up:** *"Your hold expires after 15 minutes. The worker posts the hold and calls the rail, and the rail times out with no answer. What now?"*

**Answer:** The hold is already posted. So the money is in `H-PAYOUT-CLEARING`, and the customer's available balance is correctly lower. An unknown result is not a failure.

- The worker must **not** send again, because that could pay twice.
- It must **not** reverse, because that could give the money back after it already left.
- It records the payout as "unknown". It asks the rail for the status using its own reference, again and again, waiting longer each time, until it gets a clear answer.
- It posts a reversal only after a clear failure.
- Recon against the bank's statement is the last safety check.

## Mini-challenges

Try these problems to check you understand holds and lag.

> **Mini-challenge:** On salary morning, 58,000 riders keep the app open, and it polls the balance every 20 seconds. How many balance reads a second is that? The product team wants the balance to feel "live" and suggests polling every 5 seconds. What would that do to read traffic, and what would you suggest instead?

<details><summary>Answer</summary>

At one poll per 20 seconds: 58,000 ÷ 20 = **2,900 reads a second**. That is already 74% of the 3,900 RPS peak.

At one poll per 5 seconds: 58,000 ÷ 5 = **11,600 reads a second**. That is 4× the current polls and nearly 3× the whole peak load. All this is to show a number that changes only a few times a month for most riders.

Better choices:
- Push instead of poll. When the balance changes, send an event (from the outbox) by push notification or a light long-lived connection. Refresh only then.
- Change the poll speed as needed: every 20 s normally, every 5 s only for 60 seconds after the rider's own payout, then slower again.
- Serve polls from `replica-app` with an "as of" time.

In all cases, "feels live" really means "fresh after the rider's own action". Read-your-writes already gives that.

</details>

> **Mini-challenge:** At 09:20 on salary morning, payouts run at 140 a second. Every money check reads the replica, and the replica's `replay_lag` is 27.8 seconds. How many payout decisions used a replica that was at least 27.8 seconds behind the primary at that moment? Why did most of them do no harm, and which ones did?

<details><summary>Answer</summary>

Decisions per second × seconds of delay: 140 × 27.8 = **3,892** payouts were being decided on data 27.8 seconds old at any moment.

Most did no harm, because the old data was still true for that rider. The salary credit had arrived, and the rider had made no other withdrawal in the last 27.8 seconds. So "₹18,000 available" was correct.

The harmful ones were a rider's *second* withdrawal inside the lag time. The replica did not yet have the first withdrawal's debit. So it showed the old balance and approved a debit the primary could not cover.

That is why every overdraft had a second tap 8–29 seconds after the first, fully inside the lag. Old data is dangerous only when it is missing your own recent write.

</details>

> **Mini-challenge:** A rider has ₹18,000 after the salary credit and taps "Withdraw ₹15,000" twice, 12 seconds apart, while the replica is 20 seconds behind. Work out the final balance (a) with the morning's code, (b) with the 10:20 fix, and (c) with Phase B, using holds and the CHECK constraint. Say when the second tap fails in (b) and (c).

<details><summary>Answer</summary>

(a) Both checks read ₹18,000 from the replica. Both payouts are posted and nothing refuses them. Final: 18,000 − 15,000 − 15,000 = **−₹12,000**, and ₹30,000 has left on a rail that cannot undo it.

(b) The API still checks the replica and accepts both taps. The worker then runs `post_journal()`, which locks the row on the primary. The first payout leaves ₹3,000. The second finds ₹3,000 < ₹15,000 and raises `InsufficientFunds`. Final: **₹3,000**. The second tap fails about a second later, in the worker, as a push notification.

(c) The first tap's `hold()` lowers available to ₹3,000 in the same transaction that answers it. The second tap's `hold()` would make available −₹12,000. So `available_above_floor` fails, and the API answers "insufficient available funds" in about **40 ms**, while the rider is still looking at the screen. Final after the payout posts: **₹3,000**.

</details>

## Check your understanding

1. **What does `max_standby_streaming_delay` control, and what is its default?**

<details><summary>Answer</summary>

On a hot standby, applying a change may conflict with a running query. Replay then waits up to this long before it cancels the query. The default is 30 seconds. While it waits, the replica falls further behind. This is how payslip queries caused 29.6 seconds of lag.

</details>

2. **What are Kosh's three read types, and where does each go?**

<details><summary>Answer</summary>

- Authoritative reads (anything that decides money) go to the primary.
- Session-consistent reads go to `replica-app` only if it already has the client's last-write LSN, otherwise to the primary.
- Stale-OK reads (statements, payslips, analytics) go to `replica-reports`, which may be minutes behind.

</details>

3. **What happens if a new engineer adds a "quick withdraw" endpoint that writes postings directly and skips `hold()`?**

<details><summary>Answer</summary>

If it would take an account below its floor, the update to `account_balance` breaks `available_above_floor`, and the whole transaction is undone. The endpoint fails loudly instead of overdrawing. That is why the rule is in the database: code you have not reviewed is still protected.

</details>

4. **What happens if the payout workers are down for 20 minutes on salary morning?**

<details><summary>Answer</summary>

Taps still create holds, so available balances go down correctly, and no second tap can overdraw. After 15 minutes the holds that were not posted expire, and the money becomes available again. Riders see cancelled withdrawals and retry, so many requests arrive at once when workers return.

Nothing is lost, but set an alert on expired holds, not just on errors.

</details>

5. **For the balance on the home screen, would you read the primary or `replica-app`? Why?**

<details><summary>Answer</summary>

`replica-app`, with the LSN token check. The home-screen balance is only shown, not used to decide anything, so one second of delay is fine. Also, polls are most of the read load.

The token sends the read to the primary only when the rider's own recent write is not on the replica yet. This gives read-your-writes without loading the primary.

</details>

6. **For a P2P transfer between two Kosh wallets, would you use a hold or a direct locked debit? Why?**

<details><summary>Answer</summary>

A direct locked debit through `post_journal()`: lock both rows in id order, check the money, post and commit, all in a few milliseconds. No outside system is needed in between, so there is nothing to hold.

Holds are worth the extra work when the movement depends on something slow or outside, like a bank rail or a card network.

</details>

7. **Salary credits: 180,000 in 12 minutes. What rate is that, and what share of the 465 money journals a second is it?**

<details><summary>Answer</summary>

12 minutes = 720 seconds. 180,000 ÷ 720 = 250 credits a second. 250 ÷ 465 = about 54% of all money journals at the peak. The rest are payouts (140), internal transfers (55) and bill pay (20). Salary credits are the biggest part, which is why Chapter 3 starts there.

</details>

8. **The rule check query returns 1,149 rows with a total of −₹39,01,300. The 9 old accounts hold −₹41,300. What is today's new overdraft, and what is the average per new account?**

<details><summary>Answer</summary>

New: ₹39,01,300 − ₹41,300 = ₹38,60,000, which is ₹38.6 lakh, across 1,149 − 9 = 1,140 accounts. Average: ₹38,60,000 ÷ 1,140 = about ₹3,386 per account. That is much less than the −₹12,000 example, because many second taps were for smaller amounts than the first.

</details>

## Key takeaways

- **A read that decides money is part of the write.** It must read the primary. Route reads by what they decide, not by whether they are a `SELECT`.
- **Replica lag is not fixed.** On a hot standby, long queries can pause replay for up to `max_standby_streaming_delay`. Keep report replicas separate from app replicas.
- **Never trust a check done somewhere else.** The check and the write belong in the same transaction, on the same database, under the same lock.
- **Put the lower limit in the database.** A CHECK constraint protects all code, including code written next year.
- **Hold, then post.** Set money aside in the transaction that answers the tap. Finish with the slow outside system later.
- **Idempotency keys stop repeats of one request, not bad decisions.** Two taps are two requests. Only a check on the true data can refuse the second.
- **A bug that becomes public becomes fraud.** Ketan was wrong about the cause and right about what came next.

## What next?

- **Next:** [Chapter 3 · Payday gridlock](#sc-s5-c3). Twelve payroll clients, 1.14 million accounts, a ₹2 fee, and one row that every payout must touch.
- **Deep dive:**
  - [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them)
  - [Read-your-writes in the System Design interview bank](#sd-interview-tier2/h-q20-a-user-posts-something-refreshes-and-it-s-gone-explain-replication-lag-and-how-you-d-give-read-your-writes-consistency)
  - [Pending, held and available balances](#fin-ledger/h-pending-held-and-available-balances)
  - [Fraud velocity checks and risk scores](#fin-compliance/h-fraud-velocity-checks-and-risk-scores)
- **Challenge the team:**
  - A rider's employer pays salary at 09:00. The rider's rent is taken by a standing instruction (automatic payment) at 09:00:01. Which read type does the standing instruction use? What should happen if the salary credit is not committed yet?
  - Your auditor asks you to prove that no money decision in the last month read a replica. What would you log today so that you can answer this in a year?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [The series map](#sc-story)

## Sources

- PostgreSQL documentation, *Hot standby* (query conflicts, `max_standby_streaming_delay`, `hot_standby_feedback`): https://www.postgresql.org/docs/current/hot-standby.html
- PostgreSQL documentation, *Replication settings* (`synchronous_commit` levels, standby settings): https://www.postgresql.org/docs/current/runtime-config-replication.html
- PostgreSQL documentation, *Log-shipping standby servers* (asynchronous by default, synchronous replication): https://www.postgresql.org/docs/current/warm-standby.html
- PostgreSQL documentation, *Monitoring statistics* (`pg_stat_replication`, `replay_lag`, `sync_state`, `pg_stat_database_conflicts`): https://www.postgresql.org/docs/current/monitoring-stats.html
- PostgreSQL documentation, *SELECT* (`FOR UPDATE`, `SKIP LOCKED`): https://www.postgresql.org/docs/current/sql-select.html
- TigerBeetle, *Two-phase transfers* (pending, post, void, timeout): https://docs.tigerbeetle.com/coding/two-phase-transfers/
- GitHub, *October 21 post-incident analysis* (unreplicated writes and a long recovery): https://github.blog/2018-10-30-oct21-post-incident-analysis/
