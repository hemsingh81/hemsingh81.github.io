---
title: Sangam · Ch 3 · Five million doorbells
track: The Scale Chronicles
date: 2026-12-15
summary: A comedian with five million followers posts backstage during her TV special, unbounded fan-out workers seize every database connection, a hot key pins one Redis shard, and Sangam learns to put fan-out cost where it is small and to bulkhead every workload.
---

## In short

Sangam has 7.2 million users and copies every new post into each follower's timeline in Redis. That works when authors have hundreds of followers. Then a comedian with **five million** followers, most of them added by a growth job, posts four times in twelve minutes during her live TV special. Each post becomes 5,000 database batch jobs that page through her follower list with OFFSET, so each batch gets slower than the last. The fan-out workers autoscale on queue depth to 2,400 threads, and they share one connection pool with the website. Within minutes the workers hold all 300 connections, and feed, like and comment requests can't get one. At the same time, one Redis shard melts under reads of her post and its like counter. Feed errors reach 31%. The fix: a kill switch, a separate pool, and an in-process cache that night; then **hybrid fan-out** (push for most authors, pull for the few with huge active followings, merged at read time), bounded workers, bulkheads and the first service boundaries.

| Scale card | |
|---|---|
| Users | 7.2M registered, 1.2M daily active |
| Peak RPS | 46,000 (normal evening 38,000) |
| Data | 310M posts, 1.4B follow edges, 4.2 TB primary, 124.8 GB of timelines |
| Latency target | feed p50 60 ms, p95 200 ms, p99 500 ms |
| Monthly cost | about $180,000 (illustrative) |

**You'll learn:**

- why fan-out on write breaks for accounts with huge followings, and how hybrid fan-out fixes it;
- how connection-pool exhaustion works in PgBouncer, and why a shared pool lets one workload starve another;
- why autoscaling on queue depth can amplify an overload instead of absorbing it;
- how to find and defuse a Redis hot key, including the hash-tag trap in Redis Cluster;
- why OFFSET batching turns a linear job into a quadratic one;
- where to draw the first service boundaries, and why a transactional outbox comes with them.

> **Related tracks:** [Fan-out on write vs read vs hybrid](#sd-case-news-feed/h-deep-dive-1-fan-out-on-write-vs-fan-out-on-read-vs-hybrid) covers the core trade-off. [Hot keys](#sd-caching/h-9-failure-mode-4-hot-keys) covers the cache failure mode. [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius) covers the pattern that saves the website.

## Previously on Sangam

Utsav Bangla's opening night taught Sangam that a replica is always a little in the past: a downsized replica fell 12 seconds behind, students couldn't see their own posts, and 7,450 duplicates appeared. LSN tokens, idempotency keys and a CDN fixed it. But on the fest's last night, Kishore noticed that one 48,212-follower post took 9.4 seconds to fan out, that the fan-out workers now autoscaled with no maximum, and that they shared a connection pool with the website. Then Kalyani signed Sangam's first **Sitara**, a stand-up comedian with five million followers elsewhere, and Growth built `onboarding-importer` to follow her for every new signup in one tap. Seven months later, she has **5.0 million Sangam followers**. Only 2.6 million of them have opened the app in the last 30 days.

## 1 · The scene and the scale numbers

**Friday, September, 20:30. The 9th floor, Sector V.**

Sangam's new war room is a glass box with two wall screens and the old whiteboard: *"Days since last fan-out incident: 61"*, the longest streak yet. Keerthi doesn't trust it.

At 21:00 the comedian's live special airs on national TV. She has promised to "post backstage all night". Kalyani is at home on the sofa with Ma, both holding phones.

Gauravi Saxena, Head of Trust and Safety for three weeks, is in the room by chance: her charger is the only one that fits the projector. She has annotated the on-call runbook in green ink. Lalita still has the fest's napkin: **×104**.

| Metric | Value |
|---|---|
| Registered users | 7.2M (monthly active 3.9M) |
| Daily active users | 1.2M (peak concurrent about 260,000) |
| Normal evening peak | 38,000 RPS |
| **Event peak (21:14)** | **46,000 RPS**: feed 28,000; post detail and profile 8,800; notification reads 3,800; likes 4,200; comments 700; posts 300; follows 200 |
| Read:write by request | 40,600 : 5,400, about 7.5 : 1 |
| Normal fan-out | 300 posts per second × 230 followers on average = **69,000 ZADD per second** |
| The comedian's posts | 4 posts between 20:58 and 21:10:30, each fanned out to **5.0M** timelines (2.4M of them inactive users); a 5th at 21:34, after the kill switch, is not fanned out |
| Data | 310M posts; 1.4B follow edges; primary database 4.2 TB; photos about 410 TB |
| Timeline cache | 3.9M users × 500 entries × 64 B = **124.8 GB** on Redis Cluster: 12 primary shards of about 10.4 GB, 16,384 hash slots |
| Payloads | post object `post:{id}` about 3.1 KB serialised (with a comment preview); feed page of 20 posts |
| Database | primary 32 vCPU, 256 GB, `max_connections` 800; 3 replicas; PgBouncer in transaction mode with `default_pool_size = 300` for the pair `(adda, sangam)`, **shared by web and workers** |
| Fan-out workers | Sidekiq, 20 threads per pod, autoscaled on queue depth from 20 to **120 pods = 2,400 threads**, each taking a database connection per batch |
| Latency SLO | feed p50 60 ms, p95 200 ms, p99 500 ms |
| Availability target | 99.9% |
| Team | 34 engineers |
| Monthly cost | about $180,000 (illustrative) |

**The business goal.** The channel will show Sangam's logo during the break, and Monday's board meeting is about a funding round. "We were on national television" is slide three.

**The spike.** Nobody predicted it. A normal post goes to 230 followers; hers go to 5,000,000, about 21,700 times as many. And she said "all night".

## 2 · The architecture before it breaks

```mermaid
flowchart TD
    App["Mobile app and web"] --> CDN["CDN, images"]
    App --> LB["Load balancer"]
    LB --> Web["adda web<br/>180 pods x 16 Puma threads"]
    Web --> Bouncer["PgBouncer<br/>pool adda/sangam = 300"]
    SQ["Sidekiq FanoutJob<br/>20 threads per pod<br/>autoscale, no max"] --> Bouncer
    NJ["Sidekiq NotifyJob"] --> Bouncer
    Bouncer --> Primary["sangam-pg primary<br/>32 vCPU, 800 max_connections"]
    Bouncer --> Reps["3 replicas<br/>LSN-aware routing"]
    Web --> RC["Redis Cluster<br/>12 shards, 16,384 slots<br/>tl:user_id, post:id, likes:id"]
    SQ --> RC
    NJ --> Push["Push providers"]
    Imp["onboarding-importer<br/>auto-follows for signups"] --> Primary
```

**The post path, for any author:**

1. `adda` inserts the post on the primary and writes `post:{id}` (3.1 KB) to Redis.
2. It enqueues one `FanoutJob` per 1,000 followers: one job for a typical author, 5,000 for the comedian.
3. Each job reads its slice of followers **from the primary**, moved off the replicas after Chapter 2 so a brand-new follower never misses a post: a reasonable over-correction.
4. It pipelines one `ZADD tl:{follower}` per follower, trimmed to 500 entries.

**The feed read path:**

1. `ZREVRANGEBYSCORE tl:{uid}` returns the next 20 post IDs. For 4% of requests the timeline is missing (an inactive user returning) and is rebuilt from SQL, which takes about 40 ms on a pooled connection.
2. Hydrate each post from `post:{id}`, plus its like count from `likes:{id}`. If a Redis read times out (25 ms), `adda` falls back to loading the post from SQL, on a pooled connection.

Here is `FanoutJob` as it ran that night. Look at three lines: the OFFSET, the primary, and the retry.

```ruby
# app/jobs/fanout_job.rb (Month 9, unchanged since)
class FanoutJob
  include Sidekiq::Job
  sidekiq_options queue: :fanout, retry: 25   # a timeout middleware re-enqueues at once after 5 s
  BATCH = 1000

  def self.enqueue_for(post)
    (0...post.author.follower_count).step(BATCH) do |offset|
      perform_async(post.id, post.author_id, offset)
    end
  end

  def perform(post_id, author_id, offset)
    follower_ids = Primary.connection.select_values(<<~SQL)   # checks out a pooled connection
      SELECT follower_id FROM follows
      WHERE followee_id = #{author_id.to_i}
      ORDER BY follower_id LIMIT #{BATCH} OFFSET #{offset.to_i}
    SQL
    score = Post.score_for(post_id)                           # ms timestamp
    TimelineRedis.pipelined do |r|
      follower_ids.each do |fid|
        r.zadd("tl:{#{fid}}", score, post_id)
        r.zremrangebyrank("tl:{#{fid}}", 0, -501)
      end
    end
  end
end
```

And the autoscaler rule, from Kishore's ticket after the fest semi-finals:

```yaml
# k8s/fanout-autoscaler.yaml (excerpt)
triggers:
  - type: sidekiq-queue-length
    metadata: { queue: fanout, target_per_pod: "150" }
minReplicaCount: 20
maxReplicaCount: 100000      # "effectively unlimited" — the ticket said "never let the backlog grow"
```

```text
  one post, by author size
  ------------------------------------
  followers     batch jobs    timelines
        230              1          230
     48,212             49       48,212
  5,000,000          5,000    5,000,000
  every batch takes a DB connection
```

## 3 · The mistake and the war room

### The mistake

Fan-out treated every author the same, and nothing bounded the work. Five decisions, each sensible alone, stacked up:

- autoscaling on queue depth with no maximum, at 20 threads per pod;
- one PgBouncer pool shared by workers and the website (both used the `adda` user);
- OFFSET batches, so batch *k* re-read every row before it;
- timeline writes for inactive followers who would never read them;
- immediate retries with no backoff and no cap.

**Why it was reasonable.** When `FanoutJob` was written, the largest account had 48,000 followers. Autoscaling had "saved" the fest semi-final backlog. The comedian's followers came from a growth job nobody connected to fan-out cost: in the growth dashboard she was a success story; in the fan-out code she didn't exist until she posted.

**Who.** The autoscaling change was Kishore's ticket; Ramesh approved it. Blameless: there was no per-workload pool, no concurrency limit and no cost model for an author. Nothing said no.

### Live incident timeline

| Time | Event |
|---|---|
| 20:58:00 | The comedian posts backstage (post 1). 5,000 batch jobs enqueue. |
| 20:59:30 | The autoscaler goes from 20 to 60 pods. PgBouncer `cl_waiting` 420. |
| 21:02:10 | **Alerts:** `feed 5xx > 2%` and `pgbouncer maxwait > 5s`. |
| 21:03:00 | Post 2. Pods reach 120: 2,400 worker threads. |
| 21:05:40 | **Alert:** `redis shard-7 latency p99 > 20ms`. Everyone stares at Redis. |
| 21:07:00 | Kalyani: "Ma says everyone's feed shows the same comedian post and nothing else, and now nothing at all." |
| 21:07:30 | Post 3. |
| 21:09:00 | Keerthi declares SEV-1. Lalita: "Show me the fan-out." |
| 21:10:30 | Post 4. Primary CPU 100%. Likes and comments fail with no connection. |
| 21:14:00 | **Peak: 46,000 RPS. Feed errors 31%.** Feed p99 2.8 s for the requests that succeed. |
| 21:16:00 | **CEO interruption:** "She's on national TV telling people to open Sangam. The channel is putting our logo on screen. Do NOT let it be an error page." |
| 21:17:00 | Experiment: Kishore enables an old, dormant in-process post cache on all web pods. Errors fall from 31% to 24%. |
| 21:19:00 | Kishore finds `OFFSET 2481000` in `pg_stat_activity`. |
| 21:20:00 | The dormant cache is rolled back: it has no TTL and shows like counts frozen at 21:17. |
| 21:21:00 | Phase A begins: kill switch `fanout.pause_over = 1000000`, queued jobs dropped. |
| 21:24:00 | Feed errors 9%. Gauravi, deadpan: "Is this a safety incident?" Keerthi: "Only for the database." |
| 21:24:30 | Emergency read-merge: the feed injects the comedian's last 20 posts for her followers. |
| 21:26:30 | Fan-out moved to its own pool of 40 on replica-2; pods capped at 40 × 8 threads. `cl_waiting` 0. |
| 21:29:00 | The hot post is served from an in-process L1 cache with a 2 s TTL. Shard 7 CPU 41%. |
| 21:33:00 | Retries capped at 3, with exponential backoff and jitter. |
| 21:34:00 | Post 5 arrives: no fan-out; the read-merge shows it to her followers within 2 s. |
| 21:40:00 | Growth stops `onboarding-importer` from auto-following the comedian. |
| 21:47:00 | Feed errors 0.2%; p99 410 ms. |

### The war room

```plaintext
#inc-doorbells (created 21:09 by keerthi.shetty) · SEV-1

[PagerDuty] TRIGGERED  #212  sangam-feed
  feed 5xx > 2% (2m)           current: 14.6%
  pgbouncer maxwait > 5s       current: 9s   pool: adda/sangam
  redis shard-7 p99 > 20ms     current: 31ms
  assigned: keerthi.shetty     escalated: ramesh.bose, lalita.krishnan

keerthi.shetty    21:09  SEV-1. I'm IC. Three alerts. Graphs before guesses. Kishore: error
                         breakdown by exception class. Ramesh: pool. Lalita: fan-out.
ramesh.bose       21:10  Redis shard 7 is on fire. 97% CPU. That's the comedian's post key, has to be.
kishore.das       21:11  errors: ConnectionTimeoutError 61%, Redis::TimeoutError 23%, budget exceeded 16%
lalita.krishnan   21:11  So the biggest bucket is the database pool, not Redis.
ramesh.bose       21:12  SHOW POOLS: cl_active 300 cl_waiting 1870 maxwait 14. We're out of connections.
keerthi.shetty    21:12  Who holds them?
ramesh.bose       21:13  pg_stat_activity by application_name: fanout-worker 291. adda-web 7.
kishore.das       21:13  291?? there are 2,400 worker threads. they're all queued for the pool
                         behind... themselves
lalita.krishnan   21:14  And web is queued behind them. Web's checkout timeout is 1s. Maxwait is 14.
kalyani.verma     21:16  She's on national TV telling people to open Sangam. The channel is putting
                         our logo on screen. Do NOT let it be an error page.
keerthi.shetty    21:16  Heard. Five minutes to a decision.
kishore.das       21:17  trying the old post_cache flag on web pods for the hot key
keerthi.shetty    21:18  Errors 31 -> 24. Helps a bit. Doesn't touch the pool.
kishore.das       21:19  found something. the top fanout query has OFFSET 2481000
lalita.krishnan   21:19  OFFSET. Again. Every batch re-reads every follower before it.
                         That's why jobs time out, and why they retry, and why they never finish.
kishore.das       21:20  post_cache rolled back, it has no TTL, like counts frozen since 21:17
keerthi.shetty    21:20  Decision: kill switch for authors over 1M followers. Drop the queued jobs.
                         Her followers miss her posts until we merge at read. Objections?
lalita.krishnan   21:20  None. Pause it.
ramesh.bose       21:21  fanout.pause_over=1000000 set. 18,400 jobs dropped.
gauravi.saxena    21:24  Is this a safety incident?
keerthi.shetty    21:24  Only for the database.
keerthi.shetty    21:24  Errors 9%. Next: separate pool for fan-out, then the hot key.
kalyani.verma     21:25  Ma's feed is back. Ma asks why we were down. I said "popularity".
                         She said "that's not an answer".
```

At 21:30 the channel cut to the break. Sangam's logo sat on screen for eleven seconds, and the app behind it worked.

## 4 · Live debugging

### Step 1 · Errors by cause, not by count

Keerthi's first ask: errors by exception class, from the web pods' logs.

```plaintext
feed errors by class (21:10–21:14, 31% of feed requests failing)
  ActiveRecord::ConnectionTimeoutError       61%    could not obtain a connection in 1.000 s
  Redis::TimeoutError (shard-7)              23%    read timeout 25 ms
  RequestBudgetExceeded                      16%    800 ms budget spent on retries
```

The loudest alert was Redis; the biggest bucket was the pool.

### Step 2 · The pool

```plaintext
pgbouncer=# SHOW POOLS;
 database |  user  | cl_active | cl_waiting | sv_active | sv_idle | sv_used | maxwait | pool_mode
----------+--------+-----------+------------+-----------+---------+---------+---------+-------------
 sangam   | adda   |       300 |       1870 |       300 |       0 |       0 |      14 | transaction
```

PgBouncer keeps one pool per user and database pair. Web and fan-out both connect as `adda`, so they share the pool of 300 server connections. All 300 are busy (`sv_active 300`, `sv_idle 0`) and 1,870 clients are queued. The oldest has waited 14 seconds. Web requests give up after 1 second.

### Step 3 · Who holds the connections?

```sql
SELECT application_name, state, left(query, 70) AS query, count(*)
FROM pg_stat_activity WHERE datname = 'sangam' AND usename = 'adda'
GROUP BY 1, 2, 3 ORDER BY 4 DESC LIMIT 4;

 application_name | state  |                                 query                                  | count
------------------+--------+------------------------------------------------------------------------+-------
 fanout-worker    | active | SELECT follower_id FROM follows WHERE followee_id = 7700001 ORDER BY f |   291
 adda-web         | active | SELECT "posts".* FROM "posts" WHERE "posts"."id" IN (9182736455, 9182 |     7
 sidekiq-notify   | active | INSERT INTO "notifications" ("user_id", "kind", "actor_id", "post_id", |     2
```

Two hundred and ninety-one of 300 connections are fan-out workers reading the comedian's follower list. Web has seven. And the fan-out query text, expanded, ends in `OFFSET 2481000`.

Why do so many *feed* requests need the database at all? Normally only 4% do, for timeline rebuilds. But tonight, every hydration read that timed out on shard 7 fell back to SQL, and joined the queue for the pool. The hot key was turning its own failures into pool failures.

### Step 4 · Why each batch is slow

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT follower_id FROM follows
WHERE followee_id = 7700001
ORDER BY follower_id LIMIT 1000 OFFSET 2481000;

 Limit  (actual time=1189.4..1190.1 rows=1000 loops=1)
   Buffers: shared hit=9721
   ->  Index Only Scan using follows_followee_follower_idx on follows
         (actual time=0.03..1120.8 rows=2482000 loops=1)
         Index Cond: (followee_id = 7700001)
         Heap Fetches: 0
 Planning Time: 0.1 ms
 Execution Time: 1190.3 ms
```

The index is right, `(followee_id, follower_id)`, built in Chapter 1 for "who follows me?", and the scan is index-only. It still takes 1.19 s, because skipping 2,481,000 entries means walking past every one. At about 0.5 ms per 1,000, batch 0 costs 0.5 ms and the last batch 2.5 s; the average is about 1.25 s. That alone fits inside the 5 s job timeout; the wait for a pooled connection (up to 14 s) on a CPU-saturated primary is what pushes most batches past it.

Kishore turned to the first page of his Why Book: *"Why is OFFSET bad if the index makes it fast?"* Underlined beneath it: *"OFFSET still does the work."*

### Step 5 · The hot key on shard 7

```bash
$ redis-cli -c -h redis-shard-7 --hotkeys
# Scanning the entire keyspace to find hot keys as well as
# average sizes per key type.
...
-------- summary -------
Sampled 871204 keys in the keyspace!
hot key found with counter: 255   keyname: "post:{9182736455}"
hot key found with counter: 255   keyname: "likes:{9182736455}"
hot key found with counter: 188   keyname: "tl:{30051}"

$ redis-cli -h redis-shard-7 --latency
min: 0, max: 61, avg: 9.84 (1520 samples)

$ redis-cli -h redis-shard-7 SLOWLOG GET 10
(empty array)
```

`--hotkeys` works because the cluster runs `allkeys-lfu`; two keys sit at the LFU counter's maximum. The main thread is at 97% CPU, and `SLOWLOG` is empty: no command is slow, there are just too many for one thread.

Why are *both* keys on shard 7? A Redis Cluster slot is CRC16 of the key modulo 16,384, but if the key has a hash tag in braces, only the text inside is hashed. Both keys hash just `9182736455`, so they share a slot: deliberate once, so a post and its counter could be read together. Tonight it put both hottest keys on one single-threaded process:

```plaintext
shard 7 · 21:14 (ops per second)
  GET post:{9182736455}        25,200   feed hydration (90% of 28,000 feed reads)
  GET post:{9182736455}         5,280   post opens (60% of 8,800)
  GET likes:{9182736455}       30,480   a like count for every hydration and open
  INCR likes:{9182736455}       2,940   70% of 4,200 likes per second
  ------------------------------------
  two keys                     63,900
  everything else on shard 7  ~30,000
  total                       ~94,000   CPU 97%   p99 38 ms (normally 0.4 ms)
  egress on post object reads  30,480 x 3.1 KB = 94.5 MB/s, about 760 Mbit/s
```

Every key on shard 7 got slow, including innocent timelines that happened to hash there.

### Step 6 · The fan-out queue and the autoscaler

```plaintext
sidekiq · queue fanout · 21:14
  enqueued 18,400   busy 2,400   retries pending 3,911   retry ratio (30 min) 62%
autoscaler · fanout
  pods 120 (from 20 at 20:58)   target_per_pod 150   desired pods 123   max 100000
primary · CPU 100%   load 61   connections in use 300 of 300 via adda/sangam
```

Sixty-two per cent of batches timed out at 5 s and retried immediately from the same OFFSET, just as slowly. The queue never shrank, so the autoscaler kept adding pods, each with 20 more threads queueing for the same 300 connections.

> **Wait, why this?** *"Why didn't autoscaling help? More workers should finish the backlog faster."* — Kishore
>
> **Reasoning and trade-offs:**
> - **The workers weren't the bottleneck.** The primary's CPU and the pool of 300 connections were. Each extra worker thread added demand for the same scarce resource and produced nothing.
> - **It made things worse.** More threads meant more contention, longer waits, more 5 s timeouts, more immediate retries, a longer queue, and so more pods. Autoscaling on backlog formed a positive feedback loop with the overload it was meant to absorb.
> - **And it starved the innocent.** Every new worker thread queued in the same pool as web requests, so the website lost connections in proportion to the workers' growth.
> - **The rule:** scale on the constrained resource (database CPU, pool wait time, downstream latency), cap the maximum, and let the queue grow when the downstream is full. A growing queue is information; a growing worker fleet is load.
> - **When backlog autoscaling wins:** when the work is CPU-bound in the workers themselves and the downstream has slack, such as image resizing, or stateless transcoding with its own storage.

### Red herring: the Redis hot key

Shard 7 was the loudest thing in the room, with its own alert and a clear story: "her post is too popular". It was real, and caused 23% of errors. But two experiments, one accidental, showed it wasn't the main cause:

- **Fix the hot key alone.** From 21:17 to 21:20, Kishore's dormant in-process cache took most of the load off shard 7. Feed errors fell from **31% to 24%**. The pool stayed full.
- **Fix the pool alone.** At 21:21, with the dormant cache rolled back and shard 7 hot again, the kill switch stopped fan-out. Within three minutes, feed errors fell from **31% to 9%**.

The hot key contributed. The pool was the outage.

### The root cause

Feed errors at 21:14, 31% of feed requests:

| Cause | Share of errors |
|---|---|
| Database pool checkout timeouts: fan-out workers starving web | 61% |
| Redis shard-7 timeouts: the hot key | 23% |
| Request time budget exceeded by retries | 16% |

**The chain:** one author with 5.0M followers → 5,000 batch jobs per post → OFFSET makes the average batch take 1.25 s and later ones up to 2.5 s → add the pool wait on a saturated primary, and 62% time out at 5 s and retry immediately → the queue never drains → the autoscaler adds pods to 2,400 threads → they share one pool of 300 with web traffic → the pool fills with fan-out work and web can't get a connection within 1 s → feeds, likes and comments fail. In parallel, every feed request hydrates her post and its like count from a single shard; that shard melts, and its timeouts fall back to SQL, adding to the queue for the pool.

Total queued database work for four posts: 4 × 6,250 = 25,000 CPU-seconds, multiplied by 2.6 from retries to about **65,000 CPU-seconds**, about **34 minutes** of the entire 32-core primary. That's what the kill switch threw away at 21:21.

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 21:21 | Kill switch: pause fan-out for authors with more than 1M followers; drop 18,400 queued jobs | Her followers miss her posts until the read-merge hack ships |
| 21:24 | Emergency read-merge: the feed injects the comedian's last 20 posts for her followers | A hard-coded author ID in the feed code; deleted in Phase B |
| 21:26 | Separate PgBouncer pool for fan-out: DB user `fanout_ro`, pool 40, on replica-2. Workers capped at 40 pods × 8 threads | Normal fan-out p99 rises from 6 s to 25 s; replica lag can deliver a post to someone who just unfollowed |
| 21:29 | L1 in-process cache, 2 s TTL, for posts read more than 10,000 times a second; 8 Redis copies of the hot post object | A deleted post can stay visible for up to 2 s; deletes must purge 8 copies |
| 21:33 | Retries: at most 3, exponential backoff with jitter | Some jobs end in the dead-letter queue for review |
| 21:40 | Growth stops `onboarding-importer` from auto-following the comedian, from the job's own admin panel | Growth's "one-tap" funnel drops; Kalyani agrees. The job keeps running for contact imports, writing `follows` with its own `importer_rw` login |
| Next day | Keyset follower batches: `WHERE followee_id = :aid AND follower_id > :last ORDER BY follower_id LIMIT 1000` | None. A pure win. |

The kill switch, as shipped at 21:21:

```ruby
# FanoutJob.enqueue_for — 21:21
def self.enqueue_for(post)
  return if post.author.follower_count > Flags.int("fanout.pause_over", default: Float::INFINITY)
  # ... unchanged
end
```

The pool split, at 21:26:

```ini
; pgbouncer.ini — 21:26
[databases]
sangam        = host=sangam-pg dbname=sangam
sangam_fanout = host=sangam-pg-replica-2 dbname=sangam pool_size=40

[pgbouncer]
pool_mode = transaction
default_pool_size = 300
```

The hot-key copies came with a trap. Kishore's first attempt wrote eight copies as `post:{9182736455}:r0` to `post:{9182736455}:r7`, and shard 7's load didn't move. Lalita spotted it in a minute: the hash tag is still `{9182736455}`, so all eight copies hash to the same slot. The version that worked puts the copy number *inside* the braces, `post:{9182736455:r3}`, so each copy hashes differently and lands on a different shard. Readers pick a copy at random.

### Phase B · The permanent fix

**Design goals:** the cost of a post is bounded whoever wrote it; a storm in one workload can't take connections, CPU or Redis capacity from another; feeds stay inside the SLO for followers of any author; no key needs more than a fraction of one shard; and new consumers of "a post was created" don't touch the post path.

**1. Hybrid fan-out: classify authors by cost, not fame.** An author is in **Sitara mode** (pull) when their 30-day-active followers exceed **100,000**. The classification runs nightly on the graph replicas, and immediately when a follow spike is detected (more than 5,000 new follows in an hour). Everyone else stays in **push mode**.

```sql
-- nightly Sitara candidates, on graphdb replicas (mode changes apply hysteresis, below)
SELECT f.followee_id, count(*) AS active_followers
FROM follows f
JOIN user_activity a ON a.user_id = f.follower_id
WHERE a.last_seen_at > now() - interval '30 days'
GROUP BY f.followee_id
HAVING count(*) > 80000;
```

```mermaid
stateDiagram-v2
    [*] --> Push
    Push --> Sitara: active followers over 100,000
    Push --> Sitara: follow spike over 5,000 per hour
    Sitara --> Push: active followers under 80,000 for 7 nights
    Sitara --> Sitara: nightly recheck
    Push --> Push: nightly recheck
```

**Push mode** fans out only to 30-day-active followers; inactive users get their timeline rebuilt at next login by a new, rate-limited `rebuild-svc`. **Sitara mode** costs one write per post, `ZADD celeb:{author_id}` (capped at 200), and each user keeps `sitara_following:{user_id}`, the Sitaras they follow (6 on average, capped at 100).

> **Wait, why this?** *"Why not pull for everyone? Then a big account can never do this again."* — Kalyani
>
> **Reasoning and trade-offs:**
> - **Pull makes every read a scatter-gather.** The average user follows 195 accounts. Pull for everyone means each of 28,000 feed reads per second asks up to 195 author lists for recent posts and merges them: up to 5.5M list reads per second, to save 69,000 timeline writes per second. That moves the cost to the side that happens 7.5 times more often.
> - **Hybrid puts each cost where it is small.** Most authors have few active followers, so pushing their posts is cheap. Most users follow only a handful of Sitaras, so pulling those few lists at read time is cheap. The comedian's post costs one write; her followers' feeds cost about six extra list reads.
> - **The price is a second code path:** a merge at read time, a classification job, hysteresis, and a feed that is slightly more complex to reason about.
> - **When pull-only wins:** products where reads per write are low (a rarely-read activity log), followings are tiny, or freshness at read time matters more than read latency.

> **War story:** Twitter met the same wall in 2013. As summarised from a public talk, median delivery of a tweet to a million followers was about 3.5 s, but the p99 could reach five minutes, and replies sometimes appeared before the tweets they answered. Twitter had begun merging very large accounts at read time. Fan-out on write has a tail that grows with follower count; the fix is to move the outliers to the read path.

**2. The read path, in a new Go service, `feed-svc`.**

It reads `tl:{uid}` and each followed Sitara's `celeb:` list in one pipeline, k-way merges by score with deduplication, filters deleted and hidden posts, hydrates through L1, Redis and `adda-core`, and returns 20 posts with a cursor.

```go
// feed-svc/page.go (shape only; check your Redis client's current API)
func (s *Svc) Page(ctx context.Context, uid int64, cur Cursor) ([]Post, Cursor, error) {
    ctx, cancel := context.WithTimeout(ctx, 150*time.Millisecond)
    defer cancel()

    sitaras, err := s.rdb.SMembers(ctx, fmt.Sprintf("sitara_following:{%d}", uid)).Result()
    if err != nil { sitaras = nil } // degrade: push timeline only

    pipe := s.rdb.Pipeline()
    lists := []*redis.ZSliceCmd{pipe.ZRevRangeByScoreWithScores(ctx,
        fmt.Sprintf("tl:{%d}", uid), &redis.ZRangeBy{Max: cur.Max(), Min: "-inf", Count: 40})}
    for _, aid := range sitaras {
        lists = append(lists, pipe.ZRevRangeByScoreWithScores(ctx,
            "celeb:{"+aid+"}", &redis.ZRangeBy{Max: cur.Max(), Min: "-inf", Count: 20}))
    }
    _, _ = pipe.Exec(ctx)

    ids := kWayMergeDedup(lists, 20)         // by score desc, then ID desc
    ids = s.filterVisible(ctx, uid, ids)     // deleted, hidden; blocks come in Chapter 4
    posts := s.hydrate(ctx, ids)             // L1 -> Redis -> adda-core
    return posts, NextCursor(ids), nil
}
```

Chapter 2's rule (score = millisecond timestamp, member = post ID) now pays off: posts get **Sangam IDs**, 64 bits made of 41 bits of milliseconds since the Sangam epoch, 12 bits of shard and 10 of sequence. They don't fit exactly in a Redis score, a double, but are safe as members.

**3. Hot keys.** `feed-svc` keeps the hottest posts in an in-process L1 for 2 s, with Redis client-side caching in tracking mode, so an edit or delete sends an invalidation before the TTL. Keys above 20,000 reads a second get N copies, numbered inside the hash tag. Like counters leave the post's slot: post 9182736455's counter becomes `likes:{c9182736455}`, a different hash tag and so a different slot. (The rest of the season writes it `likes:{post_id}` for short.)

**4. Bounded fan-out, in a Go service, `fanout-workers`.**

30 pods × a semaphore of 64; follower lists from `graph-svc` read replicas through their own pool of 60, with keyset paging and an `active_only` filter; a global token bucket of 150,000 ZADD per second (2.2 times normal, 5,000 per pod); and a hard maximum of 30 pods.

```go
// fanout-workers/run.go (shape only)
var (
    sem     = make(chan struct{}, 64)                       // per-pod concurrency bound
    limiter = rate.NewLimiter(rate.Limit(5000), 5000)       // 150,000/s across 30 pods
)

func handle(ctx context.Context, ev PostEvent) error {
    if ev.AuthorMode == "sitara" { return nil }             // one ZADD to celeb: already done
    after := int64(0)
    for {
        page, err := graph.ActiveFollowers(ctx, ev.AuthorID, after, 1000) // keyset, replicas, pool 60
        if err != nil { return err }                        // retried with backoff and jitter, max 3
        if len(page) == 0 { return nil }
        sem <- struct{}{}
        if err := limiter.WaitN(ctx, len(page)); err != nil { <-sem; return err }
        writeTimelines(ctx, page, ev.PostID, ev.ScoreMs)    // pipelined ZADD + trim
        <-sem
        after = page[len(page)-1]
    }
}
```

**5. Service boundaries.** The first split of the monolith, drawn on Lalita's napkin along the lines where the incident crossed:

- **`adda-core`**: posts and users; the slimmed monolith.
- **`graph-svc`**: follows and, soon, blocks, on its own PostgreSQL cluster, `graphdb`. The migration plan moved four writers of `follows` behind its API: follow, unfollow, the block clean-up job and account deletion.
- **`feed-svc`**, **`fanout-workers`**, **`notify-svc`** (own queue, pool and limits) and **`rebuild-svc`**.

**6. Kafka and the transactional outbox.** A post and its event are written in one local transaction; a relay publishes the event to `post-events` (64 partitions, keyed by `author_id`, so each author's events stay in order), where fan-out, notifications and, later, search and trending each consume it independently.

```sql
CREATE TABLE outbox_events (
  id           bigserial PRIMARY KEY,
  topic        text        NOT NULL,      -- 'post-events'
  key          bigint      NOT NULL,      -- author_id: the Kafka partition key
  payload      jsonb       NOT NULL,      -- post_id, author_id, author_mode, score_ms
  created_at   timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);

BEGIN;
INSERT INTO posts (id, author_id, client_post_id, caption, created_at) VALUES (...);
INSERT INTO outbox_events (topic, key, payload) VALUES ('post-events', :author_id, :payload);
COMMIT;

-- relay loop: publish in order, mark as sent
SELECT id, key, payload FROM outbox_events
WHERE published_at IS NULL ORDER BY id LIMIT 500 FOR UPDATE SKIP LOCKED;
```

### The architecture after the fix

```mermaid
flowchart TD
    App["Mobile app and web"] --> GW["API gateway"]
    GW --> Feed["feed-svc, Go<br/>merge push and Sitara lists, L1"]
    GW --> Core["adda-core<br/>posts, users, outbox"]
    GW --> Graph["graph-svc<br/>follows, own pool"]
    Feed --> RC["Redis Cluster<br/>tl:, celeb:, sitara_following:"]
    Core --> PG["sangam-pg<br/>pool per workload"]
    Core --> Kafka["Kafka post-events<br/>64 partitions, key author_id"]
    Kafka --> Fan["fanout-workers, Go<br/>30 pods x 64, 150k ZADD/s cap"]
    Kafka --> Notify["notify-svc<br/>own queue and limits"]
    Fan --> Graph
    Fan --> RC
    Graph --> GDB["graphdb<br/>replicas, pool 60"]
    Rebuild["rebuild-svc<br/>rate-limited"] --> RC
    Rebuild --> Graph
```

What happens now when a Sitara posts, and a follower opens the feed:

```mermaid
sequenceDiagram
    participant C as Comedian app
    participant Core as adda-core
    participant K as Kafka post-events
    participant FW as fanout-workers
    participant R as Redis Cluster
    participant U as Follower app
    participant F as feed-svc
    C->>Core: POST post
    Core->>Core: insert post and outbox row, one transaction
    Core->>R: ZADD celeb author, cap 200
    Core->>K: relay publishes event, key author_id
    K->>FW: event, author_mode sitara
    FW-->>K: skip, no timeline writes
    U->>F: GET feed
    F->>R: tl uid plus celeb lists for 6 Sitaras, one pipeline
    F->>F: k-way merge, filter, hydrate via L1
    F-->>U: 20 posts including the new one
```

**Rehearsal results.** Three weeks later, Keerthi replayed a synthetic Sitara post from a **6M-follower** test account against a production-shaped load of **46,000 RPS**:

- the post cost **1 ZADD** to `celeb:` and **zero** timeline writes;
- feed p99 was **180 ms**, against 2.8 s in the incident;
- PgBouncer `cl_waiting` stayed at **0** in every pool;
- the merge added **2.1 ms at p50 and 9 ms at p99**;
- in the same test, a push-mode author with **80,000 active followers** was fanned out in **1.9 s**.

Gauravi watched from the back and asked one question, about the 2 s cache. It's Q3 below.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why set the Sitara threshold on active followers, not total followers?

*Asked by Lalita.*

**Reasoning and trade-offs:** A push-mode post costs one write per timeline, and from Phase B on only active followers get one. So active followers measure the cost. The comedian had 5.0M followers but 2.6M active: 2.4M writes went to people who would never read them. Total followers is a vanity metric; active followers is a cost metric, and an old account with 2M mostly dormant followers may be cheap to push. A total-count threshold wins only when you can't compute activity cheaply, such as a new product with no activity data yet.

### Q2. Why separate pools per workload, instead of one bigger pool?

*Asked by Keerthi.*

**Reasoning and trade-offs:** A bigger shared pool lets the noisy workload take more. With 800 connections the workers would have taken 800, and the primary's 32 cores, not its connection count, were the real limit, so more connections means more contention. Separate pools are bulkheads: web, fan-out and notifications each get their own compartment, and a storm can only exhaust its own. The cost is tuning several pools and some idle capacity in each. One pool wins when workloads share a priority and a shape, such as two similar web services.

### Q3. Why does the 2-second L1 cache worry the Trust and Safety team?

*Asked by Gauravi.*

**Reasoning and trade-offs:** When a post is taken down, people expect it gone. A 2 s TTL means some pods could serve it for 2 s more, and eight Redis copies mean a takedown must purge eight keys. It is acceptable only because deletes also send invalidations through Redis client-side tracking, so the TTL is a backstop, not the mechanism. Gauravi asked for one more rule, adopted that day: takedowns write a tombstone that `feed-svc` checks on every hydration, so no cached copy is shown after a takedown. Longer TTLs win only for immutable data, such as image bytes.

### Q4. Why bring in Kafka now? Sidekiq worked for two years.

*Asked by Ramesh.*

**Reasoning and trade-offs:** Sidekiq is a job queue: one job, one consumer. "A post was created" now has several consumers (fan-out, notifications, search, soon trending), each at its own pace. With jobs, the post path enqueues one per consumer and grows with every new team. A log lets each consumer group read and replay independently, and keying by `author_id` keeps each author's events in order. The cost is a cluster to run, the outbox discipline and idempotent consumers. Sidekiq still wins for single-consumer background jobs, and stays in `adda-core` for those.

## 7 · The cliffhanger

**Two months later. A Tuesday in November, 18:40.**

Hybrid fan-out has since carried three more Sitaras, including a cricketer, with no extra timeline writes. Blocks, which used to be a table in `adda`, now live in `graph-svc` too, announced on a Kafka topic, `graph-events`, so that feeds and notifications can filter them out.

Gauravi has spent the afternoon reading the block design with Lalita. She stops on one panel and turns her laptop around.

```plaintext
graph-svc -> graph-events (48 partitions, key = target_id)
  consumer lag p50 0.8 s   p99 4.1 s   max (7d) 92 s
feed-svc block filter: cache blocked:{a}:{b}  TTL 300 s
notify-svc block check: reads same cache
```

She circles **TTL 300 s** in red on a printout.

> **Gauravi:** "So a block can take five minutes to work?"
>
> **Lalita:** "Usually under a second. The TTL is for the negative answer, 'not blocked', and the events update it."
>
> **Gauravi:** "Usually. And the 92 seconds of lag?"

Lalita doesn't answer. She finds the napkin from the design review where she approved `key = target_id` for `graph-events` ("ordering per target keeps follower counts exact") and looks at it for a long time.

Then Kalyani walks in with champagne and plastic cups.

> **Kalyani:** "We just passed **ten million registered users**. And for the T20 season, we're launching **Charcha**, live trending, and **real-time notifications** over WebSockets."

Keerthi takes a cup, doesn't drink from it, and updates the whiteboard: *"Days since last fan-out incident: 58."* Underneath she adds a question mark.

Kishore writes one line in the Why Book: *"Why do follower counts and blocks share a topic?"*

**→ Next: [Chapter 4 · The Block That Didn't](#sc-s3-c4)**

## The maths, step by step

Money figures are the scenario's own and illustrative.

**1. The request mix at 21:14.**

- Reads: 28,000 + 8,800 + 3,800 = **40,600**. Writes: 4,200 + 700 + 300 + 200 = **5,400**.
- Total **46,000 RPS**. Read:write = 40,600 ÷ 5,400 = **7.5 : 1**.

**2. Normal fan-out.** 300 posts per second × 230 followers = **69,000 ZADD per second**. The Phase B token bucket of 150,000 per second is 150,000 ÷ 69,000 = **2.2 times** normal.

**3. One comedian post with OFFSET batching.**

- 5.0M followers ÷ 1,000 per batch = **5,000 batch jobs** per post.
- Batch *k* skips *k* entries, so it scans *k* + 1,000 index entries at about 0.5 ms per 1,000.
- Offsets run from 0 to 4,999,000, so the average offset is about 2.5M: about 2,501 thousand entries × 0.5 ms ≈ **1.25 s** per batch. The last batch costs about 2.5 s.
- Per post: 5,000 × 1.25 s = **6,250 CPU-seconds**. On a 32-core primary that's 6,250 ÷ 32 ≈ **195 s** of the whole machine.
- With keyset batches, every batch scans only 1,000 entries: 5,000 × 0.5 ms = **2.5 s** of CPU per post, 2,500 times less.
- OFFSET makes the total quadratic: the sum of offsets is about 5,000 × 2.5M = 12.5 billion entries walked, against 5 million with keyset.

**4. Four posts and retries.**

- 4 × 6,250 = **25,000 CPU-seconds**.
- 62% of attempts time out and retry immediately. Expected attempts per job = 1 ÷ (1 − 0.62) = **2.63, about 2.6**.
- 25,000 × 2.6 = **65,000 CPU-seconds**, and 65,000 ÷ 32 cores = 2,031 s, about **34 minutes** of the entire primary. That's the work the kill switch discarded.

**5. Pool demand on a normal evening.**

- Timeline misses: 4% × 28,000 = 1,120 rebuilds per second × 40 ms = **45 connections** busy (Little's law).
- Writes: 5,400 per second × 5 ms = **27**.
- Hydration misses to SQL: about **8**.
- Total about **80 of 300**: plenty of headroom, as long as nobody else is in the pool.

**6. Pool demand in the storm.**

- Fan-out threads: 120 pods × 20 = **2,400**. Each holds a connection for about 1.25 s per batch.
- At the moment of `SHOW POOLS`, about 2,090 worker threads and about 80 web requests wanted a connection: 2,170 clients for 300 connections, so **300 active and 1,870 waiting**.
- `pg_stat_activity`: 291 fan-out + 7 web + 2 notify = **300**. Web held 7 connections against a normal need of about 80, so about nine web requests in ten that needed the database failed after the 1 s checkout timeout.

**7. Shard 7, the hot key.**

- Feed hydration GETs of the post: 28,000 × 0.9 = **25,200** per second.
- Post opens: 8,800 × 0.6 = **5,280** per second.
- Like-count reads, one per hydration or open: 25,200 + 5,280 = **30,480** per second.
- Like INCRs: 4,200 × 0.7 = **2,940** per second.
- Two keys: 25,200 + 5,280 + 30,480 + 2,940 = **63,900** ops per second. Plus about 30,000 normal = **about 94,000** on one single-threaded shard.
- Egress for the post object: 30,480 × 3.1 KB = 94,488 KB/s ≈ 94.5 MB/s, × 8 = **about 760 Mbit/s** from one Redis process.

**8. Timeline cache size.** 3.9M monthly active users × 500 × 64 B = 124,800,000,000 B = **124.8 GB**, across 12 shards = **10.4 GB** each.

**9. The hybrid read cost.**

- The average user follows 6 Sitaras: 6 extra list reads per feed request, in one pipeline. At 28,000 feed reads per second, 6 × 28,000 = **168,000** extra Redis reads per second, spread by author.
- In exchange, the comedian's four posts cost 4 ZADDs instead of 20M timeline writes and 25,000 CPU-seconds.

**10. Bounded fan-out.** 30 pods × 64 = **1,920** concurrent batches at most. An 80,000-active-follower author needs 80,000 ÷ 150,000 ≈ 0.53 s of the global write budget; 1.9 s end to end in the rehearsal.

**11. Cost (illustrative).** About $180,000 a month (illustrative). Phase B adds services but drops inactive-follower writes; the team budgeted it as cost-neutral within about 5%.

## In plain English

Think of a wedding caterer. For a party of 50, the waiters carry a plate of sweets to every table. That's push: the work happens at serving time, and every guest gets their plate without moving. Now a film star's family of 5,000 arrives, and the caterer tries to carry 5,000 plates through one kitchen door. The waiters jam the door, the regular guests' dinner can't get out, and the whole wedding goes hungry.

The fix is a sweet counter for the star's family: one tray, and the guests walk up and take what they want. That's pull. Everyone else still gets table service. Each guest's dinner is assembled from their table plate plus whatever they picked up at the counter: hybrid.

Where the analogy breaks: at a real counter, guests queue in one line, and that is the hot key. Five thousand people reaching for one tray is the same problem again, which is why the tray gets copies (eight Redis copies) and a small plate at every table, refilled every two seconds (the L1 cache).

## Edge cases and exceptions

- **Becoming a Sitara is itself a fan-out.** Every active follower's `sitara_following` set needs one `SADD`, once, through the same rate limiter. Until it finishes, some followers miss the author's posts.
- **Switching back can lose posts.** Recent posts exist only in `celeb:`; keep reading it for a grace period or backfill timelines.
- **Hysteresis is not optional.** Without separate thresholds (100,000 up, 80,000 down), authors near the line flip nightly and pay the switch each time.
- **Superfans pay at read time.** A user following 100 Sitaras makes every feed read 100 list reads; the cap bounds it, a short per-user merge cache would bound it more.
- **Keyset batches can miss a follower who arrives mid-scan** with a lower ID. The next post catches them.
- **Copies multiply invalidation.** A takedown of a hot post writes nine keys; tombstones close the gap if one is missed.
- **The outbox relay must keep per-author order.** Two uncoordinated relays can publish one author's events out of order.
- **Inactive users pay on return,** and a sudden wave of returners can swamp `rebuild-svc` if its rate limit isn't sized for it.

## How to use this in an interview

The celebrity problem is the centrepiece of news-feed interviews: the cost formula, a defensible hybrid threshold, and the failure modes of fan-out workers.

**Things to say:**

1. "Fan-out on write costs posts × followers. It's cheap for the median author and unbounded for the tail, so I'll classify authors by cost, using active followers."
2. "Reads merge the precomputed timeline with the recent posts of the few high-cost authors a user follows, and I'll estimate that merge cost."
3. "Fan-out workers get a hard concurrency limit, their own pool, a token bucket and jittered retries. I'd autoscale on downstream latency, not queue depth."
4. "Hot keys need detection and a playbook: local caching, copies with distinct hash tags, counters apart from objects."

| Red flag | Strong answer |
|---|---|
| "Autoscale the workers" to clear a fan-out backlog | "The database is the constraint; I'd cap workers, give them their own pool and let the queue absorb it" |
| "Pull for everyone" to avoid the celebrity problem | "Hybrid: push for the many small authors, pull for the few with huge active followings, merged at read" |
| One connection pool for all workloads | Bulkheads: a pool per workload, sized to its share of the real bottleneck |

**Bar-raiser follow-up:** *"Your hybrid threshold is 100,000 active followers. A user follows 40 Sitaras and opens the app 200 times a day. Is your read path still fine, and what would you change if 5% of users looked like this?"*

**Answer:** Each of that user's reads pipelines 41 sorted-set reads, about 12 to 16 ms of extra Redis work: fine for one user. At fleet level, if such users make 20% of feed requests, that's 0.2 × 28,000 × 40 ≈ 224,000 extra list reads per second. Options: cache each heavy user's merged Sitara list for a few seconds (Sitara posts are rare, so it's mostly hits); push Sitara posts only to their most engaged followers; or rank and cap the lists merged per page. Measure first: the distribution of Sitara follows per user.

## Mini-challenges

> **Mini-challenge:** The comedian has 5.0M followers. Fan-out reads them in batches of 1,000 with `OFFSET k`, and the index walk costs about 0.5 ms per 1,000 entries scanned. Estimate the total database CPU per post with OFFSET, and with keyset paging (`follower_id > :last`). Then explain in one sentence why the difference is so large.

<details><summary>Answer</summary>

With OFFSET, batch *k* scans its offset plus 1,000 entries. Offsets run from 0 to 4,999,000, averaging about 2.5M, so the average batch scans about 2.5M entries: 2,500 × 0.5 ms ≈ 1.25 s. There are 5,000 batches: 5,000 × 1.25 s = **6,250 CPU-seconds** per post.

With keyset, every batch seeks straight to its starting follower and scans 1,000 entries: 5,000 × 0.5 ms = **2.5 CPU-seconds** per post.

The ratio is 2,500 to 1. OFFSET makes each batch re-walk everything before it, so the total grows with the *square* of the follower count, while keyset grows linearly: double the followers and OFFSET costs four times as much.

</details>

> **Mini-challenge:** PgBouncer has one pool of 300 server connections. Web normally needs about 80 at once and gives up after waiting 1 s. Fan-out has 2,400 threads, each holding a connection for about 1.25 s per batch. Roughly what happens to web requests? If you give fan-out its own pool, how big should web's pool be?

<details><summary>Answer</summary>

PgBouncer serves waiting clients roughly in arrival order, and fan-out threads vastly outnumber web requests: about 2,400 against 80. Almost every free connection goes to a fan-out thread, which holds it for 1.25 s, while web requests wait behind a queue of about 1,870 clients. The oldest waiter has been there 14 s, so nearly every web request that needs the database exceeds its 1 s checkout timeout. Web got 7 connections against a need of 80: roughly nine in ten failed.

With a separate pool, size web to its own peak need plus headroom: about 80 normally, perhaps 100 to absorb spikes. Fan-out then gets a small pool on a replica (40 in Phase A), so its storms can only hurt itself.

</details>

> **Mini-challenge:** A user follows 8 Sitaras. Reading each `celeb:` list costs about 0.3 ms of Redis time and merging adds about 0.1 ms per list. What does hybrid add to each of that user's feed requests? If every one of the 28,000 feed requests per second came from users like this, how many extra Redis reads per second would that be?

<details><summary>Answer</summary>

Per list: 0.3 ms to read plus 0.1 ms to merge = 0.4 ms. For 8 lists: 8 × 0.4 = **3.2 ms** of extra work per feed request. Pipelining keeps the added latency near one round trip, but Redis still does all 8 reads.

At 28,000 feed requests per second, all from 8-Sitara users: 8 × 28,000 = **224,000** extra Redis reads per second. That's real, but it's spread across shards by author, and it replaces timeline writes that would otherwise be millions per Sitara post. The average user follows 6, so the real figure is about 168,000.

</details>

## Check your understanding

1. **In PgBouncer, what decides which clients share a pool, and why did that matter on this night?**

<details><summary>Answer</summary>

One pool per user and database pair. Web and fan-out both connected as `adda` to `sangam`, so they shared 300 server connections. The 2,400 worker threads filled the pool and the queue in front of it, and web requests, normally needing about 80, waited behind them past their 1 s timeout. A separate user per workload gives each its own pool.

</details>

2. **Why did `post:{9182736455}` and `likes:{9182736455}` land on the same Redis shard, and why didn't `post:{9182736455}:r3` fix it?**

<details><summary>Answer</summary>

In Redis Cluster, when a key contains a hash tag in braces, only the text inside the braces is hashed to choose one of 16,384 slots. Both keys hash just `9182736455`, so they share a slot and a shard. `post:{9182736455}:r3` still has the same hash tag, so all eight copies landed in the same slot. Putting the copy number inside the braces, `post:{9182736455:r3}`, changes the hash and spreads the copies.

</details>

3. **What happens if a Sitara posts while their followers' `sitara_following` sets haven't been updated yet?**

<details><summary>Answer</summary>

The post goes only to `celeb:{author_id}`. A follower whose `sitara_following` set doesn't yet list the author won't pull that list, so won't see the post. The switch to Sitara mode must populate those sets first, with a one-time, rate-limited fan-out of `SADD`s, and dual-writing during the switch is safer.

</details>

4. **What happens if fan-out workers keep immediate retries but switch to keyset batches?**

<details><summary>Answer</summary>

Batches cost about 0.5 ms instead of up to 2.5 s, so timeouts and retries become rare. But immediate retries stay a latent risk: if the database slows for any other reason, jobs retry at once, in sync, adding load when it is weakest. Capped retries with backoff and jitter remove that loop, so Phase A changed both.

</details>

5. **For the Sitara threshold, would you choose total followers or 30-day-active followers? Why?**

<details><summary>Answer</summary>

Active followers. The cost of a push-mode post is the number of timelines written, and Phase B writes only to active followers, so active followers measure the real cost. The comedian had 5.0M followers but 2.6M active; 2.4M writes went to people who wouldn't read them. Total followers is a vanity metric. Use it only when activity data is missing or too expensive to compute.

</details>

6. **To protect web traffic from fan-out storms, would you choose a bigger shared pool or separate pools? Why?**

<details><summary>Answer</summary>

Separate pools. A bigger shared pool lets the noisy workload take even more, and the primary's CPU, not the connection count, was the true limit, so more connections would have meant more contention. Separate pools are bulkheads: each workload can exhaust only its own share. One pool is fine only when workloads have the same priority and similar shapes.

</details>

7. **Quick calculation: 300 posts per second, 230 followers each, in push mode. How many timeline writes per second, and what token-bucket cap gives 2.2 times headroom?**

<details><summary>Answer</summary>

300 × 230 = **69,000 ZADD per second** on a normal evening. Headroom of 2.2 times gives 69,000 × 2.2 = 151,800, rounded to a cap of **150,000 ZADD per second**. Spread across 30 `fanout-workers` pods, each pod's local bucket allows 150,000 ÷ 30 = 5,000 writes per second.

</details>

8. **Quick calculation: 4 comedian posts, each costing 6,250 CPU-seconds with OFFSET, and 62% of attempts retrying. How long would the 32-core primary need to finish the queued work?**

<details><summary>Answer</summary>

Base work: 4 × 6,250 = 25,000 CPU-seconds. Retries: expected attempts per job = 1 ÷ (1 − 0.62) ≈ 2.6, so 25,000 × 2.6 = 65,000 CPU-seconds. On 32 cores: 65,000 ÷ 32 ≈ 2,031 s, about **34 minutes** of the entire primary at 100%, with nothing left for anyone else. That's what the kill switch discarded at 21:21.

</details>

## Key takeaways

- **Fan-out cost is posts × followers, and the tail decides your fate.** Classify authors by the cost of their posts, measured in active followers.
- **Hybrid fan-out puts each cost where it is small:** push for the many small authors, pull for the few huge ones, merged at read.
- **Bound every concurrency and bulkhead every workload.** Own pools, semaphores, token buckets, capped retries with jitter.
- **Never autoscale on backlog when the bottleneck is downstream.** Scale on the constrained resource, cap the maximum, and let queues grow.
- **OFFSET in batch jobs is quadratic.** Use keyset paging everywhere, including internal jobs nobody looks at.
- **Hot keys are a law of social networks.** Detect them (LFU sampling), cache locally, copy with distinct hash tags, and separate counters from objects.
- **The loudest alert isn't always the biggest cause.** Rank errors by class before you choose what to fix first.

## What next?

- **Next:** [Chapter 4 · The Block That Didn't](#sc-s3-c4). On the night of a T20 final, a bulk job and a block share a Kafka partition, and a 19-year-old creator's blocks take up to ten minutes each to work.
- **Deep dive:**
  - [The celebrity problem, solved](#sd-case-news-feed/h-deep-dive-2-the-celebrity-problem-solved-for-anushka)
  - [PgBouncer pool modes and how transaction pooling works](#db-postgres-scale/h-pgbouncer-pool-modes-and-how-transaction-pooling-works)
  - [A celebrity post needs 400 workers from zero](#perf-m03/h-q117-celebrity-post-needs-400-workers-from-zero)
  - [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius)
- **Challenge the team:**
  - Sangam's growth team built `onboarding-importer` and the fan-out team never heard of it. Which of your growth or marketing jobs changes the shape of your load, and who would notice?
  - If a Sitara's followers each followed 300 other Sitaras, hybrid fan-out would make reads expensive. Where is the line, and what would you build next?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- PostgreSQL documentation, LIMIT and OFFSET (skipped rows are still computed): https://www.postgresql.org/docs/current/queries-limit.html
- PgBouncer configuration reference (pools per user and database pair, `default_pool_size`, pool modes): https://www.pgbouncer.org/config.html
- Redis documentation, diagnosing latency (single-threaded design, SLOWLOG): https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/latency/
- Redis documentation, `redis-cli` (`--hotkeys` needs an LFU policy, `--latency`): https://redis.io/docs/latest/develop/tools/cli/
- Redis Cluster specification (16,384 slots, hash tags): https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/
- Redis documentation, client-side caching (tracking and invalidation): https://redis.io/docs/latest/develop/reference/client-side-caching/
- Apache Kafka introduction (same key, same partition, same order): https://kafka.apache.org/intro
- High Scalability, "The architecture Twitter uses to deal with 150M active users" (fan-out tail, merging large accounts at read time): https://highscalability.com/the-architecture-twitter-uses-to-deal-with-150m-active-users/
- Timeouts, retries and backoff with jitter: https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter
