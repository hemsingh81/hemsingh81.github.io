---
title: Kosh · Ch 3 · Payday gridlock
track: The Scale Chronicles
date: 2026-12-15
summary: On a salary morning with 1.14 million accounts, every payout locks the same house rows and every salary credit for Kosh's biggest client locks the same employer row; each row can commit only 312.5 transactions a second, so the waiters exhaust 2,000 database connections in 1.2 seconds and the whole company goes dark at 23% CPU; the fix makes house accounts append-only, batches salary journals, adds PgBouncer and splits the monolith around a single ledger writer.
---

## In short

Kosh now pays the salaries of twelve payroll clients: 920,000 employees on the 1st. A new ₹2 instant-payout fee went live the same morning, added as one more posting on every payout journal. Every payout now locks two shared house rows, the fees account and the payout-clearing account, and every salary credit from the biggest client locks that employer's account row.

A row lock is held for about 3.2 ms, so one row can serve at most 312.5 transactions a second. Payouts arrive at 1,600 a second; the employer's credits at 650. Waiters pile up, each holding a database connection, and all 2,000 connections are gone in about 1.2 seconds. Then every request that needs the primary fails: logins, balances, funds checks. CPU sits at 23%. It isn't a capacity problem. It's a queue for one row.

The fix: stop maintaining balances nobody checks, batch salary credits into 1,000-credit journals, pool connections with PgBouncer, and split the monolith so one service owns the ledger.

| Scale card | Value |
|---|---|
| Accounts | 1.14M (690,000 active on salary day) |
| Peak RPS | 41,000 (5,000 money journals a second) |
| Data | 0.6 TB |
| Latency target | Balance p99 250 ms; transfer p99 400 ms |
| Monthly cost | ₹48 lakh, about $57,000 (illustrative) |

**You'll learn:**

- why one row can cap a whole company, and how to compute that cap from lock-hold time;
- how lock waiters turn a contention problem into connection-pool exhaustion and a full outage;
- why a bigger database barely helps, and what does: append-only house accounts, batch journals, sub-accounts only where a balance gates a decision;
- how to size PgBouncer with Little's law, and what transaction pooling breaks;
- where to draw the first service boundaries around a ledger.

> **Related tracks:** [Shared fee and suspense accounts cap the ledger](#perf-m01/h-q21-shared-fee-and-suspense-accounts-cap-the-ledger) · [PgBouncer pool modes](#db-postgres-scale/h-pgbouncer-pool-modes-and-how-transaction-pooling-works) · [Sizing the pool](#db-postgres-scale/h-sizing-the-pool) · [Blocking vs deadlock](#db-concurrency/h-blocking-vs-deadlock)

## Previously on Kosh

In [Chapter 2](#sc-s5-c2), a payout path checked funds on a replica lagging 29.6 seconds, and 1,140 accounts went overdrawn by ₹38.6 lakh on an instant rail that can't be recalled. Kosh fixed it properly: money decisions only on the primary, a hold the moment a rider taps, a CHECK constraint that refuses any overdraft, and two replicas with opposite settings. Salary day two was spotless. Then Subhash load-tested the new ₹2 payout fee at 300 payouts a second and saw 41 transactions waiting on one row, `900001 H-FEES-INCOME`, with a lock-wait p99 of 177 ms. The employer row for client P-0042 showed waits too. Padma walked in with twelve signed payroll clients: 1.14 million accounts on one salary morning, with the fee going live the same day. Arvind said, "It's one more INSERT."

## 1 · The scene and the scale numbers

**The 1st, 08:58. A glass meeting room in Lower Parel.**

Kosh has 45 people now, and a war room with a glass wall. On the glass is the T-account Vimala drew after the load test, redrawn after the move: one row on the credit side, `900001 H-FEES-INCOME`, forty-one arrows pointing at it, and underneath, *"312.5 a second. Then what?"* Nobody answered. The load test "passed".

At 08:58 twelve salary files sit in the queue, P-0042's first: 180,000 riders, then eleven employers with 740,000 more. Mallika is on call. Ketan is in, because salary day is when fraudsters test new accounts. Jaya has a new tab in `RECON_FINAL_v7_REALFINAL.xlsx` called `PAYDAY_INTRADAY`. Padma reads Jaya's 08:30 report, the brass *tijori* next to her keyboard.

| Item | Value | How we got it |
|---|---|---|
| Accounts | 1.14M | 920,000 employees of 12 payroll clients + 220,000 organic |
| Daily active users | 690,000 on salary day; 310,000 normally | |
| Peak RPS (09:00–09:10, planned) | **41,000** | Reads 35,800 + writes 5,200 |
| Reads | 35,800 | Balance 26,000 (520,000 sessions ÷ 20 s), history 6,500, statements and slips 300 (queued), config and other 3,000 |
| Writes | 5,200 | Salary credits 2,000 (920,000 planned over 460 s), payouts 1,600, internal transfers 900, merchant and bill 500, login and OTP 200 |
| Money journals a second | 5,000 | 2,000 + 1,600 + 900 + 500 |
| Postings a second | 12,100 | Salary 2 × 2,000, payouts 3 × 1,600, transfers 2 × 900, merchant 3 × 500 |
| Read:write | 6.9:1 | 35,800 ÷ 5,200 |
| Data | 0.6 TB | `posting` 410M rows, about 120 GB with indexes |
| Bandwidth | about 0.59 Gbit/s | 41,000 × 1.8 KB = 73.8 MB/s |
| Latency SLA | Balance p50 30 ms, p95 90 ms, p99 250 ms; transfer p99 400 ms | |
| Availability target | 99.95% | 21.9 minutes a month |
| Database | Primary 64 vCPU, 512 GB RAM, `max_connections = 2000`; app pods 80 × pool 25 = 2,000 | |
| Team | 45 | |
| Monthly cost | ₹48 lakh, about $57,000 (illustrative) | |

As always, the reads are not the hard part; they go to the replicas Chapter 2 designed. The hard part is 5,000 money journals a second, and today, hidden inside them, *which rows* those journals touch.

**The business goal.** Twelve HR heads have told 920,000 employees their salary lands at 09:00. One bad morning and Kosh Salary is a pilot that didn't work.

## 2 · The architecture before it breaks

Still one Django monolith, `kosh-api`, now on 80 pods with a connection pool of 25 each: up to 2,000 connections to a primary set to `max_connections = 2000`. PgBouncer was staged last month and never switched on: "we've never come close".

```mermaid
flowchart LR
  app["Rider and employee apps"] --> cdn["CDN<br/>static and config"]
  app --> api["kosh-api monolith<br/>80 pods, pool 25 each"]
  hr["Payroll file ingestion<br/>12 employers"] --> api
  api -- "2,000 direct connections<br/>post_journal, hold, checks" --> pri[("ledger primary<br/>64 vCPU, max_connections 2000")]
  api -- "session-consistent reads" --> rapp[("replica-app")]
  api -- "statements, payslips" --> rrep[("replica-reports")]
  pri -- "WAL" --> rapp
  pri -- "WAL" --> rrep
  pri -- "outbox_event" --> celery["Celery workers"]
  celery -- "post_hold, then send" --> rail["Sponsor bank rail"]
```

**The hot paths:**

1. **A payout.** The rider taps Withdraw; `hold()` reserves ₹X + ₹2. Later the worker calls `post_hold()`, which writes one journal with **three** postings since this morning: debit the customer ₹X + 2, credit `900002 H-PAYOUT-CLEARING` ₹X, credit `900001 H-FEES-INCOME` ₹2.
2. `post_journal()` locks **every** account the journal touches, in ascending id order (Chapter 1's deadlock rule): 900001 always before 900002. Then it inserts the postings, updates every `account_balance` row and commits. The function doesn't look at `maintain_balance`; the column has existed since Chapter 1, and nothing reads it.
3. **A salary credit.** Each employee gets one journal: debit the employer's account (for P-0042, `700042`), credit the employee. 180,000 journals for P-0042 alone, each locking row 700042.
4. Time from lock to commit on a balance row: lock, insert postings, update balances, flush WAL, commit. About **3.2 ms**.

Here is the one function that every money movement goes through:

```python
# ledger/post.py (Chapter 1's post_journal, simplified)
def post_journal(client_id, idem_key, req, postings):
    with transaction.atomic():
        jid = claim_idempotency_key(client_id, idem_key, req)       # replay → return early
        ids = sorted({acct for acct, _, _ in postings})              # ALL accounts, house too
        bal = lock_balances(ids)                                     # SELECT … ORDER BY id FOR UPDATE
        check_funds(postings, bal)
        insert_postings(jid, postings)
        for acct, d, amt in postings:
            update_balance(acct, -amt if d == "D" else amt)          # every row, every time
```

A customer's balance must be locked, because the funds check depends on it. But `900001 H-FEES-INCOME` is checked by nobody. It's locked anyway, on every payout, for 3.2 ms.

## 3 · The mistake and the war room

### The mistake

The ₹2 fee shipped as a three-line change: one more posting in the payout journal. Arvind reviewed it ("it's one more INSERT") and it passed every test at 50 payouts a second. That review is where the house rows could have been spotted, and it's easy to see why they weren't. House accounts "don't have customers". The generic `post_journal()` treated every account alike, which was its virtue in Chapter 1. And the forecast that took payouts from 140 to 1,600 a second was a capacity forecast: CPU, IOPS, connections. Nobody asked *which rows* every payout touches.

There's a sharper version, and Vimala will say it at 10:15. Before the fee, every payout already locked `900002 H-PAYOUT-CLEARING`. At 1,600 payouts a second that row alone would have hit the same 312.5 ceiling. The fee didn't create the gate; it moved the queue one row to the left, to 900001, the lowest-numbered hot row in lock order. The real mistake was older: a synchronous balance kept for accounts whose balance gates nothing. The system allowed it.

### Live incident timeline

| Time | Event |
|---|---|
| 08:58:00 | 12 salary files queued; P-0042 first |
| 09:00:00 | Salary credits begin; P-0042 scheduled at 650 a second |
| 09:00:01 | Payout burst begins: riders who see their salary tap Withdraw |
| 09:00:02 | First waiter on row `900001 H-FEES-INCOME` |
| 09:00:04 | `pg_stat_activity`: 1,410 backends waiting on `Lock` |
| 09:00:06 | Pool exhausted. App logs: `db pool exhausted: waited 5.00 s for a connection (size 25, in use 25)` |
| 09:00:40 | Alert: `api error rate 71% (1 min) · SLO 99.95% · burn rate 1420x` |
| 09:01:00 | Balance screen fails for everyone. Posts: "Kosh ate my salary" |
| 09:03:00 | Mallika declares SEV-1; her timer starts |
| 09:04:00 | Ketan: "Credential stuffing? Logins are failing." |
| 09:05:00 | Autovacuum on `posting` spotted; suspected |
| 09:07:00 | Salary ingestion paused |
| 09:09:00 | `lock_timeout = 500ms`, `statement_timeout = 3s` for the payments role; waiting backends ended; errors fail fast; pool recovers |
| 09:12:00 | Padma: "920,000 people's salary, on the 1st. Tell me a time, not a theory." |
| 09:20:00 | Fee and payout-clearing rows set to `maintain_balance = false`; hotfix deployed |
| 09:28:00 | Subhash: "So one ₹2 fee row is the most important customer we have?" Vimala: "It's the only customer who never sleeps." |
| 09:40:00 | PgBouncer switched on in transaction mode |
| 09:55:00 | Salary resumes at 280 a second per employer; P-0042 needs 10.7 minutes |
| 10:40:00 | All salaries credited, some 100 minutes late |

### The war room

```plaintext
#inc-0019-payday-gridlock   (created 09:03 by mallika.deshpande)

[PagerDuty] TRIGGERED  INC-0019  api error rate 71% (1m) · SLO 99.95% · burn rate 1420x
  service: kosh-api   urgency: high   assigned: mallika.deshpande   escalation: arvind.kamath
  09:00:40 triggered · 09:00:52 acked
[PagerDuty] TRIGGERED  INC-0020  pg connections 1994/2000 (kosh-ledger-primary)
  09:00:41 triggered · 09:00:52 acked (grouped into INC-0019)

mallika.deshpande  09:03  SEV-1. Clock's running: 00:00. What do we know: 71% errors, every
                          endpoint that touches the primary, pool exhausted. What do we think:
                          no idea yet. What do we do: Vimala on pg_stat_activity, Subhash on
                          the deploy diff, Ketan on login failures, everyone else hands off.
arvind.kamath      09:03  primary CPU is 23%. scaling pods 80 → 160 to drain the backlog
vimala.ranganathan 09:04  Please don't. More pods are more waiters. Give me two minutes.
ketan.sinha        09:04  Logins failing from every region at once. Credential stuffing looks
                          exactly like this. Last time I said "ring" it became one by 09:41.
mallika.deshpande  09:05  Noted, Ketan, and fair. Pull the failure reasons.
subhash.mishra     09:05  autovacuum is running on posting. could that be blocking?
vimala.ranganathan 09:06  1,912 backends waiting on row locks. Blocking tree coming.
mallika.deshpande  09:07  Pausing salary ingestion. Riders keep what's already credited.
padma.chatterjee   09:12  920,000 people's salary, on the 1st. Tell me a time, not a theory.
mallika.deshpande  09:12  Pool is back since 09:09, errors down to 4%. Salary resumes when we
                          know it won't do this again. Honest estimate: before 10:00.
padma.chatterjee   09:13  Then 10:00 is the time I give twelve HR heads. Don't make me a liar.
vimala.ranganathan 09:15  Two rows. 900001 fees, 1,288 waiters. 700042 P-0042's employer row,
                          604 waiters. Everything else is queueing behind the pool, not a lock.
arvind.kamath      09:16  the fee. it's one more INSERT
vimala.ranganathan 09:16  It's one more lock. On a row nobody reads.
subhash.mishra     09:28  so one ₹2 fee row is the most important customer we have?
vimala.ranganathan 09:28  It's the only customer who never sleeps.
mallika.deshpande  09:29  retiring "pg_conn_high_warn" from the wall. it fired daily at
                          1,500 connections and we all muted it.
```

Padma taps the *tijori* twice and starts dialling HR heads.

## 4 · Live debugging

**09:05 to 10:15, the glass room.** Mallika's timer is on the screen. Vimala's T-account from the load test is still on the glass, and she taps it with the marker every time someone says "database".

### Step 1 · The error panel

```plaintext
kosh-api · 09:00–09:10                       5xx rate   pool wait p99   p99 latency
09:00:00                                       0.1%        2 ms          41 ms
09:00:06                                      38%       5,000 ms      5,012 ms
09:00:40                                      71%       5,000 ms      5,009 ms
09:09:30 (after lock_timeout)                  4%          31 ms        540 ms
error class: db pool exhausted 98.6% · other 1.4%
```

Pool wait p99 sits at the pool's 5,000 ms timeout on every endpoint that touches the primary.

### Step 2 · What are the connections doing?

```sql
SELECT wait_event_type, wait_event, state, count(*)
  FROM pg_stat_activity WHERE datname = 'ledger'
 GROUP BY 1, 2, 3 ORDER BY 4 DESC;

 wait_event_type |  wait_event   |        state        | count
-----------------+---------------+---------------------+-------
 Lock            | tuple         | active              |  1890
 Client          | ClientRead    | idle in transaction |    44
                 |               | active              |    38
 Lock            | transactionid | active              |    22
```

1,912 of 2,000 connections wait for a heavyweight lock. That is a row-lock queue: the first waiter on a row waits on `transactionid`, for the holder to finish; everyone behind it waits on `tuple`. Plus 44 idle in transaction and 38 working: 1,994. The database isn't busy. It's waiting.

### Step 3 · The blocking tree

`pg_blocking_pids()` gives, for each waiting backend, the backends blocking it. Vimala walks each chain to its head and asks which row the head holds:

```sql
WITH RECURSIVE w AS (
  SELECT pid, unnest(pg_blocking_pids(pid)) AS blocker
    FROM pg_stat_activity WHERE wait_event_type = 'Lock'),
heads AS (
  SELECT DISTINCT blocker AS pid FROM w
   WHERE blocker NOT IN (SELECT pid FROM w))
SELECT h.pid, a.query_id, left(a.query, 60)
  FROM heads h JOIN pg_stat_activity a USING (pid);
-- then, per head, the row it holds, from the app's lock-trace log
```

| Row held by the chain head | Waiters |
|---|---|
| `900001 H-FEES-INCOME` | 1,288 |
| `700042` P-0042 employer | 604 |
| Other | 20 |
| **Total** | **1,912** |

Two rows: the fees account and the biggest client's employer account. Nothing waits on `900002 H-PAYOUT-CLEARING`, which puzzles Subhash until Vimala draws the lock order: 900001 always comes before 900002. Only the holder of 900001 can reach 900002, so the queue forms at the first hot row. Chapter 1's deadlock rule turned a deadlock risk into one orderly, very long queue.

### Step 4 · Throughput through the gate

```plaintext
committed per second, 09:00:02–09:00:06
  payout journals ......... 309 /s     (demand 1,600 /s)
  P-0042 salary credits ... 311 /s     (demand   650 /s)
  other employers ......... 1,190 /s   (demand 1,350 /s, not row-bound, starved of connections)
lock hold on 900001, from the lock-trace log: p50 3.1 ms, mean 3.2 ms
```

Both are pinned just under 312.5, which is 1 ÷ 0.0032 s: the most transactions one row can pass at a 3.2 ms hold. A row is a single-server queue; when demand exceeds the service rate, the queue grows without limit.

```plaintext
utilisation ρ = demand ÷ service rate
  900001 fees:      1,600 ÷ 312.5 = 5.1
  700042 employer:    650 ÷ 312.5 = 2.1
backlog growth:  (1,600 − 312.5) + (650 − 312.5) = 1,287.5 + 337.5 = 1,625 waiters/s
connections:     2,000 ÷ 1,625 = 1.2 s to exhaustion
```

Every waiter holds a connection. At 1,625 new waiters a second, all 2,000 are gone in about 1.2 seconds, and then logins, funds checks, holds and primary fallbacks all fail. Two rows took the company down.

### Step 5 · Resource check

```plaintext
kosh-ledger-primary · 09:00–09:10
  CPU 23%   iowait 2%   disk IO 9% of provisioned   WAL 8.5 MB/s   buffer hit 99.7%
  network 0.4 Gbit/s    memory: shared_buffers 128 GB, 31% dirty
```

The biggest database Kosh has ever paid for is mostly idle.

> **Wait, why this?** *"Why not just buy the biggest database the cloud sells? We're about to be ten times bigger anyway."* — Subhash Mishra
>
> **Reasoning and trade-offs** (Vimala):
> - Look at the resources: CPU 23%, IO 9%. Nothing is saturated. You'd be buying more of what's already idle.
> - The limit is lock-hold time on one row. A faster box might trim 3.2 ms to about 2.8 ms (a quicker WAL flush, a faster core). That lifts one row from 312 to 357 transactions a second. Demand is 1,600. ρ falls from 5.1 to 4.5. Still a queue that grows without limit.
> - Bigger boxes also get slower to fail over and more expensive to idle at 23%.
> - Contention is a queue, not a shortage. You fix a queue by removing the need to queue (don't lock what nobody reads), by opening more windows (split a row that must be checked), or by doing fewer, bigger trips (batch).
> - *When the alternative wins:* when a resource really is saturated: CPU at 90%, IO at its limit, memory thrashing. Then vertical scaling is the fastest, least risky fix there is, and Kosh used it happily in month 5.

### Step 6 · The code diff

Subhash, on the deploy log:

```diff
 def payout_postings(acct, amount_paise):
-    return [(acct, "D", amount_paise),
-            (900002, "C", amount_paise)]
+    return [(acct, "D", amount_paise + FEE_PAISE),
+            (900002, "C", amount_paise),
+            (900001, "C", FEE_PAISE)]          # ₹2 instant-payout fee
```

Three lines. One more INSERT, and one more `FOR UPDATE` on a row every payout in the country now shares.

### Red herring: autovacuum on `posting`

At 09:05 someone spots an autovacuum on `posting`, Kosh's biggest table. Big vacuums have a bad reputation.

```sql
SELECT relid::regclass, phase, heap_blks_scanned, heap_blks_total
  FROM pg_stat_progress_vacuum;
--  posting | scanning heap | 1,204,118 | 15,728,640
```

Scanning heap at about 4% of IO. Plain (non-FULL) vacuum's lock doesn't conflict with row updates, and nothing in the blocking tree points at it. Mallika cancels it anyway; the waiter count doesn't move. **Ruled out**; vacuum restarts at 11:00, because 410 million rows need it.

### Red herring: "We need a bigger database"

Arvind's 09:03 scale-out and a bigger database are the same idea: more capacity. Step 5 rules it out, and more pods would have been worse: 25 more connections each, all queueing behind 900001. Mallika cancels the scale-out at 09:04. **Ruled out**.

### Red herring: credential stuffing

Failed logins jumped from 0.2% to 68% in a minute, from everywhere at once: a fair suspicion.

```plaintext
login failures 09:00–09:09:  412,000
  reason = "db pool timeout"        409,880  (99.5%)
  reason = "wrong OTP / password"     2,120  (0.5%, normal rate for salary morning)
devices: 97% seen before · IPs: normal mobile carrier mix · no single ASN above 3%
```

Logins write a session row on the primary, so they failed with everyone else; the wrong-password rate was normal. **Ruled out.** Ketan sticks "pool timeout" on his monitor, next to Chapter 2's "the screen lied".

### The root cause

Two classes of hot rows, each serialising at least 1,600 or 650 demands a second through a 312.5-a-second gate; lock waiters held database connections while they waited; with 2,000 connections and no pooler, the backlog filled them in 1.2 seconds, and a contention problem on two rows became an outage for the whole company.

The attribution is the blocking tree: 1,288 waiters on the fees row, 604 on the employer row, 20 elsewhere, 1,912 in all. The fees row was hot because every payout locked it; it would have been the clearing row without the fee. The employer row was hot because each salary credit was its own journal.

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 09:07 | Pause salary ingestion | Salaries late; HR heads call Padma |
| 09:09 | `lock_timeout = 500ms`, `statement_timeout = 3s` for the payments role; end the waiting backends | Requests fail fast instead of hoarding connections. Clients retry with Chapter 1's idempotency keys, so retries are safe |
| 09:20 | `maintain_balance = false` on 900001 and 900002, and `post_journal()` honours it; a rollup job every 60 s | House balances visible only as of the last rollup; month-end close needs the rollup |
| 09:40 | PgBouncer (staged last month) switched on, transaction mode | The statement job's **session-level advisory lock breaks**; switched to `pg_advisory_xact_lock` the same day |
| 09:55 | Salary resumes at 280 a second per employer (ρ = 0.9) | P-0042 takes 643 s (180,000 ÷ 280) |
| 10:30 | Separate pools for reads and writes (a bulkhead) | More config to own |

The 09:09 change, which turned a total outage into 4% errors in a minute:

```sql
ALTER ROLE kosh_payments SET lock_timeout = '500ms';
ALTER ROLE kosh_payments SET statement_timeout = '3s';
-- role settings apply to new sessions: end the stuck waiters so pods reconnect with them
SELECT count(pg_terminate_backend(pid))
  FROM pg_stat_activity
 WHERE usename = 'kosh_payments' AND wait_event_type = 'Lock';
--  1903
```

A waiter that can't get the row in 500 ms now gives up and returns its connection. That creates no capacity on the hot rows; it stops them taking everything else down.

The 09:20 hotfix teaches `post_journal()` to read the flag it has ignored since Chapter 1:

```python
def post_journal(client_id, idem_key, req, postings):
    with transaction.atomic():
        jid = claim_idempotency_key(client_id, idem_key, req)
        maintained = maintained_accounts({a for a, _, _ in postings})    # cached flag lookup
        bal = lock_balances(sorted(maintained))                          # house rows not locked
        check_funds(postings, bal)
        insert_postings(jid, postings)                                   # every posting, always
        for acct, d, amt in postings:
            if acct in maintained:
                update_balance(acct, -amt if d == "D" else amt)
```

Every posting is still written and the trigger still checks the journal balances. What stops is the lock and update on rows whose balance decides nothing. A payout now locks one row: the customer's.

The 09:40 surprise: in transaction mode PgBouncer lends a server connection only for one transaction, so session state doesn't travel, and session-level advisory locks are on its "never supported" list. The statement generator's `pg_advisory_lock()` was taken on one server connection and released on another, so the unlock returned false and the lock leaked. Switching to `pg_advisory_xact_lock()` fixed it by lunchtime.

The salary restart, scheduled by Mallika: P-0042 alone first at 280 a second (643 s, done 10:06); a ten-minute pause while Vimala watched lock waits; then the other eleven files, two at a time at 280 a second each. The last credit landed at 10:40.

### Phase B · The permanent fix

**Design goals** (on the glass, under the old T-account):

1. **Lock only what a decision reads.** If no decision depends on a balance, don't keep it under a lock.
2. **Where a balance must be checked and is hot, split it.** More windows, each with its own floor.
3. **Fewer, bigger trips for batch work.** One employer lock per thousand employees, not per employee.
4. **A connection is a scarce resource.** Pool it, size it with Little's law, and never let waiters hoard it.
5. **One writer owns the ledger.** Clear ownership, separate pools, and a place to put the rules.

**1. House accounts become append-only.** Nothing checks the balance of `H-FEES-INCOME` or `H-PAYOUT-CLEARING`, so nothing locks it. Their postings are appended like everyone else's; their balance is computed, not maintained. [The Finance Domain track explains why two concurrent transfers can't both pass a funds check on one row](#fin-ledger/h-concurrency-why-two-400-transfers-can-t-both-pass); the lesson here is the converse: if there's no check, there's no need for the lock.

```sql
CREATE TABLE house_balance_rollup (
  account_id       bigint PRIMARY KEY REFERENCES ledger_account,
  as_of_posting_id bigint NOT NULL,
  balance_paise    bigint NOT NULL
);
CREATE INDEX posting_account_id_posting_id ON posting (account_id, posting_id);

-- every 10 s, for each house account (credit-normal accounts shown)
UPDATE house_balance_rollup r
   SET balance_paise    = r.balance_paise + t.delta,
       as_of_posting_id = :watermark
  FROM (SELECT account_id,
               SUM(CASE direction WHEN 'C' THEN amount_paise ELSE -amount_paise END) AS delta
          FROM posting
         WHERE account_id = :acct
           AND posting_id >  (SELECT as_of_posting_id FROM house_balance_rollup WHERE account_id = :acct)
           AND posting_id <= :watermark
         GROUP BY account_id) t
 WHERE r.account_id = t.account_id;

-- reported balance = rollup + everything after it
SELECT r.balance_paise + COALESCE(SUM(CASE p.direction WHEN 'C' THEN p.amount_paise
                                                       ELSE -p.amount_paise END), 0)
  FROM house_balance_rollup r
  LEFT JOIN posting p ON p.account_id = r.account_id AND p.posting_id > r.as_of_posting_id
 WHERE r.account_id = 900001
 GROUP BY r.balance_paise;
```

One subtlety Vimala insists on. `posting_id` comes from a sequence, and sequence values are handed out at insert time, not commit time, so a posting with a lower id can commit *after* one with a higher id. If the rollup jumped straight to the highest id it could see, a late-committing lower id would be skipped for ever. So the `:watermark` is the highest id visible in a snapshot taken 10 seconds earlier. Ledger transactions are capped at a few seconds by `statement_timeout` and `idle_in_transaction_session_timeout`, so by then every lower id has either committed or rolled back.

**2. The one house account that gates decisions is split.** Next quarter, instant payouts move to a prefunded float at a second partner bank, modelled as `H-PARTNER-PREFUND`. Its balance *does* gate decisions: a payout can't be sent if the float can't cover it. So it can't be append-only. Instead it's split into 16 sub-accounts, `H-PARTNER-PREFUND-00` to `-15`, each with its own floor. A payout picks a sub-account by hash of its payout id, falls through to the next if that one is near its floor, and a rebalancer moves money between sub-accounts every 10 seconds. Sixteen windows give 16 × 312.5 = 5,000 checked debits a second.

> **Wait, why this?** *"Why stop maintaining the fee balance? Shard it into 32 sub-accounts like the prefund, and we keep a live balance."* — Arvind Kamath
>
> **Reasoning and trade-offs** (Vimala):
> - Sub-accounts multiply the gate: 32 × 312.5 = 10,000 a second. That works today. But every payout still takes a lock it doesn't need, and the gate is still there, just further away: at 3× growth you're re-sharding a fees account.
> - Append-only removes the lock entirely. A payout's only lock is the customer's own row, which scales with the number of customers, not with the number of payouts.
> - Cost: the fee balance is "as of the last rollup, plus a tail sum", not a stored number. Finance has to accept a 10-second-old number on the dashboard, and close-of-day needs the snapshot procedure.
> - Sub-accounts also bring a rebalancer, sub-account floors that run dry under skew, and reporting that sums 32 rows.
> - *When the alternative wins:* when the balance **gates a decision**, like the prefund float, a merchant's settlement float, or a card programme's funding account. Then you need a checked balance, and sub-accounts are the right way to make it wide.

**3. Employer batch journals.** A salary file becomes journals of up to 1,000 credits, each with one employer debit:

```go
// payroll/batch.go (ledger-svc client side)
const batchSize = 1000

func PostSalaryRun(ctx context.Context, l LedgerClient, run PayrollRun) error {
	for i := 0; i < len(run.Credits); i += batchSize {
		chunk := run.Credits[i:min(i+batchSize, len(run.Credits))]
		var total int64
		postings := make([]Posting, 0, len(chunk)+1)
		for _, c := range chunk {
			postings = append(postings, Posting{Account: c.EmployeeAccount, Dir: 'C', Paise: c.Paise})
			total += c.Paise
		}
		postings = append(postings, Posting{Account: run.EmployerAccount, Dir: 'D', Paise: total})
		key := fmt.Sprintf("salary:%d:%s:%04d", run.EmployerID, run.RunID, i/batchSize) // deterministic
		if _, err := l.PostJournal(ctx, Journal{IdemKey: key, Kind: "salary", Postings: postings}); err != nil {
			return fmt.Errorf("batch %d: %w", i/batchSize, err) // resume from here; replays return exists
		}
	}
	return nil
}
```

P-0042's 180,000 credits become 180 journals. Each takes about 45 ms (1,001 postings, 1,001 balance rows locked in id order, one WAL flush), so the employer row is locked for 180 × 45 ms = **8.1 seconds** in total, instead of 180,000 separate locks. The idempotency key is derived from the run, not random, so a crashed ingestion can simply restart: batches that already committed return the stored result. Subhash underlines "deterministic" twice in the Why Book without knowing how much it will matter in Chapter 6.

**4. `posting` partitioned by month.** 410 million rows today, growing by about 1 billion a year. Monthly partitions keep indexes small, make the rollup and statement scans touch only recent data, and let old months be detached to cheaper storage. [The PostgreSQL track covers declarative partitioning](#db-postgres-scale/h-declarative-partitioning-one-logical-table-many-physical-ones); Kosh partitions on `created_at` and keeps the primary key `(posting_id, created_at)`.

**5. PgBouncer, sized with Little's law.** The database stops pretending it can hold 2,000 working connections.

```ini
; pgbouncer.ini (shape only: check the current PgBouncer docs for your version)
[databases]
ledger_rw   = host=ledger-primary dbname=ledger pool_size=200
payments_rw = host=ledger-primary dbname=payments pool_size=80
fraud_rw    = host=ledger-primary dbname=fraud pool_size=40
misc_rw     = host=ledger-primary dbname=misc pool_size=80

[pgbouncer]
pool_mode = transaction
max_client_conn = 4000
query_wait_timeout = 5
server_idle_timeout = 60
```

- PostgreSQL `max_connections` drops from 2,000 to **600**: 400 for the four server pools above, the rest for admin, replication, migrations and the superuser reserve.
- Little's law for the ledger: 5,200 writes a second × about 6 ms per transaction = **31 server connections busy** at the planned peak. A pool of 200 is more than 6× headroom.
- 120 `ledger-svc` pods × 20 client connections = 2,400 clients, multiplexed onto 200 server connections. A client waits in PgBouncer's queue (cheap) instead of in a PostgreSQL backend (expensive, and counted against `max_connections`).
- `lock_timeout = 1s` stays permanently on ledger writes. A hot row can make requests fail; it can't make them hoard.

**6. The first service boundaries.** The monolith splits along the lines today's incident drew:

| Service | Language | Owns | Notes |
|---|---|---|---|
| `ledger-svc` | Go | The ledger database. **The only writer.** | API: `PostJournal`, `Hold`, `PostHold`, `VoidHold`, `GetBalance`. Owns the lock order, `maintain_balance`, rollups and timeouts |
| `payments-svc` | Kotlin | Payout state machine, sponsor-bank adapter | Calls `ledger-svc`; never writes ledger tables |
| `fraud-svc` | Python | Synchronous rules on Redis velocity counters | At most 30 ms in the payment path |
| `notify-svc` | Python | SMS and push from the outbox | |
| `statement-svc` | Python | Statements and payslips | Reads `replica-reports` only |
| `api-gateway` | | Auth, rate limits, idempotency-key enforcement | |

The point isn't microservices for their own sake: three chapters of rules now live behind one API with one owner, and nothing else can touch the tables.

### The architecture after the fix

```mermaid
flowchart LR
  apps["Apps and payroll files"] --> gw["api-gateway<br/>auth, rate limits, idempotency"]
  gw --> pay["payments-svc<br/>Kotlin, payout state machine"]
  gw --> stmt["statement-svc"]
  pay --> fraud["fraud-svc<br/>rules, 30 ms max"]
  fraud --> redis["Redis<br/>velocity counters"]
  pay --> ledger["ledger-svc<br/>Go, the only writer"]
  gw --> ledger
  ledger --> bouncer["PgBouncer<br/>transaction mode, pool 200"]
  bouncer --> pri[("ledger primary<br/>max_connections 600")]
  pri --> rapp[("replica-app")]
  pri --> rrep[("replica-reports")]
  stmt --> rrep
  pri -- "outbox_event" --> notify["notify-svc"]
  roll["rollup job, every 10 s"] --> pri
```

A payout after the fix, end to end:

```mermaid
sequenceDiagram
  participant R as Rider app
  participant G as api-gateway
  participant P as payments-svc
  participant F as fraud-svc
  participant L as ledger-svc
  participant DB as Primary via PgBouncer
  R->>G: Withdraw 5,000 with key K
  G->>P: payout request K
  P->>F: score, velocity counters
  F-->>P: allow, 12 ms
  P->>L: Hold 5,002 on the customer
  L->>DB: lock customer row only, CHECK floor, commit
  L-->>P: held
  P-->>R: 5,000 on its way, fee 2
  P->>L: PostHold, 3 postings
  L->>DB: append D customer, C clearing, C fees, no house locks
  P->>P: send to the sponsor bank rail
```

**The rehearsal.** A synthetic salary day at 2× the plan: 1.84 million credits and 3,200 payouts a second, against a production-sized copy:

- hot-row lock wait p99: **4.8 s → 3 ms**;
- payouts p99 **180 ms**;
- PgBouncer server connections peaked at **142 of 200**;
- database CPU **38%**;
- all 1.84 million salaries credited in **6 min 10 s**, throttled on purpose so payouts and logins keep headroom.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why not run payroll overnight in a batch, like banks do?

*Asked by Padma Chatterjee.*

**Reasoning and trade-offs:** Vimala's answer starts with "We did, for twenty years." Overnight batch trades latency for contention-free throughput. But Kosh's riders are promised salary at 09:00, many before their first shift; "it'll be there tomorrow" loses the client. Batch also has its own failure history: the RBS, NatWest and Ulster Bank incident of June 2012 began with an upgrade to the system that processed overnight account updates, and left millions of customers without accurate balances for weeks. Batch paths are production paths too. *When the alternative wins:* for work nobody waits for in real time: interest accrual, end-of-day fee sweeps, statement generation. Kosh will run exactly that kind of job in Chapter 6, and find out what can go wrong with it.

### Q2. Why use PgBouncer's transaction mode when it breaks advisory locks?

*Asked by Mallika Deshpande.*

**Reasoning and trade-offs:** Because transaction mode is the only mode that solves today's problem. Session mode ties a server connection to each client for the client's whole connection, which is exactly what Kosh had without a pooler: 2,400 clients would need 2,400 backends. Statement mode can't run multi-statement transactions, which every journal is. Transaction mode multiplexes: a server connection belongs to a client only while a transaction runs, so 2,400 mostly-idle clients share 200 backends. The price is that session state doesn't travel, and PgBouncer lists what it never supports in that mode: `SET`, `LISTEN`, SQL-level prepared statements, `WITH HOLD` cursors and session-level advisory locks. The fix is to find the few users of session state (one statement job, here) and move them to transaction-scoped equivalents. *When the alternative wins:* session mode is right for long-lived admin tools, migration runners and anything that genuinely needs session state, usually through a separate, small pool.

### Q3. Why split into services now, and not keep a modular monolith?

*Asked by Subhash Mishra.*

**Reasoning and trade-offs:** Three things changed. Ownership: 45 engineers, and the ledger's rules are now subtle enough that one team must own them and review every change. Failure isolation: today a reporting query, a login spike or a payroll file could all compete for one pool; separate services get separate pools and separate limits. And a single writer: with one service allowed to write ledger tables, rules like "lock only maintained accounts" or "1-second lock timeout" can't be bypassed by a code path in another module. The costs are real: network hops (a few milliseconds per call), API versioning, distributed tracing, and partial failures between `payments-svc` and `ledger-svc` that a function call never had (Chapter 4 meets those properly). *When the alternative wins:* while one team owns everything and the boundary is still moving, a modular monolith with strict module ownership gets most of the benefit for none of the network.

### Q4. Why keep fraud scoring synchronous if it adds up to 30 ms to every payout?

*Asked by Ketan Sinha.*

**Reasoning and trade-offs:** Because a payout on an instant rail is final. A decline after the money has left isn't a decision, it's a loss report. Thirty milliseconds against a 400 ms transfer budget is affordable, and the rules are cheap: Redis velocity counters (payouts per account per hour, new beneficiary plus large amount, many accounts paying one destination). If `fraud-svc` is slow or down, payouts fall back to rules-only checks with lower amount limits, not to "allow everything". *When the alternative wins:* asynchronous scoring is right for patterns that need hours or days of data, such as mule networks spread over many accounts, and for actions that can still be reversed, where flagging after the fact is cheaper than slowing every payment.

## 7 · The cliffhanger

**Six weeks later. A Wednesday, 17:45.**

The next salary day ran at 1.3 million accounts with a 3 ms hot-row p99 and no incident. Padma sent all twelve HR heads the rehearsal numbers before they asked. Mallika's wall of mystery alerts has one fewer: `pg_conn_high_warn` is gone, replaced by a real alert on PgBouncer's client wait time. Subhash's Why Book is at 95 pages. Jaya has rebuilt the house-accounts tab of `RECON_FINAL_v7_REALFINAL.xlsx` on the rollups, and says it now balances "faster than I can drink tea".

Kosh Together, the joint family account, has been in beta for a month: two wallets, one shared overdraft limit on a joint parent. Mallika has added a nightly projection check.

```plaintext
projection drift check · joint accounts (beta, 1,800 accounts)
below shared overdraft floor: 3 accounts, total ₹1,240   status: "rounding?" (ack'd)
```

Someone acknowledged it as rounding. Subhash looks at it for a long time. Three accounts below a *shared* floor. Each wallet has its own row, its own lock, its own CHECK. The floor that matters belongs to neither row.

He opens the Why Book to a fresh page, writes "rounding?", and doesn't close the question mark.

At 18:00 Padma gathers everyone by the glass wall, under the old T-account.

"Two launches. **Kosh Global**: money from the UAE and Singapore, through exchange-house partners, and outbound payments abroad. And **Kosh Together** goes national: joint family accounts, with a shared ₹50,000 overdraft. The board's target is **10 million accounts in 12 months**."

Ketan, quietly: "Cross-border means partners. Partners retry."

Vimala adds one line under the T-account on the glass: *"Two wallets. One limit. Who holds the lock?"*

**→ Next: [Chapter 4 · Two wallets, one limit](#sc-s5-c4)**

## The maths, step by step

**1. Accounts and DAU.** 920,000 + 220,000 = **1.14M**. Salary-day DAU 690,000 ÷ 1.14M = 61%.

**2. Reads.** Balance: 520,000 sessions ÷ 20 s = 26,000. Total: 26,000 + 6,500 + 300 + 3,000 = **35,800**.

**3. Writes, journals and postings.**
- Salary: 920,000 ÷ 460 s = **2,000 a second**. P-0042 was scheduled at 650 a second of that (180,000 ÷ 650 = 277 s).
- Writes: 2,000 + 1,600 + 900 + 500 + 200 = **5,200**. Money journals: 2,000 + 1,600 + 900 + 500 = **5,000**.
- Postings: 2 × 2,000 + 3 × 1,600 + 2 × 900 + 3 × 500 = 4,000 + 4,800 + 1,800 + 1,500 = **12,100 a second**.
- Peak: 35,800 + 5,200 = **41,000 RPS**. Read:write 35,800 ÷ 5,200 = **6.9:1**.

**4. Bandwidth.** 41,000 × 1.8 KB = 73.8 MB/s × 8 = 590 Mbit/s, **about 0.59 Gbit/s**.

**5. One row's ceiling.** Lock hold 3.2 ms, so μ = 1 ÷ 0.0032 = **312.5 transactions a second**. At 2.8 ms: 1 ÷ 0.0028 = **357**.

**6. Utilisation.** Fees row: 1,600 ÷ 312.5 = **5.12**. Employer row: 650 ÷ 312.5 = **2.08**. Anything above 1 is a queue that grows for as long as the demand lasts.

**7. Exhaustion.**
- Backlog growth: (1,600 − 312.5) + (650 − 312.5) = 1,287.5 + 337.5 = **1,625 waiters a second**.
- 2,000 connections ÷ 1,625 = **1.23 s**. Observed: first waiter 09:00:02, pool exhausted 09:00:06, because the payout burst ramped up over a few seconds.
- Blocking tree at exhaustion: 1,288 + 604 + 20 = 1,912; plus 44 idle in transaction and 38 active = **1,994 of 2,000**.

**8. Error budget.** 99.95% of a 30.4-day month allows 0.05% × 43,800 min = **21.9 minutes**.
- Burn rate at 71% errors: 71% ÷ 0.05% = **1,420×** the sustainable rate.
- About 9 minutes at about 71% (09:00:06 to 09:09) is about 6.4 minutes of full-outage equivalent: **29% of the month's budget** in nine minutes, before counting late salaries.

**9. Phase A salary restart.** 280 ÷ 312.5 = ρ **0.90**. P-0042: 180,000 ÷ 280 = 643 s = **10.7 min** (09:55 to 10:06). Then a 10-minute check; then the other 740,000 credits, two files at a time: 740,000 ÷ 560 = 1,321 s = 22 min, which lands at about 10:38. All credited by **10:40**.

**10. Batch journals.** 180,000 ÷ 1,000 = 180 journals × 45 ms = **8.1 s** of employer-row lock time, instead of 180,000 locks of 3.2 ms (576 s of serial lock time, which at 312.5 a second can't run faster than 9.6 minutes).

**11. Sub-accounts.** 16 × 312.5 = **5,000** checked debits a second for the prefund; 32 × 312.5 = **10,000** for Arvind's alternative.

**12. Pool sizing.**
- Little's law: 5,200 writes a second × 0.006 s = **31.2 busy server connections**; 200 ÷ 31.2 = **6.4× headroom**.
- Clients: 120 pods × 20 = **2,400**, onto 200 server connections.
- Server pools: 200 + 80 + 40 + 80 = **400** of `max_connections = 600`.
- Rehearsal peak 142 of 200 at 2× load: about twice the average busy count (62) plus bursts at the start of each salary batch.

**13. Storage.** At about 2.7 million postings a day, `posting` grows by about 1 billion rows a year; at about 290 bytes a row with indexes (120 GB ÷ 410M), that's **about 290 GB a year**. Hence monthly partitions.

**14. Cost.** ₹48 lakh = ₹48,00,000 ÷ ₹84 = **about $57,000 a month (illustrative)**.

## In plain English

It's Diwali eve at a big railway terminus, and every passenger, whatever their train, has been told they need one stamp from a single "fee counter" before boarding. The clerk at that counter is fast: about 3 seconds a stamp. But there's one of him, and two thousand people want a stamp every minute.

Opening more platforms doesn't help: everyone still queues for the same stamp. Hiring porters to bring people to the queue faster makes it longer. The crowd spills into the concourse until nobody can reach the ticket windows or the exits, while the trains sit half-empty.

The fix is to ask what the stamp is for. Nobody checks it at the gate. So stop stamping, and keep a tally sheet the clerk updates every ten seconds from the tickets sold. For the one counter whose stamp really is checked, open sixteen windows. And for the families travelling together, sell one group ticket instead of a thousand singles.

Where the analogy breaks: a crowded concourse is visible, and people complain loudly. Lock waiters are invisible: CPU is 23%, the dashboards are calm, and the first sign is that logins fail for reasons that have nothing to do with logins.

## Edge cases and exceptions

- **Append-only house accounts need a close procedure.** The balance is rollup plus tail. Month-end close must compute it inside a single snapshot, or a posting committing during the close can be counted in one report and not another.
- **The rollup watermark depends on short transactions.** If a transaction were allowed to stay open for minutes, a posting with a lower id could commit after the watermark passed it. Keep `idle_in_transaction_session_timeout` and `statement_timeout` tight on ledger roles.
- **Batch journals lock 1,000 employee rows for about 45 ms.** An employee's own payout can wait up to that long during the salary run. Lock order prevents deadlocks; it doesn't prevent the wait.
- **Sub-accounts run dry unevenly.** With 16 prefund sub-accounts and skewed payouts, one can hit its floor while others have plenty. The fall-through and the rebalancer must be tested at 2× peak, or payouts fail with money in the bank.
- **`lock_timeout` turns waits into errors.** Clients must retry with the same idempotency key, with backoff and jitter, or a hot row becomes a retry storm.
- **PgBouncer is now a single point of failure.** Run several instances behind the services, and alert on client wait time, not just server connections.

## How to use this in an interview

Hot rows appear in almost every ledger, inventory and counter design question: "a flash sale on one product", "one merchant gets most of the payments", "a celebrity's like counter". The interviewer wants to see you find the row before you buy the hardware.

**Things to say:**

1. "Let me list the rows every write touches. Any row touched by more than a few hundred writes a second is a hot row, whatever the CPU says."
2. "One row's throughput is about 1 ÷ lock-hold time. At 3 ms that's about 300 a second; no instance size changes that much."
3. "If no decision reads the balance, I don't maintain it under a lock: append postings and roll up. If a decision does read it, I split it into sub-accounts with floors and a rebalancer."
4. "Batch work should take fewer, bigger locks: one debit of the employer per thousand credits, with a deterministic batch key so the run can restart."
5. "Waiters hold connections, so I cap lock waits with `lock_timeout`, pool with PgBouncer in transaction mode, and size the pool with Little's law."

| Red flag | Strong answer |
|---|---|
| "Scale the database vertically." | "CPU is 23%. The limit is lock-hold time on one row; a faster box moves 312 to about 357 a second against 1,600 of demand." |
| "Add more pods to drain the backlog." | "More pods are more waiters holding more connections. I'd shed or fail fast at the hot row instead." |
| "The fee account is just another account." | "It's the one account every payout touches. Nobody checks its balance, so it shouldn't be locked at all." |

**Bar-raiser follow-up:** *"Your fees account is now rollup plus tail. At midnight on the last day of the month, finance wants the exact balance as of 23:59:59.999. How do you give it to them?"*

**Answer:** Don't use a timestamp or a `posting_id` cutoff on its own: sequence ids are assigned at insert, not commit, and `created_at` is set inside the transaction, so a posting stamped 23:59:59 can commit at 00:00:01. Define the cutoff as a database snapshot instead. At midnight, start a `REPEATABLE READ` transaction; everything committed is visible, everything after isn't. Inside it, read the rollup and sum the tail postings visible in that snapshot. Record the snapshot's identifiers with the close, so the number can be reproduced. Postings are append-only, so the same snapshot always gives the same answer. Anything that committed after it belongs to the next period by definition.

## Mini-challenges

> **Mini-challenge:** Every payout locks one shared house row. The lock is held from `SELECT … FOR UPDATE` to commit, about 3.2 ms, including the WAL flush. What's the most payouts a second that one row can pass? A vendor promises a database with a faster disk that cuts the hold to 2.8 ms. What's the new ceiling, and would it have saved salary morning?

<details><summary>Answer</summary>

One row behaves like a single server: one transaction at a time holds the lock. The service rate is 1 ÷ hold time.

- At 3.2 ms: 1 ÷ 0.0032 = **312.5 payouts a second**.
- At 2.8 ms: 1 ÷ 0.0028 = **357 a second**, a 14% improvement.

Salary morning needed 1,600 payouts a second through that row. Utilisation would fall from 1,600 ÷ 312.5 = 5.1 to 1,600 ÷ 357 = 4.5. Anything above 1 means the queue grows for as long as demand lasts, so the faster disk only changes how quickly the pool fills: backlog growth drops from 1,287.5 to 1,243 a second on that row. It would not have saved salary morning. Removing the lock (append-only) or multiplying the rows (sub-accounts) changes the answer; a faster disk only shaves it.

</details>

> **Mini-challenge:** Payouts arrive at 1,600 a second against a row ceiling of 312.5, and P-0042's credits at 650 a second against the same ceiling on the employer row. Each waiter holds a database connection, and there are 2,000. How long until the connections are gone? What changes if PgBouncer sits in front with a pool of 200 and a 1-second `lock_timeout`?

<details><summary>Answer</summary>

Backlog growth is demand minus service, per hot row:
- fees: 1,600 − 312.5 = 1,287.5 a second;
- employer: 650 − 312.5 = 337.5 a second;
- total: **1,625 new waiters a second**.

2,000 ÷ 1,625 = **about 1.2 seconds** to exhaustion. After that, every request needing the primary fails.

With PgBouncer and `lock_timeout = 1s`, a waiter can hold a server connection for at most about a second before it errors and releases it. The 200 server connections can still fill with waiters, but they're the *ledger* pool's 200: payments, fraud and the other pools have their own, and the extra 2,200 clients wait in PgBouncer's cheap queue, not in PostgreSQL backends. You'd see payout errors on the hot path instead of a company-wide outage. That's a bulkhead, not a cure: the hot rows still need fixing.

</details>

> **Mini-challenge:** P-0042 pays 180,000 riders. Today each credit is its own journal, locking employer row 700042 for 3.2 ms. Phase B packs 1,000 credits into each journal, taking about 45 ms. How long is the employer row locked in total, before and after? What's the shortest possible time to post the whole file before and after, if the employer row is the only limit?

<details><summary>Answer</summary>

Before: 180,000 journals × 3.2 ms = 576 seconds of employer-row lock time. Because one row passes at most 312.5 transactions a second, the file can't post faster than 180,000 ÷ 312.5 = **576 s, about 9.6 minutes**, and at the scheduled 650 a second it built a queue instead.

After: 180,000 ÷ 1,000 = 180 journals × 45 ms = **8.1 seconds** of employer-row lock time. The row now allows 1 ÷ 0.045 = 22 batch journals a second, which is 22,000 credits a second, far above any rate Kosh would choose.

So the file's speed is no longer set by the employer row. It's set by deliberate throttling (to protect payouts and logins) and by the 1,000 employee rows each batch locks. That's why the rehearsal credited 1.84 million salaries in 6 min 10 s, on purpose, not in 8 seconds.

</details>

## Check your understanding

1. **What does `wait_event_type = Lock` with `wait_event = transactionid` tell you about a backend in `pg_stat_activity`?**

<details><summary>Answer</summary>

The backend is waiting for a heavyweight lock, and specifically for another transaction to finish, which is what a row-level lock wait looks like: it wants a row that transaction holds. Waiters behind it show `tuple`. 1,912 row-lock waiters on salary morning meant the database was queueing, not working, which is why CPU sat at 23%.

</details>

2. **What does PgBouncer's transaction mode never support, according to its documentation?**

<details><summary>Answer</summary>

Session state: `SET`/`RESET`, `LISTEN`, `WITH HOLD` cursors, SQL-level `PREPARE`/`DEALLOCATE`, session-level advisory locks, and some temporary-table modes. A server connection belongs to a client only for one transaction, so anything tied to a session can land on the wrong connection. Kosh's statement job hit the advisory-lock case.

</details>

3. **What happens if a new product launch adds a second fee posting, to `H-FEES-INCOME`, on every P2P transfer after Phase B?**

<details><summary>Answer</summary>

Nothing bad. 900001 is now append-only (`maintain_balance = false`), so a posting to it is an insert with no lock and no in-place update. The P2P journal still locks only the two customer rows. The rollup picks up the fees every 10 seconds. That's the payoff of removing the lock instead of widening it.

</details>

4. **What happens if someone sets `maintain_balance = false` on `H-PARTNER-PREFUND` to "fix a lock wait"?**

<details><summary>Answer</summary>

The lock wait disappears, and so does the check. Payouts would no longer be refused when the prefund float can't cover them, so Kosh could send money it hasn't prefunded and the partner would reject or the float would go negative. Append-only is only for balances that gate no decision; gating balances need sub-accounts with floors.

</details>

5. **A merchant settlement account receives 2,000 credits a second, and nothing ever checks its balance before crediting. Sub-accounts or append-only? Why?**

<details><summary>Answer</summary>

Append-only. Credits to it gate no decision, so there's no reason to lock and update a balance row on every credit; append postings and roll up. If payouts *from* that account need a funds check, add a held, checked balance for that debit path only, or split it into sub-accounts with floors.

</details>

6. **For the statement generator's "only one copy runs" guarantee behind PgBouncer, would you use `pg_advisory_lock` or `pg_advisory_xact_lock`? Why?**

<details><summary>Answer</summary>

`pg_advisory_xact_lock`, taken at the start of the job's transaction. It's released automatically when the transaction ends, so it works when PgBouncer hands each transaction a possibly different server connection. A session-level lock can be taken on one connection and released on another, so it leaks. If the job needs a lock across many transactions, run it through a small session-mode pool instead.

</details>

7. **With a lock hold of 3.2 ms, how many sub-accounts does a gating balance need to serve 4,000 checked debits a second at a utilisation of no more than 0.5?**

<details><summary>Answer</summary>

Each sub-account passes 312.5 a second. At ρ = 0.5, each should carry at most 156.25 a second. 4,000 ÷ 156.25 = 25.6, so 26 sub-accounts; in practice round to 32 for even hashing. Sixteen would run each at 4,000 ÷ 16 = 250, ρ = 0.8, which leaves little headroom for skew.

</details>

8. **The ledger handles 5,200 writes a second, each holding a server connection for about 6 ms. How many server connections are busy on average, and what headroom does a pool of 200 give?**

<details><summary>Answer</summary>

Little's law: 5,200 × 0.006 = 31.2 connections busy on average. 200 ÷ 31.2 = about 6.4× headroom, enough to absorb bursts and slow transactions without clients queueing in PgBouncer. The 2× rehearsal peaked at 142 server connections, still comfortably inside the pool.

</details>

## Key takeaways

- **Contention isn't capacity.** One row passes about 1 ÷ lock-hold time transactions a second; at 3.2 ms that's 312.5, on any hardware.
- **Find the hot rows before you buy hardware.** List the rows every write touches; CPU at 23% with a queue is the signature.
- **Don't lock what nobody reads.** Append-only with rollups for balances that gate nothing; sub-accounts with floors for balances that gate decisions.
- **Batch work takes fewer, bigger locks**, with deterministic keys so a crashed run can resume.
- **Waiters hoard connections.** `lock_timeout`, a pooler in transaction mode and Little's law keep a hot row from taking the whole company down.
- **One writer owns the ledger.** The rules from three chapters now live behind one service, one API and one pool.

## What next?

- **Next:** [Chapter 4 · Two wallets, one limit](#sc-s5-c4). Joint accounts with one shared overdraft, cross-border partners who retry, and an isolation level that promised less than everyone believed.
- **Deep dive:**
  - [Shared fee and suspense accounts cap the ledger](#perf-m01/h-q21-shared-fee-and-suspense-accounts-cap-the-ledger)
  - [Lock waits exhaust authorisation connection pools](#perf-m04/h-q158-lock-waits-exhaust-authorisation-connection-pools)
  - [Transaction pooling pitfalls: session state doesn't travel](#db-postgres-scale/h-transaction-pooling-pitfalls-session-state-doesn-t-travel)
  - [Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding)
- **Challenge the team:**
  - Kosh's largest merchant will soon receive 5,000 card payments a second and wants a live balance on its dashboard. Design its account so that nothing locks a hot row and the dashboard is never more than 2 seconds old.
  - If you could keep only one of Phase A's six actions, which would you keep, and what would the morning have looked like without the other five?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [The series map](#sc-story)

## Sources

- PostgreSQL documentation, *Explicit locking* (row locks, advisory locks, lock order): https://www.postgresql.org/docs/current/explicit-locking.html
- PostgreSQL documentation, *Monitoring statistics* (`pg_stat_activity`, wait events): https://www.postgresql.org/docs/current/monitoring-stats.html
- PostgreSQL documentation, *Connections and authentication* (`max_connections`, reserved connections): https://www.postgresql.org/docs/current/runtime-config-connection.html
- PgBouncer, *Features* (pool modes and what transaction pooling doesn't support): https://www.pgbouncer.org/features.html
- TigerBeetle, *Performance* (batching, and why a few hot accounts carry much of the traffic): https://docs.tigerbeetle.com/concepts/performance/
- Square Engineering, *Books: an immutable double-entry accounting database service*: https://developer.squareup.com/blog/books-an-immutable-double-entry-accounting-database-service/
- Financial Conduct Authority, *FCA fines RBS, NatWest and Ulster Bank Ltd for IT failures* (June 2012 overnight-processing incident): https://www.fca.org.uk/news/press-releases/fca-fines-rbs-natwest-and-ulster-bank-ltd-42m-for-it-failures
