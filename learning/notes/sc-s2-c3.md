---
title: Chitra · Ch 3 · Utsav, three times over
track: The Scale Chronicles
date: 2026-12-15
summary: On festival night a 20-minute queue visibility timeout hands every 55-minute 4K film to three workers and a poison file to sixty-one, while a premiere's view counter turns one Postgres row into a lock queue that eats the whole connection pool, and Chitra learns to make jobs safe to repeat and counters safe to aggregate.
---

## In short

Chitra is hosting its first film festival. Transcode jobs come from a managed queue whose visibility timeout is 20 minutes, set when the slowest jobs took 14. A 4K festival film takes 55 minutes, so the queue hands it to a second worker at minute 20 and a third at minute 40. The fleet does 2.75 times the real work, and 410 films miss the jury's deadline. A truncated file that crashes `ffmpeg` at 97% has been redelivered 61 times. Then the premiere starts: 96,000 people press play in one minute, and every qualified view runs `UPDATE videos SET views = views + 1` on the same row. The row serialises at about 1,300 updates a second against 1,800 of demand, waiting transactions fill the 60-connection pool in a tenth of a second, and every API call stalls. The fix: claim jobs idempotently, add a dead-letter queue, then chunk transcoding into a DAG of leased, fenced tasks, and count views in memory with periodic deltas.

| Scale card | Value |
|---|---|
| Users | 1.15M registered, 430,000 daily active |
| Peak RPS | 48,600 (35,200 edge, 13,400 app) |
| Data size | 410 TB of video, 310 GB database |
| Latency target | API p99 400 ms; start p95 2.5 s; transcode ready p95 under 2 h |
| Monthly cost | $210,000, plus $18,000 festival compute (illustrative) |

**You'll learn:**

- why a visibility timeout shorter than a job turns at-least-once delivery into guaranteed duplicate work;
- how a poison message retries for ever, and why every retry needs a cap and a dead-letter queue;
- why `views = views + 1` is correct and still takes the site down, and how lock hold time sets a row's ceiling;
- how one hot row exhausts a shared connection pool for every endpoint;
- leases with heartbeats, fencing epochs and idempotent outputs for a chunked transcode DAG;
- counter aggregation, and when to split a monolith into services.

> **Related tracks:** [Dead-letter queues: the lost-property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office) · [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless) · [Viral clip counters bloat one PostgreSQL row](#perf-m01/h-q25-viral-clip-counters-bloat-one-postgresql-row) · [Sizing the pool](#db-postgres-scale/h-sizing-the-pool)

## Previously on Chitra

In [Chapter 2](#sc-s2-c2), a per-user token in the CDN cache key turned an Onam video into a 3.2% hit ratio; edge token validation and a shield took it to 97.8%, and it has held since. Chitra grew to 1.15 million users and moved into an office in HSR Layout. The warning on the last panel, `transcode-jobs` receiving 1.87 messages for every one deleted, went on the backlog as "after Utsav", and ₹10 went into a debt jar that is now nearly full. The monolith is being carved: `upload-svc` and `catalog-svc` exist, `playback-api` mints tokens, comments moved to their own store in September, and `view-svc` is still a module inside the monolith. Pavitra's notebook is on page 97.

## 1 · The scene and the scale numbers

**Friday, 17:40 IST. Chitra's new office in HSR Layout. Year 2, October. Chitra Utsav, day one.**

A projector shows the countdown: **01:20:00 to the premiere of "Kaveri"**, the opening film, video `412377`. Submissions close at 18:00; the jury starts previewing at 18:30.

Gokul is at the cinema hall with the director. Pavitra, at the queue dashboard: "3,140 messages. Oldest nine hours. Autoscaler at its max of 120."

Murali looks at fleet CPU: 99% since 09:00. "We're doing as much work as we can. Is it the right work?"

| Metric | Value |
|---|---|
| Registered users / DAU | 1.15M / 430,000 |
| Peak concurrent viewers | **120,000**, of whom 96,000 open `412377` in the first minute |
| Edge RPS | segments 30,000 (120,000 ÷ 4 s) + manifests 1,200 + images 4,000 = **35,200** |
| App RPS | view heartbeats 4,000 (120,000 ÷ 30 s) + home, search and video JSON 6,200 + likes and comments 1,400 + upload API 1,800 = **13,400** |
| Total peak | **48,600 RPS** |
| Read/write (app) | 82:18 (heartbeats and likes are writes) |
| Festival submissions | **2,600 films in 48 hours**: 1,800 in 4K (average 22 minutes, average source 7.4 GB) and 800 in 1080p (average 14 minutes) |
| Transcode time (one worker, five-rung ladder) | 4K film **55 min**; 1080p film **18 min** |
| Fleet | 40 `tx-worker` VMs of 16 vCPU, autoscaling to a maximum of 120 |
| Queue | managed queue `transcode-jobs`: **visibility timeout 20 min**, no heartbeat, **no maximum receive count, no dead-letter queue** |
| Database | Postgres primary, 32 vCPU, plus 2 replicas; PgBouncer in transaction pooling mode with **60 server connections**; database 310 GB |
| Storage | 410 TB (renditions 190 TB, originals 220 TB) |
| SLOs | API p99 400 ms; start time p95 2.5 s; playback availability 99.9%; new this month: **transcode "ready" p95 under 2 hours** |
| Team | 34 |
| Monthly cost | **$210,000** (illustrative); the festival weekend adds $18,000 of extra transcode compute (illustrative) |

**The plan, on paper.** 1,800 × 55 + 800 × 18 = **113,400 worker-minutes**. Forty workers deliver 2,400 an hour, so the festival needs **47 hours** of the base fleet: tight but inside 48, and the autoscaler can triple it.

**The business goal.** Utsav is Gokul's bet that Chitra is a place for film-makers. A national newspaper is covering the premiere, three studios are watching, and the jury cannot judge films it cannot watch.

## 2 · The architecture before it breaks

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

1. A creator uploads to object storage with presigned multipart URLs (Chapter 1) and calls complete on `upload-svc`.
2. `upload-svc` sends one message per video to `transcode-jobs`.
3. A `tx-worker` receives the message. The queue hides it from other workers for the visibility timeout: 20 minutes.
4. The worker encodes all five rungs of the whole source, one after another (55 minutes for 4K), writes `/v/{id}/p1/…` and deletes the message.
5. If the message is not deleted within 20 minutes, the queue assumes the worker died and **makes it visible again** for another worker.

**The view path:**

1. Players send a heartbeat every 30 seconds; after 30 seconds of watching, `view-svc` (a monolith module) counts a "qualified view" with `UPDATE videos SET views = views + 1`, in its own transaction. Likes update the same row.
2. Every API request, counter write or home-page read, borrows one of PgBouncer's 60 server connections for its transaction.

The naive worker:

```python
# tx_worker/main.py  (written for 14-minute jobs)
while True:
    msg = q.receive(visibility_timeout=1200)   # 20 min
    transcode_all_rungs(msg.video_id)           # 55 min for a 4K film
    q.delete(msg.receipt)                       # by now, two other workers have the same job
```

The naive counter, unchanged since Chapter 1:

```python
# monolith/views/counting.py
def record_qualified_view(video_id: int) -> None:
    with connection.cursor() as cur:            # autocommit: one transaction per view
        cur.execute("UPDATE videos SET views = views + 1 WHERE id = %s", [video_id])
```

What the visibility timeout does to one 4K film:

```text
One 55-min 4K job, visibility timeout 20 min
1 char = 2.5 min
    0       20      40      60      80
W1  |=====================|  ack at 55
W2          |=====================|  75, wasted
W3                  |=====================|  95
```

## 3 · The mistake and the war room

### The mistake

Two decisions, both reasonable when they were made.

**1. Pavitra's visibility timeout.** During the Chapter 2 migration, the slowest 1080p job took 14 minutes at p99, so she chose 20: "p99 plus 40%". 4K was 3% of uploads. No heartbeat, because every job finished inside the timeout; no maximum receive count, because the default had none and nothing failed. Nobody wrote down "jobs take under 20 minutes" where a festival planner would read it.

For context: Amazon SQS defaults to 30 seconds, extendable with `ChangeMessageVisibility`, and AWS recommends a heartbeat that keeps extending it. Azure Service Bus's Peek-Lock lock defaults to 1 minute with a 5-minute maximum, so long jobs there need lock renewal by design.

**2. Sharada's counter.** `views = views + 1`, from Chapter 1, is correct: under READ COMMITTED a second updater waits for the first to commit, re-evaluates its `WHERE` clause against the new row version and applies its change. No increment is lost. It just queues. It had never seen more than 40 a second on one row.

The system allowed both: no alert on received ÷ deleted (the Chapter 2 ticket was parked), no lock-wait alert, a counter that shared a connection pool with every read, and a festival that scheduled its live premiere one hour after its submission deadline.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 17:40:00 | Queue depth 3,140; oldest message 9 h 10 min. Autoscaler at 120 workers (its maximum). Fleet CPU 99%. |
| 17:52:20 | Alert: `transcode ready p95 > 2h (burn rate 14x)`. PagerDuty pages Murali. |
| 18:00:00 | Submissions close. **410 films are still "processing".** The jury cannot preview them. |
| 18:20:00 | Murali: 340 messages in flight, but only 118 distinct `video_id`s. |
| 18:31:00 | One message has `ApproximateReceiveCount 61`: a film-school entrant's truncated `.mov` that crashes `ffmpeg` at 97%, redelivered every 20 minutes since Thursday 22:11. |
| 18:35:00 | Murali: "That film has had more viewings by our workers than any human film in the festival. Sixty-one. The jury should give it an award." |
| 18:48:00 | Phase A for the queue begins. |
| 19:00:00 | Premiere countdown hits zero. 96,000 viewers press play within 60 seconds. |
| 19:00:31 | `pg_stat_activity`: 58 sessions waiting on locks, all on the same `UPDATE`. PgBouncer `cl_waiting` 1,940. |
| 19:00:45 | API p99 **9.2 s for every endpoint**. Start failures 12%: players get no `/api/videos/412377` JSON, so they never fetch the master playlist. |
| 19:02:10 | **CEO interruption.** Gokul, in the wings with a microphone: "Amma says Kaveri is a black screen. I am literally holding a microphone. Is it buffering? Then it's broken." |
| 19:07:00 | Root cause proven by toggling the counter write. |
| 19:09:00 | Phase A: counter writes moved off the row. |
| 19:12:00 | API p99 210 ms. Premiere playing. |
| 19:30:00 | Duplicate `ffmpeg` processes killed. |
| 21:30:00 | Transcode backlog under 40. |

**Impact:** 12 minutes of premiere start failures for about 35,000 viewers; 410 films up to 3 h 30 min late for the jury; $18,000 of extra compute (illustrative).

### The war room

```plaintext
#inc-utsav-day1                                           Friday

[PagerDuty] TRIGGERED  INC-0402  transcode ready p95 > 2h (burn rate 14x)
  service:  transcode-pipeline           urgency: high
  window:   1h burn 14.2x, 5m burn 15.0x  SLO: ready p95 < 2h
  assigned: murali.gowda                 17:52:20 IST
  [Acknowledge]  [Resolve]

murali.gowda     17:53  ack. IC. fleet is maxed at 120 and 99% CPU. we're not short of
                        machines, we're short of finished films. why
pavitra.joshi    17:55  depth 3,140. oldest 9h10m. avg 4K job 55 min
raghunath.s      17:56  and the visibility timeout is?
pavitra.joshi    17:56  20 min. I set it. 1080p p99 was 14.
raghunath.s      17:57  then every 4K film is handed out three times. 0, 20, 40.
murali.gowda     18:20  confirmed. 340 in flight, 118 distinct video_ids. 2.9 copies each
murali.gowda     18:31  also: one message has receive count 61. segfault at 97% every time
murali.gowda     18:35  that film has had more viewings by our workers than any human film
                        in the festival. 61. the jury should give it an award.
murali.gowda     18:40  plan: claim rows so duplicates drop, raise vis timeout, DLQ the poison.
                        pavitra owns the worker change, raghunath reviews. 19:00 is in 20 min
pavitra.joshi    18:48  claim-row change deploying to workers
murali.gowda     19:00  ...api p99 4s. 9s. every endpoint. not just videos.
sharada.pillai   19:01  pg_stat_activity: 58 waiting on Lock. all the same UPDATE. views + 1
gokul.sharma     19:02  Amma says Kaveri is a black screen. I am literally holding a
                        microphone. Is it buffering? Then it's broken.
murali.gowda     19:02  gokul: we see it. 5 min. stall the speech if you can
pavitra.joshi    19:04  is it the CDN? the premiere is CDN-heavy
murali.gowda     19:05  checking, but CDN hit ratio is 98.1%. the failing call is JSON
sharada.pillai   19:06  PgBouncer: cl_waiting 1,940, sv_active 60, maxwait 8s
murali.gowda     19:07  test: flag views_write off for 30s
sharada.pillai   19:07  off. cl_waiting 1,940 -> 0 in 2s. p99 190ms
murali.gowda     19:07  on for 10s... 1,600 waiting. off. that's it. the counter is the outage
raghunath.s      19:08  the row is right. the shape is wrong. one row cannot take 1,800/s
murali.gowda     19:09  phase A: redis INCR, flush every 10s. sharada ships it. go
sharada.pillai   19:12  live. p99 210ms. players starting
gokul.sharma     19:13  Amma has Kaveri. Starting the speech.
```

## 4 · Live debugging

Two incidents, one evening: a slow burn from 17:40 and a cliff at 19:00. Graphs first, opinions later.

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

340 jobs in flight cover only 118 films: **2.9 copies per film**.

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

Three workers started the same film exactly 20 minutes apart. The first deleted the message at 55 minutes; the other two re-wrote the same outputs and found nothing to delete.

### Step 3 · The poison message

```plaintext
$ txctl peek --queue transcode-jobs --id 7f2e…c19
  video_id                 413006   (festival entry, .mov, 2.1 GB)
  ApproximateReceiveCount  61
  first received           Thu 22:11
  last attempt log         frame 38,412 / 39,600 ... Segmentation fault (core dumped)
  every attempt            ends at frame 38,412 after about 50 min
```

A truncated, variable-frame-rate file crashes `ffmpeg` at the same frame every time. The worker dies without deleting, the timeout expires, another worker gets it: 61 × 20 minutes = 20 hours 20 minutes of redelivery, about 50 worker-minutes each.

> **Wait, why this?** *"Why not just set the visibility timeout to 12 hours and be done with it?"* — Pavitra
>
> **Reasoning and trade-offs** (Raghunath):
> - **A long timeout hides crashes.** The timeout means both "don't give this to anyone else yet" and "if the worker died, give it to someone else". At 12 hours, a worker that dies at minute 3 leaves its film invisible for 11 hours 57 minutes: a film the jury never sees.
> - **It is still a guess.** A heartbeat measures liveness instead: the worker extends its claim every minute while alive, so the claim lasts exactly as long as the work. AWS recommends this for SQS, and SQS caps visibility at 12 hours from first receipt (extending doesn't reset it), so 12 hours is the ceiling, not a safe default.
> - **Zombies.** A worker can stall (a GC pause, a partition), lose its claim, then wake and write output. A lease plus a fencing epoch rejects that late commit.
> - **Consistency.** At-least-once delivery means duplicates can happen even inside the timeout, so the consumer must be idempotent anyway; once it is, the long timeout buys little.
> - **Operational cost.** Heartbeats and leases are real code and real tests. A fixed timeout is one number.
> - *When the alternative would win:* a long fixed timeout is fine for a small fleet with rare, bounded jobs and a human watching, for example a nightly batch of ten reports that each take 30 to 90 minutes, where a crash is noticed by morning and duplicates are cheap.

### Step 4 · Database: who is waiting, and on what?

At 19:00:31, Sharada runs:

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

Fifty-eight sessions wait for one row: one on the `transactionid` of the current holder, 57 behind it on the row's `tuple` lock. That is a row lock chain in PostgreSQL; `pg_locks` shows every waiter on the same tuple of `videos_video`, video `412377`.

Each UPDATE holds the row lock until its transaction commits. Measured under the premiere's load: 0.17 ms for the statement plus 0.60 ms for the commit to flush its WAL record = **0.77 ms of lock hold per increment**. One row can therefore take at most 1 ÷ 0.00077 = **about 1,300 increments a second**. That is a measurement of this hardware and this commit latency, not a PostgreSQL constant.

Demand: 96,000 qualified views between 19:00:30 and 19:01:30 is 1,600 a second, plus 200 likes a second on the same row: **1,800 a second**. The queue on the row grows by 1,800 − 1,300 = **500 a second**.

### Step 5 · PgBouncer: why every endpoint is slow

```plaintext
pgbouncer=# SHOW POOLS;
 database | user  | cl_active | cl_waiting | sv_active | sv_idle | sv_used | maxwait
----------+-------+-----------+------------+-----------+---------+---------+---------
 chitra   | app   |        60 |       1940 |        60 |       0 |       0 |       8
```

In transaction mode PgBouncer lends a server connection for one transaction, and a counter UPDATE waiting on the row lock is still inside its transaction. With 500 new waiters a second, 60 connections are gone in 60 ÷ 500 = **0.12 seconds**, and every request (home, search, `/api/videos/412377`) waits in `cl_waiting`; the oldest for 8 seconds. No video JSON means no master playlist, so 12% of starts stayed black.

### Step 6 · Proof by toggle

```plaintext
19:07:02  flag views_write_enabled = false
19:07:04  cl_waiting 1,940 -> 0        API p99 9.2 s -> 190 ms
19:07:32  flag views_write_enabled = true
19:07:42  cl_waiting 1,600             API p99 6.1 s
19:07:43  flag views_write_enabled = false   (left off until Phase A)
```

Off: the whole API recovers in two seconds. On: it collapses in ten.

### Red herring: "It's the CDN"

The natural suspect for the biggest premiere Chitra has had. Evidence against:

```plaintext
CDN-A · 19:00 to 19:05
  request hit ratio      98.1%
  segment TTFB p95       38 ms
  5xx from edge          0.02%
  failing requests       GET api.chitra.app/api/videos/412377   (not media.chitra.app)
```

Players failed before they ever asked for a segment. **Ruled out.**

### Red herring: "The autoscaler is broken"

Sharada's 17:45 suspicion. Evidence against: it reached its maximum of 120 by 11:20, on schedule, every worker at 99% CPU. The work it was given was 2.75 times the real work. **Ruled out**; a bigger maximum would have made duplicates faster.

### Red herring: "Object storage is throttling"

Evidence against: zero `503 SlowDown`-style throttling responses all day, and write latency p99 flat at 41 ms. **Ruled out.**

### The root cause

**Two independent faults, one evening.**

1. **The queue's visibility timeout (20 minutes) was shorter than the job (55 minutes), with no heartbeat, no idempotent claim and no receive cap.** Every 4K film was encoded three times, and a poison file was retried for ever.
2. **The view counter was one row updated per view.** Its lock serialised increments at about 1,300 a second against 1,800 of demand, and waiting transactions held all 60 pooled connections that every other endpoint needed.

Fleet work, Friday 06:00 to 18:00:

| Source | Worker-minutes | Share |
|---|---|---|
| Real first-copy work | 26,000 | 35% |
| Duplicate copies (second and third receives) | 45,500 | 61% |
| Poison film (36 receives in the window × about 50 min) | 1,800 | 2% |
| Other (thumbnails, retries after VM preemption) | 1,500 | 2% |
| **Total** | **74,800** | 100% |

Check: the fleet averaged 104 workers over the 12 hours, peaking at 120: 104 × 720 minutes = **74,880 worker-minutes available**, and 74,800 were used. Duplicates (45,500) ÷ real work (26,000) = 1.75 extra copies per real copy: **2.75 times** the real work.

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 18:48 | Workers claim the job row before encoding; if the claim returns 0 rows, ack and drop the message | A worker that dies leaves its row stuck in `processing`; a sweeper is needed |
| 18:55 | Visibility timeout raised to 3 hours | A genuinely crashed job now waits 3 hours to be retried |
| 18:58 | Maximum receives 5, then dead-letter queue `transcode-dlq`; the poison film moved there; its creator emailed | A manual triage queue that nobody owns yet |
| 19:09 | `view-svc` flag: `INCR views:{id}` in Redis; a flusher writes `views = views + delta` every 10 s per video | Counts lag up to 10 s; a Redis failover loses up to 10 s of views |
| 19:15 | `SET statement_timeout = '2s'` for the counter role; a separate PgBouncer pool of 10 for counter writes | Counter writes now fail fast instead of blocking reads |
| 19:30 | Kill duplicate `ffmpeg` processes, found by `video_id` | 6 jobs killed mid-write; their outputs deleted and re-queued |
| 20:00 | The jury gets direct preview links to the sources of the 410 late films | Sources aren't ladder-encoded; slow on phones |

The 18:48 claim, the smallest change that makes duplicates harmless:

```sql
UPDATE transcode_jobs
   SET status = 'processing', locked_by = %(worker)s, locked_at = now()
 WHERE video_id = %(video_id)s AND status = 'queued'
RETURNING id;
-- 0 rows: someone else already has this film. Delete the message and move on.
```

The 19:09 counter, as a Lua script so the read-and-reset is atomic:

```lua
-- flush_one.lua: KEYS[1] = views:{id}. Returns the delta and resets it to zero.
local v = redis.call('GET', KEYS[1])
if v then redis.call('DEL', KEYS[1]) end
return v
```

The flusher runs it every 10 seconds for each video in a `views:dirty` set, then writes `UPDATE videos SET views = views + %s`.

And the separate pool, so counters can never again starve reads:

```ini
; pgbouncer.ini
[databases]
chitra          = host=pg-primary dbname=chitra pool_size=60
chitra_counters = host=pg-primary dbname=chitra pool_size=10
```

By 19:12 the hottest row took one UPDATE every 10 seconds, and API p99 fell to 210 ms. Sharada puts ₹10 in the debt jar for the Redis flusher ("lossy, and I know it") and finds the jar is full: ₹900, ninety deliberate shortcuts. Raghunath hands her a second jar, already labelled.

### Phase B · The permanent fix

Eight weeks, with Pavitra owning the orchestrator and Raghunath reviewing every line of lease code.

**Design goals:**

1. Every task is safe to run twice: a second run changes nothing.
2. A dead worker's task returns in minutes; a slow but live worker keeps its task.
3. A late, zombie worker can never overwrite finished output.
4. Every retry has a cap, jitter and a place to go when it gives up.
5. A 4K film is ready in minutes, not an hour, and one slow machine can't set the deadline.
6. Counters never put a viral video's traffic on one row.
7. Each service owns its data; nobody else writes it.

**1. Chunked transcoding as a DAG.**

The `transcode-orchestrator` splits each source on GOP boundaries into **2-minute chunks** (Netflix describes chunks of "about 30 seconds to a couple of minutes", encoded in parallel). The full design is in [the transcoding pipeline as a DAG of retryable steps](#sd-case-video/h-deep-dive-2-the-transcoding-pipeline-as-a-dag-of-retryable-steps); here are Chitra's numbers.

- A 22-minute 4K film becomes 11 chunks × 5 rungs = **55 encode tasks** of about 5 minutes each, on 4-vCPU task slots (each 16-vCPU worker runs 4 slots).
- Wall clock: probe and split 1 minute + encode 5 minutes (all 55 in parallel) + stitch and package 3 minutes + verify 2 minutes = **11 minutes**, down from 55.
- Compute rises: 55 × 5 min × 4 vCPU = 1,100 vCPU-minutes against 55 × 16 = 880 for the whole file, **25% overhead** (probing, start-up, chunk overlap, uploads): the price of turning an hour into eleven minutes.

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

> **Wait, why this?** *"Why 2-minute chunks? Why not per-frame, or just keep whole files and add machines?"* — Raghunath, playing devil's advocate
>
> **Reasoning and trade-offs** (Pavitra, with Raghunath):
> - **Whole file.** One slow or preempted machine sets the film's deadline, and a crash at 97% throws away 50 minutes. More machines raise throughput across films, not one film's latency.
> - **Tiny chunks.** Per-task overhead (probe, start-up, transfers, queue round trips) is roughly fixed, so at a few seconds per chunk it dominates, and rate control loses quality with every forced IDR boundary.
> - **Why 2 minutes.** Sixty 2-second GOPs: long enough to keep overhead near 25% and rate control sane, short enough to spread a 22-minute film over 55 slots. Boundaries align with 4-second segments, and a crash costs one 5-minute task.
> - **Consistency and cost.** Separately encoded chunks can differ slightly at their edges, so a verify step checks segment counts and durations. A DAG needs an orchestrator, a task table, leases and a stitch step; whole-file needs a queue and a worker.
> - *When the alternative would win:* whole-file encoding wins for short clips under about 3 minutes, which are already shorter than a couple of chunks, so splitting only adds overhead. Most of Chitra's everyday uploads still take that path.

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

The queue still delivers one message per task, but the table is the truth: a worker must **claim the lease** before it encodes.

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

The worker's heartbeat thread runs the renewal every 60 seconds and also extends the message's visibility; if renewal returns 0 rows, it kills the encoder. A claim that returns 0 rows deletes the message: a duplicate delivery is harmless. The epoch is the fencing token from [leader election with a lease plus an epoch](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing).

**3. Idempotent outputs.** Each attempt writes to its own path: `/v/{id}/p{ver}/_attempts/{task_key}/{epoch}/`. Only the epoch-checked commit records `output_uri`, and the stitch step reads only recorded URIs. A re-run, or a zombie, writes to a path nobody will ever read. Finished renditions can't be corrupted. A lifecycle rule deletes `_attempts/` after seven days.

**4. Retries with a cap and a dead-letter queue.** Exponential backoff with jitter, at most 5 attempts; then `dead`, and a message to `transcode-dlq` with the `ffprobe` output and the encoder log attached. A quarantine lane retries once with a safer `ffmpeg` profile; if that fails, the creator is told which frame is broken. The DLQ's owner is the media team's on-call, with a 24-hour SLO.

**5. Counters that aggregate.**

```sql
CREATE TABLE video_stats (
  video_id   bigint PRIMARY KEY,
  views      bigint NOT NULL DEFAULT 0,     -- bigint: never 32-bit again
  likes      bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

`views` becomes `bigint` (Pavitra closes her Chapter 1 ticket with ceremony; YouTube's 32-bit counter overflowed in 2014). `view-svc` becomes its own service, and each of its 24 pods aggregates in memory and flushes deltas every 5 seconds:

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

The hottest row gets 24 ÷ 5 = **4.8 UPDATEs a second** instead of 1,800. Sorted rows mean pods lock in the same order and can't deadlock. A pod crash loses at most 5 seconds of its counts.

**6. Service boundaries.** `upload-svc` owns uploads; `transcode-orchestrator` owns jobs, tasks and the DLQ; `catalog-svc` owns `videos`, and **nobody else writes it**; `playback-svc` owns manifests and tokens; `view-svc` owns `video_stats`. Each has its own PgBouncer pool, so one service's lock storm can't drain another's connections.

**7. Comments stay where they moved in September:** Azure Cosmos DB for NoSQL, container `comments`, partition key `/videoId`. All of a video's comments share one logical partition, so "latest 20 for this video" is a cheap single-partition query, and the largest video is far below the 20 GB logical-partition limit. It held through the festival. It is a good decision today.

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

**Rehearsal, ten weeks later.** Two tests.

- **Transcode:** the festival's busiest six hours replayed (430 films from 12:00 to 18:00: 300 in 4K, 130 in 1080p, plus four planted broken files) on 80 workers, 320 task slots. Duplicate ratio **1.00**; maximum attempts **3**; **4 films** in the DLQ, the planted ones; 4K ready p95 **19 minutes**; done in 5 hours 10 minutes. The old design would have needed 10.8 hours of the same fleet.
- **Counter:** 5,000 synthetic qualified views a second on one video: API p99 **160 ms**, `cl_waiting` **0**, 4.8 UPDATEs a second on the hot row.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why a dead-letter queue instead of retrying until it works?

*Asked by Murali, who has seen "it'll succeed eventually" before.*

**Reasoning and trade-offs:** Transient failures (a preempted VM, a storage timeout) succeed on retry. Poison fails the same way every time: frame 38,412, all 61 attempts. Retrying it burns capacity for ever (50 worker-minutes every 20 minutes here) and hides, because a retrying message looks "in progress" on every dashboard. A cap of 5 attempts with backoff and jitter catches nearly all transient failures, and the DLQ is a lost-property office: the message is kept, with evidence, for a human or a quarantine lane. The costs: the DLQ needs an owner and an SLO, or it is just a slower way to lose work, and a long outage can exhaust a transient failure's attempts, which a redrive button fixes. Infinite retry wins only when failures are known to be purely transient and the retry has a budget, for example re-sending a webhook to a partner whose endpoint is briefly down, with backoff capped at an hour and a total time limit.

### Q2. Why aggregate in memory? A sharded counter table would be durable on every increment.

*Asked by Pavitra, who read about sharded counters on the train home.*

**Reasoning and trade-offs:** A sharded counter spreads one counter over, say, 64 rows: each increment updates a random shard and reads sum all 64. Lock contention divides by 64 (the one-row ceiling of 1,300 a second becomes roughly 83,000, if the database can take it), and every increment is durable when it commits. But it is still one transaction, one WAL flush and one pooled connection per view, all on the primary, and reads need a 64-row sum, so you cache the total anyway. Aggregation turns 1,800 increments a second into 4.8 UPDATEs, about 375 times fewer commits. Its cost is durability and freshness: a pod crash loses up to 5 seconds of its counts, and counts lag 5 seconds. For views, approximate by nature and fraud-filtered later, that is an easy trade. The sharded table wins when you cannot lose a single increment and need it on the record immediately: billing counts, ad impressions you invoice for, inventory or quota decrements.

### Q3. Why do view counts lag by five seconds now? The old ones were instant.

*Asked by Gokul, who refreshes the count during premieres.*

**Reasoning and trade-offs:** "Instant" cost a row lock per view, and at the premiere that lock took down the whole API, including the page that shows the count. Exact real-time counting at 1,800 a second on one video means 1,800 serialised commits a second on one row, beyond this hardware, and wasteful even if it weren't. Nobody perceives a 5-second lag on a counter climbing by thousands a minute, and the display can interpolate. Consistency drops from exact-now to exact-within-5-seconds (with up to 5 seconds lost on a pod crash); the viewer's heartbeat returns in a millisecond instead of waiting on a lock; cost falls. Exact, synchronous counts win for money: a wallet balance, seats sold, ad impressions billed. There, every increment must be durable and visible before you say yes.

### Q4. Why split into services now? Why not two years ago, or two years from now?

*Asked by Sharada, who wrote the monolith and likes it.*

**Reasoning and trade-offs:** Two years ago Chitra was five people who could hold the codebase in their heads; services would have meant network calls, pipelines and API contracts with nobody to own them: ceremony without benefit. Now 34 people in four teams step on each other's migrations, and a counter nobody calls critical took down playback because both shared one process and one pool. Splitting on the seams that failed gives each service its own pool, deploys, SLO and owner, so the next counter storm stays in `view-svc`. The costs are real: network latency, distributed failure modes, `JOIN`s that become API calls, more on-call rotations. Split along ownership and failure domains, not along every noun. The monolith still wins while one team can hold it in their head, when the parts share a scaling profile, and when no failure in one part has yet taken down another; in that world, modules with clear boundaries inside one deployable give most of the benefit at a fraction of the cost.

## 7 · The cliffhanger

**Sunday, 22:00. Closing night of Chitra Utsav. A rooftop in Koramangala.**

The jury watched all 2,600 films by Saturday night. "Kaveri" won the audience award with 1.4 million views, counted ten seconds late and exactly right. The film-school entrant re-exported their file and placed third; Murali has asked for a signed poster.

Murali is half at the party, half on his phone. He scrolls past the counter flusher (green) and `transcode-jobs` (green, received ÷ deleted back to 1.02), and stops on the comments store.

```plaintext
comments (Cosmos DB) · Sunday 22:00 · partition key /videoId
  total RU/s provisioned      60,000   overall normalised use  14%
  PartitionKeyRangeId 3       normalised use 100%   (5-min window)
  top logical key             412377   7.4 GB   9,600 RU/s
  HTTP 429 (range 3)          3.8%
```

The container is 86% idle, but one physical partition is pinned at 100%, and its top logical key is "Kaveri": the premiere's comment wall, open all weekend, 7.4 GB using 9,600 RU/s, with HTTP 429s on that range. He screenshots it and sends it to the comments team with one line: "Is 9,600 close to anything?" The reply comes in a minute later, from someone also at the party: "Utsav spike, probably transient. Ticket filed."

On stage, Gokul introduces a woman holding a printed run-of-show. "This is **Damini Kapoor**, until last month a sports-rights negotiator, from tomorrow our Head of Live Events and Partnerships. Next year we don't upload highlights. We go live."

Damini takes the microphone. "Rights are a promise to everyone watching," she says. "So, yes, we go live. And we go to ten million users first."

Raghunath, at the back, says quietly to Pavitra: "Ten million users. Find out what 9,600 is close to."

Pavitra opens her notebook to page 131 and writes: *Cosmos DB. One logical partition. RU/s limit?*

**→ Next: [Chapter 4 · The partition that went viral](#sc-s2-c4)**

## The maths, step by step

**1. Peak traffic.** Edge: 120,000 ÷ 4 = 30,000 + 1,200 + 4,000 = **35,200/s**. App: 120,000 ÷ 30 = 4,000 + 6,200 + 1,400 + 1,800 = **13,400/s**. Total **48,600 RPS**.

**2. Copies per job.** Visibility timeout 20 minutes, job 55 minutes, no heartbeat. Receives at 0, 20 and 40 minutes (the next would be at 60, after the first worker deletes at 55): **3 copies**. The second finishes at 20 + 55 = 75 and the third at 40 + 55 = 95; both deletes find nothing. 1080p jobs (18 minutes) finish inside 20: one copy.

**3. Needed versus actual work.**

- Needed: 1,800 × 55 + 800 × 18 = 99,000 + 14,400 = **113,400 worker-minutes**.
- Actual: 1,800 × 3 × 55 + 800 × 18 = 297,000 + 14,400 = **311,400 worker-minutes**.
- Ratio: 311,400 ÷ 113,400 = **2.75**.

**4. Fleet time.** 40 × 60 = 2,400 worker-minutes an hour: needed 113,400 ÷ 2,400 = **47.25 hours**; actual 311,400 ÷ 2,400 = **about 130 hours**. Even at 120 workers: 311,400 ÷ 7,200 = **43.25 hours**, with most submissions arriving in the last 12.

**5. Queue ratios.** 21,300 ÷ 7,180 = **2.97** receives per delete; 340 ÷ 118 = **2.88**, about 2.9 copies per film in flight.

**6. Attribution check.** 26,000 + 45,500 + 1,800 + 1,500 = **74,800**. Available: 104 × 720 = **74,880**. Poison in the window: 720 ÷ 20 = 36 receives × 50 = **1,800**. Since first pickup: 61 × 20 minutes = 1,220 minutes = 20 h 20 min, so Thursday 22:11 to Friday 18:31.

**7. The hot row.** 96,000 ÷ 60 = **1,600/s** + 200 likes = **1,800/s**. Lock hold 0.17 + 0.60 = **0.77 ms**; ceiling 1 ÷ 0.00077 = **about 1,300/s**. Backlog **500/s**; pool full in 60 ÷ 500 = **0.12 s**.

**8. Chunked transcoding.** 22 ÷ 2 = 11 chunks × 5 rungs = **55 tasks**; wall clock 1 + 5 + 3 + 2 = **11 minutes**; compute 55 × 5 × 4 = **1,100 vCPU-minutes** against 55 × 16 = **880**, a ratio of **1.25**.

**9. Counter flushes.** 24 pods ÷ 5 s = **4.8 UPDATEs/s** on the hottest row; 1,800 ÷ 4.8 = **375 times** fewer commits.

**10. Rehearsal slice.** New: 300 × 1,100 + 130 × (18 × 16 × 1.25 = 360) = **376,800 vCPU-minutes** against 80 × 16 × 360 = **460,800** available in 6 hours: 82% busy. Old: 300 × 3 × 55 + 130 × 18 = **51,840 worker-minutes** ÷ 80 = **10.8 hours**.

## In plain English

Picture a temple's prasad counter on a festival day. Orders go on a token board with one rule: a ticket that has been up for 20 minutes goes back up for the next free cook, "in case the cook forgot". Most orders take 10 minutes, so the rule never mattered. Then a family orders a feast that takes 55 minutes. At minute 20 a second cook starts the same feast; at minute 40, a third. Forty other orders wait. One ticket, for a dish that always burns at the last step, has been cooked and burnt sixty-one times. And at the front, a priest rings a bell once for every devotee, and the whole queue waits for each ring.

The fix: a cook writes their name and a shift number on a ticket and renews it every few minutes; a ticket returns only if the name goes stale, and only the latest shift number may hand a dish over. Burnt dishes go to the head cook after five tries. The priest counts in his head and rings once every five seconds with the total.

Where the analogy breaks: cooks can see each other and would notice two people making one feast. Workers can't, and a worker frozen for six minutes doesn't know it froze. That is why the epoch must be checked by the database, not left to good manners.

## Edge cases and exceptions

- **A database failover can expire every lease at once.** `lease_until` uses the database clock, so worker skew doesn't matter, but every task gets re-claimed. Fencing keeps that safe, not cheap.
- **A heartbeat thread can outlive a stuck encoder.** If `ffmpeg` hangs while the heartbeat thread keeps renewing, the task never times out. Heartbeats must check progress (frames encoded since the last beat), not just liveness.
- **The Kafka version of this bug.** A long job inside the poll loop exceeds `max.poll.interval.ms` (5 minutes by default); the consumer is marked failed and another reprocesses its records.
- **The in-memory counter loses up to 5 seconds** of one pod's counts on a crash, and counts are approximate until the flush. Don't use it for anything you invoice.
- **Flushes can still collide** briefly on hot rows; jitter the flush schedule and keep sorted lock order.
- **Chunk boundaries can show** subtle quality steps that duration checks miss; they need perceptual checks.
- **`/videoId` as a partition key** keeps one video's comments together, which is exactly what makes one viral video's comments a single hot partition. Today's 3.8% of 429s is a hint, not yet an incident.

## How to use this in an interview

This is the pipeline and view-counting deep dive of a video design. Interviewers listen for belief in exactly-once delivery, and for whether you notice a counter is a hot key.

**Things to say:**

1. "Queues deliver at least once. I make the consumer idempotent: an idempotent claim, a lease with a heartbeat, a fencing epoch on commit, and outputs written to per-attempt paths."
2. "Every retry has a cap, backoff with jitter, and a dead-letter queue with an owner."
3. "I split long videos into chunks of about 2 minutes on GOP boundaries and encode them as a DAG, so latency doesn't depend on one machine."
4. "View counts don't go to one row per view. I aggregate in memory or in a stream and write deltas; a single row tops out at roughly one over lock hold time."
5. "Separate connection pools per workload, so a counter can't starve reads."

| Red flag | Strong answer |
|---|---|
| "The queue gives us exactly-once delivery." | "It's at-least-once. Duplicates are normal; the consumer claims idempotently and commits with a fencing epoch." |
| "Views are `UPDATE videos SET views = views + 1`." | "That serialises on one row at about one over lock hold time. I'd aggregate and flush deltas, or shard the counter if every increment must be durable." |
| "Failed jobs are retried until they succeed." | "Five attempts with backoff and jitter, then a DLQ with the evidence attached and an owner with an SLO." |

**Bar-raiser follow-up.** *"Your lease is 5 minutes with a heartbeat every 60 seconds. A worker stalls for 6 minutes, another worker takes the task and finishes, and then the first worker wakes up and uploads its output to the same final path. What goes wrong, and how does your design prevent it?"*

**Answer:** Writing to the final path, the stale worker would overwrite a correct chunk with a possibly partial one, unnoticed until viewers saw glitches. Two things prevent it. First, every attempt writes only to its own path, `_attempts/{task_key}/{epoch}/`, so the stale worker cannot touch the committed output. Second, the commit is fenced: `UPDATE … WHERE lease_epoch = %(epoch)s` returns 0 rows for the stale epoch, so its URI is never recorded, and the stitch step reads only recorded URIs. Its heartbeat also returns 0 rows on waking, so it stops encoding. The general rule: a lease tells a worker when to stop; a fencing token makes sure it doesn't matter if it doesn't.

## Mini-challenges

> **Mini-challenge:** A team learns from Chitra's festival and raises its visibility timeout from 20 to 30 minutes, without adding a heartbeat. Their 4K jobs still take 55 minutes. How many times is each 4K job delivered, at what minutes, and how much duplicate work does that leave for 1,800 films? Is 30 minutes better or worse than 20, and what is the real fix?

<details><summary>Answer</summary>

Receives happen when the timeout expires without a delete. Minute 0: worker 1. Minute 30: worker 2, because worker 1 hasn't finished. Worker 1 finishes and deletes at 55, before the next expiry at 60, so there is no third copy. That is **2 copies** per 4K job.

Work: 1,800 × 2 × 55 = 198,000 worker-minutes against 99,000 needed, so 99,000 worker-minutes of duplicates, half of the old 198,000 of waste (297,000 − 99,000).

Better, but it only moved the guess: a 61-minute job gets 3 copies again, and a crashed worker's job waits 30 minutes. The real fix is a heartbeat, an idempotent claim and a fencing epoch on commit.

</details>

> **Mini-challenge:** At the premiere, each counter UPDATE holds the row lock for 0.77 ms: 0.17 ms of statement plus 0.60 ms of commit flush. Demand on the row is 1,800 updates a second. PgBouncer has 60 server connections shared with every other endpoint. What is the row's ceiling, how fast does the backlog grow, and how long until no connections are left? What would halving the commit flush time do?

<details><summary>Answer</summary>

Ceiling: 1 ÷ 0.00077 s = 1,298.7, about **1,300 updates a second**. Backlog: 1,800 − 1,300 = **500 a second**. Each waiter holds a server connection while it waits, so 60 connections are gone in 60 ÷ 500 = **0.12 seconds**, and every other endpoint queues behind them.

Halving the flush to 0.30 ms makes the lock hold 0.17 + 0.30 = 0.47 ms and the ceiling 1 ÷ 0.00047 = about 2,128 a second. That just covers 1,800 at about 85% busy, with steep queueing, and a 2,500-a-second premiere breaks it again. Tuning raises the ceiling; aggregation (4.8 updates a second) removes the row from the hot path.

</details>

> **Mini-challenge:** After Phase B, a 22-minute 4K film is split into 2-minute chunks and encoded at five rungs. Each encode task takes about 5 minutes on one task slot. Probe and split take 1 minute, stitch and package 3 minutes, and verify 2 minutes. If only 40 task slots are free when the film arrives, how long is the encode stage, and what is the film's total wall-clock time?

<details><summary>Answer</summary>

Tasks: 22 ÷ 2 = 11 chunks × 5 rungs = **55 tasks**.

With 40 free slots, the first wave runs 40 tasks in 5 minutes, and the remaining 15 run in a second wave of 5 minutes: 55 ÷ 40 = 1.375, rounded up to **2 waves × 5 = 10 minutes** for the encode stage. (With 55 or more free slots it would be one wave, 5 minutes.)

Total wall clock: 1 + 10 + 3 + 2 = **16 minutes**, against 55 minutes for whole-file encoding on one worker, and up to 95 minutes for the third, wasted copy in the old design.

</details>

## Check your understanding

1. **What does a queue's visibility timeout do, and what happens when a message isn't deleted before it expires?**

<details><summary>Answer</summary>

When a consumer receives a message, the queue hides it from other consumers for the visibility timeout. If the consumer deletes it in time, it's gone. If not, the queue assumes the consumer failed and makes the message visible again, so another consumer receives it. Delivery is at-least-once: even within the timeout, a message can occasionally be delivered twice.

</details>

2. **Under PostgreSQL READ COMMITTED, what happens when two transactions run `UPDATE videos SET views = views + 1` on the same row at once?**

<details><summary>Answer</summary>

The second waits for the first to commit or roll back. It then re-evaluates its `WHERE` clause against the new row version and applies its increment to that version. No increment is lost, so the count is correct, but the updates are serialised: the row handles at most about one update per lock hold time.

</details>

3. **What happens if a worker's heartbeat thread keeps renewing its lease while `ffmpeg` itself has hung?**

<details><summary>Answer</summary>

The lease never expires, so the task is never handed to another worker, and the film is stuck for as long as the hang lasts. Liveness of the heartbeat thread is not progress of the work. The heartbeat should report progress (frames encoded since the last beat) and stop renewing, or kill the encoder, if progress stalls for a few minutes.

</details>

4. **What happens if Chitra adds a DLQ after 5 attempts but nobody owns it?**

<details><summary>Answer</summary>

Poison stops burning capacity, which is good, but the films in the DLQ silently never get processed. Creators see "processing" for ever, and a festival entry could miss judging without anyone knowing. A DLQ needs an owner, an SLO, alerts on depth and age, evidence attached to each message, and a redrive path after a fix.

</details>

5. **For counting paid ad impressions that you invoice advertisers for, would you use in-memory aggregation or a sharded counter table? Why?**

<details><summary>Answer</summary>

A sharded counter table, or an append-only event log aggregated downstream. Invoiced counts must not lose increments, and in-memory aggregation can lose up to one flush interval on a pod crash. Sharding the counter across, say, 64 rows spreads lock contention while keeping every increment durable when it commits. Views tolerate loss; invoices don't.

</details>

6. **A two-person start-up runs 200 transcode jobs a day, each under 5 minutes. Would you build a chunked DAG with leases and fencing? Why or why not?**

<details><summary>Answer</summary>

No. Short jobs finish well inside any sensible visibility timeout, a duplicate costs a few minutes, and two people can't afford to own an orchestrator, a task table and lease code. Use a managed queue with a timeout comfortably above the longest job, an idempotent claim, a receive cap and a DLQ. Build the DAG when job length or latency targets demand it.

</details>

7. **A 4K festival film takes 55 minutes and the visibility timeout is 20 minutes, with no heartbeat. How many copies run, and how many worker-minutes are wasted per film?**

<details><summary>Answer</summary>

Receives at 0, 20 and 40 minutes; the first worker deletes at 55, before the next expiry at 60. That's 3 copies, so 3 × 55 = 165 worker-minutes for 55 minutes of real work: 110 wasted per film. Across 1,800 films, that's 198,000 wasted worker-minutes, which is why the fleet needed 130 hours instead of 47.

</details>

8. **View-svc has 24 pods, each flushing deltas every 5 seconds. During a premiere with 1,800 increments a second on one video, how many UPDATEs a second hit that video's row, and by what factor has contention fallen?**

<details><summary>Answer</summary>

Each pod writes the hot row at most once per flush, so 24 ÷ 5 = 4.8 UPDATEs a second. Compared with 1,800 a second, that's 1,800 ÷ 4.8 = 375 times fewer row-lock acquisitions and commits, far below the row's measured ceiling of about 1,300 a second.

</details>

## Key takeaways

- **Queues deliver at least once.** Design the consumer so a repeat is harmless: idempotent claims, leases, fencing epochs, per-attempt outputs.
- **A timeout is a guess about job length; a heartbeat measures liveness.** Never let a fixed timeout be shorter than your longest job.
- **Every retry needs a cap, jitter and a place to go.** A dead-letter queue with an owner is the lost-property office for poison.
- **A single row's ceiling is about one over its lock hold time.** Counters for viral content aggregate; they don't update one row per event.
- **Shared pools spread failures.** Give each workload its own connection pool so a counter can't take playback down.
- **Chunk long work.** A DAG of short, retryable tasks cuts latency and the cost of each failure.
- **Split services along ownership and failure domains**, once one part has proved it can take down another.

## What next?

- **Next:** [Chapter 4 · The partition that went viral](#sc-s2-c4): ten million users, a kabaddi super raid, and a comments partition key that puts one video's whole audience on one partition.
- **Deep dive:**
  - [The transcoding pipeline as a DAG of retryable steps](#sd-case-video/h-deep-dive-2-the-transcoding-pipeline-as-a-dag-of-retryable-steps)
  - [Why "just retry" turns into an infinite loop](#messaging-failures/h-why-just-retry-turns-into-an-infinite-loop)
  - [Counting views at 100,000 per second](#sd-case-video/h-deep-dive-8-counting-views-at-100-000-per-second)
  - [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets)
- **Challenge the team:**
  - Your lease table lives in the same Postgres as the catalog. During a database failover, every lease expires at once. What happens to a festival's worth of in-flight tasks, and is that acceptable?
  - If view counts must eventually be exact for creator payouts, how would you reconcile the 5-second in-memory counts with a durable source of truth?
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
