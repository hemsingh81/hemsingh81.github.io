---
title: Sangam · Ch 2 · My post disappeared
track: The Scale Chronicles
date: 2026-12-15
summary: On the opening night of a 38-college fest, Sangam's read replicas fall 12 seconds behind, students can't see their own posts and post them again, and the team learns that read-your-writes is a promise you have to prove, not guess.
---

## In short

Five months after the Aalo contest, Sangam has 210,000 users, two read replicas and a brand-new Redis timeline cache that copies each post into every follower's feed. On the opening night of the Utsav Bangla fest, posting jumps from 12 to 45 a second. One replica, quietly downsized in a cost-cutting sprint, can't replay the write log fast enough and falls about 12 seconds behind. Every read, including an author's own profile right after posting, goes to whichever replica is next in the rotation. So students post, look at their profile, don't see the post, and post again. In 40 minutes, about 7,450 duplicate posts appear. The cache gets blamed first; it was innocent. The fix is to make read-your-writes a guarantee: a write-log position (LSN) token that says "only read from a replica that has caught up to my write", idempotency keys on posting, replicas sized like the primary, and a CDN for the 4.8 Gbit/s of images.

| Scale card | |
|---|---|
| Users | 210,000 registered, 95,000 daily active |
| Peak RPS | 3,600 API requests per second, plus 8,000 image requests per second |
| Data | 160 GB primary database, 13.6 TB of photos, 5.76 GB of timelines in Redis |
| Latency target | feed p50 80 ms, p95 300 ms, p99 800 ms |
| Monthly cost | about $46,000 (illustrative) before the CDN, about $24,000 (illustrative) after |

**You'll learn:**

- how asynchronous replication lag produces "my post disappeared", and how to measure it with `pg_stat_replication`;
- how to give read-your-writes consistency with an LSN token instead of a time-based guess;
- why every create endpoint needs an idempotency key, even after you fix the cause you saw;
- how fan-out on write works with a Redis sorted set, and how big the cache really is;
- why a CDN key must be the content, not the user, and what a 96% hit ratio does to egress;
- why "a replica is not a discount primary".

> **Related tracks:** [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them) covers the theory behind tonight. [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless) covers the general pattern. [Timeline storage in Redis](#sd-case-news-feed/h-deep-dive-3-timeline-storage-in-redis-and-rebuilding-it) covers the cache Sangam just built.

## Previously on Sangam

Aalo nearly broke Sangam. A feed query that scanned every post saturated the four-core database at 20 requests per second, and an emergency index built without `CONCURRENTLY` froze the whole site for 44 seconds. The team fixed it properly: composite indexes built concurrently with a lock timeout, keyset cursors, pushes moved to Sidekiq, and photos served straight from object storage. Then Kalyani announced that **Utsav Bangla**, a fest network of 38 colleges across West Bengal, Odisha and Assam, had picked Sangam as its official app, with 150,000 signups expected in two weeks. In the five months since, the team has added two read replicas, PgBouncer in transaction mode, and, ten days before the fest, a **Redis timeline cache with fan-out on write**. Ramesh has been humming again.

## 1 · The scene and the scale numbers

**Wednesday, February, 19:30. Two places at once.**

In a college auditorium in South Kolkata, 1,800 students are on their feet. The Utsav Bangla opening night has just begun, and Kalyani is on stage with a microphone and her phone. "Post your first fest photo with #UtsavBangla," she tells the crowd, "and the best one goes on the big screen at midnight." Behind her, a projected Sangam feed scrolls.

Eight kilometres away, on a rented floor in Sector V, Sangam's nine engineers have built a war room out of beanbags. There are two Grafana boards on a borrowed television. Keerthi has brought Duckworth and a full flask. Lalita has a new napkin folder, because the old one filled up. Kishore is on his second Why Book. Ramesh, at the back, is humming.

The whiteboard still says *"Days since last fan-out incident"*. Keerthi has updated it to 0 again, because the new fan-out job had a small retry bug last week. "Optimism is not an observability strategy," she says when Kishore asks.

| Metric | Value |
|---|---|
| Registered users | 210,000 |
| Daily active users | 95,000 (peak concurrent about 21,000) |
| **Peak API RPS (fest night)** | **3,600**: feed 2,100; post detail and profile 720; notification reads 200; likes 420; comments 90; posts created 45; follows 25 |
| Read:write by request | 3,020 : 580, about 5.2 : 1 |
| Image requests | 8,000 per second at a 75 KB feed rendition = 600 MB/s = **4.8 Gbit/s**, straight from object storage, no CDN |
| Fan-out on write | 45 posts per second × 180 followers on average = **8,100 ZADD per second** |
| Data | 9.8M posts; 31M follow edges; primary database 160 GB; 6.2M photos, about 13.6 TB including renditions |
| Timeline cache | 180,000 users active in 30 days × 500 entries × about 64 B = **5.76 GB**, on a 13 GB Redis primary with one replica |
| Payloads | feed page 24 KB JSON (7 KB gzipped); post object 1.4 KB |
| Database | primary 16 vCPU, 128 GB; **replica-1 8 vCPU, 32 GB, 3,000 provisioned IOPS** (left over from a cost cut); replica-2 16 vCPU, 64 GB, 12,000 IOPS; WAL about 14 MB/s at peak |
| Latency SLO (the first one ever written) | feed p50 80 ms, p95 300 ms, p99 800 ms |
| Availability target | 99.5% |
| Team | 9 engineers |
| Monthly cost | about $46,000 (illustrative), of which image egress about $31,000 (illustrative) |

**The business goal.** Utsav Bangla runs for six weeks across 38 campuses. Tonight is the opening, and the fest's organisers are watching to see whether Sangam can carry it. Kalyani has promised them "it just works". Ramesh has promised Kalyani nothing, which is his way of being honest.

**The spike.** Normal Wednesday evenings peak at about 900 RPS and 12 posts per second. Tonight, one stage announcement will turn 1,800 people in one room, and their friends watching the live stream, into posters at the same moment.

## 2 · The architecture before it breaks

```mermaid
flowchart TD
    App["Mobile app and web"] --> LB["Load balancer"]
    App --> Obj["Object storage<br/>photos, 4.8 Gbit/s, no CDN"]
    LB --> Adda["adda, 12 VMs<br/>Puma"]
    Adda --> Router["Replica router<br/>round-robin, ignores lag"]
    Router --> R1["replica-1<br/>8 vCPU, 32 GB, 3,000 IOPS"]
    Router --> R2["replica-2<br/>16 vCPU, 64 GB, 12,000 IOPS"]
    Adda --> Bouncer["PgBouncer<br/>transaction mode"]
    Bouncer --> Primary["sangam-pg primary<br/>16 vCPU, 128 GB"]
    Primary -- "async WAL stream" --> R1
    Primary -- "async WAL stream" --> R2
    Adda --> Redis["Redis 13 GB<br/>tl:user_id timelines, post objects"]
    Adda --> SQ["Sidekiq FanoutJob"]
    SQ --> R2
    SQ --> Redis
```

**The post path:**

1. The app sends `POST /posts`. `adda` inserts the row on the primary through PgBouncer and commits.
2. `adda` writes the post object (1.4 KB) to Redis as `post:{post_id}` so feeds can hydrate it, and enqueues a Sidekiq `FanoutJob`.
3. `FanoutJob` reads the author's follower list from a replica and runs `ZADD tl:{follower_id}` for each of them. At 180 followers, that is 180 ZADDs per post; p99 job latency is 1.8 s.
4. The app returns `201` and navigates to the author's profile grid.

**The read path:**

1. **Home feed** (`GET /feed`): `ZREVRANGEBYSCORE tl:{user_id}` for the next 20 IDs, then hydrate from `post:{id}` in Redis. If a timeline is missing (a user inactive for 30 days), rebuild it from SQL with the indexed keyset query from Chapter 1.
2. **Profile grid and post detail** (`GET /users/:id/posts`, `GET /posts/:id`): SQL, on a replica.

The replica router is a small library. Its configuration is one line, and that line was the most effective optimisation of the winter: it cut primary CPU by 55% a month ago.

```ruby
# config/initializers/replica_router.rb
ReplicaRouter.configure do |c|
  c.replicas  = [ENV["PG_REPLICA_1_URL"], ENV["PG_REPLICA_2_URL"]]
  c.strategy  = :round_robin
  c.route     = ->(req) { req.get? ? :replica : :primary }   # every GET goes to a replica
end
```

Every `GET` goes to a replica, including the one an author makes two seconds after creating a post. Replication is asynchronous: the primary commits, returns, and streams its write-ahead log (WAL) to the replicas, which apply it when they can. "When they can" had always been under 200 ms in testing.

```text
  WAL position (bytes) -->
  primary    |==========================|  commit
  replica-2  |=======================|     a bit behind
  replica-1  |===============|             far behind
  your post                       ^
  a read on replica-1 cannot see it yet
```

> **War story:** Twitter's 2013 timeline service, as summarised from a public talk, worked the same way at a much larger scale: fan-out on write into a Redis cluster, each home timeline capped at 800 entries, and only users active in roughly the last 30 days kept a timeline in memory. Sangam copied the shape, with a cap of 500 and the same 30-day rule.

## 3 · The mistake and the war room

### The mistake

All `GET` requests went to replicas, with no rule for read-your-writes. An author's own profile grid, read seconds after posting, could land on any replica, however far behind.

**Why it was reasonable.** It was a one-line change that cut primary CPU by 55%, and replica lag had been under 200 ms in every test and every dashboard for a month. Nobody had seen a stale read, so nobody had designed for one.

**Why it broke tonight.** Three weeks earlier, a cost-cutting sprint had resized replica-1 from the primary's shape down to 8 vCPU, 32 GB and 3,000 provisioned IOPS. The ticket said "replicas are read-only, they don't need the big box". On a normal evening that was true. But a PostgreSQL replica replays the primary's writes with a single recovery process, and each WAL record it applies must read the page it changes. With 32 GB of memory, the replica's cache hit ratio was 81% against the primary's 99.2%, so replay kept stalling on random disk reads, and 3,000 IOPS ran out. Under the fest's write rate, `replay_lag` climbed to 11.8 seconds, peaking at 14.

**Who.** Ramesh made the routing change; the downsizing was a finance-driven ticket that two people approved. Blameless: the router had no notion of freshness, and nothing in the system connected "replica size" to "what users see after they post".

### Live incident timeline

| Time | Event |
|---|---|
| 19:30:00 | Fest opening. Kalyani on stage invites 1,800 students to post #UtsavBangla. |
| 19:41:20 | Posts per second rise from 12 to 45. Likes 420 per second. |
| 19:44:00 | First support ticket: "My post disappeared." |
| 19:47:30 | replica-1 `replay_lag` passes 5 s. There is no alert on it. |
| 19:52:10 | **Alert:** `duplicate_post_ratio > 2%`, a product metric the growth team built. It fires before any infrastructure alert. |
| 19:58:00 | #SangamAteMyPost trends on a rival network. |
| 20:03:30 | Keerthi opens the incident. replica-1 `replay_lag` 9.6 s. |
| 20:09:00 | Red herring: "the new Redis cache is losing posts" (Kishore). |
| 20:14:45 | **CEO interruption** from backstage: "The vice-chancellor just asked me on stage why his post vanished. I said 'magic'. Fix it before the dance competition." |
| 20:18:00 | Lalita finds the correlation: a re-post within 30 s matches the replica that served the author's profile read. |
| 20:21:00 | Phase A: profile and post-detail reads for recent writers go to the primary. |
| 20:26:00 | Kishore: "So the post didn't disappear, it was just… in Kolkata traffic." Keerthi: "11.8 seconds. Faster than a Howrah bridge crossing." |
| 20:31:00 | Duplicate ratio for the 40-minute window 19:41–20:21 is 6.9%. The five-minute rate is falling. |
| 20:40:00 | replica-1 removed from the read pool. Its lag no longer matters. |
| 20:55:00 | Five-minute duplicate rate 0.3%. |
| 21:10:00 | A cleanup job merges about 7,450 duplicate posts, keeping the first and moving likes over. |

### The war room

```plaintext
#inc-utsav-opening (created 20:03 by keerthi.shetty)

[PagerDuty] TRIGGERED  #41  sangam-product-health
  duplicate_post_ratio > 2% (5m)      current: 4.8%
  definition: same author, same caption hash, within 60 s
  since: 19:52:10                     assigned: keerthi.shetty

keerthi.shetty    20:03  IC is me. Product metric fired before any infra alert. Error rate 0.1%,
                         feed p99 410 ms. Nothing is "down". People are posting twice.
kalyani.verma     20:04  Support has 140 tickets saying "my post disappeared". Ma says hers came back
                         after she posted it again, so now she has two. She is not pleased.
kishore.das       20:05  if the post is missing and then shows up, it's the new timeline cache, right?
                         we shipped it 10 days ago. maybe evictions under load?
keerthi.shetty    20:06  Possible. Check it with numbers, not vibes. Redis INFO, evicted_keys.
lalita.krishnan   20:06  Also: where are people NOT seeing it? Their own profile, or their followers' feed?
                         Those are different code paths.
keerthi.shetty    20:07  pg_stat_replication: replica-1 replay_lag 9.6s. replica-2 3.1s.
                         Anyone know why replica-1 is so far behind?
ramesh.bose       20:08  ...it got resized in the cost sprint. 8 cores, 32 GB, 3k IOPS.
kishore.das       20:09  Redis: evicted_keys:0. ZSCORE on followers' timelines: the post IS there.
                         so followers can see it. it's the author who can't.
lalita.krishnan   20:10  Author's profile grid is SQL. On a replica. Round-robin.
kalyani.verma     20:14  The vice-chancellor just asked me ON STAGE why his post vanished. I said "magic".
                         Fix it before the dance competition. That's 30 minutes.
keerthi.shetty    20:15  Copy. Lalita, can you prove the replica link with request logs?
lalita.krishnan   20:18  Joined duplicates to access logs. For each pair, the profile GET between post 1
                         and post 2: 96% hit replica-1, 4% replica-2, 0% primary.
ramesh.bose       20:19  Quickest lever: send a writer's reads to the primary for 30s after they write.
                         Cookie, 10 lines. Primary has headroom.
keerthi.shetty    20:19  Do it. Ship behind a flag. I'll watch primary CPU.
ramesh.bose       20:21  Deployed. sg_wrote_at cookie live.
kishore.das       20:26  so the post didn't disappear, it was just... in Kolkata traffic
keerthi.shetty    20:26  11.8 seconds. Faster than a Howrah bridge crossing.
keerthi.shetty    20:40  Pulling replica-1 from the pool. replica-2 takes all reads. CPU 71%, holding.
kalyani.verma     20:41  The big screen just showed the vice-chancellor's post. Once. I could cry.
keerthi.shetty    20:55  5-min duplicate rate 0.3%. Mitigated. Dedupe job at 21:00, Lalita reviewing.
```

Ramesh's humming stopped at 20:08, when he remembered the resize ticket. It came back at 20:41, a little off-key.

## 4 · Live debugging

### Step 1 · The product metric

The first signal wasn't technical. The growth team had built a duplicate detector months ago to catch spam bots, and it caught a different problem.

```sql
-- duplicate_post_ratio, 10-minute buckets
SELECT date_bin('10 minutes', p2.created_at, '2026-01-01') AS bucket,
       round(100.0 * count(*) FILTER (WHERE p1.id IS NOT NULL) / count(*), 1) AS dup_pct
FROM posts p2
LEFT JOIN posts p1 ON p1.author_id = p2.author_id
                  AND p1.caption_hash = p2.caption_hash
                  AND p1.id < p2.id
                  AND p2.created_at - p1.created_at < interval '60 seconds'
WHERE p2.created_at > now() - interval '2 hours'
GROUP BY 1 ORDER BY 1;

       bucket        | dup_pct
---------------------+---------
 19:30               |     0.2
 19:40               |     2.1
 19:50               |     5.8
 20:00               |     8.6
 20:10               |    10.9
 20:20               |     4.2      <- cookie fix at 20:21
 20:30               |     0.9
 20:40               |     0.4
```

Across the whole window from 19:41 to 20:21, the ratio is 6.9%. The normal background, from people who genuinely post the same thing twice, is 0.2%.

### Step 2 · Replication lag, measured

```sql
-- on the primary
SELECT application_name, state, write_lag, flush_lag, replay_lag,
       pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn)) AS replay_behind
FROM pg_stat_replication;

 application_name |   state   |    write_lag    |    flush_lag    |   replay_lag    | replay_behind
------------------+-----------+-----------------+-----------------+-----------------+---------------
 replica-1        | streaming | 00:00:00.020114 | 00:00:00.031870 | 00:00:11.802331 | 165 MB
 replica-2        | streaming | 00:00:00.011408 | 00:00:00.019022 | 00:00:03.411005 | 47 MB
```

Read the three lag columns left to right. `write_lag` and `flush_lag` are tiny: the WAL is *arriving* at replica-1 within 20 to 30 ms. `replay_lag` is 11.8 seconds: the WAL is sitting there, received but not yet applied. A query on replica-1 sees the database as it was 11.8 seconds ago. In bytes, `pg_wal_lsn_diff` says replica-1 is 165 MB behind.

So the network is fine and the primary is fine. The replica can't *apply* fast enough.

### Step 3 · Why replica-1 can't keep up

```plaintext
replica-1 host · 20:12
  CPU                22%
  read IOPS          3,000 / 3,000 provisioned  (100%)
  disk queue depth   31
  buffer cache hit   81.0%    (primary: 99.2%)

replica-1 · pg_stat_activity, backend_type = 'startup'
  wait_event_type: IO    wait_event: DataFileRead    (sampled 50 times: 46 of 50)
```

The startup process is PostgreSQL's single WAL-replay worker on a standby. Forty-six of fifty samples show it waiting on `DataFileRead`: it needs a page that isn't in memory, asks the disk, and waits. The disk is at its provisioned ceiling of 3,000 IOPS. CPU is 22%, so the replica isn't busy computing; it is busy waiting.

On the primary, the same pages are in a 128 GB cache with a 99.2% hit ratio. On replica-1, with 32 GB, almost one page in five has to come from a throttled disk. When the fest's write rate reached 14 MB/s of WAL, replay on replica-1 fell behind and stayed behind, oscillating between about 9 and 14 seconds of lag as the write rate rose and fell.

### Step 4 · Joining duplicates to the reads that caused them

If replica lag causes the duplicates, the profile read *between* the two posts should have come from a lagging replica. Lalita joined the duplicate pairs to the access logs:

```sql
SELECT r.db_node, count(*) AS reads,
       round(100.0 * count(*) / sum(count(*)) OVER (), 1) AS pct
FROM dup_pairs d
JOIN request_log r ON r.user_id = d.author_id
                  AND r.path_template IN ('/users/:id/posts', '/posts/:id')
                  AND r.ts > d.first_created_at AND r.ts < d.second_created_at
GROUP BY 1;

  db_node   | reads | pct
------------+-------+------
 replica-1  |  7152 | 96.0
 replica-2  |   298 |  4.0
 primary    |     0 |  0.0
```

Not one duplicate was preceded by a read from the primary. Ninety-six per cent followed a read from replica-1, the 11.8-second replica. The 4% on replica-2 were users who posted and checked within about 3 seconds, inside replica-2's own lag.

> **Wait, why this?** *"Why not just make replication synchronous? Then the replicas can never be behind."* — Kishore
>
> **Reasoning and trade-offs:**
> - **What it would mean.** PostgreSQL can wait for a standby before acknowledging a commit. To make reads on the standby see the commit, it must wait until the standby has *applied* it (`remote_apply`), not just received it.
> - **Tonight, that is a disaster.** Replica-1 was 11.8 s behind on applying. With `remote_apply`, every post, like and comment would wait for replica-1's replay, so writes would have taken seconds each and the whole site would have slowed to the speed of its weakest disk.
> - **Availability coupling.** If a synchronous replica dies or stalls, the primary's commits stall too, unless you configure fallbacks, which bring the staleness back.
> - **It fixes too much.** Only the author's own reads need freshness. Strangers reading a post 10 seconds late lose nothing.
> - **When synchronous wins:** when no read anywhere may be stale and a lost commit is unacceptable, such as money moving between accounts. Season 5's ledger pays that latency on purpose.

### Step 5 · Checking the timeline cache

Kishore's suspicion was the newest component. That's usually a good place to look, and he checked it properly.

```bash
$ redis-cli INFO stats | grep -E 'evicted_keys|expired_keys|keyspace_misses'
evicted_keys:0
expired_keys:1184
keyspace_misses:20211

$ redis-cli INFO memory | grep -E 'used_memory_human|maxmemory_human'
used_memory_human:6.02G
maxmemory_human:12.00G

# a duplicate pair: author 77120, first post 4419920 at 20:02:41
$ redis-cli ZSCORE tl:{30051} 4419920        # a follower's timeline
"1739978561114"
$ redis-cli ZSCORE tl:{88213} 4419920        # another follower
"1739978561114"
```

```plaintext
sidekiq · FanoutJob · 19:40–20:20
  jobs completed 106,912   failed 0   p50 0.4 s   p99 1.8 s
```

Zero evictions; memory at half of `maxmemory`; the post present in followers' timelines with the right score; fan-out p99 under 2 seconds. Followers could see the post within about 2 seconds. Only the author couldn't.

### Red herring: the new timeline cache

The cache was the obvious suspect: shipped ten days earlier, never tested at fest scale, and literally in charge of "where posts appear". Kishore said so in the channel at 20:05.

The evidence cleared it:

- Followers **did** see the post. `ZSCORE` found it in their timelines.
- Redis evicted **nothing**. Memory was at half its limit.
- The "missing" view was the author's own **profile grid**, which doesn't touch Redis at all. It is SQL, on a replica.

Lalita's question at 20:06 was the turning point: "Where are people *not* seeing it?" The answer pointed away from the newest component and at the oldest assumption.

### Red herring: photo uploads and the CDN

For ten minutes, Ramesh wondered whether slow photo uploads made the app retry. Two facts ruled it out: Sangam has no CDN yet, so there is no CDN cache to be stale, and **text-only posts duplicated at the same rate** as photo posts (6.8% against 7.0%). The upload path was not involved.

### The root cause

Duplicate posts in the 40-minute window, by which read made the author think the post had vanished:

| Path of the "missing" read | Share of duplicates |
|---|---|
| Profile grid on replica-1 (11.8 s lag) | 81% |
| Post-detail on replica-1 | 15% |
| Either page on replica-2 (3.4 s lag) | 4% |
| Primary | 0% |

**The chain:** fest posting raises WAL to 14 MB/s → downsized replica-1 can't replay fast enough on 3,000 IOPS with an 81% cache hit ratio → `replay_lag` reaches 11.8 s → the router sends every `GET`, including an author's own profile, round-robin to the replicas → half of authors land on replica-1 and don't see their post → they post again. Nothing failed. Every component did what it was told.

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 20:21 | Cookie `sg_wrote_at`: for 30 s after any write, send that user's reads to the primary | About 50 RPS extra on the primary. A time-based guess, not a guarantee. |
| 20:40 | Pull replica-1 out of the read pool | replica-2 takes all replica reads at 71% CPU. No spare replica. |
| 20:48 | Client hotfix (server-driven flag): disable the "Post" button until the server acknowledges, and show a local optimistic tile on the profile | Older app versions still allow double taps. |
| 21:10 | Dedupe job merges about 7,450 duplicates, keeping the first and moving likes and comments | A few comments land on the "wrong" twin and are merged by hand the next morning. |

The 20:21 hotfix, ten lines that saved the dance competition:

```ruby
# app/middleware/recent_writer_pin.rb
class RecentWriterPin
  WINDOW = 30 # seconds
  def initialize(app) = @app = app

  def call(env)
    req = Rack::Request.new(env)
    wrote_at = req.cookies["sg_wrote_at"].to_i
    env["sangam.pin_primary"] = (Time.now.to_i - wrote_at) < WINDOW
    status, headers, body = @app.call(env)
    if !req.get? && status < 400
      Rack::Utils.set_cookie_header!(headers, "sg_wrote_at", value: Time.now.to_i.to_s, path: "/")
    end
    [status, headers, body]
  end
end
# ReplicaRouter: route -> pin_primary ? :primary : (get? ? :replica : :primary)
```

The dedupe job:

```sql
-- keep the earliest of each (author, caption_hash) pair within 60 s; move engagement; soft-delete the rest
WITH dups AS (
  SELECT p2.id AS dup_id, min(p1.id) AS keep_id
  FROM posts p2
  JOIN posts p1 ON p1.author_id = p2.author_id AND p1.caption_hash = p2.caption_hash
               AND p1.id < p2.id AND p2.created_at - p1.created_at < interval '60 seconds'
  WHERE p2.created_at BETWEEN '…19:40' AND '…20:45'
  GROUP BY p2.id
)
UPDATE likes l SET post_id = d.keep_id FROM dups d WHERE l.post_id = d.dup_id;
-- same for comments; then UPDATE posts SET deleted_at = now() WHERE id IN (SELECT dup_id FROM dups);
-- and ZREM each dup_id from followers' timelines through a Sidekiq job
```

### Phase B · The permanent fix

**Design goals:**

1. An author always sees their own writes, on every page, whatever the replica lag.
2. Strangers may read slightly stale data; that is what replicas are for.
3. Freshness is proven, not guessed.
4. A retried create never creates twice.
5. Images never touch the origin twice for the same bytes.
6. A replica that can't keep up is removed automatically.

**1. Read-your-writes with LSN tokens.** Every write in PostgreSQL has a position in the write-ahead log, its LSN. After a write commits, `adda` asks the primary for its current WAL position with `pg_current_wal_lsn()`, which is at or beyond the commit, and stores it in a signed session token, `sg_lsn`, valid for 60 seconds. A poller reads each replica's `pg_last_wal_replay_lsn()` every 100 ms. For a read, the router picks any healthy replica whose replayed LSN is at or past the token; if none has caught up, it reads from the primary. Replicas lagging more than 5 s are ejected from the pool automatically.

```ruby
# app/lib/lsn_router.rb
class LsnRouter
  MAX_LAG = 5.0 # seconds; beyond this a replica leaves the pool

  def self.after_write!(session)
    lsn = Primary.connection.select_value("SELECT pg_current_wal_lsn()::text")
    session[:sg_lsn] = SignedToken.issue({ lsn: lsn }, ttl: 60)
  end

  def self.node_for_read(session)
    pool  = ReplicaState.all.select { |r| r.lag_seconds <= MAX_LAG }
    token = SignedToken.verify(session[:sg_lsn])          # nil if absent or expired
    return pool.sample || :primary unless token
    fresh = pool.select { |r| Lsn.compare(r.replayed_lsn, token[:lsn]) >= 0 }
    fresh.sample || :primary
  end
end
```

```sql
-- ReplicaState poller, every 100 ms, on each replica
SELECT pg_last_wal_replay_lsn()::text AS replayed_lsn,
       extract(epoch FROM now() - pg_last_xact_replay_timestamp()) AS lag_seconds;
```

> **Wait, why this?** *"Why LSN tokens instead of the 30-second cookie? The cookie worked tonight."* — Ramesh
>
> **Reasoning and trade-offs:**
> - **A time window guesses; an LSN proves.** The cookie assumes every replica catches up within 30 s. Tonight's worst lag was 14 s, so 30 s happened to be enough. A replica rebuilding its cache after a restart can be a minute behind, and the cookie would send the author to it.
> - **It's wasteful on good days.** With replicas 50 ms behind, the cookie still pins every writer to the primary for 30 s. The token pins them only until any replica passes their write, usually within one 100 ms poll.
> - **It survives clock skew.** The cookie compares wall clocks; LSNs are positions in one log, so they can't disagree.
> - **The cost:** a signed token, a poller, LSN comparison code and one extra query after each write.
> - **When the time window wins:** when you can't read LSNs, such as behind some managed proxies or databases that don't expose replay positions. Then pick a window well above your worst observed lag and alert on lag that approaches it.

**2. Idempotent posting.** Read-your-writes fixes the cause tonight; idempotency fixes the class. The app generates a `client_post_id` (a UUID) when the user opens the composer and sends it with every attempt. The unique index is built the Chapter 1 way.

```sql
SET lock_timeout = '3s';
ALTER TABLE posts ADD COLUMN client_post_id uuid;
CREATE UNIQUE INDEX CONCURRENTLY posts_author_client_post_uidx
    ON posts (author_id, client_post_id);

-- the create
INSERT INTO posts (author_id, client_post_id, caption, caption_hash, created_at)
VALUES (:author_id, :client_post_id, :caption, :caption_hash, now())
ON CONFLICT (author_id, client_post_id) DO NOTHING
RETURNING id;
-- no row returned: SELECT the existing post and respond 200 instead of 201
```

**3. A CDN for images.** Image URLs become content-hashed: `/i/{sha256}/{rendition}.jpg`, served with `Cache-Control: public, max-age=31536000, immutable`. A new photo is a new hash, so nothing ever needs purging. The CDN sits in front of object storage. Feed JSON is *not* cached at the CDN, because it is personal. Expected hit ratio 96%, which takes origin egress from 4.8 Gbit/s to about 0.19 Gbit/s.

**4. Timeline cache hardening.** Each fan-out write is one atomic pipeline: add, trim to 500, refresh the expiry.

```plaintext
MULTI
ZADD tl:{30051} 1739978561114 4419920        # score = ms timestamp, member = post ID
ZREMRANGEBYRANK tl:{30051} 0 -501            # keep the newest 500
EXPIRE tl:{30051} 2592000                     # 30 days; inactive users drop out
EXEC
```

The score is the millisecond timestamp and the member is the post ID. Redis scores are 64-bit doubles that represent integers exactly only up to 2^53. Today's post IDs are small, but Sangam will soon move to 64-bit IDs that encode time and shard, and those don't fit in a double. Keeping the ID as the member means it is stored as an exact string. A missing timeline (an inactive user returning) is rebuilt from SQL on demand.

**5. The replica sizing rule.** Written into the infrastructure README in capitals: **a replica is not a discount primary.** Replicas match the primary's memory and IOPS, because they replay the same writes into the same pages. A lag alert pages at 2 s, and the router ejects at 5 s.

### The architecture after the fix

```mermaid
flowchart TD
    App["Mobile app and web"] --> CDN["CDN<br/>content-hashed images, 96% hits"]
    CDN --> Obj["Object storage<br/>origin, 0.19 Gbit/s"]
    App --> LB["Load balancer"]
    LB --> Adda["adda, 12 VMs"]
    Adda --> Router["LSN-aware router<br/>sg_lsn token, eject over 5 s"]
    Router --> Primary["sangam-pg primary"]
    Router --> R1["replica-1, resized<br/>16 vCPU, 128 GB"]
    Router --> R2["replica-2<br/>16 vCPU, 64 GB"]
    Adda --> Redis["Redis timelines<br/>tl:user_id, cap 500"]
    Adda --> SQ["Sidekiq FanoutJob"]
    SQ --> Redis
    Primary -- "WAL" --> R1
    Primary -- "WAL" --> R2
```

How a post and the author's next read now flow:

```mermaid
sequenceDiagram
    participant A as Author app
    participant S as adda
    participant P as Primary
    participant R as Replica-1
    participant RS as ReplicaState poller
    A->>S: POST posts with client_post_id
    S->>P: INSERT ON CONFLICT DO NOTHING
    S->>P: SELECT pg_current_wal_lsn
    S-->>A: 201 plus signed sg_lsn token
    RS->>R: pg_last_wal_replay_lsn every 100 ms
    A->>S: GET own profile with sg_lsn
    S->>RS: which replica has replayed past sg_lsn?
    alt a replica has caught up
        S->>R: read profile grid
    else none has caught up
        S->>P: read profile grid
    end
    S-->>A: grid includes the new post
```

**Rehearsal results.** Two weeks later Keerthi injected 15 s of delay on the replication stream to replica-1 with `tc` and ran a production-shaped load at **3,600 RPS**. In **50,000** scripted post-then-read loops, "see my own post" was **100% correct**. The primary served **7.2%** of reads, close to the 7% predicted. A chaos script that retried 10% of post requests after a simulated timeout produced **zero** duplicate posts. Replica-1, now the same shape as the primary, showed a cache hit ratio of 99.1% and a `replay_lag` p99 of 180 ms without the injected delay.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why add idempotency keys on posts when read-your-writes already fixes the disappearing?

*Asked by Lalita, to the room.*

**Reasoning and trade-offs:** Read-your-writes fixes the cause we saw: the author couldn't see the post, so they posted again. But networks also duplicate. A phone on a crowded fest Wi-Fi sends a post, the response is lost, the app times out and retries: two posts, with perfect replicas. Users double-tap. Load balancers retry. RYW fixes one cause; an idempotency key fixes the whole class, because a repeat carries the same key and the database refuses the second copy. The cost is a unique index (built concurrently), a client change, and an endpoint that returns 200 with the original post on a repeat. Skip it only for operations that are naturally idempotent, such as "set my display name to X".

### Q2. Why not put the feed JSON behind the CDN too? It's 2,100 requests per second.

*Asked by Kalyani.*

**Reasoning and trade-offs:** A feed is personal: two users never share one, so the CDN would almost never get a hit, and you'd pay for a cache layer that only adds latency. Worse, a mistake in the cache key, such as forgetting the user or the session, would serve one person's feed to another, which is a privacy incident. Cache what is public and identical for everyone; images are both, and immutable as well, so they can be cached for a year. The edge does win for public objects that many people read at once, such as a celebrity's post, with a short TTL. Keep that in mind for later in the season.

### Q3. Why fan out on write at all, instead of the indexed SQL feed from Chapter 1?

*Asked by Kishore.*

**Reasoning and trade-offs:** Fan-out on write does the work once per post, at write time, so that reads become a cheap lookup. Tonight that is 45 posts per second × 180 followers = 8,100 small Redis writes per second, against 2,100 feed reads per second that would otherwise each run a join across about 180 followees in SQL. Reads outnumber writes 5.2 to 1 by request, and by cost the gap is far wider, so moving work to the write side is a bargain. The catch: write cost grows with the author's follower count. For an author with millions of followers, one post means millions of writes. Fan-out on read wins for very large followings, and for feeds that are rarely read.

### Q4. Why eject lagging replicas automatically instead of alerting and letting a human decide?

*Asked by Keerthi.*

**Reasoning and trade-offs:** A replica 14 seconds behind is a liar with good uptime. Its health check passes, its CPU looks fine, and every answer it gives is quietly wrong. A human paged at 20:03 took until 20:40 to pull it; the router can do it in 100 ms. The cost is that ejection shifts load onto the remaining replicas, so you need N+1 capacity: tonight replica-2 ran at 71% CPU alone, which was too close. And ejection can flap if lag hovers at the threshold, so use hysteresis (eject at 5 s, readmit below 1 s for 30 s). A laggy replica is still fine for analytics and reports, where minutes of staleness don't matter. Never for user-facing reads.

## 7 · The cliffhanger

**Six weeks later. The last night of Utsav Bangla. 23:50.**

The fest closed with a dance-off that ran past midnight. Sangam had its best night ever: 4,100 RPS at the peak, zero duplicate posts, feed p99 380 ms. The organisers have signed for next year. Kalyani bought the team biryani and put the vice-chancellor's single, undisappeared post on the office television.

Kishore is the last one in the office, reading Sidekiq's dashboard because he can't sleep.

```plaintext
fanout · largest job last 24h
  author_followers   48,212
  job_duration       9.4 s   (p99 queue wait 38 s at 21:00)
sidekiq · fanout concurrency  autoscale ON (since Tuesday)  max pods: unlimited
db pool · fanout-worker shares pool "adda/sangam" with web
```

A dance troupe with 48,212 followers took 9.4 seconds to fan out one post. The fan-out workers now autoscale on queue depth, a change Kishore shipped himself on Tuesday after a backlog during the semi-finals. There is no maximum. And the workers share one PgBouncer pool with the website. In the Why Book he writes: *"Why does fan-out cost grow with the author and not with the reader?"* Then he writes the answer, because he knows it now: *"Because one post touches every follower."*

The next morning, Kalyani calls everyone to the beanbags.

> **Kalyani:** "We've signed our first **Sitara**. She's a stand-up comedian with **five million followers** on other platforms. She's never posted on Sangam. Growth wants to **suggest her to every new signup**: a new job, `onboarding-importer`, follows her for you with one tap. She says her fans will follow her anywhere. Let's make it one tap."

Lalita takes out a napkin and writes two numbers: **48,212** and **5,000,000**. Then she draws a line between them and writes **×104**.

Keerthi, without a word, changes the whiteboard: *"Days since last fan-out incident: 0. Days until next one: ?"*

**→ Next: [Chapter 3 · Five Million Doorbells](#sc-s3-c3)**

## The maths, step by step

Money figures are the scenario's own and illustrative.

**1. The request mix.**

- Reads: feed 2,100 + post detail and profile 720 + notification reads 200 = **3,020**.
- Writes: likes 420 + comments 90 + posts 45 + follows 25 = **580**.
- Total 3,020 + 580 = **3,600 RPS**. Read:write = 3,020 ÷ 580 = **5.2 : 1**.

**2. Image bandwidth without a CDN.**

- 8,000 requests per second × 75 KB = 600,000 KB/s = **600 MB/s**.
- 600 MB/s × 8 = **4,800 Mbit/s = 4.8 Gbit/s**, all from object storage, all billed as egress.

**3. With a CDN at a 96% hit ratio.**

- Origin serves 4% of requests: 0.04 × 600 MB/s = **24 MB/s**.
- 24 × 8 = 192 Mbit/s = **0.19 Gbit/s**. A 25-fold drop in origin traffic.
- At 90%: 0.10 × 600 = 60 MB/s = 0.48 Gbit/s, 2.5 times the 96% figure. Each point of hit ratio near the top matters a lot.

**4. Fan-out on write.**

- 45 posts per second × 180 followers = **8,100 ZADD per second**. In the 40-minute window, 8,100 × 2,400 = 19.4M timeline writes.
- Each ZADD is O(log N) on a 500-entry set, about 9 comparisons: trivial for Redis.

**5. Timeline cache size.**

- 180,000 users × 500 entries × 64 bytes (member, score and per-entry overhead) = 5,760,000,000 bytes = **5.76 GB**.
- On a 13 GB Redis with `maxmemory` of 12 GB: about 48% full, which matches `used_memory` of 6.02 GB (the extra is post objects and overhead).
- If you cached all 210,000 registered users at 800 entries: 210,000 × 800 × 64 = **10.75 GB**, nearly double, mostly for people who never open the app.

**6. Replication lag in seconds and bytes.**

- replica-1 is 165 MB behind. When healthy, replay keeps up with 14 MB/s of WAL. Time to apply 165 MB at 14 MB/s: 165 ÷ 14 = **11.8 s**, matching `replay_lag`.
- If writes continue at 14 MB/s and replay manages only 12 MB/s, the gap grows by 2 MB/s and **never closes**: 60 s later it is 285 MB, about 20 s at 14 MB/s.

**7. The duplicates.**

- Posting rate 45 per second for 40 minutes: 45 × 2,400 s = **108,000 posts**.
- 6.9% of them were duplicates: 0.069 × 108,000 = 7,452, **about 7,450**.
- By path: 81% (about 6,035) from profile reads on replica-1, 15% (about 1,118) from post-detail on replica-1, 4% (298) from replica-2. Replica-1's 96% is about 7,152, matching the log join (7,152 + 298 = 7,450).

**8. The cost of read-your-writes.**

- Reads that are eligible for replicas: post detail and profile, 720 RPS.
- About 7% come from users who wrote in the last 60 s: 0.07 × 720 = **50 RPS extra** on the primary. The rehearsal measured 7.2%.
- With the LSN token, most of those leave the primary within one 100 ms poll, so the real extra load is far smaller than 50 RPS on healthy days. The 30 s cookie would keep them there for 30 s.

**9. Costs (illustrative).**

- Before: about $46,000 a month (illustrative), of which image egress was about $31,000 (illustrative), leaving about $15,000 (illustrative) for compute, databases and Redis.
- After: origin egress falls 25-fold to about $1,300 (illustrative), and CDN delivery costs about $7,700 (illustrative). New total: 15,000 + 1,300 + 7,700 = **about $24,000 a month (illustrative)**, even after resizing replica-1 back up.

## In plain English

Picture a newspaper office with one typesetter (the primary) and two branch presses across town (the replicas). Every story is typeset at head office, then sent to the branches to be printed for local readers. You file your letter to the editor, walk to the nearest branch kiosk to see it in print, and it isn't there yet. The branch is still printing the last edition. So you go back and file it again, and tomorrow there are two copies of your letter.

The LSN token is a receipt stamped with the edition number your letter went into. The kiosk checks the stamp: "We're on edition 341; your letter is in 342; please read it at head office." Strangers who don't care about your letter can read the branch copy, a few minutes old, perfectly happily.

Where the analogy breaks: branch presses can't print out of order, and neither can replicas. They apply the log strictly in order, just at different speeds. A replica is never *wrong* about the past, only late about the present. And unlike a newspaper, you can measure exactly how late each one is, to the byte.

## Edge cases and exceptions

- **The token only covers your own writes.** If you comment and your friend replies, your friend's reply isn't in your token. You might not see it for a second. That's acceptable for social reads; it isn't for a chat thread, which needs session or causal consistency across users.
- **Token on a different device.** Post from your phone, check on your laptop: the laptop's session has no token. Tie the token to the account (a short-lived Redis key per user) if cross-device freshness matters.
- **The primary still gets the long tail.** If every replica is lagging, all token-bearing reads go to the primary at once. The primary needs headroom for that, and a circuit breaker if it doesn't have it.
- **Idempotency keys must be generated once per intent.** If the app makes a new UUID on every retry, the key is useless. Generate it when the composer opens and keep it until the server answers.
- **Content-hashed images can't be edited in place.** A cropped photo is a new hash and a new URL. Deleting a photo means deleting the origin object; CDN copies of the old URL can linger until they expire unless you purge them, which matters for takedowns.
- **Ejecting replicas needs N+1.** With two replicas and one ejected, the survivor carries everything. Size for the loss of one.
- **Hysteresis on ejection.** Without separate eject and readmit thresholds, a replica hovering at 5 s flaps in and out of the pool every poll.
- **Fan-out cost is still unbounded per author.** Nothing in this fix limits how many timelines one post writes. That is the next chapter.

## How to use this in an interview

"I posted and it's gone" is a classic replication-lag question, and an interviewer will often plant it after you've proudly added read replicas.

**Things to say:**

1. "Replicas are asynchronous by default, so any read on a replica can be stale. I need to decide which reads must see their own writes."
2. "For read-your-writes, I'd return the write's log position and route reads only to replicas that have replayed past it, falling back to the primary. Time windows are a weaker fallback."
3. "Every create endpoint gets an idempotency key generated once per user intent, with a unique constraint in the database."
4. "I'd alert on replica `replay_lag`, not just on replica health, and eject laggards automatically with N+1 capacity."
5. "Images go behind a CDN with content-hashed, immutable URLs; personal JSON doesn't."

| Red flag | Strong answer |
|---|---|
| "Replicas are just read scaling; add more" | "Replicas trade freshness for capacity; I'll decide per read which needs read-your-writes" |
| "Make replication synchronous" as the default fix | "Synchronous apply couples every commit to the slowest replica; I'd use LSN-aware routing instead" |
| No idempotency on create | Client-generated key, unique index, 200 with the original on repeat |

**Bar-raiser follow-up:** *"Your users are now in two regions, and a user's posts are written in their home region. They travel and open the app in the other region. How do you keep read-your-writes?"*

**Answer:** The LSN idea generalises to a **watermark**: each region tracks how far it has applied the other region's replication stream. The user's token carries the position of their last write in the home region's log. The serving region compares the token with its applied watermark for that stream: if it has caught up, serve locally; otherwise, either fetch the user's own recent writes from the home region or wait briefly. The same idea decides when it's safe to tell someone in another region about a new post. Mention that cross-region lag is measured in hundreds of milliseconds to seconds, so the fallback path is used far more often than within one region, and must be sized for it.

## Mini-challenges

> **Mini-challenge:** Replica-1 is 165 MB of WAL behind the primary. When healthy, it replays 14 MB/s. If writes stopped completely right now, how long until it catches up? Now suppose writes continue at 14 MB/s but replica-1, starved of IOPS, can only replay 12 MB/s. What happens to the lag over the next five minutes?

<details><summary>Answer</summary>

With no new writes, replay only has to work through the backlog: 165 MB ÷ 14 MB/s = **11.8 seconds**, which is exactly the `replay_lag` the primary reported.

With writes continuing at 14 MB/s and replay at 12 MB/s, the backlog grows by 14 − 12 = 2 MB every second. It **never catches up**. Over five minutes (300 s) it grows by 600 MB, to 765 MB. In time terms that's about 765 ÷ 14 ≈ 55 seconds of lag, and still climbing. This is why "replay_lag is high but stable" and "replay_lag is rising" are completely different alerts: the first is a slow replica, the second is a replica that must be removed or resized.

</details>

> **Mini-challenge:** Sangam serves 8,000 image requests per second at 75 KB each. Compute the origin bandwidth in Gbit/s with a CDN at a 96% hit ratio. Then compute it at 90%, and say how many times more origin traffic that is. Why does the last few per cent of hit ratio matter so much?

<details><summary>Answer</summary>

Total image traffic is 8,000 × 75 KB = 600 MB/s. At 96%, the origin serves the 4% of misses: 0.04 × 600 = 24 MB/s, × 8 = **0.19 Gbit/s**.

At 90%, the origin serves 10%: 0.10 × 600 = 60 MB/s, × 8 = **0.48 Gbit/s**, which is 60 ÷ 24 = **2.5 times** more.

Origin load is proportional to the *miss* ratio, not the hit ratio. Going from 90% to 96% hits cuts misses from 10% to 4%, a 2.5-fold drop; going from 96% to 99% would cut them another 4-fold. That's why cache-key mistakes that quietly lower the hit ratio by a few points can multiply origin egress and cost.

</details>

> **Mini-challenge:** Sangam's timeline cache stores 500 entries of about 64 bytes for each of 180,000 users active in the last 30 days. How big is it? A product manager proposes caching every registered user (210,000) with 800 entries, "like Twitter does". How big would that be, and what would you push back on?

<details><summary>Answer</summary>

Today: 180,000 × 500 × 64 B = 5,760,000,000 B = **5.76 GB**, about half of the 12 GB `maxmemory`.

Proposal: 210,000 × 800 × 64 B = 10,752,000,000 B = **10.75 GB**, about 1.9 times as much, and nearly the whole Redis.

Push back on two points. First, the 30,000 extra users are inactive; caching timelines nobody reads is pure cost, which is exactly why Twitter's design kept only roughly 30-day-active users in memory. Rebuild on return instead. Second, 800 entries is a choice about how far back people scroll. Measure it: if 99% of sessions stop before entry 300, then 500 is already generous, and the extra 300 per user cost about 3.5 GB for almost no reads.

</details>

## Check your understanding

1. **What are `write_lag`, `flush_lag` and `replay_lag` in `pg_stat_replication`, and which one tells you what a query on the replica can see?**

<details><summary>Answer</summary>

`write_lag` is how long until the standby has written recent WAL, `flush_lag` until it has flushed it to durable storage, and `replay_lag` until it has also applied it. Only applied WAL is visible to queries, so `replay_lag` is the one that matters for stale reads. On fest night, write and flush lag were 20 to 30 ms while replay lag was 11.8 s: the WAL had arrived but not been applied.

</details>

2. **Which PostgreSQL functions does the LSN token use, and what does each return?**

<details><summary>Answer</summary>

`pg_current_wal_lsn()`, on the primary after a write, returns the current WAL write position, which is at or beyond the commit. `pg_last_wal_replay_lsn()`, on each replica, returns the last WAL position that replica has replayed. `pg_wal_lsn_diff(a, b)` gives the byte difference between two positions, which is how you measure lag in bytes. A replica is fresh enough for a user when its replayed LSN is at or past their token.

</details>

3. **What happens if an author posts, the LSN token is issued, and then every replica is more than 5 s behind?**

<details><summary>Answer</summary>

All replicas are ejected from the pool, so the router sends that author's read to the primary, which is correct. But so are the reads of everyone else, token or not, because there is no healthy replica. The primary must absorb all reads until a replica catches up. That's why the primary needs headroom, why replicas need N+1 sizing, and why a lag alert should page well before the ejection threshold.

</details>

4. **What happens if the app generates a new `client_post_id` each time it retries a post?**

<details><summary>Answer</summary>

The unique index never sees a repeat, because every attempt has a different key, so each retry creates a new post and idempotency does nothing. The key must be created once per user intent, when the composer opens, and reused for every retry of that same post until the server confirms. Then a retry hits `ON CONFLICT DO NOTHING`, and the server returns the original post with a 200.

</details>

5. **For read-your-writes, would you choose an LSN token or a 30-second "recent writer" cookie? Why?**

<details><summary>Answer</summary>

The LSN token. It proves the replica has applied the write instead of guessing a time, so it is correct even when lag exceeds 30 s, it releases the user from the primary as soon as any replica catches up (usually within 100 ms), and it can't be fooled by clock skew. The cookie is a reasonable emergency fix, or the right choice when your database or proxy won't expose replay positions.

</details>

6. **For a replica serving user-facing reads, would you choose a smaller, cheaper machine than the primary? Why or why not?**

<details><summary>Answer</summary>

No. A replica replays every write the primary makes, into the same pages, with a single recovery process. With less memory, its cache hit ratio falls (81% against 99.2% on fest night), replay waits on disk, and with fewer IOPS it can't keep up. A cheaper replica is fine for analytics that tolerate minutes of lag; for user-facing reads, match the primary's memory and IOPS.

</details>

7. **Quick calculation: 45 posts per second, 180 followers each on average. How many timeline writes per second, and how many in a 40-minute fest peak?**

<details><summary>Answer</summary>

45 × 180 = **8,100 ZADD per second**. Over 40 minutes (2,400 s), 8,100 × 2,400 = **19.44 million** timeline writes. Each is O(log N) on a 500-entry sorted set, so Redis handles this easily. The cost that grows dangerously is per author: one post from a 48,212-follower account is 48,212 writes on its own.

</details>

8. **Quick calculation: 720 replica-eligible reads per second, 7% from users who wrote in the last 60 s. How much extra load does read-your-writes put on the primary with the 30 s cookie?**

<details><summary>Answer</summary>

0.07 × 720 = **about 50 RPS** extra on the primary, for as long as each user's 30 s window lasts. The rehearsal measured a 7.2% primary share. With LSN tokens, most of those reads move back to a replica within one 100 ms poll, so the extra primary load on a healthy day is far below 50 RPS.

</details>

## Key takeaways

- **Asynchronous replicas are always a little in the past.** Decide, per read, whether that matters.
- **Prove freshness, don't guess it.** An LSN token routes a user's reads to a replica that has applied their write, or to the primary.
- **Make every create idempotent.** Read-your-writes fixes one cause of duplicates; a client-generated key fixes the class.
- **A replica is not a discount primary.** It replays the same writes into the same pages and needs the same memory and IOPS.
- **Alert on `replay_lag` and eject laggards automatically,** with N+1 capacity and hysteresis.
- **Cache public, immutable bytes at the edge,** with content-hashed URLs; never cache personal JSON there.
- **Look where the problem isn't.** "Who can't see it?" separated the innocent cache from the guilty replica.

## What next?

- **Next:** [Chapter 3 · Five Million Doorbells](#sc-s3-c3). The comedian posts backstage on the night of her TV special, and fan-out to five million timelines takes the database pool, and every feed, with it.
- **Deep dive:**
  - [A user posts, refreshes, and it's gone: the interview answer](#sd-interview-tier2/h-q20-a-user-posts-something-refreshes-and-it-s-gone-explain-replication-lag-and-how-you-d-give-read-your-writes-consistency)
  - [CDNs and the edge](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer)
  - [Replication lag: three anomalies](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them)
  - [Timeline storage in Redis and rebuilding it](#sd-case-news-feed/h-deep-dive-3-timeline-storage-in-redis-and-rebuilding-it)
- **Challenge the team:**
  - Sangam's growth team found the incident before the infrastructure team did. Which product metric would catch your next consistency bug before an infrastructure alert does?
  - The fan-out job now autoscales with no maximum and shares a connection pool with the website. Draw what happens when one author has 100 times more followers than anyone else.
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- PostgreSQL documentation, the cumulative statistics system (`pg_stat_replication`, `write_lag`, `flush_lag`, `replay_lag`): https://www.postgresql.org/docs/current/monitoring-stats.html
- PostgreSQL documentation, system administration functions (`pg_current_wal_lsn`, `pg_last_wal_replay_lsn`, `pg_wal_lsn_diff`): https://www.postgresql.org/docs/current/functions-admin.html
- PgBouncer configuration reference (pool modes and defaults): https://www.pgbouncer.org/config.html
- Redis documentation, ZADD (scores as doubles, exact integers up to 2^53): https://redis.io/docs/latest/commands/zadd/
- High Scalability, "The architecture Twitter uses to deal with 150M active users" (800-entry timelines, 30-day active users): https://highscalability.com/the-architecture-twitter-uses-to-deal-with-150m-active-users/
- PostgreSQL documentation, CREATE INDEX (`CONCURRENTLY` for the unique index): https://www.postgresql.org/docs/current/sql-createindex.html
