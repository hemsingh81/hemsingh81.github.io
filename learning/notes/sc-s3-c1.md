---
title: Sangam · Ch 1 · The feed that read everything
track: The Scale Chronicles
date: 2026-12-15
summary: A photo contest drives Sangam's tiny social network to 40 requests per second, a feed query that scans every post melts the database, and a well-meant emergency index freezes the whole site for 44 seconds.
---

## In short

Sangam is a five-month-old photo-and-text social network run by four engineers in Kolkata. Its home feed is one SQL query that joins the people you follow to their posts and sorts by time. The query was fast when the `posts` table was small. Nobody re-checked it as the table grew eighteen-fold. On the night of the **Aalo** photo-walk contest, feed traffic doubled. Every feed request now scanned all 360,000 posts, and the four-core database ran out of CPU at about 20 requests per second. Then, under pressure, a junior developer added the missing index the ordinary way. A plain `CREATE INDEX` blocks writes, and on Sangam every like is a write to `posts`. Every app thread jammed for 44 seconds. The fix: index the access path, build indexes `CONCURRENTLY` with a lock timeout, switch to cursor pagination, and move slow push calls off the request path.

| Scale card | |
|---|---|
| Users | 4,200 registered, 1,600 daily active |
| Peak RPS | 40 API requests per second, plus 60 photo requests per second |
| Data | 2.1 GB database, about 91 GB of photos |
| Latency target | p95 under 500 ms (informal, unmet) |
| Monthly cost | about $340 (illustrative) |

**You'll learn:**

- how to read an `EXPLAIN (ANALYZE, BUFFERS)` plan and spot a feed query that does work proportional to the whole table;
- why a composite index on `(author_id, created_at)` turns a 310 ms query into a 4 ms one;
- how Little's law tells you an app is already out of threads before anything looks broken;
- why a plain `CREATE INDEX` can take a site down, and how `CONCURRENTLY` plus `lock_timeout` prevents it;
- why OFFSET pagination is wrong for infinite scroll, and how keyset cursors fix both cost and duplicates;
- how to decide which side effects leave the request path.

> **Related tracks:** [Composite column order](#db-indexing/h-composite-column-order-what-an-index-can-seek-on) explains why `(author_id, created_at)` and not the reverse. [CREATE INDEX CONCURRENTLY and how it fails](#db-schema-migrations/h-create-index-concurrently-and-how-it-fails) covers the safe build. [Pagination with cursors](#sd-case-news-feed/h-deep-dive-4-pagination-with-cursors) covers cursor design for feeds.

## Meet the cast

| Name | Role | Defining trait |
|---|---|---|
| **Kalyani Verma** | CEO and co-founder | Ex-newsroom product lead who thinks in headlines. Always asks *"What does the user see?"* Her mother, "Ma", is Sangam's most loyal user and fastest bug reporter. |
| **Ramesh Bose** | CTO and co-founder | Built the Rails monolith `adda` in eight weeks. Loves boring technology and owns his debts. *"Boring is a feature."* Hums Rabindrasangeet during deploys; the humming stops when something is wrong. |
| **Lalita Krishnan** | Staff Engineer, joined three weeks ago | Came from a large messaging company. Calm, numerate, draws everything on napkins and keeps them in a folder. *"Every feature is a fan-out problem wearing a hat."* |
| **Kishore Das** | Junior Developer, eight months out of college | Curious and brave. Keeps a notebook labelled **"The Why Book"** and asks the question everyone else skipped. |
| **Keerthi Shetty** | On-call SRE | Dry and unflappable; runs incidents by the book and drinks tea from a dented steel flask. *"Graphs before guesses."* Her rubber duck is called **Duckworth**, after the cricket rain rule. |
| **Gauravi Saxena** | Head of Trust and Safety (from Chapter 3) | Former policy lead. *"Safety is not a feature flag."* |
| **Sharan Ahuja** | Film star (Chapter 5) | Ninety million followers. Gracious and unpredictable. |

## 1 · The scene and the scale numbers

**Saturday, late August, 18:00. Salt Lake Sector V, Kolkata.**

Rain streaks the two windows of Sangam's office. The projector throws a Grafana board onto the wall beside a whiteboard that reads, in Ramesh's handwriting, **"DEBTS"**, with four lines under it. Keerthi has drawn a fifth line underneath, small: *"Days since last fan-out incident: 0"*. Nobody has asked her what a fan-out incident is yet.

Tonight is **Aalo**, Sangam's first inter-college photo walk. Students from a dozen colleges have spent the afternoon walking North Kolkata with their phones, and from 18:00 they post photos tagged #AaloWalk. Likes decide the winner when voting closes at 21:00. A college fest committee has promoted it all week, and the prize is a mirrorless camera that Kalyani bought with her own money.

Kalyani is standing, as she always does when a launch is live. "What does the user see?"

"A spinner, sometimes," Keerthi says, not looking up from her flask. "p95 is 650 milliseconds on a normal evening. Tonight isn't a normal evening."

Ramesh is humming. That's a good sign. Lalita, three weeks into the job, has a napkin in front of her with one number circled on it: **93**, the number of accounts the average user follows. She hasn't said why.

| Metric | Value |
|---|---|
| Registered users | 4,200 |
| Daily active users | 1,600 (peak concurrent about 310) |
| Normal evening peak | 12 API requests per second |
| **Aalo peak (expected and reached)** | **40 API RPS**: feed 26, post and profile views 8, likes 4, new posts 1.2, comments 0.8 |
| Read:write by request | 34 : 6, about 5.7 : 1 (85% reads) |
| Photo requests (proxied through Rails) | 60 per second at 420 KB originals = 25.2 MB/s, about 202 Mbit/s |
| Data | 4,200 users; 390,000 follows (93 per user on average); 360,000 posts (about 324 MB of table heap, 39,600 pages of 8 KB); 2.9M likes; 410,000 comments; database 2.1 GB in total |
| Media | 216,000 photos, about 91 GB in object storage |
| Payloads | feed page of 20 posts = 22 KB of JSON (6 KB gzipped); photo original 420 KB |
| Latency (informal goal) | p95 under 500 ms. Measured on a normal evening: p50 180 ms, p95 650 ms, p99 1.4 s |
| Availability target | None written down. Ramesh: "It's up when I'm awake." |
| Infrastructure | 2 app VMs running Puma (2 workers × 5 threads on each VM, 20 threads in total); managed PostgreSQL with 4 vCPU and 16 GB, `max_connections` 100; no Redis |
| Team | 4 engineers (Ramesh, Lalita, Kishore, Keerthi) plus Kalyani |
| Monthly cost | about $340 (illustrative) |

**The business goal.** The fest committee represents twelve colleges. If Aalo works, they will make Sangam the official app for the winter fest season. If it doesn't, Kalyani has been told politely, there are other apps.

**The spike that is coming.** Normal evenings peak at 12 requests per second. Every participant and their friends will refresh the feed all evening to watch the vote. Kalyani guesses "three or four times normal". Lalita writes 40 on the napkin.

## 2 · The architecture before it breaks

Ramesh built `adda` (named after Kolkata's long, argumentative conversations over tea) in eight weeks. For 12 requests per second it is a perfectly good system. Every shortcut on the whiteboard was a deliberate trade for speed, and every one is written down.

```mermaid
flowchart TD
    App["Mobile app and web"] --> Nginx["nginx on VM 1"]
    Nginx --> Rails1["adda Puma VM 1<br/>2 workers x 5 threads"]
    Nginx --> Rails2["adda Puma VM 2<br/>2 workers x 5 threads"]
    Rails1 --> PG["PostgreSQL 4 vCPU 16 GB<br/>max_connections 100"]
    Rails2 --> PG
    Rails1 --> Obj["Object storage<br/>216,000 photos, 91 GB"]
    Rails2 --> Obj
    Rails1 --> Push["Push providers FCM and APNs<br/>about 350 ms per call"]
    Rails2 --> Push
    subgraph debts["Whiteboard debts"]
        D1["OFFSET pagination"]
        D2["Photos streamed through Rails"]
        D3["Pushes sent inline"]
        D4["No statement_timeout"]
    end
```

**The hot path: opening the home feed.**

1. The app calls `GET /feed?page=0`; nginx hands it to one of 20 Puma threads.
2. `adda` runs one SQL query: join `follows` to `posts`, sort newest first, return 20.
3. Rails returns 22 KB of JSON (6 KB gzipped).
4. Each photo tile calls `GET /media/:id`, and Rails streams the photo from object storage through the same thread pool.
5. Infinite scroll asks for `page=1`, `page=2` and so on: `OFFSET page × 20`.

**The like path.** `POST /posts/:id/like` inserts into `likes`, runs `UPDATE posts SET like_count = like_count + 1`, then calls the push provider *inline*. That call takes about 350 ms in Sangam's measurements, so a like takes about 420 ms.

Here is the feed query, exactly as it shipped in month one:

```sql
-- adda/app/models/feed.rb, via find_by_sql
SELECT p.* FROM posts p
JOIN follows f ON f.followee_id = p.author_id
WHERE f.follower_id = :uid
ORDER BY p.created_at DESC
LIMIT 20 OFFSET :offset;   -- offset = page x 20; infinite scroll
```

And the indexes it had to work with:

```sql
\d posts     -- Indexes: "posts_pkey" PRIMARY KEY, btree (id)
\d follows   -- Indexes: "follows_pkey" PRIMARY KEY, btree (id)
             --          "index_follows_on_follower_id" btree (follower_id)
```

`follows` can find "who do I follow?" quickly. `posts` can find a post by ID and nothing else. To find "the latest posts by these 93 authors", PostgreSQL must read every post, keep the matches and sort them. In month one that took 9 ms. Nobody ran `EXPLAIN` again.

```text
  feed query cost, before any index
  ---------------------------------
  posts rows      query time
      20,000        9 ms     (month 1)
     120,000      100 ms     (month 3)
     360,000      310 ms     (tonight)
  cost grows with the WHOLE table,
  not with what one user follows
```

> **Aha!** Don't ask of a hot query "is it fast?" Ask "what does its cost grow with?" This one grew with the whole of `posts`, so it was always going to cross a line. The only question was which night.

## 3 · The mistake and the war room

### The mistake

The feed shipped without an index on `posts(author_id, created_at)`. At 20,000 rows a full scan took 9 ms. The table grew eighteen-fold and nobody re-ran `EXPLAIN`: there was no habit, no `pg_stat_statements` and no alert on feed latency.

Three other debts, each reasonable alone, made it worse: inline pushes held a thread for about 350 ms per like; photos held one for about 120 ms each; and PostgreSQL's `statement_timeout`, `lock_timeout` and `idle_in_transaction_session_timeout` were still at their default of 0, "wait forever".

**The second mistake came mid-incident.** At 20:47, Ramesh asked Kishore to "just add the index", and Kishore ran a standard Rails migration with a plain `add_index`. A plain `CREATE INDEX` lets reads continue but blocks every `INSERT`, `UPDATE` and `DELETE` until the build finishes. Kishore had read that reads continue. Nobody had ever written down that **every like on Sangam is an `UPDATE` to `posts`**, because of the like counter, or that blocked writers sit in Puma threads.

This was not Kishore's failure. The system allowed a production schema change from a laptop, with no lock timeout, no linter and no review, because that was how every Sangam migration had been run. His command simply found the gap first.

### Live incident timeline

| Time | Event |
|---|---|
| 18:00:00 | Aalo voting opens. 14 RPS. Kalyani posts the contest banner. |
| 19:42:10 | Traffic reaches 21 RPS. Database CPU hits 100% and stays there. |
| 19:44:30 | **Alert:** `PG CPU > 90% for 2m`, Keerthi's only alert. Feed p95 2.8 s. |
| 20:05:00 | 33 RPS. Feed p50 6.2 s. Students post on another network: "Sangam stuck on the loading spinner, voting is rigged". |
| 20:11:40 | Kalyani: "Ma says the feed is empty and she can't like Kishore's cousin's photo." |
| 20:18:00 | Keerthi opens `#inc-aalo`. `pg_stat_activity` shows 38 active backends, nearly all the feed query. |
| 20:26:15 | Red herring chased: the photo proxy. NIC at 202 Mbit/s of 1 Gbit/s. |
| 20:34:00 | Lalita runs `EXPLAIN (ANALYZE, BUFFERS)`: `Seq Scan on posts`, 39,600 buffers, 312 ms. |
| 20:41:00 | **Peak: 40 RPS.** nginx returns 504 for 12% of requests. |
| 20:44:30 | **CEO interruption:** "The fest committee says if voting breaks they move to another app *tonight*. Can we extend voting? Can we just… buy a bigger database?" |
| 20:47:00 | Ramesh: "Add the index." Kishore runs the migration. |
| 20:47:03 | The `CREATE INDEX` gets its lock on `posts`. Every like and comment starts to queue behind it. |
| 20:47:06 | All 20 Puma threads blocked on `Lock: relation`. nginx returns 502 for everything. |
| 20:47:20 | Keerthi: "Good news, DB CPU is down. Bad news, so is everything else." Duckworth is placed on Kishore's keyboard. |
| 20:47:47 | Index build completes after 44 s. Threads drain. Feed query 4.1 ms. Database CPU 9%. |
| 20:52:00 | Feed p95 210 ms. Kalyani extends voting to 21:30 and posts an apology with a photo of Duckworth. |
| 20:55:00 | Phase A begins: `statement_timeout`, push queue, scroll cap. |
| 21:30:00 | Voting closes. 2,960 votes in the last ten minutes, zero errors. |

### The war room

```plaintext
#inc-aalo (created 20:18 by keerthi.shetty)

[PagerDuty] TRIGGERED  #3  sangam-pg-prod
  PG CPU > 90% for 2m      current: 100%   (4 vCPU)
  since: 19:44:30          assigned: keerthi.shetty
  escalation policy: none configured  (you are the policy)

keerthi.shetty    20:18  Incident open. I'm IC. Graphs before guesses. DB CPU 100% since 19:42,
                         iowait 1%, so it's CPU, not disk. App VMs 34% CPU. Puma threads 20/20 busy.
ramesh.bose       20:19  Traffic is 3x normal. Is it just... load?
keerthi.shetty    20:19  3x traffic shouldn't mean 30x latency.
kishore.das       20:20  why would the DB be the bottleneck if the app servers are idle?
lalita.krishnan   20:20  Because the app servers are idle *waiting for the DB*. Threads busy, CPU low.
                         That's the shape of a slow dependency.
keerthi.shetty    20:22  pg_stat_activity: 36 of 38 active are the feed query. On CPU, not waiting.
ramesh.bose       20:24  Could be the photo proxy. 60 photo req/s through Rails, that's a lot of bytes.
keerthi.shetty    20:26  Checking. NIC 202 Mbit/s of 1 Gbit/s. Flipping media.proxy off for 2 min.
keerthi.shetty    20:30  Photos off 2 min. DB CPU: 100%. Feed p50: 6.4s. Not it. Photos back on.
lalita.krishnan   20:34  EXPLAIN (ANALYZE, BUFFERS) for a 93-follow user:
                         Seq Scan on posts, rows=360000, shared hit=39600, 312 ms.
                         Every feed request reads the whole posts table. 4 cores / 0.31s = 13 feeds/s.
                         We're asking for 26.
kishore.das       20:35  so the DB isn't slow, it's doing exactly what we told it to??
lalita.krishnan   20:35  Yes. That's the worst kind of slow.
kalyani.verma     20:44  The fest committee says if voting breaks they move to another app TONIGHT.
                         Can we extend voting? Can we just... buy a bigger database?
ramesh.bose       20:45  A bigger box is a failover, which is minutes of downtime, right now.
                         The index is the fix. Kishore, add posts(author_id, created_at desc).
kishore.das       20:46  on it. migration written. running.
keerthi.shetty    20:47  ...all 20 threads just went to Lock: relation. 502s across the board.
kishore.das       20:47  oh no. the docs said reads continue??
lalita.krishnan   20:47  Reads do. Likes don't. Every like updates posts.like_count.
                         Don't cancel it. If we cancel we've spent the outage and got nothing.
keerthi.shetty    20:47  Good news, DB CPU is down. Bad news, so is everything else.
keerthi.shetty    20:47  [photo: a yellow rubber duck sitting on Kishore's keyboard]
ramesh.bose       20:47  that's on me. I said "just".
keerthi.shetty    20:48  Index done 20:47:47. Threads draining. Feed query 4.1 ms. DB CPU 9%.
kalyani.verma     20:52  Voting extended to 21:30. Apology posted. With the duck.
keerthi.shetty    20:53  Mitigated. Not resolved. Nobody runs a migration until Lalita and I say so.
```

Ramesh's humming, stopped since 20:19, came back at 20:49.

## 4 · Live debugging

Most of this happened between 20:18 and 20:44; Keerthi rebuilt it in order the next morning.

### Step 1 · Saturation: where is the time going?

Keerthi's first rule: find the resource that is full.

```plaintext
Grafana · 20:20 (1-minute averages)
  sangam-pg     CPU 100% (4 vCPU)   iowait 1%   read IOPS 40    mem used 11.2 / 16 GB
  adda-vm-1     CPU 33%   load 2.1  NIC tx 101 Mbit/s
  adda-vm-2     CPU 35%   load 2.3  NIC tx 101 Mbit/s
```

```bash
$ bundle exec pumactl -S tmp/pids/puma.state stats   # on adda-vm-1, worker 0
{"started_at":"...","backlog":19,"running":5,"pool_capacity":0,
 "max_threads":5,"requests_count":481220}
```

`pool_capacity: 0` means every thread is busy; `backlog: 19` means 19 requests wait for one. App CPU is low because the threads are waiting for PostgreSQL, not computing. The database is full of **CPU**, not disk: 40 read IOPS and 1% iowait mean the data is all in memory.

### Step 2 · What are the backends doing?

```sql
SELECT state, wait_event_type, left(query, 60) AS query, count(*)
FROM pg_stat_activity
WHERE datname = 'sangam' AND state <> 'idle'
GROUP BY 1, 2, 3 ORDER BY 4 DESC;

 state  | wait_event_type |                            query                             | count
--------+-----------------+--------------------------------------------------------------+-------
 active |                 | SELECT p.* FROM posts p JOIN follows f ON f.followee_id = p. |    36
 active |                 | UPDATE "posts" SET "like_count" = "like_count" + 1 WHERE "po |     1
 active | Client          | INSERT INTO "comments" ("post_id", "author_id", "body", "cre |     1
(3 rows)
```

Thirty-six of 38 active backends are the feed query, with no wait event: they are on CPU, not waiting. Thirty-six queries sharing four cores get about a ninth of a core each, so a 310 ms query takes nearly 3 s, before any wait for a Puma thread.

### Step 3 · The plan

Lalita picked a real user with 93 follows (the average) and ran the plan on the primary with a read-only role.

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT p.* FROM posts p
JOIN follows f ON f.followee_id = p.author_id
WHERE f.follower_id = 1187
ORDER BY p.created_at DESC
LIMIT 20 OFFSET 0;

 Limit  (actual time=311.8..311.9 rows=20 loops=1)
   Buffers: shared hit=39642
   ->  Sort  (actual time=311.7..311.8 rows=20 loops=1)
         Sort Key: p.created_at DESC
         Sort Method: top-N heapsort  Memory: 52kB
         ->  Hash Join  (actual time=0.31..302.6 rows=8117 loops=1)
               Hash Cond: (p.author_id = f.followee_id)
               ->  Seq Scan on posts p  (actual time=0.01..187.4 rows=360000 loops=1)
                     Buffers: shared hit=39600
               ->  Hash  (actual time=0.12..0.12 rows=93 loops=1)
                     ->  Index Scan using index_follows_on_follower_id on follows f
                           (actual time=0.02..0.09 rows=93 loops=1)
                           Index Cond: (follower_id = 1187)
 Planning Time: 0.4 ms
 Execution Time: 312.1 ms
```

Read it from the bottom up. Finding the 93 followees is cheap. Then PostgreSQL reads **every page of `posts`**, all 39,600 of them from memory ("hit", not "read"), which is why the disk was quiet and the CPU was not. The hash join keeps 8,117 rows (2.3%), and the sort returns 20. Work proportional to the entire table, to return 20 rows: that ratio is the bug.

### Step 4 · How often does this happen?

```sql
SELECT relname, seq_scan, seq_tup_read, idx_scan
FROM pg_stat_user_tables WHERE relname IN ('posts', 'follows');

 relname | seq_scan |  seq_tup_read   | idx_scan
---------+----------+-----------------+----------
 posts   |  1904417 | 412906551230    |  9811204
 follows |       12 |       2804311   | 21944018
```

`posts` has been sequentially scanned 1.9 million times. Its 9.8M index scans are all on the primary key. There has never been a way to look up posts by author.

### Step 5 · Little's law on the threads

Lalita turned the napkin over. "Even with a healthy database, how close are we on threads?" Little's law: busy threads **L = λ × W**, the arrival rate times the time each request holds a thread. She used each route's *normal* service time.

| Route | Rate (per s) | Time per request W | Busy threads |
|---|---|---|---|
| Feed | 26 | 0.36 s (0.31 DB + 0.05 Ruby) | 9.4 |
| Photos (proxied) | 60 | 0.12 s | 7.2 |
| Likes (inline push of about 350 ms) | 4 | 0.42 s | 1.7 |
| New posts | 1.2 | 0.50 s | 0.6 |
| Comments | 0.8 | 0.45 s | 0.4 |
| Post and profile views | 8 | 0.08 s | 0.6 |
| **Total** | | | **19.9 of 20** |

"Tonight needs 19.9 of our 20 threads even with a healthy database," Lalita said. "The first millisecond the database slows down, the queue starts growing and never stops."

> **Wait, why this?** *"Why not just upgrade the database to 16 cores? Kalyani asked, and it's a button in the console."* — Kishore
>
> **Reasoning and trade-offs:**
> - **Do the arithmetic.** 16 cores ÷ 0.31 s = 51.6 feeds per second, about 79 RPS in total. Against a 40 RPS peak, that's two times headroom for four times the database cost.
> - **It doesn't change the shape.** A scan grows with the table, so the big box has a shelf life of weeks. An index makes cost grow with what one user follows.
> - **It isn't instant.** A managed resize usually means a failover: minutes of errors mid-contest.
> - **It misses the thread problem.** The pool is at 19.9 of 20 even with a healthy database.
> - **When the vertical upgrade wins:** when you can't change the query (a vendor app), when you need hours and the fix needs days, or when the plans are already good. Buying time is legitimate; just know it isn't a fix.

### Step 6 · During the index build: the lock queue

At 20:47:06 everything stopped. Keerthi's second terminal captured this.

```sql
SELECT l.mode, l.granted, a.wait_event_type AS wait, left(a.query, 34) AS query, count(*)
FROM pg_locks l JOIN pg_stat_activity a USING (pid)
WHERE l.relation = 'posts'::regclass GROUP BY 1,2,3,4 ORDER BY 2 DESC, 5 DESC;

       mode       | granted | wait |               query                | count
------------------+---------+------+------------------------------------+-------
 ShareLock        | t       |      | CREATE INDEX "index_posts_on_autho |     1
 AccessShareLock  | t       |      | SELECT p.* FROM posts p JOIN follo |     3
 RowExclusiveLock | f       | Lock | UPDATE "posts" SET "like_count" =  |    14
 RowExclusiveLock | f       | Lock | INSERT INTO "posts" ("author_id",  |     3
```

The migration's `ShareLock` allows readers but conflicts with the `RowExclusiveLock` that every `INSERT`, `UPDATE` and `DELETE` needs. So likes and posts wait, each inside a Puma thread. At 6 writes per second the 20 threads fill in about 3.3 seconds. Then reads have no thread either, and nginx returns 502 for everything, including feeds that could have read the table perfectly well.

```mermaid
sequenceDiagram
    participant K as Kishore laptop
    participant PG as PostgreSQL
    participant T as Puma threads x20
    participant U as Users
    K->>PG: CREATE INDEX on posts takes ShareLock
    U->>T: like, post, comment at 6 per second
    T->>PG: UPDATE posts SET like_count
    PG-->>T: wait on Lock relation
    Note over T: 20 threads full after about 3.3 s
    U->>T: feed request
    T-->>U: no free thread, nginx 502
    PG-->>K: index built after 44 s, lock released
    PG-->>T: queued writes run, threads drain
```

### Red herring: the photo proxy

At 20:24, before the plan was read, Ramesh suspected the photos: the biggest thing flowing through the app, and a known debt. Keerthi checked three things.

```plaintext
adda-vm-1 · 20:26
  NIC tx           101 Mbit/s of 1 Gbit/s  (10%)
  /media p50       118 ms   p99 190 ms    (flat since 18:00)
  /feed  p50     6,200 ms   p99 14 s      (rising since 19:42)
both VMs together: 202 Mbit/s, about 20% of one NIC's capacity
```

1. **Bandwidth.** 202 Mbit/s across both VMs; each NIC at 10%.
2. **Latency shape.** Photo latency is flat at about 120 ms while feed latency explodes. A bottleneck's own latency rises first.
3. **The experiment.** Photos off by feature flag for two minutes at 20:28:40. Database CPU stayed at 100%.

**Ruled out as the cause,** but still a real cost: 7.2 of 20 threads spent copying bytes. Keerthi's whiteboard note: "Photos: guilty of waste, innocent of tonight."

### The root cause

Database CPU at 20:30, four cores saturated, attributed from a replay on a restored snapshot with `pg_stat_statements` on:

| Consumer | Cores | Share |
|---|---|---|
| Feed query (sequential scan of `posts`) | 3.71 | 93% |
| Likes and comments (including `like_count` updates) | 0.15 | 4% |
| Post and profile views | 0.10 | 2.5% |
| Autovacuum and other | 0.04 | 1% |
| **Total** | **4.00** | **100%** |

**The proof chain:**

1. The feed query costs about 310 ms of CPU, because it scans all of `posts`. Four cores run 4 ÷ 0.31 = 12.9 per second.
2. Feeds are 65% of traffic, so the database saturates at about 20 RPS. CPU hit 100% at 21 RPS.
3. Peak feed demand needed 26 × 0.31 = 8.06 cores, 2.0 times the box.
4. With no thread headroom (19.9 of 20), every Puma thread waited on the database and nginx returned 504.
5. The plain `CREATE INDEX` then blocked every write for 44 s, which filled every thread and turned 504s into 502s for everything.

Traffic was the test; the query failed it.

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 20:47 | Index `posts(author_id, created_at DESC)` built (the plain way, by accident) | A 44-second total outage. Lesson recorded; migration rules written the next day. |
| 20:55 | `statement_timeout = 3s` for the app's database role | Two admin reports that take 8 s now fail. They must move to a separate role or a replica. |
| 20:58 | Inline pushes feature-flagged off; pending pushes written to a `pending_pushes` table and sent by a cron loop every minute | Pushes delayed by up to 5 minutes. A homemade queue that nobody wants to keep. |
| 21:05 | Infinite scroll capped at page 10 | Power users can't scroll back further than 200 posts. Three complaints by Monday. |
| 21:10 | Voting deadline extended to 21:30 | A business trust cost. Kalyani handles it on the fest committee's group chat. |

The hotfix config, applied by Keerthi from the console:

```sql
-- 20:55: no app query may run longer than 3 s; admin work uses a separate role
ALTER ROLE adda_app SET statement_timeout = '3s';
ALTER ROLE adda_app SET idle_in_transaction_session_timeout = '30s';
-- new sessions pick these up; Puma restarted worker by worker at 20:57
```

And the push flag, in `adda`:

```ruby
# app/controllers/likes_controller.rb, 20:58 hotfix
def create
  like = Like.create!(post_id: params[:post_id], user_id: current_user.id)
  Post.where(id: like.post_id).update_all("like_count = like_count + 1")
  if Flags.on?(:inline_push)
    PushClient.send_like(like)                 # the 350 ms call, now off by default
  else
    PendingPush.create!(kind: "like", ref_id: like.id)   # sent by cron every minute
  end
  head :created
end
```

With pushes off the request path, a like takes about 35 ms instead of 420 ms. That gives back 1.5 threads at tonight's like rate, and much more on a night with more likes.

### Phase B · The permanent fix

Lalita wrote the design note on four napkins; Kishore typed it up.

**Design goals:** feed cost grows with what one user follows, not with `posts`; no schema change blocks writes for more than a few seconds; page 40 costs the same as page 1 and never repeats a post; no request thread waits on a third party; photo bytes don't flow through Rails; every slow query is visible and bounded.

**1. Indexes, built the right way.** The emergency index is replaced by one that also supports the cursor tie-break, built `CONCURRENTLY` with a lock timeout. `CONCURRENTLY` does two table scans and waits for open transactions, so it is slower, but it never blocks writes. It can't run inside a transaction block (hence `disable_ddl_transaction!`), and if it fails half-way it leaves an `INVALID` index that writes still maintain, so the migration must drop it before retrying.

```ruby
# db/migrate/20260901_feed_indexes.rb
class FeedIndexes < ActiveRecord::Migration[7.1]
  disable_ddl_transaction!          # CONCURRENTLY cannot run inside a transaction block

  def up
    execute "SET lock_timeout = '3s'"   # fail fast instead of queueing everyone behind us
    add_index :posts, [:author_id, :created_at, :id],
              order: { created_at: :desc, id: :desc },
              algorithm: :concurrently, name: "posts_author_created_id_idx"
    remove_index :posts, name: "index_posts_on_author_id_and_created_at",
                 algorithm: :concurrently
    add_index :follows, [:follower_id, :followee_id], unique: true,
              algorithm: :concurrently, name: "follows_follower_followee_idx"
    add_index :follows, [:followee_id, :follower_id],
              algorithm: :concurrently, name: "follows_followee_follower_idx"
  end
end
```

The follows indexes serve both directions: "who do I follow" and "who follows me". The second matters more than anyone knows yet. A CI check, written by Kishore and named `duckworth_check.rb`, rejects unsafe migrations.

```ruby
# script/duckworth_check.rb (run in CI on every changed migration)
bad = ARGV.flat_map do |file|
  src = File.read(file)
  errs = []
  errs << "#{file}: add_index without algorithm: :concurrently" if
    src.match?(/add_index(?![^\n]*algorithm: :concurrently)/)
  errs << "#{file}: no lock_timeout set" unless src.include?("lock_timeout")
  errs << "#{file}: concurrently needs disable_ddl_transaction!" if
    src.include?(":concurrently") && !src.include?("disable_ddl_transaction!")
  errs
end
abort(bad.join("\n")) if bad.any?
```

**2 and 3. A bounded feed query with keyset pagination.** A plain join still reads every post by every followee, then sorts. With `LATERAL`, each followee contributes at most 20 index entries, newest first: at most 93 × 20 = 1,860, whatever the size of `posts`. OFFSET is replaced by a cursor, the `(created_at, id)` of the last post seen, base64-encoded so clients treat it as opaque. The `id` breaks timestamp ties, which gives the unique ordering stable pages need.

```sql
-- feed page: :cursor_ts and :cursor_id come from the decoded cursor
-- (first page uses 'infinity' and the maximum id)
SELECT p.*
FROM follows f
CROSS JOIN LATERAL (
    SELECT * FROM posts p
    WHERE p.author_id = f.followee_id
      AND (p.created_at, p.id) < (:cursor_ts, :cursor_id)
    ORDER BY p.created_at DESC, p.id DESC
    LIMIT 20
) p
WHERE f.follower_id = :uid
ORDER BY p.created_at DESC, p.id DESC
LIMIT 20;
```

> **Wait, why this?** *"Why can't we keep OFFSET if the index already makes the feed fast? The app team would have to change the scroll code."* — Kalyani
>
> **Reasoning and trade-offs:**
> - **OFFSET still does the work.** Skipped rows are computed, then thrown away. Page 40 is `OFFSET 780 LIMIT 20`: 800 rows to return 20. Keyset costs the same on every page.
> - **OFFSET shows the wrong posts.** If 15 new posts arrive while you read page 1, page 2 starts with 15 you've already seen; deletes make you skip posts. "Older than this exact post" can't be shifted.
> - **The cost of the change:** the app stores an opaque cursor, and "jump to page 37" becomes impossible. Nobody jumps to page 37 of a feed.
> - **When OFFSET wins:** small, stable admin lists where someone genuinely wants page N, such as a moderation queue in the thousands of rows.

**4. Pushes off the request path, properly.** Sidekiq, with a small Redis used only as a queue, replaces the cron hack. The job is idempotent per `(event_id, device_id)`.

```ruby
# app/jobs/push_job.rb
class PushJob
  include Sidekiq::Job
  sidekiq_options queue: :push, retry: 8          # exponential backoff between retries

  def perform(event_id, device_id)
    return if PushReceipt.exists?(event_id: event_id, device_id: device_id)
    device = Device.find_by(id: device_id) or return
    PushClient.deliver(device, Event.find(event_id).payload)   # about 350 ms, now off-thread
    PushReceipt.create!(event_id: event_id, device_id: device_id)  # UNIQUE (event_id, device_id)
  rescue ActiveRecord::RecordNotUnique
    # another attempt already recorded it; nothing to do
  end
end
```

This is at-least-once: a crash between `deliver` and the receipt means one duplicate push, which is acceptable for a like. Likes drop from 420 ms to 35 ms.

**5. Photos straight from object storage** through signed, expiring URLs, plus a 1,080-pixel feed rendition (about 120 KB) generated at upload. A CDN arrives in Chapter 2.

**6. Guardrails.** `statement_timeout` 3 s and `idle_in_transaction_session_timeout` 30 s for the app role; `pg_stat_statements` on (check your provider's docs for the switch); an alert on feed p95 above 500 ms; and a weekly ten-minute plan review of the top five queries.

### The architecture after the fix

```mermaid
flowchart TD
    App["Mobile app and web"] --> Nginx["nginx"]
    App --> Obj["Object storage<br/>signed URLs, 1080 px renditions"]
    Nginx --> Rails["adda Puma<br/>20 threads, about 6 busy"]
    Rails --> PG["PostgreSQL 4 vCPU<br/>statement_timeout 3s"]
    Rails --> Q["Redis, queue only"]
    Q --> SK["Sidekiq workers<br/>PushJob, RenditionJob"]
    SK --> Push["Push providers FCM and APNs"]
    SK --> Obj
    SK --> PG
    subgraph idx["New indexes, built CONCURRENTLY"]
        I1["posts author_id, created_at, id"]
        I2["follows follower_id, followee_id"]
        I3["follows followee_id, follower_id"]
    end
    PG --- idx
```

The new like path, end to end:

```mermaid
sequenceDiagram
    participant U as App
    participant R as adda Puma
    participant PG as PostgreSQL
    participant Q as Redis queue
    participant W as Sidekiq PushJob
    participant P as Push provider
    U->>R: POST like
    R->>PG: INSERT like, UPDATE like_count
    R->>Q: enqueue PushJob event_id device_id
    R-->>U: 201 in about 35 ms
    W->>Q: fetch job
    W->>PG: receipt exists?
    W->>P: deliver, about 350 ms
    W->>PG: INSERT receipt, unique per event and device
```

**Rehearsal results.** A k6 load test at **120 RPS**, three times the Aalo peak: feed p95 **85 ms**, database CPU **14%**, **6 of 20** Puma threads busy. Midway, Kishore ran a `CREATE INDEX CONCURRENTLY` on `comments`: zero lock waits, zero errors. He put Duckworth on his own keyboard, this time as a trophy.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why queue pushes instead of just making the push call asynchronous in a background thread?

*Asked by Kishore.*

**Reasoning and trade-offs:** A thread inside the Puma process is cheap and needs no new infrastructure, but it dies with the process: every deploy or crash silently loses the pushes in flight, and nobody can count them. A queue gives **retries** with backoff when the provider errors, **back-pressure** (jobs pile up in Redis, not threads in Puma) and **visibility** (queue depth is a metric you can alert on). The cost is a Redis and a worker process to run, which is real for four people. In-process async wins for best-effort side effects you are happy to lose at small scale: an analytics beacon, a cache warm-up.

### Q2. Why set `lock_timeout` on every migration, instead of just running migrations at night?

*Asked by Keerthi.*

**Reasoning and trade-offs:** A social network has no quiet hour for long: students are up until 2 a.m., and as the user base spreads, someone's evening is always someone else's night. And night doesn't change the mechanism. A DDL waiting for a lock sits in the lock queue, and every later query on that table waits behind it. `lock_timeout = '3s'` makes the DDL give up instead of becoming a wall. The cost is failed deploys that need a retry loop. Maintenance windows win when the business genuinely accepts scheduled downtime: internal tools, batch systems, an announced Sunday window.

### Q3. Why not cache the feed in Redis now, while we're adding Redis anyway?

*Asked by Lalita, arguing against herself.*

**Reasoning and trade-offs:** With the index, a feed costs about 4 ms: 26 per second is about 0.1 cores, 2.6% of the database. There is nothing to save. A cache would bring invalidation (posts, deletes, unfollows), a second source of truth, memory sizing and cold-start behaviour a month early. Fix the query before you hide it. A cache wins when reads outgrow one database even with good plans, or when precomputing an expensive result pays for itself. That is Chapter 2.

### Q4. Why keep the monolith at all? Wouldn't a separate feed service have isolated this?

*Asked by Ramesh, who wanted to hear the case against his own code.*

**Reasoning and trade-offs:** The failure was a missing index, not a missing boundary. A feed service running the same query on the same database fails the same way, plus a network hop. Four engineers can't run half a dozen services, and splitting turns in-process calls into calls that fail partially. The monolith needs discipline inside it: timeouts, jobs for side effects, plan reviews. Services win when teams block each other's deploys, or when one workload must scale or fail separately so that its storm can't starve the rest. Remember that sentence. It is Chapter 3.

## 7 · The cliffhanger

**Three weeks later. A Tuesday, 11:40.**

Aalo ended well. The winner photographed a tram depot at dusk, and the fest committee signed. Kalyani framed the Duckworth photo next to the DEBTS whiteboard.

Kishore is scrolling Keerthi's new dashboard of where Puma's thread-time goes.

```plaintext
adda · Puma thread-time by route (24h)
  GET /media/*           61%   <- photos still proxied on old app versions (38% of installs)
  GET /feed               22%
  POST /likes              6%
  other                   11%
follows per user          93 -> 101 (+9% week on week)
sidekiq push queue p99    4.2 s
```

Two lines bother him. Sixty-one per cent of thread-time still goes to photos, because 38% of installs haven't updated. And the average user now follows 101 accounts, up 9% in a week. In the Why Book he writes: *"Why does follows-per-user matter if the feed is indexed?"* Then, after a minute: *"Because every follow is another index probe on every feed load."* Lalita, passing, taps the line. "Keep that one."

Then Kalyani walks in, phone held up like a trophy.

> **Kalyani:** "**Utsav Bangla.** Thirty-eight colleges across West Bengal, Odisha and Assam. Their fest network wants Sangam as the official app for the whole season. Opening night is in February, and they expect **150,000 signups in the first two weeks**."

Kishore does the arithmetic on the back of the Why Book: 4,200 users to more than 150,000, a 36-fold jump. Feed loads would go from tens per second to thousands, on one 4-core database. Keerthi refills her flask, slowly.

Ramesh, who had been humming at his desk all morning, stops humming.

**→ Next: [Chapter 2 · My Post Disappeared](#sc-s3-c2)**

## The maths, step by step

Every number in this chapter, derived. Money figures are the scenario's own and illustrative.

**1. The traffic mix at the Aalo peak.**

- Feed 26 + views 8 = **34 reads per second**.
- Likes 4 + posts 1.2 + comments 0.8 = **6 writes per second**.
- Total 34 + 6 = **40 RPS**. Read:write = 34 ÷ 6 = **5.67, about 5.7 : 1**. Reads are 34 ÷ 40 = **85%**.
- Feeds are 26 ÷ 40 = **65%** of API traffic.

**2. Photo bandwidth through Rails.**

- 60 requests per second × 420 KB = 25,200 KB/s = **25.2 MB/s**.
- 25.2 MB/s × 8 = **201.6 Mbit/s, about 202 Mbit/s** across both VMs.
- Per VM: about 101 Mbit/s, about **10%** of its 1 Gbit/s NIC. The 202 Mbit/s total is about 20% of a single NIC, the figure Keerthi quoted on her panel.

**3. Data sizes.**

- Follows per user: 390,000 ÷ 4,200 = **92.9, about 93**.
- Posts heap: 39,600 pages × 8,192 bytes = 324,403,200 bytes ≈ **324 MB**. That is about 900 bytes per row (324 MB ÷ 360,000) and about 9 rows per page (360,000 ÷ 39,600 = 9.1).
- Photos: 216,000 × 420 KB = 90,720,000 KB ≈ **91 GB**.
- Posts per author: 360,000 ÷ 4,200 = 85.7, so 93 followees have about 8,000 posts, matching the 8,117 rows the hash join kept.

**4. What one feed query costs.**

- Measured: about **310 ms of database CPU** (312 ms execution, all pages in memory).
- Normal evening: 12 RPS × 0.65 = 7.8 feeds/s. 7.8 × 0.31 s = **2.42 cores**, 2.42 ÷ 4 = **60%** of the database.

**5. Where the database saturates.**

- Four cores ÷ 0.31 s per feed = **12.9 feeds per second** at most.
- Total traffic at that point: 12.9 ÷ 0.65 = 19.85, **about 20 RPS**.
- The CPU hit 100% at 19:42:10, at 21 RPS. Check.

**6. Tonight's demand.**

- 26 feeds/s × 0.31 s = **8.06 cores** needed. 8.06 ÷ 4 = **2.0 times** the box.
- The CPU attribution at saturation gives the feed 3.71 cores, so it completes 3.71 ÷ 0.31 ≈ 12 feeds per second while 20 or more arrive. The difference queues, and the queue grows until timeouts empty it.

**7. After the index.**

- About 4 ms per feed query. 26 × 0.004 = **0.104 cores**, which is 0.104 ÷ 4 = **2.6%**.
- Foreground total: 0.10 (feed) + 0.15 (likes and comments) + 0.10 (views) = 0.35 cores, 0.35 ÷ 4 = 8.75%, **about 9%**, the figure on the dashboard at 20:47:47. Autovacuum adds its 0.04 cores in bursts.
- Speed-up on the feed query: 310 ÷ 4 ≈ **78 times**.

**8. Little's law on the threads (L = λ × W).**

- Feed: 26 × 0.36 = 9.36 ≈ **9.4**.
- Photos: 60 × 0.12 = **7.2**.
- Likes: 4 × 0.42 = 1.68 ≈ **1.7**.
- Posts: 1.2 × 0.50 = **0.6**.
- Comments: 0.8 × 0.45 = 0.36 ≈ **0.4**.
- Views: 8 × 0.08 = 0.64 ≈ **0.6**.
- Sum of the rounded values: 9.4 + 7.2 = 16.6; + 1.7 = 18.3; + 0.6 = 18.9; + 0.4 = 19.3; + 0.6 = **19.9 threads**. (Unrounded: 19.84.) Capacity: 2 VMs × 2 workers × 5 threads = **20**. Utilisation 99.5%.
- After Phase B, photos leave Rails and every inline push leaves the request path. Feed 26 × 0.045 = 1.17; likes 4 × 0.035 = 0.14; posts 1.2 × 0.15 = 0.18; comments 0.8 × 0.08 = 0.06; views 0.64. Total about **2.2 threads at the Aalo peak**. At the 120 RPS rehearsal, three times that rate, about 6.6, which is the 6 busy threads k6 measured.

**9. The index-build outage.**

- Writes arrive at 6 per second. A plain `CREATE INDEX` blocks them for about 44 s.
- Threads fill in 20 ÷ 6 = **3.3 seconds**.
- Write requests queued over the build: 6 × 44 = **264**. Most waited inside nginx or timed out in the app; the 20 inside Puma waited for the lock.
- After 3.3 s every new request, read or write, finds no free thread. The site is effectively down for the remaining 40.7 s, so about **44 s** of visible outage in total.

**10. The 16-core alternative.**

- 16 ÷ 0.31 = **51.6 feeds per second**; ÷ 0.65 = **79 RPS** total.
- Against a 40 RPS peak, that is 79 ÷ 40 ≈ **2 times** headroom, for a database about 4 times the size and cost.

**11. OFFSET against keyset.**

- Page p (counting from 0) with OFFSET computes (p + 1) × 20 rows. Page 40 as people count it (p = 39) is OFFSET 780: **800 rows computed, 20 returned**.
- Keyset with the LATERAL rewrite: each followee gives at most 20 rows, so at most 93 × 20 = **1,860 index entries**, the same on every page; the outer sort keeps 20.

**12. Cost (illustrative).**

- Two app VMs about $90 (illustrative), managed PostgreSQL about $190 (illustrative), object storage, bandwidth and backups about $60 (illustrative): **about $340 a month (illustrative)**.

**13. The cliffhanger growth.** 101 ÷ 93 = 1.086, **+9%** follows per user in a week. Utsav Bangla's 150,000 signups in 14 days is about **10,700 a day**.

## In plain English

A student asks the college librarian, "What's new from my 93 favourite authors?" There is no card catalogue, so she walks every shelf, checks every book's author and stacks the matches by date. With 20,000 books that takes a minute. With 360,000 it takes all afternoon, and when 26 students ask at once the queue runs out of the door.

The index is a card catalogue sorted by author, then date: she opens 93 drawers, takes the newest cards from the front of each, and is done in seconds. Keyset pagination is the student saying "older than this card, please" instead of "skip the first 780".

Where the analogy breaks: writing a real card catalogue doesn't lock the library. A plain `CREATE INDEX` does, for writers. Readers can browse, but nobody can return a book until it's finished, and on Sangam every like counts as returning a book.

## Edge cases and exceptions

- **`CREATE INDEX CONCURRENTLY` can fail half-way,** leaving an `INVALID` index that writes still maintain. Detect it (`pg_index.indisvalid = false`), drop it and retry. It is also slower: two scans plus waits for open transactions.
- **`lock_timeout` makes deploys flaky on busy tables.** The pipeline needs a retry loop and an alert if it keeps failing.
- **The LATERAL feed grows with follows.** One index probe per followee: nothing at 93, a lot at 5,000. That is the signal for precomputed timelines (Chapter 2).
- **Keyset can't jump to page N.** Admin tools that need it keep OFFSET, with a cap.
- **`statement_timeout` kills legitimate slow work.** Reports and backfills need their own role, ideally on a replica.
- **The push queue is only as durable as its Redis.** Fine for likes; a password-reset email needs a durable queue or an outbox.
- **Signed photo URLs expire,** so long-open apps need to refresh them, and per-user signed URLs cache badly at a CDN (Chapter 2's problem).
- **Old app versions keep the old behaviour.** Thirty-eight per cent of installs still proxy photos through Rails; server fixes need a minimum supported app version.

## How to use this in an interview

This is the opening ten minutes of most "design a news feed" interviews. Interviewers want to see whether you reason from access patterns or reach straight for a cache.

**Things to say:**

1. "Before I add any component, I'd look at the plan for the hot query. A feed whose cost grows with the whole posts table will fail at some size; I want cost to grow with what one user follows."
2. "The index I need follows the access path: equality on `author_id`, then order on `created_at`, with `id` as a tie-breaker for stable cursors."
3. "I'd use keyset pagination for infinite scroll, not OFFSET. It's constant cost per page and it doesn't duplicate or skip posts when new ones arrive."
4. "Anything slow and non-essential, like pushes, leaves the request path for a queue with retries and idempotency."
5. "Schema changes on hot tables are built concurrently with a lock timeout, because a blocked DDL can take the whole app down through the thread pool."

| Red flag | Strong answer |
|---|---|
| "Add Redis in front of the feed" before reading the plan | "Let me check the plan first; a missing composite index makes this 78 times cheaper without new infrastructure" |
| OFFSET for infinite scroll | Keyset cursor on `(created_at, id)`, opaque to the client, constant cost per page |
| Running DDL in production without `CONCURRENTLY` or `lock_timeout` | `CREATE INDEX CONCURRENTLY`, `lock_timeout`, check for `INVALID` indexes, and a CI linter |

**Bar-raiser follow-up:** *"Your feed is now indexed and paginated with cursors. A user follows 3,000 accounts. What happens, and at what point do you stop computing the feed at read time?"*

**Answer:** With the LATERAL rewrite, each load does one index probe per followee: 3,000 probes of up to 20 entries, about 60,000 entries read to return 20 posts. Fine for a rare power user, not for many. Fan-out on read costs feed reads × followees per user; fan-out on write costs posts × followers per author. When reads dominate, as on any social feed, you precompute each user's timeline at write time. Then the accounts with millions of followers make writing the expensive side, and you go hybrid. Name both thresholds and you've answered the next two questions.

## Mini-challenges

> **Mini-challenge:** Sangam's feed query costs 0.31 s of database CPU and the database has 4 cores. Feeds are 65% of all API traffic; the rest costs almost no database CPU. At what total API RPS does the database saturate? If Ramesh had added the index but left the database at 4 cores, and the query now costs 4 ms, what total RPS would saturate the database on feed queries alone?

<details><summary>Answer</summary>

Four cores can run 4 ÷ 0.31 = 12.9 feed queries per second. Feeds are 65% of traffic, so total traffic at saturation is 12.9 ÷ 0.65 ≈ 19.9, **about 20 RPS**. That matches the 19:42 moment, when CPU hit 100% at 21 RPS.

With the index, 4 ÷ 0.004 = 1,000 feed queries per second, and 1,000 ÷ 0.65 ≈ **1,540 RPS** total, a 77-fold increase in headroom from one index. In practice, something else (likes updating `posts`, Puma threads, the photo proxy) would saturate long before 1,540 RPS. That's the point: the index moves the bottleneck from "the query" to "everything else", which is where you want it to be.

</details>

> **Mini-challenge:** During the plain `CREATE INDEX`, writes (likes, posts, comments) arrive at 6 per second and each one waits for the 44-second build to finish. Sangam has 20 Puma threads. How long until every thread is stuck, and how many write requests arrive during the build in total? What would a `lock_timeout` of 3 s on the migration have changed?

<details><summary>Answer</summary>

Each blocked write holds a thread, so threads fill at 6 per second: 20 ÷ 6 = **3.3 seconds** to fill all 20. Over the full build, 6 × 44 = **264 write requests** arrive. Only 20 can hold threads; the rest wait in nginx's queue or time out, and every read behind them finds no thread either.

`lock_timeout` wouldn't have helped here: it limits how long the migration *waits to acquire* its lock, not how long it holds it, and the `ShareLock` was granted at once. `CREATE INDEX CONCURRENTLY`, which never blocks writes, would have. `lock_timeout` guards the other failure: a DDL stuck behind a long transaction with everyone queued behind it.

</details>

> **Mini-challenge:** A user scrolls to page 40 of their feed with OFFSET pagination (20 posts per page, page 1 is OFFSET 0). How many rows does the database compute for that page, against keyset? Separately: between loading page 1 and page 2, 15 new posts from people she follows arrive. With OFFSET, what does she see at the top of page 2?

<details><summary>Answer</summary>

Page 40 is OFFSET (40 − 1) × 20 = 780, LIMIT 20, so the database computes **800 rows** and returns the last 20. With keyset it seeks straight to "older than the last post I saw" and reads **20** (per followee at most, with the LATERAL form), a 40-fold difference that grows with every page.

The duplicate bug: page 1 showed the 20 newest posts, positions 1–20. Fifteen new posts arrive and take positions 1–15, pushing the old ones down. Page 2 is OFFSET 20, so it returns positions 21–40, which now holds old posts 6–25. Its **first 15 posts are ones she already saw** on page 1 (old 6–20). A cursor saying "older than post X" can't be shifted by new arrivals, so it has no duplicates.

</details>

## Check your understanding

1. **What does a plain `CREATE INDEX` block in PostgreSQL, and what does it allow?**

<details><summary>Answer</summary>

It locks the table against writes for the whole build: `INSERT`, `UPDATE` and `DELETE` wait until it finishes. Reads continue. On Sangam, every like runs `UPDATE posts SET like_count = like_count + 1`, so likes counted as writes and queued. Blocked writers held Puma threads, the 20 threads filled in about 3.3 s, and the site returned 502 for 44 s even though reads were technically allowed.

</details>

2. **In the feed's `EXPLAIN (ANALYZE, BUFFERS)` output, which two lines prove that the query's cost grows with the whole table?**

<details><summary>Answer</summary>

`Seq Scan on posts p (rows=360000)` with `Buffers: shared hit=39600`: every row and every page of `posts` is read, for every request. Then the Hash Join keeps only 8,117 rows (2.3%) and the sort returns 20. Reading 360,000 rows to return 20 is the signature of a missing index on the access path. All hits, no reads, explains why the CPU was full but the disk was quiet.

</details>

3. **What happens if the `CREATE INDEX CONCURRENTLY` in Phase B fails half-way through because of a deadlock?**

<details><summary>Answer</summary>

It leaves an `INVALID` index. Queries ignore it, so you get no benefit, but every write still maintains it, so you pay its cost. The migration should check `pg_index.indisvalid`, drop the invalid index concurrently and retry. Because `CONCURRENTLY` can't run in a transaction block, the Rails migration uses `disable_ddl_transaction!`.

</details>

4. **What happens if Sangam keeps OFFSET pagination but the feed is now indexed, and a power user scrolls 200 pages deep?**

<details><summary>Answer</summary>

Page 200 is OFFSET 3,980, so the database computes 4,000 rows to return 20. One such user is no disaster, but cost grows linearly with depth, crawlers hit it repeatedly, and new posts shift the pages so users see duplicates. Phase A capped scrolling at page 10 for exactly this reason.

</details>

5. **Kalyani asks for a bigger database instead of the index, "because it's a button". Which would you choose, and why?**

<details><summary>Answer</summary>

The index. Sixteen cores buy about 79 RPS of headroom (16 ÷ 0.31 ÷ 0.65), roughly two times tonight's peak, for four times the database cost, and the scan cost keeps growing with the table. A resize also usually means a failover during the event. The index makes the feed about 78 times cheaper permanently. Choose the upgrade only when you can't change the query, or need hours rather than a deploy.

</details>

6. **For pushes, would you choose a Sidekiq queue or an in-process background thread at Sangam's size, and why?**

<details><summary>Answer</summary>

A queue. An in-process thread dies with Puma and silently loses pushes on every deploy or crash. A queue gives retries with backoff, back-pressure into Redis instead of Puma threads, and queue depth as a metric, for the cost of one small Redis and a worker. Threads suit only losable side effects, such as analytics beacons.

</details>

7. **Quick calculation: on a normal evening, Sangam sees 12 RPS, 65% of it feed requests at 0.31 s of database CPU each. What percentage of the 4-core database do feeds use?**

<details><summary>Answer</summary>

12 × 0.65 = 7.8 feed requests per second. 7.8 × 0.31 s = 2.42 cores busy. 2.42 ÷ 4 = **60%** of the database. That was the warning sign hiding in plain sight: one query type already used most of the box at normal load, so a two-fold spike was always going to saturate it.

</details>

8. **Quick calculation: photos are proxied through Rails at 60 per second, 420 KB each, 0.12 s per request. How much bandwidth do they use, and how many Puma threads do they hold?**

<details><summary>Answer</summary>

Bandwidth: 60 × 420 KB = 25.2 MB/s, × 8 = **about 202 Mbit/s** across both VMs, about 10% of each 1 Gbit/s NIC. Threads by Little's law: 60 × 0.12 = **7.2 threads**, more than a third of the 20 available. Not tonight's cause, as the two-minute experiment proved, but a serious waste that Phase B removes by serving signed URLs directly from object storage.

</details>

## Key takeaways

- **Ask what a hot query's cost grows with.** If it's the whole table, only the failure date is unknown.
- **Index the access path.** Equality columns first, then the sort column, then a unique tie-breaker if you paginate with cursors.
- **Build indexes `CONCURRENTLY`, with a `lock_timeout`, through a pipeline that checks it.** A plain `CREATE INDEX` blocks writes, and blocked writes eat the thread pool.
- **Use keyset cursors for any scrolling list.** OFFSET costs more with every page and shows duplicates when new rows arrive.
- **Move slow side effects off the request path.** A 350 ms push inside a like turns someone else's latency into your thread exhaustion.
- **Run Little's law on your thread pool before the event.** Sangam was at 19.9 of 20 threads even with a healthy database.
- **Set timeouts.** PostgreSQL's defaults are "wait forever" for statements, locks and idle transactions.

## What next?

- **Next:** [Chapter 2 · My Post Disappeared](#sc-s3-c2). Utsav Bangla arrives with 150,000 students, Sangam adds replicas and a Redis timeline cache, and posts start vanishing for the people who wrote them.
- **Deep dive:**
  - [Lock timeouts: the one setting that would have saved five minutes](#db-schema-migrations/h-lock-timeouts-the-one-setting-that-would-have-saved-five-minutes)
  - [Decide what leaves the critical path](#messaging-why/h-step-1-decide-what-leaves-the-critical-path)
  - [Composite column order](#db-indexing/h-composite-column-order-what-an-index-can-seek-on)
  - [Pagination with cursors](#sd-case-news-feed/h-deep-dive-4-pagination-with-cursors)
- **Challenge the team:**
  - Sangam's like counter makes every like a write to `posts`. Is a denormalised counter on the hot table worth the write contention, and what would you do instead at 100 times the like rate?
  - Which of your own production queries does work proportional to a whole table, and would anyone notice before the night it crosses the line?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- PostgreSQL documentation, CREATE INDEX (locking, `CONCURRENTLY`, invalid indexes): https://www.postgresql.org/docs/current/sql-createindex.html
- PostgreSQL documentation, LIMIT and OFFSET (skipped rows are still computed; unique ORDER BY): https://www.postgresql.org/docs/current/queries-limit.html
- PostgreSQL documentation, multicolumn indexes: https://www.postgresql.org/docs/current/indexes-multicolumn.html
- PostgreSQL documentation, client connection defaults (`statement_timeout`, `lock_timeout`, `idle_in_transaction_session_timeout`): https://www.postgresql.org/docs/current/runtime-config-client.html
- PostgreSQL documentation, connections and authentication (`max_connections`): https://www.postgresql.org/docs/current/runtime-config-connection.html
- PostgreSQL documentation, the cumulative statistics system (`pg_stat_activity`, wait events, `pg_stat_user_tables`): https://www.postgresql.org/docs/current/monitoring-stats.html
- Firebase documentation, best practices for sending FCM messages at scale: https://firebase.google.com/docs/cloud-messaging/scale-fcm
