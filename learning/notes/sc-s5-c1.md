---
title: Kosh · Ch 1 · Money from nowhere
track: The Scale Chronicles
date: 2026-12-15
summary: Kosh's wallet MVP keeps each balance in a mutable column and moves money with two separately committed UPDATEs, so one slow SMS gateway destroys ₹1.89 lakh, a well-meant fix script then creates ₹18,400, and the cure is an immutable double-entry journal with idempotency keys.
---

## In short

Kosh is a three-month-old Mumbai wallet for delivery riders and drivers. A licensed sponsor bank holds the real money in one pool account; Kosh's database says whose money it is. Each balance is a number in a column, and a transfer is two `UPDATE` statements with an SMS call in between. Django commits each statement on its own, so the two halves of a transfer are two separate transactions.

One Friday evening the SMS gateway slows to 11 seconds a call. Gunicorn kills any worker silent for 30 seconds, so 45 workers die between the debit and the credit, and ₹1,89,200 simply stops existing. The mobile app retries after 20 seconds with no idempotency key, so 19 transfers happen twice. On Saturday a one-line fix script refunds too much, and Kosh's books now show ₹18,400 more than the bank holds.

The fix is an immutable, balanced double-entry journal, one transaction per movement, idempotency keys created on the phone, balances derived from postings, and corrections only as reversals.

| Scale card | Value |
|---|---|
| Accounts | 3,200 (900 daily active) |
| Peak RPS | 12 (0.15 transfers per second) |
| Data | 180 MB |
| Latency target | Balance p99 400 ms; transfer p99 4 s, which is itself the smell |
| Monthly cost | ₹42,000, about $500 (illustrative) |

**You'll learn:**

- why two atomic statements don't make an atomic transfer, and what Django's autocommit really does;
- how a hard worker timeout plus a client retry turns a slow dependency into lost and duplicated money;
- why reconciliation totals can see destroyed money but can never see duplicates;
- how a balanced journal, a deferred constraint trigger and an idempotency key stored in the same commit remove both failure classes;
- why corrections must be reversals with maker-checker, never `UPDATE balance`;

> **Related tracks:** [Every money movement as balanced entries](#fin-ledger/h-every-money-movement-as-balanced-entries) · [Idempotent transfers](#fin-ledger/h-idempotent-transfers) · [ACID, from the inside](#db-concurrency/h-acid-from-the-inside) · [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works)

## Meet the cast

| Name | Role | Defining trait |
|---|---|---|
| **Padma Chatterjee** | CEO and co-founder | Ex-bank treasury head from Kolkata. Calm voice, merciless questions. Taps a brass *tijori* (strongbox) paperweight when worried. "Whose money is it, and where is it right now?" |
| **Arvind Kamath** | CTO and co-founder | Mangaluru engineer who wrote the MVP over two weekends. Optimist, loves PostgreSQL, hates ceremony. "Postgres can do that." Before every incident he says "it's one UPDATE". |
| **Vimala Ranganathan** | Staff Engineer, ex-core-banking | Twenty years on a bank's core system and its mainframe end-of-day batch. Dry and exact. Draws T-accounts on any surface. "Money is never created or destroyed. Only misplaced." |
| **Subhash Mishra** | Junior Developer, first job | From Prayagraj. Asks "but why?" and writes the answers in his "Why Book", which is 12 pages long by the end of this chapter. |
| **Mallika Deshpande** | On-call SRE, contractor (full-time from Chapter 2) | Pune, calm under fire, runs incidents with a visible timer. "Clock's running. What do we know, what do we think, what do we do?" Her pager tone is a temple bell. |
| **Jaya Pandit** | Finance operations, two days a week (full-time from Chapter 2) | Chartered accountant, patient, unshakeable. Keeps the recon in `RECON_FINAL_v7_REALFINAL.xlsx`. "The bank statement doesn't lie. It just arrives late." |
| **Ketan Sinha** | Head of Fraud and Risk (joins in Chapter 2) | Former bank fraud investigator. "Every anomaly is fraud until proven boring." |

Everyone else is role-only: the sponsor bank's relationship manager, an angry rider, the SMS gateway's support desk.

## 1 · The scene and the scale numbers

**Saturday, 08:30. A three-desk corner of a co-working space in Mumbai.**

Jaya Pandit comes in on Saturdays because the sponsor bank's statement for Friday lands at 08:00. Her method is simple: add up every balance in Kosh's `accounts` table, and compare it with the pool account, the one real bank account that holds every rider's money. The two numbers should be identical.

On Saturday the two numbers are not identical.

Kosh's books say riders own ₹1,42,36,810. The bank says it holds ₹1,44,26,010. Kosh owes its customers **₹1,89,200 less** than the bank holds for them.

Jaya re-runs the query, then sends Padma the two numbers and a question mark. Eleven minutes later, Padma replies with the sentence the whole company will learn to dread: *"Whose money is it, and where is it right now?"*

Nobody knows. Every dashboard was green all Friday night: CPU under 18%, balance p99 210 ms. Mallika's one alert fired once, for six minutes, and fixed itself. Here's the twelve-week-old system.

| Item | Value | How we got it |
|---|---|---|
| Accounts | 3,200 | Beta: delivery riders and drivers |
| Daily active users | 900 | 28% of accounts |
| Requests per day | 126,000 | 900 DAU × 18 min a day in the app × 6 balance polls a minute = 97,200 polls, plus 28,800 other requests |
| Peak RPS | **12** | The evening 3 hours carry 35% of the day: 44,100 ÷ 10,800 s = 4.1 RPS; the peak minute runs at 3× that, 12.3, so 12 |
| Peak reads | 11.4 RPS | Balance polls 9.5, history 1.6, profile 0.3 |
| Peak writes | 0.6 RPS | Transfers 0.15, login and OTP 0.3, profile 0.15 |
| Read:write | 19:1 | 11.4 ÷ 0.6 |
| Transfers | 1,350 a day, average ₹2,900 | ₹39.15 lakh a day. The evening carries 40%: 540 in 10,800 s = 0.05 a second; the peak minute is 0.15 a second |
| Data | 180 MB | 3,200 accounts, 95,000 transfer rows, sessions and logs |
| Payloads | Balance response 0.6 KB; transfer request 0.4 KB, response 0.8 KB | |
| Bandwidth | about 0.19 Mbit/s | 12 RPS × about 2 KB on the wire = 24 KB/s |
| Latency SLA | Balance p50 60 ms, p95 180 ms, p99 400 ms. Transfer p50 1.9 s, p99 4 s | The transfer is slow because the SMS calls sit inside it. That's the smell |
| Availability target | 99.5% | 3.65 hours of downtime a month allowed |
| Hosting | 1 VM (4 vCPU, 16 GB), gunicorn with 9 sync workers (2 × 4 + 1), PostgreSQL 16 on one small managed instance | |
| Team | 5 | Plus Jaya two days a week |
| Monthly cost | ₹42,000, about $500 (illustrative) | VM, managed Postgres, SMS credits |

Read that table the way Vimala does. The hard part is not the 11.4 reads a second; any laptop serves those. It's the 0.15 money movements a second, each of which must be **correct, durable and exactly once**. That stays true at every scale this season.

**The business goal.** Padma is weeks from signing Kosh's first payroll client. Its HR head will ask one question in due diligence: "Can you prove your books balance every day?" On Saturday morning, the honest answer is no.

## 2 · The architecture before it breaks

Arvind built Kosh over two weekends. For 0.15 transfers a second, it's a reasonable, boring shape.

```mermaid
flowchart LR
  app["Rider app<br/>20 s HTTP timeout<br/>1 automatic retry"] --> nginx["nginx"]
  nginx --> guni["gunicorn<br/>9 sync workers<br/>kills a worker silent 30 s"]
  guni --> api["kosh-api<br/>Django monolith"]
  api -- "UPDATE sender, commit 1" --> db[("kosh-db<br/>PostgreSQL 16<br/>accounts.balance")]
  api -- "sync HTTP, no timeout" --> sms["SMS gateway"]
  api -- "UPDATE receiver, commit 2" --> db
  api -- "log lines" --> logs["app and gunicorn logs"]
  bank["Sponsor bank<br/>pool account statement"] --> recon["Jaya's recon<br/>sum of balances vs pool"]
  db --> recon
```

The tables are as small as the company:

```sql
CREATE TABLE accounts (
  id       bigint PRIMARY KEY,
  user_id  bigint NOT NULL,
  balance  numeric(14,2) NOT NULL DEFAULT 0      -- the only record of who owns what
);
CREATE TABLE transfers (                          -- written at the very end, as a log
  id         bigserial PRIMARY KEY,
  sender     bigint, receiver bigint,
  amount     numeric(14,2),
  created_at timestamptz DEFAULT now()
);
```

**The hot path for `POST /transfer`:**

1. The rider taps **Send**; the app posts `{to, amount}` and starts a 20-second timer.
2. nginx hands it to one of 9 gunicorn sync workers, each handling one request at a time.
3. `validate()` reads the sender's balance and checks it in Python.
4. `UPDATE accounts SET balance = balance - amount WHERE id = sender`. Django is in its default autocommit mode, so this statement **commits immediately**, as the Django docs put it: "Each query is immediately committed to the database, unless a transaction is active".
5. SMS to the sender: "₹4,500 debited". The HTTP client has **no timeout**; the gateway "never takes more than a second".
6. `UPDATE accounts SET balance = balance + amount WHERE id = receiver`. Commit number two.
7. SMS to the receiver: "₹4,500 credited". Still no timeout.
8. `INSERT INTO transfers …`, then the log line "transfer done", then `200 OK`.
9. If the app hears nothing within 20 seconds, it retries **once**, automatically, with the same body and **no idempotency key**.
10. If a gunicorn worker is silent for more than 30 seconds, the gunicorn master kills it and starts a fresh one, per gunicorn's documented `timeout` setting (default 30).

The code, as it shipped:

```python
# transfers/views.py  (autocommit: every statement is its own transaction)
def transfer(a, b, amt):
    log("transfer started", a, b, amt)
    Account.objects.filter(id=a).update(balance=F("balance") - amt)  # commit 1
    sms(a, f"₹{amt} debited")                                        # no timeout
    Account.objects.filter(id=b).update(balance=F("balance") + amt)  # commit 2
    sms(b, f"₹{amt} credited")                                       # no timeout
    Transfer.objects.create(sender=a, receiver=b, amount=amt)
    log("transfer done", a, b, amt)
```

Look at what Arvind got *right*: `F("balance") - amt` makes the database compute the new value from the current row, so two concurrent debits can't lose an update. Each statement on its own is atomic.

Vimala drew it on the back of an auto-rickshaw receipt in her first week:

```text
  A pays B Rs 4,500 (both wallets are Kosh liabilities)

        Wallet A                    Wallet B
     Dr        Cr               Dr        Cr
   4,500                                 4,500
   ---- commit 1 ----           ---- commit 2 ----

  Between the two commits, Rs 4,500 exists nowhere.
  Debits on the left, panic on the right.
```

## 3 · The mistake and the war room

### The mistake

Nobody did anything careless. Arvind wrote two correct, atomic statements on a weekend, for a company with 40 users. Django's default made each its own transaction: sensible for a blog, dangerous for a bank. The SMS gateway had a perfect eleven-week record, so a missing timeout looked like a missing nicety. Gunicorn's 30-second kill is a good safety valve that can't know a worker is halfway through moving money. The app's retry was added by a contractor to "feel reliable on bad 4G".

Each decision was reasonable alone. Together they left a **gap between two commits** that a slow call could hold open, a hard kill that could land inside it, and a retry that could repeat the whole thing. The system allowed it.

### Live incident timeline

| Time | Event |
|---|---|
| Fri 19:40:12 | SMS gateway p50 jumps from 0.9 s to 11 s. No alert: SMS latency isn't monitored |
| Fri 19:47:30 | First transfer takes longer than 20 s; the app silently retries it |
| Fri 19:52:40 | First gunicorn log line: `[CRITICAL] WORKER TIMEOUT (pid:4127)` |
| Fri 20:15:04 | Mallika's monitor fires: `kosh-api 5xx 2.1% (threshold 2%)`. It self-resolves at 20:21:40. She makes a note |
| Fri 21:49:11 | 45th and last worker kill |
| Fri 21:55:00 | SMS gateway recovers. Dashboards green all evening: CPU 18%, balance p99 210 ms |
| Sat 08:30:00 | Jaya's recon: sum of balances versus pool statement: **−₹1,89,200** |
| Sat 08:41:00 | Padma, on WhatsApp: "Whose money is it, and where is it right now?" |
| Sat 09:10:00 | Arvind runs `fix_halfdone.py` and refunds 45 senders, ₹2,07,600. "It's one UPDATE." |
| Sat 10:30:00 | First angry post: "Kosh took ₹4,500 twice. Sent once." |
| Sat 11:05:00 | Vimala asks for the SMS gateway logs and gunicorn logs, not the database |
| Sat 13:20:00 | Vimala: "Congratulations, we've invented a bank that prints money." |
| Sat 14:00:00 | 23 complaints: 19 senders charged twice, 4 receivers puzzled by a double credit |
| Sat 15:00:00 | Phase A begins |
| Sun 08:30:00 | Recon: **+₹18,400**. Books now show more customer money than the bank holds |
| Sun 08:34:00 | Padma joins the call: "We have a regulator, not a Kickstarter. Nobody touches balances by hand again." |
| Sun 09:00:00 | Vimala's per-account rebuild from Friday's backup, the logs and the kill times: 6 over-credits found |

### The war room

At 11:00 Mallika moves everyone from WhatsApp to a proper channel and pins her timer.

```plaintext
#inc-0007-recon-gap   (created Sat 11:02 by mallika.deshpande)

[PagerDuty] RESOLVED  INC-0006  kosh-api 5xx rate 2.1% > 2% (5 min window)
  service: kosh-api   urgency: low   assigned: mallika.deshpande (contractor)
  triggered Fri 20:15:04 · auto-resolved Fri 20:21:40 · notes: "transient? check Sat"

mallika.deshpande  11:02  Clock's running: 00:00. What do we know: books are 1,89,200 short
                          vs the pool as of Fri close. What do we think: nothing yet. What do
                          we do: nobody runs anything against prod until we know.
arvind.kamath      11:03  about that. I ran a script at 09:10. it found 45 transfers with a
                          "started" log line and no "done" line and refunded each sender.
                          it's one UPDATE per row. the gap should be closed?
jaya.pandit        11:04  The gap is not closed. I'll know properly on Sunday's statement, but
                          your script moved 2,07,600. The hole was 1,89,200. Those numbers
                          should be the same if every one of the 45 was a half-transfer.
vimala.ranganathan 11:05  That 18,400 difference is the most useful number we have.
vimala.ranganathan 11:05  Can someone send me the SMS gateway request log for Friday and the
                          gunicorn error log? Not the database. The database did what it was
                          told. I want to know what it was told.
subhash.mishra     11:06  but why not the database? isn't that where the money is?
vimala.ranganathan 11:07  It knows final balances, not which request was alive when.
padma.chatterjee   11:12  People say we took money twice. Same problem? Or someone attacking us?
vimala.ranganathan 11:13  Possible. I'll check. My money's on our own app.
...
vimala.ranganathan 13:20  Congratulations, we've invented a bank that prints money. The RBI
                          will want a word.
subhash.mishra     13:20  Is that… bad?
subhash.mishra     13:21  (Why Book, page 9: "a bank that prints money is bad". underlined twice)
...
padma.chatterjee   Sun 08:34  Jaya says we're now 18,400 OVER. Yesterday we were short. We have
                              a regulator, not a Kickstarter. Nobody touches balances by hand
                              again. Not me, not Arvind, not anyone. Vimala, what do you need?
vimala.ranganathan Sun 08:35  Thirty minutes, and Arvind's script output.
```

## 4 · Live debugging

**Saturday 11:20, on a video call.** Vimala shares her screen; Mallika keeps the timer. Her rule: *"No theory without a graph, no fix without a proof."*

### Step 1 · Recon totals, both days

```sql
SELECT SUM(balance) AS kosh_books FROM accounts;
-- Sat 08:30 (Fri close):  1,42,36,810.00   pool statement 1,44,26,010.00   diff −1,89,200.00
-- Sun 08:30 (Sat close):  1,45,12,410.00   pool statement 1,44,94,010.00   diff   +18,400.00
```

Friday destroyed money; Saturday's script created more than Friday destroyed. And neither number says anything about the 23 people charged twice, because a duplicate moves money between two Kosh wallets twice. **The sum of balances doesn't change.** Totals see money appearing or vanishing; they are blind to money moving to the wrong place.

### Step 2 · The gunicorn log

```bash
$ grep -c "WORKER TIMEOUT" /var/log/gunicorn/error.log.1
45
$ grep "WORKER TIMEOUT" /var/log/gunicorn/error.log.1 | head -1
[2026-xx-xx 19:52:40 +0530] [2231] [CRITICAL] WORKER TIMEOUT (pid:4127)
$ grep "WORKER TIMEOUT" /var/log/gunicorn/error.log.1 | cut -c13-16 | sort | uniq -c | sort -k2
   4 19:5
  11 20:0
  ...
   2 21:4
```

Forty-five kills, all between 19:52 and 21:49, none on any other night this month. "It's the right setting," Vimala says. "It's just the wrong place to be standing when it fires."

### Step 3 · Join the transfer log lines to the kills

Subhash writes a 30-line script that joins three logs: "transfer started" and "transfer done" lines with their pid, gunicorn kills, and the SMS gateway's request log.

```plaintext
$ python3 join_kills.py --day 2026-xx-xx
started lines ............................ 405 (incl. app retries)
started without done ..................... 45
  of which pid killed within 30 s ........ 45
classify by SMS requests sent before the kill:
  sender SMS only (died in sms(a)) ....... 39   sum 1,89,200.00
  sender AND receiver SMS (died in sms(b))  6   sum   18,400.00
check: 39 + 6 = 45 · 1,89,200 + 18,400 = 2,07,600 = fix-script total
```

That last line explains Jaya's mismatch. The script refunded all 45 senders, but only 39 were real half-transfers, dying in `sms(a)` before the credit. The other 6 died in `sms(b)`, **after both halves had committed**: complete transfers, just missing their "done" line and `transfers` row.

And for all 45, the rider's app had already given up at 20 seconds and retried. The retry went to a fresh worker and completed normally. So for the 6, the sender had paid twice and the receiver had been paid twice. Saturday's refund put the sender right. The receiver still had the money twice. That is the ₹18,400.

> **Wait, why this?** *"Why not just wrap the two UPDATEs in a transaction and keep the balance column? That fixes the half-transfers, doesn't it?"* — Subhash Mishra
>
> **Reasoning and trade-offs** (Vimala):
> - A transaction fixes **atomicity**: debit and credit commit together or not at all. Necessary, and it's Phase A.
> - It doesn't fix **history**. A column says what someone has, not why. Today's rebuild takes 14 hours because the only record of *why* is log lines never meant to be evidence.
> - It doesn't fix **duplicates**. Without an idempotency key, the 19 double transfers still happen, cleanly and atomically, twice.
> - A journal plus a key makes every movement a row you can count, sign, match and reverse. Cost: 3 rows per transfer, which at 1,350 a day is nothing.
> - *When the alternative wins:* a prototype with play money, or a game score. If nobody will ever ask "why is this number what it is?", a column in a transaction is enough.

### Step 4 · The SMS gateway latency panel

```plaintext
SMS gateway · request latency (Kosh-side, from client logs)       Fri 19:00 – 22:30
            p50      p95      p99      max     timeouts(client)
19:00      0.9 s    1.4 s    2.0 s    3.1 s    n/a (no timeout set)
19:40     11.0 s   31.2 s   44.8 s   47.9 s    n/a
21:55      1.0 s    1.6 s    2.2 s    3.4 s    n/a
HTTP client config:  requests.post(url, json=body)    # timeout=None (library default)
```

Two SMS calls at a p50 of 11 seconds put a typical transfer at about 22 seconds, past the app's 20-second timeout. At p95 a single call took 31 seconds, so the worker died first. Python's `requests` waits for ever unless you pass a timeout.

### Step 5 · Find the duplicates the totals can't see

```sql
SELECT sender, receiver, amount, COUNT(*) AS n,
       MAX(created_at) - MIN(created_at) AS gap
  FROM transfers
 WHERE created_at BETWEEN '…19:40' AND '…21:55'
 GROUP BY 1, 2, 3
HAVING COUNT(*) > 1
   AND MAX(created_at) - MIN(created_at) < interval '40 s';

 sender | receiver | amount   | n | gap
--------+----------+----------+---+----------
  10412 |    11873 |  4500.00 | 2 | 00:00:24
  10077 |    12004 |  1200.00 | 2 | 00:00:21
  ...
(19 rows)        sum of one copy each: 61,750.00
```

Nineteen pairs. In each, the first attempt took between 20 and 30 seconds: slow enough that the app gave up and retried, fast enough that gunicorn didn't kill it. Both attempts completed. Both wrote a `transfers` row. Each pair moved the money twice: ₹61,750 in total, with an average of ₹3,250.

This query *can't* find the 6 complete-but-killed transfers: their first attempt died before writing its `transfers` row. "The log you write at the end," Vimala says, "is the log that's missing when it matters."

### Step 6 · Little's law: was it overload?

Arvind's first instinct was "we were overloaded". Little's law says busy workers L = arrival rate λ × time held W.

```plaintext
transfers in the brownout:  λ = 405 requests ÷ 8,100 s = 0.05 /s,  W ≈ 28 s  → L = 1.4 workers
reads (peak evening):       λ = 11.4 /s,                           W ≈ 0.06 s → L = 0.7 workers
total busy:                 2.1 of 9 workers  (23%)
```

Seven of nine workers were idle. **The site looked healthy while it lost money**, because correctness failures don't show up on capacity dashboards. That goes into the Why Book, page 11.

### Red herring: "Postgres lost commits"

Arvind's second instinct is that the managed database dropped some writes. Mallika checks the database's own counters and the provider's event log:

```sql
SELECT datname, xact_commit, xact_rollback, conflicts, deadlocks, stats_reset
  FROM pg_stat_database WHERE datname = 'kosh';

 datname | xact_commit | xact_rollback | conflicts | deadlocks | stats_reset
---------+-------------+---------------+-----------+-----------+-------------
 kosh    |    11902277 |          3104 |         0 |         0 | (12 weeks ago)
```

```plaintext
managed-postgres events, Fri 00:00 – Sat 12:00:   none (no restart, no failover, no maintenance)
WAL: continuous, no gaps in archived segments 0000000100000002000000A1 … 0000000100000002000000C7
xact_rollback rate Fri 19:40–21:55:  0.4 /min  (normal week: 0.4 /min)
```

No restart, no failover, no rollback spike, an unbroken WAL. Postgres committed exactly what it was asked to: 2 separate transactions per transfer. **Ruled out.**

### Red herring: "A fraud ring"

Padma raises it at 11:12, and it's fair: 23 complaints in a morning from a 3,200-account beta looks like probing. Kosh has no fraud team yet. Vimala checks three facts:

```plaintext
complaining accounts (23):   median account age 61 days · 0 new devices in 7 days
                             0 accounts sharing a device · 0 new beneficiaries
duplicate gap distribution:  min 20.4 s · median 23.8 s · max 29.6 s
app retry timer:             20 s, once
```

Established accounts, usual phones, and every duplicate pair 20–30 seconds apart: the window between the app's retry and gunicorn's kill. A fraud ring doesn't schedule itself to your HTTP timeout. **Ruled out.**

### The root cause

Two separately committed `UPDATE`s with an unbounded network call between them, a hard kill that could land in the gap, and a client retry with no idempotency key. All 405 requests, accounted for:

| What happened to the request | Requests | Effect on money | Visible to totals? |
|---|---|---|---|
| Completed once, normally (includes the 45 app retries of killed requests) | 318 | None | n/a |
| Completed twice: first attempt 20–30 s, retry also completed (19 pairs) | 38 | ₹61,750 moved twice | **No** |
| Killed in `sms(a)`: debit committed, credit never ran | 39 | **₹1,89,200 destroyed** | Yes, Saturday |
| Killed in `sms(b)`: both halves committed, retry completed too | 6 | ₹18,400 moved twice; became **+₹18,400** after Saturday's refund | Only after the script, Sunday |
| Rejected for insufficient funds | 4 | None | n/a |
| **Total** | **405** | | |

**Check:** 318 + 38 + 39 + 6 + 4 = 405. −₹1,89,200 destroyed + ₹2,07,600 refunded = +₹18,400, which is what Jaya saw on Sunday.

Vimala's Sunday rebuild confirmed the 6 over-credits and surfaced older drift: the `validate` step's check-then-act (read in Python, then `UPDATE` with no floor) had let some accounts slip below zero when two phones tapped at once. Add the receivers who had already withdrawn money now being reversed, and **212 accounts** would start life on the new ledger below zero. That becomes ticket `KOSH-212`, and the ticket becomes Chapter 2.

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| Sat 15:00 | Remote config switches off the app's auto-retry; the app shows "Check history before retrying" | Support tickets +40%. Users retry by hand anyway, so it's only a partial fix |
| Sat 15:40 | Wrap the whole transfer in `transaction.atomic()`; lock both rows in ascending id order; send the SMS via `transaction.on_commit` to a Celery task with a 3 s timeout | **Debt:** an `on_commit` enqueue is lost if the process dies after commit and before enqueue. Closed in Chapter 2 by `outbox_event` |
| Sat 16:10 | SMS client timeout 3 s; gunicorn `timeout` left at 30 | Some SMSs are never sent; acceptable |
| Sat 16:30 | `fix_halfdone.py` deleted; only the app role keeps `UPDATE` rights on `accounts` | Corrections now need Vimala, so they're slower. That's the point |
| Sun 09:00 | Correct the 6 over-credits and recover the 19 duplicates as **reversal entries through `900003 H-SUSPENSE`**, signed by Padma and Vimala (maker-checker) | ₹61,750 receivable from receivers. 11 of 19 recovered within a week; Kosh absorbs ₹22,400 (illustrative) |
| Sun 11:00 | Nightly recon automated: SQL sum versus the bank statement file | Totals can't see duplicates, so add a duplicate-pattern report (same sender, receiver and amount within 40 s) |

The 15:40 hotfix:

```python
# transfers/views.py, Phase A hotfix
@transaction.atomic
def transfer(a, b, amt):
    lo, hi = sorted((a, b))
    rows = {r.id: r for r in Account.objects
            .select_for_update()                 # row locks until commit
            .filter(id__in=(lo, hi))
            .order_by("id")}                     # always lock the lower id first
    if rows[a].balance < amt:
        raise InsufficientFunds()
    Account.objects.filter(id=a).update(balance=F("balance") - amt)
    Account.objects.filter(id=b).update(balance=F("balance") + amt)
    Transfer.objects.create(sender=a, receiver=b, amount=amt)
    transaction.on_commit(lambda: send_sms.delay(a, b, amt))   # after commit, never inside
```

Now a kill can't land between debit and credit, and the transaction lasts milliseconds, not 45 seconds. But a retry is still a brand-new request. Phase A stops money being destroyed. It doesn't stop money moving twice.

### Phase B · The permanent fix

Vimala's design goals, on Monday's whiteboard:

1. **No crash can create or destroy money.** The database refuses to commit an unbalanced movement.
2. **Retries are harmless.** The same request, sent any number of times, moves money once.
3. **Every balance is derivable.** You can rebuild any balance from immutable history in minutes, not 14 hours.
4. **Corrections are reversals.** Nothing is ever edited. Mistakes stay visible, and so do fixes.

The accounting itself is taught in [the Finance Domain track's double-entry chapter](#fin-ledger/h-every-money-movement-as-balanced-entries). Here is what Kosh builds with it.

**1. The schema.** Four tables replace one column; the names stay for the whole season.

```sql
CREATE TABLE ledger_account (
  account_id       bigint PRIMARY KEY,
  owner_id         bigint,
  kind             text NOT NULL CHECK (kind IN ('customer','house','suspense','pool')),
  currency         char(3) NOT NULL DEFAULT 'INR',
  maintain_balance boolean NOT NULL DEFAULT true
);

CREATE TABLE journal (                       -- one row per money movement
  journal_id   uuid PRIMARY KEY,
  client_id    bigint NOT NULL,              -- who asked (the user, or a system client)
  idem_key     text NOT NULL,                -- the idempotency key from the phone
  request_hash bytea NOT NULL,               -- hash of the canonical request body
  kind         text NOT NULL,                -- 'p2p', 'reversal', 'topup', ...
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, idem_key)
);

CREATE TABLE posting (                       -- the debits and credits; never updated
  posting_id   bigserial PRIMARY KEY,
  journal_id   uuid NOT NULL REFERENCES journal,
  account_id   bigint NOT NULL REFERENCES ledger_account,
  direction    char(1) NOT NULL CHECK (direction IN ('D','C')),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0)
);

CREATE TABLE account_balance (               -- a projection of postings, kept in step
  account_id   bigint PRIMARY KEY REFERENCES ledger_account,
  posted_paise bigint NOT NULL,
  version      bigint NOT NULL
);
```

Money is stored as integer paise, never as floating point; [the Finance Domain track explains why](#fin-ledger). The house accounts get fixed numbers that the whole season uses: `900001 H-FEES-INCOME`, `900002 H-PAYOUT-CLEARING`, `900003 H-SUSPENSE`, and `900010 H-POOL-SPONSOR`, the ledger's mirror of the sponsor bank's pool account.

**2. The database refuses unbalanced journals.** A deferred constraint trigger runs at `COMMIT`, after every posting of the journal is in, and raises if debits don't equal credits.

```sql
CREATE FUNCTION check_journal_balanced() RETURNS trigger AS $$
DECLARE d bigint; c bigint; n int;
BEGIN
  SELECT COALESCE(SUM(amount_paise) FILTER (WHERE direction = 'D'), 0),
         COALESCE(SUM(amount_paise) FILTER (WHERE direction = 'C'), 0),
         COUNT(*)
    INTO d, c, n
    FROM posting WHERE journal_id = NEW.journal_id;
  IF d <> c OR n < 2 THEN
    RAISE EXCEPTION 'journal % unbalanced: D=% C=% postings=%', NEW.journal_id, d, c, n;
  END IF;
  RETURN NULL;
END $$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER journal_balanced
  AFTER INSERT ON posting
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_journal_balanced();

REVOKE UPDATE, DELETE ON posting, journal FROM kosh_app;   -- append-only, by permission
```

Any code path, script or future engineer that tries to commit money from nowhere gets the whole transaction refused. The invariant lives in the database.

**3. One function moves money: `post_journal()`.** Every money path in Kosh calls it. It runs one transaction.

```python
# ledger/post.py
def post_journal(client_id, idem_key, req, postings):
    """postings: list of (account_id, 'D'|'C', amount_paise). Must balance."""
    req_hash = sha256(canonical_json(req)).digest()
    with transaction.atomic():
        with connection.cursor() as cur:
            # 1. Claim the idempotency key. A duplicate key makes this insert
            #    wait for, or conflict with, the first one (unique index;
            #    check the INSERT docs for your version's exact behaviour).
            cur.execute("""
                INSERT INTO journal (journal_id, client_id, idem_key, request_hash, kind)
                VALUES (gen_random_uuid(), %s, %s, %s, %s)
                ON CONFLICT (client_id, idem_key) DO NOTHING
                RETURNING journal_id""", [client_id, idem_key, req_hash, req["kind"]])
            row = cur.fetchone()
            if row is None:                              # seen this key before
                cur.execute("""SELECT journal_id, request_hash FROM journal
                               WHERE client_id = %s AND idem_key = %s""",
                            [client_id, idem_key])
                jid, old_hash = cur.fetchone()
                if bytes(old_hash) != req_hash:
                    raise KeyReusedWithDifferentBody()  # → HTTP 422
                return replay_result(jid)               # → same 200 as the first time
            jid = row[0]

            # 2. Lock every balance row this journal touches, lowest id first.
            ids = sorted({a for a, _, _ in postings})
            cur.execute("""SELECT account_id, posted_paise FROM account_balance
                           WHERE account_id = ANY(%s) ORDER BY account_id
                           FOR UPDATE""", [ids])
            bal = dict(cur.fetchall())

            # 3. Funds check, in code, under the lock (see KOSH-212).
            for acct, d, amt in postings:
                if d == "D" and is_customer(acct) and bal[acct] < amt:
                    raise InsufficientFunds(acct)

            # 4. Append postings, move the projection.
            for acct, d, amt in postings:
                cur.execute("""INSERT INTO posting (journal_id, account_id, direction, amount_paise)
                               VALUES (%s, %s, %s, %s)""", [jid, acct, d, amt])
                delta = -amt if d == "D" else amt
                cur.execute("""UPDATE account_balance
                               SET posted_paise = posted_paise + %s, version = version + 1
                               WHERE account_id = %s""", [delta, acct])

        # 5. Side effects only after the money is safe.
        transaction.on_commit(lambda: notify_transfer.delay(str(jid)))
    return jid
```

A transfer of ₹4,500 from rider A to rider B is now one call: `post_journal(A, key, req, [(A, "D", 450000), (B, "C", 450000)])`. Two postings, one journal, one commit, one idempotency key, and a trigger that checks the arithmetic.

**4. The phone creates the key, before the first attempt.** If the server generates the key, a retry after a lost response can't say "I'm the same request". TigerBeetle's guidance is blunt: the client generates the ID, persists it before submitting, and reuses it on every resend. Kosh's app saves a UUID to disk when the send screen opens, sends it as the `Idempotency-Key` header, and keeps it, even across a force-close, until it sees a definite answer. The IETF's draft for the `Idempotency-Key` header (still a draft, not an RFC) recommends returning 409 when a retry arrives while the original is still running, and 422 when a key is reused with a different body. Kosh adopts both. Stripe's API behaves in the same spirit: it stores the first response for a key and replays it, and it errors if the parameters differ.

> **Wait, why this?** *"Why store the idempotency key in Postgres in the same transaction? Redis `SETNX` would be faster and we'll want Redis for Celery anyway."* — Arvind Kamath
>
> **Reasoning and trade-offs** (Vimala):
> - **Same commit, same truth.** When the key row and the postings commit together, "money moved" and "key recorded" can never disagree. Any split between two stores creates two new failure cases: key recorded but money not moved (the retry is wrongly refused), or money moved but key lost (the retry moves it again).
> - **Redis can forget.** A Redis failover can lose recently acknowledged writes, which for a de-duplicator means it forgets keys and lets duplicates through. The Performance Engineering track has a whole war story on [idempotency keys lost in a cache failover](#perf-m09/h-q439-idempotency-keys-lost-in-a-cache-failover).
> - **Latency.** The unique-index insert costs about 1 ms inside a transaction that already exists. `SETNX` would save less than that and add a network hop.
> - **Operational cost.** One store to back up, restore and reason about during an incident.
> - *When the alternative wins:* Redis is a fine short-lived front-door de-duplicator for non-money requests (a "like", an OTP resend, a search), where a rare duplicate is cheap and speed matters more than proof.

**5. Corrections are reversals.** Each correction is a `reversal` journal referencing the original, routed through `900003 H-SUSPENSE` while recovery is pending, with two signatures (maker-checker). [The Finance Domain track covers why](#fin-ledger/h-append-only-reversals-not-edits): the auditor wants to see the mistake *and* the fix.

**6. A deliberate gap: no balance CHECK constraint yet.** Vimala wants `CHECK (posted_paise >= 0)`, but 212 rebuilt accounts are still negative while their money is recovered, so adding it would fail. The funds check lives in `post_journal()` only, and Arvind opens **KOSH-212**: "Add balance floor constraint once legacy negatives are cleared." Hold that thought.

### The architecture after the fix

```mermaid
flowchart LR
  app["Rider app<br/>key saved on device<br/>retries reuse the key"] --> nginx["nginx"]
  nginx --> api["kosh-api on gunicorn<br/>9 sync workers"]
  api -- "post_journal, one transaction" --> db[("kosh-db PostgreSQL 16<br/>ledger_account, journal<br/>posting, account_balance")]
  api -- "on commit" --> redis["Redis<br/>Celery broker only"]
  redis --> worker["Celery workers"]
  worker -- "3 s timeout" --> sms["SMS gateway"]
  db --> recon["Nightly recon job<br/>ledger vs pool statement<br/>plus duplicate report"]
  bank["Sponsor bank<br/>statement file"] --> recon
  recon --> jaya["Jaya and Padma<br/>08:30 report"]
```

The retry that caused 19 duplicates on Friday now looks like this:

```mermaid
sequenceDiagram
  participant App as Rider app
  participant API as kosh-api
  participant DB as kosh-db
  participant Q as Celery and SMS
  App->>App: create key K, save it on the device
  App->>API: POST /transfer with Idempotency-Key K
  API->>DB: BEGIN, insert journal K, lock rows in id order
  API->>DB: insert 2 postings, update balances, COMMIT
  DB-->>Q: on commit, enqueue the SMS
  API--xApp: response lost on bad 4G, 20 s timeout
  App->>API: retry, same body, same key K
  API->>DB: insert journal K hits the unique key
  DB-->>API: existing journal, request hash matches
  API-->>App: 200 with the stored result, no new postings
```

**The rehearsal, two weeks later:**

- **Chaos test:** 10,000 transfers while a script runs `kill -9` on a random worker every 2 seconds, with SMS latency injected from 0 to 45 seconds. Result: **0 half-transfers; every journal balanced.** Vimala then tried to commit an unbalanced journal by hand, to prove the trigger refuses it. It did.
- **Duplicate test:** 5,000 transfers, each sent 3 times concurrently with the same key. Result: **5,000 journals and 10,000 replays answered from the stored result.**
- **Transfer p99:** 4 s down to 140 ms, because no network call sits inside the request any more.
- **Rebuild test:** all 3,200 balances recomputed from postings in 41 seconds, 0 differences. Saturday's took 14 hours.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why can't we just fix the numbers with an UPDATE, like on Saturday?

*Asked by Padma Chatterjee.*

**Reasoning and trade-offs:** Saturday's UPDATE was written in good faith by the person who knew the code best, and it **created ₹18,400**. A direct edit destroys the "before" value, so nobody can later prove what was wrong or what changed. A reversal journal keeps the error and the fix in the record, balanced and signed, which is what an auditor will ask to see. Maker-checker stops one tired person from being the only control. The cost is speed: two people and ten minutes instead of one person and ten seconds. *When the alternative wins:* in a test environment, where nobody's money depends on it.

### Q2. Why lock the balance rows in ascending account order?

*Asked by Subhash Mishra.*

**Reasoning and trade-offs:** If A pays B while B pays A, and each transaction locks its sender first, each holds one row and waits for the other: a deadlock. PostgreSQL detects it and aborts one, and which one is unpredictable; the docs' advice is to take locks in a consistent order. If everyone locks the lower id first, the second transaction just waits: a deadlock becomes a short wait, for the cost of a `sorted()` call. *When the alternative wins:* one advisory lock around every transfer also prevents deadlocks by serialising everything through one gate. Fine at 0.15 transfers a second; at Chapter 3's volumes it would cap the company at one transfer at a time.

### Q3. Why move the SMS out of the request instead of just giving it a 3-second timeout?

*Asked by Mallika Deshpande.*

**Reasoning and trade-offs:** A 3-second timeout bounds the damage but still holds a worker for up to 6 seconds per transfer, and row locks too if the call sits inside the transaction. Sending after commit, from a queue, separates "the money moved" (exactly once) from "the message was delivered" (can be late or occasionally missing). The cost: the SMS arrives a few seconds later, and an `on_commit` enqueue can be lost if the process dies right after commit, which an outbox fixes in Chapter 2. *When the alternative wins:* when the notification *is* the product. A login OTP goes inline, because the user is staring at the screen waiting for it.

### Q4. Why not event-source the whole ledger now, while it's small?

*Asked by Arvind Kamath.*

**Reasoning and trade-offs:** A journal of postings is already close to event sourcing: immutable facts, a derived balance. What Kosh needs now is **cross-account atomicity**, the debit and credit committing together with the funds check under a lock. One PostgreSQL transaction does that in about 3 ms with no new infrastructure. Full event sourcing adds projections, snapshots and event versioning for a team of five. [The Finance Domain track compares the two](#fin-ledger/h-event-sourced-vs-relational-acid-ledgers). *When the alternative wins:* when the history of a long workflow (a loan application, a dispute) is itself the product, and cross-account atomicity isn't the hard part.

## 7 · The cliffhanger

**A month later. A Tuesday, 18:20.**

The nightly recon has matched to the paisa for 28 nights. Padma reads Jaya's 08:30 report before the news every morning. Subhash's Why Book has 12 pages. Mallika has started a whiteboard of "mystery alerts" and retired the first, `kosh-api heartbeat (legacy)`, which nobody could explain.

On Tuesday, to take statement PDFs off the primary, Arvind adds a read replica. Mallika adds a panel for it.

```plaintext
kosh-db-replica-1 (added Tue for monthly statements)
replay_lag  p50 0.2 s   p99 0.9 s   max 6.8 s (02:00 statement batch)
transfers/day  1,350 → 1,593 (+18% WoW)
```

Subhash looks at the max: 6.8 seconds, while statements generate. "Nothing reads from it except statements," Arvind says. "And statements are allowed to be a few seconds old." That is true, on Tuesday.

On Thursday Padma comes back from a meeting, puts her bag down, and doesn't sit.

"We signed them. **Client P-0042.** A logistics company. **One hundred and eighty thousand** delivery riders get their salary in Kosh from the 1st, two months from now. And they want 'Instant withdraw to any bank' on day one."

Arvind is already doing arithmetic on a napkin. 3,200 accounts become 212,000. Every one of the 180,000 will open the app at 09:00 on the 1st, see their salary, and tap withdraw.

Vimala looks at the replica panel, then at KOSH-212 in the backlog. She writes one line on a sticky note and puts it on Subhash's monitor: *"Who checks the balance, and on which copy?"*

**→ Next: [Chapter 2 · The replica said yes](#sc-s5-c2)**

## The maths, step by step

Every number in this chapter, derived. Scenario numbers are invented but consistent; costs are illustrative.

**1. Daily requests.** Polls: 900 DAU × 18 min × 6 a minute = 97,200; plus 28,800 others = **126,000 a day**.

**2. Peak RPS.** Evening: 126,000 × 0.35 = 44,100 ÷ 10,800 s = 4.08 RPS; peak minute × 3 = 12.25, so **12 RPS**. Split: reads 9.5 + 1.6 + 0.3 = 11.4, writes 0.15 + 0.3 + 0.15 = 0.6, total 12.0; read:write 11.4 ÷ 0.6 = **19:1**. Polls cross-check: 97,200 × 0.35 ÷ 10,800 × 3 = 9.45, about 9.5.

**3. Transfers.** 1,350 × ₹2,900 = ₹39,15,000 = **₹39.15 lakh a day**. Evening: 40% of 1,350 = 540 ÷ 10,800 s = **0.05 a second**; peak minute × 3 = **0.15 a second**.

**4. Bandwidth.** 12 RPS × about 2 KB = 24 KB/s = 192 kbit/s, **about 0.19 Mbit/s**.

**5. Availability.** 0.5% of about 730 hours a month = **3.65 hours**.

**6. Workers.** Gunicorn's documented rule of thumb is 2–4 × the number of cores; Kosh uses 2 × 4 + 1 = **9 sync workers** on 4 vCPU.

**7. The brownout window.**
- 19:40 to 21:55 = 2 h 15 min = 8,100 s.
- 405 transfer requests (including app retries) ÷ 8,100 s = **0.05 a second**.
- Attribution: 318 + 38 + 39 + 6 + 4 = **405**.
- Distinct transfer intents: 273 that finished in under 20 s, plus 45 killed (each with a completed retry), plus 19 duplicated, plus 4 rejected = 341. Requests: 273 + 45 + 45 + 38 + 4 = 405. Both ways agree.

**8. The money.**
- Destroyed by 39 half-transfers: **₹1,89,200** (average ₹4,851). Saturday: ₹1,44,26,010 − ₹1,42,36,810 = ₹1,89,200 short. ✔
- Script refunds: ₹1,89,200 + ₹18,400 = **₹2,07,600**; net −₹1,89,200 + ₹2,07,600 = **+₹18,400**. Sunday: ₹1,45,12,410 − ₹1,44,94,010 = ₹18,400 over. ✔
- Duplicates: 19 pairs, **₹61,750** (average ₹3,250). Effect on totals: 0.

**9. Little's law.** Transfers 0.05 × 28 s = 1.4 workers; reads 11.4 × 0.06 s = 0.68; total 2.1 of 9 = **23% busy**.

**10. Share of requests that caused a money error.** 45 killed + 19 duplicated = 64; 64 ÷ 405 = **15.8%**.

**11. Rehearsal.** 5,000 × 3 sends = 15,000 requests = 5,000 journals + 10,000 replays. ✔ Transfer p99: 4,000 ÷ 140 = about **28× faster**.

**12. Ledger storage.** About 310 bytes per transfer (a journal row of about 150 bytes plus 2 postings of about 80, with indexes). 1,593 a day × 365 = 581,445 a year × 310 bytes = **about 180 MB a year**.

**13. Cost.** ₹42,000 ÷ ₹84 per US$ = **$500 a month (illustrative)**.

## In plain English

Think of a railway reservation clerk. You hand over your form and ₹4,500. The clerk stamps it "PAID", turns to put the cash in the drawer, and faints. Your form says paid; the drawer is empty. Meanwhile the person behind you, seeing nothing happen for 20 seconds, pushes your form through the window again, and a second clerk takes another ₹4,500.

The double-entry ledger is the carbon-copy receipt book: both copies are written in one stroke, or neither is. The idempotency key is a serial number printed on your form before you join the queue: if the same form comes through twice, the clerk finds the number already in the book and hands back your first receipt.

Where the analogy breaks: a fainting clerk is obvious, while a killed worker is silent and leaves nobody on the floor to notice. And a carbon copy can still be smudged; the deferred trigger refuses the whole page if the copies don't add up.

## Edge cases and exceptions

- **The key is only as good as the client.** A key per tap, instead of per intended transfer, turns an accidental double tap into two transfers. Kosh ties the key to the send-screen session.
- **A key reused with a different body** returns 422. A buggy app version that reuses keys will show errors instead of moving money: loud, which is right, but it needs a support runbook.
- **Key retention isn't for ever.** Kosh keeps journal keys permanently (they're part of the record), but many APIs expire keys; Stripe removes them once they're at least 24 hours old. A retry after expiry is a new request.
- **`on_commit` isn't durable.** If the process dies between `COMMIT` and the enqueue, the SMS is lost. Chapter 2 closes this with an outbox table.
- **The funds check lives in code, not in the database.** Until KOSH-212 is done, any code path that writes postings without `post_journal()` can overdraw an account. The trigger checks that debits equal credits, not that a customer can afford it.
- **Totals still can't see duplicates.** The duplicate-pattern report is a heuristic, and an honest rider who sends a friend ₹500 twice in 30 seconds will show up in it.

## How to use this in an interview

This is the opening ten minutes of most "design a wallet or ledger" questions: do you think in invariants or in endpoints?

**Things to say:**

1. "The hard part is the money writes, not the reads. Let me size them separately: 0.15 a second at peak, each exactly once."
2. "A transfer is one ACID transaction writing a balanced journal, and the database enforces debits equal credits at commit."
3. "The client creates and persists an idempotency key before the first attempt; the server stores it with a request hash in the same transaction and replays the stored result."
4. "No network calls inside the transaction. Notifications go after commit, through an outbox."
5. "Balances are a projection of immutable postings; corrections are reversals with maker-checker; recon runs daily."

| Red flag | Strong answer |
|---|---|
| "We'll just wrap it in a transaction." | "A transaction gives atomicity. I also need a history of why each balance changed, and idempotency for retries, because a transaction doesn't stop a client sending the same transfer twice." |
| "Retries are safe because the UPDATE is atomic." | "Each retry is a new request. Without an idempotency key, an atomic transfer just happens atomically twice." |
| "Reconciliation totals will catch it." | "Totals catch money created or destroyed. Duplicates and misdirected transfers net to zero, so I need item-level matching too." |

**Bar-raiser follow-up:** *"Two retries with the same key arrive 5 ms apart, while the first is still in flight. Walk me through what each one sees."*

**Answer:** The second insert hits the unique index on `(client_id, idem_key)` for a row that isn't committed yet, so it waits for the first transaction or conflicts (check your database's `INSERT` docs). If the first commits, the second sees the row, compares the hash and returns the stored result. If the first rolls back, the second becomes the real attempt. To avoid holding a connection while waiting, return 409 for an in-flight key, as the IETF draft recommends, and let the client retry shortly.

## Mini-challenges

> **Mini-challenge:** In Friday's brownout, 405 transfer requests arrived over 8,100 seconds. 45 were killed mid-transfer by gunicorn and 19 more were completed twice. What share of requests caused a money error? Of the three error types (39 half-transfers, 6 killed-after-credit, 19 duplicates), which could Saturday morning's totals-only recon see, and why?

<details><summary>Answer</summary>

Money errors: 45 killed + 19 duplicated = 64 requests; 64 ÷ 405 = 15.8%, roughly one in six requests during the window.

A totals-only recon compares the sum of all customer balances with the bank's pool balance. It can only see errors that change that sum.

- The 39 half-transfers debited a sender and never credited anyone, so the sum fell by ₹1,89,200. **Visible.**
- The 6 killed-after-credit transfers had completed both halves (and their retries completed too). Each moved money from one wallet to another twice: the sum didn't change. **Invisible**, until Saturday's script refunded their senders and the sum rose by ₹18,400.
- The 19 duplicates moved ₹61,750 between wallets twice. The sum didn't change. **Invisible.**

So only 39 of the 64 errors were visible on Saturday. That's why Kosh added an item-level duplicate report next to the totals check.

</details>

> **Mini-challenge:** The SMS gateway's p99 was 44.8 seconds, a transfer made two SMS calls, gunicorn killed workers after 30 seconds, and the app retried after 20 seconds. What client timeout would have avoided the 19 duplicates without any idempotency key? Would it have avoided the 45 kills? What's the better fix?

<details><summary>Answer</summary>

A request either finishes or is killed within 30 seconds, plus a little nginx queueing (a few seconds at most at 23% utilisation). So a client timeout of about 35 seconds means the app only retries requests the server is already done with. The 19 duplicates (first attempts finishing in 20–30 s) would have returned in time: **0 duplicates**.

It wouldn't help the kills at all. Those 45 died at 30 s regardless; the client would just wait longer to see an error, then retry, and the retry would still complete a second transfer for the 6 killed-after-credit cases.

And a 35-second spinner is a terrible product. The better fix is to make retries harmless with an idempotency key created on the device, and to take the SMS out of the request so nothing takes 30 seconds in the first place.

</details>

> **Mini-challenge:** During the brownout, transfer requests arrived at 0.05 a second and each held a gunicorn worker for about 28 seconds on average. Reads arrived at 11.4 a second and took 60 ms. How many of the 9 workers were busy? At what SMS latency would transfers alone exhaust all 9 workers, assuming two SMS calls per transfer and gunicorn's 30-second kill?

<details><summary>Answer</summary>

Little's law: busy workers L = arrival rate × time held.

- Transfers: 0.05 × 28 = 1.4 workers.
- Reads: 11.4 × 0.06 = 0.68 workers.
- Total about 2.1 of 9, or 23%.

To exhaust 9 workers with transfers alone, you'd need 0.05 × W = 9, so W = 180 seconds. But gunicorn kills any worker after 30 s, so W can never exceed about 30 s, and transfers can hold at most 0.05 × 30 = 1.5 workers. **No SMS latency could exhaust the workers at this arrival rate.**

That's the lesson: the 30-second kill protected capacity perfectly. It's precisely *because* the site stayed healthy that the money errors went unnoticed. Capacity and correctness are separate properties, and you need separate alarms for each.

</details>

## Check your understanding

1. **What does Django's default autocommit mode do to two consecutive `UPDATE` statements, and why did that matter here?**

<details><summary>Answer</summary>

In autocommit, each query is committed immediately unless a transaction is active. So the debit and the credit were two separate transactions. When gunicorn killed a worker between them, the first had committed and the second never ran. Wrapping both in `transaction.atomic()` makes them one transaction: both commit or neither does.

</details>

2. **What three pieces of data make up Kosh's idempotency record, and where is it stored?**

<details><summary>Answer</summary>

The `client_id`, the client-generated `idem_key` (unique together), and a `request_hash` of the canonical request body. It's the `journal` row itself, stored in PostgreSQL in the same transaction as the postings. A repeat with a matching hash gets the stored result; a mismatch gets 422.

</details>

3. **What happens if a deploy accidentally removes the deferred trigger and a bug writes a journal with one debit of ₹4,500 and one credit of ₹450?**

<details><summary>Answer</summary>

The journal commits and ₹4,050 is destroyed, exactly like Friday's half-transfers. The projection stays consistent with the postings, so nothing looks wrong locally. The nightly recon catches it, because the sum of balances no longer matches the pool account. This is why the trigger belongs in migrations with a test that tries to commit an unbalanced journal.

</details>

4. **What happens if the app generates a fresh idempotency key on every retry instead of once per transfer?**

<details><summary>Answer</summary>

The key stops doing its job. Each retry carries a new key, so the server sees a new request and moves the money again: Friday's 19 duplicates, back. The rule is that the key is created and saved once per intended transfer, before the first attempt, and every resend reuses it.

</details>

5. **You need to correct an over-credit of ₹3,100 to a rider. Would you run an `UPDATE` on their balance or post a reversal journal, and why?**

<details><summary>Answer</summary>

A reversal journal: debit the rider ₹3,100, credit `900003 H-SUSPENSE` (or the account it should have come from), referencing the original, signed by a maker and a checker. It keeps both the error and the fix visible, balanced and auditable. An `UPDATE` erases the "before" value; Saturday's UPDATE is how Kosh created ₹18,400.

</details>

6. **For the SMS after a transfer, would you choose a 3-second inline timeout or an after-commit queue? Why?**

<details><summary>Answer</summary>

An after-commit queue. An inline timeout still holds a worker, and possibly row locks, for up to 3 s per call, and still fails many messages during a brownout. A queue separates the exactly-once promise (money) from the best-effort one (messages). Choose inline only when the message is the product, like a login OTP.

</details>

7. **Requests: 126,000 a day; the evening 3 hours carry 35%; the peak minute is 3× the evening average. What's the peak RPS?**

<details><summary>Answer</summary>

126,000 × 0.35 = 44,100 requests in 10,800 seconds, which is 4.08 RPS on average across the evening. Multiplying by 3 for the peak minute gives 12.25, so about 12 RPS. Of that, 11.4 are reads and only 0.15 are transfers.

</details>

8. **The fix script refunded ₹2,07,600 against a ₹1,89,200 hole. How much money did it create, and how many of the 45 transfers were complete before the kill?**

<details><summary>Answer</summary>

It created ₹2,07,600 − ₹1,89,200 = ₹18,400. That came from the 6 transfers killed during `sms(b)`, after both halves had committed. The other 39 were genuine half-transfers whose refunds were correct. The mismatch between the two totals was the first clue that "started without done" didn't mean "debited, not credited".

</details>

## Key takeaways

- **Two atomic statements are not an atomic operation.** One transaction per money movement, or a crash in between creates or destroys money.
- **Put the invariant in the database.** A deferred trigger checking debits equal credits protects you from every code path, including future ones.
- **The client owns the idempotency key.** Create it before the first attempt, persist it, reuse it on every retry; store it in the same commit as the money.
- **Totals catch creation and destruction, never duplicates.** Recon needs both a sum check and item-level matching.
- **Never put a network call inside a money transaction.** Side effects go after commit, through a queue (and soon an outbox).
- **Correct with reversals and two signatures.** Direct edits destroy evidence.
- **Healthy dashboards prove capacity, not correctness.** Little's law said 23% busy while money vanished.

## What next?

- **Next:** [Chapter 2 · The replica said yes](#sc-s5-c2). Salary day arrives with 180,000 riders, and a read replica starts approving withdrawals the primary would have refused.
- **Deep dive:**
  - [Idempotent transfers, in the Finance Domain track](#fin-ledger/h-idempotent-transfers)
  - [Append-only: reversals, not edits](#fin-ledger/h-append-only-reversals-not-edits)
  - [How an idempotency key works, in general](#services-resilience/h-how-an-idempotency-key-works)
  - [ACID, from the inside](#db-concurrency/h-acid-from-the-inside)
- **Challenge the team:**
  - Your mobile app is offline for 3 hours and has 4 pending transfers, each with its own key. The rider edits the amount of one of them before reconnecting. What should the server do, and what should the app have done?
  - If you could add only one alert after this incident, would it be on SMS latency, gunicorn worker kills, or the recon difference? Defend your choice to Mallika.
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [The series map](#sc-story)

## Sources

- Django documentation, *Database transactions* (autocommit default, `atomic`, `on_commit`): https://docs.djangoproject.com/en/5.2/topics/db/transactions/
- Gunicorn settings reference (`timeout`, `workers`): https://gunicorn.org/reference/settings/
- PostgreSQL documentation, *Explicit locking* (row locks, deadlock detection, consistent lock order): https://www.postgresql.org/docs/current/explicit-locking.html
- Stripe API reference, *Idempotent requests*: https://docs.stripe.com/api/idempotent_requests
- IETF Internet-Draft, *The Idempotency-Key HTTP header field* (a draft, not an RFC): https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/
- TigerBeetle, *Reliable transaction submission*: https://docs.tigerbeetle.com/coding/reliable-transaction-submission/
- TigerBeetle, *Debit/credit* concepts: https://docs.tigerbeetle.com/concepts/debit-credit/
- Square Engineering, *Books: an immutable double-entry accounting database service*: https://developer.squareup.com/blog/books-an-immutable-double-entry-accounting-database-service/
- The Morning Paper, *ACIDRain: concurrency-related attacks on database-backed web applications*: https://blog.acolyer.org/2017/08/07/acidrain-concurrency-related-attacks-on-database-backed-web-applications/
