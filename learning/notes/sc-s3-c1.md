---
title: Sangam · Ch 1 · The feed that read everything
track: The Scale Chronicles
date: 2026-12-15
summary: A photo contest brings 40 requests per second to Sangam's small social network. A feed query that reads every post overloads the database. Then a quick emergency index stops the whole site for 44 seconds.
---

Sangam is a small social network run by four engineers in Kolkata. This chapter shows how a query that was fast on day one can slowly become a problem.

## Learning objectives

After reading this page, you'll be able to:

- Read a query plan and spot work that grows with the whole table.
- Choose an index that matches a query.
- Explain how to build an index without blocking writes.
- Use cursors to page through an endless list.
- Decide which slow tasks to move out of a request.

## In short

Here's the whole chapter in brief. An **index** is a lookup list that helps the database find rows fast.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Sangam is a small social network for photos and text. It is five months old. Four engineers in Kolkata run it.

- The home feed (the list of new posts) is one SQL query. It finds the people you follow, gets their posts and sorts them by time.
- The query was fast when the `posts` table was small. The table then grew eighteen times bigger. Nobody checked the query again.
- On the night of the **Aalo** photo-walk contest, feed traffic doubled.
- Every feed request now read all 360,000 posts.
- The four-core database ran out of CPU (processor power) at about 20 requests per second.
- A junior developer then added the missing index (a lookup list for fast search) in the normal way, under pressure.
- A plain `CREATE INDEX` blocks writes (changes to data). On Sangam, every like is a write to `posts`.
- Every app thread was stuck for 44 seconds.

The fix:

- add an index that matches how the query searches;
- build indexes `CONCURRENTLY` (without blocking writes), with a lock timeout (a maximum waiting time);
- use cursor pagination (load the next page from the last post seen);
- move slow push notification calls out of the user's request.

| Scale card | |
|---|---|
| Users | 4,200 registered, 1,600 daily active |
| Peak RPS | 40 API requests per second, plus 60 photo requests per second |
| Data | 2.1 GB database, about 91 GB of photos |
| Latency target | p95 under 500 ms (informal, unmet) |
| Monthly cost | about $340 (illustrative) |

> **Related tracks:** [Composite column order](#db-indexing/h-composite-column-order-what-an-index-can-seek-on) explains why `(author_id, created_at)` and not the reverse. [CREATE INDEX CONCURRENTLY and how it fails](#db-schema-migrations/h-create-index-concurrently-and-how-it-fails) covers the safe build. [Pagination with cursors](#sd-case-news-feed/h-deep-dive-4-pagination-with-cursors) covers cursor design for feeds.

## Words you need

| Word | Simple meaning |
|---|---|
| RPS | Requests per second |
| p95 | 95 out of 100 requests are faster than this time |
| Latency | How long the user waits for an answer |
| Thread | A worker in the app that handles one request at a time |
| Feed | The list of new posts on the home screen |
| Index | A lookup list that helps the database find rows fast |
| Sequential scan | The database reads every row in the table |
| Lock | "I am using this table. Some others must wait." |
| Pagination | Showing results one page at a time |
| Cursor | A marker for the last item you saw |
| Queue | A waiting line of jobs, done later by another program |
| Push notification | A message that pops up on a phone |
| Little's law | Busy threads = requests per second × seconds each one takes |
| Timeout | The longest time something may wait or run |
| Fan-out | One action that creates work for many users or places |

## Meet the cast

These are the people you'll follow in the Sangam season.

| Name | Role | Defining trait |
|---|---|---|
| **Kalyani Verma** | CEO and co-founder | Led products at a news company. Thinks in headlines. Always asks *"What does the user see?"* Her mother, "Ma", uses Sangam the most and reports bugs the fastest. |
| **Ramesh Bose** | CTO and co-founder | Built `adda`, a Rails monolith (one single app), in eight weeks. Likes simple, proven technology. Admits the shortcuts he took. *"Boring is a feature."* Hums Rabindrasangeet (Tagore's songs) during deploys. He stops humming when something is wrong. |
| **Lalita Krishnan** | Staff Engineer, joined three weeks ago | Came from a large messaging company. Calm and good with numbers. Draws everything on napkins and keeps them in a folder. *"Every feature is a fan-out problem wearing a hat."* (She means fan-out hides inside every feature.) |
| **Kishore Das** | Junior Developer, eight months out of college | Curious and brave. Has a notebook called **"The Why Book"**. Asks the question everyone else skipped. |
| **Keerthi Shetty** | On-call SRE (keeps the site running) | Stays calm and uses dry humour. Follows the written steps in incidents. Drinks tea from an old steel flask. *"Graphs before guesses."* Her rubber duck is called **Duckworth**, after the cricket rain rule. |
| **Gauravi Saxena** | Head of Trust and Safety (from Chapter 3) | Used to lead policy work. *"Safety is not a feature flag."* (Safety cannot be switched off.) |
| **Sharan Ahuja** | Film star (Chapter 5) | Ninety million followers. Polite, but hard to predict. |

## 1 · The scene and the scale numbers

It's a rainy evening and a photo contest is open. Note how small Sangam still is.

**Saturday, late August, 18:00. Salt Lake Sector V, Kolkata.**

It is raining outside Sangam's small office. A projector shows a Grafana board (live graphs) on the wall. Next to it, Ramesh has written **"DEBTS"** on a whiteboard, with four lines under it.

These are known shortcuts to fix later. Keerthi has added a small fifth line: *"Days since last fan-out incident: 0"*. Nobody has asked her yet what a fan-out incident is.

Tonight is **Aalo**, Sangam's first photo walk between colleges. Students from a dozen colleges have walked around North Kolkata with their phones all afternoon. From 18:00 they post photos with the tag #AaloWalk.

Voting closes at 21:00, and the most liked photo wins. A college festival committee has promoted it all week. The prize is a mirrorless camera that Kalyani bought with her own money.

Kalyani is standing. She always stands during a live launch. "What does the user see?"

"Sometimes a loading spinner," says Keerthi, still looking at her flask. "p95 is 650 milliseconds on a normal evening. Tonight is not a normal evening."

Ramesh is humming. That is a good sign. Lalita has a napkin with one number circled on it: **93**. This is how many accounts the average user follows. She has not said why it matters.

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

**The business goal.** The festival committee represents twelve colleges. If Aalo works, they will make Sangam the official app for the winter festival season. If it fails, they have politely told Kalyani that there are other apps.

**The traffic jump that is coming.** A normal evening peaks at 12 requests per second. Tonight every participant and their friends will refresh the feed all evening to follow the vote. Kalyani guesses "three or four times normal". Lalita writes 40 on the napkin.

## 2 · The architecture before it breaks

This is the whole app as it was first built. Follow how the home feed is loaded.

Ramesh built `adda` in eight weeks. The name comes from the long, lively talks over tea in Kolkata. For 12 requests per second it is a perfectly good system. Each shortcut on the whiteboard saved time on purpose, and each one is written down.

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

**The busiest path: opening the home feed.**

1. The app calls `GET /feed?page=0`. nginx (the web server in front) passes it to one of 20 Puma threads.
2. `adda` runs one SQL query. It joins `follows` to `posts`, sorts newest first and returns 20.
3. Rails returns 22 KB of JSON (6 KB gzipped, which means compressed).
4. Each photo box calls `GET /media/:id`. Rails reads the photo from object storage (cloud file storage) and sends it on. It uses the same threads.
5. Endless scrolling asks for `page=1`, `page=2` and so on. This uses `OFFSET page × 20`.

**The like path.** `POST /posts/:id/like` does three things:

- adds a row to `likes`;
- runs `UPDATE posts SET like_count = like_count + 1`;
- calls the push provider *inline* (while the user waits).

In Sangam's measurements the push call takes about 350 ms. So one like takes about 420 ms.

Here is the feed query, exactly as it was released in month one:

```sql
-- adda/app/models/feed.rb, via find_by_sql
SELECT p.* FROM posts p
JOIN follows f ON f.followee_id = p.author_id
WHERE f.follower_id = :uid
ORDER BY p.created_at DESC
LIMIT 20 OFFSET :offset;   -- offset = page x 20; infinite scroll
```

And these are the indexes it could use:

```sql
\d posts     -- Indexes: "posts_pkey" PRIMARY KEY, btree (id)
\d follows   -- Indexes: "follows_pkey" PRIMARY KEY, btree (id)
             --          "index_follows_on_follower_id" btree (follower_id)
```

`follows` can quickly answer "who do I follow?". `posts` can only find a post by its ID. To find "the latest posts by these 93 authors", PostgreSQL must read every post, keep the matching ones and sort them. In month one that took 9 ms. Nobody ran `EXPLAIN` again.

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

> **Aha!** For a busy query, do not ask "is it fast?" Ask "what does its cost grow with?" This cost grew with the whole `posts` table. So it was sure to fail one day. The only question was which night.

## 3 · The mistake and the war room

Voting opens and the app slows down. You'll see the mistake, the timeline and the war room.

### The mistake

The feed was released without an index on `posts(author_id, created_at)`. At 20,000 rows, reading the whole table took 9 ms. The table grew eighteen times bigger and nobody ran `EXPLAIN` again. There was no habit of checking, no `pg_stat_statements` (a tool that records query times) and no alert for a slow feed.

Three other shortcuts made it worse. Each one was reasonable on its own.

- Inline pushes held a thread for about 350 ms for each like.
- Each photo held a thread for about 120 ms.
- PostgreSQL's `statement_timeout`, `lock_timeout` and `idle_in_transaction_session_timeout` were still at the default of 0. That means "wait forever".

**The second mistake happened during the incident.** At 20:47, Ramesh asked Kishore to "just add the index". Kishore ran a normal Rails migration (database change script) with a plain `add_index`. A plain `CREATE INDEX` still allows reads. But it blocks every `INSERT`, `UPDATE` and `DELETE` until the build ends.

Kishore had read that reads continue. Nobody had ever written down two facts:

- **every like on Sangam is an `UPDATE` to `posts`**, because of the like counter;
- blocked writes wait inside Puma threads.

This was not Kishore's fault. The system let anyone change the live database from a laptop. There was no lock timeout, no automatic code check and no review. Every Sangam migration had been run this way. His command was just the first to hit the gap.

### Live incident timeline

| Time | Event |
|---|---|
| 18:00:00 | Aalo voting opens. 14 RPS. Kalyani posts the contest banner. |
| 19:42:10 | Traffic reaches 21 RPS. Database CPU reaches 100% and stays there. |
| 19:44:30 | **Alert:** `PG CPU > 90% for 2m`. It is Keerthi's only alert. Feed p95 is 2.8 s. |
| 20:05:00 | 33 RPS. Feed p50 (half are faster) is 6.2 s. Students post on another network: "Sangam stuck on the loading spinner, voting is rigged". |
| 20:11:40 | Kalyani: "Ma says the feed is empty and she can't like Kishore's cousin's photo." |
| 20:18:00 | Keerthi opens `#inc-aalo`. `pg_stat_activity` shows 38 active database connections. Nearly all run the feed query. |
| 20:26:15 | A false clue is checked: the photo proxy. The network card carries 202 Mbit/s of 1 Gbit/s. |
| 20:34:00 | Lalita runs `EXPLAIN (ANALYZE, BUFFERS)`. Result: `Seq Scan on posts`, 39,600 buffers, 312 ms. |
| 20:41:00 | **Peak: 40 RPS.** nginx returns error 504 (too slow) for 12% of requests. |
| 20:44:30 | **The CEO steps in:** "The fest committee says if voting breaks they move to another app *tonight*. Can we extend voting? Can we just… buy a bigger database?" |
| 20:47:00 | Ramesh: "Add the index." Kishore runs the migration. |
| 20:47:03 | The `CREATE INDEX` gets its lock on `posts`. Every like and comment starts to wait behind it. |
| 20:47:06 | All 20 Puma threads are waiting on `Lock: relation` (a table lock). nginx returns 502 (no answer) for everything. |
| 20:47:20 | Keerthi: "Good news, DB CPU is down. Bad news, so is everything else." Duckworth is placed on Kishore's keyboard. |
| 20:47:47 | The index build ends after 44 s. Threads become free. Feed query 4.1 ms. Database CPU 9%. |
| 20:52:00 | Feed p95 is 210 ms. Kalyani extends voting to 21:30 and posts an apology with a photo of Duckworth. |
| 20:55:00 | Phase A begins: `statement_timeout`, push queue, scroll limit. |
| 21:30:00 | Voting closes. 2,960 votes in the last ten minutes, with zero errors. |

### The war room

```plaintext
#inc-aalo (created 20:18 by keerthi.shetty)

[PagerDuty] TRIGGERED  #3  sangam-pg-prod
  PG CPU > 90% for 2m      current: 100%   (4 vCPU)
  since: 19:44:30          assigned: keerthi.shetty
  escalation policy: none configured  (you are the policy)

keerthi.shetty    20:18  Incident open. I'm IC (incident lead). Graphs before guesses.
                         DB CPU 100% since 19:42. iowait (waiting for disk) 1%,
                         so it's CPU, not disk. App VMs 34% CPU. Puma threads 20/20 busy.
ramesh.bose       20:19  Traffic is 3x normal. Is it just... load?
keerthi.shetty    20:19  3x traffic shouldn't mean 30x latency.
kishore.das       20:20  why would the DB be the problem if the app servers are idle?
lalita.krishnan   20:20  Because the app servers are idle *waiting for the DB*. Threads busy, CPU low.
                         That is what a slow dependency looks like.
keerthi.shetty    20:22  pg_stat_activity: 36 of 38 active are the feed query. Using CPU, not waiting.
ramesh.bose       20:24  Could be the photo proxy. 60 photo req/s through Rails, that's a lot of bytes.
keerthi.shetty    20:26  Checking. Network card 202 Mbit/s of 1 Gbit/s. Turning media.proxy off for 2 min.
keerthi.shetty    20:30  Photos off 2 min. DB CPU: 100%. Feed p50: 6.4s. Not the cause. Photos back on.
lalita.krishnan   20:34  EXPLAIN (ANALYZE, BUFFERS) for a user who follows 93:
                         Seq Scan on posts, rows=360000, shared hit=39600, 312 ms.
                         Every feed request reads the whole posts table. 4 cores / 0.31s = 13 feeds/s.
                         We need 26.
kishore.das       20:35  so the DB isn't slow, it's doing exactly what we told it to??
lalita.krishnan   20:35  Yes. That's the worst kind of slow.
kalyani.verma     20:44  The fest committee says if voting breaks they move to another app TONIGHT.
                         Can we extend voting? Can we just... buy a bigger database?
ramesh.bose       20:45  A bigger server needs a failover (switch to a new server).
                         That is minutes of downtime, right now.
                         The index is the fix. Kishore, add posts(author_id, created_at desc).
kishore.das       20:46  on it. migration written. running.
keerthi.shetty    20:47  ...all 20 threads just went to Lock: relation. 502 errors everywhere.
kishore.das       20:47  oh no. the docs said reads continue??
lalita.krishnan   20:47  Reads do. Likes don't. Every like updates posts.like_count.
                         Don't cancel it. If we cancel, we had the outage and got nothing.
keerthi.shetty    20:47  Good news, DB CPU is down. Bad news, so is everything else.
keerthi.shetty    20:47  [photo: a yellow rubber duck sitting on Kishore's keyboard]
ramesh.bose       20:47  that's my fault. I said "just".
keerthi.shetty    20:48  Index done 20:47:47. Threads becoming free. Feed query 4.1 ms. DB CPU 9%.
kalyani.verma     20:52  Voting extended to 21:30. Apology posted. With the duck.
keerthi.shetty    20:53  Harm stopped. Not fully fixed. Nobody runs a migration
                         until Lalita and I say yes.
```

Ramesh stopped humming at 20:19. He started again at 20:49.

## 4 · Live debugging

The team first finds which resource is full. Then they look inside the database.

A **query plan** is the database's report of how it ran a query.

Most of this happened between 20:18 and 20:44. The next morning, Keerthi wrote it down again in order.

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

`pool_capacity: 0` means every thread is busy. `backlog: 19` means 19 requests are waiting for a thread. App CPU is low because the threads are waiting for PostgreSQL, not calculating.

The database is short of **CPU**, not disk. Only 40 read IOPS (disk reads per second) and 1% iowait show that all the data is already in memory.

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

36 of the 38 active backends (database worker processes) run the feed query. They have no wait event, so they are using CPU, not waiting. 36 queries share four cores, so each gets about a ninth of a core.

A 310 ms query then takes nearly 3 s, even before any wait for a Puma thread.

### Step 3 · The plan

Lalita picked a real user who follows 93 accounts (the average). She ran the plan on the primary (main) database with a read-only role.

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

Read it from the bottom up.

- Finding the 93 followed accounts is cheap.
- Then PostgreSQL reads **every page of `posts`**, all 39,600 of them. It reads them from memory ("hit", not "read"). So the disk was quiet and the CPU was not.
- The hash join (a way to match two lists) keeps 8,117 rows (2.3%).
- The sort returns 20.

The database works through the whole table to return 20 rows. That is the bug.

### Step 4 · How often does this happen?

```sql
SELECT relname, seq_scan, seq_tup_read, idx_scan
FROM pg_stat_user_tables WHERE relname IN ('posts', 'follows');

 relname | seq_scan |  seq_tup_read   | idx_scan
---------+----------+-----------------+----------
 posts   |  1904417 | 412906551230    |  9811204
 follows |       12 |       2804311   | 21944018
```

`posts` has been read from start to end 1.9 million times. Its 9.8M index scans are all on the primary key (the ID). There has never been a way to find posts by author.

### Step 5 · Little's law on the threads

Lalita turned the napkin over. "Even with a healthy database, how close are we to running out of threads?"

Little's law: busy threads **L = λ × W**. That is the number of requests per second, times the seconds each request holds a thread. She used the *normal* time for each route (URL type).

| Route | Rate (per s) | Time per request W | Busy threads |
|---|---|---|---|
| Feed | 26 | 0.36 s (0.31 DB + 0.05 Ruby) | 9.4 |
| Photos (proxied) | 60 | 0.12 s | 7.2 |
| Likes (inline push of about 350 ms) | 4 | 0.42 s | 1.7 |
| New posts | 1.2 | 0.50 s | 0.6 |
| Comments | 0.8 | 0.45 s | 0.4 |
| Post and profile views | 8 | 0.08 s | 0.6 |
| **Total** | | | **19.9 of 20** |

"Even with a healthy database, tonight needs 19.9 of our 20 threads," Lalita said. "If the database slows even a little, the waiting line starts to grow and never stops."

> **Wait, why this?** *"Why not just upgrade the database to 16 cores? Kalyani asked, and it's a button in the console."* — Kishore
>
> **Reasoning and trade-offs:**
> - **Do the maths.** 16 cores ÷ 0.31 s = 51.6 feeds per second. That is about 79 RPS in total. The peak is 40 RPS. So you pay four times the database cost for two times the spare room.
> - **The problem stays.** A full scan grows with the table. The big server would only be enough for a few weeks. With an index, cost grows with what one user follows.
> - **It is not instant.** Resizing a managed database usually means a failover. That is minutes of errors in the middle of the contest.
> - **It does not fix the threads.** 19.9 of 20 are busy even with a healthy database.
> - **When a bigger server is the right choice:** when you cannot change the query (another company's app). Also when you need a fix in hours but the real one needs days, or when the query plans are already good. Buying time is fine. Just know it is not a fix.

### Step 6 · During the index build: the lock queue

At 20:47:06 everything stopped. Keerthi's second terminal recorded this.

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

The migration's `ShareLock` allows reads. But it clashes with the `RowExclusiveLock` that every `INSERT`, `UPDATE` and `DELETE` needs.

- So likes and posts wait, each inside a Puma thread.
- At 6 writes per second, the 20 threads fill in about 3.3 seconds.
- Then reads have no thread either.
- nginx returns 502 for everything, even for feeds that could have read the table with no problem.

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

At 20:24, before anyone had read the plan, Ramesh suspected the photos. They were the biggest data going through the app, and a known shortcut. Keerthi checked three things.

```plaintext
adda-vm-1 · 20:26
  NIC tx           101 Mbit/s of 1 Gbit/s  (10%)
  /media p50       118 ms   p99 190 ms    (flat since 18:00)
  /feed  p50     6,200 ms   p99 14 s      (rising since 19:42)
both VMs together: 202 Mbit/s, about 20% of one NIC's capacity
```

1. **Bandwidth (network traffic).** 202 Mbit/s across both VMs. Each network card is at 10%.
2. **Latency pattern.** Photo time stays at about 120 ms while feed time grows fast. The part that is overloaded gets slower first.
3. **The test.** At 20:28:40 photos were turned off for two minutes with a feature flag (an on/off switch). Database CPU stayed at 100%.

**Photos were not the cause.** But they still have a real cost: 7.2 of 20 threads are busy copying bytes. Keerthi wrote on the whiteboard: "Photos: guilty of waste, innocent of tonight."

### The root cause

At 20:30 all four database cores were full. The team later replayed the traffic on a copy of the database, with `pg_stat_statements` on, to see what used the CPU:

| Consumer | Cores | Share |
|---|---|---|
| Feed query (sequential scan of `posts`) | 3.71 | 93% |
| Likes and comments (including `like_count` updates) | 0.15 | 4% |
| Post and profile views | 0.10 | 2.5% |
| Autovacuum and other | 0.04 | 1% |
| **Total** | **4.00** | **100%** |

**The proof chain:**

1. The feed query uses about 310 ms of CPU, because it reads all of `posts`. Four cores can run 4 ÷ 0.31 = 12.9 per second.
2. Feeds are 65% of traffic. So the database is full at about 20 RPS. CPU reached 100% at 21 RPS.
3. At the peak, feeds needed 26 × 0.31 = 8.06 cores. That is 2.0 times what the server has.
4. There were almost no spare threads (19.9 of 20 busy). Every Puma thread waited on the database and nginx returned 504.
5. Then the plain `CREATE INDEX` blocked every write for 44 s. This filled every thread and turned 504 errors into 502 errors for everything.

The traffic was the test. The query failed it.

## 5 · The two-phase fix

Phase A gets the site working again. Phase B makes the feed cost depend on each user, not on the whole table.

> [!IMPORTANT]
> Build indexes with `CONCURRENTLY` and set a `lock_timeout`, so writes aren't stuck behind the build.

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 20:47 | Index `posts(author_id, created_at DESC)` built (the plain way, by accident) | A full outage of 44 seconds. The team learned from it and wrote migration rules the next day. |
| 20:55 | `statement_timeout = 3s` for the app's database role (user account) | Two admin reports that take 8 s now fail. They must move to another role or a replica (copy of the database). |
| 20:58 | Inline pushes switched off with a feature flag. Waiting pushes are saved in a `pending_pushes` table. A cron loop (timed job) sends them every minute. | Pushes can be up to 5 minutes late. It is a home-made queue that nobody wants to keep. |
| 21:05 | Endless scroll stops at page 10 | Heavy users cannot scroll back more than 200 posts. Three complaints by Monday. |
| 21:10 | Voting deadline moved to 21:30 | The business loses some trust. Kalyani explains it in the festival committee's group chat. |

Keerthi applied this emergency setting from the console:

```sql
-- 20:55: no app query may run longer than 3 s; admin work uses a separate role
ALTER ROLE adda_app SET statement_timeout = '3s';
ALTER ROLE adda_app SET idle_in_transaction_session_timeout = '30s';
-- new sessions pick these up; Puma restarted worker by worker at 20:57
```

And the push switch, in `adda`:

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

Pushes now happen outside the request. A like takes about 35 ms instead of 420 ms. This frees 1.5 threads at tonight's like rate, and many more on a night with more likes.

### Phase B · The permanent fix

Lalita wrote the design on four napkins. Kishore typed it up.

**Design goals:**

- feed cost grows with what one user follows, not with `posts`;
- no database structure change blocks writes for more than a few seconds;
- page 40 costs the same as page 1 and never repeats a post;
- no request thread waits for another company's service;
- photo bytes do not pass through Rails;
- every slow query can be seen and has a time limit.

**1. Indexes, built the right way.** The emergency index is replaced by one that also supports the cursor tie-break (a second sort key for equal times). It is built `CONCURRENTLY`, with a lock timeout.

- `CONCURRENTLY` reads the table twice and waits for open transactions. So it is slower, but it never blocks writes.
- It cannot run inside a transaction block. This is why the code has `disable_ddl_transaction!`.
- If it fails half-way, it leaves an `INVALID` (broken) index. Writes still update it. So the migration must delete it before trying again.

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

The `follows` indexes work in both directions: "who do I follow" and "who follows me". The second one matters more than anyone knows yet. Kishore also wrote an automatic check, `duckworth_check.rb`. It runs in CI (automatic tests on each change) and rejects unsafe migrations.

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

**2 and 3. A feed query with a limit on its work, using keyset pagination.**

- A plain join still reads every post by every followed account, and then sorts.
- With `LATERAL` (a small sub-query for each followed account), each account gives at most 20 index entries, newest first.
- That is at most 93 × 20 = 1,860, however big `posts` becomes.
- OFFSET is replaced by a cursor: the `(created_at, id)` of the last post seen.
- It is encoded in base64, so the app just stores it and sends it back.
- The `id` decides the order when two posts have the same time. A fixed order keeps pages stable.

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
> - **OFFSET still does the work.** The database builds the skipped rows and then throws them away. Page 40 is `OFFSET 780 LIMIT 20`: 800 rows to return 20. Keyset costs the same on every page.
> - **OFFSET shows the wrong posts.** Say 15 new posts arrive while you read page 1. Page 2 then starts with 15 posts you have already seen. Deleted posts make you miss some. "Older than this exact post" does not move.
> - **The cost of the change:** the app must store a cursor, and "jump to page 37" is no longer possible. Nobody jumps to page 37 of a feed.
> - **When OFFSET is the right choice:** small admin lists that do not change much, where someone really wants page N. For example, a moderation (review) list with a few thousand rows.

**4. Pushes moved out of the request, properly.** Sidekiq (a background job tool) replaces the cron trick. It uses a small Redis (fast in-memory store) only as a queue. The job is idempotent (safe to repeat) for each pair of `(event_id, device_id)`.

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

This is "at-least-once": the push is sent one or more times. If the job crashes after `deliver` but before saving the receipt, the user gets one push twice. That is fine for a like. A like drops from 420 ms to 35 ms.

**5. Photos come straight from object storage** through signed URLs (links that stop working after a time). A smaller 1,080-pixel copy for the feed (about 120 KB) is made at upload. A CDN (servers close to users that keep copies) arrives in Chapter 2.

**6. Safety limits.**

- `statement_timeout` 3 s and `idle_in_transaction_session_timeout` 30 s for the app role.
- `pg_stat_statements` turned on (check your provider's docs for how).
- An alert when feed p95 is above 500 ms.
- A weekly ten-minute review of the plans of the top five queries.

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

The new like path, from start to end:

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

**Practice test results.** A k6 load test (fake traffic) ran at **120 RPS**, three times the Aalo peak.

- Feed p95: **85 ms**.
- Database CPU: **14%**.
- **6 of 20** Puma threads busy.

In the middle of the test, Kishore ran a `CREATE INDEX CONCURRENTLY` on `comments`. There were zero lock waits and zero errors. He put Duckworth on his own keyboard, this time as a prize.

## 6 · Wait, why this? Rapid-fire questions

The team asks about queues, caches and splitting the app.

### Q1. Why queue pushes instead of just making the push call asynchronous in a background thread?

*Asked by Kishore.*

**Reasoning and trade-offs:** A thread inside the Puma process is cheap and needs nothing new. But it dies when the process dies. Every deploy or crash silently loses the pushes not yet sent, and nobody can count them.

A queue gives you:

- **retries** with longer waits each time, when the provider has errors;
- **back-pressure** (jobs wait in Redis, not in Puma threads);
- **visibility** (you can watch the queue length and set an alert on it).

The cost is running a Redis and a worker program, which is real work for four people. A background thread is the right choice for small extra tasks you can afford to lose, such as an analytics signal or filling a cache.

### Q2. Why set `lock_timeout` on every migration, instead of just running migrations at night?

*Asked by Keerthi.*

**Reasoning and trade-offs:** A social network is not quiet for long. Students stay up until 2 a.m. As users spread out, one person's night is another person's evening. Night also does not change how locks work.

A DDL (database structure change) that waits for a lock joins the lock queue. Every later query on that table waits behind it. `lock_timeout = '3s'` makes the DDL give up, so it does not block everyone.

The cost is that a deploy can fail and must try again. A planned maintenance time is the right choice when the business truly accepts downtime: internal tools, batch systems, or an announced Sunday time slot.

### Q3. Why not cache the feed in Redis now, while we're adding Redis anyway?

*Asked by Lalita, arguing against herself.*

**Reasoning and trade-offs:** With the index, a feed costs about 4 ms. 26 per second is about 0.1 cores, or 2.6% of the database. There is nothing to save.

A cache (stored copy of results) would bring new work, a month too early:

- removing old data after new posts, deletes and unfollows;
- a second copy of the truth to keep correct;
- choosing memory size, and handling an empty cache at start.

Fix the query before you hide it. A cache is right when reads are too many for one database even with good plans, or when storing an expensive result is worth it. That is Chapter 2.

### Q4. Why keep the monolith at all? Wouldn't a separate feed service have isolated this?

*Asked by Ramesh, who wanted to hear the case against his own code.*

**Reasoning and trade-offs:** The problem was a missing index, not a missing boundary between services. A separate feed service with the same query on the same database fails the same way, plus one more network step.

Four engineers cannot run six services. Splitting turns calls inside one program into network calls that can partly fail. The single app needs discipline inside it: timeouts, background jobs for extra tasks, and query plan reviews.

Separate services are right when teams block each other's releases. They are also right when one kind of work must grow or fail alone, so that it cannot take everything else down. Remember that last sentence. It is Chapter 3.

## 7 · The cliffhanger

The contest ends well. Then a new kind of growth appears.

**Three weeks later. A Tuesday, 11:40.**

Aalo ended well. The winning photo showed a tram depot in the evening, and the festival committee signed. Kalyani put the Duckworth photo in a frame next to the DEBTS whiteboard.

Kishore is looking at Keerthi's new dashboard. It shows where Puma spends its thread time.

```plaintext
adda · Puma thread-time by route (24h)
  GET /media/*           61%   <- photos still proxied on old app versions (38% of installs)
  GET /feed               22%
  POST /likes              6%
  other                   11%
follows per user          93 -> 101 (+9% week on week)
sidekiq push queue p99    4.2 s
```

Two lines worry him. Photos still use 61% of thread time, because 38% of installed apps have not updated. And the average user now follows 101 accounts, up 9% in a week.

In the Why Book he writes: *"Why does follows-per-user matter if the feed is indexed?"* After a minute he adds: *"Because every follow is another index probe on every feed load."* (An index probe is one lookup.) Lalita walks past and taps the line. "Keep that one."

Then Kalyani walks in, holding her phone up high like a prize.

> **Kalyani:** "**Utsav Bangla.** Thirty-eight colleges across West Bengal, Odisha and Assam. Their festival network wants Sangam as the official app for the whole season. Opening night is in February, and they expect **150,000 signups in the first two weeks**."

Kishore does the maths on the back of the Why Book. 4,200 users would become more than 150,000, which is 36 times more. Feed loads would go from tens per second to thousands, on one 4-core database. Keerthi slowly refills her flask.

Ramesh has been humming at his desk all morning. Now he stops.

**→ Next: [Chapter 2 · My Post Disappeared](#sc-s3-c2)**

## The maths, step by step

This section works out query cost, traffic and busy threads.

This section shows how every number in this chapter is worked out. Money figures belong to the story and are illustrative.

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

- Measured: about **310 ms of database CPU** (312 ms to run, with all pages in memory).
- Normal evening: 12 RPS × 0.65 = 7.8 feeds/s.
- 7.8 × 0.31 s = **2.42 cores**.
- 2.42 ÷ 4 = **60%** of the database.

**5. Where the database saturates.**

- Four cores ÷ 0.31 s per feed = at most **12.9 feeds per second**.
- Total traffic at that point: 12.9 ÷ 0.65 = 19.85, **about 20 RPS**.
- The CPU reached 100% at 19:42:10, at 21 RPS. This matches.

**6. Tonight's demand.**

- 26 feeds/s × 0.31 s = **8.06 cores** needed.
- 8.06 ÷ 4 = **2.0 times** what the server has.
- When the database is full, the feed gets 3.71 cores.
- So it finishes 3.71 ÷ 0.31 ≈ 12 feeds per second while 20 or more arrive.
- The rest wait in line. The line grows until timeouts remove requests.

**7. After the index.**

- About 4 ms per feed query. 26 × 0.004 = **0.104 cores**.
- 0.104 ÷ 4 = **2.6%**.
- User traffic in total: 0.10 (feed) + 0.15 (likes and comments) + 0.10 (views) = 0.35 cores.
- 0.35 ÷ 4 = 8.75%, **about 9%**. This is the figure on the dashboard at 20:47:47.
- Autovacuum (the database's automatic cleanup) adds its 0.04 cores now and then.
- The feed query is faster by 310 ÷ 4 ≈ **78 times**.

**8. Little's law on the threads (L = λ × W).**

- Feed: 26 × 0.36 = 9.36 ≈ **9.4**.
- Photos: 60 × 0.12 = **7.2**.
- Likes: 4 × 0.42 = 1.68 ≈ **1.7**.
- Posts: 1.2 × 0.50 = **0.6**.
- Comments: 0.8 × 0.45 = 0.36 ≈ **0.4**.
- Views: 8 × 0.08 = 0.64 ≈ **0.6**.
- Sum of the rounded values: 9.4 + 7.2 = 16.6; + 1.7 = 18.3; + 0.6 = 18.9; + 0.4 = 19.3; + 0.6 = **19.9 threads**. (Without rounding: 19.84.)
- Capacity: 2 VMs × 2 workers × 5 threads = **20**. So 99.5% are in use.
- After Phase B, photos and all inline pushes leave the request.
  - Feed 26 × 0.045 = 1.17.
  - Likes 4 × 0.035 = 0.14.
  - Posts 1.2 × 0.15 = 0.18.
  - Comments 0.8 × 0.08 = 0.06.
  - Views 0.64.
  - Total: about **2.2 threads at the Aalo peak**.
- The 120 RPS practice test is three times that rate, so about 6.6 threads. k6 measured 6 busy threads.

**9. The index-build outage.**

- Writes arrive at 6 per second. A plain `CREATE INDEX` blocks them for about 44 s.
- Threads fill in 20 ÷ 6 = **3.3 seconds**.
- Write requests that arrived during the build: 6 × 44 = **264**. Most waited inside nginx or timed out in the app. The 20 inside Puma waited for the lock.
- After 3.3 s no new request, read or write, can get a thread. So the site is down for the other 40.7 s. Users see about **44 s** of outage in total.

**10. The 16-core alternative.**

- 16 ÷ 0.31 = **51.6 feeds per second**.
- 51.6 ÷ 0.65 = **79 RPS** in total.
- The peak is 40 RPS. 79 ÷ 40 ≈ **2 times** spare room, for a database about 4 times the size and cost.

**11. OFFSET against keyset.**

- With OFFSET, page p (counting from 0) builds (p + 1) × 20 rows.
- Page 40 as people count it (p = 39) is OFFSET 780: **800 rows built, 20 returned**.
- With keyset and LATERAL, each followed account gives at most 20 rows. So there are at most 93 × 20 = **1,860 index entries**, the same on every page. The final sort keeps 20.

**12. Cost (illustrative).**

- Two app VMs about $90 (illustrative).
- Managed PostgreSQL about $190 (illustrative).
- Object storage, bandwidth and backups about $60 (illustrative).
- Total: **about $340 a month (illustrative)**.

**13. The growth at the end of the story.** 101 ÷ 93 = 1.086, so **+9%** follows per user in a week. Utsav Bangla's 150,000 signups in 14 days is about **10,700 a day**.

## In plain English

The same problem is told as a librarian without a card catalogue.

A student asks the college librarian, "What is new from my 93 favourite authors?" The library has no card catalogue. So she walks along every shelf, checks the author of every book and sorts the matching ones by date.

With 20,000 books that takes a minute. With 360,000 it takes all afternoon. When 26 students ask at once, the line goes out of the door.

The index is a card catalogue sorted by author, then date. She opens 93 drawers and takes the newest cards from the front of each. She is done in seconds. Keyset pagination is the student saying "cards older than this one, please", not "skip the first 780".

Where this comparison fails: writing a real card catalogue does not lock the library. A plain `CREATE INDEX` does lock it, for writers. Readers can still look, but nobody can return a book until it is finished. On Sangam every like counts as returning a book.

## Edge cases and exceptions

These are the cases where the fix needs extra care.

- **`CREATE INDEX CONCURRENTLY` can fail half-way.** It leaves an `INVALID` index that writes still update. Find it (`pg_index.indisvalid = false`), delete it and try again. It is also slower: two reads of the table, plus waiting for open transactions.
- **`lock_timeout` makes deploys fail sometimes on busy tables.** The release process needs to retry, and alert if it keeps failing.
- **The LATERAL feed grows with follows.** It does one index lookup per followed account. That is nothing at 93 and a lot at 5,000. Then you need timelines built in advance (Chapter 2).
- **Keyset cannot jump to page N.** Admin tools that need this keep OFFSET, with a limit.
- **`statement_timeout` also stops slow work that is valid.** Reports and backfills (filling in old data) need their own role, best on a replica.
- **The push queue is only as safe as its Redis.** That is fine for likes. A password-reset email needs a queue that never loses data, or an outbox (messages saved in the database first).
- **Signed photo URLs expire.** Apps left open for a long time must get new ones. URLs that differ per user also cache badly on a CDN (Chapter 2's problem).
- **Old app versions keep the old behaviour.** 38% of installs still get photos through Rails. Server fixes need a minimum supported app version.

## How to use this in an interview

Here's how to explain feed queries and safe index builds in an interview.

Many "design a news feed" interviews start like this for the first ten minutes. Interviewers want to see if you think about how data is read, or just add a cache straight away.

**Things to say:**

1. "Before I add any new part, I would look at the query plan for the busiest query. If feed cost grows with the whole posts table, it will fail at some size. I want cost to grow with what one user follows."
2. "The index should match how we search. First filter on `author_id`, then sort on `created_at`, with `id` to break ties so cursors stay stable."
3. "For endless scrolling I would use keyset pagination, not OFFSET. Each page costs the same. New posts do not cause repeats or gaps."
4. "Slow work that is not essential, like pushes, moves out of the request into a queue. The queue retries, and the jobs are safe to repeat."
5. "I build indexes on busy tables concurrently, with a lock timeout. A blocked structure change can use up all threads and stop the whole app."

| Red flag | Strong answer |
|---|---|
| "Add Redis in front of the feed" before reading the plan | "Let me check the plan first. A missing two-column index makes this 78 times cheaper with no new systems" |
| OFFSET for endless scroll | Keyset cursor on `(created_at, id)`, which the client just stores. Same cost on every page |
| Changing the live database structure without `CONCURRENTLY` or `lock_timeout` | `CREATE INDEX CONCURRENTLY`, `lock_timeout`, a check for `INVALID` indexes, and an automatic check in CI |

**Bar-raiser follow-up:** *"Your feed now has an index and cursors. A user follows 3,000 accounts. What happens, and when do you stop building the feed at read time?"*

**Answer:** With LATERAL, each load does one index lookup per followed account. That is 3,000 lookups of up to 20 entries each. So about 60,000 entries are read to return 20 posts. That is fine for a few heavy users, not for many.

- "Fan-out on read" (collect posts when the user opens the feed) costs feed reads × follows per user.
- "Fan-out on write" (copy each new post to followers) costs posts × followers per author.

When reads are far more common, as on any social feed, you build each user's timeline when posts are written. Then accounts with millions of followers make writing expensive, so you mix both methods. Say where each limit is, and you have answered the next two questions too.

## Mini-challenges

Practise with these problems before you open the answers.

> **Mini-challenge:** Sangam's feed query uses 0.31 s of database CPU and the database has 4 cores. Feeds are 65% of all API traffic. The rest uses almost no database CPU. At what total API RPS is the database full? Now say Ramesh added the index, kept 4 cores, and the query takes 4 ms. What total RPS would fill the database with feed queries alone?

<details><summary>Answer</summary>

Four cores can run 4 ÷ 0.31 = 12.9 feed queries per second. Feeds are 65% of traffic. So the database is full at 12.9 ÷ 0.65 ≈ 19.9, **about 20 RPS**. This matches 19:42, when CPU reached 100% at 21 RPS.

With the index, 4 ÷ 0.004 = 1,000 feed queries per second. 1,000 ÷ 0.65 ≈ **1,540 RPS** in total. One index gives 77 times more room.

In practice, something else would fill up long before 1,540 RPS: likes updating `posts`, Puma threads or the photo proxy. That is the point. The weak spot moves from "the query" to "everything else", which is where you want it.

</details>

> **Mini-challenge:** During the plain `CREATE INDEX`, writes (likes, posts, comments) arrive at 6 per second. Each one waits for the 44-second build to end. Sangam has 20 Puma threads. How long until every thread is stuck? How many write requests arrive during the whole build? What would a `lock_timeout` of 3 s on the migration have changed?

<details><summary>Answer</summary>

Each blocked write holds a thread, so threads fill at 6 per second. 20 ÷ 6 = **3.3 seconds** to fill all 20. During the whole build, 6 × 44 = **264 write requests** arrive.

Only 20 can hold threads. The rest wait in nginx's queue or time out. Every read behind them finds no thread either.

`lock_timeout` would not have helped here. It limits how long the migration *waits to get* its lock, not how long it keeps it. The `ShareLock` was given at once.

`CREATE INDEX CONCURRENTLY` would have helped, because it never blocks writes. `lock_timeout` protects against a different problem: a DDL stuck behind a long transaction, with everyone waiting behind it.

</details>

> **Mini-challenge:** A user scrolls to page 40 of their feed with OFFSET pagination (20 posts per page, page 1 is OFFSET 0). How many rows does the database build for that page, compared with keyset? Also: between loading page 1 and page 2, 15 new posts arrive from people she follows. With OFFSET, what does she see at the top of page 2?

<details><summary>Answer</summary>

Page 40 is OFFSET (40 − 1) × 20 = 780, LIMIT 20. So the database builds **800 rows** and returns the last 20. Keyset goes straight to "older than the last post I saw" and reads **20** (at most 20 per followed account with LATERAL).

That is 40 times less, and the gap grows with every page.

The repeat bug:

- Page 1 showed the 20 newest posts, positions 1–20.
- 15 new posts arrive and take positions 1–15. The old ones move down.
- Page 2 is OFFSET 20, so it returns positions 21–40. These now hold old posts 6–25.
- Its **first 15 posts are ones she already saw** on page 1 (old 6–20).

A cursor that says "older than post X" does not move when new posts arrive. So it has no repeats.

</details>

## Check your understanding

1. **What does a plain `CREATE INDEX` block in PostgreSQL, and what does it allow?**

<details><summary>Answer</summary>

It blocks writes to the table for the whole build. `INSERT`, `UPDATE` and `DELETE` wait until it ends. Reads continue.

On Sangam, every like runs `UPDATE posts SET like_count = like_count + 1`, so likes are writes and they waited. Blocked writes held Puma threads. The 20 threads filled in about 3.3 s.

The site returned 502 for 44 s, even though reads were allowed.

</details>

2. **In the feed's `EXPLAIN (ANALYZE, BUFFERS)` output, which two lines prove that the query's cost grows with the whole table?**

<details><summary>Answer</summary>

`Seq Scan on posts p (rows=360000)` with `Buffers: shared hit=39600`. Every row and every page of `posts` is read for every request. The Hash Join then keeps only 8,117 rows (2.3%) and the sort returns 20.

Reading 360,000 rows to return 20 is a clear sign of a missing index. All "hit" and no "read" explains why the CPU was full but the disk was quiet.

</details>

3. **What happens if the `CREATE INDEX CONCURRENTLY` in Phase B fails half-way through because of a deadlock?**

<details><summary>Answer</summary>

It leaves an `INVALID` index. Queries ignore it, so you get no benefit. But every write still updates it, so you pay its cost. The migration should check `pg_index.indisvalid`, delete the broken index concurrently and try again. `CONCURRENTLY` cannot run in a transaction block, so the Rails migration uses `disable_ddl_transaction!`.

</details>

4. **What happens if Sangam keeps OFFSET pagination but the feed is now indexed, and a power user scrolls 200 pages deep?**

<details><summary>Answer</summary>

Page 200 is OFFSET 3,980, so the database builds 4,000 rows to return 20. One such user is not a disaster. But cost grows with each page, web crawlers (bots) do it again and again, and new posts move the pages, so users see repeats. This is why Phase A stopped scrolling at page 10.

</details>

5. **Kalyani asks for a bigger database instead of the index, "because it's a button". Which would you choose, and why?**

<details><summary>Answer</summary>

The index. Sixteen cores give about 79 RPS (16 ÷ 0.31 ÷ 0.65). That is about two times tonight's peak, for four times the database cost.

The scan cost also keeps growing with the table. A resize usually means a failover during the event. The index makes the feed about 78 times cheaper for good.

Choose a bigger server only when you cannot change the query, or need a fix in hours, not after a deploy.

</details>

6. **For pushes, would you choose a Sidekiq queue or an in-process background thread at Sangam's size, and why?**

<details><summary>Answer</summary>

A queue. A background thread dies with Puma and silently loses pushes on every deploy or crash. A queue gives retries with longer waits.

Jobs pile up in Redis, not in Puma threads. You can watch the queue length. The cost is one small Redis and a worker.

Threads are fine only for tasks you can lose, such as analytics signals.

</details>

7. **Quick calculation: on a normal evening, Sangam sees 12 RPS, 65% of it feed requests at 0.31 s of database CPU each. What percentage of the 4-core database do feeds use?**

<details><summary>Answer</summary>

12 × 0.65 = 7.8 feed requests per second. 7.8 × 0.31 s = 2.42 cores busy. 2.42 ÷ 4 = **60%** of the database. This was a clear warning that nobody saw. One query already used most of the server at normal load. So double traffic was sure to fill it.

</details>

8. **Quick calculation: photos are proxied through Rails at 60 per second, 420 KB each, 0.12 s per request. How much bandwidth do they use, and how many Puma threads do they hold?**

<details><summary>Answer</summary>

Bandwidth: 60 × 420 KB = 25.2 MB/s, × 8 = **about 202 Mbit/s** across both VMs. That is about 10% of each 1 Gbit/s network card. Threads by Little's law: 60 × 0.12 = **7.2 threads**, more than a third of the 20.

The two-minute test showed this was not tonight's cause. But it is a big waste. Phase B removes it by sending signed URLs straight from object storage.

</details>

## Key takeaways

- **Ask what a busy query's cost grows with.** If it grows with the whole table, it will fail. You just do not know when.
- **Make the index match the query.** Exact-match columns first, then the sort column, then a unique tie-breaker if you use cursors.
- **Build indexes `CONCURRENTLY`, with a `lock_timeout`, through a release process that checks this.** A plain `CREATE INDEX` blocks writes, and blocked writes use up the threads.
- **Use keyset cursors for any scrolling list.** OFFSET costs more on every page and shows repeats when new rows arrive.
- **Move slow extra tasks out of the request.** A 350 ms push inside a like means another service's slowness can use up your threads.
- **Use Little's law on your threads before a big event.** Sangam needed 19.9 of 20 threads even with a healthy database.
- **Set timeouts.** By default, PostgreSQL waits forever for statements, locks and idle transactions.

## What next?

- **Next:** [Chapter 2 · My Post Disappeared](#sc-s3-c2). Utsav Bangla arrives with 150,000 students. Sangam adds replicas and a Redis timeline cache, and then writers cannot see their own posts.
- **Deep dive:**
  - [Lock timeouts: the one setting that would have saved five minutes](#db-schema-migrations/h-lock-timeouts-the-one-setting-that-would-have-saved-five-minutes)
  - [Decide what leaves the critical path](#messaging-why/h-step-1-decide-what-leaves-the-critical-path)
  - [Composite column order](#db-indexing/h-composite-column-order-what-an-index-can-seek-on)
  - [Pagination with cursors](#sd-case-news-feed/h-deep-dive-4-pagination-with-cursors)
- **Challenge the team:**
  - Because of Sangam's like counter, every like is a write to `posts`. Is a stored counter on a busy table worth this write load? What would you do at 100 times more likes?
  - Which of your own live queries do work that grows with a whole table? Would anyone notice before the night it fails?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- PostgreSQL documentation, CREATE INDEX (locking, `CONCURRENTLY`, invalid indexes): https://www.postgresql.org/docs/current/sql-createindex.html
- PostgreSQL documentation, LIMIT and OFFSET (skipped rows are still computed; unique ORDER BY): https://www.postgresql.org/docs/current/queries-limit.html
- PostgreSQL documentation, multicolumn indexes: https://www.postgresql.org/docs/current/indexes-multicolumn.html
- PostgreSQL documentation, client connection defaults (`statement_timeout`, `lock_timeout`, `idle_in_transaction_session_timeout`): https://www.postgresql.org/docs/current/runtime-config-client.html
- PostgreSQL documentation, connections and authentication (`max_connections`): https://www.postgresql.org/docs/current/runtime-config-connection.html
- PostgreSQL documentation, the cumulative statistics system (`pg_stat_activity`, wait events, `pg_stat_user_tables`): https://www.postgresql.org/docs/current/monitoring-stats.html
- Firebase documentation, best practices for sending FCM messages at scale: https://firebase.google.com/docs/cloud-messaging/scale-fcm
