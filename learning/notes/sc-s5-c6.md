---
title: Kosh · Ch 6 · The books close
track: The Scale Chronicles
date: 2026-12-15
summary: At a regulator-observed midnight game day, Kosh's ledger holds RPO 0 through a region kill, but a forgotten end-of-day scheduler wakes from a 22-second pause and accrues interest twice on 9,200 fixed deposits; the fix is a fencing token, and the series closes with Kosh's full blueprint and a look back across all five seasons.
---

## In short

Five years after a two-weekend MVP, Kosh runs the ledger for 118 million accounts. On salary day, at midnight, with the regulator's inspection team in the room, Kosh kills every ledger and service machine in its main region. The ledger does what Chapter 5 built it to do: new Raft leaders in 2.4 seconds, zero lost commits, card approvals at 99.3%. Then something nobody listed in the experiment wakes up. An end-of-day scheduler, isolated rather than dead, checks "am I leader?", freezes for 22 seconds in garbage collection, and runs the interest batch a second time after its replacement has already started. Deterministic journal IDs turn 99.6% of the duplicate run into harmless `exists` answers. The rest, a fixed-deposit module that invents a fresh random ID on every run, accrues interest twice on 9,200 accounts: ₹17.6 lakh. The fix is the season's last lesson: every writer carries a fence. Then the whole blueprint, and a look back.

| Scale card | Value |
|---|---|
| Accounts | 118M (DAU 43M) |
| Peak RPS | 3.4M; the game day runs at 60% of peak, about 2.04M |
| Data | Ledger 92 TB logical |
| Latency target | Ledger commit p99 38 ms, 61 ms degraded; card-auth success at least 99% during failover |
| Monthly cost | ₹37 crore (about $4.4M) (illustrative) |

**You'll learn:**

- how to run a chaos game day with a steady-state hypothesis, abort conditions and a blast-radius inventory, and what happens when the inventory is written from memory;
- why a lease with a TTL is not a lock, and how a fencing token checked by the resource makes a paused writer harmless;
- why every business operation needs a deterministic ID, including batch jobs nobody calls "the API";
- the complete Kosh architecture, in three diagrams, with the twelve principles the season taught;
- how to answer "design a core-banking ledger" in 45 minutes.

> **Related tracks:** [Game days](#sre-postmortems-chaos/h-gamedays) · [Distributed locks and fencing tokens](#sd-interview-tier2/h-q34-how-do-distributed-locks-work-and-what-are-fencing-tokens) · [Leader election with a lease plus an epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing) · [The system design interview framework](#sd-interview-framework)

## Previously on Kosh

In [Chapter 5](#sc-s5-c5), Central India went dark on festival-sale night. Every ledger cluster had a synchronous standby, but in the same region, and a runbook loosened for a drill promoted asynchronous replicas 1.9 to 3.6 seconds behind: 48,000 acknowledged journals, ₹31.7 crore, recovered over 31 hours after Mallika stopped `pg_rewind` with 40 seconds to spare. Vimala rebuilt the ledger as `kosh-ledger-v2`: 64 Raft groups placed 2+2+1 across three regions, fencing epochs, card stand-in, load shedding by criticality, and a zero-downtime migration. The region-kill rehearsal lost nothing. But a panel from shared services showed an `eod-scheduler` with a 30-second lease and a 34-second garbage-collection pause, and Mallika filed it as P3, "next quarter". Then Padma announced that the regulator would watch a live region-failover game day at midnight on the 1st.

## 1 · The scene and the scale numbers

**Year 5, month 1, the 1st. Salary day again. 23:41. The Kosh operations centre, BKC.**

Four and a half years ago, salary day meant one employer, `700042`; three years ago, a ₹2 fee broke the company. Tonight it means 118 million accounts across India, the Gulf and Southeast Asia, P-0042's 180,000 riders paid nine hours ago without anyone noticing, and a regulator's inspection team (role-only) seated at a long table at the back, with laptops, coffee and a printed copy of the experiment plan.

Padma sits beside them. In front of her is the brass *tijori* paperweight, and at 23:45, when the lead inspector says "Whenever you're ready", she taps it once.

Mallika's timer is on the big screen. Her wall of mystery alerts is down to one name: `EOD_ROLLOVER_JITTER`. Subhash's Why Book is at page 296; he has four pages left and a feeling he will need them. Jaya has `recon-svc` on her laptop, refreshing every 15 minutes, and a printed copy of the trial balance, because she still does not trust a screen on a night that matters. Ketan is watching fraud scores and, for once, hoping they stay boring. Arvind has been told he is not allowed to say "it's one" anything until 01:00.

Vimala reads the plan aloud, for the record.

**Steady-state hypothesis.** During and after the fault:
- card-authorisation success stays at or above 99%;
- **zero lost commits**, checked against a client-side acknowledgement log;
- `recon-svc` unmatched value stays below ₹1 lakh within 15 minutes.

**Faults.**
- **Wave 1, 23:50:00:** kill all ledger and service compute in Central India.
- **Wave 2, 23:59:50:** cut Central India's shared-services network, to prove the business-date rollover and end-of-day run from South India.

**Abort condition.** Card-auth success below 97% for 60 seconds: stop, restore, explain. The method is the one taught in [steady state, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions).

| Item | Value | Derivation |
|---|---|---|
| Accounts | 118M | 112M in Chapter 5 + early accounts from the three Gulf partner banks |
| DAU | 43M | 36% of accounts |
| Peak RPS (normal) | 3.4M | As Chapter 5 |
| **Game-day load** | **about 2.04M RPS** | 60% of peak: real midnight traffic topped up with synthetic load |
| Game-day reads | about 2.0M | 2.04M − 36,000 writes |
| Game-day writes | 36,000 | Money journals 9,000 (60% of 15,000) + non-money 27,000 |
| Read:write | 56:1 | 2.004M ÷ 36,000 |
| End-of-day accrual | 2.3M interest-bearing accounts; 0.4% are fixed deposits (9,200) | One accrual journal per account per business date |
| EOD write rate | 4,000 accrual journals/s, rate-limited | 2.3M ÷ 4,000 ≈ 575 s, about 9.6 min |
| Data | Ledger 92 TB logical | 85 TB in Chapter 5, about 78 GB a day since |
| Payloads | Card auth about 1 KB; average API exchange 2 KB; a v2 posting is a fixed-size record | |
| Bandwidth | about 33 Gbit/s at game-day load | 2.04M × 2 KB = 4.08 GB/s |
| Latency SLA | Card auth p99 150 ms (internal budget 71 ms); ledger commit p99 38 ms, 61 ms degraded | |
| Availability target | 99.99% card auth and payments; 99.95% the rest | |
| Team | 540 | |
| Cost | ₹37 crore a month (about $4.4M) (illustrative) | |

The money is, as always, the hard part: at game-day load, 9,000 journals a second plus 4,000 accrual journals a second from the end-of-day batch, every one of which must survive the death of the region it started in. Tonight's business goal is simple to say and hard to do. Prove to a regulator, live, that Kosh can lose its main region at midnight on salary day and lose no money. Then close the books.

## 2 · The architecture before it breaks

Since Chapter 5 the ledger is `kosh-ledger-v2`. What matters tonight is the part the ledger does not own: the **end-of-day (EOD) path**, which runs interest accrual, fee sweeps and the business-date rollover at midnight.

```mermaid
flowchart LR
  chaos["Chaos experiment<br/>wave 1 at 23:50:00<br/>wave 2 at 23:59:50"]
  subgraph ci["Central India"]
    svcci["Services and ledger compute<br/>killed in wave 1"]
    lease1[("Lease store CI<br/>single node")]
    eod1["eod-scheduler VM<br/>shared-services network"]
  end
  subgraph si["South India"]
    svcsi["Services and new<br/>Raft leaders"]
    lease2[("Lease store SI")]
    eod2["eod-scheduler standby"]
    fd["FD module<br/>migrated from a partner bank"]
  end
  led["ledger-svc"]
  jw["Jio India West<br/>Raft replica"]
  chaos --> svcci
  chaos --> lease1
  eod1 --> lease1
  eod2 --> lease2
  eod1 --> led
  eod2 --> led
  eod1 --> fd
  eod2 --> fd
  fd --> led
  led --> svcsi
  svcsi --> jw
```

**The EOD hot path, as built.**

1. Two scheduler instances exist: the active one in Central India's shared-services network, and a standby in South India.
2. The active one holds a **lease** with a 30-second TTL in a single-node lease store in Central India, renewed every 10 seconds. Its leadership check is local: "is my lease's expiry time still in the future?"
3. The standby watches. If the active store is unreachable, it waits one full TTL after the last renewal it saw, then takes a lease from the South India store and becomes active.
4. At 00:00:00 the active scheduler starts `interest-accrual` for the business date. It loads 2.3M interest-bearing accounts into memory as a work list, then posts one accrual journal per account at a rate-limited 4,000 a second.
5. Savings accounts get journal ID `accrual:{business_date}:{account_id}`: **deterministic**. If the same accrual is posted twice, `ledger-svc` answers `exists` and changes nothing. This is Chapter 1's idempotency idea, five years on.
6. Fixed deposits (0.4% of interest-bearing accounts) are delegated to the **FD module**, migrated from a Kosh Core partner bank's old core. It posts through `ledger-svc` too, but with an ID of its own.

```kotlin
// eod-scheduler (as built)
fun runIfLeader(job: String, date: LocalDate) {
    if (!lease.isHeldLocally()) return               // expiry > now, by this host's clock
    val work = accounts.interestBearing(date)        // 2.3M rows into the heap
    for (acct in work) post(job, date, acct)          // no re-check after this point
}
```

```python
# fd_module/accrual.py (migrated, as built)
def accrue(fd, business_date):
    amount = daily_interest(fd, business_date)
    ledger.post_journal(journal_id=str(uuid.uuid4()),      # new ID on every run
                        debit=INTEREST_EXPENSE, credit=fd.account_id, amount_paise=amount)
```

The ledger itself has been hardened for five years. The two snippets above are where the money can still be created.

## 3 · The mistake and the war room

### The mistake

Three ordinary decisions, each defensible on its own.

**A blast-radius inventory written from memory.** The game-day plan listed every service in the service catalogue, and the catalogue listed every service that `ledger-svc`, `auth-svc` and `payments-svc` talk to. The `eod-scheduler` VM lived in the shared-services network, was built before the catalogue existed, and talked to the ledger through a peering route nobody had modelled. Wave 2 cut it off from Central India's lease store but **not** from `ledger-svc` in South India. It was isolated, not dead, which is the most dangerous state a writer can be in.

**A lease treated as a lock.** The scheduler's lease had a TTL, and the code checked it before starting. Nothing checked it again. Kleppmann's 2016 essay describes the exact failure: a lock holder pauses, for example in GC, past its lease, and then writes as if it still held it. The C5 panel had even shown the numbers: a 30-second lease and a 34-second GC pause.

**A random ID in a batch job.** The FD module came across from a partner bank's core, where it ran on one mainframe that could not run twice. Its tests ran each business date once. `uuid4()` per run was harmless there. Here, any second run creates new money.

Knight Capital's 2012 loss came from "a defective, unused function" left in its router plus an incorrect deployment, firing orders for 45 minutes ([SEC](https://www.sec.gov/newsroom/press-releases/2013-222)). RBS's 2012 outage started with an upgrade to the overnight batch that updates accounts ([FCA](https://www.fca.org.uk/news/press-releases/fca-fines-rbs-natwest-and-ulster-bank-ltd-42m-for-it-failures)). Dormant paths and batch paths are production paths. Nobody at Kosh was careless; the system allowed it.

### Live incident timeline

| Time | Event |
|---|---|
| 23:45:00 | Regulator's team seated. Padma taps the *tijori* paperweight |
| 23:50:00 | Wave 1: all ledger and service compute in Central India killed |
| 23:50:02 | Raft leaders re-elected in South India, p99 2.4 s |
| 23:50:05 | Card-auth success 99.3%; `auth-standin` advices: 3,100 |
| 23:59:50 | Wave 2: Central India shared-services network cut; the CI lease store goes with it. The old scheduler's last renewal succeeded a moment earlier, so its lease is valid until 00:00:20 |
| 23:59:58 | Old `eod-scheduler`: lease check OK. It starts loading 2.3M accounts and enters a 22.4 s full GC pause |
| 00:00:20 | New `eod-scheduler` in South India takes a lease after one TTL of silence; EOD starts |
| 00:00:21 | Old scheduler resumes mid-function, past its only check; EOD starts again |
| 00:02:00 | Ledger `exists` responses spike, heading for 2.29M. Nobody notices, because `exists` is success |
| 00:14:00 | Alert: `journal exists-ratio 48% (baseline 0.3%)`, low priority |
| 00:21:00 | The regulator's lead looks up from her screen: "Is that expected?" Arvind: "No." |
| 00:29:00 | Vimala: "Twenty years of end-of-day batch, and it still finds a way to run twice." |
| 00:38:00 | `recon-svc`: FD interest accrued twice for 9,200 accounts, ₹17.6 lakh |
| 00:40:00 | Reversal journals posted through `900003 H-SUSPENSE`, maker-checker signed |
| 00:52:00 | Padma, to the regulator's team: "You've seen us fail. Now watch us fix it permanently." |

### The war room

```plaintext
#gameday-y5m1  (created 23:30 by mallika.d)

mallika.d   23:50  Wave 1 injected. Timer running.
mallika.d   23:50  Leaders: 64/64 shards elected in South India, p99 2.4 s. Commit p99 58 ms.
ketan.s     23:50  Fraud fine. Rules fallback not needed. Boring. I like boring.
mallika.d   23:50  Card auth 99.3%. Stand-in advices 3,100 and draining at the replay cap.
jaya.p      23:51  Client ack log vs ledger: 0 missing. Zero. I'm going to say it again. Zero.
padma.c     23:51  (to the inspectors) That number is the one we promised you.
mallika.d   23:59  Wave 2 injected. CI shared services cut. EOD should start from SI at
                   rollover.
mallika.d   00:00  SI scheduler active 00:00:20, interest-accrual started, 4,000/s.

[PagerDuty] TRIGGERED  KOSH-ALRT-7731  P4 (ticket only)
service : ledger-svc
alert   : journal exists-ratio 48% over 15 min (baseline 0.3%)
first   : 00:14:02 IST    routed to: ledger-oncall queue

subhash.m   00:16  The P4 ticket. exists-ratio 48%. Is the ledger replaying something
                   after the failover?
vimala.r    00:17  Pull five of the exists responses. Whose journal IDs?
subhash.m   00:19  accrual:Y5-M1-01:5512… ×5. All interest-accrual. Two callers. One from SI
                   scheduler, one from… a host in CI shared services?
mallika.d   00:20  The CI shared-services network is cut. Nothing there should be writing.
mallika.d   00:20  It's writing.
inspector   00:21  (role-only, regulator's lead, reading over Arvind's shoulder)
                   Is that expected?
arvind.k    00:21  No.
mallika.d   00:22  Abort condition not hit (auth 99.3%). Keeping the experiment running,
                   opening an incident inside it. Clock's running. KNOW: two EOD runs.
                   THINK: savings accruals are deterministic, so exists is harmless.
                   DO: find anything that is NOT deterministic.
vimala.r    00:24  The FD module. It came from a partner core. Subhash, read its ID code.
subhash.m   00:26  uuid4(). Per run.
vimala.r    00:29  Twenty years of end-of-day batch, and it still finds a way to run twice.
jaya.p      00:38  recon-svc confirms. FD interest accrued twice: 9,200 accounts,
                   ₹17,57,200. Reversal file ready.
mallika.d   00:39  Old scheduler killed at the hypervisor. FD jobs frozen.
vimala.r    00:40  Reversals posted via 900003 H-SUSPENSE. Padma and I signed.
padma.c     00:52  (to the inspectors) You've seen us fail. Now watch us fix it permanently.
```

## 4 · Live debugging

The inspectors ask to watch the debugging too. Vimala says yes before anyone can say no.

### Step 1 · Read the exists-ratio panel

```plaintext
journal outcomes, batch-writer class, 23:59 → 00:14
created        2,479,200   (first run 2,300,000 + FD duplicates 9,200 + fee sweeps 170,000)
exists         2,290,800   (second run, deterministic IDs)
ratio exists   48.0%       baseline 0.3%  (client retries)
```

`exists` is a success code. It tells a client "this already happened; here is the original result". On a normal night 0.3% of batch journals get it, from retries. Tonight half do.

### Step 2 · Look at the job-run table

```sql
SELECT job_name, business_date, host, started_at, journals_posted
  FROM job_run
 WHERE job_name = 'interest-accrual' AND business_date = current_date - 1
 ORDER BY started_at;

    job_name      | business_date |       host        | started_at   | journals_posted
------------------+---------------+-------------------+--------------+----------------
 interest-accrual | Y5-M1-01      | eod-sched-si-02   | 00:00:20.104 |        2300000
 interest-accrual | Y5-M1-01      | eod-sched-ci-01   | 00:00:21.388 |        2300000
```

Two runs for one business date, from two hosts, 1.3 seconds apart. The second started after the first, so for every savings account the second run's journal arrived about a second after the first run's journal with the same ID: `exists`.

### Step 3 · Read the lease-store logs

```plaintext
lease-ci (Central India, single node)        lease-si (South India)
23:59:40.002  renew  holder=eod-sched-ci-01   …
23:59:50.001  renew  holder=eod-sched-ci-01   …
              expires 00:00:20.001
23:59:50.3    -- store unreachable (wave 2) --
                                             00:00:20.102  grant holder=eod-sched-si-02
                                                           reason=ci-silent-for-ttl
```

The old lease was never revoked. It simply expired, at 00:00:20, by the store's clock. The South India scheduler correctly waited one full TTL before taking over. Both stores behaved exactly as designed. Neither could stop a holder that no longer looked at it.

### Step 4 · Read the old host's GC log

```plaintext
eod-sched-ci-01  gc.log
[23:59:58.611][info][gc] Pause Full (Allocation Failure) 11980M->3122M(12288M) 22412.7ms
[00:00:21.024][info][gc] GC(4417) end
```

A 22.4-second full pause, triggered by loading 2.3M accounts into a 12 GB heap right after the leadership check. When the thread resumed it was already past `isHeldLocally()`, holding a lease that had expired 1 second earlier and been granted to someone else 0.9 seconds earlier. Kleppmann's scenario, line for line.

> **Wait, why this?** *"The lease had a TTL. It expired on time. Why wasn't that enough?"* — Subhash
>
> **Reasoning and trade-offs:** A TTL protects the **lock service**: it guarantees the lease will eventually be free for someone else. It does nothing for the **storage** the holder writes to. A paused process cannot know it was paused; from its own point of view, it checked the lease a moment ago and is still inside the window. No amount of checking on the holder's side closes that gap, because the pause can land between any check and any write. The only party that sees both writers is the resource being written, so the resource must reject the stale one, using a number that only goes up: a fencing token. The cost is that every write path must carry the token and every resource must check it.
>
> *When the alternative wins:* a TTL alone is enough when the work is idempotent anyway (deterministic IDs, so a second run is harmless) or when a duplicate is cheap, such as rebuilding a cache. That is why 99.6% of tonight's second run did no harm.

### Red herring: "the ledger replayed journals during the failover"

At 00:16 Subhash's first theory is reasonable: Raft leaders changed at 23:50, so perhaps the new leaders, or the stand-in replayer, re-applied a log segment and every replay came back `exists`. Vimala asks for proof either way. Every `exists` response carries the original journal's ID and commit time; each of the 2.29M pointed to a journal committed by the **South India scheduler's** run, seconds earlier, not to anything from before 23:50. The stand-in replayer's journals use `auth_id` keys and appear in a different client class. The ledger was right every time. Ruled out by 00:19.

### Step 5 · Read the FD module's ID code

```bash
$ git grep -n "uuid" fd_module/ | head -3
fd_module/accrual.py:14:    ledger.post_journal(journal_id=str(uuid.uuid4()),
fd_module/maturity.py:22:    ledger.post_journal(journal_id=str(uuid.uuid4()),
fd_module/penalty.py:9:     ledger.post_journal(journal_id=str(uuid.uuid4()),
```

Three call sites, all random. The accrual one fired tonight. Maturity and penalty would fail the same way on a day they ran twice.

### The root cause

An end-of-day scheduler that was **not in the experiment's inventory** lost its lease store in wave 2, passed its only leadership check, paused for 22.4 seconds in garbage collection, and resumed after a correct successor had started. Nothing downstream checked whether a writer was current. Deterministic journal IDs absorbed 99.6% of the duplicate run. The FD module's random IDs did not.

Here is the race, as the post-mortem drew it:

```mermaid
sequenceDiagram
  participant A as eod-scheduler CI
  participant S1 as Lease store CI
  participant B as eod-scheduler SI
  participant LS as ledger-svc
  A->>S1: renew at 23:59:50, valid until 00:00:20
  Note over S1: wave 2 cuts the store at 23:59:50
  A->>A: 23:59:58 check passes, I am leader
  A->>A: full GC pause, 22.4 s
  B->>B: 00:00:20 one TTL of silence, take lease
  B->>LS: run 1, accrual journals
  A->>LS: 00:00:21 resumes, run 2, no re-check
  LS-->>A: exists for 2.29M deterministic IDs
  LS-->>A: created for 9,200 FD journals with random IDs
```

| What the second run posted | Journals | Effect |
|---|---|---|
| Savings accruals, ID `accrual:{date}:{account}` | 2,290,800 (99.6%) | `exists`: no money moved |
| Fixed-deposit accruals, ID `uuid4()` | 9,200 (0.4%) | Double interest: ₹17,57,200 (average ₹191 a day) |
| **Total second run** | **2,300,000** | **₹17.6 lakh credited twice** |

And what held: ledger RPO 0 (no acknowledged journal missing from the client log), elections p99 2.4 s, card auth 99.3%. `recon-svc` found the anomaly 38 minutes after it happened; the alert that could have found it in two minutes was a ticket, not a page.

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 00:39 | Old scheduler killed at the hypervisor, not via its own API | The VM's disk is kept for forensics; nobody may restart it |
| 00:40 | 9,200 duplicate accruals reversed through `900003 H-SUSPENSE`, signed maker-checker by Padma and Vimala | Customers who opened the app between 00:21 and 00:40 saw interest twice, then once; support script needed |
| 00:45 | All FD jobs frozen: accrual, maturity, penalty | 1,140 FD maturities due that morning are paid by hand, 3 hours late |
| 01:10 | The scheduler VM and its peering route added to the chaos inventory | The inventory is still a list a human maintains, until Phase B |
| 01:30 | `exists-ratio` per client class promoted from ticket to page (above 5% for 5 minutes) | Some false pages during big client retry storms; thresholds tuned over two weeks |
| Day 2 | FD module hotfix: `journal_id = f"fd-accrual:{business_date}:{account_id}"` | Maturity and penalty still random until the strangler work lands |

### Phase B · The permanent fix

The design goals fit on one line of the glass: **every writer carries a fence, and every operation carries a deterministic ID.**

**1. Leases from a consensus store, with a monotonic token.** The two single-node lease stores are replaced by one consensus-backed store, a majority across the three Indian regions, like etcd's quorum model. Every lease grant returns a **fencing token**: a number that increases on every grant and never repeats. The scheduler stamps every batch journal with `(job_name, token)`.

**2. The ledger checks the fence, in the same transaction as the money.**

```sql
CREATE TABLE job_fence (job_name text PRIMARY KEY, max_token bigint NOT NULL);
-- in PostJournal, for batch writers, inside the journal's transaction:
UPDATE job_fence SET max_token = $2 WHERE job_name = $1 AND max_token <= $2;
-- 0 rows updated → reject the whole journal: stale writer
```

In `kosh-ledger-v2` the same rule runs in the shard's apply step. A writer with token 42 moves the fence to 42; anything stamped 41 arriving later is rejected with `fence token 41 < 42`, and nothing it carried is posted. Journals the old holder posted *before* the new one started were legitimate at the time, and the new run's deterministic IDs answer `exists` for them.

```go
// ledger-svc · batch writer path
if j.Writer.Kind == Batch {
    ok, err := fence.Advance(ctx, tx, j.Writer.Job, j.Writer.Token)  // the UPDATE above
    if err != nil { return err }
    if !ok { return ErrStaleWriter{Job: j.Writer.Job, Token: j.Writer.Token} }
}
```

> **Wait, why this?** *"Why put the fence in the ledger? Couldn't we just make the scheduler smarter: re-check the lease before every write, or kill itself after a long pause?"* — Arvind
>
> **Reasoning and trade-offs:** A smarter scheduler narrows the window but can never close it. Re-check before every write, and a pause can land between the re-check and the write. Self-terminate after a long pause, and the process must first notice it paused, which it can only do after it wakes, possibly mid-write. Clock-based tricks depend on clocks that pauses and VM migrations also disturb. The ledger is the only component that sees both writers, and it already runs a transaction for every journal, so checking one row in that transaction is cheap and exact. This is Kleppmann's argument: the storage must reject the stale token. The cost: every batch writer must be changed to carry a token, and the fence table becomes something you must back up and migrate with the ledger.
>
> *When the alternative wins:* scheduler-side checks are still worth having as a first, cheap filter that stops most stale runs before they start. They just can't be the last line.

**3. No random IDs for business operations.** A lint rule in CI fails any build where code that calls `PostJournal` generates an ID from `uuid4()`, a timestamp or a sequence. Every ID is derived from **(operation, business date, entity)**: `accrual:{date}:{account}`, `fd-maturity:{date}:{deposit}`, `fee-sweep:{date}:{merchant}`, and Chapter 3's `salary:{employer}:{run}:{batch}`. Client-facing operations keep Chapter 1's rule: the client creates the key before the first attempt and keeps it.

**4. Strangle the FD module.** Ketan wanted it deleted. Vimala proposes the strangler pattern instead: put the FD module behind the ledger API and an anti-corruption layer that derives IDs, then move its functions out one by one ([strangler and anti-corruption layer](#dp-strangler-acl)). Accrual moves in week 1, maturity in week 3, penalty in week 5.

**5. A chaos inventory generated, not remembered.** The blast-radius inventory is now built from the service catalogue **plus** 30 days of network flow logs: anything that talked to `ledger-svc`, `auth-svc` or `payments-svc` is in scope, catalogued or not. The first run finds the scheduler VM and two more forgotten hosts.

**6. Alert on ratios, not just errors.** `exists`-ratio, hold-expiry ratio, stand-in replay lag and fence rejections become paging signals per client class, beside the usual burn-rate alerts. A success code at fifty times its baseline is a symptom.

### The architecture after the fix

```mermaid
flowchart LR
  cs[("Consensus lease store<br/>majority across 3 regions")]
  a["eod-scheduler A<br/>token 41, paused"]
  b["eod-scheduler B<br/>token 42"]
  fd["FD functions behind ledger API<br/>deterministic IDs"]
  led["ledger-svc PostJournal<br/>batch writers carry job and token"]
  fence[("job_fence<br/>interest-accrual max 42")]
  v2[("kosh-ledger-v2")]
  recon["recon-svc and ratio alerts"]
  cs -- "grant 41" --> a
  cs -- "grant 42" --> b
  b --> led
  b --> fd
  fd --> led
  a -- "rejected, 41 below 42" --> led
  led --> fence
  led --> v2
  v2 --> recon
```

**Rehearsal result.** The repeat game day, two weeks later, same waves, same inspectors, with the scheduler VM deliberately left isolated and its GC pause induced on purpose: **0 duplicate accruals**; exactly 1 stale write rejected, logged as `fence token 41 < 42`; card-auth success 99.4%; zero lost commits. The regulator's team signs off that night.

### The master blueprint: Kosh's final architecture

Five years, six chapters, one system. Subhash draws it in three pieces, because no single diagram should hold more than about fourteen boxes.

**Diagram 1 · Edge, gateway and services.**

```mermaid
flowchart LR
  users["Apps, merchants,<br/>Kosh Core banks, partners"] --> edge["CDN, WAF, bot rules,<br/>global traffic manager"]
  net["Card networks"] --> edge
  edge --> gw["api-gateway<br/>auth, rate limits, idempotency keys"]
  gw --> shed["shed<br/>criticality classes"]
  shed --> auth["auth-svc"]
  shed --> pay["payments-svc<br/>saga-orchestrator"]
  shed --> core["Kosh Core<br/>partner-bank APIs, mTLS"]
  auth --> standin["auth-standin<br/>allowances, advice log"]
  auth --> fraud["fraud-svc<br/>40 ms, rules fallback"]
  pay --> fraud
  pay --> fx["fx-svc"]
  pay --> adapters["partner-ae, partner-sg"]
  auth --> led["ledger-svc<br/>the only writer, job_fence"]
  pay --> led
  core --> led
```

**Diagram 2 · Data and async.**

```mermaid
flowchart LR
  led["ledger-svc"] --> v2[("kosh-ledger-v2<br/>64 Raft shards, 2+2+1, RPO 0")]
  pay["payments-svc"] --> pg[("Per-cell PostgreSQL<br/>profiles, KYC, saga state")]
  v2 --> ob["Outbox relay for the ledger,<br/>Debezium for PostgreSQL"]
  pg --> ob
  ob --> kafka["Kafka per cell<br/>ledger.journal.v1, 256 partitions"]
  kafka --> flink["Flink fraud-features"]
  flink --> redis[("Redis: sessions, limits,<br/>features, never balances")]
  kafka --> recon["recon-svc<br/>three-way, every 15 min"]
  kafka --> notify["notify-svc, statement-svc"]
  kafka --> dlq["Inbox tables and DLQs"]
  standin["auth-standin advices<br/>rate-limited replay"] --> led
  eod["eod-scheduler<br/>fenced"] --> led
  v2 --> archive[("Immutable archive<br/>beyond 13 months")]
```

**Diagram 3 · Regions and cells.**

```mermaid
flowchart TB
  gtm["Global traffic manager<br/>health and geography"]
  subgraph cin["cell-in, Indian payment data stays in India"]
    ci["Central India<br/>2 replicas, preferred leaders"]
    si["South India<br/>2 replicas"]
    jw["Jio India West<br/>1 replica"]
  end
  subgraph cae["cell-ae"]
    ae["Three failure domains<br/>same shape"]
  end
  subgraph csg["cell-sg"]
    sg["Three failure domains<br/>same shape"]
  end
  saga["Cross-border saga<br/>the only path between cells"]
  gd["Quarterly region-kill<br/>game days"]
  gtm --> ci
  gtm --> ae
  gtm --> sg
  ci -- "quorum, 3 of 5" --> si
  ci --> jw
  ci --> saga
  saga --> ae
  saga --> sg
  gd -.-> ci
```

| Group | Components |
|---|---|
| **Edge** | CDN for the app shell, static assets and config feed; WAF and bot rules; global traffic manager steering by health and geography; TLS termination; per-client rate limits with `Retry-After` |
| **Gateway** | `api-gateway` with auth; the `shed` admission controller with criticality classes; idempotency-key enforcement on every money endpoint, `409` in flight and `422` on mismatch; partner gateways with mTLS |
| **Services** | `auth-svc`, `auth-standin`, `payments-svc` (payout state machine, `saga-orchestrator`, `partner-ae`/`partner-sg`), `fx-svc`, `fraud-svc` (40 ms, rules fallback), `ledger-svc` (the only writer: `PostJournal`, `Hold`, `PostHold`, `VoidHold`, `job_fence`), `notify-svc`, `statement-svc`, `recon-svc`, fenced `eod-scheduler`, Kosh Core partner-bank APIs |
| **Data** | `kosh-ledger-v2` (64 Raft shards, 5 replicas 2+2+1, RPO 0, batching, native holds); per-cell PostgreSQL with quorum sync for profiles, KYC and saga state; `joint_pool`, `house_balance_rollup`, `job_fence`; Redis for sessions, rate limits and features, **never balances**; an immutable archive beyond 13 months |
| **Async** | Transactional outbox to Kafka per cell (`ledger.journal.v1`, 256 partitions keyed by `account_id`, idempotent producer); inbox tables; Flink `fraud-features`; DLQs; rate-limited stand-in advice replay |
| **Observability** | SLOs per criticality class; burn-rate alerts; recon unmatched value and count as a first-class SLI; ratio alerts (exists, hold expiry, replay lag, fence rejections); trace IDs carrying `journal_id` and `saga_id`; write-once audit export |
| **Multi-region** | Cells `cell-in`, `cell-ae`, `cell-sg` with residency; three failure domains per cell; Raft leaders prefer the primary region; quarterly region-kill game days; no asynchronous promotion path for money; fencing epochs and tokens everywhere |

### The design principles

| # | Principle | Learned in |
|---|---|---|
| 1 | **Money is never created or destroyed by your code.** Balanced journals, enforced by the database at commit | Ch 1 |
| 2 | **Every money operation has a deterministic identity.** Idempotency keys from the client; derived IDs for batch work | Ch 1, Ch 6 |
| 3 | **Invariants live where the data lives.** CHECK constraints and pool rows, not "the API already checked" | Ch 2, Ch 4 |
| 4 | **Decide money only on authoritative data.** Replicas and caches are for display, with an "as of" time | Ch 2 |
| 5 | **Hold, then post.** Two-phase for anything slow or external | Ch 2, Ch 5 |
| 6 | **Contention isn't capacity.** Find the hot row before buying hardware; append-only for balances nobody checks | Ch 3 |
| 7 | **Name the anomaly your isolation level allows.** Materialise conflicts or use SERIALIZABLE | Ch 4 |
| 8 | **Partners retry. Be idempotent on their business reference** | Ch 4 |
| 9 | **Unknown outcome means ask, never resend.** Sagas with pivots and idempotent compensations | Ch 4 |
| 10 | **RPO is chosen by failure domain.** RPO 0 costs one cross-region round trip; pay it for money | Ch 5 |
| 11 | **Degrade on purpose.** Criticality classes, bounded stand-in, snapshot reads | Ch 5 |
| 12 | **Every writer carries a fence.** Leases expire; tokens don't lie | Ch 6 |

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why run chaos in front of a regulator at all?

*Asked by Padma, half rhetorically, at the offsite.*

**Reasoning and trade-offs:** Because trust comes from **observed** recovery, not from slides. A diagram of 2+2+1 replication proves nothing; an acknowledgement log with zero missing journals, produced live while a region is dead, proves a lot. And the honest failure helped: the inspectors saw a real defect found by Kosh's own signals, admitted in one word ("No"), contained in 20 minutes and fixed permanently in two weeks. The cost is real: you fail in public, on the record. *When the alternative wins:* a private drill first wins when you have never run one, when abort conditions are untested, or when the blast radius is not yet mapped. Kosh had run eleven private game days before this one.

### Q2. Why not just delete the FD module and rewrite it?

*Asked by Ketan.*

**Reasoning and trade-offs:** The FD module encodes years of a partner bank's product rules: day-count conventions, premature-withdrawal penalties, special rates for senior citizens. A rewrite has to rediscover all of them, under a regulator's eye, while 9,200-plus deposits keep accruing daily. The strangler pattern moves one function at a time behind the ledger API, with deterministic IDs and a diff against the old output, so each step is small and reversible. *When the alternative wins:* a rewrite wins when the module is small, fully understood and well tested, or when its rules are about to change anyway.

### Q3. Why wasn't `exists` an alert before tonight?

*Asked by Mallika.*

**Reasoning and trade-offs:** Because at the API, `exists` is a success. Clients that retry get the original answer, which is the whole point of idempotency, and paging on it would have paged on every healthy retry. But a success code fifty times above its baseline is a symptom: something is sending the same work twice. The fix is to alert on **ratios per client class** with a baseline, not on error codes alone. *When the alternative wins:* alerting on errors only is fine for clients with no retries and no batch work, which describes almost nothing in a bank.

### Q4. Would event sourcing have saved us?

*Asked by Subhash, who has wanted to ask since Chapter 1.*

**Reasoning and trade-offs:** No. It is the same problem with different nouns. In an event-sourced ledger, the paused scheduler would have appended "interest accrued" events instead of journals, and a random event ID would have doubled interest just the same. The writer still needs a fence, and the event still needs a deterministic ID. Event sourcing changes how you store and replay history ([event-sourced versus relational ledgers](#fin-ledger/h-event-sourced-vs-relational-acid-ledgers)); it does not change who is allowed to write. *When the alternative wins:* event sourcing wins when the history of a workflow is itself the product, not when the question is whether a stale writer can append.

## 7 · The cliffhanger

**Days 3 and 4. A resort in Lonavala, monsoon-green, mist on the ghats. The blameless post-mortem offsite.**

The post-mortem takes the first morning. Nobody is blamed. The engineer who built the scheduler in Year 2 presents the timeline himself, and the room thanks him for the GC log. Mallika retires the last name from her wall of mystery alerts: `EOD_ROLLOVER_JITTER` turns out to have been the scheduler's lease renewals jittering for three years. The wall is empty. Someone frames it.

On the second afternoon, Subhash presents the blueprint. Five years ago he asked "but why?" about two UPDATEs. Today he answers the questions: why 2+2+1, why `joint_pool`, why the fence lives in the ledger. When Ketan asks whether the FD duplicates could have been fraud, Subhash says, "Every anomaly is fraud until proven boring. This one was boring." Ketan laughs louder than anyone.

Jaya puts one query on the screen. It asks, for any account, *whose money is it and where is it right now*: posted balance, holds, pending sagas, last recon match. It answers in 1.8 seconds. Padma reads it twice, then puts down the *tijori* paperweight, which she has been holding all afternoon.

Then she asks Subhash for a copy of the Why Book. All 300 pages.

Arvind stands, walks to the steel jar on the side table, and drops in a ₹100 note. "Postgres can do that," he says, "*if we tell it the rule*." The room waits. "That one's for every time I didn't say the second half." Jaya counts the jar for the record: enough for the offsite's dinner.

On the way out, someone points at the client wall in the lobby slides: Tvara Exchange's settlement accounts, on Kosh Core since Chapter 4, sailed through the game day without a single exception. Every season's systems, it turns out, end up leaning on someone else's ledger.

**Looking back across five seasons.**

| Season | Company | The system | The wound | The lesson that carried forward |
|---|---|---|---|---|
| 1 | **Haat** | Flash-sale commerce: catalogue, cart, inventory, payments | 263 orders for 200 pairs: a lost update under READ COMMITTED, then hot SKUs, retry storms and a regional split-brain over stock | One source of truth per invariant; guarded writes; escrow with fences |
| 2 | **Chitra** | Creator video: transcoding, adaptive bitrate, CDN, live chat | Cache keys that defeated the CDN, jobs that ran twice, hot partitions and a GC pause that triggered a reconnect storm | Make repeats harmless; put state where the load is; plan for the pause |
| 3 | **Sangam** | Social network: feeds, fan-out, graph, notifications | The celebrity hot key, fan-out that ate the shared pool, and eventual consistency on a block that mattered | Choose consistency per feature; isolate the hot key; protect the shared pool |
| 4 | **Tvara Exchange** | Trading venue: matching engine, order book, market data | A double fill, slow consumers, GC tails and a failover with two live matchers | One writer per symbol, a sequenced log, and epochs that fence the old leader |
| 5 | **Kosh** | Core banking and global payments ledger | Money from nowhere, stale replicas, hot rows, write skew, lost seconds and a scheduler that ran twice | Every writer carries a fence; every operation carries a deterministic ID |

Read the last column top to bottom and the same few ideas keep returning in different clothes: **one writer, or a fence**; **a deterministic identity for every operation**; **name the failure domain**; **contention is not capacity**; **degrade on purpose**. The systems change. The physics doesn't.

Late that night, Mallika's laptop, still logged into the series dashboard nobody remembers building, shows one new line:

```plaintext
Scale Chronicles · bonus seasons: ride-hailing · multiplayer gaming · global chat
status: drafting   first incident: already scheduled
```

Somewhere, a city is about to request a million rides at once, a game is about to put ten thousand players in one room, and a chat app is about to discover that "delivered" and "read" are two very different promises.

**→ [Back to the series map](#sc-story)**

## The maths, step by step

**1. Game-day load.**
- Total: 3.4M × 0.6 = **2.04M** RPS.
- Money journals: 15,000 × 0.6 = **9,000** a second. Non-money writes: 45,000 × 0.6 = **27,000**. Writes: 36,000.
- Reads: 2.04M − 36,000 = **2.004M**. Read:write: 2.004M ÷ 36,000 = 55.7, so **56:1**.
- Bandwidth: 2.04M × 2 KB = 4.08 GB/s × 8 = **32.6 Gbit/s**, about 33.

**2. The end-of-day run.**
- 2.3M accruals ÷ 4,000 a second = **575 s**, about 9.6 minutes per run.
- Two runs started 1.3 s apart, so for about 9.6 minutes each savings accrual arrived twice, about a second apart.

**3. The duplicates.**
- Fixed deposits: 2.3M × 0.4% = **9,200**. Deterministic: 2.3M − 9,200 = **2,290,800** (99.6%).
- Value: 9,200 × ₹191 = **₹17,57,200**, about ₹17.6 lakh.

**4. The exists ratio.**
- Created in the window: 2,300,000 (first run) + 9,200 (FD duplicates) + 170,000 (fee sweeps) = 2,479,200.
- Exists: 2,290,800. Total: 2,479,200 + 2,290,800 = 4,770,000.
- Ratio: 2,290,800 ÷ 4,770,000 = **48.0%**, against a 0.3% baseline: **160×**.

**5. The lease race.**
- Last renewal 23:59:50.0 + TTL 30 s = expiry **00:00:20.0**.
- Check at 23:59:58.6, then a 22.4 s pause: resumes at **00:00:21.0**, about 1 s after expiry and 0.9 s after the new grant.
- Checked 21.4 s before expiry, a 22.4 s pause was just enough. Checked 2 s before expiry (as in mini-challenge 2), the stale holder would believe in its lease for about 20 s after it really ended.

**6. Little's law for the ledger.**
- Normal: 15,000 journals/s × 0.038 s = **570** in flight at p99.
- Degraded: 15,000 × 0.061 = **915**.
- Tonight: (9,000 + 4,000) × 0.058 = **754**.
- During the 2.4 s election, 9,000 × 2.4 = **21,600** journals waited and were retried with the same keys. None were lost.

**7. Storage.** 92 TB − 85 TB = 7 TB in about 90 days = **78 GB a day**.

**8. Cost per account across the season (illustrative).**

| Ch | Cost a month | Accounts | ₹ per account |
|---|---|---|---|
| 1 | ₹42,000 | 3,200 | 13.13 |
| 2 | ₹6.8 lakh | 212,000 | 3.21 |
| 3 | ₹48 lakh | 1.14M | 4.21 |
| 4 | ₹4.2 crore | 11.6M | 3.62 |
| 5 | ₹36 crore | 112M | 3.21 |
| 6 | ₹37 crore | 118M | 3.14 |

**9. The whole climb.** Accounts: 118M ÷ 3,200 = **36,875×**. Money journals at peak: 15,000 ÷ 0.15 = **100,000×**. The hard part grew faster than the user base, as it always does when a product succeeds.

## In plain English

Picture an old temple with one great bell and a rope in a dark courtyard. Only one ringer is allowed at a time, and the rule is "whoever holds the rope rings at midnight". One ringer takes the rope, checks it is his turn, and then dozes off standing up. The priest, seeing nobody ringing, hands the rope to a second ringer, who rings midnight. Then the first one wakes, still sure it is his turn, and rings midnight again. The fix is not to make ringers stay awake. It is to have the priest hand out **numbered tokens**, and to make the bell answer only the highest number it has seen. A ringer holding token 41 can pull all night; the bell already heard 42. That bell is the ledger, and the numbered token is the fencing token.

Where the analogy breaks: a bell cannot check tokens, but a ledger can, and it can do it in the same transaction that moves the money, which is the whole trick. And in Kosh's case, most of the second ringing was silent anyway, because the deterministic IDs meant the bell knew it had already rung for those accounts.

## Edge cases and exceptions

- **Writers that bypass `ledger-svc`.** The fence protects only writes that go through the ledger. A stale scheduler that sends SMSs or calls a partner directly can still act twice; those side effects must come from the outbox after a fenced commit, or be idempotent on deterministic IDs.
- **Fence state is data.** `job_fence` must be backed up, replicated and migrated with the ledger. Restore an old copy and you could accept a token the system had already retired.
- **The token source must be monotonic for real.** A lease store that resets its counter after a rebuild breaks the guarantee. Derive tokens from the consensus store's own ever-increasing revision.
- **Deterministic IDs need stable inputs.** "Business date" must be defined in one time zone; Chapter 5's migration already found a value-date time zone bug.
- **Generated inventories still miss silent hosts.** Flow logs only see machines that talked recently; a quarterly job that has not run for 90 days is invisible.
- **Ratio alerts drift.** Baselines move as clients change retry behaviour; review thresholds each quarter or they become a new wall of mystery alerts.
- **Reversals are visible.** Customers who saw interest twice then once will ask why. The reversal must carry a readable narration, not just a journal ID.

## How to use this in an interview

This is the capstone: "design a core-banking ledger" at senior or principal level. Here is the 45-minute shape that the whole season builds.

| Minutes | Step |
|---|---|
| 0–5 | Clarify: accounts, money writes a second (separate from reads), RPO and RTO, residency, products (transfers, cards, payroll, cross-border). State the hard part: a small, durable, correct write stream |
| 5–10 | Numbers: reads versus journals versus postings a second; peak-to-average ratio; storage a year; commit latency budget from region round-trip times |
| 10–18 | Core model: accounts, journals, postings, a balance projection with a floor CHECK, holds; idempotency on `(client, key)`; a deadlock-free lock order |
| 18–25 | Hot spots: house accounts append-only, batch journals, joint pools; isolation anomalies and their fixes |
| 25–32 | Scale-out: shard by account (co-locate joint members); cross-shard holds; outbox to Kafka; read models; fraud features on a stream |
| 32–40 | Durability and regions: consensus 2+2+1, RPO 0, failover behaviour, cells for residency, stand-in for cards, load shedding |
| 40–45 | Operations: intraday recon, fencing for batch jobs, shadow-ledger migration, game days. Close with the trade-offs you would revisit |

**Things to say:**
1. "The hard part is never the reads. It's 15,000 correct, durable journals a second."
2. "Every money operation has a deterministic ID: client keys for requests, derived IDs for batch work."
3. "A lease is not a lock. The ledger checks a fencing token in the same transaction as the journal."
4. "RPO is a choice of failure domain, and RPO 0 across regions costs one round trip."
5. "I'd prove it with a game day: a steady-state hypothesis, abort conditions and an acknowledgement log."

| Red flag | Strong answer |
|---|---|
| "We use a Redis lock with a TTL for the batch job." | "A TTL protects the lock, not the data. I'd take a lease from a consensus store and have the ledger reject stale fencing tokens." |
| "Batch jobs are internal, so they don't need idempotency." | "Batch jobs run twice more often than APIs do: failovers, retries, pauses. Every batch journal gets an ID from operation, date and entity." |
| "Chaos engineering in production is reckless." | "Untested failover is reckless. I'd start with private drills, define abort conditions and blast radius, then run region-kill game days quarterly." |

**Bar-raiser follow-up.** *"Your fence is per job name. What happens when you split interest accrual across 64 parallel workers, one per shard, each with its own lease?"*

**Answer.** Fence per **(job, partition)**, not per job: `job_fence(job_name, shard, max_token)`, with one lease and one token per shard worker. A single job-wide token would let worker 7's fresh token reject worker 3's legitimate writes. Each shard's batch journals carry `(job, shard, token)`, and the check runs on that shard only, so it stays local and cheap. The deterministic IDs still protect against a worker re-running its own shard, and a coordinator records which shards have completed for the business date, so the rollover waits for all 64.

## Mini-challenges

> **Mini-challenge:** Kosh accrues interest on 2.3M accounts each night. After a duplicate run, 0.4% of them, the ones using random IDs, were credited twice, at an average of ₹191 each. How many accounts and how much money? If the FD share had grown to 2% of accounts by next year and nothing was fixed, what would the same incident cost? And how much did the deterministic part protect?

<details><summary>Answer</summary>

Accounts: 2.3M × 0.4% = 9,200. Money: 9,200 × ₹191 = ₹17,57,200, about ₹17.6 lakh. At 2%: 2.3M × 0.02 = 46,000 accounts × ₹191 = ₹87,86,000, about ₹87.9 lakh, five times worse, from the same bug. The deterministic part: 2.3M − 9,200 = 2,290,800 accruals that came back `exists`. Had those been random too, the whole run would have doubled: 2.3M accruals of interest, and the size of that mistake depends on the average accrual, which for savings accounts is far smaller than ₹191 but across far more accounts. The point is that deterministic IDs turned a disaster into a ratio alert, and the fence turns even the ratio alert into a single rejected write.

</details>

> **Mini-challenge:** A scheduler's lease has a 30-second TTL. It checks the lease when 2 seconds remain, then a 22-second GC pause hits. For how long, after the lease really expired, does the scheduler still believe it holds it? If it then posts batch journals at 4,000 a second for that whole window, how many stale writes could reach the ledger, and how many get through with a fence?

<details><summary>Answer</summary>

The check happens at T − 2 s, where T is expiry. The pause lasts 22 s, so the scheduler resumes at T + 20 s. From its own point of view no time has passed: it checked a moment ago and saw 2 seconds left, so it believes it holds the lease and starts writing. The overlap, measured from real expiry, is about 20 seconds, and in fact the scheduler will happily continue until its next check, which might be never. At 4,000 journals a second, 20 seconds is 80,000 stale writes. With a fence, the first batch journal stamped with the old token reaches `ledger-svc` after the new holder has advanced `job_fence`, fails the `max_token <= $2` check, and is rejected: zero stale writes get through.

</details>

> **Mini-challenge:** Use Little's law on the ledger. At 15,000 journals a second and a commit p99 of 38 ms, how many journals are in flight? In degraded mode, after losing a region, commit p99 is 61 ms: how many then? If each in-flight journal holds about 6 KB of buffers across the leader and followers, what is the memory difference?

<details><summary>Answer</summary>

Little's law: L = λ × W. Normal: 15,000 × 0.038 = 570 journals in flight. Degraded: 15,000 × 0.061 = 915. The difference is 345 more journals in flight at the same arrival rate, purely because each waits longer for its remote acknowledgement. Memory: 570 × 6 KB = 3,420 KB, about 3.4 MB; 915 × 6 KB = 5,490 KB, about 5.5 MB. So about 2 MB more across the cluster, which is trivial. The real cost of degraded mode is not memory but latency headroom: the card-auth budget goes from 71 ms to 102 ms at p99. Little's law is still worth running, because the same arithmetic tells you how many connections, queue slots and retries a slower commit will tie up.

</details>

## Check your understanding

1. **What is a fencing token, and which component must check it?**

<details><summary>Answer</summary>

A number that increases every time a lease or lock is granted and never repeats. The writer stamps every write with it, and the **resource being written**, here `ledger-svc` through `job_fence`, rejects any write whose token is lower than the highest it has seen. The lock service alone cannot do this, because it never sees the writes.

</details>

2. **What three conditions made up the game day's steady-state hypothesis?**

<details><summary>Answer</summary>

Card-authorisation success at or above 99%; zero lost commits, checked with a client-side acknowledgement log; and `recon-svc` unmatched value below ₹1 lakh within 15 minutes. The abort condition was card-auth success below 97% for 60 seconds. Tonight's defect broke none of them directly, which is why the ratio alert mattered.

</details>

3. **What happens if the old scheduler, holding token 41, posts journals before the new scheduler with token 42 has written anything?**

<details><summary>Answer</summary>

They are accepted, and that is correct: at that moment 41 is the highest token the ledger has seen, and the old holder was a legitimate leader. When the new holder writes with 42, `job_fence` moves to 42, and its deterministic IDs answer `exists` for accounts already posted. Any later write stamped 41 is rejected.

</details>

4. **What happens if the FD module keeps `uuid4()` IDs but every batch journal is fenced?**

<details><summary>Answer</summary>

Stale runs are blocked, but a single legitimate scheduler that retries its own FD batch (say, after a crash mid-run with the same token) would still double-post, because random IDs make every retry look new. Fences stop the wrong writer; deterministic IDs stop the right writer repeating itself. You need both.

</details>

5. **For a nightly payroll job, would you use a Redis lock with a TTL or a consensus-store lease with a fencing token? Why?**

<details><summary>Answer</summary>

A consensus-store lease with a fencing token, checked by the ledger. A Redis lock's TTL cannot stop a paused holder, and Kleppmann argues Redlock is safe only under a synchronous system model. Payroll moves money, so a duplicate is expensive. Redis with a TTL is fine for jobs whose duplicates are harmless, like rebuilding a cache.

</details>

6. **Your team has never run a region-kill game day. Would you run the first one in front of the regulator? Why?**

<details><summary>Answer</summary>

No. Run private drills first, in staging and then in production with small blast radius, to test abort conditions, the inventory and the rollback. Invite observers once the basic hypothesis holds reliably. Kosh ran eleven private game days before the observed one, and still found something; that is the honest goal.

</details>

7. **An accrual run of 2.3M journals is throttled to 4,000 a second. How long does it take? At 2,500 a second?**

<details><summary>Answer</summary>

At 4,000 a second: 2.3M ÷ 4,000 = 575 s, about 9.6 minutes. At 2,500 a second: 2.3M ÷ 2,500 = 920 s, about 15.3 minutes. Slower throttling protects live traffic but widens the window in which a second, stale run can overlap the first, one more reason to rely on fences rather than timing.

</details>

8. **In a 15-minute window, batch writers created 2,479,200 journals and got `exists` 2,290,800 times. What is the exists ratio, and how many times its 0.3% baseline is it?**

<details><summary>Answer</summary>

Ratio = exists ÷ all outcomes = 2,290,800 ÷ (2,479,200 + 2,290,800) = 2,290,800 ÷ 4,770,000 = 48.0%. Against a 0.3% baseline: 48.0 ÷ 0.3 = 160 times. A success code at 160 times its baseline is not success; it is a second writer.

</details>

## Key takeaways

- **Every writer carries a fence.** A lease with a TTL protects the lock service; a fencing token checked by the ledger protects the money.
- **Every operation carries a deterministic ID**, including batch jobs. Derive it from operation, business date and entity.
- **Batch and dormant paths are production paths.** Inventory them from evidence (flow logs), not from memory.
- **Alert on ratios per client class.** A success code far above its baseline is a symptom.
- **Prove resilience in the open.** A game day with a steady-state hypothesis and an acknowledgement log beats any slide.
- **The season in one line:** balanced journals, deterministic IDs, invariants in the database, authoritative reads, holds, no hot rows, named anomalies, idempotent partners, ask-don't-resend, RPO by failure domain, degrade on purpose, fence every writer.

## What next?

- **Next:** [Back to the series map](#sc-story)
- **Deep dive:** [Steady state, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions) · [Design a payment ledger with double-entry accounting](#sd-interview-tier3/h-q58-design-pulsestream-s-payment-ledger-purchases-creator-payouts-refunds-and-fees-with-double-entry-accounting-and-reconciliation) · [Game-day findings that never get fixed](#perf-m04/h-q182-game-day-findings-that-never-get-fixed) · [Leader election with a lease plus an epoch](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing)
- **Challenge the team:**
  - List every process in your estate that can write money, or anything like it, without going through your main API. Which of them carry a fence?
  - If your next game day had to prove one number to an outside observer, which number would it be, and how would you measure it without trusting your own dashboards?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [The series map](#sc-story)

## Sources

- Martin Kleppmann, How to do distributed locking: https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html
- etcd, Frequently asked questions: https://etcd.io/docs/v3.5/faq/
- Google SRE book, Handling Overload: https://sre.google/sre-book/handling-overload/
- FCA, fines for RBS, NatWest and Ulster Bank IT failures: https://www.fca.org.uk/news/press-releases/fca-fines-rbs-natwest-and-ulster-bank-ltd-42m-for-it-failures
- SEC, Knight Capital charges: https://www.sec.gov/newsroom/press-releases/2013-222
- FCA, TSB fined for operational resilience failings: https://www.fca.org.uk/news/press-releases/tsb-fined-48m-operational-resilience-failings
- Square, Books: an immutable double-entry accounting database service: https://developer.squareup.com/blog/books-an-immutable-double-entry-accounting-database-service/
- Stripe, Online migrations at scale: https://stripe.com/blog/online-migrations
- TigerBeetle, Reliable transaction submission: https://docs.tigerbeetle.com/coding/reliable-transaction-submission/
- RBI, FAQ on storage of payment system data: https://www.rbi.org.in/Scripts/FAQView.aspx?Id=130
