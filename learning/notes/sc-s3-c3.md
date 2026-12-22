---
title: Sangam · Ch 3 · Five million doorbells
track: The Scale Chronicles
date: 2026-12-15
summary: A comedian with five million followers posts from backstage during her TV show. Workers that copy posts to followers take every database connection, and one Redis server is overloaded. Sangam learns to copy posts only where it is cheap and to keep each kind of work separate.
---

Sangam copies every new post into each follower's feed. This chapter shows what happens when one person has millions of followers and posts several times.

## Learning objectives

After reading this page, you'll be able to:

- Explain why copying posts to followers fails for very big accounts.
- Describe how hybrid fan-out mixes push and pull.
- Explain how a shared connection pool can starve the website.
- Spot when adding more workers makes things worse.
- Find and reduce a hot key.

## In short

Here's the whole chapter in brief. **Fan-out** means copying one new post into many followers' feeds.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Sangam has 7.2 million users. It copies every new post into each follower's timeline (ready-made feed list) in Redis. This is called fan-out. It works when authors have hundreds of followers.

Then a comedian with **five million** followers posts four times in twelve minutes during her live TV show. A growth job had added most of those followers.

- Each post becomes 5,000 database batch jobs (small groups of work).
- The jobs walk her follower list with OFFSET (skip N rows), so each batch is slower than the one before.
- The fan-out workers grow automatically with the queue, up to 2,400 threads.
- They share one connection pool (a set of database connections) with the website.
- Within minutes the workers hold all 300 connections. Feed, like and comment requests cannot get one.
- At the same time, one Redis shard (one part of the Redis cluster) is overloaded by reads of her post and its like counter.
- Feed errors reach 31%.

The fix that night:

- a kill switch (an emergency off button);
- a separate pool;
- a cache inside the web app.

The fix afterwards:

- **hybrid fan-out**: push (copy at post time) for most authors; pull (fetch at read time) for the few with huge active followings; then combine them when the feed is read;
- limits on workers;
- bulkheads (separate resources for each kind of work);
- the first split into separate services.

| Scale card | |
|---|---|
| Users | 7.2M registered, 1.2M daily active |
| Peak RPS | 46,000 (normal evening 38,000) |
| Data | 310M posts, 1.4B follow edges, 4.2 TB primary, 124.8 GB of timelines |
| Latency target | feed p50 60 ms, p95 200 ms, p99 500 ms |
| Monthly cost | about $180,000 (illustrative) |

> **Related tracks:** [Fan-out on write vs read vs hybrid](#sd-case-news-feed/h-deep-dive-1-fan-out-on-write-vs-fan-out-on-read-vs-hybrid) covers the core trade-off. [Hot keys](#sd-caching/h-9-failure-mode-4-hot-keys) covers the cache failure mode. [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius) covers the pattern that saves the website.

## Words you need

| Word | Simple meaning |
|---|---|
| Fan-out | Copying one new post to many followers' lists |
| Push mode | Copy the post to followers when it is posted |
| Pull mode | Fetch the post when the follower opens the feed |
| Worker | A program that does jobs from a queue, in the background |
| Autoscaling | Adding or removing servers automatically |
| Connection pool | A limited set of database connections that many clients share |
| PgBouncer | The tool that manages that pool |
| Shard | One part of data that is split across servers |
| Hot key | One cache key that gets far too much traffic |
| Hash tag | The part of a Redis key in braces that decides its shard |
| Bulkhead | A wall between kinds of work, so one cannot sink the others |
| Backoff and jitter | Wait longer before each retry, with a small random change |
| Kill switch | A setting that turns a feature off at once |
| Token bucket | A limit on how many actions can happen each second |
| Outbox | A table where events are saved before they are sent |

## Previously on Sangam

A short recap of the missing posts comes first.

Utsav Bangla's opening night taught Sangam that a replica (database copy) is always a little behind.

- A smaller replica fell 12 seconds behind.
- Students could not see their own posts, and 7,450 duplicates appeared.
- LSN tokens (log position markers), idempotency keys and a CDN fixed it.

But on the last night of the festival, Kishore noticed three things. One post to 48,212 followers took 9.4 seconds to fan out. The fan-out workers now autoscaled with no maximum. And they shared a connection pool with the website.

Then Kalyani signed Sangam's first **Sitara** (star), a stand-up comedian with five million followers on other platforms. Growth built `onboarding-importer`, which follows her for every new signup in one tap. Seven months later, she has **5.0 million Sangam followers**. Only 2.6 million of them have opened the app in the last 30 days.

## 1 · The scene and the scale numbers

It's a Friday evening in the new war room. Sangam now has millions of users.

**Friday, September, 20:30. The 9th floor, Sector V.**

Sangam's new war room is a glass room with two wall screens and the old whiteboard. It says *"Days since last fan-out incident: 61"*, the longest run so far. Keerthi does not trust it.

At 21:00 the comedian's live show starts on national TV. She has promised to "post backstage all night". Kalyani is at home on the sofa with Ma, and both are holding phones.

Gauravi Saxena has been Head of Trust and Safety for three weeks. She is in the room by chance, because only her charger fits the projector. She has added notes in green ink to the on-call runbook (incident guide). Lalita still has the napkin from the festival: **×104**.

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

**The business goal.** The TV channel will show Sangam's logo during the break. Monday's board meeting is about raising money. "We were on national television" is slide three.

**The traffic jump.** Nobody expected it. A normal post goes to 230 followers. Hers go to 5,000,000, about 21,700 times as many. And she said "all night".

## 2 · The architecture before it breaks

This shows the path of a post, from saving it to filling followers' feeds.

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

1. `adda` saves the post on the primary (main database) and writes `post:{id}` (3.1 KB) to Redis.
2. It queues one `FanoutJob` per 1,000 followers. That is one job for a typical author, and 5,000 for the comedian.
3. Each job reads its group of followers **from the primary**. After Chapter 2 this was moved off the replicas, so a brand-new follower never misses a post. It was a sensible over-reaction.
4. It sends one `ZADD tl:{follower}` per follower, all in one pipeline (one network trip), and keeps each list at 500 entries.

**The feed read path:**

1. `ZREVRANGEBYSCORE tl:{uid}` returns the next 20 post IDs. For 4% of requests the timeline is missing (an inactive user who returns). It is rebuilt from SQL, which takes about 40 ms on a pooled connection.
2. It fills in each post from `post:{id}`, and its like count from `likes:{id}`. If a Redis read times out (25 ms), `adda` loads the post from SQL instead, on a pooled connection.

Here is `FanoutJob` as it ran that night. Look at three things: the OFFSET, the primary, and the retry.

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

And this is the autoscaler rule, from the ticket Kishore wrote after the festival semi-finals:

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

A comedian posts during her TV show. Watch how five sensible choices add up.

### The mistake

Fan-out treated every author the same, and nothing limited the work. Five choices, each sensible alone, added up:

- workers grew with the queue length, with no maximum, at 20 threads per pod (one running copy);
- workers and the website shared one PgBouncer pool (both used the `adda` user);
- OFFSET batches, so batch *k* read again every row before it;
- timeline writes for inactive followers who would never read them;
- retries at once, with no waiting and no limit.

**Why it seemed reasonable.** When `FanoutJob` was written, the biggest account had 48,000 followers. Autoscaling had "saved" the backlog in the festival semi-final. The comedian's followers came from a growth job that nobody linked to fan-out cost.

In the growth dashboard she was a success story. The fan-out code did not notice her until she posted.

**Who.** The autoscaling change was Kishore's ticket, and Ramesh approved it. No one is blamed. There was no separate pool for each kind of work, no limit on parallel work and no cost estimate per author. Nothing said no.

### Live incident timeline

| Time | Event |
|---|---|
| 20:58:00 | The comedian posts from backstage (post 1). 5,000 batch jobs are queued. |
| 20:59:30 | The autoscaler goes from 20 to 60 pods. PgBouncer `cl_waiting` (clients waiting) is 420. |
| 21:02:10 | **Alerts:** `feed 5xx > 2%` (server errors) and `pgbouncer maxwait > 5s` (longest wait). |
| 21:03:00 | Post 2. Pods reach 120: 2,400 worker threads. |
| 21:05:40 | **Alert:** `redis shard-7 latency p99 > 20ms`. Everyone looks at Redis. |
| 21:07:00 | Kalyani: "Ma says everyone's feed shows the same comedian post and nothing else, and now nothing at all." |
| 21:07:30 | Post 3. |
| 21:09:00 | Keerthi declares SEV-1 (the most serious level). Lalita: "Show me the fan-out." |
| 21:10:30 | Post 4. Primary CPU 100%. Likes and comments fail with no connection. |
| 21:14:00 | **Peak: 46,000 RPS. Feed errors 31%.** For requests that succeed, feed p99 is 2.8 s. |
| 21:16:00 | **The CEO steps in:** "She's on national TV telling people to open Sangam. The channel is putting our logo on screen. Do NOT let it be an error page." |
| 21:17:00 | A test: Kishore turns on an old, unused post cache inside all web pods. Errors fall from 31% to 24%. |
| 21:19:00 | Kishore finds `OFFSET 2481000` in `pg_stat_activity`. |
| 21:20:00 | The old cache is turned off again. It has no TTL (expiry time), so like counts stay frozen at 21:17. |
| 21:21:00 | Phase A begins: kill switch `fanout.pause_over = 1000000`, waiting jobs deleted. |
| 21:24:00 | Feed errors 9%. Gauravi, with a straight face: "Is this a safety incident?" Keerthi: "Only for the database." |
| 21:24:30 | Emergency fix: at read time, the feed adds the comedian's last 20 posts for her followers. |
| 21:26:30 | Fan-out moves to its own pool of 40 on replica-2. Pods are limited to 40 × 8 threads. `cl_waiting` 0. |
| 21:29:00 | The busy post is served from an L1 cache (memory inside the app) with a 2 s TTL. Shard 7 CPU 41%. |
| 21:33:00 | Retries are limited to 3, with exponential backoff and jitter. |
| 21:34:00 | Post 5 arrives: no fan-out. The read-time merge shows it to her followers within 2 s. |
| 21:40:00 | Growth stops `onboarding-importer` from following the comedian automatically. |
| 21:47:00 | Feed errors 0.2%. p99 410 ms. |

### The war room

```plaintext
#inc-doorbells (created 21:09 by keerthi.shetty) · SEV-1

[PagerDuty] TRIGGERED  #212  sangam-feed
  feed 5xx > 2% (2m)           current: 14.6%
  pgbouncer maxwait > 5s       current: 9s   pool: adda/sangam
  redis shard-7 p99 > 20ms     current: 31ms
  assigned: keerthi.shetty     escalated: ramesh.bose, lalita.krishnan

keerthi.shetty    21:09  SEV-1. I'm IC (incident lead). Three alerts. Graphs before guesses.
                         Kishore: errors by exception class. Ramesh: pool. Lalita: fan-out.
ramesh.bose       21:10  Redis shard 7 is on fire. 97% CPU. That's the comedian's post key, has to be.
kishore.das       21:11  errors: ConnectionTimeoutError 61%, Redis::TimeoutError 23%, budget exceeded 16%
lalita.krishnan   21:11  So the biggest group is the database pool, not Redis.
ramesh.bose       21:12  SHOW POOLS: cl_active 300 cl_waiting 1870 maxwait 14. We're out of connections.
keerthi.shetty    21:12  Who holds them?
ramesh.bose       21:13  pg_stat_activity by application_name: fanout-worker 291. adda-web 7.
kishore.das       21:13  291?? there are 2,400 worker threads. they're all waiting for the pool
                         behind... themselves
lalita.krishnan   21:14  And web is waiting behind them. Web gives up after 1s. Maxwait is 14.
kalyani.verma     21:16  She's on national TV telling people to open Sangam. The channel is putting
                         our logo on screen. Do NOT let it be an error page.
keerthi.shetty    21:16  Understood. Five minutes to a decision.
kishore.das       21:17  trying the old post_cache flag on web pods for the hot key
keerthi.shetty    21:18  Errors 31 -> 24. Helps a bit. Doesn't fix the pool.
kishore.das       21:19  found something. the top fanout query has OFFSET 2481000
lalita.krishnan   21:19  OFFSET. Again. Every batch reads again every follower before it.
                         That's why jobs time out, why they retry, and why they never finish.
kishore.das       21:20  post_cache turned off, it has no TTL, like counts frozen since 21:17
keerthi.shetty    21:20  Decision: kill switch for authors over 1M followers. Delete the waiting jobs.
                         Her followers miss her posts until we merge at read. Any objections?
lalita.krishnan   21:20  None. Pause it.
ramesh.bose       21:21  fanout.pause_over=1000000 set. 18,400 jobs deleted.
gauravi.saxena    21:24  Is this a safety incident?
keerthi.shetty    21:24  Only for the database.
keerthi.shetty    21:24  Errors 9%. Next: separate pool for fan-out, then the hot key.
kalyani.verma     21:25  Ma's feed is back. Ma asks why we were down. I said "popularity".
                         She said "that's not an answer".
```

At 21:30 the channel went to the break. Sangam's logo stayed on screen for eleven seconds, and the app behind it worked.

## 4 · Live debugging

The team groups errors by type before choosing what to fix. Then they follow the connections.

A **connection pool** is a fixed set of database connections that many parts share.

### Step 1 · Errors by cause, not by count

Keerthi's first request: group the errors by exception class (error type), from the web pods' logs.

```plaintext
feed errors by class (21:10–21:14, 31% of feed requests failing)
  ActiveRecord::ConnectionTimeoutError       61%    could not obtain a connection in 1.000 s
  Redis::TimeoutError (shard-7)              23%    read timeout 25 ms
  RequestBudgetExceeded                      16%    800 ms budget spent on retries
```

The loudest alert was Redis. The biggest group of errors was the pool.

### Step 2 · The pool

```plaintext
pgbouncer=# SHOW POOLS;
 database |  user  | cl_active | cl_waiting | sv_active | sv_idle | sv_used | maxwait | pool_mode
----------+--------+-----------+------------+-----------+---------+---------+---------+-------------
 sangam   | adda   |       300 |       1870 |       300 |       0 |       0 |      14 | transaction
```

PgBouncer keeps one pool for each pair of user and database. Web and fan-out both connect as `adda`, so they share the pool of 300 server connections.

- All 300 are busy (`sv_active 300`, `sv_idle 0`).
- 1,870 clients are waiting.
- The oldest has waited 14 seconds.
- Web requests give up after 1 second.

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

Fan-out workers hold 291 of the 300 connections, to read the comedian's follower list. Web has seven. And the fan-out query, written out in full, ends in `OFFSET 2481000`.

Why do so many *feed* requests need the database at all? Normally only 4% do, to rebuild timelines. But tonight, every read that timed out on shard 7 went to SQL instead, and joined the queue for the pool. So the hot key turned its own failures into pool failures.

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

The index is right: `(followee_id, follower_id)`, built in Chapter 1 for "who follows me?". The scan uses only the index. It still takes 1.19 s, because skipping 2,481,000 entries means walking past each one.

- Each 1,000 entries costs about 0.5 ms.
- Batch 0 costs 0.5 ms and the last batch 2.5 s. The average is about 1.25 s.
- That alone is within the 5 s job timeout.
- But jobs also wait up to 14 s for a connection, on a primary whose CPU is full. This pushes most batches past the limit.

Kishore opened the first page of his Why Book: *"Why is OFFSET bad if the index makes it fast?"* Underlined below it: *"OFFSET still does the work."*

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

`--hotkeys` works because the cluster uses `allkeys-lfu` (it counts how often each key is used). Two keys are at the highest value of that counter. The main thread is at 97% CPU, and `SLOWLOG` (the list of slow commands) is empty. No command is slow. There are just too many for one thread.

Why are *both* keys on shard 7?

- Redis Cluster picks a slot (bucket) from a fingerprint of the key: CRC16 modulo 16,384.
- If the key has a hash tag in braces, only the text inside the braces is used.
- Both keys use only `9182736455`, so they share a slot.

This was once done on purpose, so a post and its counter could be read together. Tonight it put the two busiest keys on one process that has only one thread:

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

Every key on shard 7 became slow, including innocent timelines that happened to live there.

### Step 6 · The fan-out queue and the autoscaler

```plaintext
sidekiq · queue fanout · 21:14
  enqueued 18,400   busy 2,400   retries pending 3,911   retry ratio (30 min) 62%
autoscaler · fanout
  pods 120 (from 20 at 20:58)   target_per_pod 150   desired pods 123   max 100000
primary · CPU 100%   load 61   connections in use 300 of 300 via adda/sangam
```

62% of batches timed out at 5 s and tried again at once from the same OFFSET, just as slowly. The queue never got shorter. So the autoscaler kept adding pods, each with 20 more threads waiting for the same 300 connections.

> **Wait, why this?** *"Why didn't autoscaling help? More workers should finish the backlog faster."* — Kishore
>
> **Reasoning and trade-offs:**
> - **The workers were not the limit.** The limits were the primary's CPU and the pool of 300 connections. Each new thread asked for more of the same scarce thing and produced nothing.
> - **It made things worse.** More threads meant more competition, longer waits, more 5 s timeouts, more instant retries, a longer queue, and so more pods. It was a loop that fed the overload it was meant to remove.
> - **It starved the innocent.** Every new worker thread waited in the same pool as web requests. The more workers there were, the fewer connections the website got.
> - **The rule:** scale on the thing that is limited (database CPU, pool wait time, delay in the next system). Set a maximum. Let the queue grow when the next system is full. A growing queue is information. A growing group of workers is more load.
> - **When scaling on backlog is right:** when the workers' own CPU is the limit and the next system has spare power. Examples are image resizing, or video conversion with its own storage.

### Red herring: the Redis hot key

Shard 7 was the loudest problem, with its own alert and a simple story: "her post is too popular". It was real and caused 23% of errors. But two tests, one of them by accident, showed it was not the main cause:

- **Fix only the hot key.** From 21:17 to 21:20, Kishore's old cache took most of the load off shard 7. Feed errors fell from **31% to 24%**. The pool stayed full.
- **Fix only the pool.** At 21:21, the old cache was off again and shard 7 was hot again. The kill switch stopped fan-out. Within three minutes, feed errors fell from **31% to 9%**.

The hot key added to the problem. The pool caused the outage.

### The root cause

Feed errors at 21:14, 31% of feed requests:

| Cause | Share of errors |
|---|---|
| Database pool checkout timeouts: fan-out workers starving web | 61% |
| Redis shard-7 timeouts: the hot key | 23% |
| Request time budget exceeded by retries | 16% |

**The chain of events:**

1. One author with 5.0M followers means 5,000 batch jobs per post.
2. OFFSET makes the average batch take 1.25 s, and later ones up to 2.5 s.
3. Add the wait for the pool on an overloaded primary: 62% time out at 5 s and retry at once.
4. The queue never empties, so the autoscaler adds pods up to 2,400 threads.
5. These share one pool of 300 with web traffic.
6. Fan-out work fills the pool, and web cannot get a connection within 1 s.
7. Feeds, likes and comments fail.

At the same time, every feed request reads her post and its like count from a single shard. That shard is overloaded. Its timeouts fall back to SQL, which makes the queue for the pool even longer.

Total database work queued for four posts:

- 4 × 6,250 = 25,000 CPU-seconds;
- multiplied by 2.6 for retries, about **65,000 CPU-seconds**;
- that is about **34 minutes** of the whole 32-core primary.

The kill switch threw this work away at 21:21.

## 5 · The two-phase fix

Phase A uses an off switch and separate limits. Phase B changes how feeds are built.

> [!IMPORTANT]
> Give each kind of work its own pool and limits, so one flood can't take everything.

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 21:21 | Kill switch: pause fan-out for authors with more than 1M followers. Delete 18,400 waiting jobs. | Her followers miss her posts until the read-time fix is released |
| 21:24 | Emergency read-merge: the feed adds the comedian's last 20 posts for her followers | One author's ID is written into the feed code. Removed in Phase B. |
| 21:26 | Separate PgBouncer pool for fan-out: database user `fanout_ro`, pool 40, on replica-2. Workers limited to 40 pods × 8 threads. | Normal fan-out p99 rises from 6 s to 25 s. Because of replica lag, someone who just unfollowed may still get a post. |
| 21:29 | L1 in-app cache, 2 s TTL, for posts read more than 10,000 times a second. 8 Redis copies of the busy post. | A deleted post can stay visible for up to 2 s. A delete must clear 8 copies. |
| 21:33 | Retries: at most 3, with exponential backoff (waits that double) and jitter | Some jobs end in the dead-letter queue (failed jobs) to be checked |
| 21:40 | Growth stops `onboarding-importer` from following the comedian automatically, in the job's own admin screen | Fewer users finish Growth's "one-tap" steps. Kalyani agrees. The job keeps running for contact imports, writing to `follows` with its own `importer_rw` login. |
| Next day | Keyset follower batches: `WHERE followee_id = :aid AND follower_id > :last ORDER BY follower_id LIMIT 1000` (start after the last one read) | None. Only good results. |

The kill switch, as released at 21:21:

```ruby
# FanoutJob.enqueue_for — 21:21
def self.enqueue_for(post)
  return if post.author.follower_count > Flags.int("fanout.pause_over", default: Float::INFINITY)
  # ... unchanged
end
```

The split into two pools, at 21:26:

```ini
; pgbouncer.ini — 21:26
[databases]
sangam        = host=sangam-pg dbname=sangam
sangam_fanout = host=sangam-pg-replica-2 dbname=sangam pool_size=40

[pgbouncer]
pool_mode = transaction
default_pool_size = 300
```

The copies of the hot key had a trap. Kishore first wrote eight copies named `post:{9182736455}:r0` to `post:{9182736455}:r7`. The load on shard 7 did not move. Lalita saw why in a minute. The hash tag is still `{9182736455}`, so all eight copies go to the same slot.

The version that worked puts the copy number *inside* the braces: `post:{9182736455:r3}`. Now each copy gets a different slot and lands on a different shard. Readers pick a copy at random.

### Phase B · The permanent fix

**Design goals:**

- the cost of a post has a limit, whoever wrote it;
- a flood in one kind of work cannot take connections, CPU or Redis power from another;
- feeds meet the SLO (promised speed) for followers of any author;
- no key needs more than a small part of one shard;
- new users of "a post was created" do not change the posting code.

**1. Hybrid fan-out: sort authors by cost, not by fame.**

- An author is in **Sitara mode** (pull) when more than **100,000** of their followers were active in the last 30 days.
- This is checked every night on the graph replicas (copies of the follow data).
- It is also checked at once when follows jump (more than 5,000 new follows in an hour).
- Everyone else stays in **push mode**.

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

**Push mode** copies posts only to followers active in the last 30 days. Inactive users get their timeline rebuilt at next login by a new service, `rebuild-svc`, which has a speed limit.

**Sitara mode** costs one write per post: `ZADD celeb:{author_id}` (at most 200 kept). Each user also keeps `sitara_following:{user_id}`, the list of Sitaras they follow (6 on average, at most 100).

> **Wait, why this?** *"Why not pull for everyone? Then a big account can never do this again."* — Kalyani
>
> **Reasoning and trade-offs:**
> - **Pull makes every read ask many lists.** The average user follows 195 accounts. With pull for everyone, each of 28,000 feed reads per second asks up to 195 author lists for new posts and combines them. That is up to 5.5M list reads per second, to save 69,000 timeline writes per second. It moves the cost to the side that happens 7.5 times more often.
> - **Hybrid puts each cost where it is small.** Most authors have few active followers, so pushing their posts is cheap. Most users follow only a few Sitaras, so pulling those lists at read time is cheap. The comedian's post costs one write. Her followers' feeds cost about six extra list reads.
> - **The price is a second code path:** combining at read time, a sorting job and two thresholds (hysteresis). The feed is also a bit harder to understand.
> - **When pull-only is right:** products where each write is read only a few times (a log that is rarely read). Also when followings are very small, or fresh data at read time matters more than read speed.

> **War story:** Twitter hit the same problem in 2013. According to a public talk, half of tweets reached a million followers in about 3.5 s, but the slowest 1% (p99) could take five minutes. Replies sometimes appeared before the tweets they answered. Twitter had started to merge very large accounts at read time. With fan-out on write, the slowest cases grow with follower count. The fix is to move the unusual accounts to the read path.

**2. The read path, in a new Go service, `feed-svc`.**

`feed-svc` reads `tl:{uid}` and the `celeb:` list of each followed Sitara, all in one pipeline. Then it:

- combines the lists by time and removes repeats;
- removes deleted and hidden posts;
- fills in the post details from L1, Redis and `adda-core`;
- returns 20 posts with a cursor.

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

Chapter 2's rule (score = time in milliseconds, member = post ID) now helps. Posts get **Sangam IDs**: 64-bit numbers made of 41 bits of milliseconds since Sangam's start date, 12 bits of shard number and 10 bits of counter. They do not fit exactly in a Redis score, but they are safe as members.

**3. Hot keys.**

- `feed-svc` keeps the busiest posts in an in-app L1 cache for 2 s.
- It uses Redis client-side caching in tracking mode. So Redis tells the app about an edit or delete before the TTL ends.
- Keys with more than 20,000 reads a second get N copies, numbered inside the hash tag.
- Like counters move out of the post's slot. Post 9182736455's counter becomes `likes:{c9182736455}`. This is a different hash tag, so a different slot. (The rest of the season writes `likes:{post_id}` for short.)

**4. Bounded fan-out, in a Go service, `fanout-workers`.**

30 pods × a limit of 64 jobs at once (a semaphore). Follower lists come from `graph-svc` read replicas, through their own pool of 60, with keyset paging and an `active_only` filter. There is a shared speed limit (token bucket) of 150,000 ZADD per second: 2.2 times normal, or 5,000 per pod. And there are never more than 30 pods.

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

**5. Service boundaries.** This is the first split of the monolith (single app). Lalita drew it on a napkin, along the lines where the incident crossed:

- **`adda-core`**: posts and users. This is the old app, now smaller.
- **`graph-svc`**: follows and, soon, blocks, on its own PostgreSQL cluster, `graphdb`. In the migration plan, four things that write to `follows` now go through its API: follow, unfollow, the block clean-up job and account deletion.
- **`feed-svc`**, **`fanout-workers`**, **`notify-svc`** (with its own queue, pool and limits) and **`rebuild-svc`**.

**6. Kafka and the transactional outbox.** Kafka is a shared log of events that many programs can read.

- A post and its event are saved in one database transaction.
- A relay (a small sender) then publishes the event to `post-events`. It has 64 partitions (parts), keyed by `author_id`, so each author's events stay in order.
- Fan-out, notifications and, later, search and trending each read it on their own.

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

Here is what happens now when a Sitara posts and a follower opens the feed:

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

**Practice test results.** Three weeks later, Keerthi sent a fake Sitara post from a test account with **6M followers**, under realistic load of **46,000 RPS**:

- the post cost **1 ZADD** to `celeb:` and **zero** timeline writes;
- feed p99 was **180 ms**, against 2.8 s in the incident;
- PgBouncer `cl_waiting` stayed at **0** in every pool;
- the merge added **2.1 ms at p50 and 9 ms at p99**;
- in the same test, a push-mode author with **80,000 active followers** was fanned out in **1.9 s**.

Gauravi watched from the back and asked one question, about the 2 s cache. It is Q3 below.

## 6 · Wait, why this? Rapid-fire questions

Here the team debates thresholds, pools and new tools.

### Q1. Why set the Sitara threshold on active followers, not total followers?

*Asked by Lalita.*

**Reasoning and trade-offs:** In push mode, a post costs one write for each timeline. From Phase B, only active followers get one. So active followers measure the cost.

The comedian had 5.0M followers but only 2.6M were active. 2.4M writes went to people who would never read them. Total followers is a number for showing off. Active followers is a number for cost.

An old account with 2M followers who are mostly inactive may be cheap to push. A limit on total followers is better only when you cannot work out activity cheaply, for example in a new product with no activity data yet.

### Q2. Why separate pools per workload, instead of one bigger pool?

*Asked by Keerthi.*

**Reasoning and trade-offs:** With one bigger shared pool, the heavy work just takes more. With 800 connections, the workers would take 800. The real limit was the primary's 32 cores, not the number of connections. So more connections means more competition.

Separate pools are bulkheads. Web, fan-out and notifications each get their own part, and a flood can only use up its own. The cost is tuning several pools and leaving some unused space in each.

One pool is right when the kinds of work have the same priority and the same pattern, such as two similar web services.

### Q3. Why does the 2-second L1 cache worry the Trust and Safety team?

*Asked by Gauravi.*

**Reasoning and trade-offs:** When a post is removed, people expect it to be gone. A 2 s TTL means some pods could still show it for 2 s. Eight Redis copies mean a removal must clear eight keys.

This is acceptable only because deletes also send a "remove this" message through Redis client-side tracking. So the TTL is only a backup. Gauravi asked for one more rule, and it was adopted that day: removals write a tombstone (a "this is deleted" marker).

`feed-svc` checks it for every post, so no cached copy is shown after removal. Longer TTLs are right only for data that never changes, such as image files.

### Q4. Why bring in Kafka now? Sidekiq worked for two years.

*Asked by Ramesh.*

**Reasoning and trade-offs:** Sidekiq is a job queue: one job, one receiver. "A post was created" now has several receivers (fan-out, notifications, search, soon trending), each at its own speed. With jobs, the posting code queues one job per receiver, and grows with every new team.

With a log like Kafka, each group of readers reads, and re-reads, on its own. Using `author_id` as the key keeps each author's events in order. The cost is a cluster to run, the outbox rule and readers that are safe to run twice.

Sidekiq is still right for background jobs with one receiver, and `adda-core` keeps using it for those.

## 7 · The cliffhanger

Some calm weeks follow. A small detail points to the next chapter.

**Two months later. A Tuesday in November, 18:40.**

Since then, hybrid fan-out has handled three more Sitaras, including a cricketer, with no extra timeline writes. Blocks used to be a table in `adda`. Now they live in `graph-svc` too. Changes are announced on a Kafka topic (named stream), `graph-events`, so feeds and notifications can filter out blocked people.

Gauravi has spent the afternoon reading the block design with Lalita. She stops at one part and turns her laptop around.

```plaintext
graph-svc -> graph-events (48 partitions, key = target_id)
  consumer lag p50 0.8 s   p99 4.1 s   max (7d) 92 s
feed-svc block filter: cache blocked:{a}:{b}  TTL 300 s
notify-svc block check: reads same cache
```

She circles **TTL 300 s** in red on a printed page.

> **Gauravi:** "So a block can take five minutes to work?"
>
> **Lalita:** "Usually under a second. The TTL is for the negative answer, 'not blocked', and the events update it."
>
> **Gauravi:** "Usually. And the 92 seconds of lag?"

Lalita does not answer. In the design review she approved `key = target_id` for `graph-events` ("ordering per target keeps follower counts exact"). She finds that napkin and looks at it for a long time.

Then Kalyani walks in with champagne and plastic cups.

> **Kalyani:** "We just passed **ten million registered users**. And for the T20 season, we're launching **Charcha**, live trending, and **real-time notifications** over WebSockets."

Keerthi takes a cup, does not drink from it, and updates the whiteboard: *"Days since last fan-out incident: 58."* Under it she adds a question mark.

Kishore writes one line in the Why Book: *"Why do follower counts and blocks share a topic?"*

**→ Next: [Chapter 4 · The Block That Didn't](#sc-s3-c4)**

## The maths, step by step

This section works out fan-out work, pool demand and the hot key.

Money figures belong to the story and are illustrative.

**1. The request mix at 21:14.**

- Reads: 28,000 + 8,800 + 3,800 = **40,600**.
- Writes: 4,200 + 700 + 300 + 200 = **5,400**.
- Total **46,000 RPS**. Read:write = 40,600 ÷ 5,400 = **7.5 : 1**.

**2. Normal fan-out.** 300 posts per second × 230 followers = **69,000 ZADD per second**. The Phase B speed limit of 150,000 per second is 150,000 ÷ 69,000 = **2.2 times** normal.

**3. One comedian post with OFFSET batching.**

- 5.0M followers ÷ 1,000 per batch = **5,000 batch jobs** per post.
- Batch *k* skips *k* entries, so it reads *k* + 1,000 index entries, at about 0.5 ms per 1,000.
- Offsets go from 0 to 4,999,000, so the average offset is about 2.5M.
- So one batch takes about 2,501 thousand entries × 0.5 ms ≈ **1.25 s**. The last batch takes about 2.5 s.
- Per post: 5,000 × 1.25 s = **6,250 CPU-seconds**.
- On a 32-core primary that is 6,250 ÷ 32 ≈ **195 s** of the whole machine.
- With keyset batches, every batch reads only 1,000 entries: 5,000 × 0.5 ms = **2.5 s** of CPU per post. That is 2,500 times less.
- With OFFSET, total work grows with the square of the size. About 5,000 × 2.5M = 12.5 billion entries are walked, against 5 million with keyset.

**4. Four posts and retries.**

- 4 × 6,250 = **25,000 CPU-seconds**.
- 62% of attempts time out and retry at once. Expected attempts per job = 1 ÷ (1 − 0.62) = **2.63, about 2.6**.
- 25,000 × 2.6 = **65,000 CPU-seconds**.
- 65,000 ÷ 32 cores = 2,031 s, about **34 minutes** of the whole primary. This is the work the kill switch threw away.

**5. Pool demand on a normal evening.**

- Missing timelines: 4% × 28,000 = 1,120 rebuilds per second × 40 ms = **45 connections** busy (Little's law).
- Writes: 5,400 per second × 5 ms = **27**.
- Cache misses that go to SQL: about **8**.
- Total about **80 of 300**. There is plenty of spare room, if nobody else uses the pool.

**6. Pool demand in the storm.**

- Fan-out threads: 120 pods × 20 = **2,400**. Each holds a connection for about 1.25 s per batch.
- At the moment of `SHOW POOLS`, about 2,090 worker threads and about 80 web requests wanted a connection. That is 2,170 clients for 300 connections: **300 active and 1,870 waiting**.
- `pg_stat_activity`: 291 fan-out + 7 web + 2 notify = **300**.
- Web held 7 connections but normally needs about 80. So about nine in ten web requests that needed the database failed after the 1 s wait limit.

**7. Shard 7, the hot key.**

- Feed reads of the post: 28,000 × 0.9 = **25,200** per second.
- Post opens: 8,800 × 0.6 = **5,280** per second.
- Like count reads, one for each of those: 25,200 + 5,280 = **30,480** per second.
- Like INCRs (adding one to the counter): 4,200 × 0.7 = **2,940** per second.
- Two keys: 25,200 + 5,280 + 30,480 + 2,940 = **63,900** operations per second.
- Plus about 30,000 normal ones: **about 94,000** on one shard with one thread.
- Data sent for the post: 30,480 × 3.1 KB = 94,488 KB/s ≈ 94.5 MB/s, × 8 = **about 760 Mbit/s** from one Redis process.

**8. Timeline cache size.** 3.9M monthly active users × 500 × 64 B = 124,800,000,000 B = **124.8 GB**, across 12 shards = **10.4 GB** each.

**9. The hybrid read cost.**

- The average user follows 6 Sitaras. That is 6 extra list reads per feed request, in one pipeline.
- At 28,000 feed reads per second, 6 × 28,000 = **168,000** extra Redis reads per second, spread across authors.
- In return, the comedian's four posts cost 4 ZADDs, not 20M timeline writes and 25,000 CPU-seconds.

**10. Limited fan-out.** At most 30 pods × 64 = **1,920** batches run at once. An author with 80,000 active followers needs 80,000 ÷ 150,000 ≈ 0.53 s of the shared write limit. In the practice test it took 1.9 s from start to end.

**11. Cost (illustrative).** About $180,000 a month (illustrative). Phase B adds services but stops writes for inactive followers. The team planned for about the same cost, within about 5%.

## In plain English

The same idea is told with a wedding caterer serving sweets.

Think of a wedding caterer (the food company). For a party of 50, waiters carry a plate of sweets to every table. That is push: the work happens when serving, and every guest gets a plate without moving.

Now a film star's family of 5,000 arrives. The caterer tries to carry 5,000 plates through one kitchen door. The waiters block the door, the normal guests' dinner cannot get out, and the whole wedding goes hungry.

The fix is a sweet counter for the star's family: one tray, and guests walk up and take what they want. That is pull. Everyone else still gets table service. Each guest's dinner is their table plate plus what they collected at the counter. That is hybrid.

Where this comparison fails: at a real counter, guests wait in one line, and that is the hot key. Five thousand people reaching for one tray is the same problem again. So the tray gets copies (eight Redis copies), and each table gets a small plate that is refilled every two seconds (the L1 cache).

## Edge cases and exceptions

These are the harder cases for hybrid fan-out.

- **Becoming a Sitara is itself a fan-out.** Every active follower's `sitara_following` set needs one `SADD` (add to a set), once, through the same speed limit. Until it finishes, some followers miss the author's posts.
- **Switching back can lose posts.** Recent posts are only in `celeb:`. Keep reading it for a while, or copy those posts into timelines.
- **You must have two thresholds (hysteresis).** For example, 100,000 to switch on and 80,000 to switch off. Without this, authors near the limit switch every night and pay the cost each time.
- **Heavy fans pay at read time.** A user who follows 100 Sitaras needs 100 list reads for every feed. The limit of 100 stops it growing. A short cache of the combined list per user would cut it more.
- **Keyset batches can miss a new follower** with a lower ID who arrives during the scan. The next post reaches them.
- **More copies mean more to clear.** Removing a busy post writes nine keys. Tombstones cover the case where one is missed.
- **The outbox relay must keep each author's order.** Two relays that do not coordinate can publish one author's events in the wrong order.
- **Inactive users pay when they return.** A sudden wave of returning users can overload `rebuild-svc` if its speed limit is not sized for it.

## How to use this in an interview

Here's how to discuss news feeds and very big accounts in an interview.

The celebrity problem is the centre of news feed interviews. You need the cost formula, a hybrid threshold you can defend, and the ways fan-out workers fail.

**Things to say:**

1. "Fan-out on write costs posts × followers. It is cheap for a typical author and has no limit for the few very big ones. So I will sort authors by cost, using active followers."
2. "A read combines the ready-made timeline with recent posts of the few expensive authors the user follows. I will estimate the cost of that."
3. "Fan-out workers get a fixed limit on parallel work, their own pool, a speed limit and retries with jitter. I would scale them on the delay of the next system, not on queue length."
4. "Hot keys need detection and a written plan: local caching, copies with different hash tags, and counters kept apart from objects."

| Red flag | Strong answer |
|---|---|
| "Autoscale the workers" to clear a fan-out backlog | "The database is the limit. I would limit the workers, give them their own pool and let the queue hold the work" |
| "Pull for everyone" to avoid the celebrity problem | "Hybrid: push for the many small authors, pull for the few with huge active followings, combined at read" |
| One connection pool for all kinds of work | Bulkheads: a pool for each kind of work, sized to its share of the real limit |

**Bar-raiser follow-up:** *"Your hybrid threshold is 100,000 active followers. A user follows 40 Sitaras and opens the app 200 times a day. Is your read path still fine, and what would you change if 5% of users looked like this?"*

**Answer:** Each of that user's reads sends 41 sorted-set reads in one pipeline. That is about 12 to 16 ms of extra Redis work, fine for one user. Across all users, if such users make 20% of feed requests, that is 0.2 × 28,000 × 40 ≈ 224,000 extra list reads per second. Options:

- cache each heavy user's combined Sitara list for a few seconds (Sitaras post rarely, so it will mostly be found);
- push Sitara posts only to their most active followers;
- or rank the lists and merge only a limited number per page.

Measure first: how many Sitaras do users really follow?

## Mini-challenges

Practise the sums on fan-out and pools before reading the answers.

> **Mini-challenge:** The comedian has 5.0M followers. Fan-out reads them in batches of 1,000 with `OFFSET k`, and walking the index costs about 0.5 ms per 1,000 entries read. Estimate the total database CPU per post with OFFSET, and with keyset paging (`follower_id > :last`). Then say in one sentence why the difference is so big.

<details><summary>Answer</summary>

With OFFSET, batch *k* reads its offset plus 1,000 entries. Offsets go from 0 to 4,999,000, about 2.5M on average. So the average batch reads about 2.5M entries: 2,500 × 0.5 ms ≈ 1.25 s. There are 5,000 batches: 5,000 × 1.25 s = **6,250 CPU-seconds** per post.

With keyset, every batch jumps straight to its starting follower and reads 1,000 entries: 5,000 × 0.5 ms = **2.5 CPU-seconds** per post.

The ratio is 2,500 to 1. OFFSET makes each batch walk again over everything before it. So total work grows with the *square* of the follower count, but keyset grows in a straight line. Double the followers, and OFFSET costs four times more.

</details>

> **Mini-challenge:** PgBouncer has one pool of 300 server connections. Web normally needs about 80 at once and gives up after waiting 1 s. Fan-out has 2,400 threads, each holding a connection for about 1.25 s per batch. What happens to web requests, roughly? If you give fan-out its own pool, how big should web's pool be?

<details><summary>Answer</summary>

PgBouncer serves waiting clients mostly in the order they arrive. There are far more fan-out threads than web requests: about 2,400 against 80. So almost every free connection goes to a fan-out thread, which keeps it for 1.25 s.

Web requests wait behind about 1,870 clients. The oldest has waited 14 s. So nearly every web request that needs the database goes over its 1 s limit.

Web got 7 connections but needed 80: about nine in ten failed.

With a separate pool, size web for its own peak plus some spare: about 80 normally, perhaps 100 for jumps. Fan-out then gets a small pool on a replica (40 in Phase A), so its floods can only hurt itself.

</details>

> **Mini-challenge:** A user follows 8 Sitaras. Reading each `celeb:` list costs about 0.3 ms of Redis time, and combining adds about 0.1 ms per list. What does hybrid add to each of that user's feed requests? If all 28,000 feed requests per second came from users like this, how many extra Redis reads per second would that be?

<details><summary>Answer</summary>

Per list: 0.3 ms to read plus 0.1 ms to combine = 0.4 ms. For 8 lists: 8 × 0.4 = **3.2 ms** of extra work per feed request. With a pipeline, the added delay is close to one network round trip, but Redis still does all 8 reads.

At 28,000 feed requests per second, all from users with 8 Sitaras: 8 × 28,000 = **224,000** extra Redis reads per second. That is real, but it is spread across shards by author. It also replaces timeline writes that would be millions for each Sitara post.

The average user follows 6, so the real figure is about 168,000.

</details>

## Check your understanding

1. **In PgBouncer, what decides which clients share a pool, and why did that matter on this night?**

<details><summary>Answer</summary>

One pool for each pair of user and database. Web and fan-out both connected as `adda` to `sangam`, so they shared 300 server connections. The 2,400 worker threads filled the pool and the queue in front of it.

Web requests, which normally need about 80, waited behind them past their 1 s limit. A separate user for each kind of work gives each one its own pool.

</details>

2. **Why did `post:{9182736455}` and `likes:{9182736455}` land on the same Redis shard, and why didn't `post:{9182736455}:r3` fix it?**

<details><summary>Answer</summary>

In Redis Cluster, if a key has a hash tag in braces, only the text inside the braces is used to pick one of 16,384 slots. Both keys use just `9182736455`, so they share a slot and a shard.

`post:{9182736455}:r3` still has the same hash tag, so all eight copies went to the same slot. With the copy number inside the braces, `post:{9182736455:r3}`, the fingerprint changes and the copies spread out.

</details>

3. **What happens if a Sitara posts while their followers' `sitara_following` sets haven't been updated yet?**

<details><summary>Answer</summary>

The post goes only to `celeb:{author_id}`. A follower whose `sitara_following` set does not list the author yet will not read that list, so will not see the post. Fill those sets first when switching to Sitara mode, with a one-time, speed-limited run of `SADD`s. It is safer to also write both ways during the switch.

</details>

4. **What happens if fan-out workers keep immediate retries but switch to keyset batches?**

<details><summary>Answer</summary>

Batches then cost about 0.5 ms, not up to 2.5 s, so timeouts and retries become rare. But instant retries are still a hidden risk. If the database slows for another reason, jobs retry at once, all together, and add load when it is weakest.

A limit on retries, with backoff and jitter, removes that loop. So Phase A changed both.

</details>

5. **For the Sitara threshold, would you choose total followers or 30-day-active followers? Why?**

<details><summary>Answer</summary>

Active followers. The cost of a push post is the number of timelines written. Phase B writes only to active followers, so they measure the real cost.

The comedian had 5.0M followers but 2.6M active. 2.4M writes went to people who would not read them. Total followers is a number for showing off. Use it only when you have no activity data, or it costs too much to work out.

</details>

6. **To protect web traffic from fan-out storms, would you choose a bigger shared pool or separate pools? Why?**

<details><summary>Answer</summary>

Separate pools. A bigger shared pool lets the heavy work take even more. The true limit was the primary's CPU, not the number of connections, so more connections would mean more competition.

Separate pools are bulkheads: each kind of work can only use up its own share. One pool is fine only when the work has the same priority and a similar pattern.

</details>

7. **Quick calculation: 300 posts per second, 230 followers each, in push mode. How many timeline writes per second, and what token-bucket cap gives 2.2 times headroom?**

<details><summary>Answer</summary>

300 × 230 = **69,000 ZADD per second** on a normal evening. 2.2 times spare room is 69,000 × 2.2 = 151,800, rounded to a limit of **150,000 ZADD per second**. Across 30 `fanout-workers` pods, each pod can do 150,000 ÷ 30 = 5,000 writes per second.

</details>

8. **Quick calculation: 4 comedian posts, each costing 6,250 CPU-seconds with OFFSET, and 62% of attempts retrying. How long would the 32-core primary need to finish the queued work?**

<details><summary>Answer</summary>

- Base work: 4 × 6,250 = 25,000 CPU-seconds.
- Retries: expected attempts per job = 1 ÷ (1 − 0.62) ≈ 2.6. So 25,000 × 2.6 = 65,000 CPU-seconds.
- On 32 cores: 65,000 ÷ 32 ≈ 2,031 s.

That is about **34 minutes** of the whole primary at 100%, with nothing left for anyone else. The kill switch threw this work away at 21:21.

</details>

## Key takeaways

- **Fan-out cost is posts × followers, and the few very big authors decide if you survive.** Sort authors by the cost of their posts, measured in active followers.
- **Hybrid fan-out puts each cost where it is small:** push for the many small authors, pull for the few very big ones, combined at read.
- **Limit all parallel work and separate every kind of work.** Own pools, semaphores, token buckets, limited retries with jitter.
- **Never autoscale on backlog when the limit is in the next system.** Scale on the limited resource, set a maximum, and let queues grow.
- **OFFSET in batch jobs grows with the square of the size.** Use keyset paging everywhere, even in internal jobs nobody looks at.
- **Social networks will always have hot keys.** Find them (LFU sampling), cache them locally, make copies with different hash tags, and keep counters apart from objects.
- **The loudest alert is not always the biggest cause.** Rank errors by type before you choose what to fix first.

## What next?

- **Next:** [Chapter 4 · The Block That Didn't](#sc-s3-c4). On the night of a T20 final, a bulk job and a block share a Kafka partition. A 19-year-old creator's blocks take up to ten minutes each to work.
- **Deep dive:**
  - [The celebrity problem, solved](#sd-case-news-feed/h-deep-dive-2-the-celebrity-problem-solved-for-anushka)
  - [PgBouncer pool modes and how transaction pooling works](#db-postgres-scale/h-pgbouncer-pool-modes-and-how-transaction-pooling-works)
  - [A celebrity post needs 400 workers from zero](#perf-m03/h-q117-celebrity-post-needs-400-workers-from-zero)
  - [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius)
- **Challenge the team:**
  - Sangam's growth team built `onboarding-importer`, and the fan-out team never heard of it. Which of your growth or marketing jobs changes the pattern of your load, and who would notice?
  - If a Sitara's followers each followed 300 other Sitaras, hybrid fan-out would make reads expensive. Where is the limit, and what would you build next?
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
