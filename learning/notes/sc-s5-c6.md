---
title: Kosh · Ch 6 · The books close
track: The Scale Chronicles
date: 2026-12-15
summary: During a midnight practice test watched by the regulator, Kosh kills its main region and its ledger loses no saved data (RPO 0). But a forgotten end-of-day job timer wakes after a 22-second pause and adds interest twice to 9,200 fixed deposits. The fix is a fencing token (a number that blocks old writers). The series ends with Kosh's full design and a look back at all five seasons.
---

In the last chapter of the season, Kosh shuts down a whole region on purpose with inspectors watching. You'll learn why every writer needs a way to be blocked.

## Learning objectives

After reading this page, you'll be able to:

- Plan a failure test and see why its list must come from evidence.
- Explain why a time-limited lease isn't a lock.
- Use a fencing token to make a paused writer harmless.
- Give every business action a fixed ID, including batch jobs.
- Present the full ledger design in an interview.

## In short

Here's the whole chapter in brief. A **fencing token** is a number that lets storage refuse an old writer.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Five years ago, Kosh was a first simple version built in two weekends. Now it runs the ledger (the book of all money records) for 118 million accounts.

**The test.** It is salary day, at midnight. The regulator's inspection team is in the room. Kosh kills every ledger and service machine in its main region. The ledger does what Chapter 5 built it to do:

- new Raft leaders (main copies, chosen by voting) in 2.4 seconds;
- zero lost saves;
- card approvals at 99.3%.

**The surprise.** Something that nobody listed in the test plan wakes up.

- An end-of-day scheduler (job timer) is cut off, but not dead.
- It checks "am I leader?" and then freezes for 22 seconds in garbage collection (Java memory clean-up).
- Then it runs the interest job again, after its replacement has already started.
- Fixed, predictable journal IDs turn 99.6% of this second run into harmless `exists` replies.
- The rest comes from a fixed-deposit module that makes a new random ID on every run. It adds interest twice on 9,200 accounts: ₹17.6 lakh.

**The fix** is the last lesson of the season: every writer must carry a fence (a number that blocks old writers). Then the chapter shows the whole design, and looks back.

| Scale card | Value |
|---|---|
| Accounts | 118M (DAU 43M) |
| Peak RPS | 3.4M; the game day runs at 60% of peak, about 2.04M |
| Data | Ledger 92 TB logical |
| Latency target | Ledger commit p99 38 ms, 61 ms degraded; card-auth success at least 99% during failover |
| Monthly cost | ₹37 crore (about $4.4M) (illustrative) |

> **Related tracks:** [Game days](#sre-postmortems-chaos/h-gamedays) · [Distributed locks and fencing tokens](#sd-interview-tier2/h-q34-how-do-distributed-locks-work-and-what-are-fencing-tokens) · [Leader election with a lease plus an epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing) · [The system design interview framework](#sd-interview-framework)

## Words you need

| Word | Simple meaning |
|---|---|
| Game day | A planned practice where you break things on purpose |
| Steady-state hypothesis | What "normal" must look like during the test |
| Abort condition | The result that makes you stop the test |
| Blast radius | Everything the test can affect |
| EOD (end of day) | The jobs that run at midnight, such as adding interest |
| Lease | A right to do a job, for a limited time |
| TTL | Time to live: how long something lasts before it ends |
| Fencing token | A number that only goes up. Old numbers are refused. |
| GC pause | The program freezes while Java cleans up memory |
| Deterministic ID | An ID built from the facts, so the same action always gets the same ID |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| Accrual | Adding the interest earned for one day |
| RPO | Recovery Point Objective: how much recent data you can afford to lose |
| Raft | A method where copies vote, and most of them must agree |
| Reconciliation (recon) | Comparing records to check that they match |

## Previously on Kosh

Here's what happened when a region went dark.

In [Chapter 5](#sc-s5-c5), Central India went dark on festival-sale night.

- Every ledger cluster had a synchronous standby (a copy updated before each save finishes), but it was in the same region.
- A runbook (emergency plan), loosened for a practice test, switched to asynchronous copies that were 1.9 to 3.6 seconds behind.
- 48,000 journals that clients were told about were missing: ₹31.7 crore. They were recovered over 31 hours, after Mallika stopped `pg_rewind` with 40 seconds to spare.

Vimala rebuilt the ledger as `kosh-ledger-v2`:

- 64 Raft groups placed 2+2+1 across three regions;
- fencing epochs (leader numbers that block old leaders);
- card stand-in, and dropping less important traffic first;
- a move with no downtime.

The region-kill practice lost nothing. But a screen from the shared services team showed an `eod-scheduler` with a 30-second lease and a 34-second garbage collection pause. Mallika marked it P3 (low priority), "next quarter". Then Padma announced that the regulator would watch a live region failover practice at midnight on the 1st.

## 1 · The scene and the scale numbers

It's salary day again, five years on, and the inspectors are about to arrive.

**Year 5, month 1, the 1st. Salary day again. 23:41. The Kosh operations centre, BKC.**

Four and a half years ago, salary day meant one employer, `700042`. Three years ago, a ₹2 fee broke the company. Tonight:

- there are 118 million accounts across India, the Gulf and Southeast Asia;
- P-0042's 180,000 riders were paid nine hours ago, and nobody even noticed;
- a regulator's inspection team (role only) sits at a long table at the back, with laptops, coffee and a printed test plan.

Padma sits beside them. The brass *tijori* (safe) paperweight is in front of her. At 23:45 the lead inspector says "Whenever you're ready", and Padma taps it once.

- Mallika's timer is on the big screen. Her wall of strange alerts has only one name left: `EOD_ROLLOVER_JITTER`.
- Subhash's Why Book is at page 296. He has four pages left and feels he will need them.
- Jaya has `recon-svc` on her laptop, refreshing every 15 minutes. She also has a printed trial balance (a list of all account totals), because she still does not trust a screen on an important night.
- Ketan is watching fraud scores and, for once, hopes nothing interesting happens.
- Arvind has been told he may not say "it's one" anything until 01:00.

Vimala reads the plan aloud, so it is on record.

**Steady-state hypothesis** (what "normal" must look like). During and after the fault:
- card-authorisation success stays at or above 99%;
- **zero lost commits**, checked against a client-side acknowledgement log;
- `recon-svc` unmatched value stays below ₹1 lakh within 15 minutes.

**Faults.**
- **Wave 1, 23:50:00:** kill all ledger and service machines in Central India.
- **Wave 2, 23:59:50:** cut Central India's shared services network. This proves that the business date change and end-of-day run can happen from South India.

**Abort condition.** If card approval success is below 97% for 60 seconds: stop, restore and explain. The method comes from [steady state, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions).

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

As always, the money is the hard part. During the test there are 9,000 journals a second, plus 4,000 interest journals a second from the end-of-day job. Every one must survive the death of the region where it started.

Tonight's business goal is easy to say and hard to do. Show a regulator, live, that Kosh can lose its main region at midnight on salary day and lose no money. Then close the books (finish the day's accounts).

## 2 · The architecture before it breaks

This shows the one path that the ledger doesn't control, the end-of-day run.

Since Chapter 5 the ledger is `kosh-ledger-v2`. Tonight the important part is one the ledger does not control: the **end-of-day (EOD) path**. At midnight it adds interest, collects fees and changes the business date.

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

**The busy EOD path, as it was built.**

1. There are two scheduler copies: the active one in Central India's shared services network, and a spare (standby) in South India.
2. The active one holds a **lease** that lasts 30 seconds (its TTL). The lease is kept in a lease store with only one server, in Central India. It is renewed every 10 seconds. To check that it is leader, the scheduler only looks at itself: "is my lease's end time still in the future?"
3. The standby watches. If the active store cannot be reached, it waits one full TTL after the last renewal it saw. Then it takes a lease from the South India store and becomes active.
4. At 00:00:00 the active scheduler starts `interest-accrual` for the business date. It loads 2.3M interest-earning accounts into memory as a to-do list. Then it saves one interest journal per account, at a limited speed of 4,000 a second.
5. Savings accounts get the journal ID `accrual:{business_date}:{account_id}`. It is **deterministic** (the same facts always give the same ID). If the same interest is sent twice, `ledger-svc` replies `exists` and changes nothing. This is Chapter 1's idempotency idea, five years later.
6. Fixed deposits (0.4% of interest-earning accounts) are handled by the **FD module**. It was moved over from the old system of a Kosh Core partner bank. It also writes through `ledger-svc`, but with its own kind of ID.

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

The ledger itself has been made stronger for five years. The two code pieces above are where money can still be created by mistake.

## 3 · The mistake and the war room

The test starts. You'll see three ordinary decisions, the timeline and the war room.

### The mistake

Three ordinary decisions. Each one made sense on its own.

**1. The blast radius list was written from memory.**

- The game day plan listed every service in the service catalogue (the official list).
- The catalogue listed every service that `ledger-svc`, `auth-svc` and `payments-svc` talk to.
- The `eod-scheduler` VM (virtual machine) was in the shared services network. It was built before the catalogue existed. It reached the ledger through a network link nobody had drawn.
- Wave 2 cut it off from Central India's lease store but **not** from `ledger-svc` in South India.

It was cut off, not dead. That is the most dangerous state for a writer.

**2. A lease was treated like a lock.** The scheduler's lease had a time limit, and the code checked it before starting. Nothing checked it again.

Kleppmann's 2016 article describes exactly this failure. A lock holder pauses (for example in GC) until after its lease ends. Then it writes as if it still had the lease.

The screen at the end of Chapter 5 had even shown the numbers: a 30-second lease and a 34-second GC pause.

**3. A random ID in a batch job.** The FD module came from a partner bank's system. There it ran on one mainframe (large computer) that could not run it twice. Its tests ran each business date once.

A new `uuid4()` (random ID) on each run did no harm there. Here, any second run creates new money.

Knight Capital's 2012 loss came from "a defective, unused function" left in its order router, plus a wrong deployment. It sent orders for 45 minutes ([SEC](https://www.sec.gov/newsroom/press-releases/2013-222)). RBS's 2012 outage started with an upgrade to the night batch job that updates accounts ([FCA](https://www.fca.org.uk/news/press-releases/fca-fines-rbs-natwest-and-ulster-bank-ltd-42m-for-it-failures)).

Sleeping code and batch code are real production code. Nobody at Kosh was careless; the system allowed it.

### Live incident timeline

| Time | Event |
|---|---|
| 23:45:00 | The regulator's team sits down. Padma taps the *tijori* paperweight |
| 23:50:00 | Wave 1: all ledger and service machines in Central India are killed |
| 23:50:02 | New Raft leaders are chosen in South India, p99 2.4 s (99 in 100 within this time) |
| 23:50:05 | Card approval success 99.3%. `auth-standin` advices (approvals to record later): 3,100 |
| 23:59:50 | Wave 2: Central India's shared services network is cut, including the CI lease store. The old scheduler renewed a moment earlier, so its lease is valid until 00:00:20 |
| 23:59:58 | Old `eod-scheduler`: lease check OK. It starts loading 2.3M accounts and then freezes for 22.4 s in a full GC pause |
| 00:00:20 | The new `eod-scheduler` in South India takes a lease after one TTL of silence. EOD starts |
| 00:00:21 | The old scheduler wakes in the middle of its code, after its only check. EOD starts again |
| 00:02:00 | The ledger's `exists` replies jump, heading for 2.29M. Nobody notices, because `exists` means success |
| 00:14:00 | Alert: `journal exists-ratio 48% (baseline 0.3%)`, low priority |
| 00:21:00 | The regulator's lead looks up from her screen: "Is that expected?" Arvind: "No." |
| 00:29:00 | Vimala: "Twenty years of end-of-day batch, and it still finds a way to run twice." |
| 00:38:00 | `recon-svc`: FD interest accrued twice for 9,200 accounts, ₹17.6 lakh |
| 00:40:00 | Reversal journals (undo entries) are saved through `900003 H-SUSPENSE` (a holding account), signed by two people (maker-checker) |
| 00:52:00 | Padma, to the regulator's team: "You've seen us fail. Now watch us fix it permanently." |

### The war room

```plaintext
#gameday-y5m1  (created 23:30 by mallika.d)

mallika.d   23:50  Wave 1 done. Timer running.
mallika.d   23:50  Leaders: all 64/64 shards chose one in South India, p99 2.4 s.
                   Commit p99 58 ms.
ketan.s     23:50  Fraud is fine. No need for the fixed-rule fallback. Boring.
                   I like boring.
mallika.d   23:50  Card auth 99.3%. 3,100 stand-in advices, clearing at the replay
                   speed limit.
jaya.p      23:51  Client reply log vs ledger: 0 missing. Zero. I will say it again.
                   Zero.
padma.c     23:51  (to the inspectors) That is the number we promised you.
mallika.d   23:59  Wave 2 done. CI shared services cut. EOD should start from SI
                   when the date changes.
mallika.d   00:00  SI scheduler active 00:00:20, interest-accrual started, 4,000/s.

[PagerDuty] TRIGGERED  KOSH-ALRT-7731  P4 (ticket only)
service : ledger-svc
alert   : journal exists-ratio 48% over 15 min (baseline 0.3%)
first   : 00:14:02 IST    routed to: ledger-oncall queue

subhash.m   00:16  The P4 ticket. exists-ratio 48%. Is the ledger replaying something
                   after the failover?
vimala.r    00:17  Take five of the exists replies. Whose journal IDs are they?
subhash.m   00:19  accrual:Y5-M1-01:5512… ×5. All interest-accrual. Two callers. One
                   from the SI scheduler, one from… a machine in CI shared services?
mallika.d   00:20  The CI shared services network is cut. Nothing there should be
                   writing.
mallika.d   00:20  It is writing.
inspector   00:21  (role only, regulator's lead, reading over Arvind's shoulder)
                   Is that expected?
arvind.k    00:21  No.
mallika.d   00:22  We have not hit the abort condition (auth 99.3%). We keep the test
                   running and open an incident inside it. The clock is running.
                   KNOW: two EOD runs.
                   THINK: savings interest has fixed IDs, so exists is harmless.
                   DO: find anything that does NOT have a fixed ID.
vimala.r    00:24  The FD module. It came from a partner system. Subhash, read its ID
                   code.
subhash.m   00:26  uuid4(). New on each run.
vimala.r    00:29  Twenty years of end-of-day batch, and it still finds a way to run
                   twice.
jaya.p      00:38  recon-svc confirms it. FD interest added twice: 9,200 accounts,
                   ₹17,57,200. The reversal file is ready.
mallika.d   00:39  Old scheduler killed at the hypervisor (the layer that runs the
                   VM). FD jobs frozen.
vimala.r    00:40  Reversals saved through 900003 H-SUSPENSE. Padma and I signed.
padma.c     00:52  (to the inspectors) You have seen us fail. Now watch us fix it for
                   good.
```

## 4 · Live debugging

The inspectors watch as the team reads the panels and logs.

The inspectors ask to watch the debugging too. Vimala says yes before anyone can say no.

### Step 1 · Read the exists-ratio panel

```plaintext
journal outcomes, batch-writer class, 23:59 → 00:14
created        2,479,200   (first run 2,300,000 + FD duplicates 9,200 + fee sweeps 170,000)
exists         2,290,800   (second run, deterministic IDs)
ratio exists   48.0%       baseline 0.3%  (client retries)
```

`exists` is a success code. It tells a client "this already happened; here is the first result". On a normal night, 0.3% of batch journals get it, because of retries. Tonight half of them do.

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

There were two runs for one business date, from two machines, 1.3 seconds apart. The second started after the first. So for every savings account, the second run's journal arrived about a second after the first run's journal with the same ID, and got `exists`.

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

The old lease was never cancelled. It simply ended at 00:00:20, by the store's clock. The South India scheduler correctly waited one full TTL before taking over. Both stores worked exactly as designed. Neither could stop a holder that was no longer looking at them.

### Step 4 · Read the old host's GC log

```plaintext
eod-sched-ci-01  gc.log
[23:59:58.611][info][gc] Pause Full (Allocation Failure) 11980M->3122M(12288M) 22412.7ms
[00:00:21.024][info][gc] GC(4417) end
```

A 22.4-second full pause happened because 2.3M accounts were loaded into a 12 GB memory area (heap) just after the leader check. When the program woke up, it was already past `isHeldLocally()`. Its lease had ended 1 second earlier and been given to someone else 0.9 seconds earlier. This is Kleppmann's example, exactly.

> **Wait, why this?** *"The lease had a time limit. It ended on time. Why was that not enough?"* — Subhash
>
> **Reasoning and trade-offs:**
>
> - A TTL protects the **lock service**: it makes sure the lease will become free for someone else.
> - It does nothing for the **storage** the holder writes to.
> - A paused program cannot know it was paused. From its own view, it checked the lease a moment ago and still has time.
> - More checks by the holder cannot close this gap, because a pause can happen between any check and any write.
> - Only the thing being written to sees both writers. So it must refuse the old one, using a number that only goes up: a fencing token.
>
> The cost: every write path must carry the token, and every storage must check it.
>
> *When the alternative wins:* a TTL alone is enough when the work is safe to repeat anyway. Fixed IDs do this, so a second run does no harm. It is also enough when a repeat is cheap, such as rebuilding a cache. That is why 99.6% of tonight's second run did no harm.

### Red herring: "the ledger replayed journals during the failover"

At 00:16 Subhash's first idea is reasonable. Raft leaders changed at 23:50. So maybe the new leaders, or the stand-in replayer, applied part of the log again, and each repeat came back `exists`. Vimala asks for proof either way.

- Every `exists` reply carries the first journal's ID and save time.
- Each of the 2.29M pointed to a journal saved by the **South India scheduler's** run, seconds earlier. None pointed to anything from before 23:50.
- The stand-in replayer uses `auth_id` keys and appears as a different type of client.

The ledger was right every time. This idea was ruled out by 00:19.

### Step 5 · Read the FD module's ID code

```bash
$ git grep -n "uuid" fd_module/ | head -3
fd_module/accrual.py:14:    ledger.post_journal(journal_id=str(uuid.uuid4()),
fd_module/maturity.py:22:    ledger.post_journal(journal_id=str(uuid.uuid4()),
fd_module/penalty.py:9:     ledger.post_journal(journal_id=str(uuid.uuid4()),
```

Three places in the code, all using random IDs. The interest one ran tonight. The maturity (end of the deposit) and penalty ones would fail the same way if they ran twice.

### The root cause

An end-of-day scheduler that was **not on the test's list** lost its lease store in wave 2. It passed its only leader check, froze for 22.4 seconds in garbage collection, and woke up after a correct replacement had started.

Nothing further down checked whether a writer was still current. Fixed journal IDs absorbed 99.6% of the second run. The FD module's random IDs did not.

Here is the race (who got there first), as the post-mortem drew it:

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

What worked: the ledger had RPO 0 (every journal clients were told about was there), leader elections took p99 2.4 s, and card approval was 99.3%. `recon-svc` found the problem 38 minutes after it happened. The alert that could have found it in two minutes only made a ticket; it did not page (call) anyone.

## 5 · The two-phase fix

Phase A deals with the harm. Phase B adds a fence and a fixed ID everywhere.

> [!IMPORTANT]
> Every writer must carry a fence. A lease on its own won't stop a paused program.

### Phase A · Stop the bleeding

| Time | Action | Side effect, or problem it leaves for later |
|---|---|---|
| 00:39 | Old scheduler killed at the hypervisor, not through its own API | The VM's disk is kept for investigation. Nobody may restart it |
| 00:40 | 9,200 repeat interest entries reversed through `900003 H-SUSPENSE`, signed maker-checker by Padma and Vimala | Customers who opened the app between 00:21 and 00:40 saw interest twice, then once. Support needs a script |
| 00:45 | All FD jobs frozen: interest, maturity, penalty | 1,140 FD payouts due that morning are done by hand, 3 hours late |
| 01:10 | The scheduler VM and its network link added to the chaos list | The list is still kept by a person, until Phase B |
| 01:30 | The `exists` ratio for each type of client now pages someone (above 5% for 5 minutes) instead of making a ticket | Some false pages during big retry waves. Limits are adjusted over two weeks |
| Day 2 | FD module hotfix: `journal_id = f"fd-accrual:{business_date}:{account_id}"` | Maturity and penalty still use random IDs until the step-by-step replacement (strangler) is done |

### Phase B · The permanent fix

The design goals fit on one line of the glass wall: **every writer carries a fence, and every action carries a deterministic ID.**

**1. Leases from a consensus store, with a monotonic token** (a number that only goes up). The two single-server lease stores are replaced by one store that decides by majority vote across the three Indian regions, like etcd's quorum model.

Every new lease comes with a **fencing token**: a number that goes up each time and never repeats. The scheduler puts `(job_name, token)` on every batch journal.

**2. The ledger checks the fence, in the same transaction as the money.**

```sql
CREATE TABLE job_fence (job_name text PRIMARY KEY, max_token bigint NOT NULL);
-- in PostJournal, for batch writers, inside the journal's transaction:
UPDATE job_fence SET max_token = $2 WHERE job_name = $1 AND max_token <= $2;
-- 0 rows updated → reject the whole journal: stale writer
```

In `kosh-ledger-v2` the same rule runs in the step where each shard applies a write. A writer with token 42 moves the fence to 42. Anything marked 41 that arrives later is refused with `fence token 41 < 42`, and nothing in it is saved. Journals the old holder saved *before* the new one started were correct at that time. For those, the new run's fixed IDs get `exists`.

```go
// ledger-svc · batch writer path
if j.Writer.Kind == Batch {
    ok, err := fence.Advance(ctx, tx, j.Writer.Job, j.Writer.Token)  // the UPDATE above
    if err != nil { return err }
    if !ok { return ErrStaleWriter{Job: j.Writer.Job, Token: j.Writer.Token} }
}
```

> **Wait, why this?** *"Why put the fence in the ledger? Can't we just make the scheduler smarter: check the lease before every write, or shut itself down after a long pause?"* — Arvind
>
> **Reasoning and trade-offs:**
>
> - A smarter scheduler makes the gap smaller but can never close it.
> - Check before every write, and a pause can still happen between the check and the write.
> - Shut down after a long pause, and the program must first notice it paused. It can do that only after waking, maybe in the middle of a write.
> - Clock tricks depend on clocks, and pauses and VM moves also upset clocks.
> - The ledger is the only part that sees both writers. It already runs a transaction for every journal, so checking one row there is cheap and exact.
>
> This is Kleppmann's point: the storage must refuse the old token. The cost: every batch writer must be changed to carry a token, and the fence table must be backed up and moved along with the ledger.
>
> *When the alternative wins:* checks in the scheduler are still useful as a first, cheap filter that stops most old runs before they start. They just cannot be the last protection.

**3. No random IDs for business actions.** A lint rule is an automatic code check in CI. It fails any build where code that calls `PostJournal` makes an ID from `uuid4()`, a timestamp or a counter. Every ID is built from **(action, business date, entity)**:

- `accrual:{date}:{account}`
- `fd-maturity:{date}:{deposit}`
- `fee-sweep:{date}:{merchant}`
- Chapter 3's `salary:{employer}:{run}:{batch}`

For client actions, Chapter 1's rule stays: the client creates the key before the first try and keeps it.

**4. Strangle the FD module.** "Strangle" means replace it piece by piece. Ketan wanted to delete it.

Vimala suggests the strangler pattern instead. Put the FD module behind the ledger API, with an anti-corruption layer (a translator between old and new) that builds the IDs. Then move its functions out one by one ([strangler and anti-corruption layer](#dp-strangler-acl)).

Interest moves in week 1, maturity in week 3, penalty in week 5.

**5. A chaos list that is generated, not remembered.** The blast radius list is now built from the service catalogue **plus** 30 days of network flow logs (records of which machine talked to which). Anything that talked to `ledger-svc`, `auth-svc` or `payments-svc` is included, listed or not. The first run finds the scheduler VM and two more forgotten machines.

**6. Alert on ratios, not just errors.** These now page someone, for each type of client, next to the usual burn-rate alerts (how fast you use up your allowed errors). They are the `exists` ratio, the hold expiry ratio, the stand-in replay delay and fence refusals.

A success code at fifty times its normal level is a warning sign.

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

**Practice run result.** The game day was repeated two weeks later, with the same waves and the same inspectors. The scheduler VM was left cut off on purpose, and its GC pause was caused on purpose.

- **0 repeat interest entries.**
- Exactly 1 old write refused, logged as `fence token 41 < 42`.
- Card approval success 99.4%; zero lost saves.

The regulator's team signs off that night.

### The master blueprint: Kosh's final architecture

Five years, six chapters, one system. Subhash draws it in three pieces, because one diagram should not hold more than about fourteen boxes.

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
| **Edge** | CDN for the app frame, fixed files and settings feed. WAF and bot rules. A global traffic manager that sends users by health and location. TLS ends here. Request limits per client, with `Retry-After` |
| **Gateway** | `api-gateway` with login checks. The `shed` gatekeeper with importance classes. Idempotency keys required on every money endpoint: `409` if still running, `422` if details differ. Partner gateways with mTLS (both sides prove who they are) |
| **Services** | `auth-svc`, `auth-standin`, `payments-svc` (payout state machine, `saga-orchestrator`, `partner-ae`/`partner-sg`), `fx-svc`, `fraud-svc` (40 ms, rules fallback), `ledger-svc` (the only writer: `PostJournal`, `Hold`, `PostHold`, `VoidHold`, `job_fence`), `notify-svc`, `statement-svc`, `recon-svc`, fenced `eod-scheduler`, Kosh Core partner-bank APIs |
| **Data** | `kosh-ledger-v2` (64 Raft shards, 5 replicas 2+2+1, RPO 0, batching, native holds); per-cell PostgreSQL with quorum sync for profiles, KYC and saga state; `joint_pool`, `house_balance_rollup`, `job_fence`; Redis for sessions, rate limits and features, **never balances**; an immutable archive beyond 13 months |
| **Async** | Transactional outbox to Kafka per cell (`ledger.journal.v1`, 256 partitions keyed by `account_id`, idempotent producer); inbox tables; Flink `fraud-features`; DLQs; rate-limited stand-in advice replay |
| **Observability** | SLOs (service goals) for each importance class. Burn-rate alerts. Unmatched recon value and count as a main measure (SLI). Ratio alerts (exists, hold expiry, replay delay, fence refusals). Trace IDs that carry `journal_id` and `saga_id`. An audit export that can be written only once |
| **Multi-region** | Cells `cell-in`, `cell-ae`, `cell-sg`, keeping data in its country. Three separate failure areas per cell. Raft leaders prefer the main region. Region-kill game days every quarter. No delayed-copy switch path for money. Fencing epochs and tokens everywhere |

### The design principles

| # | Principle | Learned in |
|---|---|---|
| 1 | **Your code must never create or destroy money.** Balanced journals, checked by the database when saving | Ch 1 |
| 2 | **Every money action has a fixed identity.** Idempotency keys from the client; built IDs for batch work | Ch 1, Ch 6 |
| 3 | **Rules live where the data lives.** CHECK constraints and pool rows, not "the API already checked" | Ch 2, Ch 4 |
| 4 | **Decide money only on the true data.** Replicas and caches are only for display, with an "as of" time | Ch 2 |
| 5 | **Hold first, then post.** Two steps for anything slow or outside | Ch 2, Ch 5 |
| 6 | **A clash is not the same as low capacity.** Find the busy row before buying hardware. For balances nobody checks, only add new lines | Ch 3 |
| 7 | **Name the problem your isolation level still allows.** Give clashes a shared row, or use SERIALIZABLE | Ch 4 |
| 8 | **Partners retry. Use their business reference to stop repeats** | Ch 4 |
| 9 | **If you do not know the result, ask. Never resend.** Sagas with a point of no return and repeat-safe undo steps | Ch 4 |
| 10 | **RPO depends on what can fail.** RPO 0 costs one network trip between regions; pay it for money | Ch 5 |
| 11 | **Weaken on purpose.** Importance classes, limited stand-in, saved balance copies | Ch 5 |
| 12 | **Every writer carries a fence.** Leases end; token numbers do not mislead | Ch 6 |

## 6 · Wait, why this? Rapid-fire questions

The team asks about testing in public, old modules and event sourcing.

### Q1. Why run chaos in front of a regulator at all?

*Asked by Padma, half rhetorically, at the offsite.*

**Reasoning and trade-offs:** Trust comes from recovery that people **see**, not from slides.

- A diagram of 2+2+1 copying proves nothing.
- A reply log with zero missing journals, made live while a region is dead, proves a lot.
- The honest failure also helped. The inspectors saw a real bug found by Kosh's own signals. Kosh admitted it in one word ("No"), stopped it in 20 minutes and fixed it for good in two weeks.

The cost is real: you fail in public, on record. *When the alternative wins:* do a private practice first if you have never run one. Do the same if stop conditions are untested, or you do not know what the test can affect. Kosh had run eleven private game days before this one.

### Q2. Why not just delete the FD module and rewrite it?

*Asked by Ketan.*

**Reasoning and trade-offs:** The FD module holds years of a partner bank's product rules. These include how days are counted, penalties for taking money out early, and special rates for senior citizens. A rewrite must discover all of them again, while a regulator watches. Meanwhile, 9,200-plus deposits keep earning interest every day.

The strangler pattern moves one function at a time behind the ledger API, with fixed IDs and a comparison with the old output. So each step is small and can be undone. *When the alternative wins:* a rewrite is better when the module is small, fully understood and well tested, or when its rules are about to change anyway.

### Q3. Why wasn't `exists` an alert before tonight?

*Asked by Mallika.*

**Reasoning and trade-offs:** At the API, `exists` means success. A client that retries gets the first answer, which is the whole point of idempotency. Paging on it would have paged on every healthy retry.

But a success code at fifty times its normal level is a warning sign: something is sending the same work twice. The fix is to alert on **ratios for each type of client** against a normal level, not only on error codes.

*When the alternative wins:* alerting only on errors is fine for clients with no retries and no batch work. That describes almost nothing in a bank.

### Q4. Would event sourcing have saved us?

*Asked by Subhash, who has wanted to ask since Chapter 1.* (Event sourcing means storing every change as an event, and building the current state from them.)

**Reasoning and trade-offs:** No. It is the same problem with different names. In an event-sourced ledger, the paused scheduler would have added "interest accrued" events instead of journals.

A random event ID would have doubled interest in the same way. The writer still needs a fence, and the event still needs a fixed ID. Event sourcing changes how you store and replay history ([event-sourced versus relational ledgers](#fin-ledger/h-event-sourced-vs-relational-acid-ledgers)).

It does not change who is allowed to write. *When the alternative wins:* event sourcing is better when the history of a process is itself the product. It is not better when the question is whether an old writer can add data.

## 7 · The cliffhanger

The season closes at a resort, with the final review.

**Days 3 and 4. A resort in Lonavala, green from the rains, with mist on the hills. The blameless post-mortem meeting, away from the office.**

The post-mortem takes the first morning. Nobody is blamed. The engineer who built the scheduler in Year 2 presents the timeline himself, and the room thanks him for the GC log.

Mallika removes the last name from her wall of strange alerts. `EOD_ROLLOVER_JITTER` turns out to be the scheduler's lease renewals running at uneven times for three years. The wall is empty. Someone frames it.

On the second afternoon, Subhash presents the full design. Five years ago he asked "but why?" about two UPDATEs. Today he answers the questions: why 2+2+1, why `joint_pool`, why the fence is in the ledger.

Ketan asks whether the FD repeats could have been fraud. Subhash says, "Every anomaly is fraud until proven boring. This one was boring." (An anomaly is something unusual.) Ketan laughs louder than anyone.

Jaya puts one query on the screen. For any account, it asks: *whose money is it and where is it right now?* It shows the saved balance, holds, sagas still running and the last recon match.

It answers in 1.8 seconds. Padma reads it twice. Then she puts down the *tijori* paperweight, which she has held all afternoon.

Then she asks Subhash for a copy of the Why Book. All 300 pages.

Arvind stands, walks to the steel jar on the side table, and puts in a ₹100 note. "Postgres can do that," he says, "*if we tell it the rule*." The room waits. "That one's for every time I didn't say the second half." Jaya counts the jar for the record: enough to pay for the dinner.

On the way out, someone points at the client wall in the lobby slides. Tvara Exchange's settlement accounts, on Kosh Core since Chapter 4, went through the game day without one problem. It turns out that the systems of every season end up depending on someone else's ledger.

**Looking back across five seasons.**

| Season | Company | The system | What went wrong | The lesson carried forward |
|---|---|---|---|---|
| 1 | **Haat** | Timed-sale shop: catalogue, cart, stock, payments | 263 orders for 200 pairs: a lost update under READ COMMITTED. Then very busy items, retry storms and two regions disagreeing about stock | One source of truth for each rule; guarded writes; set-aside stock with fences |
| 2 | **Chitra** | Creator video: converting video, quality that adjusts, CDN, live chat | Cache keys that made the CDN useless, jobs that ran twice, overloaded partitions and a GC pause that started a wave of reconnects | Make repeats harmless; put data where the load is; plan for pauses |
| 3 | **Sangam** | Social network: feeds, sending posts to followers, friend graph, notifications | One very popular account overloading a key, fan-out that used up shared capacity, and late updates on an important block | Choose consistency for each feature; separate the hot key; protect shared capacity |
| 4 | **Tvara Exchange** | Trading place: matching engine, order book, market data | A double trade, slow readers, long GC pauses and a failover with two live matchers | One writer per symbol, an ordered log, and epochs that block the old leader |
| 5 | **Kosh** | Core banking and global payments ledger | Money from nowhere, old data on replicas, busy rows, write skew, lost seconds and a scheduler that ran twice | Every writer carries a fence; every action carries a deterministic ID |

Read the last column from top to bottom. The same few ideas keep coming back in different forms: **one writer, or a fence**; **a fixed identity for every action**; **name what can fail**; **a clash is not the same as low capacity**; **weaken on purpose**. The systems change. The basic laws do not.

Late that night, Mallika's laptop is still logged into a series dashboard that nobody remembers building. It shows one new line:

```plaintext
Scale Chronicles · bonus seasons: ride-hailing · multiplayer gaming · global chat
status: drafting   first incident: already scheduled
```

Somewhere, a city is about to ask for a million rides at once. A game is about to put ten thousand players in one room. And a chat app is about to learn that "delivered" and "read" are two very different promises.

**→ [Back to the series map](#sc-story)**

## The maths, step by step

This section works out the test load, the repeats and the season's growth.

**1. Game-day load.**
- Total: 3.4M × 0.6 = **2.04M** RPS.
- Money journals: 15,000 × 0.6 = **9,000** a second. Non-money writes: 45,000 × 0.6 = **27,000**. Writes: 36,000.
- Reads: 2.04M − 36,000 = **2.004M**. Read:write: 2.004M ÷ 36,000 = 55.7, so **56:1**.
- Bandwidth: 2.04M × 2 KB = 4.08 GB/s × 8 = **32.6 Gbit/s**, about 33.

**2. The end-of-day run.**
- 2.3M accruals ÷ 4,000 a second = **575 s**, about 9.6 minutes per run.
- The two runs started 1.3 s apart, so for about 9.6 minutes each savings interest entry arrived twice, about a second apart.

**3. The duplicates.**
- Fixed deposits: 2.3M × 0.4% = **9,200**. Deterministic: 2.3M − 9,200 = **2,290,800** (99.6%).
- Value: 9,200 × ₹191 = **₹17,57,200**, about ₹17.6 lakh.

**4. The exists ratio.**
- Created in the window: 2,300,000 (first run) + 9,200 (FD duplicates) + 170,000 (fee sweeps) = 2,479,200.
- Exists: 2,290,800. Total: 2,479,200 + 2,290,800 = 4,770,000.
- Ratio: 2,290,800 ÷ 4,770,000 = **48.0%**, against a 0.3% baseline: **160×**.

**5. The lease race.**
- Last renewal 23:59:50.0 + TTL 30 s = end time **00:00:20.0**.
- Check at 23:59:58.6, then a 22.4 s pause: it wakes at **00:00:21.0**, about 1 s after the end and 0.9 s after the new grant.
- The check was 21.4 s before the end, so a 22.4 s pause was just long enough. Suppose the check had been 2 s before the end (as in mini-challenge 2). Then the old holder would believe in its lease for about 20 s after it really ended.

**6. Little's law for the ledger.**
- Normal: 15,000 journals/s × 0.038 s = **570** in flight at p99.
- Degraded: 15,000 × 0.061 = **915**.
- Tonight: (9,000 + 4,000) × 0.058 = **754**.
- During the 2.4 s leader election, 9,000 × 2.4 = **21,600** journals waited and were retried with the same keys. None were lost.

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

**9. The whole climb.** Accounts: 118M ÷ 3,200 = **36,875×**. Money journals at peak: 15,000 ÷ 0.15 = **100,000×**. The hard part grew faster than the number of users, as it always does when a product succeeds.

## In plain English

The same lesson is told as a temple bell with one rope.

Picture an old temple with one large bell and a rope in a dark courtyard. Only one ringer is allowed at a time. The rule is "whoever holds the rope rings at midnight".

- One ringer takes the rope, checks it is his turn, and then falls asleep standing up.
- The priest sees nobody ringing, so he gives the rope to a second ringer, who rings midnight.
- Then the first one wakes up, still sure it is his turn, and rings midnight again.

The fix is not to force ringers to stay awake. The priest gives out **numbered tokens**, and the bell answers only the highest number it has seen. A ringer with token 41 can pull all night; the bell has already heard 42. That bell is the ledger, and the numbered token is the fencing token.

Where the comparison stops working: a bell cannot check tokens, but a ledger can. It can do it in the same transaction that moves the money, and that is the key idea. Also, in Kosh's case most of the second ringing was silent anyway, because the fixed IDs meant the bell knew it had already rung for those accounts.

## Edge cases and exceptions

These are the gaps to keep watching in your own systems.

- **Writers that skip `ledger-svc`.** The fence protects only writes that go through the ledger. An old scheduler that sends SMS messages or calls a partner directly can still do it twice. Those actions must come from the outbox after a fenced save, or be safe to repeat using fixed IDs.
- **Fence state is data.** `job_fence` must be backed up, copied and moved with the ledger. If you restore an old copy, you could accept a token the system had already retired.
- **The token source must really only go up.** A lease store that restarts its counter after a rebuild breaks the promise. Take tokens from the consensus store's own revision number, which always grows.
- **Fixed IDs need stable inputs.** "Business date" must be defined in one time zone. Chapter 5's migration already found a time zone bug in value dates.
- **Generated lists still miss quiet machines.** Flow logs only see machines that talked recently. A quarterly job that has not run for 90 days cannot be seen.
- **Ratio alerts go out of date.** Normal levels change as clients change how they retry. Review the limits each quarter, or they become a new wall of strange alerts.
- **Reversals can be seen.** Customers who saw interest twice and then once will ask why. The reversal must carry a clear description, not just a journal ID.

## How to use this in an interview

Use this section to turn the season into a ledger design answer.

This is the final big question: "design a core-banking ledger" at senior or principal level. Here is the 45-minute plan that the whole season builds.

| Minutes | Step |
|---|---|
| 0–5 | Ask questions: accounts, money writes a second (separate from reads), RPO and RTO (time to recover), where data must stay, products (transfers, cards, payroll, cross-border). State the hard part: a small stream of writes that must be safe and correct |
| 5–10 | Numbers: reads, journals and postings a second; peak compared with average; storage per year; commit time budget from network times between regions |
| 10–18 | Core model: accounts, journals, postings, a stored balance with a floor CHECK, holds. Idempotency on `(client, key)`. A lock order that cannot deadlock (two transactions waiting on each other) |
| 18–25 | Hot spots: Kosh's own accounts only add lines, batch journals, joint pools. Isolation problems and their fixes |
| 25–32 | Scale out: shard by account (keep joint members together); cross-shard holds; outbox to Kafka; read copies; fraud features on a stream |
| 32–40 | Safety and regions: consensus 2+2+1, RPO 0, failover behaviour, cells to keep data in a country, stand-in for cards, load shedding |
| 40–45 | Operations: same-day recon, fencing for batch jobs, moving via a shadow ledger, game days. Finish with the trade-offs you would look at again |

**Things to say:**
1. "The hard part is never the reads. It is 15,000 correct, safely saved journals a second."
2. "Every money action has a fixed ID: client keys for requests, built IDs for batch work."
3. "A lease is not a lock. The ledger checks a fencing token in the same transaction as the journal."
4. "RPO depends on what can fail. RPO 0 across regions costs one network trip."
5. "I would prove it with a game day: a steady-state hypothesis, abort conditions and a reply log."

| Red flag | Strong answer |
|---|---|
| "We use a Redis lock with a TTL for the batch job." | "A TTL protects the lock, not the data. I would take a lease from a consensus store and make the ledger refuse old fencing tokens." |
| "Batch jobs are internal, so they don't need idempotency." | "Batch jobs run twice more often than APIs do: failovers, retries, pauses. Every batch journal gets an ID from action, date and entity." |
| "Chaos engineering in production is reckless." | "An untested failover is reckless. I would start with private practices, define stop conditions and blast radius, then run region-kill game days every quarter." |

**Bar-raiser follow-up** (a harder extra question). *"Your fence is per job name. What happens when you split the interest job across 64 parallel workers, one per shard, each with its own lease?"*

**Answer.** Fence per **(job, partition)**, not per job: `job_fence(job_name, shard, max_token)`, with one lease and one token for each shard worker.

- With one token for the whole job, worker 7's new token would refuse worker 3's correct writes.
- Each shard's batch journals carry `(job, shard, token)`, and the check runs only on that shard. So it stays local and cheap.
- Fixed IDs still protect against a worker running its own shard again.
- A coordinator records which shards have finished for the business date, so the date changes only after all 64 are done.

## Mini-challenges

Try these problems to check what you've learnt from the season.

> **Mini-challenge:** Kosh adds interest to 2.3M accounts each night. After a repeated run, 0.4% of them (the ones using random IDs) got interest twice, at an average of ₹191 each. How many accounts and how much money? Suppose the FD share grew to 2% of accounts next year and nothing was fixed: what would the same incident cost? And how much did the fixed IDs protect?

<details><summary>Answer</summary>

Accounts: 2.3M × 0.4% = 9,200. Money: 9,200 × ₹191 = ₹17,57,200, about ₹17.6 lakh.

At 2%: 2.3M × 0.02 = 46,000 accounts × ₹191 = ₹87,86,000, about ₹87.9 lakh. That is five times worse, from the same bug.

The fixed IDs protected 2.3M − 9,200 = 2,290,800 entries that came back `exists`. If those had been random too, the whole run would have doubled: 2.3M interest entries. The size of that mistake depends on the average amount.

For savings accounts it is much smaller than ₹191, but across many more accounts. The point: fixed IDs turned a disaster into a ratio alert, and the fence turns even that into one refused write.

</details>

> **Mini-challenge:** A scheduler's lease lasts 30 seconds. It checks the lease when 2 seconds remain, then a 22-second GC pause happens. For how long after the lease really ended does the scheduler still think it holds it? Say it then saves batch journals at 4,000 a second for that whole time. How many old writes could reach the ledger, and how many get through with a fence?

<details><summary>Answer</summary>

The check happens at T − 2 s, where T is the end time. The pause lasts 22 s, so the scheduler wakes at T + 20 s. From its own view no time has passed.

It checked a moment ago and saw 2 seconds left, so it thinks it still has the lease and starts writing.

The overlap, counted from the real end, is about 20 seconds. In fact the scheduler will keep going until its next check, which may never come. At 4,000 journals a second, 20 seconds is 80,000 old writes.

With a fence, the first batch journal with the old token reaches `ledger-svc` after the new holder has moved `job_fence` forward. It fails the `max_token <= $2` check and is refused: zero old writes get through.

</details>

> **Mini-challenge:** Use Little's law on the ledger. At 15,000 journals a second and a commit p99 of 38 ms, how many journals are in progress? After losing a region, commit p99 is 61 ms: how many then? If each journal in progress uses about 6 KB of memory across the leader and followers, what is the memory difference?

<details><summary>Answer</summary>

Little's law: number in progress (L) = arrivals per second (λ) × time each takes (W).

- Normal: 15,000 × 0.038 = 570 journals in progress.
- Degraded: 15,000 × 0.061 = 915.
- Difference: 345 more at the same arrival rate, only because each waits longer for the distant confirmation.
- Memory: 570 × 6 KB = 3,420 KB, about 3.4 MB. 915 × 6 KB = 5,490 KB, about 5.5 MB.

So about 2 MB more across the cluster, which is tiny. The real cost when a region is down is not memory but spare time: the card approval budget goes from 71 ms to 102 ms at p99.

Little's law is still worth doing, because the same maths tells you how many connections, queue places and retries a slower save will use up.

</details>

## Check your understanding

1. **What is a fencing token, and which component must check it?**

<details><summary>Answer</summary>

A number that goes up every time a lease or lock is given, and never repeats. The writer puts it on every write. The **thing being written to** (here `ledger-svc`, through `job_fence`) refuses any write with a lower token than the highest it has seen.

The lock service alone cannot do this, because it never sees the writes.

</details>

2. **What three conditions made up the game day's steady-state hypothesis?**

<details><summary>Answer</summary>

Card approval success at or above 99%, and zero lost saves, checked with a log of replies to clients. Also unmatched value in `recon-svc` below ₹1 lakh within 15 minutes. The abort condition was card approval success below 97% for 60 seconds.

Tonight's bug did not directly break any of them, which is why the ratio alert mattered.

</details>

3. **What happens if the old scheduler, with token 41, saves journals before the new scheduler with token 42 has written anything?**

<details><summary>Answer</summary>

They are accepted, and that is correct. At that moment 41 is the highest token the ledger has seen, and the old holder was a real leader. When the new holder writes with 42, `job_fence` moves to 42. Its fixed IDs get `exists` for accounts already done. Any later write marked 41 is refused.

</details>

4. **What happens if the FD module keeps `uuid4()` IDs but every batch journal is fenced?**

<details><summary>Answer</summary>

Old runs are blocked. But one correct scheduler may retry its own FD batch, for example after a crash halfway. It has the same token, so it would still save twice. Random IDs make every retry look new. Fences stop the wrong writer. Fixed IDs stop the right writer from repeating itself. You need both.

</details>

5. **For a nightly payroll job, would you use a Redis lock with a TTL or a consensus-store lease with a fencing token? Why?**

<details><summary>Answer</summary>

A lease from a consensus store with a fencing token, checked by the ledger. A Redis lock's time limit cannot stop a paused holder. Kleppmann argues that Redlock is safe only if you assume limits on delays and pauses (a synchronous system model).

Payroll moves money, so a repeat is expensive. Redis with a time limit is fine for jobs where repeats do no harm, such as rebuilding a cache.

</details>

6. **Your team has never run a region-kill game day. Would you run the first one in front of the regulator? Why?**

<details><summary>Answer</summary>

No. Run private practices first, in staging and then in production with a small blast radius. Test the stop conditions, the list of affected systems and the way back.

Invite observers once the basic hypothesis holds reliably. Kosh ran eleven private game days before the watched one, and still found something. That is the honest goal.

</details>

7. **An interest run of 2.3M journals is limited to 4,000 a second. How long does it take? At 2,500 a second?**

<details><summary>Answer</summary>

At 4,000 a second: 2.3M ÷ 4,000 = 575 s, about 9.6 minutes. At 2,500 a second: 2.3M ÷ 2,500 = 920 s, about 15.3 minutes. A lower limit protects live traffic.

But it makes the time longer in which a second, old run can overlap the first. That is one more reason to trust fences, not timing.

</details>

8. **In a 15-minute window, batch writers created 2,479,200 journals and got `exists` 2,290,800 times. What is the exists ratio, and how many times its 0.3% baseline is it?**

<details><summary>Answer</summary>

Ratio = exists ÷ all results = 2,290,800 ÷ (2,479,200 + 2,290,800) = 2,290,800 ÷ 4,770,000 = 48.0%. Compared with the normal 0.3%: 48.0 ÷ 0.3 = 160 times. A success code at 160 times its normal level is not success. It means there is a second writer.

</details>

## Key takeaways

- **Every writer carries a fence.** A lease with a time limit protects the lock service. A fencing token checked by the ledger protects the money.
- **Every action carries a fixed ID**, including batch jobs. Build it from action, business date and entity.
- **Batch code and sleeping code are real production code.** List them from evidence (flow logs), not from memory.
- **Alert on ratios for each type of client.** A success code far above its normal level is a warning sign.
- **Prove your system survives failure, in the open.** A game day with a steady-state hypothesis and a reply log is better than any slide.
- **The season in one line:** balanced journals, fixed IDs, rules in the database, reads from the true data. Holds, no busy rows, named isolation problems, repeat-safe partners, ask before resending. RPO by what can fail, weaken on purpose, fence every writer.

## What next?

- **Next:** [Back to the series map](#sc-story)
- **Deep dive:** [Steady state, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions) · [Design a payment ledger with double-entry accounting](#sd-interview-tier3/h-q58-design-pulsestream-s-payment-ledger-purchases-creator-payouts-refunds-and-fees-with-double-entry-accounting-and-reconciliation) · [Game-day findings that never get fixed](#perf-m04/h-q182-game-day-findings-that-never-get-fixed) · [Leader election with a lease plus an epoch](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing)
- **Challenge the team:**
  - List every process in your systems that can write money, or anything like it, without going through your main API. Which of them have a fence?
  - If your next game day had to prove one number to an outside observer, which number would it be? How would you measure it without trusting your own dashboards?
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
