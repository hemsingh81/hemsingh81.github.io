---
title: Chitra · Ch 3 · Utsav, three times over
track: The Scale Chronicles
date: 2026-12-15
summary: On festival night a 20-minute queue visibility timeout gives every 55-minute 4K film to three workers and a broken file to sixty-one, while a premiere's view counter makes everyone wait for one Postgres row and uses up all the database connections, and Chitra learns to make jobs safe to repeat and counters safe to add up.
---

Chitra is running its first film festival, with a jury waiting and a big premiere. This chapter shows how a job queue and a simple counter can both cause trouble.

## Learning objectives

After reading this page, you'll be able to:

- Explain why a queue can give one job to two workers.
- Stop a broken job from being retried for ever.
- Explain why one busy database row can slow every page.
- Use leases and fencing numbers so repeated work does no harm.
- Add up counts before writing them to the database.

## In short

Here's the whole chapter in brief. A **job queue** holds work until a worker is free to do it.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Chitra is running its first film festival. Two separate problems happen on the same evening.

**Problem 1: the job queue.** Video converting jobs come from a managed queue (a queue run by the cloud).

- A taken job stays hidden from other workers for 20 minutes (the visibility timeout). This was set when the slowest job took 14 minutes.
- A 4K festival film takes 55 minutes.
- So at minute 20 the queue gives it to a second worker, and at minute 40 to a third.
- The servers do 2.75 times the real work, and 410 films are late for the jury.
- One broken file, which crashes `ffmpeg` at 97%, has been given out 61 times.

**Problem 2: the view counter.** The premiere starts and 96,000 people press play in one minute.

- Every counted view runs `UPDATE videos SET views = views + 1` on the same database row.
- That row can take about 1,300 updates a second. 1,800 arrive.
- Waiting updates use all 60 database connections in a tenth of a second.
- Every API call stops.

The fix:

- A worker first claims a job in the database, so a repeat does no harm.
- A dead-letter queue (a place for jobs that keep failing) takes broken files.
- Later, each video is split into small chunks and tasks, with leases and safety checks.
- Views are counted in memory and written to the database in batches.

| Scale card | Value |
|---|---|
| Users | 1.15M registered, 430,000 daily active |
| Peak RPS (requests per second) | 48,600 (35,200 edge, 13,400 app) |
| Data size | 410 TB of video, 310 GB database |
| Speed target | API p99 400 ms; start p95 2.5 s; transcode ready p95 under 2 h |
| Monthly cost | $210,000, plus $18,000 festival compute (illustrative) |

> **Related tracks:** [Dead-letter queues: the lost-property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office) · [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless) · [Viral clip counters bloat one PostgreSQL row](#perf-m01/h-q25-viral-clip-counters-bloat-one-postgresql-row) · [Sizing the pool](#db-postgres-scale/h-sizing-the-pool)

## Words you need

| Word | Simple meaning |
|---|---|
| Queue | A list of jobs waiting for a worker |
| Visibility timeout | How long a taken job is hidden from other workers |
| Ack / delete | Tell the queue "the job is done" |
| At-least-once | The queue may give the same job more than once |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| Poison message | A job that fails every time |
| Dead-letter queue (DLQ) | A separate place for jobs that keep failing |
| Lock | "I am changing this row. Others must wait." |
| Connection pool | A small shared set of database connections |
| Lease / heartbeat | A claim that ends soon / a regular "I am alive" signal that renews it |
| Fencing epoch | A number that goes up with each claim, to reject old workers |
| Zombie worker | A worker that froze, lost its claim, then woke up |
| DAG | A set of tasks with an order: some must finish before others start |
| Partition | One slice of a database that holds part of the data |
| Backoff with jitter | Wait longer after each failure, plus a small random delay |

## Previously on Chitra

A short recap of the Onam video problem comes first.

In [Chapter 2](#sc-s2-c2), a per-user token in the CDN cache key gave an Onam video a 3.2% hit ratio. Checking tokens at the edge plus a shield took it to 97.8%, and it has stayed there since.

Since then:

- Chitra grew to 1.15 million users and moved into an office in HSR Layout.
- The last warning, `transcode-jobs` receiving 1.87 messages for every one deleted, was put on the to-do list as "after Utsav".
- ₹10 went into the debt jar, which is now nearly full.
- The one big app is being split. `upload-svc` and `catalog-svc` exist, and `playback-api` creates tokens. Comments moved to their own database in September, and `view-svc` is still a part inside the big app.
- Neha's notebook is on page 97.

## 1 · The scene and the scale numbers

It's festival day one. A countdown is running to the premiere.

**Friday, 17:40 IST. Chitra's new office in HSR Layout. Year 2, October. Chitra Utsav, day one.**

A projector shows the countdown: **01:20:00 to the premiere of "Kaveri"**, the opening film, video `412377`. Film submissions close at 18:00. The jury starts watching at 18:30.

Rajesh is at the cinema hall with the director. Neha is watching the queue screen: "3,140 messages. Oldest nine hours. Autoscaler (adds servers by itself) is at its maximum of 120."

Suresh looks at server CPU: 99% since 09:00. "We are doing as much work as we can. Is it the right work?"

| Metric | Value |
|---|---|
| Registered users / DAU (daily active users) | 1.15M / 430,000 |
| Peak viewers at the same time | **120,000**, of whom 96,000 open `412377` in the first minute |
| Edge RPS | segments 30,000 (120,000 ÷ 4 s) + manifests 1,200 + images 4,000 = **35,200** |
| App RPS | view heartbeats 4,000 (120,000 ÷ 30 s) + home, search and video JSON 6,200 + likes and comments 1,400 + upload API 1,800 = **13,400** |
| Total peak | **48,600 RPS** |
| Read/write (app) | 82:18 (heartbeats and likes are writes) |
| Festival submissions | **2,600 films in 48 hours**: 1,800 in 4K (average 22 minutes, average source 7.4 GB) and 800 in 1080p (average 14 minutes) |
| Transcode time (one worker, five quality levels) | 4K film **55 min**; 1080p film **18 min** |
| Servers | 40 `tx-worker` VMs of 16 vCPU, growing automatically to at most 120 |
| Queue | managed queue `transcode-jobs`: **visibility timeout 20 min**, no heartbeat, **no maximum receive count, no dead-letter queue** |
| Database | Postgres primary, 32 vCPU, plus 2 replicas (read-only copies); PgBouncer (a connection pool tool) in transaction pooling mode with **60 server connections**; database 310 GB |
| Storage | 410 TB (converted copies 190 TB, originals 220 TB) |
| SLOs (promised targets) | API p99 400 ms; start time p95 2.5 s; playback availability 99.9%; new this month: **transcode "ready" p95 under 2 hours** |
| Team | 34 |
| Monthly cost | **$210,000** (illustrative); the festival weekend adds $18,000 of extra converting servers (illustrative) |

**The plan, on paper.**

- 1,800 × 55 + 800 × 18 = **113,400 worker-minutes** of work.
- Forty workers do 2,400 worker-minutes an hour.
- So the festival needs **47 hours** of the normal servers.
- That is tight but fits in 48, and the autoscaler can add up to three times more.

**The business goal.** With Utsav, Rajesh wants to show that Chitra is a place for film-makers. A national newspaper is covering the premiere, three film studios are watching, and the jury cannot judge films it cannot watch.

## 2 · The architecture before it breaks

Follow a film from upload to conversion, step by step.

```mermaid
flowchart LR
  creator["Creators"]
  viewer["Viewers"]
  upload["upload-svc<br/>presigned multipart"]
  store["Object storage<br/>chitra-media"]
  queue["transcode-jobs<br/>visibility 20 min, no DLQ"]
  tx["tx-worker x40 to 120<br/>whole file, 5 rungs"]
  cdn["CDN-A plus shield"]
  mono["Monolith API<br/>video JSON, likes,<br/>view module"]
  bouncer["PgBouncer<br/>transaction mode, 60"]
  pg["Postgres primary<br/>videos row per video"]
  creator --> upload
  upload --> store
  upload -- "complete" --> queue
  queue -- "receive" --> tx
  tx -- "write /v/id/p1" --> store
  viewer -- "segments" --> cdn
  cdn --> store
  viewer -- "/api/videos/id and /api/views" --> mono
  mono --> bouncer
  bouncer --> pg
```

**The transcode path, step by step:**

1. A creator uploads to object storage with signed multipart links (Chapter 1) and tells `upload-svc` it is complete.
2. `upload-svc` sends one message for each video to `transcode-jobs`.
3. A `tx-worker` receives the message. The queue hides it from other workers for the visibility timeout: 20 minutes.
4. The worker converts the whole video into all five quality levels, one after another (55 minutes for 4K). It writes `/v/{id}/p1/…` and deletes the message.
5. If the message is not deleted within 20 minutes, the queue thinks the worker died. It **makes the message visible again** for another worker.

**The view path:**

1. The player sends a heartbeat every 30 seconds. After 30 seconds of watching, `view-svc` (a part of the big app) counts a "qualified view". It runs `UPDATE videos SET views = views + 1`, in its own transaction. Likes update the same row.
2. Every API request, whether a counter write or a home page read, borrows one of PgBouncer's 60 connections for its transaction.

The simple worker code:

```python
# tx_worker/main.py  (written for 14-minute jobs)
while True:
    msg = q.receive(visibility_timeout=1200)   # 20 min
    transcode_all_rungs(msg.video_id)           # 55 min for a 4K film
    q.delete(msg.receipt)                       # by now, two other workers have the same job
```

The simple counter code, unchanged since Chapter 1:

```python
# monolith/views/counting.py
def record_qualified_view(video_id: int) -> None:
    with connection.cursor() as cur:            # autocommit: one transaction per view
        cur.execute("UPDATE videos SET views = views + 1 WHERE id = %s", [video_id])
```

This is what the visibility timeout does to one 4K film:

```text
One 55-min 4K job, visibility timeout 20 min
1 char = 2.5 min
    0       20      40      60      80
W1  |=====================|  ack at 55
W2          |=====================|  75, wasted
W3                  |=====================|  95
```

## 3 · The mistake and the war room

Two problems grow on the same evening. See which earlier choices are behind them.

### The mistake

Two decisions. Both made sense when they were made.

**1. Neha's visibility timeout.** During the move in Chapter 2, 99% of 1080p jobs finished within 14 minutes. So she chose 20: "p99 plus 40%". 4K was only 3% of uploads.

There was no heartbeat, because every job finished in time. There was no maximum receive count, because the default had none and nothing failed. Nobody wrote "jobs take under 20 minutes" anywhere a festival planner would read it.

Some background from the cloud services:

- Amazon SQS (a queue service) uses 30 seconds by default. You can extend it with `ChangeMessageVisibility`. AWS advises a heartbeat that keeps extending it.
- Azure Service Bus's Peek-Lock lock is 1 minute by default, with a 5-minute maximum. So long jobs there must renew the lock.

**2. Meera's counter.** `views = views + 1`, from Chapter 1, is correct. Under READ COMMITTED (Postgres's normal safety level), a second update waits for the first to save.

Then it checks its `WHERE` condition again on the new row and adds its change. No count is lost. The updates just wait in line.

That row had never had more than 40 a second.

The system allowed both:

- No alert on received ÷ deleted (the Chapter 2 ticket was left for later).
- No alert on lock waits.
- A counter that shared database connections with every page read.
- A festival that set its live premiere only one hour after the submission deadline.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 17:40:00 | 3,140 jobs waiting. The oldest has waited 9 h 10 min. Autoscaler at 120 workers (its maximum). Server CPU 99%. |
| 17:52:20 | Alert: `transcode ready p95 > 2h (burn rate 14x)`. (The allowed failure is being used 14 times too fast.) PagerDuty calls Suresh. |
| 18:00:00 | Submissions close. **410 films still show "processing".** The jury cannot watch them. |
| 18:20:00 | Suresh: 340 jobs in progress, but only 118 different `video_id`s. |
| 18:31:00 | One message has `ApproximateReceiveCount 61`: a film student's cut-off `.mov` file that crashes `ffmpeg` at 97%. It has been sent out again every 20 minutes since Thursday 22:11. |
| 18:35:00 | Suresh: "That film has had more viewings by our workers than any human film in the festival. Sixty-one. The jury should give it an award." |
| 18:48:00 | Phase A for the queue begins. |
| 19:00:00 | The premiere countdown reaches zero. 96,000 viewers press play within 60 seconds. |
| 19:00:31 | `pg_stat_activity`: 58 database sessions waiting on locks, all for the same `UPDATE`. PgBouncer `cl_waiting` (waiting clients) 1,940. |
| 19:00:45 | API p99 **9.2 s for every address**. 12% of video starts fail: players get no `/api/videos/412377` data, so they never ask for the playlist. |
| 19:02:10 | **The CEO interrupts.** Rajesh, at the side of the stage with a microphone: "Amma says Kaveri is a black screen. I am literally holding a microphone. Is it buffering? Then it's broken." |
| 19:07:00 | Root cause proven by switching the counter write off and on. |
| 19:09:00 | Phase A: counter writes moved away from the row. |
| 19:12:00 | API p99 210 ms. The premiere is playing. |
| 19:30:00 | Extra copies of `ffmpeg` stopped. |
| 21:30:00 | Jobs waiting: under 40. |

**Effect:** about 35,000 viewers could not start the premiere for 12 minutes. 410 films reached the jury up to 3 h 30 min late. Extra server cost: $18,000 (illustrative).

### The war room

```plaintext
#inc-utsav-day1                                           Friday

[PagerDuty] TRIGGERED  INC-0402  transcode ready p95 > 2h (burn rate 14x)
  service:  transcode-pipeline           urgency: high
  window:   1h burn 14.2x, 5m burn 15.0x  SLO: ready p95 < 2h
  assigned: suresh                       17:52:20 IST
  [Acknowledge]  [Resolve]

suresh           17:53  ack. I am IC. servers maxed at 120 and 99% CPU. we are not short of
                        machines, we are short of finished films. why
neha             17:55  3,140 waiting. oldest 9h10m. average 4K job 55 min
arjun            17:56  and the visibility timeout is?
neha             17:56  20 min. I set it. 1080p p99 was 14.
arjun            17:57  then every 4K film is given out three times. 0, 20, 40.
suresh           18:20  confirmed. 340 in progress, 118 different video_ids. 2.9 copies each
suresh           18:31  also: one message has receive count 61. segfault at 97% every time
suresh           18:35  that film has had more viewings by our workers than any human film
                        in the festival. 61. the jury should give it an award.
suresh           18:40  plan: claim rows so copies are dropped, raise vis timeout, DLQ the bad file.
                        neha owns the worker change, arjun reviews. 19:00 is in 20 min
neha             18:48  claim-row change going to workers
suresh           19:00  ...api p99 4s. 9s. every endpoint. not just videos.
meera            19:01  pg_stat_activity: 58 waiting on Lock. all the same UPDATE. views + 1
rajesh           19:02  Amma says Kaveri is a black screen. I am literally holding a
                        microphone. Is it buffering? Then it's broken.
suresh           19:02  rajesh: we see it. 5 min. make your speech longer if you can
neha             19:04  is it the CDN? the premiere uses the CDN a lot
suresh           19:05  checking, but CDN hit ratio is 98.1%. the failing call is JSON
meera            19:06  PgBouncer: cl_waiting 1,940, sv_active 60, maxwait 8s
suresh           19:07  test: switch views_write off for 30s
meera            19:07  off. cl_waiting 1,940 -> 0 in 2s. p99 190ms
suresh           19:07  on for 10s... 1,600 waiting. off. that is it. the counter is the outage
arjun            19:08  the row is right. the shape is wrong. one row cannot take 1,800/s
suresh           19:09  phase A: redis INCR, write every 10s. meera ships it. go
meera            19:12  live. p99 210ms. players starting
rajesh           19:13  Amma has Kaveri. Starting the speech.
```

## 4 · Live debugging

The team handles two incidents at once. One grows slowly and one hits suddenly.

Two incidents in one evening. One grows slowly from 17:40. The other hits suddenly at 19:00. Graphs first, opinions later.

### Step 1 · Queue: received versus deleted

```plaintext
transcode-jobs · last 12 h (06:00 to 18:00)
  messages received          21,300
  messages deleted            7,180     received ÷ deleted = 2.97
  in flight now                 340
  oldest visible message     9 h 10 min
```

```sql
SELECT count(*) AS in_flight_rows, count(DISTINCT video_id) AS distinct_videos
FROM transcode_jobs WHERE status = 'processing';

 in_flight_rows | distinct_videos
----------------+-----------------
            340 |             118
```

340 jobs in progress cover only 118 films. That is **2.9 copies per film**.

### Step 2 · Worker logs: the 20-minute rhythm

```bash
$ grep 'video_id=412811' /var/log/tx/*.log | grep 'start'
tx-031.log  14:02:07 start video_id=412811 src=2160p rungs=5 receive_count=1
tx-077.log  14:22:09 start video_id=412811 src=2160p rungs=5 receive_count=2
tx-104.log  14:42:10 start video_id=412811 src=2160p rungs=5 receive_count=3
tx-031.log  14:57:31 done  video_id=412811 deleted=true
tx-077.log  15:17:40 done  video_id=412811 deleted=false (message not found)
tx-104.log  15:37:52 done  video_id=412811 deleted=false (message not found)
```

Three workers started the same film, exactly 20 minutes apart. The first deleted the message at 55 minutes. The other two wrote the same output files again and found no message to delete.

### Step 3 · The poison message

```plaintext
$ txctl peek --queue transcode-jobs --id 7f2e…c19
  video_id                 413006   (festival entry, .mov, 2.1 GB)
  ApproximateReceiveCount  61
  first received           Thu 22:11
  last attempt log         frame 38,412 / 39,600 ... Segmentation fault (core dumped)
  every attempt            ends at frame 38,412 after about 50 min
```

A cut-off file with a changing frame rate crashes `ffmpeg` at the same frame every time. The worker dies without deleting the message. The timeout ends, and another worker gets it. 61 × 20 minutes = 20 hours 20 minutes of sending it again, about 50 worker-minutes each time.

> **Wait, why this?** *"Why not just set the visibility timeout to 12 hours and be done with it?"* — Neha
>
> **Reasoning and trade-offs** (Arjun):
> - **A long timeout hides crashes.** The timeout means two things. One is "do not give this to anyone else yet". The other is "if the worker died, give it to someone else". With 12 hours, if a worker dies at minute 3, its film stays hidden for 11 hours 57 minutes. The jury never sees it.
> - **It is still a guess.** A heartbeat checks if the worker is alive instead. The worker extends its claim every minute while it lives, so the claim lasts exactly as long as the work. AWS advises this for SQS. SQS allows at most 12 hours from the first receipt (extending does not reset it). So 12 hours is the upper limit, not a safe default.
> - **Zombies.** A worker can freeze (a memory cleanup pause, a network break), lose its claim, then wake up and write output. A lease with a fencing epoch rejects that late result.
> - **Duplicates still happen.** At-least-once delivery means a repeat can happen even inside the timeout. So the worker must be safe to repeat anyway. Once it is, a long timeout adds little.
> - **Operational cost.** Heartbeats and leases are real code with real tests. A fixed timeout is just one number.
> - *When the other option is better:* a long fixed timeout is fine for a few servers with rare jobs of known length and a person watching. An example: ten nightly reports of 30 to 90 minutes each, where a crash is seen by morning and repeats are cheap.

### Step 4 · Database: who is waiting, and on what?

At 19:00:31, Meera runs:

```sql
SELECT wait_event_type, wait_event, count(*), left(query, 64) AS query
FROM pg_stat_activity
WHERE datname = 'chitra' AND state = 'active'
GROUP BY 1, 2, 4 ORDER BY 3 DESC;

 wait_event_type |  wait_event   | count | query
-----------------+---------------+-------+------------------------------------------------------------
 Lock            | tuple         |    57 | UPDATE "videos_video" SET "views" = "views" + 1 WHERE "id" = 412377
 Lock            | transactionid |     1 | UPDATE "videos_video" SET "views" = "views" + 1 WHERE "id" = 412377
                 |               |     2 | COMMIT
```

Fifty-eight sessions wait for one row. One waits for the current owner to finish (`transactionid`). The other 57 wait behind it for the row's `tuple` lock. In PostgreSQL this is a row lock chain. `pg_locks` shows every waiting session on the same row of `videos_video`: video `412377`.

Each UPDATE holds the row lock until its transaction is saved. Measured during the premiere:

- 0.17 ms to run the statement,
- plus 0.60 ms to write the WAL record (the safety log) to disk,
- = **0.77 ms of lock time for each count**.

So one row can take at most 1 ÷ 0.00077 = **about 1,300 counts a second**. This is a measurement of this hardware and this save time. It is not a fixed PostgreSQL number.

Demand: 96,000 counted views between 19:00:30 and 19:01:30 is 1,600 a second. Add 200 likes a second on the same row: **1,800 a second**. The line for the row grows by 1,800 − 1,300 = **500 a second**.

### Step 5 · PgBouncer: why every endpoint is slow

```plaintext
pgbouncer=# SHOW POOLS;
 database | user  | cl_active | cl_waiting | sv_active | sv_idle | sv_used | maxwait
----------+-------+-----------+------------+-----------+---------+---------+---------
 chitra   | app   |        60 |       1940 |        60 |       0 |       0 |       8
```

In transaction mode, PgBouncer lends a database connection for one transaction. A counter UPDATE that waits for the row lock is still inside its transaction, so it keeps the connection. With 500 new waiting updates a second, all 60 connections are used in 60 ÷ 500 = **0.12 seconds**.

Then every request (home, search, `/api/videos/412377`) waits in `cl_waiting`, the oldest for 8 seconds. No video data means no playlist, so 12% of viewers saw a black screen.

### Step 6 · Proof by toggle

(A toggle is an on/off switch.)

```plaintext
19:07:02  flag views_write_enabled = false
19:07:04  cl_waiting 1,940 -> 0        API p99 9.2 s -> 190 ms
19:07:32  flag views_write_enabled = true
19:07:42  cl_waiting 1,600             API p99 6.1 s
19:07:43  flag views_write_enabled = false   (left off until Phase A)
```

Off: the whole API recovers in two seconds. On: it breaks in ten.

### Red herring: "It's the CDN"

A red herring is a false clue. The CDN is the natural suspect for the biggest premiere Chitra has had. The evidence against it:

```plaintext
CDN-A · 19:00 to 19:05
  request hit ratio      98.1%
  segment TTFB p95       38 ms
  5xx from edge          0.02%
  failing requests       GET api.chitra.app/api/videos/412377   (not media.chitra.app)
```

Players failed before they asked for any video segment. **Ruled out.**

### Red herring: "The autoscaler is broken"

Meera suspected this at 17:45. The evidence against it: it reached its maximum of 120 at 11:20, as planned, with every worker at 99% CPU. But the work given to it was 2.75 times the real work. **Ruled out.** A bigger maximum would only have made copies faster.

### Red herring: "Object storage is throttling"

(Throttling means the service slows you down on purpose.) The evidence against it: zero `503 SlowDown`-style replies all day, and write latency p99 stayed flat at 41 ms. **Ruled out.**

### The root cause

**Two separate faults, in one evening.**

1. **The queue's visibility timeout (20 minutes) was shorter than the job (55 minutes).** There was no heartbeat, no safe-to-repeat claim and no limit on attempts. So every 4K film was converted three times, and a broken file was retried for ever.
2. **The view counter was one row, updated once for each view.** Its lock made the counts wait in line at about 1,300 a second, while 1,800 arrived. The waiting transactions held all 60 pooled connections, which every other page needed.

Server work, Friday 06:00 to 18:00:

| Source | Worker-minutes | Share |
|---|---|---|
| Real work (first copy) | 26,000 | 35% |
| Extra copies (second and third receives) | 45,500 | 61% |
| Broken film (36 receives in this time × about 50 min) | 1,800 | 2% |
| Other (thumbnails, retries after a VM was taken back by the cloud) | 1,500 | 2% |
| **Total** | **74,800** | 100% |

Check:

- There were 104 workers on average over the 12 hours, at most 120.
- 104 × 720 minutes = **74,880 worker-minutes available**. 74,800 were used.
- Extra copies (45,500) ÷ real work (26,000) = 1.75 extra copies for each real one.
- So the servers did **2.75 times** the real work.

## 5 · The two-phase fix

Phase A keeps the festival going. Phase B rebuilds how long jobs and view counts work.

> [!IMPORTANT]
> A queue can deliver a job more than once. Design each worker so a repeat does no harm.

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 18:48 | Workers claim the job row before converting. If the claim changes 0 rows, delete the message and do nothing | If a worker dies, its row stays `processing`. A cleaner task (sweeper) is needed |
| 18:55 | Visibility timeout raised to 3 hours | A job that really crashed now waits 3 hours to be retried |
| 18:58 | At most 5 receives, then the dead-letter queue `transcode-dlq`. The broken film was moved there and its creator got an email | Someone must check this queue by hand, and nobody owns it yet |
| 19:09 | `view-svc` switch: `INCR views:{id}` in Redis (fast memory store). A writer task runs `views = views + delta` every 10 s for each video | Counts are up to 10 s late. If Redis fails over, up to 10 s of views are lost |
| 19:15 | `SET statement_timeout = '2s'` for the counter's database user; a separate PgBouncer pool of 10 for counter writes | Counter writes now fail quickly instead of blocking page reads |
| 19:30 | Stop extra `ffmpeg` processes, found by `video_id` | 6 jobs stopped while writing. Their outputs are deleted and they are queued again |
| 20:00 | The jury gets direct preview links to the original files of the 410 late films | Originals are not converted, so they are slow on phones |

The 18:48 claim is the smallest change that makes copies harmless:

```sql
UPDATE transcode_jobs
   SET status = 'processing', locked_by = %(worker)s, locked_at = now()
 WHERE video_id = %(video_id)s AND status = 'queued'
RETURNING id;
-- 0 rows: someone else already has this film. Delete the message and move on.
```

The 19:09 counter is a Lua script (a small script that runs inside Redis). So "read and reset" happens as one step:

```lua
-- flush_one.lua: KEYS[1] = views:{id}. Returns the delta and resets it to zero.
local v = redis.call('GET', KEYS[1])
if v then redis.call('DEL', KEYS[1]) end
return v
```

The writer task runs it every 10 seconds for each video in a `views:dirty` set (videos with new views). Then it writes `UPDATE videos SET views = views + %s`.

And the separate pool, so counters can never again block page reads:

```ini
; pgbouncer.ini
[databases]
chitra          = host=pg-primary dbname=chitra pool_size=60
chitra_counters = host=pg-primary dbname=chitra pool_size=10
```

By 19:12 the busiest row got only one UPDATE every 10 seconds, and API p99 fell to 210 ms. Meera puts ₹10 in the debt jar for the Redis writer ("it can lose data, and I know it"). The jar is now full: ₹900, ninety planned shortcuts. Arjun gives her a second jar, already labelled.

### Phase B · The permanent fix

This takes eight weeks. Neha owns the orchestrator (the service that plans and tracks tasks). Arjun reviews every line of the lease code.

**Design goals:**

1. Every task is safe to run twice. The second run changes nothing.
2. A dead worker's task comes back in minutes. A slow but living worker keeps its task.
3. A late, zombie worker can never overwrite finished output.
4. Every retry has a limit, a random delay (jitter) and a place to go when it gives up.
5. A 4K film is ready in minutes, not an hour. One slow machine cannot set the finish time.
6. Counters never send a viral video's traffic to one row.
7. Each service owns its data. Nobody else writes to it.

**1. Chunked transcoding as a DAG.**

The `transcode-orchestrator` cuts each video at GOP boundaries (places where a new group of frames starts) into **2-minute chunks**. Netflix describes chunks of "about 30 seconds to a couple of minutes", converted at the same time. The full design is in [the transcoding pipeline as a DAG of retryable steps](#sd-case-video/h-deep-dive-2-the-transcoding-pipeline-as-a-dag-of-retryable-steps). Here are Chitra's numbers.

- A 22-minute 4K film becomes 11 chunks × 5 quality levels = **55 encode tasks** of about 5 minutes each. Each runs in a 4-vCPU task slot, so each 16-vCPU worker runs 4 slots.
- Real time: probe (read the file details) and split 1 minute + encode 5 minutes (all 55 at once). Then stitch (join) and package 3 minutes + verify 2 minutes = **11 minutes**, down from 55.
- Compute goes up: 55 × 5 min × 4 vCPU = 1,100 vCPU-minutes, against 55 × 16 = 880 for the whole file. That is **25% extra** (reading details, start-up, chunk overlap, uploads). It is the price of turning an hour into eleven minutes.

```mermaid
stateDiagram-v2
  [*] --> pending: orchestrator creates task
  pending --> leased: worker claims, epoch plus 1
  leased --> leased: heartbeat every 60 s
  leased --> done: commit with current epoch
  leased --> pending: lease expired, attempt under 5
  leased --> failed: ffmpeg error
  failed --> pending: backoff with jitter, attempt under 5
  failed --> dead: attempt reached 5
  dead --> [*]: to transcode-dlq with ffprobe output
  done --> [*]
```

> **Wait, why this?** *"Why 2-minute chunks? Why not one frame at a time, or keep whole files and add machines?"* — Arjun, testing the idea
>
> **Reasoning and trade-offs** (Neha, with Arjun):
> - **Whole file.** One slow machine, or one taken back by the cloud, sets the film's finish time. A crash at 97% loses 50 minutes. More machines finish more films per hour, but not one film faster.
> - **Tiny chunks.** Each task has a fixed extra cost (read details, start-up, copying files, queue calls). With chunks of a few seconds, that cost is most of the work. Video quality also drops with every forced cut.
> - **Why 2 minutes.** It is sixty 2-second GOPs. It is long enough to keep the extra cost near 25% and quality steady. It is short enough to spread a 22-minute film over 55 slots. The cuts match the 4-second segments, and a crash loses one 5-minute task.
> - **Consistency and cost.** Chunks converted separately can differ a little at the edges, so a verify step checks segment counts and lengths. A DAG needs an orchestrator, a task table, leases and a joining step. Whole-file needs only a queue and a worker.
> - *When the other option is better:* whole-file converting is better for short clips under about 3 minutes. They are already shorter than a couple of chunks, so splitting only adds cost. Most of Chitra's everyday uploads still use that path.

**2. A task table with leases, heartbeats and fencing.**

```sql
CREATE TABLE transcode_tasks (
  job_id       bigint,
  task_key     text,          -- 'enc:720p:chunk07'
  state        text,          -- pending | leased | done | failed | dead
  attempt      int  DEFAULT 0,
  lease_owner  text,
  lease_epoch  bigint DEFAULT 0,
  lease_until  timestamptz,
  output_uri   text,
  PRIMARY KEY (job_id, task_key)
);
```

The queue still sends one message per task. But the table is the source of truth. A worker must **claim the lease** before it converts.

```sql
-- claim: succeeds only if nobody holds a live lease
UPDATE transcode_tasks
   SET state = 'leased', lease_owner = %(worker)s,
       lease_epoch = lease_epoch + 1, attempt = attempt + 1,
       lease_until = now() + interval '5 minutes'
 WHERE job_id = %(job)s AND task_key = %(key)s
   AND (state = 'pending' OR (state = 'leased' AND lease_until < now()))
RETURNING lease_epoch, attempt;
-- 0 rows: done already, or someone else is alive on it. Delete the message.

-- heartbeat: every 60 s, only while we still own the epoch
UPDATE transcode_tasks SET lease_until = now() + interval '5 minutes'
 WHERE job_id = %(job)s AND task_key = %(key)s
   AND state = 'leased' AND lease_epoch = %(epoch)s;
-- 0 rows: the lease is lost. Stop encoding immediately.

-- commit: fenced by the epoch
UPDATE transcode_tasks SET state = 'done', output_uri = %(uri)s
 WHERE job_id = %(job)s AND task_key = %(key)s
   AND state = 'leased' AND lease_epoch = %(epoch)s;
-- 0 rows: a newer attempt owns the task. Our output is discarded.
```

The worker has a separate heartbeat thread. Every 60 seconds it renews the lease and also extends the message's hidden time. If the renewal changes 0 rows, it stops the converter.

A claim that changes 0 rows deletes the message, so a repeated message does no harm. The epoch number is the fencing token from [leader election with a lease plus an epoch](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing).

**3. Idempotent outputs.** Each attempt writes to its own folder: `/v/{id}/p{ver}/_attempts/{task_key}/{epoch}/`. Only the save that passes the epoch check records `output_uri`.

The joining step reads only recorded addresses. A repeat run, or a zombie, writes to a folder that nobody will ever read. Finished video files cannot be damaged. A cleanup rule deletes `_attempts/` after seven days.

**4. Retries with a cap and a dead-letter queue.** Wait longer after each failure, with jitter, and try at most 5 times. Then the task is `dead`.

A message goes to `transcode-dlq` with the `ffprobe` (file details tool) output and the converter log. A quarantine lane (a separate safe path) tries once more with safer `ffmpeg` settings. If that fails, the creator is told which frame is broken.

The media team's on-call person owns the DLQ, with a 24-hour SLO.

**5. Counters that aggregate.**

(Aggregate means add many small counts into one total first.)

```sql
CREATE TABLE video_stats (
  video_id   bigint PRIMARY KEY,
  views      bigint NOT NULL DEFAULT 0,     -- bigint: never 32-bit again
  likes      bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

`views` becomes `bigint` (Neha closes her Chapter 1 ticket with great ceremony; YouTube's 32-bit counter overflowed in 2014). `view-svc` becomes its own service. Each of its 24 pods (running copies) adds counts in memory and writes the totals every 5 seconds:

```python
class Aggregator:
    def __init__(self):
        self.lock, self.pending = threading.Lock(), Counter()

    def record(self, video_id: int, kind: str) -> None:     # 'views' or 'likes'
        with self.lock:
            self.pending[(video_id, kind)] += 1

    def flush(self) -> None:                                 # every 5 s
        with self.lock:
            batch, self.pending = self.pending, Counter()
        rows = merge_by_video(batch)                         # [(video_id, dv, dl), ...]
        rows.sort()                                          # same lock order on every pod
        execute_values(cur, """
            INSERT INTO video_stats (video_id, views, likes) VALUES %s
            ON CONFLICT (video_id) DO UPDATE
               SET views = video_stats.views + EXCLUDED.views,
                   likes = video_stats.likes + EXCLUDED.likes,
                   updated_at = now()""", rows)
```

The busiest row now gets 24 ÷ 5 = **4.8 UPDATEs a second** instead of 1,800. Rows are sorted, so all pods lock them in the same order and cannot deadlock (block each other for ever). If a pod crashes, at most 5 seconds of its counts are lost.

**6. Service boundaries.**

- `upload-svc` owns uploads.
- `transcode-orchestrator` owns jobs, tasks and the DLQ.
- `catalog-svc` owns `videos`, and **nobody else writes it**.
- `playback-svc` owns playlists and tokens.
- `view-svc` owns `video_stats`.

Each has its own PgBouncer pool. So a lock problem in one service cannot use up another's connections.

**7. Comments stay where they moved in September:** Azure Cosmos DB for NoSQL, container `comments`, partition key `/videoId`. All comments for one video are in one logical partition.

So "latest 20 for this video" is a cheap query on one partition. The biggest video is far below the 20 GB limit for one logical partition. It worked during the festival. It is a good decision today.

> **Why Cosmos DB for comments, and not PostgreSQL?** The page always asks the same question: the latest 20 for one video. No join, one key. PostgreSQL can store comments too, but one server takes all the writes, and views and likes are there already. Cosmos DB splits the data over machines by itself. **I'd change when** reports must join comments with other tables every day. [Duel in detail](#why-cosmos/h-cosmos-db-or-postgresql)

### The architecture after the fix

```mermaid
flowchart LR
  creator["Creators"]
  viewer["Viewers"]
  upload["upload-svc"]
  store["Object storage<br/>p ver and _attempts"]
  orch["transcode-orchestrator<br/>DAG, leases, epochs"]
  tq["Task queue"]
  dlq["transcode-dlq<br/>owned, 24 h SLO"]
  tx["tx-workers<br/>4 task slots each"]
  catalog["catalog-svc<br/>owns videos"]
  playback["playback-svc"]
  views["view-svc x24<br/>aggregate, flush 5 s"]
  pg["Postgres plus PgBouncer<br/>pool per service"]
  cosmos["Cosmos DB comments<br/>key /videoId"]
  creator --> upload
  upload --> store
  upload --> orch
  orch --> tq
  tq --> tx
  tx -- "after 5 attempts" --> dlq
  tx --> store
  orch --> catalog
  viewer --> playback
  playback --> catalog
  viewer -- "heartbeats" --> views
  catalog --> pg
  views --> pg
  viewer -- "comments" --> cosmos
```

A zombie worker meets the fence:

```mermaid
sequenceDiagram
  participant W1 as Worker 1
  participant DB as transcode_tasks
  participant W2 as Worker 2
  participant S as Object storage
  W1->>DB: claim enc 720p chunk07, epoch becomes 4
  W1->>S: encode to _attempts chunk07 epoch 4
  Note over W1: GC pause and network drop, 6 minutes
  DB->>DB: lease_until passes, no heartbeat
  W2->>DB: claim, lease expired, epoch becomes 5
  W2->>S: encode to _attempts chunk07 epoch 5
  W2->>DB: commit with epoch 5, 1 row, done
  W1->>DB: heartbeat with epoch 4, 0 rows
  Note over W1: lease lost, stop encoding
  W1->>DB: late commit with epoch 4, 0 rows, rejected
  Note over S: epoch 4 output is never read, lifecycle deletes it
```

**Practice tests, ten weeks later.** There were two.

- **Transcode:** they replayed the busiest six hours of the festival on 80 workers, 320 task slots. That was 430 films from 12:00 to 18:00: 300 in 4K, 130 in 1080p. They added four broken files on purpose.
  - Duplicate ratio **1.00** (no extra copies).
  - Most attempts for one task: **3**.
  - **4 films** in the DLQ: the four added on purpose.
  - 4K ready p95 **19 minutes**.
  - All done in 5 hours 10 minutes. The old design would have needed 10.8 hours on the same servers.
- **Counter:** 5,000 test counted views a second on one video. API p99 **160 ms**, `cl_waiting` **0**, 4.8 UPDATEs a second on the busy row.

## 6 · Wait, why this? Rapid-fire questions

The team asks why they chose these fixes over simpler ones.

### Q1. Why a dead-letter queue instead of retrying until it works?

*Suresh asked this. He has heard "it will work in the end" before.*

**Reasoning and trade-offs:** Short-lived failures (a VM taken back by the cloud, a storage timeout) work on a retry. A poison job fails the same way every time: frame 38,412, all 61 attempts. Retrying it wastes capacity for ever (50 worker-minutes every 20 minutes here).

It also hides, because a retried job looks "in progress" on every screen.

A limit of 5 attempts, with waiting and jitter, catches almost all short-lived failures. The DLQ is like a lost-property office: the job is kept, with evidence, for a person or a quarantine lane. The costs:

- The DLQ needs an owner and an SLO. Without them it is just a slower way to lose work.
- A long outage can use up all attempts for a short-lived failure. A redrive button (send again) fixes that.

Retrying for ever is better only when failures are surely short-lived and retries have limits. An example is resending a message to a partner whose address is briefly down, with waits up to an hour and a total time limit.

### Q2. Why aggregate in memory? A sharded counter table would be durable on every increment.

*Neha asked this. She read about sharded counters on the train home.*

**Reasoning and trade-offs:** A sharded counter splits one counter into, say, 64 rows. Each count updates a random row, and reading adds all 64 together. Lock waiting is divided by 64 (the one-row limit of 1,300 a second becomes about 83,000, if the database can handle it). Every count is safe on disk once saved.

But it is still one transaction, one disk write and one pooled connection for each view, all on the main database. Reading needs a sum of 64 rows, so you would store the total anyway.

Aggregating turns 1,800 counts a second into 4.8 UPDATEs, about 375 times fewer saves. The cost is safety and freshness: a crashed pod loses up to 5 seconds of its counts, and counts are 5 seconds late.

View counts are not exact by nature, and fake views are filtered later, so this is an easy choice. The split table is better when you must not lose even one count and need it recorded at once. Examples are billing counts, ads you charge for, and stock or quota amounts.

### Q3. Why do view counts lag by five seconds now? The old ones were instant.

*Rajesh asked this. He refreshes the count during premieres.*

**Reasoning and trade-offs:** "Instant" cost a row lock for every view. At the premiere that lock took down the whole API, including the page that shows the count. Exact live counting of 1,800 views a second on one video means 1,800 saves a second, one after another, on one row.

That is more than this hardware can do, and wasteful even if it could.

Nobody notices a 5-second delay on a number that grows by thousands a minute, and the screen can fill in the steps. The count is now exact within 5 seconds (and up to 5 seconds can be lost if a pod crashes).

The viewer's heartbeat returns in a millisecond instead of waiting for a lock. Cost goes down. Exact, immediate counts are needed for money: a wallet balance, seats sold, ads billed.

There, every count must be saved and visible before you say yes.

### Q4. Why split into services now? Why not two years ago, or two years from now?

*Meera asked this. She wrote the big app and likes it.*

**Reasoning and trade-offs:** Two years ago, Chitra was five people who could keep all the code in their heads. Services would have added network calls, release pipelines and API agreements with nobody to own them.

That is a lot of process with no benefit. Now 34 people in four teams get in each other's way when they change the database. And a counter that nobody called important took down playback, because both shared one process and one connection pool.

Splitting along the parts that failed gives each service its own pool, releases, SLO and owner. So the next counter problem stays in `view-svc`. The costs are real: network delay, new kinds of failure between services, database joins that become API calls, and more on-call rotas.

Split by ownership and by what can fail together, not by every noun.

One big app is still better while one team can understand it all. It is also better when the parts need the same kind of scaling. And when a failure in one part has never yet taken down another. Then, clear modules inside one app give most of the benefit at a much lower cost.

## 7 · The cliffhanger

The festival ends. Listen for what comes next.

**Sunday, 22:00. The last night of Chitra Utsav. A rooftop in Koramangala.**

The jury had watched all 2,600 films by Saturday night. "Kaveri" won the audience award with 1.4 million views, counted ten seconds late and exactly right. The film student saved the file again and came third. Suresh has asked for a signed poster.

Suresh is half at the party and half on his phone. He scrolls past the counter writer (green) and `transcode-jobs` (green, received ÷ deleted back to 1.02). He stops at the comments database.

```plaintext
comments (Cosmos DB) · Sunday 22:00 · partition key /videoId
  total RU/s provisioned      60,000   overall normalised use  14%
  PartitionKeyRangeId 3       normalised use 100%   (5-min window)
  top logical key             412377   7.4 GB   9,600 RU/s
  HTTP 429 (range 3)          3.8%
```

The database (measured in RU/s, its unit of work per second) is 86% free overall. But one physical partition is at 100%. Its busiest logical key is "Kaveri": the premiere's comment wall, open all weekend. It holds 7.4 GB and uses 9,600 RU/s, with HTTP 429 errors (too many requests) on that range.

He takes a screenshot and sends it to the comments team with one line: "Is 9,600 close to anything?" A reply comes a minute later, from someone also at the party: "Utsav spike, probably short-lived. Ticket filed."

On stage, Rajesh introduces a woman with a printed event plan. "This is **Divya**. Until last month she negotiated sports rights. From tomorrow she is our Head of Live Events and Partnerships. Next year we don't upload highlights. We go live."

Divya takes the microphone. "Rights are a promise to everyone watching," she says. "So, yes, we go live. And we go to ten million users first."

Arjun, at the back, says quietly to Neha: "Ten million users. Find out what 9,600 is close to."

Neha opens her notebook to page 131 and writes: *Cosmos DB. One logical partition. RU/s limit?*

**→ Next: [Chapter 4 · The partition that went viral](#sc-s2-c4)**

## The maths, step by step

This section works out job copies, server time and the busy row.

**1. Peak traffic.**

- Edge: 120,000 ÷ 4 = 30,000 + 1,200 + 4,000 = **35,200/s**.
- App: 120,000 ÷ 30 = 4,000 + 6,200 + 1,400 + 1,800 = **13,400/s**.
- Total **48,600 RPS**.

**2. Copies per job.**

- Visibility timeout 20 minutes, job 55 minutes, no heartbeat.
- The job is received at 0, 20 and 40 minutes. The next would be at 60, but the first worker deletes it at 55.
- So there are **3 copies**.
- The second finishes at 20 + 55 = 75, the third at 40 + 55 = 95. Both find nothing to delete.
- 1080p jobs (18 minutes) finish within 20, so there is one copy.

**3. Work needed against work done.**

- Needed: 1,800 × 55 + 800 × 18 = 99,000 + 14,400 = **113,400 worker-minutes**.
- Done: 1,800 × 3 × 55 + 800 × 18 = 297,000 + 14,400 = **311,400 worker-minutes**.
- Ratio: 311,400 ÷ 113,400 = **2.75**.

**4. Server time.**

- 40 × 60 = 2,400 worker-minutes an hour.
- Needed: 113,400 ÷ 2,400 = **47.25 hours**.
- With copies: 311,400 ÷ 2,400 = **about 130 hours**.
- Even with 120 workers: 311,400 ÷ 7,200 = **43.25 hours**, and most films arrive in the last 12.

**5. Queue ratios.** 21,300 ÷ 7,180 = **2.97** receives for each delete. 340 ÷ 118 = **2.88**, about 2.9 copies per film in progress.

**6. Checking the sources of work.**

- 26,000 + 45,500 + 1,800 + 1,500 = **74,800**.
- Available: 104 × 720 = **74,880**.
- Broken file in this time: 720 ÷ 20 = 36 receives × 50 = **1,800**.
- Since it was first taken: 61 × 20 minutes = 1,220 minutes = 20 h 20 min, so from Thursday 22:11 to Friday 18:31.

**7. The busy row.**

- 96,000 ÷ 60 = **1,600/s** + 200 likes = **1,800/s**.
- Lock time 0.17 + 0.60 = **0.77 ms**.
- Limit 1 ÷ 0.00077 = **about 1,300/s**.
- The line grows by **500/s**.
- The pool is full in 60 ÷ 500 = **0.12 s**.

**8. Chunked converting.**

- 22 ÷ 2 = 11 chunks × 5 levels = **55 tasks**.
- Real time 1 + 5 + 3 + 2 = **11 minutes**.
- Compute 55 × 5 × 4 = **1,100 vCPU-minutes**, against 55 × 16 = **880**. That is 1.25 times as much.

**9. Counter writes.** 24 pods ÷ 5 s = **4.8 UPDATEs/s** on the busiest row. 1,800 ÷ 4.8 = **375 times** fewer saves.

**10. The practice test.**

- New design: 300 × 1,100 + 130 × (18 × 16 × 1.25 = 360) = **376,800 vCPU-minutes**.
- Available in 6 hours: 80 × 16 × 360 = **460,800**. So the servers were 82% busy.
- Old design: 300 × 3 × 55 + 130 × 18 = **51,840 worker-minutes** ÷ 80 = **10.8 hours**.

## In plain English

The same two problems are retold at a temple food counter.

Imagine the prasad (temple food) counter on a festival day. Orders go on a token board. There is one rule: a ticket that has been up for 20 minutes goes back up for the next free cook, "in case the cook forgot".

- Most orders take 10 minutes, so the rule never mattered.
- Then a family orders a feast that takes 55 minutes.
- At minute 20 a second cook starts the same feast. At minute 40, a third cook starts it.
- Forty other orders wait.
- One ticket is for a dish that always burns at the last step. It has been cooked and burnt sixty-one times.
- And at the front, a priest rings a bell once for every visitor, and the whole queue waits for each ring.

The fix:

- A cook writes their name and a number on the ticket, and renews it every few minutes.
- The ticket goes back only if the name is not renewed.
- Only the cook with the newest number may hand over the dish.
- After five tries, burnt dishes go to the head cook.
- The priest counts in his head and rings once every five seconds with the total.

Where this example does not fit: cooks can see each other and would notice two people making one feast. Workers cannot. A worker frozen for six minutes does not know it was frozen. That is why the database must check the number. We cannot trust good manners.

## Edge cases and exceptions

These are the harder cases for queues, leases and counters.

- **A database failover can end every lease at once.** (A failover means the database switches to a backup server.) `lease_until` uses the database clock, so differences between worker clocks do not matter. But every task is claimed again. Fencing keeps this safe, not cheap.
- **A heartbeat thread can keep going while the converter is stuck.** If `ffmpeg` hangs but the heartbeat keeps renewing, the task never times out. Heartbeats must check progress (frames converted since the last beat), not only that the worker is alive.
- **The same bug in Kafka** (a message streaming system). A long job inside the poll loop takes longer than `max.poll.interval.ms` (5 minutes by default). The consumer is marked as failed, and another one processes its records again.
- **The in-memory counter loses up to 5 seconds** of one pod's counts if it crashes. Counts are not exact until written. Do not use it for anything you charge money for.
- **Writes can still collide** for a moment on busy rows. Spread out the write times with random delay, and keep the sorted lock order.
- **Chunk edges can show** small changes in quality that length checks miss. They need checks of how the picture looks.
- **`/videoId` as a partition key** keeps one video's comments together. That is exactly why one viral video's comments become one very busy partition. Today's 3.8% of 429 errors is a warning, not yet an incident.

## How to use this in an interview

Here's how to explain job queues and busy counters in an interview.

This is the deep part of a video design question: the converting pipeline and view counting. Interviewers check whether you wrongly believe in exactly-once delivery, and whether you notice that a counter is a hot key (one very busy item).

**Things to say:**

1. "Queues deliver at least once. I make the worker safe to repeat. It uses a safe claim, a lease with a heartbeat, a fencing epoch when saving, and a separate output folder for each attempt."
2. "Every retry has a limit, waiting with jitter, and a dead-letter queue with an owner."
3. "I split long videos into chunks of about 2 minutes at GOP boundaries and convert them as a DAG, so the time does not depend on one machine."
4. "View counts do not update one row for every view. I add them up in memory or in a stream and write the totals. A single row can take only about one divided by its lock time."
5. "Separate connection pools for each kind of work, so a counter cannot block page reads."

| Red flag | Strong answer |
|---|---|
| "The queue gives us exactly-once delivery." | "It is at-least-once. Repeats are normal. The worker claims safely and saves with a fencing epoch." |
| "Views are `UPDATE videos SET views = views + 1`." | "That makes everyone wait for one row, at about one over lock time. I would add counts up and write totals, or split the counter if every count must be safe on disk." |
| "Failed jobs are retried until they succeed." | "Five attempts with waiting and jitter, then a DLQ with the evidence attached and an owner with an SLO." |

**Bar-raiser follow-up** (a harder question to test you). *"Your lease is 5 minutes with a heartbeat every 60 seconds. A worker stalls for 6 minutes. Another worker takes the task and finishes. Then the first worker wakes up and uploads its output to the same final path. What goes wrong, and how does your design prevent it?"*

**Answer:** If it wrote to the final path, the old worker would replace a correct chunk with a maybe incomplete one. Nobody would notice until viewers saw glitches. Two things stop this.

- First, every attempt writes only to its own folder, `_attempts/{task_key}/{epoch}/`. So the old worker cannot touch the saved output.
- Second, saving is fenced: `UPDATE … WHERE lease_epoch = %(epoch)s` changes 0 rows for the old epoch. So its address is never recorded, and the joining step reads only recorded addresses.

Its heartbeat also changes 0 rows when it wakes, so it stops converting. The general rule: a lease tells a worker when to stop. A fencing token makes sure it does not matter if it does not stop.

## Mini-challenges

Test yourself with these problems, then check the answers.

> **Mini-challenge:** A team learns from Chitra's festival and raises its visibility timeout from 20 to 30 minutes, without adding a heartbeat. Their 4K jobs still take 55 minutes. How many times is each 4K job delivered, and at what minutes? How much extra work does that leave for 1,800 films? Is 30 minutes better or worse than 20, and what is the real fix?

<details><summary>Answer</summary>

A job is received again when the timeout ends without a delete.

- Minute 0: worker 1.
- Minute 30: worker 2, because worker 1 has not finished.
- Worker 1 finishes and deletes at 55, before the next end at 60. So there is no third copy.

That is **2 copies** for each 4K job.

Work: 1,800 × 2 × 55 = 198,000 worker-minutes, against 99,000 needed. So 99,000 worker-minutes of extra work. That is half of the old 198,000 of waste (297,000 − 99,000).

It is better, but it only moves the guess. A 61-minute job gets 3 copies again, and a crashed worker's job waits 30 minutes. The real fix is a heartbeat, a safe claim and a fencing epoch when saving.

</details>

> **Mini-challenge:** At the premiere, each counter UPDATE holds the row lock for 0.77 ms: 0.17 ms to run plus 0.60 ms to write to disk. The row gets 1,800 updates a second. PgBouncer has 60 connections, shared with every other page. What is the row's limit? How fast does the waiting line grow? How long until no connections are left? What would halving the disk write time do?

<details><summary>Answer</summary>

Limit: 1 ÷ 0.00077 s = 1,298.7, about **1,300 updates a second**.

The line grows by 1,800 − 1,300 = **500 a second**.

Each waiting update keeps a connection. So 60 connections are used in 60 ÷ 500 = **0.12 seconds**, and every other page waits behind them.

If the disk write takes half the time (0.30 ms), the lock time is 0.17 + 0.30 = 0.47 ms. The limit is 1 ÷ 0.00047 = about 2,128 a second. That only just covers 1,800 (about 85% busy, with long waits), and a premiere with 2,500 a second breaks it again.

Tuning raises the limit. Adding counts up first (4.8 updates a second) takes the row out of the busy path.

</details>

> **Mini-challenge:** After Phase B, a 22-minute 4K film is split into 2-minute chunks and converted at five quality levels. Each task takes about 5 minutes in one task slot. Probe and split take 1 minute, stitch and package 3 minutes, and verify 2 minutes. If only 40 task slots are free when the film arrives, how long is the converting step, and what is the film's total real time?

<details><summary>Answer</summary>

Tasks: 22 ÷ 2 = 11 chunks × 5 levels = **55 tasks**.

With 40 free slots, the first group runs 40 tasks in 5 minutes. The other 15 run in a second group of 5 minutes. 55 ÷ 40 = 1.375, rounded up to **2 groups × 5 = 10 minutes** for converting. (With 55 or more free slots it would be one group, 5 minutes.)

Total real time: 1 + 10 + 3 + 2 = **16 minutes**. Compare 55 minutes for the whole file on one worker, and up to 95 minutes for the wasted third copy in the old design.

</details>

## Check your understanding

1. **What does a queue's visibility timeout do, and what happens when a message isn't deleted before it expires?**

<details><summary>Answer</summary>

When a worker receives a message, the queue hides it from other workers for the visibility timeout. If the worker deletes it in time, it is gone. If not, the queue thinks the worker failed and makes the message visible again, so another worker gets it.

Delivery is at-least-once: even within the timeout, a message can sometimes arrive twice.

</details>

2. **Under PostgreSQL READ COMMITTED, what happens when two transactions run `UPDATE videos SET views = views + 1` on the same row at once?**

<details><summary>Answer</summary>

The second waits for the first to save or cancel. Then it checks its `WHERE` condition again on the new row and adds 1 to that. No count is lost, so the number is correct. But the updates run one at a time: the row can handle at most about one update per lock time.

</details>

3. **What happens if a worker's heartbeat thread keeps renewing its lease while `ffmpeg` itself has hung?**

<details><summary>Answer</summary>

The lease never ends, so the task is never given to another worker, and the film is stuck as long as the hang lasts. A living heartbeat does not mean the work is moving. The heartbeat should report progress (frames converted since the last beat).

If progress stops for a few minutes, it should stop renewing or stop the converter.

</details>

4. **What happens if Chitra adds a DLQ after 5 attempts but nobody owns it?**

<details><summary>Answer</summary>

Broken jobs stop wasting capacity, which is good. But the films in the DLQ are never processed, and nobody notices. Creators see "processing" for ever, and a festival film could miss judging without anyone knowing.

A DLQ needs an owner, an SLO, alerts on number and age of jobs, evidence with each message, and a way to send jobs again after a fix.

</details>

5. **For counting paid ad impressions that you invoice advertisers for, would you use in-memory aggregation or a sharded counter table? Why?**

<details><summary>Answer</summary>

A sharded counter table, or a log of events that is only added to and totalled later. Counts you charge for must not be lost, and in-memory adding can lose up to one write interval if a pod crashes.

Splitting the counter into, say, 64 rows spreads the lock waiting, and every count is safe once saved. Views can lose a little. Bills cannot.

</details>

6. **A two-person start-up runs 200 transcode jobs a day, each under 5 minutes. Would you build a chunked DAG with leases and fencing? Why or why not?**

<details><summary>Answer</summary>

No. Short jobs finish well inside any sensible visibility timeout, and a repeat costs a few minutes. Two people cannot afford to look after an orchestrator, a task table and lease code. Use a managed queue with a timeout well above the longest job, a safe claim, a limit on receives and a DLQ.

Build the DAG when job length or speed targets require it.

</details>

7. **A 4K festival film takes 55 minutes and the visibility timeout is 20 minutes, with no heartbeat. How many copies run, and how many worker-minutes are wasted per film?**

<details><summary>Answer</summary>

It is received at 0, 20 and 40 minutes. The first worker deletes at 55, before the next end at 60. So there are 3 copies: 3 × 55 = 165 worker-minutes for 55 minutes of real work.

That is 110 wasted per film. Across 1,800 films, that is 198,000 wasted worker-minutes. That is why the servers needed 130 hours instead of 47.

</details>

8. **View-svc has 24 pods, each flushing deltas every 5 seconds. During a premiere with 1,800 increments a second on one video, how many UPDATEs a second hit that video's row, and by what factor has contention fallen?**

<details><summary>Answer</summary>

Each pod writes the busy row at most once per write round, so 24 ÷ 5 = 4.8 UPDATEs a second. Compared with 1,800 a second, that is 1,800 ÷ 4.8 = 375 times fewer row locks and saves. It is far below the row's measured limit of about 1,300 a second.

</details>

## Key takeaways

- **Queues deliver at least once.** Design the worker so a repeat does no harm: safe claims, leases, fencing epochs, a separate output for each attempt.
- **A timeout is a guess about job length. A heartbeat checks if the worker is alive.** Never let a fixed timeout be shorter than your longest job.
- **Every retry needs a limit, jitter and a place to go.** A dead-letter queue with an owner is the lost-property office for broken jobs.
- **One row can take about one divided by its lock time.** Counters for viral content add up first. They do not update one row for each event.
- **Shared pools spread failures.** Give each kind of work its own connection pool, so a counter cannot take playback down.
- **Split long work into chunks.** A DAG of short tasks that can be retried makes things faster and each failure cheaper.
- **Split services by ownership and by what fails together**, once one part has shown it can take down another.

## What next?

- **Next:** [Chapter 4 · The partition that went viral](#sc-s2-c4). It has ten million users and a super raid in a kabaddi match (a sport). It also has a comments partition key that puts one video's whole audience on one partition.
- **Deep dive:**
  - [The transcoding pipeline as a DAG of retryable steps](#sd-case-video/h-deep-dive-2-the-transcoding-pipeline-as-a-dag-of-retryable-steps)
  - [Why "just retry" turns into an infinite loop](#messaging-failures/h-why-just-retry-turns-into-an-infinite-loop)
  - [Counting views at 100,000 per second](#sd-case-video/h-deep-dive-8-counting-views-at-100-000-per-second)
  - [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets)
- **Challenge the team:**
  - Your lease table is in the same Postgres as the video catalogue. During a database failover, every lease ends at once. What happens to all the festival's running tasks, and is that acceptable?
  - If view counts must be exact in the end, to pay creators, how would you check the 5-second in-memory counts against a safe record on disk?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [Series map](#sc-story)

## Sources

- Amazon SQS visibility timeout: https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html
- Azure Service Bus message transfers, locks and settlement: https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-transfers-locks-settlement
- Kafka consumer configuration: https://docs.confluent.io/platform/current/installation/configuration/consumer-configs.html
- Netflix video encoding at scale, InfoQ 2021: https://www.infoq.com/presentations/video-encoding-netflix
- PostgreSQL explicit locking: https://www.postgresql.org/docs/current/explicit-locking.html
- PostgreSQL transaction isolation: https://www.postgresql.org/docs/current/transaction-iso.html
- PgBouncer configuration: https://www.pgbouncer.org/config.html
- Azure Cosmos DB partitioning: https://learn.microsoft.com/en-us/azure/cosmos-db/partitioning-overview
- YouTube's 32-bit view counter and "Gangnam Style" (2014): https://www.pbs.org/newshour/arts/gangnam-style-music-video-exceeds-youtubes-view-limit
