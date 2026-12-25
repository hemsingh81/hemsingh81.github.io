---
title: Sangam · Ch 2 · My post disappeared
track: The Scale Chronicles
date: 2026-12-15
summary: On the opening night of a festival for 38 colleges, Sangam's database copies fall 12 seconds behind. Students cannot see their own posts, so they post again. The team learns that "you can see what you just wrote" must be guaranteed, not guessed.
---

Sangam has grown, and it now reads from copies of its database. This chapter shows why a user can post something and then not see it.

## Learning objectives

After reading this page, you'll be able to:

- Explain how a slow replica makes a new post seem to disappear.
- Make sure users always see their own changes.
- Use idempotency keys to stop duplicate posts.
- Describe how posts are copied into followers' timelines.
- Choose what a CDN should and shouldn't cache.

## In short

Here's the whole chapter in brief. **Replication lag** means a database copy is running behind the main one.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Five months after the Aalo contest, Sangam has:

- 210,000 users;
- two read replicas (copies of the database used only for reading);
- a new Redis timeline cache. It copies each new post into every follower's feed.

On the opening night of the Utsav Bangla festival, posting jumps from 12 to 45 posts a second.

- One replica had been made smaller to save money. It could not copy changes fast enough and fell about 12 seconds behind.
- Every read went to the next replica in turn. This included an author opening their own profile just after posting.
- So students posted, did not see the post, and posted again.
- In 40 minutes, about 7,450 duplicate posts appeared.

The team blamed the cache first. It was not the cause.

The fix:

- guarantee read-your-writes (you always see your own changes). A token stores an LSN (a position in the database's change log). It means "only read from a replica that has my change";
- add idempotency keys on posting (an ID that stops the same post being saved twice);
- make replicas the same size as the primary (main database);
- add a CDN (servers close to users that keep copies) for the 4.8 Gbit/s of images.

| Scale card | |
|---|---|
| Users | 210,000 registered, 95,000 daily active |
| Peak RPS | 3,600 API requests per second, plus 8,000 image requests per second |
| Data | 160 GB primary database, 13.6 TB of photos, 5.76 GB of timelines in Redis |
| Latency target | feed p50 80 ms, p95 300 ms, p99 800 ms |
| Monthly cost | about $46,000 (illustrative) before the CDN, about $24,000 (illustrative) after |

> **Related tracks:** [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them) covers the theory behind tonight. [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless) covers the general pattern. [Timeline storage in Redis](#sd-case-news-feed/h-deep-dive-3-timeline-storage-in-redis-and-rebuilding-it) covers the cache Sangam just built.

## Words you need

| Word | Simple meaning |
|---|---|
| Primary | The main database. All writes go here. |
| Replica | A copy of the database. It is used for reading. |
| Replication lag | How far a replica is behind the primary |
| WAL | The database's log of every change |
| LSN | A position number in the WAL |
| Read-your-writes | You always see the changes you just made |
| Cache | A fast, temporary copy of data |
| Fan-out on write | Copying a new post into each follower's list at posting time |
| Timeline | A user's ready-made list of feed posts |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| CDN | Servers near users that keep copies of files |
| Egress | Data sent out from your systems, which you pay for |
| IOPS | Disk reads and writes per second |
| Cache hit ratio | How often the data is found in memory or cache |
| Eject | Remove a server from use for a while |

## Previously on Sangam

Start with a short reminder of the slow feed.

Aalo nearly broke Sangam.

- A feed query read every post. It filled the four-core database at 20 requests per second.
- An emergency index was built without `CONCURRENTLY`. It stopped the whole site for 44 seconds.
- The team then fixed it properly. They built indexes concurrently with a lock timeout and used keyset cursors. They moved pushes to Sidekiq (background jobs), and sent photos straight from object storage.

Then Sunita announced big news. **Utsav Bangla**, a festival network of 38 colleges across West Bengal, Odisha and Assam, had chosen Sangam as its official app. They expected 150,000 signups in two weeks.

In the five months since, the team has added:

- two read replicas;
- PgBouncer (a tool that shares database connections) in transaction mode;
- ten days before the festival, a **Redis timeline cache with fan-out on write**.

Vikram has been humming again.

## 1 · The scene and the scale numbers

A festival is about to open in a college hall. Note how much Sangam has grown.

**Wednesday, February, 19:30. Two places at once.**

In a college hall in South Kolkata, 1,800 students are on their feet. The Utsav Bangla opening night has just started. Sunita is on stage with a microphone and her phone.

"Post your first fest photo with #UtsavBangla," she tells the crowd. "The best one goes on the big screen at midnight." Behind her, a Sangam feed scrolls on the screen.

Eight kilometres away, in a rented office in Sector V, Sangam's nine engineers have built a war room out of beanbags. A borrowed TV shows two Grafana boards. Kiran has brought Duckworth and a full flask.

Kavita has a new napkin folder, because the old one is full. Rohan is on his second Why Book. Vikram, at the back, is humming.

The whiteboard still says *"Days since last fan-out incident"*. Kiran has set it to 0 again, because the new fan-out job had a small retry bug last week. When Rohan asks, she says, "Hoping is not the same as monitoring."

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

**The business goal.** Utsav Bangla runs for six weeks across 38 campuses. Tonight is the opening. The organisers are watching to see if Sangam can handle it. Sunita has promised them "it just works". Vikram has promised Sunita nothing. That is his way of being honest.

**The traffic jump.** A normal Wednesday evening peaks at about 900 RPS and 12 posts per second. Tonight, one announcement on stage will make 1,800 people in one room, and their friends watching the live stream, all post at the same moment.

## 2 · The architecture before it breaks

Follow what happens when someone creates a post, then reads it.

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

1. The app sends `POST /posts`. `adda` adds the row on the primary through PgBouncer and commits (saves it).
2. `adda` writes the post data (1.4 KB) to Redis as `post:{post_id}`, so feeds can fill in the details. It also queues a Sidekiq `FanoutJob`.
3. `FanoutJob` reads the author's follower list from a replica. For each follower it runs `ZADD tl:{follower_id}` (add the post to their list). With 180 followers, that is 180 ZADDs per post. p99 job time (99 in 100 are faster) is 1.8 s.
4. The app returns `201` (created) and opens the author's profile grid.

**The read path:**

1. **Home feed** (`GET /feed`): `ZREVRANGEBYSCORE tl:{user_id}` gets the next 20 post IDs. Then the post details come from `post:{id}` in Redis. A user who was inactive for 30 days has no timeline. It is rebuilt from SQL with the indexed keyset query from Chapter 1.
2. **Profile grid and post detail** (`GET /users/:id/posts`, `GET /posts/:id`): SQL, on a replica.

The replica router is a small library that picks a database for each read. Its setup is one line. That line was the most effective speed-up of the winter: a month ago it cut primary CPU by 55%.

```ruby
# config/initializers/replica_router.rb
ReplicaRouter.configure do |c|
  c.replicas  = [ENV["PG_REPLICA_1_URL"], ENV["PG_REPLICA_2_URL"]]
  c.strategy  = :round_robin
  c.route     = ->(req) { req.get? ? :replica : :primary }   # every GET goes to a replica
end
```

Every `GET` (read request) goes to a replica. This includes the one an author makes two seconds after creating a post. Replication is asynchronous (the primary does not wait for the copies).

The primary saves, replies, and sends its write-ahead log (WAL) to the replicas. They apply it when they can. In testing, "when they can" had always been under 200 ms.

```text
  WAL position (bytes) -->
  primary    |==========================|  commit
  replica-2  |=======================|     a bit behind
  replica-1  |===============|             far behind
  your post                       ^
  a read on replica-1 cannot see it yet
```

> **War story:** A public talk described Twitter's 2013 timeline service. It worked the same way at a much bigger scale. It used fan-out on write into a Redis cluster. Each home timeline held at most 800 entries. Only users active in about the last 30 days had a timeline in memory. Sangam copied the design, with a limit of 500 and the same 30-day rule.

## 3 · The mistake and the war room

Posting jumps and something odd happens to authors. Look at where each read is sent.

### The mistake

All `GET` requests went to replicas. There was no rule for read-your-writes. An author opening their own profile seconds after posting could reach any replica, however far behind it was.

**Why it seemed reasonable.** It was a one-line change that cut primary CPU by 55%. For a month, replica lag had been under 200 ms in every test and every dashboard. Nobody had seen old data, so nobody had planned for it.

**Why it broke tonight.**

- Three weeks earlier, during a cost-cutting sprint, replica-1 was made smaller: 8 vCPU, 32 GB and 3,000 provisioned IOPS (paid-for disk speed). The ticket said "replicas are read-only, they don't need the big box". On a normal evening that was true.
- A PostgreSQL replica replays (applies) the primary's writes with only one process. For each log record it must read the page it changes.
- With 32 GB of memory, the replica found only 81% of pages in cache. The primary found 99.2%. So replay kept waiting for slow disk reads, and the 3,000 IOPS ran out.
- At the festival's write rate, `replay_lag` rose to 11.8 seconds, with a peak of 14.

**Who.** Vikram made the routing change. The smaller size came from a finance ticket that two people approved. No one is blamed. The router did not know how fresh each replica was. Nothing connected "replica size" to "what users see after they post".

### Live incident timeline

| Time | Event |
|---|---|
| 19:30:00 | The festival opens. Sunita asks 1,800 students on stage to post #UtsavBangla. |
| 19:41:20 | Posts per second rise from 12 to 45. Likes are 420 per second. |
| 19:44:00 | First support ticket: "My post disappeared." |
| 19:47:30 | replica-1 `replay_lag` goes above 5 s. There is no alert for it. |
| 19:52:10 | **Alert:** `duplicate_post_ratio > 2%`. The growth team built this product measure. It fires before any server alert. |
| 19:58:00 | #SangamAteMyPost trends on another network. |
| 20:03:30 | Kiran opens the incident. replica-1 `replay_lag` is 9.6 s. |
| 20:09:00 | False clue: "the new Redis cache is losing posts" (Rohan). |
| 20:14:45 | **The CEO steps in** from backstage: "The vice-chancellor just asked me on stage why his post vanished. I said 'magic'. Fix it before the dance competition." |
| 20:18:00 | Kavita finds the link: a re-post within 30 s matches the replica that served the author's profile page. |
| 20:21:00 | Phase A: users who just wrote now read profile and post pages from the primary. |
| 20:26:00 | Rohan: "So the post didn't disappear, it was just… in Kolkata traffic." Kiran: "11.8 seconds. Faster than a Howrah bridge crossing." |
| 20:31:00 | For the 40 minutes from 19:41 to 20:21, 6.9% of posts are duplicates. The five-minute rate is falling. |
| 20:40:00 | replica-1 is removed from the read group. Its lag no longer matters. |
| 20:55:00 | The five-minute duplicate rate is 0.3%. |
| 21:10:00 | A cleanup job merges about 7,450 duplicate posts. It keeps the first one and moves likes to it. |

### The war room

```plaintext
#inc-utsav-opening (created 20:03 by kiran)

[PagerDuty] TRIGGERED  #41  sangam-product-health
  duplicate_post_ratio > 2% (5m)      current: 4.8%
  definition: same author, same caption hash, within 60 s
  since: 19:52:10                     assigned: kiran

kiran             20:03  I'm IC (incident lead). A product measure fired before any server alert.
                         Error rate 0.1%, feed p99 410 ms. Nothing is "down". People are posting twice.
sunita            20:04  Support has 140 tickets saying "my post disappeared". Ma says hers came back
                         after she posted it again, so now she has two. She is not pleased.
rohan             20:05  if the post is missing and then shows up, it's the new timeline cache, right?
                         we released it 10 days ago. maybe evictions under load?
kiran             20:06  Possible. Check it with numbers, not feelings. Redis INFO, evicted_keys.
kavita            20:06  Also: where are people NOT seeing it? Their own profile, or their followers' feed?
                         Those use different code.
kiran             20:07  pg_stat_replication: replica-1 replay_lag 9.6s. replica-2 3.1s.
                         Anyone know why replica-1 is so far behind?
vikram            20:08  ...it was made smaller in the cost sprint. 8 cores, 32 GB, 3k IOPS.
rohan             20:09  Redis: evicted_keys:0. ZSCORE on followers' timelines: the post IS there.
                         so followers can see it. it's the author who can't.
kavita            20:10  The author's profile grid is SQL. On a replica. Each in turn.
sunita            20:14  The vice-chancellor just asked me ON STAGE why his post vanished. I said "magic".
                         Fix it before the dance competition. That's 30 minutes.
kiran             20:15  OK. Kavita, can you prove the replica link with request logs?
kavita            20:18  I matched duplicates to access logs. For each pair, the profile GET between post 1
                         and post 2: 96% hit replica-1, 4% replica-2, 0% primary.
vikram            20:19  Fastest fix: send a writer's reads to the primary for 30s after they write.
                         Cookie, 10 lines. The primary has spare power.
kiran             20:19  Do it. Put it behind a flag. I'll watch primary CPU.
vikram            20:21  Deployed. sg_wrote_at cookie is live.
rohan             20:26  so the post didn't disappear, it was just... in Kolkata traffic
kiran             20:26  11.8 seconds. Faster than a Howrah bridge crossing.
kiran             20:40  Removing replica-1 from the group. replica-2 takes all reads. CPU 71%, steady.
sunita            20:41  The big screen just showed the vice-chancellor's post. Once. I could cry.
kiran             20:55  5-min duplicate rate 0.3%. Harm stopped. Dedupe job at 21:00, Kavita reviewing.
```

Vikram stopped humming at 20:08, when he remembered the resize ticket. He started again at 20:41, a little off tune.

## 4 · Live debugging

The team starts from a product signal, not a server graph. Then they rule suspects in or out.

### Step 1 · The product metric

The first warning did not come from a server. Months ago, the growth team built a duplicate detector to catch spam bots. It caught a different problem.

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

For the whole time from 19:41 to 20:21, the ratio is 6.9%. The normal level, from people who really do post the same thing twice, is 0.2%.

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

Read the three lag columns from left to right.

- `write_lag` and `flush_lag` are tiny. The log *arrives* at replica-1 within 20 to 30 ms.
- `replay_lag` is 11.8 seconds. The log has arrived but is not yet applied.
- So a query on replica-1 sees the database as it was 11.8 seconds ago.
- In bytes, `pg_wal_lsn_diff` says replica-1 is 165 MB behind.

So the network is fine and the primary is fine. The replica cannot *apply* changes fast enough.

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

The startup process is PostgreSQL's only replay worker on a replica. In 46 of 50 samples it was waiting on `DataFileRead`. It needs a page that is not in memory, asks the disk, and waits.

The disk is at its limit of 3,000 IOPS. CPU is only 22%, so the replica is not busy calculating. It is busy waiting.

On the primary, the same pages sit in a 128 GB cache, and 99.2% are found there. On replica-1, with 32 GB, almost one page in five must come from a slow, limited disk. The festival's writes reached 14 MB/s of log.

Replay on replica-1 fell behind and stayed behind. The lag moved between about 9 and 14 seconds as the write rate went up and down.

### Step 4 · Joining duplicates to the reads that caused them

If replica lag causes the duplicates, then the profile read *between* the two posts should have used a slow replica. Kavita matched the duplicate pairs to the access logs:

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

Not one duplicate came after a read from the primary. 96% came after a read from replica-1, the one 11.8 seconds behind. The other 4%, on replica-2, were users who posted and checked within about 3 seconds. That is inside replica-2's own lag.

> **Wait, why this?** *"Why not just make replication synchronous? Then the replicas can never be behind."* — Rohan
>
> **Reasoning and trade-offs:**
> - **What it would mean.** PostgreSQL can wait for a replica before it confirms a save. To let reads on the replica see the data, it must wait until the replica has *applied* it (`remote_apply`), not just received it.
> - **Tonight, that would be a disaster.** Replica-1 was 11.8 s behind. With `remote_apply`, every post, like and comment would wait for replica-1. Each write would take seconds. The whole site would be as slow as its weakest disk.
> - **They depend on each other.** If a synchronous replica dies or stops, the primary's saves stop too. You can set a fallback, but then old data comes back.
> - **It fixes too much.** Only the author's own reads need fresh data. A stranger who sees a post 10 seconds late loses nothing.
> - **When synchronous is right:** when no read may ever be old and you cannot lose a saved change, such as moving money between accounts. The ledger in Season 5 accepts this delay on purpose.

### Step 5 · Checking the timeline cache

Rohan suspected the newest part. That is usually a good place to look, and he checked it properly.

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

The results:

- zero evictions (nothing removed to free space);
- memory at half of `maxmemory`;
- the post was in followers' timelines with the right score;
- fan-out p99 was under 2 seconds.

Followers could see the post within about 2 seconds. Only the author could not.

### Red herring: the new timeline cache

The cache looked guilty. It was released ten days earlier, never tested at festival size, and it decides "where posts appear". Rohan said so in the channel at 20:05.

The evidence showed it was not the cause:

- Followers **did** see the post. `ZSCORE` found it in their timelines.
- Redis removed **nothing**. Memory was at half its limit.
- The "missing" page was the author's own **profile grid**. It does not use Redis at all. It is SQL, on a replica.

Kavita's question at 20:06 changed everything: "Where are people *not* seeing it?" The answer pointed away from the newest part and at the oldest assumption.

### Red herring: photo uploads and the CDN

For ten minutes, Vikram wondered if slow photo uploads made the app try again. Two facts showed this was wrong. Sangam has no CDN yet, so no CDN copy could be old. And **text-only posts were duplicated at the same rate** as photo posts (6.8% against 7.0%). Uploading was not involved.

### The root cause

This table shows which read made each author think the post had gone (duplicate posts in the 40 minutes):

| Path of the "missing" read | Share of duplicates |
|---|---|
| Profile grid on replica-1 (11.8 s lag) | 81% |
| Post-detail on replica-1 | 15% |
| Either page on replica-2 (3.4 s lag) | 4% |
| Primary | 0% |

**The chain of events:**

1. Festival posting raises the log to 14 MB/s.
2. The smaller replica-1 cannot replay fast enough, with 3,000 IOPS and an 81% cache hit ratio.
3. `replay_lag` reaches 11.8 s.
4. The router sends every `GET` to the replicas in turn, including an author's own profile.
5. Half of authors reach replica-1 and do not see their post.
6. They post again.

Nothing failed. Every part did what it was told.

## 5 · The two-phase fix

Phase A is a quick guard. Phase B proves a copy is fresh enough before reading from it.

> [!IMPORTANT]
> Replicas are always a little behind. For each read, decide if that matters.

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 20:21 | Cookie `sg_wrote_at`: for 30 s after any write, send that user's reads to the primary | About 50 RPS more on the primary. It is a guess based on time, not a guarantee. |
| 20:40 | Remove replica-1 from the read group | replica-2 takes all replica reads at 71% CPU. There is no spare replica. |
| 20:48 | Quick app fix, switched on from the server: turn off the "Post" button until the server replies, and show a temporary tile on the profile | Older app versions still allow double taps. |
| 21:10 | A dedupe (remove duplicates) job merges about 7,450 duplicates. It keeps the first and moves likes and comments to it. | A few comments end up on the "wrong" copy. They are moved by hand the next morning. |

The 20:21 quick fix. These ten lines saved the dance competition:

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

1. An author always sees their own writes, on every page, however late a replica is.
2. Strangers may see slightly old data. That is what replicas are for.
3. Freshness is proven, not guessed.
4. A retried "create" never creates two copies.
5. The same image is never fetched twice from the origin (the main storage).
6. A replica that cannot keep up is removed automatically.

**1. Read-your-writes with LSN tokens.** Every write in PostgreSQL has a position in the write-ahead log. This is its LSN.

- After a write is saved, `adda` asks the primary for its current log position with `pg_current_wal_lsn()`. This is at or after the save.
- `adda` stores it in a signed session token, `sg_lsn`, valid for 60 seconds.
- A poller (a small repeating check) reads each replica's `pg_last_wal_replay_lsn()` every 100 ms.
- For a read, the router picks any healthy replica that has reached the token's position.
- If no replica has reached it, the read goes to the primary.
- Replicas more than 5 s behind are removed automatically.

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

> **Wait, why this?** *"Why LSN tokens instead of the 30-second cookie? The cookie worked tonight."* — Vikram
>
> **Reasoning and trade-offs:**
> - **A time limit guesses; an LSN proves.** The cookie assumes every replica catches up within 30 s. Tonight's worst lag was 14 s, so 30 s was enough by luck. A replica warming up after a restart can be a minute behind, and the cookie would send the author to it.
> - **It wastes power on good days.** With replicas 50 ms behind, the cookie still keeps every writer on the primary for 30 s. The token keeps them there only until any replica passes their write, usually within one 100 ms check.
> - **Clock differences do not matter.** The cookie compares clock times. LSNs are positions in one log, so they cannot disagree.
> - **The cost:** a signed token, a poller, code to compare LSNs and one extra query after each write.
> - **When the time limit is right:** when you cannot read LSNs, for example behind some managed proxies or databases that do not show replay positions. Then choose a time well above your worst lag, and alert when lag gets close to it.

**2. Idempotent posting.** Read-your-writes fixes tonight's cause. Idempotency fixes the whole type of problem. The app creates a `client_post_id` (a UUID, a unique random ID) when the user opens the post screen. It sends the same ID with every try. The unique index is built the Chapter 1 way.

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

**3. A CDN for images.** Image addresses now come from the content: `/i/{sha256}/{rendition}.jpg`. (`sha256` is a fingerprint of the file.) They are served with `Cache-Control: public, max-age=31536000, immutable`, which means "keep this copy, it never changes".

- A new photo has a new fingerprint, so nothing ever needs to be cleared.
- The CDN sits in front of object storage.
- Feed JSON is *not* cached on the CDN, because it is personal.
- The expected hit ratio is 96%. This cuts origin egress from 4.8 Gbit/s to about 0.19 Gbit/s.

**4. A stronger timeline cache.** Each fan-out write is one atomic pipeline (all steps run together): add, cut to 500, renew the expiry time.

```plaintext
MULTI
ZADD tl:{30051} 1739978561114 4419920        # score = ms timestamp, member = post ID
ZREMRANGEBYRANK tl:{30051} 0 -501            # keep the newest 500
EXPIRE tl:{30051} 2592000                     # 30 days; inactive users drop out
EXEC
```

The score is the time in milliseconds and the member is the post ID. Redis scores can hold whole numbers exactly only up to 2^53. Today's post IDs are small.

But Sangam will soon move to 64-bit IDs that contain time and shard (database part), and those do not fit in a score. As the member, the ID is stored as exact text. A missing timeline (an inactive user who returns) is rebuilt from SQL when needed.

**5. The replica size rule.** It is written in the infrastructure README in capitals: **a replica is not a discount primary.** Replicas get the same memory and IOPS as the primary, because they apply the same writes to the same pages.

A lag alert calls someone at 2 s, and the router removes a replica at 5 s.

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

This is how a post and the author's next read now work:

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

**Practice test results.** Two weeks later, Kiran added 15 s of delay to replica-1's copy stream with `tc` (a network tool). She ran realistic traffic at **3,600 RPS**.

- **50,000** scripted "post, then read" rounds: "see my own post" was **100% correct**.
- The primary served **7.2%** of reads, close to the expected 7%.
- A script retried 10% of post requests after a fake timeout. It made **zero** duplicate posts.
- Replica-1, now the same size as the primary, had a cache hit ratio of 99.1%. Without the added delay, its `replay_lag` p99 was 180 ms.

## 6 · Wait, why this? Rapid-fire questions

These questions test the design choices, such as when to remove a slow replica.

### Q1. Why add idempotency keys on posts when read-your-writes already fixes the disappearing?

*Asked by Kavita, to the room.*

**Reasoning and trade-offs:** Read-your-writes fixes the cause we saw: the author could not see the post, so they posted again. But networks also cause copies. A phone on crowded festival Wi-Fi sends a post, the reply is lost, and the app tries again.

That makes two posts, even with perfect replicas. Users tap twice. Load balancers retry.

Read-your-writes fixes one cause. An idempotency key fixes all of them, because a repeat carries the same key and the database refuses the second copy. The cost is a unique index (built concurrently), an app change, and an endpoint that returns 200 with the first post on a repeat.

Skip it only for actions that are safe to repeat anyway, such as "set my display name to X".

### Q2. Why not put the feed JSON behind the CDN too? It's 2,100 requests per second.

*Asked by Sunita.*

**Reasoning and trade-offs:** A feed is personal. No two users share one. So the CDN would almost never find a match, and you would pay for a layer that only adds delay.

Worse, a mistake in the cache key, such as forgetting the user, could show one person's feed to another. That is a privacy incident.

Cache what is public and the same for everyone. Images are both, and they never change, so they can be cached for a year. A CDN does help for public items that many people read at once, such as a celebrity's post, with a short TTL (time to keep). Remember this for later in the season.

### Q3. Why fan out on write at all, instead of the indexed SQL feed from Chapter 1?

*Asked by Rohan.*

**Reasoning and trade-offs:** Fan-out on write does the work once per post, when it is written. Then reads are a cheap lookup.

- Tonight: 45 posts per second × 180 followers = 8,100 small Redis writes per second.
- The other way: 2,100 feed reads per second, each joining about 180 followed accounts in SQL.

By request count, reads are 5.2 times more than writes. By cost, the gap is much bigger. So moving work to writing is a good deal.

The problem: write cost grows with the author's follower count. For an author with millions of followers, one post means millions of writes. Fan-out on read (collect posts when the feed is opened) is better for very large followings, and for feeds that are rarely read.

### Q4. Why eject lagging replicas automatically instead of alerting and letting a human decide?

*Asked by Kiran.*

**Reasoning and trade-offs:** A replica 14 seconds behind looks healthy but gives wrong answers. Its health check passes, its CPU looks fine, and every answer is quietly out of date. A person was called at 20:03 and removed it at 20:40. The router can do it in 100 ms.

- The cost: removing one replica puts its load on the others. So you need N+1 capacity (one more than you need). Tonight replica-2 ran alone at 71% CPU, which was too close.
- Removal can also switch on and off again and again if lag stays near the limit. So use two limits (called hysteresis): remove at 5 s, add back after 30 s below 1 s.

A slow replica is still fine for analytics and reports, where minutes of delay do not matter. Never use it for pages users see.

## 7 · The cliffhanger

The festival ends with a great night. The next risk is already there.

**Six weeks later. The last night of Utsav Bangla. 23:50.**

The festival ended with a dance competition that ran past midnight. Sangam had its best night ever: 4,100 RPS at the peak, zero duplicate posts, feed p99 380 ms. The organisers have signed for next year. Sunita bought the team biryani. She showed the vice-chancellor's single post, which did not disappear, on the office TV.

Rohan is the last one in the office. He cannot sleep, so he reads the Sidekiq dashboard.

```plaintext
fanout · largest job last 24h
  author_followers   48,212
  job_duration       9.4 s   (p99 queue wait 38 s at 21:00)
sidekiq · fanout concurrency  autoscale ON (since Tuesday)  max pods: unlimited
db pool · fanout-worker shares pool "adda/sangam" with web
```

A dance group with 48,212 followers took 9.4 seconds to fan out one post. The fan-out workers now grow in number automatically when the queue grows. Rohan released this himself on Tuesday, after a backlog in the semi-finals. There is no maximum. And the workers share one PgBouncer connection pool with the website.

In the Why Book he writes: *"Why does fan-out cost grow with the author and not with the reader?"* Then he writes the answer, because he knows it now: *"Because one post touches every follower."*

The next morning, Sunita calls everyone to the beanbags.

> **Sunita:** "We've signed our first **Sitara** (star). She's a stand-up comedian with **five million followers** on other platforms. She's never posted on Sangam. Growth wants to **suggest her to every new signup**: a new job, `onboarding-importer`, follows her for you with one tap. She says her fans will follow her anywhere. Let's make it one tap."

Kavita takes a napkin and writes two numbers: **48,212** and **5,000,000**. She draws a line between them and writes **×104**.

Without a word, Kiran changes the whiteboard: *"Days since last fan-out incident: 0. Days until next one: ?"*

**→ Next: [Chapter 3 · Five Million Doorbells](#sc-s3-c3)**

## The maths, step by step

This section works out traffic, cache size, replication lag and cost.

Money figures belong to the story and are illustrative.

**1. The request mix.**

- Reads: feed 2,100 + post detail and profile 720 + notification reads 200 = **3,020**.
- Writes: likes 420 + comments 90 + posts 45 + follows 25 = **580**.
- Total 3,020 + 580 = **3,600 RPS**. Read:write = 3,020 ÷ 580 = **5.2 : 1**.

**2. Image bandwidth without a CDN.**

- 8,000 requests per second × 75 KB = 600,000 KB/s = **600 MB/s**.
- 600 MB/s × 8 = **4,800 Mbit/s = 4.8 Gbit/s**. All of it comes from object storage, and you pay for all of it as egress.

**3. With a CDN at a 96% hit ratio.**

- The origin serves only 4% of requests: 0.04 × 600 MB/s = **24 MB/s**.
- 24 × 8 = 192 Mbit/s = **0.19 Gbit/s**. Origin traffic is 25 times smaller.
- At 90%: 0.10 × 600 = 60 MB/s = 0.48 Gbit/s. That is 2.5 times the 96% figure. So each percentage point near the top matters a lot.

**4. Fan-out on write.**

- 45 posts per second × 180 followers = **8,100 ZADD per second**.
- In the 40 minutes, 8,100 × 2,400 = 19.4M timeline writes.
- Each ZADD on a 500-entry set is very cheap (O(log N), about 9 comparisons). This is easy for Redis.

**5. Timeline cache size.**

- 180,000 users × 500 entries × 64 bytes (the ID, the score and some extra per entry) = 5,760,000,000 bytes = **5.76 GB**.
- The Redis server has 13 GB, with `maxmemory` of 12 GB. So it is about 48% full. This matches `used_memory` of 6.02 GB (the extra is post data and overhead).
- Caching all 210,000 registered users at 800 entries: 210,000 × 800 × 64 = **10.75 GB**. That is nearly double, mostly for people who never open the app.

**6. Replication lag in seconds and bytes.**

- replica-1 is 165 MB behind. When healthy, replay keeps up with 14 MB/s of log.
- Time to apply 165 MB at 14 MB/s: 165 ÷ 14 = **11.8 s**. This matches `replay_lag`.
- Now say writes continue at 14 MB/s but replay does only 12 MB/s. The gap grows by 2 MB/s and **never closes**.
- 60 s later it is 285 MB, about 20 s at 14 MB/s.

**7. The duplicates.**

- Posting at 45 per second for 40 minutes: 45 × 2,400 s = **108,000 posts**.
- 6.9% were duplicates: 0.069 × 108,000 = 7,452, **about 7,450**.
- By path:
  - 81% (about 6,035) from profile reads on replica-1;
  - 15% (about 1,118) from post pages on replica-1;
  - 4% (298) from replica-2.
- Replica-1's 96% is about 7,152. This matches the log check (7,152 + 298 = 7,450).

**8. The cost of read-your-writes.**

- Reads that can go to replicas: post pages and profiles, 720 RPS.
- About 7% come from users who wrote in the last 60 s: 0.07 × 720 = **50 RPS extra** on the primary. The practice test measured 7.2%.
- With the LSN token, most of these leave the primary within one 100 ms check. So on healthy days the real extra load is far below 50 RPS. The 30 s cookie would keep them there for the full 30 s.

**9. Costs (illustrative).**

- Before: about $46,000 a month (illustrative). Image egress was about $31,000 (illustrative) of this. That leaves about $15,000 (illustrative) for compute, databases and Redis.
- After: origin egress is 25 times smaller, about $1,300 (illustrative). CDN delivery costs about $7,700 (illustrative).
- New total: 15,000 + 1,300 + 7,700 = **about $24,000 a month (illustrative)**, even after making replica-1 big again.

## What the story left out: a repair job you can trust

The story shows Sangam's duplicate clean-up, and then moves on. It doesn't teach how to make such a job safe. A **repair job** is code you run once, or a few times, to fix data that a fault has damaged.

Think of moving house. You write a list of the boxes before the van leaves, so you can check that each one arrived and send a wrong one back.

A repair job is risky. It changes many real rows, it's written in a hurry, and often nobody has tested it on data like this. A safe one works like this:

1. **Stop new damage first.** Otherwise the list of bad rows keeps growing while you work.
2. **Freeze the list.** Save the bad rows in their own table. Read a sample with a second person before you change anything.
3. **Work in small batches.** Short transactions hold locks (they make other writers wait) for less time. You can also stop between batches.
4. **Record the old value.** Write down what each row was, so you can put it back.
5. **Make a rerun harmless.** If the job dies halfway, you start it again and it skips the finished rows.
6. **Count and check.** Compare the number of changed rows with your list. Then look at a few users by hand.

This PostgreSQL sketch moves likes from duplicate posts in batches, and remembers every move. Shape only: it assumes `likes` has an `id`, and that the frozen list is `repair_dups(dup_id, keep_id)`.

```sql
CREATE TABLE repair_moved_likes (like_id bigint PRIMARY KEY, old_post_id bigint, new_post_id bigint);

-- run again and again until it reports UPDATE 0
WITH batch AS (
  SELECT l.id, d.dup_id, d.keep_id
  FROM likes l JOIN repair_dups d ON l.post_id = d.dup_id
  ORDER BY l.id LIMIT 1000
  FOR UPDATE OF l
), saved AS (
  INSERT INTO repair_moved_likes SELECT id, dup_id, keep_id FROM batch
)
UPDATE likes l SET post_id = b.keep_id FROM batch b WHERE l.id = b.id;
```

A moved like no longer points at a duplicate, so a rerun doesn't pick it again. The saved table also gives you the way back. If your table allows only one like for each person and post, handle the person who liked both copies first.

Also think about the copies of the data. Cached counts, timelines and search results may still show the old rows, so your list must tell you what to refresh.

**When to use it:** whenever a fix changes more rows than you can check by eye. For two or three rows, a reviewed transaction with a saved copy of the old values is enough.

**The mistake people make:** they test the job only for success. Also test it stopped halfway, started twice, and run while users are still writing.

## In plain English

The same idea is told with a newspaper office and two printing shops.

Think of a newspaper with one head office (the primary) and two printing shops across town (the replicas). Every story is prepared at head office, then sent to the shops to be printed for local readers.

You send a letter to the newspaper. Then you walk to the nearest shop to see it in print, and it is not there yet. The shop is still printing the last edition.

So you go back and send it again. Tomorrow there are two copies of your letter.

The LSN token is a receipt with the edition number that has your letter. The shop checks the receipt: "We are on edition 341. Your letter is in 342. Please read it at head office." Strangers who do not care about your letter can happily read the shop copy, a few minutes old.

Where this comparison fails: printing shops and replicas both work strictly in order, only at different speeds. A replica is never *wrong* about the past, only late about the present. And unlike a newspaper, you can measure exactly how late each one is, to the byte.

## Edge cases and exceptions

These cases show where reading your own writes can still be tricky.

- **The token only covers your own writes.** If you comment and your friend replies, the reply is not in your token. You might not see it for a second. That is fine for social reading. It is not fine for a chat, which needs cause-and-effect order across users.
- **A different device.** You post from your phone and check on your laptop. The laptop has no token. If this matters, link the token to the account (a short-lived Redis key per user).
- **The primary still gets the overflow.** If every replica is late, all reads with tokens go to the primary at once. The primary needs spare power for that, or a circuit breaker (a safety cut-off).
- **Create each idempotency key once per action.** If the app makes a new UUID on every retry, the key is useless. Make it when the post screen opens and keep it until the server answers.
- **Images named by content cannot be edited.** A cropped photo gets a new name and a new address. To delete a photo you delete the original file. CDN copies can stay until they expire unless you clear them. This matters when content must be removed.
- **Removing replicas needs spare capacity.** With two replicas and one removed, the other carries everything. Plan for losing one.
- **Use two limits for removal.** With only one limit, a replica near 5 s keeps leaving and rejoining the group.
- **Fan-out cost per author still has no limit.** Nothing here limits how many timelines one post writes. That is the next chapter.

## How to use this in an interview

Use this section to practise explaining replica lag in an interview.

"I posted and it's gone" is a classic replication lag question. An interviewer often brings it up just after you proudly add read replicas.

**Things to say:**

1. "By default, replicas are asynchronous, so any read on a replica can be old. I need to decide which reads must see the user's own writes."
2. "For read-your-writes, I would return the write's log position. Reads go only to replicas that have passed it, or else to the primary. Time limits are a weaker backup."
3. "Every create request gets an idempotency key, made once per user action, with a unique rule in the database."
4. "I would alert on replica `replay_lag`, not just on replica health. I would remove slow ones automatically and keep spare capacity."
5. "Images go behind a CDN with addresses based on content, which never change. Personal JSON does not."

| Red flag | Strong answer |
|---|---|
| "Replicas are just read scaling; add more" | "Replicas give more capacity but older data. For each read, I will decide if it needs read-your-writes" |
| "Make replication synchronous" as the default fix | "Then every save waits for the slowest replica. I would route reads using the LSN instead" |
| No idempotency on create | The client makes a key, the database has a unique index, and a repeat returns 200 with the first item |

**Bar-raiser follow-up:** *"Your users are now in two regions. A user's posts are written in their home region. They travel and open the app in the other region. How do you keep read-your-writes?"*

**Answer:** The LSN idea becomes a **watermark** (a "done up to here" mark). Each region tracks how far it has applied the other region's copy stream. The user's token holds the position of their last write in the home region's log. The serving region compares the two.

- If it has caught up, it answers locally.
- If not, it gets the user's recent writes from the home region, or waits a short time.

The same idea tells you when it is safe to notify someone in another region about a new post. Also say that lag between regions is from hundreds of milliseconds to seconds. So the backup path is used much more often than inside one region, and must be big enough.

## Mini-challenges

Try these problems to check you understand lag and duplicates.

> **Mini-challenge:** Replica-1 is 165 MB of log behind the primary. When healthy, it replays 14 MB/s. If all writes stopped now, how long until it catches up? Now say writes continue at 14 MB/s, but replica-1 is short of IOPS and replays only 12 MB/s. What happens to the lag over the next five minutes?

<details><summary>Answer</summary>

With no new writes, replay only has to clear the backlog: 165 MB ÷ 14 MB/s = **11.8 seconds**. This is exactly the `replay_lag` the primary reported.

With writes at 14 MB/s and replay at 12 MB/s, the backlog grows by 14 − 12 = 2 MB every second. It **never catches up**. In five minutes (300 s) it grows by 600 MB, to 765 MB. That is about 765 ÷ 14 ≈ 55 seconds of lag, and still rising.

So "replay_lag is high but steady" and "replay_lag is rising" are very different alerts. The first is a slow replica. The second is a replica that must be removed or made bigger.

</details>

> **Mini-challenge:** Sangam serves 8,000 image requests per second at 75 KB each. Work out the origin bandwidth in Gbit/s with a CDN at a 96% hit ratio. Then work it out at 90%, and say how many times more origin traffic that is. Why do the last few per cent matter so much?

<details><summary>Answer</summary>

Total image traffic is 8,000 × 75 KB = 600 MB/s. At 96%, the origin serves the 4% not found: 0.04 × 600 = 24 MB/s, × 8 = **0.19 Gbit/s**.

At 90%, the origin serves 10%: 0.10 × 600 = 60 MB/s, × 8 = **0.48 Gbit/s**. That is 60 ÷ 24 = **2.5 times** more.

Origin load depends on the *miss* ratio, not the hit ratio. From 90% to 96% hits, misses fall from 10% to 4%, which is 2.5 times less. From 96% to 99%, they would fall another 4 times.

So a cache key mistake that lowers the hit ratio by a few points can multiply egress and cost.

</details>

> **Mini-challenge:** Sangam's timeline cache keeps 500 entries of about 64 bytes for each of the 180,000 users active in the last 30 days. How big is it? A product manager suggests caching every registered user (210,000) with 800 entries, "like Twitter does". How big would that be, and what would you argue against?

<details><summary>Answer</summary>

Today: 180,000 × 500 × 64 B = 5,760,000,000 B = **5.76 GB**, about half of the 12 GB `maxmemory`.

Suggested: 210,000 × 800 × 64 B = 10,752,000,000 B = **10.75 GB**. That is about 1.9 times more, and nearly all of Redis.

Argue against two points.

- The 30,000 extra users are inactive. Caching timelines that nobody reads is wasted money. This is why Twitter's design kept only users active in about 30 days. Rebuild the timeline when they return.
- 800 entries is a choice about how far back people scroll. Measure it. If 99% of visits stop before entry 300, then 500 is already plenty. The extra 300 per user cost about 3.5 GB for almost no reads.

</details>

## Check your understanding

1. **What are `write_lag`, `flush_lag` and `replay_lag` in `pg_stat_replication`, and which one tells you what a query on the replica can see?**

<details><summary>Answer</summary>

- `write_lag`: time until the replica has written recent log.
- `flush_lag`: time until it has saved it safely to disk.
- `replay_lag`: time until it has also applied it.

Queries can see only applied log. So `replay_lag` is the one that matters for old reads. On festival night, write and flush lag were 20 to 30 ms, but replay lag was 11.8 s. The log had arrived but was not applied.

</details>

2. **Which PostgreSQL functions does the LSN token use, and what does each return?**

<details><summary>Answer</summary>

- `pg_current_wal_lsn()`, on the primary after a write, returns the current log write position. This is at or after the save.
- `pg_last_wal_replay_lsn()`, on each replica, returns the last log position that the replica has applied.
- `pg_wal_lsn_diff(a, b)` gives the difference in bytes between two positions. This measures lag in bytes.

A replica is fresh enough for a user when its replayed LSN is at or past their token.

</details>

3. **What happens if an author posts, the LSN token is issued, and then every replica is more than 5 s behind?**

<details><summary>Answer</summary>

All replicas are removed, so the router sends that author's read to the primary, which is correct. But everyone else's reads also go there, with or without a token, because no replica is healthy. The primary must handle all reads until a replica catches up.

So the primary needs spare power, replicas need spare capacity, and a lag alert should call someone well before the removal limit.

</details>

4. **What happens if the app generates a new `client_post_id` each time it retries a post?**

<details><summary>Answer</summary>

The unique index never sees a repeat, because every try has a different key. So each retry creates a new post, and the key does nothing. Create the key once per user action, when the post screen opens.

Use it again for every retry of that post until the server confirms. Then a retry hits `ON CONFLICT DO NOTHING`, and the server returns the first post with a 200.

</details>

5. **For read-your-writes, would you choose an LSN token or a 30-second "recent writer" cookie? Why?**

<details><summary>Answer</summary>

The LSN token. It proves the replica has the write, instead of guessing a time.

- It is correct even when lag is over 30 s.
- It frees the user from the primary as soon as any replica catches up (usually within 100 ms).
- Clock differences cannot break it.

The cookie is a fair emergency fix. It is also right when your database or proxy does not show replay positions.

</details>

6. **For a replica serving user-facing reads, would you choose a smaller, cheaper machine than the primary? Why or why not?**

<details><summary>Answer</summary>

No. A replica applies every write the primary makes, to the same pages, with only one process. With less memory, its cache hit ratio falls (81% against 99.2% on festival night).

Then replay waits for the disk, and with fewer IOPS it cannot keep up. A cheaper replica is fine for analytics that can be minutes late. For pages users see, give it the primary's memory and IOPS.

</details>

7. **Quick calculation: 45 posts per second, 180 followers each on average. How many timeline writes per second, and how many in a 40-minute fest peak?**

<details><summary>Answer</summary>

45 × 180 = **8,100 ZADD per second**. In 40 minutes (2,400 s), 8,100 × 2,400 = **19.44 million** timeline writes. Each one is cheap (O(log N) on a 500-entry sorted set), so Redis handles it easily. The dangerous cost is per author: one post from an account with 48,212 followers is 48,212 writes.

</details>

8. **Quick calculation: 720 replica-eligible reads per second, 7% from users who wrote in the last 60 s. How much extra load does read-your-writes put on the primary with the 30 s cookie?**

<details><summary>Answer</summary>

0.07 × 720 = **about 50 RPS** extra on the primary, for as long as each user's 30 s lasts. The practice test measured 7.2% of reads on the primary. With LSN tokens, most of those reads go back to a replica within one 100 ms check.

So on a healthy day the extra load is far below 50 RPS.

</details>

## Key takeaways

- **Asynchronous replicas are always a little behind.** For each read, decide if that matters.
- **Prove that data is fresh; do not guess.** An LSN token sends a user's reads to a replica that has their write, or to the primary.
- **Make every "create" safe to repeat.** Read-your-writes fixes one cause of duplicates. A key made by the app fixes all of them.
- **A replica is not a discount primary.** It applies the same writes to the same pages and needs the same memory and IOPS.
- **Alert on `replay_lag` and remove slow replicas automatically,** with spare capacity and two limits.
- **Cache public files that never change close to users,** with addresses based on content. Never cache personal JSON there.
- **Ask where the problem is not.** "Who can't see it?" cleared the cache and found the replica.

## What next?

- **Next:** [Chapter 3 · Five Million Doorbells](#sc-s3-c3). The comedian posts from backstage on the night of her TV show. Fan-out to five million timelines uses up the database pool, and every feed stops with it.
- **Deep dive:**
  - [A user posts, refreshes, and it's gone: the interview answer](#sd-interview-tier2/h-q20-a-user-posts-something-refreshes-and-it-s-gone-explain-replication-lag-and-how-you-d-give-read-your-writes-consistency)
  - [CDNs and the edge](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer)
  - [Replication lag: three anomalies](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them)
  - [Timeline storage in Redis and rebuilding it](#sd-case-news-feed/h-deep-dive-3-timeline-storage-in-redis-and-rebuilding-it)
- **Challenge the team:**
  - Sangam's growth team found the problem before the server team did. Which product measure would catch your next consistency bug before a server alert?
  - The fan-out job now grows with no maximum and shares a connection pool with the website. Draw what happens when one author has 100 times more followers than anyone else.
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- PostgreSQL documentation, the cumulative statistics system (`pg_stat_replication`, `write_lag`, `flush_lag`, `replay_lag`): https://www.postgresql.org/docs/current/monitoring-stats.html
- PostgreSQL documentation, system administration functions (`pg_current_wal_lsn`, `pg_last_wal_replay_lsn`, `pg_wal_lsn_diff`): https://www.postgresql.org/docs/current/functions-admin.html
- PgBouncer configuration reference (pool modes and defaults): https://www.pgbouncer.org/config.html
- Redis documentation, ZADD (scores as doubles, exact integers up to 2^53): https://redis.io/docs/latest/commands/zadd/
- High Scalability, "The architecture Twitter uses to deal with 150M active users" (800-entry timelines, 30-day active users): https://highscalability.com/the-architecture-twitter-uses-to-deal-with-150m-active-users/
- PostgreSQL documentation, CREATE INDEX (`CONCURRENTLY` for the unique index): https://www.postgresql.org/docs/current/sql-createindex.html
- PostgreSQL documentation, WITH queries (data-changing statements inside `WITH`): https://www.postgresql.org/docs/current/queries-with.html
