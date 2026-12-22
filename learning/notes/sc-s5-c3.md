---
title: Kosh · Ch 3 · Payday gridlock
track: The Scale Chronicles
date: 2026-12-15
summary: On a salary morning with 1.14 million accounts, every payout locks the same company rows, and every salary credit of Kosh's biggest client locks the same employer row. One row can commit only 312.5 transactions a second. Waiting requests use up all 2,000 database connections in 1.2 seconds, and the whole company goes down while CPU is at 23%. The fix stops locking rows nobody checks, batches salary journals, adds PgBouncer and splits the app so that one service writes the ledger.
---

It's salary day, and a tiny new fee has just been added to payouts. This chapter shows how one busy database row can stop a whole company.

## Learning objectives

After reading this page, you'll be able to:

- Work out how many transactions one locked row can serve.
- Explain how waiting requests use up all connections.
- Say why a bigger database doesn't fix a hot row.
- Size a connection pool with Little's law.
- Choose where to split the first service.

## In short

Here's the whole chapter in brief. A **row lock** lets only one transaction change a row at a time.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Kosh now pays the salaries of twelve payroll clients: 920,000 employees on the 1st. A new ₹2 fee for instant payouts started the same morning. It was added as one more posting (one journal line) on every payout journal.

So now:

- Every payout locks two shared company rows (house rows): the fees account and the payout-clearing account.
- Every salary credit from the biggest client locks that employer's account row.

What went wrong:

- A row lock is held for about 3.2 ms. So one row can serve at most 312.5 transactions a second.
- Payouts arrive at 1,600 a second. The employer's credits arrive at 650 a second.
- Requests queue up, and each one holds a database connection while it waits. All 2,000 connections are used up in about 1.2 seconds.
- Then every request that needs the primary (main database) fails: logins, balances, money checks.
- CPU is at 23%. The server is not too small. Everyone is waiting for one row.

The fix:

- Stop keeping stored balances that nobody checks.
- Put salary credits into journals of 1,000 credits each.
- Share a small set of connections with PgBouncer (a connection pooler).
- Split the single big app, so one service owns the ledger.

| Scale card | Value |
|---|---|
| Accounts | 1.14M (690,000 active on salary day) |
| Peak RPS | 41,000 (5,000 money journals a second) |
| Data | 0.6 TB |
| Latency target (latency means response time) | Balance p99 250 ms; transfer p99 400 ms |
| Monthly cost | ₹48 lakh, about $57,000 (illustrative) |

> **Related tracks:** [Shared fee and suspense accounts cap the ledger](#perf-m01/h-q21-shared-fee-and-suspense-accounts-cap-the-ledger) · [PgBouncer pool modes](#db-postgres-scale/h-pgbouncer-pool-modes-and-how-transaction-pooling-works) · [Sizing the pool](#db-postgres-scale/h-sizing-the-pool) · [Blocking vs deadlock](#db-concurrency/h-blocking-vs-deadlock)

## Words you need

| Word | Simple meaning |
|---|---|
| Row lock | "I am changing this row. Others must wait." |
| Hot row | One row that very many transactions want at once |
| Contention | Many requests fighting for the same thing |
| House account | Kosh's own account, such as the fees account |
| Posting | One line in the journal: one debit or one credit |
| Connection | An open line between the app and the database |
| Connection pool | A limited set of connections that are reused |
| PgBouncer | A tool that shares a few database connections among many clients |
| Transaction mode | PgBouncer lends a connection for one transaction only |
| Append-only | New rows are only added, never changed |
| Rollup | A saved total that a job updates from new rows |
| Sub-account | One account split into several smaller ones |
| Little's law | Busy slots = requests per second × seconds each one takes |
| Primary / replica | The main database / a read-only copy of it |
| Outage | The system is down for users |

## Previously on Kosh

Start with a short reminder of the last salary day.

In [Chapter 2](#sc-s5-c2), the payout code checked money on a replica that was 29.6 seconds behind. 1,140 accounts went overdrawn (below zero) by ₹38.6 lakh on an instant payment system with no undo. Kosh fixed it properly:

- money decisions only on the primary;
- a hold (money set aside) the moment a rider taps;
- a CHECK constraint (a database rule) that refuses any overdraft;
- two replicas with opposite settings.

The second salary day had no problems. Then Subhash load-tested the new ₹2 payout fee at 300 payouts a second. He saw 41 transactions waiting for one row, `900001 H-FEES-INCOME`, with a lock-wait p99 of 177 ms. The employer row for client P-0042 had waits too.

Padma walked in with twelve signed payroll clients: 1.14 million accounts on one salary morning, with the fee starting the same day. Arvind said, "It's one more INSERT."

## 1 · The scene and the scale numbers

It's salary morning again, in a new war room. Look at the new numbers.

**The 1st, 08:58. A meeting room with glass walls in Lower Parel.**

Kosh has 45 people now, and a war room (incident room) with a glass wall. On the glass is the T-account (debit and credit sketch) that Vimala drew after the load test, drawn again after the office move.

It has one row on the credit side, `900001 H-FEES-INCOME`, with forty-one arrows pointing at it. Under it she wrote: *"312.5 a second. Then what?"* Nobody answered. The load test "passed".

At 08:58 twelve salary files are waiting. P-0042's is first: 180,000 riders. Then come eleven employers with 740,000 more.

Mallika is on call. Ketan is there, because fraudsters test new accounts on salary day. Jaya has a new tab in `RECON_FINAL_v7_REALFINAL.xlsx` called `PAYDAY_INTRADAY`.

Padma is reading Jaya's 08:30 report, with the brass *tijori* next to her keyboard.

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
| Bandwidth (network traffic) | about 0.59 Gbit/s | 41,000 × 1.8 KB = 73.8 MB/s |
| Latency SLA | Balance p50 30 ms, p95 90 ms, p99 250 ms; transfer p99 400 ms | |
| Availability target | 99.95% | 21.9 minutes a month |
| Database | Primary 64 vCPU, 512 GB RAM, `max_connections = 2000`; app pods 80 × pool 25 = 2,000 | |
| Team | 45 | |
| Monthly cost | ₹48 lakh, about $57,000 (illustrative) | |

As always, the reads are not the hard part. They go to the replicas that Chapter 2 designed. The hard part is 5,000 money journals a second. Today there is one more problem hidden inside them: *which rows* those journals touch.

**The business goal.** Twelve HR heads have told 920,000 employees that their salary arrives at 09:00. One bad morning, and Kosh Salary is a trial that failed.

## 2 · The architecture before it breaks

This shows the single app and database as they stand today.

The app is still one Django monolith (one single app), `kosh-api`. It now runs on 80 pods (copies of the app), each with a pool of 25 connections. That is up to 2,000 connections to a primary set to `max_connections = 2000`.

PgBouncer was set up for testing last month and never switched on: "we've never come close".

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

**The main paths:**

1. **A payout.** The rider taps Withdraw, and `hold()` sets aside ₹X + ₹2. Later the worker calls `post_hold()`. Since this morning it writes one journal with **three** postings:
   - debit the customer ₹X + 2;
   - credit `900002 H-PAYOUT-CLEARING` ₹X;
   - credit `900001 H-FEES-INCOME` ₹2.
2. `post_journal()` locks **every** account in the journal, lowest id first (Chapter 1's deadlock rule). So 900001 always comes before 900002. Then it adds the postings, updates every `account_balance` row and commits. The function does not look at `maintain_balance`. That column has existed since Chapter 1, and nothing reads it.
3. **A salary credit.** Each employee gets one journal: debit the employer's account (for P-0042, `700042`), credit the employee. P-0042 alone has 180,000 journals, and each one locks row 700042.
4. The time from lock to commit on a balance row covers: lock, add postings, update balances, write the change log to disk (flush WAL), commit. It is about **3.2 ms**.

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

A customer's balance must be locked, because the money check depends on it. But nobody checks `900001 H-FEES-INCOME`. It is still locked on every payout, for 3.2 ms.

## 3 · The mistake and the war room

Salary credits begin. A three-line change turns out to matter a lot.

### The mistake

The ₹2 fee was released as a three-line change: one more posting in the payout journal. Arvind reviewed it ("it's one more INSERT"). It passed every test at 50 payouts a second.

That review was the chance to spot the house rows. It is easy to see why nobody did:

- House accounts "don't have customers".
- The general `post_journal()` treated every account the same way. In Chapter 1, that was its strength.
- The forecast that took payouts from 140 to 1,600 a second only looked at capacity: CPU, IOPS (disk operations per second), connections. Nobody asked *which rows* every payout touches.

There is a deeper point, and Vimala will say it at 10:15. Even before the fee, every payout already locked `900002 H-PAYOUT-CLEARING`. At 1,600 payouts a second, that row alone would have hit the same limit of 312.5.

The fee did not create the narrow gate. It moved the queue to 900001, the hot row with the lowest number in lock order. The real mistake was older: keeping a live balance under lock for accounts whose balance controls nothing. The system allowed it.

### Live incident timeline

| Time | Event |
|---|---|
| 08:58:00 | 12 salary files waiting; P-0042 first |
| 09:00:00 | Salary credits begin; P-0042 planned at 650 a second |
| 09:00:01 | Payout rush begins: riders who see their salary tap Withdraw |
| 09:00:02 | First request waits for row `900001 H-FEES-INCOME` |
| 09:00:04 | `pg_stat_activity`: 1,410 backends (database processes) waiting on `Lock` |
| 09:00:06 | Pool used up. App logs: `db pool exhausted: waited 5.00 s for a connection (size 25, in use 25)` |
| 09:00:40 | Alert: `api error rate 71% (1 min) · SLO 99.95% · burn rate 1420x` |
| 09:01:00 | Balance screen fails for everyone. Posts: "Kosh ate my salary" |
| 09:03:00 | Mallika declares SEV-1 (the most serious level); her timer starts |
| 09:04:00 | Ketan: "Credential stuffing?" (attackers trying stolen passwords) "Logins are failing." |
| 09:05:00 | Autovacuum (database cleanup) on `posting` is seen and suspected |
| 09:07:00 | Salary loading paused |
| 09:09:00 | `lock_timeout = 500ms`, `statement_timeout = 3s` for the payments role; waiting backends ended; errors come back quickly; pool recovers |
| 09:12:00 | Padma: "920,000 people's salary, on the 1st. Tell me a time, not a theory." |
| 09:20:00 | Fees and payout-clearing rows set to `maintain_balance = false`; urgent fix deployed |
| 09:28:00 | Subhash: "So one ₹2 fee row is the most important customer we have?" Vimala: "It's the only customer who never sleeps." |
| 09:40:00 | PgBouncer switched on in transaction mode |
| 09:55:00 | Salary starts again at 280 a second per employer; P-0042 needs 10.7 minutes |
| 10:40:00 | All salaries credited, about 100 minutes late |

### The war room

```plaintext
#inc-0019-payday-gridlock   (created 09:03 by mallika.deshpande)

[PagerDuty] TRIGGERED  INC-0019  api error rate 71% (1m) · SLO 99.95% · burn rate 1420x
  service: kosh-api   urgency: high   assigned: mallika.deshpande   escalation: arvind.kamath
  09:00:40 triggered · 09:00:52 acked
[PagerDuty] TRIGGERED  INC-0020  pg connections 1994/2000 (kosh-ledger-primary)
  09:00:41 triggered · 09:00:52 acked (grouped into INC-0019)

mallika.deshpande  09:03  SEV-1. Clock's running: 00:00. What we know: 71% errors on every
                          endpoint that uses the primary, pool used up. What we think: no
                          idea yet. What we do: Vimala on pg_stat_activity, Subhash on the
                          deploy diff, Ketan on login failures, everyone else hands off.
arvind.kamath      09:03  primary CPU is 23%. scaling pods 80 → 160 to clear the backlog
vimala.ranganathan 09:04  Please don't. More pods are more waiters. Give me two minutes.
ketan.sinha        09:04  Logins failing from every region at once. Credential stuffing looks
                          exactly like this. Last time I said "ring", it was one by 09:41.
mallika.deshpande  09:05  Noted, Ketan, and fair. Get the failure reasons.
subhash.mishra     09:05  autovacuum is running on posting. could that be blocking?
vimala.ranganathan 09:06  1,912 backends waiting on row locks. Blocking tree coming.
mallika.deshpande  09:07  Pausing salary loading. Riders keep what's already credited.
padma.chatterjee   09:12  920,000 people's salary, on the 1st. Tell me a time, not a theory.
mallika.deshpande  09:12  Pool is back since 09:09, errors down to 4%. Salary starts again
                          when we know this won't repeat. Honest guess: before 10:00.
padma.chatterjee   09:13  Then 10:00 is the time I give twelve HR heads. Don't make me a liar.
vimala.ranganathan 09:15  Two rows. 900001 fees, 1,288 waiters. 700042, P-0042's employer
                          row, 604 waiters. Everything else is waiting for the pool, not a lock.
arvind.kamath      09:16  the fee. it's one more INSERT
vimala.ranganathan 09:16  It's one more lock. On a row nobody reads.
subhash.mishra     09:28  so one ₹2 fee row is the most important customer we have?
vimala.ranganathan 09:28  It's the only customer who never sleeps.
mallika.deshpande  09:29  removing the "pg_conn_high_warn" alert from the wall. it fired daily
                          at 1,500 connections and we all muted it.
```

Padma taps the *tijori* twice and starts calling HR heads.

## 4 · Live debugging

The team looks at what each connection is waiting for. Then they follow the chain.

**09:05 to 10:15, the glass room.** Mallika's timer is on the screen. Vimala's T-account from the load test is still on the glass. She taps it with the marker every time someone says "database".

### Step 1 · The error panel

```plaintext
kosh-api · 09:00–09:10                       5xx rate   pool wait p99   p99 latency
09:00:00                                       0.1%        2 ms          41 ms
09:00:06                                      38%       5,000 ms      5,012 ms
09:00:40                                      71%       5,000 ms      5,009 ms
09:09:30 (after lock_timeout)                  4%          31 ms        540 ms
error class: db pool exhausted 98.6% · other 1.4%
```

The pool wait p99 is stuck at the pool's 5,000 ms timeout on every endpoint that uses the primary.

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

1,912 of 2,000 connections are waiting for a heavyweight lock. This is a queue for a row lock. The first one waiting for a row shows `transactionid`: it waits for the holder to finish.

Everyone behind it shows `tuple`. Add 44 idle in transaction and 38 working, and the total is 1,994. The database is not busy. It is waiting.

### Step 3 · The blocking tree

`pg_blocking_pids()` tells you, for each waiting backend, which backends are blocking it. Vimala follows each chain to the first one and asks which row it holds:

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

There are two rows: the fees account and the biggest client's employer account. Nothing waits for `900002 H-PAYOUT-CLEARING`. Subhash is puzzled until Vimala draws the lock order: 900001 always comes before 900002.

Only the holder of 900001 can reach 900002, so the queue forms at the first hot row. Chapter 1's deadlock rule turned a deadlock risk into one neat, very long queue.

### Step 4 · Throughput through the gate

```plaintext
committed per second, 09:00:02–09:00:06
  payout journals ......... 309 /s     (demand 1,600 /s)
  P-0042 salary credits ... 311 /s     (demand   650 /s)
  other employers ......... 1,190 /s   (demand 1,350 /s, not row-bound, starved of connections)
lock hold on 900001, from the lock-trace log: p50 3.1 ms, mean 3.2 ms
```

Both are stuck just under 312.5, which is 1 ÷ 0.0032 s. That is the most transactions one row can pass when each holds the lock for 3.2 ms. A row is like a single counter with one queue. When more arrive than it can serve, the queue grows without limit.

```plaintext
utilisation ρ = demand ÷ service rate
  900001 fees:      1,600 ÷ 312.5 = 5.1
  700042 employer:    650 ÷ 312.5 = 2.1
backlog growth:  (1,600 − 312.5) + (650 − 312.5) = 1,287.5 + 337.5 = 1,625 waiters/s
connections:     2,000 ÷ 1,625 = 1.2 s to exhaustion
```

Every waiting request holds a connection. With 1,625 new waiters a second, all 2,000 connections are gone in about 1.2 seconds. Then logins, money checks, holds and reads that fall back to the primary all fail. Two rows took the company down.

### Step 5 · Resource check

```plaintext
kosh-ledger-primary · 09:00–09:10
  CPU 23%   iowait 2%   disk IO 9% of provisioned   WAL 8.5 MB/s   buffer hit 99.7%
  network 0.4 Gbit/s    memory: shared_buffers 128 GB, 31% dirty
```

The biggest database Kosh has ever paid for is mostly doing nothing.

> **Wait, why this?** *"Why not just buy the biggest database the cloud sells? We are about to be ten times bigger anyway."* — Subhash Mishra
>
> **Reasoning and trade-offs** (Vimala):
> - Look at the resources: CPU 23%, IO (disk work) 9%. Nothing is full. You would buy more of something you are not using.
> - The limit is the lock-hold time on one row. A faster server might cut 3.2 ms to about 2.8 ms (faster WAL write, faster processor core). One row then goes from 312 to 357 transactions a second. Demand is 1,600. ρ (load compared with capacity) falls from 5.1 to 4.5. The queue still grows without limit.
> - Bigger servers also take longer to switch over in a failure, and cost more while doing nothing at 23%.
> - Contention is a queue, not a shortage. You fix a queue by removing the need to wait (do not lock what nobody reads). Or you open more counters (split a row that must be checked), or make fewer, bigger trips (batch).
> - *When the other choice is better:* when a resource really is full: CPU at 90%, disk at its limit, memory overloaded. Then a bigger server is the fastest and safest fix, and Kosh used it happily in month 5.

### Step 6 · The code diff

Subhash looks at the deploy log:

```diff
 def payout_postings(acct, amount_paise):
-    return [(acct, "D", amount_paise),
-            (900002, "C", amount_paise)]
+    return [(acct, "D", amount_paise + FEE_PAISE),
+            (900002, "C", amount_paise),
+            (900001, "C", FEE_PAISE)]          # ₹2 instant-payout fee
```

It is three lines. One more INSERT, and one more `FOR UPDATE` on a row that every payout in the country now shares.

### Red herring: autovacuum on `posting`

At 09:05 someone sees an autovacuum on `posting`, Kosh's biggest table. People are often suspicious of big vacuum jobs.

```sql
SELECT relid::regclass, phase, heap_blks_scanned, heap_blks_total
  FROM pg_stat_progress_vacuum;
--  posting | scanning heap | 1,204,118 | 15,728,640
```

The vacuum is scanning the table and using about 4% of disk work. The lock of a plain (non-FULL) vacuum does not block row updates, and nothing in the blocking tree points to it. Mallika cancels it anyway, and the number of waiters does not change.

**Ruled out.** The vacuum starts again at 11:00, because 410 million rows need it.

### Red herring: "We need a bigger database"

Arvind's 09:03 plan to add more pods and a bigger database are the same idea: more capacity. Step 5 rules it out. More pods would have made it worse: each adds 25 more connections, all waiting behind 900001. Mallika cancels the extra pods at 09:04. **Ruled out**.

### Red herring: credential stuffing

Failed logins jumped from 0.2% to 68% in one minute, from everywhere at once. It was right to be suspicious.

```plaintext
login failures 09:00–09:09:  412,000
  reason = "db pool timeout"        409,880  (99.5%)
  reason = "wrong OTP / password"     2,120  (0.5%, normal rate for salary morning)
devices: 97% seen before · IPs: normal mobile carrier mix · no single ASN above 3%
```

A login writes a session row on the primary, so logins failed like everything else. The wrong-password rate was normal. **Ruled out.** Ketan sticks a note saying "pool timeout" on his monitor, next to Chapter 2's "the screen lied".

### The root cause

There were two kinds of hot rows. They got 1,600 and 650 requests a second, but each row can pass only 312.5 a second. Requests waiting for a lock kept holding their database connections.

There were 2,000 connections and no pooler, so the queue used them all in 1.2 seconds. A problem on two rows became an outage for the whole company.

The blocking tree shows the split: 1,288 waiters on the fees row, 604 on the employer row and 20 elsewhere, 1,912 in total. The fees row was hot because every payout locked it. Without the fee, the clearing row would have been the hot one.

The employer row was hot because each salary credit was its own journal.

## 5 · The two-phase fix

Phase A pauses work to recover. Phase B removes the busy rows.

> [!IMPORTANT]
> One row can pass only about one divided by its lock time. Bigger hardware won't change that.

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 09:07 | Pause salary loading | Salaries are late; HR heads call Padma |
| 09:09 | `lock_timeout = 500ms`, `statement_timeout = 3s` for the payments role; end the waiting backends | Requests fail quickly instead of keeping connections. Apps retry with Chapter 1's idempotency keys, so retries are safe. |
| 09:20 | `maintain_balance = false` on 900001 and 900002, and `post_journal()` obeys it; a rollup job runs every 60 s | House balances are only as new as the last rollup; month-end closing needs the rollup |
| 09:40 | PgBouncer (tested last month) switched on, in transaction mode | The statement job's **session-level advisory lock breaks**; changed to `pg_advisory_xact_lock` the same day |
| 09:55 | Salary starts again at 280 a second per employer (ρ = 0.9) | P-0042 takes 643 s (180,000 ÷ 280) |
| 10:30 | Separate pools for reads and writes (a bulkhead, so one cannot use up the other) | More settings to look after |

The 09:09 change. Within a minute, a total outage became 4% errors.

```sql
ALTER ROLE kosh_payments SET lock_timeout = '500ms';
ALTER ROLE kosh_payments SET statement_timeout = '3s';
-- role settings apply to new sessions: end the stuck waiters so pods reconnect with them
SELECT count(pg_terminate_backend(pid))
  FROM pg_stat_activity
 WHERE usename = 'kosh_payments' AND wait_event_type = 'Lock';
--  1903
```

A request that cannot get the row in 500 ms now gives up and returns its connection. This does not make the hot rows any faster. It stops them from taking everything else down.

The 09:20 fix teaches `post_journal()` to read the flag it has ignored since Chapter 1:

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

Every posting is still written, and the trigger still checks that the journal balances. What stops is the lock and update on rows whose balance decides nothing. A payout now locks only one row: the customer's.

The 09:40 surprise: in transaction mode, PgBouncer lends a server connection for one transaction only. So session settings and session locks do not stay with you. Session-level advisory locks (locks your own code defines, tied to one connection) are on its "never supported" list.

The statement job took `pg_advisory_lock()` on one server connection and released it on another. So the unlock returned false and the lock was never freed. Changing to `pg_advisory_xact_lock()` fixed it by lunchtime.

Mallika planned the salary restart:

- First, P-0042 alone at 280 a second (643 s, done at 10:06).
- Then a ten-minute pause while Vimala watched lock waits.
- Then the other eleven files, two at a time, at 280 a second each.

The last credit arrived at 10:40.

### Phase B · The permanent fix

**Design goals** (written on the glass, under the old T-account):

1. **Lock only what a decision reads.** If no decision depends on a balance, do not keep it under a lock.
2. **If a balance must be checked and is hot, split it.** More counters, each with its own floor (lowest allowed value).
3. **For batch work, make fewer, bigger trips.** One employer lock per thousand employees, not one per employee.
4. **Connections are limited.** Share them through a pool, work out its size with Little's law, and never let waiting requests keep them.
5. **One writer owns the ledger.** Clear ownership, separate pools, and one place for the rules.

**1. House accounts become append-only.** Nothing checks the balance of `H-FEES-INCOME` or `H-PAYOUT-CLEARING`, so nothing needs to lock them. Their postings are added like everyone else's.

Their balance is calculated when needed, not stored and updated. [The Finance Domain track explains why two transfers at the same time cannot both pass a money check on one row](#fin-ledger/h-concurrency-why-two-400-transfers-can-t-both-pass). The lesson here is the other side of that: if there is no check, there is no need for the lock.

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

Vimala insists on one detail. `posting_id` comes from a sequence (an automatic counter). The number is given at insert time, not at commit time.

So a posting with a lower id can be committed *after* one with a higher id. If the rollup jumped straight to the highest id it could see, a late lower id would be missed for ever.

So the `:watermark` (the point the rollup counts up to) is the highest id that was visible 10 seconds earlier. `statement_timeout` and `idle_in_transaction_session_timeout` limit ledger transactions to a few seconds. So by then every lower id has been committed or cancelled.

**2. The one house account that controls decisions is split.** Next quarter, instant payouts move to a float (money paid in advance) at a second partner bank. It is called `H-PARTNER-PREFUND` in the ledger. Its balance *does* control decisions: a payout cannot be sent if the float cannot cover it. So it cannot be append-only. Instead it is split:

- 16 sub-accounts, `H-PARTNER-PREFUND-00` to `-15`, each with its own floor.
- A payout picks a sub-account using a hash (a number made from its payout id).
- If that one is near its floor, the payout moves to the next.
- A rebalancer job moves money between sub-accounts every 10 seconds.
- Sixteen counters give 16 × 312.5 = 5,000 checked debits a second.

> **Wait, why this?** *"Why stop keeping the fee balance? Split it into 32 sub-accounts like the float, and we keep a live balance."* — Arvind Kamath
>
> **Reasoning and trade-offs** (Vimala):
> - Sub-accounts make the gate wider: 32 × 312.5 = 10,000 a second. That works today. But every payout still takes a lock it does not need. The limit is still there, just further away. At 3× growth you would be splitting the fees account again.
> - Append-only removes the lock completely. A payout then locks only the customer's own row. That grows with the number of customers, not with the number of payouts.
> - Cost: the fee balance is "the last rollup plus the newer rows", not one stored number. Finance must accept a number that is 10 seconds old on the dashboard. Closing the day needs a snapshot (fixed view) procedure.
> - Sub-accounts also need a rebalancer. Some can run out while others have money, and reports must add up 32 rows.
> - *When the other choice is better:* when the balance **controls a decision**. Examples are the partner float, a merchant's settlement money, or the funding account of a card programme. Then you need a checked balance, and sub-accounts are the right way to make it wider.

**3. Employer batch journals.** A salary file becomes journals of up to 1,000 credits, each with one debit on the employer:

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

P-0042's 180,000 credits become 180 journals. Each takes about 45 ms (1,001 postings, 1,001 balance rows locked in id order, one WAL write). So the employer row is locked for 180 × 45 ms = **8.1 seconds** in total, instead of 180,000 separate locks.

The idempotency key is made from the run details, not random. So if loading crashes, you can simply start again, and batches already committed return the saved result. Subhash underlines "deterministic" (same input, same key) twice in the Why Book.

He does not yet know how important it will be in Chapter 6.

**4. `posting` split by month (partitioned).** It has 410 million rows today and grows by about 1 billion a year. With one partition per month:

- indexes stay small;
- rollup and statement scans read only recent data;
- old months can be moved to cheaper storage.

[The PostgreSQL track covers declarative partitioning](#db-postgres-scale/h-declarative-partitioning-one-logical-table-many-physical-ones). Kosh partitions on `created_at` and keeps the primary key `(posting_id, created_at)`.

**5. PgBouncer, sized with Little's law.** The database stops pretending that it can handle 2,000 working connections.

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

- PostgreSQL `max_connections` goes down from 2,000 to **600**: 400 for the four server pools above, the rest for admin, replication, migrations and the superuser reserve.
- Little's law for the ledger: 5,200 writes a second × about 6 ms per transaction = **31 server connections busy** at the planned peak. A pool of 200 is more than 6× spare room.
- 120 `ledger-svc` pods × 20 client connections = 2,400 clients, sharing 200 server connections. A client waits in PgBouncer's queue (cheap), not in a PostgreSQL backend (expensive, and counted in `max_connections`).
- `lock_timeout = 1s` stays for ever on ledger writes. A hot row can make requests fail, but it cannot make them keep connections.

**6. The first service boundaries.** The single app is split along the lines that today's incident showed:

**6. The first service boundaries.** The monolith splits along the lines today's incident drew:

| Service | Language | Owns | Notes |
|---|---|---|---|
| `ledger-svc` | Go | The ledger database. **The only writer.** | API: `PostJournal`, `Hold`, `PostHold`, `VoidHold`, `GetBalance`. Owns the lock order, `maintain_balance`, rollups and timeouts |
| `payments-svc` | Kotlin | Payout state machine, sponsor-bank adapter | Calls `ledger-svc`; never writes ledger tables |
| `fraud-svc` | Python | Synchronous rules on Redis velocity counters | At most 30 ms in the payment path |
| `notify-svc` | Python | SMS and push from the outbox | |
| `statement-svc` | Python | Statements and payslips | Reads `replica-reports` only |
| `api-gateway` | | Auth, rate limits, idempotency-key enforcement | |

The aim is not to have microservices just to have them. The rules from three chapters now sit behind one API with one owner, and nothing else can touch the tables.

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

A payout after the fix, from start to end:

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

**The practice test.** A fake salary day at 2× the plan, against a copy of production of the same size: 1.84 million credits and 3,200 payouts a second.

- hot-row lock wait p99: **4.8 s → 3 ms**;
- payouts p99 **180 ms**;
- PgBouncer server connections reached **142 of 200** at most;
- database CPU **38%**;
- all 1.84 million salaries credited in **6 min 10 s**, slowed on purpose so payouts and logins keep spare room.

## 6 · Wait, why this? Rapid-fire questions

These questions cover batch runs, pooling and splitting services.

### Q1. Why not run payroll overnight in a batch, like banks do?

*Asked by Padma Chatterjee.*

**Reasoning and trade-offs:** Vimala's answer starts with "We did, for twenty years."

- An overnight batch accepts a long delay and in return gets a lot of work done with no waiting on locks.
- But Kosh's riders are promised salary at 09:00, many before their first shift. "It'll be there tomorrow" loses the client.
- Batch jobs can also fail badly. The RBS, NatWest and Ulster Bank incident of June 2012 began with an upgrade to the system that ran overnight account updates. Millions of customers did not have correct balances for weeks. Batch paths are production paths too.

*When the other choice is better:* for work that nobody is waiting for right now: adding interest, end-of-day fee transfers, creating statements. Kosh will run exactly that kind of job in Chapter 6, and find out what can go wrong with it.

### Q2. Why use PgBouncer's transaction mode when it breaks advisory locks?

*Asked by Mallika Deshpande.*

**Reasoning and trade-offs:** Because only transaction mode solves today's problem.

- **Session mode** gives each client its own server connection for as long as the client stays connected. Kosh already had that with no pooler: 2,400 clients would need 2,400 backends.
- **Statement mode** cannot run transactions with several statements, and every journal is one.
- **Transaction mode** shares connections. A client has a server connection only while its transaction runs. So 2,400 mostly idle clients share 200 backends.

The price is that session settings and locks do not stay with you. PgBouncer lists what it never supports in this mode: `SET`, `LISTEN`, SQL-level prepared statements, `WITH HOLD` cursors and session-level advisory locks. The fix is to find the few users of these (here, one statement job) and move them to versions that last one transaction.

*When the other choice is better:* session mode is right for long-running admin tools, database migration tools and anything that really needs session settings. These usually go through a separate small pool.

### Q3. Why split into services now, and not keep a modular monolith?

*Asked by Subhash Mishra.*

**Reasoning and trade-offs:** Three things changed.

- **Ownership:** there are 45 engineers, and the ledger's rules are now so detailed that one team must own them and review every change.
- **Failure isolation:** today a report query, a login rush or a payroll file could all fight for one pool. Separate services get separate pools and separate limits.
- **A single writer:** only one service may write ledger tables. So rules like "lock only maintained accounts" or "1-second lock timeout" cannot be skipped by code in another module.

The costs are real: network calls (a few milliseconds each), API versions and tracing requests across services. There are also half-failures between `payments-svc` and `ledger-svc` that a function call never had (Chapter 4 deals with those).

*When the other choice is better:* while one team owns everything and the boundary is still changing. Then a modular monolith (one app with strict internal parts) gives most of the benefit without the network.

### Q4. Why keep fraud scoring synchronous if it adds up to 30 ms to every payout?

*Asked by Ketan Sinha.*

**Reasoning and trade-offs:** Because a payout on an instant rail is final. If you say no after the money has left, you have not made a decision. You are only reporting a loss.

- Thirty milliseconds out of a 400 ms transfer budget is affordable.
- The rules are cheap: Redis velocity counters (payouts per account per hour, new receiver plus large amount, many accounts paying one destination).
- If `fraud-svc` is slow or down, payouts use simple rules with lower amount limits. They do not "allow everything".

*When the other choice is better:* scoring later is right for patterns that need hours or days of data. An example is mule networks (accounts used to move stolen money) spread over many accounts. It is also right for actions that can still be undone, where marking them later is cheaper than slowing every payment.

## 7 · The cliffhanger

The next salary day is calm. Then a new festival comes into view.

**Six weeks later. A Wednesday, 17:45.**

The next salary day ran with 1.3 million accounts, a 3 ms hot-row p99 and no incident. Padma sent all twelve HR heads the practice-test numbers before they asked. Mallika's wall of mystery alerts has one fewer: `pg_conn_high_warn` is gone, replaced by a real alert on how long clients wait in PgBouncer.

Subhash's Why Book has 95 pages. Jaya has rebuilt the house-accounts tab of `RECON_FINAL_v7_REALFINAL.xlsx` using the rollups. She says it now balances "faster than I can drink tea".

Kosh Together, the joint family account, has been in beta (early testing) for a month: two wallets, with one shared overdraft limit on a joint parent account. Mallika has added a nightly check of the balances.

```plaintext
projection drift check · joint accounts (beta, 1,800 accounts)
below shared overdraft floor: 3 accounts, total ₹1,240   status: "rounding?" (ack'd)
```

Someone marked it as seen and called it rounding. Subhash looks at it for a long time. Three accounts are below a *shared* floor. Each wallet has its own row, its own lock and its own CHECK. The floor that matters belongs to neither row.

He opens the Why Book at a new page, writes "rounding?", and leaves the question mark open.

At 18:00 Padma gathers everyone by the glass wall, under the old T-account.

"Two launches. **Kosh Global**: money from the UAE and Singapore, through exchange-house partners, and payments going abroad. And **Kosh Together** goes national: joint family accounts, with a shared ₹50,000 overdraft. The board's target is **10 million accounts in 12 months**."

Ketan says quietly: "Cross-border means partners. Partners retry."

Vimala adds one line under the T-account on the glass: *"Two wallets. One limit. Who holds the lock?"*

**→ Next: [Chapter 4 · Two wallets, one limit](#sc-s5-c4)**

## The maths, step by step

This section works out the row limit, connections and allowed downtime.

**1. Accounts and DAU.** 920,000 + 220,000 = **1.14M**. Salary-day DAU 690,000 ÷ 1.14M = 61%.

**2. Reads.** Balance: 520,000 sessions ÷ 20 s = 26,000. Total: 26,000 + 6,500 + 300 + 3,000 = **35,800**.

**3. Writes, journals and postings.**
- Salary: 920,000 ÷ 460 s = **2,000 a second**. Of that, P-0042 was planned at 650 a second (180,000 ÷ 650 = 277 s).
- Writes: 2,000 + 1,600 + 900 + 500 + 200 = **5,200**.
- Money journals: 2,000 + 1,600 + 900 + 500 = **5,000**.
- Postings: 2 × 2,000 + 3 × 1,600 + 2 × 900 + 3 × 500 = 4,000 + 4,800 + 1,800 + 1,500 = **12,100 a second**.
- Peak: 35,800 + 5,200 = **41,000 RPS**.
- Read:write: 35,800 ÷ 5,200 = **6.9:1**.
- Peak: 35,800 + 5,200 = **41,000 RPS**. Read:write 35,800 ÷ 5,200 = **6.9:1**.

**4. Bandwidth.** 41,000 × 1.8 KB = 73.8 MB/s × 8 = 590 Mbit/s, **about 0.59 Gbit/s**.

**5. The limit of one row.** The lock is held for 3.2 ms. The service rate μ = 1 ÷ 0.0032 = **312.5 transactions a second**. At 2.8 ms: 1 ÷ 0.0028 = **357**.

**6. Utilisation (demand ÷ capacity).** Fees row: 1,600 ÷ 312.5 = **5.12**. Employer row: 650 ÷ 312.5 = **2.08**. Anything above 1 means a queue that keeps growing while the demand lasts.

**7. Using up the connections.**
- Queue growth, fees row: 1,600 − 312.5 = 1,287.5.
- Queue growth, employer row: 650 − 312.5 = 337.5.
- Total: **1,625 waiters a second**.
- 2,000 connections ÷ 1,625 = **1.23 s**.
- In real life: first waiter at 09:00:02, pool used up at 09:00:06, because the payout rush built up over a few seconds.
- Blocking tree at that point: 1,288 + 604 + 20 = 1,912. Plus 44 idle in transaction and 38 active = **1,994 of 2,000**.

**8. Error budget (allowed downtime).** 99.95% of a 30.4-day month allows 0.05% × 43,800 min = **21.9 minutes**.
- Burn rate (how fast the budget is used) at 71% errors: 71% ÷ 0.05% = **1,420×** the safe rate.
- About 9 minutes at about 71% errors (09:00:06 to 09:09) equals about 6.4 minutes of total outage. That is **29% of the month's budget** in nine minutes, without counting late salaries.

**9. Phase A salary restart.**
- 280 ÷ 312.5 = ρ **0.90**.
- P-0042: 180,000 ÷ 280 = 643 s = **10.7 min** (09:55 to 10:06).
- Then a 10-minute check.
- Then the other 740,000 credits, two files at a time: 740,000 ÷ 560 = 1,321 s = 22 min, ending at about 10:38.
- All credited by **10:40**.

**10. Batch journals.** 180,000 ÷ 1,000 = 180 journals × 45 ms = **8.1 s** of lock time on the employer row. Before, there were 180,000 locks of 3.2 ms each. That is 576 s of lock time, one after another. At 312.5 a second, it cannot run faster than 9.6 minutes.

**11. Sub-accounts.** 16 × 312.5 = **5,000** checked debits a second for the partner float; 32 × 312.5 = **10,000** for Arvind's idea.

**12. Pool sizing.**
- Little's law: 5,200 writes a second × 0.006 s = **31.2 busy server connections**. 200 ÷ 31.2 = **6.4× spare room**.
- Clients: 120 pods × 20 = **2,400**, sharing 200 server connections.
- Server pools: 200 + 80 + 40 + 80 = **400** of `max_connections = 600`.
- Practice test peak was 142 of 200 at 2× load: about twice the average busy count (62), plus short bursts at the start of each salary batch.

**13. Storage.**
- About 2.7 million postings a day, so `posting` grows by about 1 billion rows a year.
- About 290 bytes a row with indexes (120 GB ÷ 410M).
- That is **about 290 GB a year**. So monthly partitions are needed.

**14. Cost.** ₹48 lakh = ₹48,00,000 ÷ ₹84 = **about $57,000 a month (illustrative)**.

## In plain English

The same problem is told as a single fee counter at a busy station.

It is the evening before Diwali at a big railway station. Every passenger, on any train, is told they need one stamp from a single "fee counter" before boarding. The clerk at that counter is fast: about 3 seconds for each stamp.

But there is only one clerk, and two thousand people want a stamp every minute.

- Opening more platforms does not help. Everyone still queues for the same stamp.
- Hiring porters to bring people to the queue faster only makes it longer.
- The crowd fills the whole station until nobody can reach the ticket windows or the exits, while the trains are half empty.

The fix is to ask what the stamp is for. Nobody checks it at the gate. So stop stamping.

The clerk keeps a count sheet and updates it every ten seconds from the tickets sold. For the one counter where the stamp really is checked, open sixteen windows. And for families travelling together, sell one group ticket, not a thousand single tickets.

Where the comparison fails: you can see a crowded station, and people complain loudly. Requests waiting for a lock are invisible. CPU is 23%, the dashboards look calm, and the first sign is that logins fail for reasons that have nothing to do with logins.

## Edge cases and exceptions

These are the limits of the new design to remember.

- **Append-only house accounts need a closing procedure.** The balance is the rollup plus the newer rows. Month-end closing must work it out inside one snapshot. Otherwise a posting committed during closing may be counted in one report and not in another.
- **The rollup watermark depends on short transactions.** Suppose a transaction could stay open for minutes. Then a posting with a lower id could be committed after the watermark passed it. Keep `idle_in_transaction_session_timeout` and `statement_timeout` short on ledger roles.
- **Batch journals lock 1,000 employee rows for about 45 ms.** An employee's own payout can wait that long during the salary run. Lock order prevents deadlocks. It does not prevent waiting.
- **Sub-accounts do not empty evenly.** With 16 float sub-accounts and uneven payouts, one can reach its floor while others have plenty. Test the move-to-next step and the rebalancer at 2× peak. Otherwise payouts fail while the bank has money.
- **`lock_timeout` turns waits into errors.** Apps must retry with the same idempotency key, waiting longer each time and by a random amount. Otherwise a hot row becomes a flood of retries.
- **PgBouncer is now a single point of failure.** Run several copies behind the services. Alert on client wait time, not just on server connections.

## How to use this in an interview

Here's how to explain hot rows and pooling in an interview.

Hot rows appear in almost every design question about ledgers, stock or counters. Examples are "a flash sale on one product", "one merchant gets most of the payments" and "a celebrity's like counter". The interviewer wants to see you find the row before you buy hardware.

**Things to say:**

1. "Let me list the rows that every write touches. Any row touched by more than a few hundred writes a second is a hot row, whatever the CPU says."
2. "One row can handle about 1 ÷ lock-hold time. At 3 ms that is about 300 a second. No server size changes that much."
3. "If no decision reads the balance, I do not keep it under a lock. I add postings and roll them up. If a decision does read it, I split it into sub-accounts with floors and a rebalancer."
4. "Batch work should take fewer, bigger locks: one employer debit per thousand credits, with a batch key that is always the same, so the run can restart."
5. "Waiting requests hold connections. So I limit lock waits with `lock_timeout`, use PgBouncer in transaction mode, and size the pool with Little's law."

| Red flag | Strong answer |
|---|---|
| "Scale the database vertically." | "CPU is 23%. The limit is lock-hold time on one row. A faster server moves 312 to about 357 a second, and demand is 1,600." |
| "Add more pods to drain the backlog." | "More pods mean more waiting requests holding more connections. I would reject or fail fast at the hot row instead." |
| "The fee account is just another account." | "It is the one account every payout touches. Nobody checks its balance, so it should not be locked at all." |

**Bar-raiser (extra hard) follow-up:** *"Your fees account is now rollup plus newer rows. At midnight on the last day of the month, finance wants the exact balance as of 23:59:59.999. How do you give it to them?"*

**Answer:** Do not use only a timestamp or a `posting_id` cut-off. Sequence ids are given at insert, not at commit. `created_at` is also set inside the transaction. So a posting stamped 23:59:59 can be committed at 00:00:01. Use a database snapshot as the cut-off instead.

- At midnight, start a `REPEATABLE READ` transaction. It sees everything already committed, and nothing committed later.
- Inside it, read the rollup and add up the newer postings it can see.
- Record the snapshot's identifiers with the closing, so the number can be produced again.
- Postings are only added, never changed, so the same snapshot always gives the same answer.
- Anything committed after it belongs to the next period.

## Mini-challenges

Practise the sums on row limits before reading the answers.

> **Mini-challenge:** Every payout locks one shared house row. The lock is held from `SELECT … FOR UPDATE` to commit, about 3.2 ms, including the WAL write. What is the most payouts a second that one row can pass? A seller promises a database with a faster disk that cuts the hold time to 2.8 ms. What is the new limit, and would it have saved salary morning?

<details><summary>Answer</summary>

One row works like one counter: only one transaction at a time holds the lock. The service rate is 1 ÷ hold time.

- At 3.2 ms: 1 ÷ 0.0032 = **312.5 payouts a second**.
- At 2.8 ms: 1 ÷ 0.0028 = **357 a second**, a 14% improvement.

Salary morning needed 1,600 payouts a second through that row. Utilisation would fall from 1,600 ÷ 312.5 = 5.1 to 1,600 ÷ 357 = 4.5. Above 1, the queue grows for as long as demand lasts.

So the faster disk only changes how quickly the pool fills: queue growth on that row drops from 1,287.5 to 1,243 a second. It would not have saved salary morning. Removing the lock (append-only) or adding rows (sub-accounts) changes the answer. A faster disk only improves it slightly.

</details>

> **Mini-challenge:** Payouts arrive at 1,600 a second, and one row can pass only 312.5. P-0042's credits arrive at 650 a second on the employer row, with the same limit. Each waiting request holds a database connection, and there are 2,000. How long until the connections are gone? What changes if PgBouncer is in front, with a pool of 200 and a 1-second `lock_timeout`?

<details><summary>Answer</summary>

The queue grows by demand minus service rate, for each hot row:
- fees: 1,600 − 312.5 = 1,287.5 a second;
- employer: 650 − 312.5 = 337.5 a second;
- total: **1,625 new waiters a second**.

2,000 ÷ 1,625 = **about 1.2 seconds** until all are used. After that, every request that needs the primary fails.

With PgBouncer and `lock_timeout = 1s`, a waiting request holds a server connection for about one second at most. Then it gets an error and frees it.

- The 200 server connections can still fill with waiting requests. But these are only the *ledger* pool's 200.
- Payments, fraud and the other pools have their own.
- The extra 2,200 clients wait in PgBouncer's cheap queue, not in PostgreSQL backends.

You would see payout errors on the hot path, not an outage for the whole company. That is a bulkhead (a wall that limits damage), not a cure. The hot rows still need fixing.

</details>

> **Mini-challenge:** P-0042 pays 180,000 riders. Today each credit is its own journal, which locks employer row 700042 for 3.2 ms. Phase B puts 1,000 credits into each journal, which takes about 45 ms. How long is the employer row locked in total, before and after? What is the shortest possible time to post the whole file before and after, if the employer row is the only limit?

<details><summary>Answer</summary>

Before: 180,000 journals × 3.2 ms = 576 seconds of lock time on the employer row. One row passes at most 312.5 transactions a second. So the file cannot be posted faster than 180,000 ÷ 312.5 = **576 s, about 9.6 minutes**. At the planned 650 a second, it built a queue instead.

After: 180,000 ÷ 1,000 = 180 journals × 45 ms = **8.1 seconds** of lock time on the employer row. The row now allows 1 ÷ 0.045 = 22 batch journals a second. That is 22,000 credits a second, far more than Kosh would ever choose.

So the employer row no longer decides how fast the file goes. Two other things do: slowing down on purpose (to protect payouts and logins), and the 1,000 employee rows that each batch locks. That is why the practice test credited 1.84 million salaries in 6 min 10 s, on purpose, not in 8 seconds.

</details>

## Check your understanding

1. **What do `wait_event_type = Lock` and `wait_event = transactionid` tell you about a backend in `pg_stat_activity`?**

<details><summary>Answer</summary>

The backend is waiting for a heavyweight lock. It is waiting for another transaction to finish, which is what a row-lock wait looks like: it wants a row that the other transaction holds. Those waiting behind it show `tuple`. 1,912 row-lock waiters on salary morning meant the database was queuing, not working. That is why CPU was at 23%.

</details>

2. **According to its documentation, what does PgBouncer's transaction mode never support?**

<details><summary>Answer</summary>

Session state (things tied to one connection): `SET`/`RESET`, `LISTEN`, `WITH HOLD` cursors, SQL-level `PREPARE`/`DEALLOCATE`, session-level advisory locks, and some temporary-table modes. A client has a server connection for one transaction only. So anything tied to a session can end up on the wrong connection. Kosh's statement job hit the advisory-lock case.

</details>

3. **What happens if a new product adds a second fee posting, to `H-FEES-INCOME`, on every P2P transfer after Phase B?**

<details><summary>Answer</summary>

Nothing bad. 900001 is now append-only (`maintain_balance = false`). So a posting to it is just an insert, with no lock and no update. The P2P journal still locks only the two customer rows. The rollup collects the fees every 10 seconds. That is the reward for removing the lock instead of widening it.

</details>

4. **What happens if someone sets `maintain_balance = false` on `H-PARTNER-PREFUND` to "fix a lock wait"?**

<details><summary>Answer</summary>

The lock wait goes away, and so does the check. Payouts are no longer refused when the float cannot cover them. So Kosh could send money it has not paid in advance, and the partner would reject it or the float would go below zero.

Append-only is only for balances that control no decision. Balances that control decisions need sub-accounts with floors.

</details>

5. **A merchant settlement account receives 2,000 credits a second. Nothing ever checks its balance before adding a credit. Sub-accounts or append-only? Why?**

<details><summary>Answer</summary>

Append-only. Credits to it control no decision, so there is no reason to lock and update a balance row on every credit. Add postings and roll them up. If payouts *from* that account need a money check, add a checked balance with holds for that debit path only, or split it into sub-accounts with floors.

</details>

6. **The statement job must run as "only one copy". Behind PgBouncer, would you use `pg_advisory_lock` or `pg_advisory_xact_lock`? Why?**

<details><summary>Answer</summary>

`pg_advisory_xact_lock`, taken at the start of the job's transaction. It is freed automatically when the transaction ends. So it works when PgBouncer gives each transaction a different server connection.

A session-level lock can be taken on one connection and released on another, so it is never freed. If the job needs a lock across many transactions, run it through a small session-mode pool instead.

</details>

7. **Take a lock hold of 3.2 ms.** How many sub-accounts does a decision balance need to serve 4,000 checked debits a second at a utilisation of 0.5 or less?

<details><summary>Answer</summary>

Each sub-account passes 312.5 a second. At ρ = 0.5, each should carry at most 156.25 a second. 4,000 ÷ 156.25 = 25.6, so 26 sub-accounts. In practice, round up to 32 so the hash spreads evenly.

With sixteen, each would get 4,000 ÷ 16 = 250, ρ = 0.8, which leaves little room if the spread is uneven.

</details>

8. **The ledger handles 5,200 writes a second, each holding a server connection for about 6 ms. How many server connections are busy on average, and what headroom does a pool of 200 give?**

<details><summary>Answer</summary>

Little's law: 5,200 × 0.006 = 31.2 connections busy on average. 200 ÷ 31.2 = about 6.4× spare room. That is enough for sudden bursts and slow transactions without clients queuing in PgBouncer. The 2× practice test reached 142 server connections at most, still well inside the pool.

</details>

## Key takeaways

- **Contention is not capacity.** One row passes about 1 ÷ lock-hold time transactions a second. At 3.2 ms that is 312.5, on any hardware.
- **Find the hot rows before you buy hardware.** List the rows that every write touches. CPU at 23% with a queue is the typical sign.
- **Do not lock what nobody reads.** Use append-only with rollups for balances that control nothing. Use sub-accounts with floors for balances that control decisions.
- **Batch work takes fewer, bigger locks.** Use keys that are always the same, so a crashed run can continue.
- **Waiting requests keep connections.** `lock_timeout`, a pooler in transaction mode and Little's law stop a hot row from taking the whole company down.
- **One writer owns the ledger.** The rules from three chapters now sit behind one service, one API and one pool.

## What next?

- **Next:** [Chapter 4 · Two wallets, one limit](#sc-s5-c4). Joint accounts with one shared overdraft, foreign partners who retry, and an isolation level that promised less than everyone believed.
- **Deep dive:**
  - [Shared fee and suspense accounts cap the ledger](#perf-m01/h-q21-shared-fee-and-suspense-accounts-cap-the-ledger)
  - [Lock waits exhaust authorisation connection pools](#perf-m04/h-q158-lock-waits-exhaust-authorisation-connection-pools)
  - [Transaction pooling pitfalls: session state doesn't travel](#db-postgres-scale/h-transaction-pooling-pitfalls-session-state-doesn-t-travel)
  - [Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding)
- **Challenge the team:**
  - Kosh's largest merchant will soon receive 5,000 card payments a second and wants a live balance on its dashboard. Design its account so that nothing locks a hot row and the dashboard is never more than 2 seconds old.
  - If you could keep only one of Phase A's six actions, which would you keep? What would the morning have looked like without the other five?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [The series map](#sc-story)

## Sources

- PostgreSQL documentation, *Explicit locking* (row locks, advisory locks, lock order): https://www.postgresql.org/docs/current/explicit-locking.html
- PostgreSQL documentation, *Monitoring statistics* (`pg_stat_activity`, wait events): https://www.postgresql.org/docs/current/monitoring-stats.html
- PostgreSQL documentation, *Connections and authentication* (`max_connections`, reserved connections): https://www.postgresql.org/docs/current/runtime-config-connection.html
- PgBouncer, *Features* (pool modes and what transaction pooling doesn't support): https://www.pgbouncer.org/features.html
- TigerBeetle, *Performance* (batching, and why a few hot accounts carry much of the traffic): https://docs.tigerbeetle.com/concepts/performance/
- Square Engineering, *Books: an immutable double-entry accounting database service*: https://developer.squareup.com/blog/books-an-immutable-double-entry-accounting-database-service/
- Financial Conduct Authority, *FCA fines RBS, NatWest and Ulster Bank Ltd for IT failures* (June 2012 overnight-processing incident): https://www.fca.org.uk/news/press-releases/fca-fines-rbs-natwest-and-ulster-bank-ltd-42m-for-it-failures
