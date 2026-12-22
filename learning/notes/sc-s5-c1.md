---
title: Kosh · Ch 1 · Money from nowhere
track: The Scale Chronicles
date: 2026-12-15
summary: Kosh's first wallet keeps each balance in one column that is overwritten, and moves money with two UPDATEs saved separately. One slow SMS company destroys ₹1.89 lakh. A fix script meant to help then creates ₹18,400. The cure is a double-entry journal that is never edited, plus idempotency keys.
---

Kosh is a young wallet app in Mumbai for delivery riders and drivers. This chapter shows how money can go missing when one transfer is saved in two separate steps.

## Learning objectives

After reading this page, you'll be able to:

- Explain why two safe statements don't make a safe transfer.
- Describe how a timeout and a retry can lose or double money.
- Record money movements as balanced entries.
- Use idempotency keys to make retries harmless.
- Fix mistakes with reversals instead of edits.

## In short

Here's the whole chapter in brief. A **transaction** is a group of database steps that all succeed or all fail.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Kosh is a three-month-old wallet app in Mumbai for delivery riders and drivers.

- A licensed sponsor bank (a bank that partners with Kosh) holds the real money in one pool account (one shared bank account).
- Kosh's database says whose money it is. Each balance is a number in a column.
- A transfer is two `UPDATE` statements with an SMS call in between.
- Django commits (saves for good) each statement on its own. So the two halves of a transfer are two separate transactions.

What went wrong:

- One Friday evening the SMS gateway (the company that sends text messages) slows to 11 seconds a call.
- Gunicorn (the program that runs the Python code) kills any worker that is silent for 30 seconds. So 45 workers die between the debit (money out) and the credit (money in). ₹1,89,200 simply disappears.
- The mobile app retries after 20 seconds with no idempotency key (an ID that stops repeats). So 19 transfers happen twice.
- On Saturday a one-line fix script refunds too much. Kosh's books now show ₹18,400 more than the bank holds.

The fix:

- A double-entry journal (every movement written as money out and money in) that is balanced and never edited.
- One transaction per money movement.
- Idempotency keys created on the phone.
- Balances worked out from the journal lines.
- Corrections only as reversals (new opposite entries).

| Scale card | Value |
|---|---|
| Accounts | 3,200 (900 daily active) |
| Peak RPS | 12 (0.15 transfers per second) |
| Data | 180 MB |
| Latency target (latency means response time) | Balance p99 400 ms. Transfer p99 4 s. That slow transfer is itself a warning sign. |
| Monthly cost | ₹42,000, about $500 (illustrative) |

> **Related tracks:** [Every money movement as balanced entries](#fin-ledger/h-every-money-movement-as-balanced-entries) · [Idempotent transfers](#fin-ledger/h-idempotent-transfers) · [ACID, from the inside](#db-concurrency/h-acid-from-the-inside) · [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works)

## Words you need

| Word | Simple meaning |
|---|---|
| Transaction | A group of database steps that all succeed or all fail |
| Commit | Save a transaction permanently |
| Atomic | All of it happens, or none of it happens |
| Autocommit | Each statement is saved at once, on its own |
| Worker | One process in the server that handles one request at a time |
| Timeout | The longest time you wait before giving up |
| Retry | Send the same request again |
| Idempotency key | A unique ID that lets the server spot a repeat |
| Reconciliation (recon) | Checking your records against the bank's records |
| Ledger / journal | The list of every money movement |
| Posting | One line in the journal: one debit or one credit |
| Debit / credit | Here: money out of a wallet / money into a wallet |
| Reversal | A new entry that undoes an old one |
| p99 | 99 out of 100 requests are faster than this time |
| Replica | A second, read-only copy of the database |

## Meet the cast

These are the people you'll follow in the Kosh season.

| Name | Role | What they are like |
|---|---|---|
| **Padma Chatterjee** | CEO and co-founder | Used to run the money department (treasury) of a bank, from Kolkata. Speaks calmly and asks very hard questions. Taps a brass *tijori* (strongbox) paperweight when worried. "Whose money is it, and where is it right now?" |
| **Arvind Kamath** | CTO and co-founder | Engineer from Mangaluru who wrote the first version over two weekends. Hopeful, loves PostgreSQL, hates formal process. "Postgres can do that." Before every incident he says "it's one UPDATE". |
| **Vimala Ranganathan** | Staff Engineer (very senior engineer), worked on bank core systems before | Twenty years on a bank's main system and its mainframe end-of-day batch job. Serious and exact. Draws T-accounts (debit and credit sketches) on any surface. "Money is never created or destroyed. Only misplaced." |
| **Subhash Mishra** | Junior Developer, first job | From Prayagraj. Asks "but why?" and writes the answers in his "Why Book". It is 12 pages long by the end of this chapter. |
| **Mallika Deshpande** | On-call SRE (keeps the site running), contractor (full-time from Chapter 2) | From Pune, calm under pressure, runs incidents with a timer everyone can see. "Clock's running. What do we know, what do we think, what do we do?" Her pager sound is a temple bell. |
| **Jaya Pandit** | Finance operations, two days a week (full-time from Chapter 2) | Chartered accountant, patient, does not panic. Keeps the recon in `RECON_FINAL_v7_REALFINAL.xlsx`. "The bank statement doesn't lie. It just arrives late." |
| **Ketan Sinha** | Head of Fraud and Risk (joins in Chapter 2) | Used to investigate fraud at a bank. "Every anomaly is fraud until proven boring." |

Other people are named by their role only: the sponsor bank's relationship manager, an angry rider, and the SMS gateway's support desk.

## 1 · The scene and the scale numbers

It's a Saturday morning in a small shared office. Note how tiny Kosh still is.

**Saturday, 08:30. A small corner with three desks in a shared office in Mumbai.**

Jaya Pandit works on Saturdays because the sponsor bank's statement for Friday arrives at 08:00.

Her method is simple:

- Add up every balance in Kosh's `accounts` table.
- Compare it with the pool account. This is the one real bank account that holds every rider's money.

The two numbers should be exactly the same. On Saturday they are not.

Kosh's books say riders own ₹1,42,36,810. The bank says it holds ₹1,44,26,010. Kosh's records say it owes customers **₹1,89,200 less** than the bank holds for them.

Jaya runs the query again. Then she sends Padma the two numbers and a question mark. Eleven minutes later, Padma replies with the sentence the whole company will learn to fear: *"Whose money is it, and where is it right now?"*

Nobody knows. Every dashboard was green all Friday night: CPU under 18%, balance p99 210 ms. Mallika's one alert fired once, for six minutes, and stopped by itself. Here is the system, which is twelve weeks old.

| Item | Value | How we got it |
|---|---|---|
| Accounts | 3,200 | Beta: delivery riders and drivers |
| Daily active users | 900 | 28% of accounts |
| Requests per day | 126,000 | 900 DAU × 18 min a day in the app × 6 balance polls a minute = 97,200 polls, plus 28,800 other requests |
| Peak RPS (requests per second) | **12** | The 3 evening hours carry 35% of the day: 44,100 ÷ 10,800 s = 4.1 RPS. The busiest minute runs at 3× that, 12.3, so we say 12. |
| Peak reads | 11.4 RPS | Balance polls 9.5, history 1.6, profile 0.3 |
| Peak writes | 0.6 RPS | Transfers 0.15, login and OTP 0.3, profile 0.15 |
| Read:write | 19:1 | 11.4 ÷ 0.6 |
| Transfers | 1,350 a day, average ₹2,900 | ₹39.15 lakh a day. The evening has 40%: 540 in 10,800 s = 0.05 a second. The busiest minute is 0.15 a second. |
| Data | 180 MB | 3,200 accounts, 95,000 transfer rows, sessions and logs |
| Payloads | Balance response 0.6 KB; transfer request 0.4 KB, response 0.8 KB | |
| Bandwidth (network traffic) | about 0.19 Mbit/s | 12 RPS × about 2 KB on the wire = 24 KB/s |
| Latency SLA (promised response time) | Balance p50 60 ms, p95 180 ms, p99 400 ms. Transfer p50 1.9 s, p99 4 s | The transfer is slow because the SMS calls sit inside it. That is the warning sign. |
| Availability target | 99.5% | 3.65 hours of downtime a month allowed |
| Hosting | 1 VM (4 vCPU, 16 GB), gunicorn with 9 sync workers (2 × 4 + 1), PostgreSQL 16 on one small managed instance | |
| Team | 5 | Plus Jaya two days a week |
| Monthly cost | ₹42,000, about $500 (illustrative) | VM, managed Postgres, SMS credits |

Read the table the way Vimala does. The hard part is not the 11.4 reads a second. Any laptop can serve those. The hard part is the 0.15 money movements a second. Each one must be **correct, safely saved and done exactly once**. That stays true at every size this season.

**The business goal.** In a few weeks Padma hopes to sign Kosh's first payroll (salary payment) client. Its HR head will ask one question while checking Kosh: "Can you prove your books balance every day?" On Saturday morning, the honest answer is no.

## 2 · The architecture before it breaks

This is the first design. Follow how money moves from one user to another.

Arvind built Kosh over two weekends. For 0.15 transfers a second, it is a sensible and simple design.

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

**The main path for `POST /transfer`:**

1. The rider taps **Send**. The app sends `{to, amount}` and starts a 20-second timer.
2. nginx (the web server in front) passes it to one of 9 gunicorn sync workers. Each handles one request at a time.
3. `validate()` reads the sender's balance and checks it in Python.
4. `UPDATE accounts SET balance = balance - amount WHERE id = sender`. Django is in autocommit mode by default, so this statement **commits at once**. The Django docs say: "Each query is immediately committed to the database, unless a transaction is active".
5. SMS to the sender: "₹4,500 debited". The HTTP client has **no timeout**. People said the gateway "never takes more than a second".
6. `UPDATE accounts SET balance = balance + amount WHERE id = receiver`. This is commit number two.
7. SMS to the receiver: "₹4,500 credited". Still no timeout.
8. `INSERT INTO transfers …`, then the log line "transfer done", then `200 OK`.
9. If the app hears nothing within 20 seconds, it retries **once**, automatically. It sends the same body and **no idempotency key**.
10. If a gunicorn worker is silent for more than 30 seconds, the gunicorn master process kills it and starts a new one. This is gunicorn's documented `timeout` setting (default 30).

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

Look at what Arvind got *right*. `F("balance") - amt` makes the database work out the new value from the current row. So two debits at the same time cannot lose an update. Each statement on its own is atomic.

In her first week, Vimala drew this on the back of an auto-rickshaw receipt.

```text
  A pays B Rs 4,500 (both wallets are Kosh liabilities)

        Wallet A                    Wallet B
     Dr        Cr               Dr        Cr
   4,500                                 4,500
   ---- commit 1 ----           ---- commit 2 ----

  Between the two commits, Rs 4,500 exists nowhere.
  Debits go on the left. Credits go on the right.
```

## 3 · The mistake and the war room

Something went wrong on Friday evening. You'll see the choices, the timeline and the war room.

### The mistake

Nobody was careless.

- Arvind wrote two correct, atomic statements on a weekend, for a company with 40 users.
- Django's default made each one its own transaction. That is fine for a blog and dangerous for a bank.
- The SMS gateway had worked perfectly for eleven weeks. So a missing timeout looked like a small extra, not a real problem.
- Gunicorn's 30-second kill is a good safety feature. But it cannot know that a worker is halfway through moving money.
- A contractor added the app's retry so the app would "feel reliable on bad 4G".

Each decision made sense on its own. Together they left a **gap between two commits**. A slow call could keep the gap open, a forced kill could happen inside it, and a retry could repeat the whole thing. The system allowed it.

### Live incident timeline

| Time | Event |
|---|---|
| Fri 19:40:12 | SMS gateway p50 jumps from 0.9 s to 11 s. No alert, because nobody monitors SMS response time. |
| Fri 19:47:30 | First transfer takes longer than 20 s. The app retries it without telling anyone. |
| Fri 19:52:40 | First gunicorn log line: `[CRITICAL] WORKER TIMEOUT (pid:4127)` |
| Fri 20:15:04 | Mallika's monitor fires: `kosh-api 5xx 2.1% (threshold 2%)`. It clears by itself at 20:21:40. She makes a note. |
| Fri 21:49:11 | 45th and last worker kill |
| Fri 21:55:00 | SMS gateway recovers. Dashboards were green all evening: CPU 18%, balance p99 210 ms |
| Sat 08:30:00 | Jaya's recon: sum of balances compared with pool statement: **−₹1,89,200** |
| Sat 08:41:00 | Padma, on WhatsApp: "Whose money is it, and where is it right now?" |
| Sat 09:10:00 | Arvind runs `fix_halfdone.py` and refunds 45 senders, ₹2,07,600. "It's one UPDATE." |
| Sat 10:30:00 | First angry post: "Kosh took ₹4,500 twice. Sent once." |
| Sat 11:05:00 | Vimala asks for the SMS gateway logs and gunicorn logs, not the database |
| Sat 13:20:00 | Vimala: "Congratulations, we've invented a bank that prints money." |
| Sat 14:00:00 | 23 complaints: 19 senders charged twice, and 4 receivers confused because they got the money twice |
| Sat 15:00:00 | Phase A begins |
| Sun 08:30:00 | Recon: **+₹18,400**. Kosh's books now show more customer money than the bank holds |
| Sun 08:34:00 | Padma joins the call: "A regulator watches us. This is not a hobby project. Nobody touches balances by hand again." |
| Sun 09:00:00 | Vimala rebuilds each account from Friday's backup, the logs and the kill times. She finds 6 accounts credited too much. |

### The war room

At 11:00 Mallika moves everyone from WhatsApp to a proper channel and pins her timer.

```plaintext
#inc-0007-recon-gap   (created Sat 11:02 by mallika.deshpande)

[PagerDuty] RESOLVED  INC-0006  kosh-api 5xx rate 2.1% > 2% (5 min window)
  service: kosh-api   urgency: low   assigned: mallika.deshpande (contractor)
  triggered Fri 20:15:04 · auto-resolved Fri 20:21:40 · notes: "transient? check Sat"

mallika.deshpande  11:02  Clock's running: 00:00. What we know: books are 1,89,200 short
                          compared with the pool at Friday close. What we think: nothing
                          yet. What we do: nobody runs anything on prod until we know.
arvind.kamath      11:03  about that. I ran a script at 09:10. it found 45 transfers with a
                          "started" log line and no "done" line and refunded each sender.
                          it's one UPDATE per row. the gap should be closed?
jaya.pandit        11:04  The gap is not closed. I will know for sure from Sunday's statement,
                          but your script moved 2,07,600. The missing amount was 1,89,200.
                          These should be equal if all 45 were half-done transfers.
vimala.ranganathan 11:05  That 18,400 difference is the most useful number we have.
vimala.ranganathan 11:05  Can someone send me the SMS gateway request log for Friday and the
                          gunicorn error log? Not the database. The database did what it was
                          told. I want to know what it was told.
subhash.mishra     11:06  but why not the database? isn't that where the money is?
vimala.ranganathan 11:07  It knows final balances, not which request was running when.
padma.chatterjee   11:12  People say we took money twice. Same problem? Or is someone
                          attacking us?
vimala.ranganathan 11:13  Possible. I will check. My own money is on our app too.
...
vimala.ranganathan 13:20  Congratulations, we've invented a bank that prints money. The RBI
                          will want to talk to us.
subhash.mishra     13:20  Is that… bad?
subhash.mishra     13:21  (Why Book, page 9: "a bank that prints money is bad". underlined twice)
...
padma.chatterjee   Sun 08:34  Jaya says we are now 18,400 OVER. Yesterday we were short. A
                              regulator watches us. This is not a hobby project. Nobody
                              touches balances by hand again. Not me, not Arvind, not anyone. Vimala, what
                              do you need?
vimala.ranganathan Sun 08:35  Thirty minutes, and the output of Arvind's script.
```

## 4 · Live debugging

The team follows a rule of no theory without a graph. They start by checking the totals.

**Reconciliation** means matching your records with the bank's records.

**Saturday 11:20, on a video call.** Vimala shares her screen. Mallika watches the timer. Her rule: *"No theory without a graph, no fix without a proof."*

### Step 1 · Recon totals, both days

```sql
SELECT SUM(balance) AS kosh_books FROM accounts;
-- Sat 08:30 (Fri close):  1,42,36,810.00   pool statement 1,44,26,010.00   diff −1,89,200.00
-- Sun 08:30 (Sat close):  1,45,12,410.00   pool statement 1,44,94,010.00   diff   +18,400.00
```

Friday destroyed money. Saturday's script then created more than Friday destroyed. And neither number tells us anything about the 23 people who complained about money moving twice.

A duplicate moves money between two Kosh wallets twice, so **the sum of balances does not change.** Totals can see money appearing or disappearing. They cannot see money going to the wrong place.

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

There were forty-five kills, all between 19:52 and 21:49. No other night this month had any. "It's the right setting," Vimala says. "It just fires at a very bad moment."

### Step 3 · Join the transfer log lines to the kills

Subhash writes a 30-line script that joins three logs:

- the "transfer started" and "transfer done" lines with their pid (process ID);
- the gunicorn kills;
- the SMS gateway's request log.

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

That last line explains why Jaya's numbers did not match. The script refunded all 45 senders, but only 39 were real half-done transfers. Those 39 died in `sms(a)`, before the credit.

The other 6 died in `sms(b)`, **after both halves had committed**. They were complete transfers. They only missed their "done" line and their `transfers` row.

Also, for all 45, the rider's app had already given up at 20 seconds and retried. The retry went to a new worker and finished normally. So for the 6, the sender paid twice and the receiver was paid twice.

Saturday's refund fixed the sender. The receiver still had the money twice. That is the ₹18,400.

> **Wait, why this?** *"Why not just put the two UPDATEs in one transaction and keep the balance column? That fixes the half-done transfers, doesn't it?"* — Subhash Mishra
>
> **Reasoning and trade-offs** (Vimala):
> - A transaction fixes **atomicity**: debit and credit are saved together or not at all. We need this, and it is Phase A.
> - It does not fix **history**. A column says what someone has, not why. Today's rebuild takes 14 hours. The only record of *why* is log lines that were never meant to be proof.
> - It does not fix **duplicates**. Without an idempotency key, the 19 double transfers still happen. Each one is just saved cleanly, twice.
> - A journal plus a key makes every movement a row you can count, sign, match and reverse. The cost is 3 rows per transfer. At 1,350 a day that is nothing.
> - *When the other choice is better:* a prototype with fake money, or a game score. If nobody will ever ask "why is this number what it is?", a column inside a transaction is enough.

### Step 4 · The SMS gateway latency panel

```plaintext
SMS gateway · request latency (Kosh-side, from client logs)       Fri 19:00 – 22:30
            p50      p95      p99      max     timeouts(client)
19:00      0.9 s    1.4 s    2.0 s    3.1 s    n/a (no timeout set)
19:40     11.0 s   31.2 s   44.8 s   47.9 s    n/a
21:55      1.0 s    1.6 s    2.2 s    3.4 s    n/a
HTTP client config:  requests.post(url, json=body)    # timeout=None (library default)
```

Two SMS calls at a p50 of 11 seconds make a typical transfer take about 22 seconds. That is longer than the app's 20-second timeout. At p95 one call took 31 seconds, so the worker died first. Python's `requests` library waits for ever unless you give it a timeout.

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

There are nineteen pairs. In each pair, the first attempt took between 20 and 30 seconds. That was slow enough for the app to give up and retry, but fast enough that gunicorn did not kill it.

Both attempts finished. Both wrote a `transfers` row. So each pair moved the money twice: ₹61,750 in total, ₹3,250 on average.

This query *cannot* find the 6 transfers that were complete but killed. Their first attempt died before writing its `transfers` row. "The log you write at the end," Vimala says, "is the log that's missing when it matters."

### Step 6 · Little's law: was it overload?

Arvind's first idea was "we were overloaded". Little's law checks this: busy workers L = arrival rate λ × time each one is held W.

```plaintext
transfers in the brownout:  λ = 405 requests ÷ 8,100 s = 0.05 /s,  W ≈ 28 s  → L = 1.4 workers
reads (peak evening):       λ = 11.4 /s,                           W ≈ 0.06 s → L = 0.7 workers
total busy:                 2.1 of 9 workers  (23%)
```

Seven of the nine workers were idle. **The site looked healthy while it lost money**, because wrong results do not show up on capacity (load) dashboards. That goes into the Why Book, page 11.

### Red herring: "Postgres lost commits"

Arvind's second idea is that the managed database lost some writes. Mallika checks the database's own counters and the cloud provider's event log:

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

There was no restart, no failover (switch to a backup server) and no jump in rollbacks (cancelled transactions). The WAL (the database's log of all changes) has no gaps. Postgres committed exactly what it was asked to: 2 separate transactions per transfer. **Ruled out.**

### Red herring: "A fraud ring"

Padma raises this at 11:12, and it is a fair question. 23 complaints in one morning from a test group of 3,200 accounts looks like someone testing for weak spots. Kosh has no fraud team yet. Vimala checks three facts:

```plaintext
complaining accounts (23):   median account age 61 days · 0 new devices in 7 days
                             0 accounts sharing a device · 0 new beneficiaries
duplicate gap distribution:  min 20.4 s · median 23.8 s · max 29.6 s
app retry timer:             20 s, once
```

These are old accounts on their usual phones. Every duplicate pair is 20–30 seconds apart. That is the time between the app's retry and gunicorn's kill. Fraudsters do not time their attacks to match your HTTP timeout. **Ruled out.**

### The root cause

The causes were:

- two `UPDATE`s committed separately, with a network call with no time limit between them;
- a forced kill that could happen in that gap;
- an app retry with no idempotency key.

Here are all 405 requests:

| What happened to the request | Requests | Effect on money | Visible to totals? |
|---|---|---|---|
| Finished once, normally (includes the 45 app retries of killed requests) | 318 | None | n/a |
| Finished twice: first attempt took 20–30 s and the retry also finished (19 pairs) | 38 | ₹61,750 moved twice | **No** |
| Killed in `sms(a)`: debit saved, credit never ran | 39 | **₹1,89,200 destroyed** | Yes, Saturday |
| Killed in `sms(b)`: both halves saved, and the retry finished too | 6 | ₹18,400 moved twice. It became **+₹18,400** after Saturday's refund | Only after the script, Sunday |
| Rejected for not enough money | 4 | None | n/a |
| **Total** | **405** | | |

**Check:** 318 + 38 + 39 + 6 + 4 = 405. −₹1,89,200 destroyed + ₹2,07,600 refunded = +₹18,400, which is what Jaya saw on Sunday.

Vimala's Sunday rebuild confirmed the 6 accounts credited too much. It also found older errors. The `validate` step checked first and acted later: it read the balance in Python, then ran `UPDATE` with no lower limit.

So when two phones tapped at once, some accounts went below zero. Some receivers had also already taken out money that is now being reversed. In total, **212 accounts** would start on the new ledger below zero.

That becomes ticket `KOSH-212`, and the ticket becomes Chapter 2.

## 5 · The two-phase fix

Phase A limits the harm. Phase B makes the database itself protect the money.

> [!IMPORTANT]
> Use one transaction for each money movement, so a crash can't leave it half done.

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| Sat 15:00 | A remote setting turns off the app's auto-retry. The app shows "Check history before retrying". | Support tickets go up 40%. Users retry by hand anyway, so this only partly helps. |
| Sat 15:40 | Put the whole transfer in `transaction.atomic()`. Lock both rows, lowest id first. Send the SMS through `transaction.on_commit` to a Celery task (a background job) with a 3 s timeout. | **Debt (to fix later):** if the process dies after commit and before the job is queued, the SMS is lost. Chapter 2 fixes this with `outbox_event`. |
| Sat 16:10 | SMS client timeout 3 s. gunicorn `timeout` stays at 30. | Some SMSs are never sent. This is acceptable. |
| Sat 16:30 | `fix_halfdone.py` is deleted. Only the app role keeps `UPDATE` rights on `accounts`. | Corrections now need Vimala, so they are slower. That is the point. |
| Sun 09:00 | Correct the 6 over-credits and get back the 19 duplicates as **reversal entries through `900003 H-SUSPENSE`** (a holding account). Padma and Vimala sign them (maker-checker). | Receivers owe ₹61,750. 11 of 19 are recovered within a week. Kosh pays ₹22,400 itself (illustrative). |
| Sun 11:00 | The nightly recon is automated: SQL sum compared with the bank statement file. | Totals cannot see duplicates, so add a report for likely duplicates (same sender, receiver and amount within 40 s). |

The fix made at 15:40:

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

Now a kill cannot happen between the debit and the credit. The transaction also lasts milliseconds, not 45 seconds. But a retry is still a completely new request. Phase A stops money being destroyed. It does not stop money moving twice.

### Phase B · The permanent fix

Vimala's goals, on Monday's whiteboard:

1. **No crash can create or destroy money.** The database refuses to commit a movement that does not balance.
2. **Retries are harmless.** The same request, sent any number of times, moves money once.
3. **Every balance can be worked out again.** You can rebuild any balance from history that never changes, in minutes, not 14 hours.
4. **Corrections are reversals.** Nothing is ever edited. Mistakes stay visible, and so do fixes.

The accounting idea is explained in [the Finance Domain track's double-entry chapter](#fin-ledger/h-every-money-movement-as-balanced-entries). Here is what Kosh builds with it.

**1. The schema (table design).** Four tables replace one column. The names stay the same for the whole season.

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

Money is stored as a whole number of paise, never as floating point (decimal numbers that can round wrongly). [The Finance Domain track explains why](#fin-ledger). The house accounts (Kosh's own accounts) get fixed numbers that the whole season uses:

- `900001 H-FEES-INCOME`
- `900002 H-PAYOUT-CLEARING`
- `900003 H-SUSPENSE`
- `900010 H-POOL-SPONSOR`, the ledger's copy of the sponsor bank's pool account

**2. The database refuses journals that do not balance.** A deferred constraint trigger runs at `COMMIT`, after all the journal's postings are in. It raises an error if debits and credits are not equal.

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

Any code, script or future engineer that tries to create money from nothing gets the whole transaction refused. The database itself enforces the rule.

**3. One function moves money: `post_journal()`.** Every money path in Kosh calls it. It runs as one transaction.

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

A transfer of ₹4,500 from rider A to rider B is now one call: `post_journal(A, key, req, [(A, "D", 450000), (B, "C", 450000)])`. That means two postings, one journal, one commit, one idempotency key, and a trigger that checks the sums.

**4. The phone creates the key before the first attempt.** Suppose the server creates the key instead. Then, if the reply is lost, the retry cannot say "I am the same request".

- TigerBeetle (a ledger database) says clearly: the client creates the ID, saves it before sending, and reuses it on every resend.
- Kosh's app saves a UUID (a random unique ID) to disk when the send screen opens. It sends it as the `Idempotency-Key` header.
- It keeps the key, even if the app is force-closed, until it gets a clear answer.
- The IETF has a draft for the `Idempotency-Key` header (still a draft, not an RFC). It recommends returning 409 if a retry arrives while the first request is still running. It recommends 422 if a key is reused with a different body. Kosh follows both.
- Stripe's API works in a similar way. It saves the first reply for a key and sends it again. It returns an error if the parameters are different.

> **Wait, why this?** *"Why save the idempotency key in Postgres in the same transaction? Redis `SETNX` would be faster, and we will want Redis for Celery anyway."* — Arvind Kamath
>
> **Reasoning and trade-offs** (Vimala):
> - **Same commit, same truth.** When the key row and the postings commit together, "money moved" and "key recorded" can never disagree. Two separate stores create two new failures. Key saved but money not moved: the retry is wrongly refused. Money moved but key lost: the retry moves it again.
> - **Redis can forget.** When Redis switches to a backup server, recent writes can be lost. For a duplicate checker, that means it forgets keys and lets duplicates through. The Performance Engineering track has a full story on [idempotency keys lost in a cache failover](#perf-m09/h-q439-idempotency-keys-lost-in-a-cache-failover).
> - **Speed.** The unique-index insert costs about 1 ms inside a transaction that already exists. `SETNX` would save less than that and add one more network call.
> - **Running cost.** There is one store to back up, restore and think about during an incident.
> - *When the other choice is better:* Redis is fine as a short-term duplicate check for requests with no money (a "like", an OTP resend, a search). There a rare duplicate costs little, and speed matters more than proof.

**5. Corrections are reversals.** Each correction is a `reversal` journal that points to the original. While money is still being recovered, it goes through `900003 H-SUSPENSE`. It needs two signatures (maker-checker). [The Finance Domain track explains why](#fin-ledger/h-append-only-reversals-not-edits): the auditor wants to see the mistake *and* the fix.

**6. One rule is left out on purpose: no balance CHECK constraint yet.** Vimala wants `CHECK (posted_paise >= 0)`. But 212 rebuilt accounts are still below zero while their money is being recovered, so adding the rule would fail.

The check for enough money lives only in `post_journal()`. Arvind opens **KOSH-212**: "Add balance floor constraint once legacy negatives are cleared." Remember this ticket.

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

**The practice test, two weeks later:**

- **Chaos test (breaking things on purpose):** 10,000 transfers, with added SMS delays from 0 to 45 seconds. A script runs `kill -9` on a random worker every 2 seconds. Result: **0 half-done transfers. Every journal balanced.** Vimala then tried to commit an unbalanced journal by hand, to prove the trigger refuses it. It did.
- **Duplicate test:** 5,000 transfers, each sent 3 times at the same moment with the same key. Result: **5,000 journals, and 10,000 repeats answered from the saved result.**
- **Transfer p99:** down from 4 s to 140 ms, because no network call happens inside the request now.
- **Rebuild test:** all 3,200 balances worked out again from postings in 41 seconds, with 0 differences. Saturday's rebuild took 14 hours.

## 6 · Wait, why this? Rapid-fire questions

The team asks about direct edits, lock order and event sourcing.

### Q1. Why can't we just fix the numbers with an UPDATE, like on Saturday?

*Asked by Padma Chatterjee.*

**Reasoning and trade-offs:** The person who knew the code best wrote Saturday's UPDATE, and meant well. It still **created ₹18,400**.

- A direct edit destroys the old value. Later nobody can prove what was wrong or what changed.
- A reversal journal keeps both the error and the fix on record, balanced and signed. An auditor will ask to see this.
- Maker-checker means one tired person is not the only safety check.
- The cost is speed: two people and ten minutes, instead of one person and ten seconds.

*When the other choice is better:* in a test system, where nobody's money depends on it.

### Q2. Why lock the balance rows in ascending account order?

*Asked by Subhash Mishra.*

**Reasoning and trade-offs:** Suppose A pays B while B pays A. If each transaction locks its sender first, each one holds one row and waits for the other. This is a deadlock.

- PostgreSQL notices it and cancels one of them. You cannot predict which one.
- The docs advise taking locks in the same order every time.
- If everyone locks the lower id first, the second transaction simply waits. A deadlock becomes a short wait, and the cost is one `sorted()` call.

*When the other choice is better:* one advisory lock (a lock your own code defines) around every transfer also prevents deadlocks, because only one transfer runs at a time. That is fine at 0.15 transfers a second. At Chapter 3's traffic, it would limit the company to one transfer at a time.

### Q3. Why move the SMS out of the request instead of just giving it a 3-second timeout?

*Asked by Mallika Deshpande.*

**Reasoning and trade-offs:** A 3-second timeout limits the damage. But it still holds a worker for up to 6 seconds per transfer. It also holds row locks if the call is inside the transaction.

- Sending after commit, from a queue, separates two things. "The money moved" happens exactly once. "The message arrived" can be late, or sometimes missing.
- The cost: the SMS arrives a few seconds later. Also, the queued job can be lost if the process dies just after commit. An outbox fixes this in Chapter 2.

*When the other choice is better:* when the message *is* the product. A login OTP is sent inside the request, because the user is waiting and watching the screen.

### Q4. Why not event-source the whole ledger now, while it's small?

*Asked by Arvind Kamath.*

**Reasoning and trade-offs:** A journal of postings is already close to event sourcing (storing every change and working out the current state from them). The facts never change, and the balance is worked out from them.

- What Kosh needs now is **cross-account atomicity**: debit and credit commit together, with the money check done under a lock.
- One PostgreSQL transaction does that in about 3 ms with no new systems.
- Full event sourcing adds projections (tables built from events), snapshots and event versions. That is a lot for a team of five.

[The Finance Domain track compares the two](#fin-ledger/h-event-sourced-vs-relational-acid-ledgers). *When the other choice is better:* when the history of a long process is itself the product, and cross-account atomicity is not the hard part. Examples are a loan application or a dispute.

## 7 · The cliffhanger

A month of clean matching follows. Then the next risk appears.

**A month later. A Tuesday, 18:20.**

The nightly recon has matched to the paisa for 28 nights. Padma reads Jaya's 08:30 report before the news every morning. Subhash's Why Book has 12 pages. Mallika has started a whiteboard of "mystery alerts". She has already removed the first one, `kosh-api heartbeat (legacy)`, which nobody could explain.

On Tuesday, Arvind adds a read replica, so that statement PDFs no longer load the primary (main) database. Mallika adds a panel for it.

```plaintext
kosh-db-replica-1 (added Tue for monthly statements)
replay_lag  p50 0.2 s   p99 0.9 s   max 6.8 s (02:00 statement batch)
transfers/day  1,350 → 1,593 (+18% WoW)
```

Subhash looks at the max: 6.8 seconds, while statements are being made. This is replay lag (how far the copy is behind). "Nothing reads from it except statements," Arvind says. "And statements are allowed to be a few seconds old." That is true, on Tuesday.

On Thursday Padma comes back from a meeting, puts her bag down, and does not sit.

"We signed them. **Client P-0042.** A logistics (delivery) company. **One hundred and eighty thousand** delivery riders get their salary in Kosh from the 1st, two months from now. And they want 'Instant withdraw to any bank' on day one."

Arvind is already doing sums on a napkin. 3,200 accounts become 212,000. On the 1st at 09:00, every one of the 180,000 will open the app, see their salary, and tap withdraw.

Vimala looks at the replica panel, then at KOSH-212 in the to-do list. She writes one line on a sticky note and puts it on Subhash's monitor: *"Who checks the balance, and on which copy?"*

**→ Next: [Chapter 2 · The replica said yes](#sc-s5-c2)**

## The maths, step by step

This section works out traffic, the slow period and the money involved.

This section shows how every number in the chapter is worked out. The story numbers are invented but agree with each other. Costs are illustrative.

**1. Daily requests.**

- Balance polls (the app asking for the balance again and again): 900 DAU (daily active users) × 18 min × 6 a minute = 97,200.
- Plus 28,800 other requests.
- Total = **126,000 a day**.

**2. Peak RPS.**

- Evening: 126,000 × 0.35 = 44,100 requests.
- 44,100 ÷ 10,800 s = 4.08 RPS.
- Busiest minute × 3 = 12.25, so **12 RPS**.
- Reads: 9.5 + 1.6 + 0.3 = 11.4.
- Writes: 0.15 + 0.3 + 0.15 = 0.6.
- Total 12.0. Read:write is 11.4 ÷ 0.6 = **19:1**.
- Check for polls: 97,200 × 0.35 ÷ 10,800 × 3 = 9.45, about 9.5.

**3. Transfers.**

- 1,350 × ₹2,900 = ₹39,15,000 = **₹39.15 lakh a day**.
- Evening: 40% of 1,350 = 540.
- 540 ÷ 10,800 s = **0.05 a second**.
- Busiest minute × 3 = **0.15 a second**.

**4. Bandwidth.** 12 RPS × about 2 KB = 24 KB/s = 192 kbit/s, **about 0.19 Mbit/s**.

**5. Availability (time the site is up).** 0.5% of about 730 hours a month = **3.65 hours** of allowed downtime.

**6. Workers.** Gunicorn's documented simple rule is 2–4 × the number of cores. Kosh uses 2 × 4 + 1 = **9 sync workers** on 4 vCPU.

**7. The slow period (brownout).**
- 19:40 to 21:55 = 2 h 15 min = 8,100 s.
- 405 transfer requests (including app retries) ÷ 8,100 s = **0.05 a second**.
- By outcome: 318 + 38 + 39 + 6 + 4 = **405**.
- Different transfers people meant to make: 273 that finished in under 20 s, plus 45 killed (each with a finished retry). Add 19 duplicated, plus 4 rejected = 341.
- Requests: 273 + 45 + 45 + 38 + 4 = 405. Both ways agree.

**8. The money.**
- Destroyed by 39 half-done transfers: **₹1,89,200** (average ₹4,851).
- Saturday: ₹1,44,26,010 − ₹1,42,36,810 = ₹1,89,200 short. ✔
- Script refunds: ₹1,89,200 + ₹18,400 = **₹2,07,600**.
- Net: −₹1,89,200 + ₹2,07,600 = **+₹18,400**.
- Sunday: ₹1,45,12,410 − ₹1,44,94,010 = ₹18,400 over. ✔
- Duplicates: 19 pairs, **₹61,750** (average ₹3,250). Effect on totals: 0.

**9. Little's law.**
- Transfers: 0.05 × 28 s = 1.4 workers.
- Reads: 11.4 × 0.06 s = 0.68 workers.
- Total: 2.1 of 9 = **23% busy**.

**10. Share of requests that caused a money error.** 45 killed + 19 duplicated = 64. 64 ÷ 405 = **15.8%**.

**11. Practice test.**
- 5,000 × 3 sends = 15,000 requests.
- That is 5,000 journals + 10,000 repeats. ✔
- Transfer p99: 4,000 ÷ 140 = about **28× faster**.

**12. Ledger storage.**
- About 310 bytes per transfer: a journal row of about 150 bytes plus 2 postings of about 80, with indexes.
- 1,593 a day × 365 = 581,445 a year.
- × 310 bytes = **about 180 MB a year**.

**13. Cost.** ₹42,000 ÷ ₹84 per US$ = **$500 a month (illustrative)**.

## In plain English

The same problem is told as a railway booking clerk who faints.

Think of a railway booking clerk.

- You hand over your form and ₹4,500.
- The clerk stamps it "PAID", turns to put the cash in the drawer, and faints.
- Your form says paid, but the drawer is empty.
- The person behind you sees nothing happen for 20 seconds. He pushes your form through the window again. A second clerk takes another ₹4,500.

How the fix works in this picture:

- The double-entry ledger is a receipt book with carbon copy. Both copies are written in one stroke, or neither is.
- The idempotency key is a serial number printed on your form before you join the queue. If the same form comes twice, the clerk finds the number in the book and gives you your first receipt again.

Where the comparison fails: you can see a clerk faint. A killed worker makes no noise, and nobody is there to notice. Also, a carbon copy can still be unclear. The deferred trigger refuses the whole page if the copies do not add up.

## Edge cases and exceptions

These are the cases the new ledger still has to handle with care.

- **The key is only as good as the app.** There should be one key per intended transfer. A new key for every tap turns an accidental double tap into two transfers. Kosh ties the key to one visit to the send screen.
- **A key reused with a different body** returns 422. A faulty app version that reuses keys will show errors instead of moving money. Loud errors are right, but the support team needs written steps.
- **Keys are not kept for ever everywhere.** Kosh keeps journal keys permanently, because they are part of the record. Many APIs delete old keys. Stripe removes them once they are at least 24 hours old. A retry after that counts as a new request.
- **`on_commit` can lose work.** If the process dies between `COMMIT` and queuing the job, the SMS is lost. Chapter 2 fixes this with an outbox table.
- **The check for enough money is in code, not in the database.** Until KOSH-212 is done, any code that writes postings without `post_journal()` can take an account below zero. The trigger checks that debits equal credits, not that a customer has enough money.
- **Totals still cannot see duplicates.** The duplicate report is a best guess. An honest rider who sends a friend ₹500 twice in 30 seconds will appear in it.

## How to use this in an interview

Here's how to explain safe money transfers in an interview.

Most "design a wallet or ledger" questions start like this for the first ten minutes. They test whether you think about rules that must always be true, or only about API endpoints.

**Things to say:**

1. "The hard part is the money writes, not the reads. Let me size them separately: 0.15 a second at peak, each exactly once."
2. "A transfer is one ACID transaction that writes a balanced journal. The database checks at commit that debits equal credits."
3. "The client creates and saves an idempotency key before the first attempt. The server stores it with a request hash (a short fingerprint of the body) in the same transaction, and returns the saved result on a repeat."
4. "No network calls inside the transaction. Messages go after commit, through an outbox."
5. "Balances are worked out from postings that never change. Corrections are reversals with maker-checker. Recon runs every day."

| Red flag | Strong answer |
|---|---|
| "We'll just wrap it in a transaction." | "A transaction gives atomicity. I also need a history of why each balance changed. And I need idempotency for retries, because a transaction does not stop a client sending the same transfer twice." |
| "Retries are safe because the UPDATE is atomic." | "Each retry is a new request. Without an idempotency key, an atomic transfer simply happens twice, atomically each time." |
| "Reconciliation totals will catch it." | "Totals catch money created or destroyed. Duplicates and wrong-person transfers add up to zero, so I need to match item by item too." |

**Bar-raiser (extra hard) follow-up:** *"Two retries with the same key arrive 5 ms apart, while the first is still running. What does each one see?"*

**Answer:** The second insert hits the unique index on `(client_id, idem_key)` for a row that is not committed yet. So it waits for the first transaction, or it gets a conflict (check your database's `INSERT` docs).

- If the first commits, the second sees the row, compares the hash and returns the saved result.
- If the first rolls back, the second becomes the real attempt.
- To avoid holding a connection while waiting, return 409 for a key that is still in progress, as the IETF draft recommends. The client then retries shortly.

## Mini-challenges

Practise with these problems before you open the answers.

> **Mini-challenge:** In Friday's slow period, 405 transfer requests arrived over 8,100 seconds. gunicorn killed 45 in the middle, and 19 more were completed twice. What share of requests caused a money error? There were three error types: 39 half-done transfers, 6 killed after the credit, and 19 duplicates. Which could Saturday morning's totals-only recon see, and why?

<details><summary>Answer</summary>

Money errors: 45 killed + 19 duplicated = 64 requests. 64 ÷ 405 = 15.8%, about one in six requests in that period.

A totals-only recon compares the sum of all customer balances with the bank's pool balance. It can only see errors that change that sum.

- The 39 half-done transfers took money from a sender and never gave it to anyone. The sum fell by ₹1,89,200. **Visible.**
- The 6 killed after the credit had completed both halves, and their retries completed too. Each moved money from one wallet to another twice, so the sum did not change. **Invisible**, until Saturday's script refunded their senders and the sum rose by ₹18,400.
- The 19 duplicates moved ₹61,750 between wallets twice. The sum did not change. **Invisible.**

So only 39 of the 64 errors were visible on Saturday. That is why Kosh added an item-by-item duplicate report next to the totals check.

</details>

> **Mini-challenge:** The SMS gateway's p99 was 44.8 seconds. A transfer made two SMS calls. gunicorn killed workers after 30 seconds, and the app retried after 20 seconds. What app timeout would have stopped the 19 duplicates without any idempotency key? Would it have stopped the 45 kills? What is the better fix?

<details><summary>Answer</summary>

A request either finishes or is killed within 30 seconds. Add a little waiting in nginx (a few seconds at most at 23% load). So with an app timeout of about 35 seconds, the app only retries requests the server has already finished with.

The 19 duplicates (first attempts that finished in 20–30 s) would have replied in time: **0 duplicates**.

It would not help the kills at all. Those 45 died at 30 s anyway. The app would just wait longer to see an error and then retry. The retry would still complete a second transfer for the 6 cases killed after the credit.

And a 35-second loading spinner makes a very bad product. The better fix is to make retries harmless with an idempotency key created on the phone. Also move the SMS out of the request, so nothing takes 30 seconds at all.

</details>

> **Mini-challenge:** In the slow period, transfer requests arrived at 0.05 a second. Each held a gunicorn worker for about 28 seconds on average. Reads arrived at 11.4 a second and took 60 ms. How many of the 9 workers were busy? At what SMS delay would transfers alone use up all 9 workers, with two SMS calls per transfer and gunicorn's 30-second kill?

<details><summary>Answer</summary>

Little's law: busy workers L = arrival rate × time held.

- Transfers: 0.05 × 28 = 1.4 workers.
- Reads: 11.4 × 0.06 = 0.68 workers.
- Total about 2.1 of 9, or 23%.

To use up 9 workers with transfers alone, you need 0.05 × W = 9, so W = 180 seconds. But gunicorn kills any worker after 30 s. So W can never be more than about 30 s, and transfers can hold at most 0.05 × 30 = 1.5 workers.

**At this arrival rate, no SMS delay could use up the workers.**

The lesson: the 30-second kill protected capacity perfectly. Because the site stayed healthy, nobody noticed the money errors. Capacity (can we handle the load?) and correctness (are the results right?) are different things. You need separate alarms for each.

</details>

## Check your understanding

1. **What does Django's default autocommit mode do to two `UPDATE` statements in a row, and why did that matter here?**

<details><summary>Answer</summary>

In autocommit, each query is committed at once unless a transaction is active. So the debit and the credit were two separate transactions. When gunicorn killed a worker between them, the first was saved and the second never ran. Putting both in `transaction.atomic()` makes them one transaction: both are saved, or neither is.

</details>

2. **Which three pieces of data make up Kosh's idempotency record, and where is it stored?**

<details><summary>Answer</summary>

The `client_id`, the `idem_key` created by the client (unique together), and a `request_hash` of the request body in a standard form. This is the `journal` row itself. It is stored in PostgreSQL in the same transaction as the postings. A repeat with the same hash gets the saved result. A different hash gets 422.

</details>

3. **What happens if a deployment removes the deferred trigger by accident, and a bug writes a journal with one debit of ₹4,500 and one credit of ₹450?**

<details><summary>Answer</summary>

The journal is saved and ₹4,050 is destroyed, just like Friday's half-done transfers. The balance table still agrees with the postings, so nothing looks wrong there. The nightly recon catches it, because the sum of balances no longer matches the pool account.

This is why the trigger must be in the migrations (database change scripts), with a test that tries to commit an unbalanced journal.

</details>

4. **What happens if the app generates a fresh idempotency key on every retry instead of once per transfer?**

<details><summary>Answer</summary>

The key stops working. Each retry has a new key, so the server sees a new request and moves the money again. Friday's 19 duplicates come back. The rule: create and save the key once for each transfer the user means to make, before the first attempt. Every resend reuses it.

</details>

5. **A rider was credited ₹3,100 too much. Would you run an `UPDATE` on their balance or post a reversal journal, and why?**

<details><summary>Answer</summary>

Post a reversal journal. Debit the rider ₹3,100 and credit `900003 H-SUSPENSE` (or the account the money should have come from). Point it to the original entry, and have a maker and a checker sign it.

This keeps the error and the fix visible, balanced and checkable. An `UPDATE` erases the old value. Saturday's UPDATE is how Kosh created ₹18,400.

</details>

6. **For the SMS after a transfer, would you choose a 3-second timeout inside the request, or a queue after commit? Why?**

<details><summary>Answer</summary>

A queue after commit. A timeout inside the request still holds a worker, and maybe row locks, for up to 3 s per call. It also still fails many messages during a slow period.

A queue separates the exactly-once promise (money) from the try-your-best one (messages). Send inside the request only when the message is the product, like a login OTP.

</details>

7. **There are 126,000 requests a day. The 3 evening hours carry 35%. The busiest minute is 3× the evening average. What is the peak RPS?**

<details><summary>Answer</summary>

126,000 × 0.35 = 44,100 requests in 10,800 seconds. That is 4.08 RPS on average in the evening. Multiply by 3 for the busiest minute: 12.25, so about 12 RPS. Of that, 11.4 are reads and only 0.15 are transfers.

</details>

8. **The fix script refunded ₹2,07,600 for a ₹1,89,200 hole. How much money did it create, and how many of the 45 transfers were already complete before the kill?**

<details><summary>Answer</summary>

It created ₹2,07,600 − ₹1,89,200 = ₹18,400. This came from the 6 transfers killed during `sms(b)`, after both halves were saved. The other 39 were real half-done transfers, and their refunds were correct. The difference between the two totals was the first clue that "started without done" did not mean "debited but not credited".

</details>

## Key takeaways

- **Two atomic statements are not one atomic operation.** Use one transaction per money movement. Otherwise a crash in between creates or destroys money.
- **Put the rule in the database.** A deferred trigger that checks debits equal credits protects you from all code, including future code.
- **The client owns the idempotency key.** Create it before the first attempt, save it, and reuse it on every retry. Store it in the same commit as the money.
- **Totals catch money created or destroyed, never duplicates.** Recon needs both a sum check and item-by-item matching.
- **Never put a network call inside a money transaction.** Do extra actions after commit, through a queue (and soon an outbox).
- **Correct with reversals and two signatures.** Direct edits destroy proof.
- **Green dashboards prove capacity, not correctness.** Little's law showed 23% busy while money was disappearing.

## What next?

- **Next:** [Chapter 2 · The replica said yes](#sc-s5-c2). Salary day arrives with 180,000 riders. A read replica starts approving withdrawals that the main database would have refused.
- **Deep dive:**
  - [Idempotent transfers, in the Finance Domain track](#fin-ledger/h-idempotent-transfers)
  - [Append-only: reversals, not edits](#fin-ledger/h-append-only-reversals-not-edits)
  - [How an idempotency key works, in general](#services-resilience/h-how-an-idempotency-key-works)
  - [ACID, from the inside](#db-concurrency/h-acid-from-the-inside)
- **Challenge the team:**
  - Your mobile app is offline for 3 hours and has 4 waiting transfers, each with its own key. The rider changes the amount of one of them before going online again. What should the server do, and what should the app have done?
  - If you could add only one alert after this incident, would it be on SMS response time, gunicorn worker kills, or the recon difference? Explain your choice to Mallika.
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
