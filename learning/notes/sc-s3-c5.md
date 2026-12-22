---
title: Sangam · Ch 5 · Ninety million
track: The Scale Chronicles
date: 2026-12-15
summary: On results night a film star with 90 million followers posts a wedding photo, Sangam's new fast push sender wakes 39 million phones in 156 seconds, and so many apps start at once that traffic jumps from 2.6 to 4.2 million requests a second.
---

Sangam now serves hundreds of millions of users in three regions. This chapter shows how one notification can bring a huge crowd to your servers at once.

## Learning objectives

After reading this page, you'll be able to:

- Explain why push notifications create read load.
- Pace notifications to match what your system can serve.
- Reduce the work of an app starting from nothing.
- Split a very busy counter into many keys.
- Decide which requests to drop first under overload.

## In short

Here's the whole chapter in brief. A **cold start** is when an app opens from nothing and must load everything.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Sangam is now a social network with 240 million users, running in three regions. It has already solved celebrity fan-out (copying a post to followers): a film star's post costs one write, not 90 million. Tonight the danger is not the post. It is the doorbell (the push notification that tells people about the post).

- After Chapter 4, the push sender was rebuilt to send 250,000 notifications a second.
- Nobody linked that speed to how many app opens the system could serve.
- Sharan Ahuja posts a surprise wedding photo on results night. 39 million phones are woken in 156 seconds.
- People open the app in one huge wave of cold starts (the app starting from nothing). Each cold start makes 9 API calls.
- Users who have been away need their timelines built again.
- One like counter gets 310,000 increments a second.
- In Singapore, pushes arrive before the post has been copied there.
- Traffic jumps from 2.6 to 4.2 million requests a second, and 17% of them fail.

The fix:

- send pushes only as fast as the system can serve the opens;
- cut a cold start to 2 calls;
- split the like counter into many keys (sharding);
- keep the post in caches near users (the edge);
- send a notification only after the post has reached that region;
- under overload, drop the least important requests first.

| Scale card | Value |
|---|---|
| Users | 240M registered, 105M DAU (daily active users) |
| Peak API traffic | 4.2M RPS (requests per second): 3.57M reads, 0.63M writes |
| Data | 9.6B posts; 38B follow links; timelines 4.16 TB in RAM |
| Latency target | feed p50 40 ms, p95 150 ms, p99 350 ms |
| Monthly cost | about $14M (illustrative) |

> **Related tracks:** [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [A G-counter in C#](#sd-multi-region/h-a-g-counter-in-c) · [Recovery storms, thundering herds and cold restarts](#perf-m10/h-recovery-storms-thundering-herds-and-cold-restarts-q462-q469) · [Backends for frontends](#dp-gateway-bff/h-pattern-backends-for-frontends)

## Words you need

| Word | Simple meaning |
|---|---|
| Push notification | A message that pops up on a phone |
| Cold start | The app starts from nothing and must load everything |
| Fan-out | Copying one new post to many followers' timelines |
| Sitara | Sangam's name for a star account with very many followers |
| Cache stampede | Many requests miss the cache at once and all rebuild it |
| Jitter | A random extra delay, so clients do not retry together |
| Backoff | Waiting longer after each failed try |
| Hot key | One key that gets far more traffic than others |
| G-counter | A counter where each region adds only to its own slot |
| Replication | Copying data to other servers or regions |
| Watermark | A time mark: "everything up to here has arrived" |
| Load shedding | Refusing some requests on purpose to protect the rest |
| BFF | Backend for frontend: a server layer built for the app |
| CDN / edge | Servers close to users that keep copies of content |
| Headroom | Spare capacity that is free right now |

## Previously on Sangam

Here's a short recap of the block problem.

At the end of Chapter 4, blocks were fixed and Charcha was stable. Kishore Das was staring at one number. The largest Sitara notification send of the day, to 12.4 million followers, had taken 20 minutes 41 seconds.

The sender was limited to 10,000 a second. Then Kalyani announced that film star Sharan Ahuja was joining Sangam and would "post something special" on results night.

In the ten months since:

- Kishore rebuilt the push sender. It now uses groups of long-lived HTTP/2 connections to APNs (Apple) and several FCM (Google) senders.
- It went from 10,000 to 250,000 pushes a second. Sangam agreed this capacity with both providers.
- He got a standing ovation at the all-company meeting.
- Sangam also went active-active (all regions serve users at once) across three regions.
- It started moving its social graph to a new store. The move is 60% done.

## 1 · The scene and the scale numbers

It's results night in the command centre. These are the biggest numbers of the season.

**Thursday, 22:00. Month 40. Results night.**

The Kolkata command centre is a long room with a wall of dashboards. It smells of filter coffee and of phuchka (a street snack) that someone brought in secretly.

- Hyderabad and Singapore are on the group call.
- **Keerthi Shetty** is incident commander (the person in charge) tonight. It is her turn on the list, not because anyone expects trouble. Duckworth, the rubber duck, sits on her desk.
- The whiteboard says **"Days since last fan-out incident: 397."**
- **Kalyani Verma** is not in the room. A media partner invited her to its Mumbai studio, to talk about "how India is online tonight". The whole country is awake and refreshing results on their phones. The partner's news host likes a live graph, and Sangam's traffic is that graph.
- **Sharan Ahuja** joined Sangam three months ago. He has 90 million followers and has posted twice. His agency has said nothing about tonight.
- **Kishore** is now a mid-level engineer on the notifications team. He has a screen open that shows the push sender doing very little, at 4,000 a second.

| Metric | Value |
|---|---|
| Registered users | 240M (MAU, monthly active users, 130M) |
| DAU | 105M. On results night, 38M users are active at once, with 31M WebSocket (always-open) connections. |
| Normal evening peak | 1.6M RPS. Results-night level before 22:30: **2.6M RPS** |
| Peak (22:32) | **4.2M RPS** |
| Reads | 3.57M: feed 2.4M; post/profile 620,000; notification reads 220,000; Charcha and search 180,000; other 150,000 |
| Writes | 0.63M: likes 480,000 (of which **310,000/s on Sharan's post**); comments 60,000; posts 40,000; follows 50,000 |
| Read:write | 3.57M:0.63M, about **5.7:1** |
| Fan-out (authors in push mode) | 40,000 posts/s, 0.5% by Sitaras: 39,800 × 140 active followers = **5.57M ZADD/s** (adds to Redis lists), inside each region |
| Push | 90M followers → **71M** devices that can get a push; the sender does 250,000/s → 71M in **284 s** |
| App opens | 18% of people who get a push open the app within 3 min = **12.8M**; peak **120,000 opens/s**; a cold open = **9 API calls** |
| Inactive openers | 23% have not used the app for more than 30 days → **27,600 timeline rebuilds/s**, but `rebuild-svc` can only do 8,000/s |
| Data | 9.6B posts; 38B follow links; graph store 7 TB × 3 replicas (copies); timelines 130M × 500 × 64 B = **4.16 TB** of RAM, split by the user's home region |
| Message sizes | Sharan's photo, feed version 140 KB; public post object 4.2 KB JSON; push message limit we set 3.2 KB |
| Bandwidth | Sharan's photo: 25M views in 10 min → **46.7 Gbit/s** from the CDN; copying posts between regions about 1.3 Gbit/s per link (illustrative) |
| Regions | Mumbai 55% of users, Hyderabad 35%, Singapore 10%. Round trip time Mumbai–Hyderabad about 20 ms, Mumbai–Singapore about 60 ms (illustrative) |
| Latency SLO (written target) | feed p50 40 ms, p95 150 ms, p99 350 ms |
| Availability target | 99.99% reads, 99.95% posting |
| Team | 410 engineers. Tonight: Keerthi (IC, incident commander), three regional SREs (engineers who keep the site running), and on-call people for feed, notify and graph |
| Monthly cost | about $14M (illustrative) |

**The business goal.** Be the place where India watches the night happen: the partner's graph on TV, Charcha's results-night tags, and the hope that Sharan posts. Sangam takes no political side on screen. The company cares about traffic, not about the results.

## 2 · The architecture before it breaks

This shows what happens, step by step, when a very famous user posts.

```mermaid
flowchart LR
  app["Mobile app<br/>cold start: 9 calls"] --> cdn["CDN<br/>images only"]
  app --> gw["Regional API gateway<br/>Mumbai, Hyderabad, Singapore"]
  gw --> feed["feed-svc"]
  gw --> core["adda-core<br/>posts, users"]
  gw --> likes["Like counter<br/>one Redis key per post"]
  feed --> rebuild["rebuild-svc<br/>8,000 per s"]
  feed --> redis["Redis timelines<br/>and celeb lists"]
  core --> pg["Postgres post shards"]
  pg --> repl["Async post replication<br/>to other regions"]
  core --> kafka["Kafka post-events<br/>mirrored across regions"]
  kafka --> notify["notify-svc<br/>per region"]
  notify --> sender["Push sender<br/>250,000 per s"]
  rebuild --> gsvc["graph-svc<br/>old and new graph stores"]
```

**What happens when a Sitara posts, step by step:**

1. Sharan's app calls `POST /v2/posts` in his home region, Mumbai. `adda-core` writes the post to the Mumbai post shard. In the same transaction it writes an `outbox_events` row (a message waiting to be sent).
2. He is in Sitara mode, so fan-out is one `ZADD celeb:{author_id}`. Nobody's timeline is written. This part is perfect.
3. The outbox sender publishes to `post-events`. A copying tool sends the event to Hyderabad and Singapore in about 0.4 s. The post row itself is copied more slowly, in 2 to 6 s under load.
4. `notify-svc` in each region sees the event. It sends pushes to the followers whose home is that region, as fast as the sender allows: 250,000 a second in total.
5. A follower taps the push. The app cold-starts and makes **9 calls**: config, me, feed, Ghanti (bell) count, Charcha, the linked post, likes for that post, the first comments, and a WebSocket token.
6. If the follower has not been active for 30 days, there is no timeline in Redis. So `feed-svc` asks `rebuild-svc` to build one from the graph, and waits for it. That takes about 180 reads of followed accounts.
7. Every like on the post is an `INCR likes:{post_id}` (add 1) on one key.
8. If a call fails, the app tries again after exactly 1 second, up to 3 attempts.

The simple retry code, in the app's network layer:

```kotlin
// android/net/RetryPolicy.kt (before)
val policy = RetryPolicy(
    maxAttempts = 3,
    delay = 1.seconds,          // fixed: every client that failed together retries together
    retryOn = setOf(502, 503, 504, IOException::class)
)
```

Each piece made sense on its own. Together, they made a machine that turns one post into a crowd that all arrives at the same moment.

## 3 · The mistake and the war room

A surprise photo goes up. Look at how two teams planned without each other.

### The mistake

The system set the speed of "please open the app" with no link to "can we serve those opens?". One team planned the demand and another team planned the capacity. The push sender was built to deliver fast, and it did that well.

Four things made the wave worse:

- a cold start of 9 calls, with fixed retries that all happened together;
- timeline rebuilds for inactive users while the user waited;
- one counter key per post;
- pushes sent in a region before the post had arrived there.

Kishore built the fast sender. Ramesh and Lalita reviewed it. The company meeting applauded it. Nobody did anything wrong. There was simply no wire between the doorbell and the door.

### Live incident timeline

| Time | Event |
|---|---|
| 22:00:00 | Results night. Normal level 2.6M RPS. All green. |
| 22:30:00 | Sharan posts a surprise wedding photo. He warns nobody. Sitara mode: 1 `ZADD` to `celeb:`. Perfect. |
| 22:30:04 | `notify-svc` starts sending 250,000 pushes/s. |
| 22:30:40 | Likes on the post reach 120,000/s. |
| 22:31:10 | The wave of app opens: 120,000 opens/s. Mumbai gateway CPU is 92%. |
| 22:31:30 | Alerts: `rebuild-svc queue > 500k`, `redis counters shard-41 CPU 100%`, `feed p99 > 2s`. |
| 22:32:00 | Peak: **4.2M RPS**; 17% errors; feed p99 11 s. |
| 22:32:20 | Singapore: 4.1% of opens from a push get 404 "post not found". |
| 22:32:40 | Kishore watches his graph of sends against opens. He slows the sender to 60,000/s, most recently active devices first. 39M pushes have already gone. |
| 22:33:00 | The CEO interrupts from the studio: "The anchor just said 'even Sangam is down' ON AIR." |
| 22:34:00 | Keerthi splits the work into three parts: push speed (Kishore), reduced mode (Lalita), regions (Ramesh). |
| 22:36:00 | Degradation level 2 (reduced mode): rough counts, comment previews hidden, Charcha updates every 5 min, "lite" rebuilds. |
| 22:37:30 | Dark jokes, and a paper flower garland for Duckworth. |
| 22:39:00 | The like counter is switched to 64 split keys with a live config change. |
| 22:41:00 | 15% of Mumbai traffic is moved to Hyderabad. |
| 22:41:33 | The push send finishes: the last 32M, at 60,000/s, took about 533 s. |
| 22:44:00 | Singapore notify gate: wait 10 s after `post-events` before sending pushes. |
| 22:52:00 | Errors 0.6%; feed p99 480 ms. |
| 23:40:00 | Back to degradation level 0 (normal). All green. Kalyani leaves the studio. |

### The war room

```plaintext
#inc-3318-results-night

keerthi.shetty    22:31  IC here. gateway mumbai 92% CPU, feed p99 2.4s and going up. graphs first.

  ┌───────────────────────────────────────────────────────────────┐
  │ PAGERDUTY  [TRIGGERED]  P1  feed-svc p99 > 2s (3 regions)     │
  │ also firing: rebuild-svc queue > 500k · redis-counters-41 CPU │
  │ value: p99 2,410 ms   error rate 6.2%   since 22:31:30        │
  └───────────────────────────────────────────────────────────────┘

ramesh.bose       22:31  is this a DDoS attack? requests went 2.6M -> 3.9M in 60s
lalita.krishnan   22:32  WAF (web firewall) says 99% are logged in, on current app
                         versions. that's our own users.
kishore.das       22:32  it's sharan. he posted at 22:30. pushes at 250k/s since 22:30:04.
                         opens come about 40s after sends. look at my graph.
kishore.das       22:32  slowing sender to 60k/s, most recently active first. 39M already out.
keerthi.shetty    22:32  seen. good call. do it.
kalyani.verma     22:33  The anchor just said "even Sangam is down" ON AIR. I am smiling at
                         a camera. Tell me something good.
keerthi.shetty    22:33  something good: posting and blocks are fine. feeds are slow, not
                         gone. 10 minutes for a real answer.
keerthi.shetty    22:34  work split. push speed: kishore. reduced mode: lalita. regions:
                         ramesh. everyone else, do not touch the console unless asked.
lalita.krishnan   22:35  most feed errors are waiting on rebuild-svc. 1.4M in queue. limit
                         8k/s. going to reduced mode level 2: lite rebuilds, no comment
                         previews, rough counts, charcha every 5 min.
ramesh.bose       22:35  singapore: 404s on the post. post-events arrive at +0.4s, the row
                         at +2 to +6s. we push before we have the post. (humming stops)
keerthi.shetty    22:37  good news: the block button works. bad news: so does the
                         "everyone open the app at once" button.
lalita.krishnan   22:37  duckworth is wearing a garland
keerthi.shetty    22:37  duckworth is at a wedding. stay on task.
kishore.das       22:38  counters shard-41 at 100%. one key, likes:{p_sharan}, 310k INCR/s
                         coming in, 178k served. turning on counter.sharded=64 for that post.
ramesh.bose       22:41  moved 15% of mumbai to hyderabad. +20ms for them, mumbai CPU 78%.
kishore.das       22:42  I built the sender. this is my fault.
lalita.krishnan   22:42  You built a fast sender. We all reviewed it and none of us asked
                         how much the door could take. Fix now, review later, no blame.
keerthi.shetty    22:52  errors 0.6%. feed p99 480ms. keeping level 2 until 23:30.
kalyani.verma     22:53  The anchor just showed our graph going back down and said "they
                         fixed it in twenty minutes". I'll take it.
```

## 4 · Live debugging

The team asks who is calling and why now. Then they check each pile of errors.

### Step 1 · Who is calling, and why now?

Keerthi's first question was about the gateway: which endpoints are being called, and in what state are the apps?

```plaintext
gateway · all regions · 22:32:00 (1-min window)
  total RPS                          4.20M   (22:29: 2.61M)
  requests with cold_start=true      26%     (22:29: 3%)
  requests with x-retry-attempt>=1   9%   = 0.38M RPS
  top endpoints by growth:  /v2/config +31x · /v2/me +29x · /v2/feed +1.6x
                            /v2/posts/{id} +44x · /v2/posts/{id}/likes +40x
  client app versions current (>= 9.4): 89%
```

A quarter of all requests came from apps that had just cold-started. The same 9 endpoints grew together, in the same ratio. That pattern shows an app start-up sequence, not users doing something new.

### Step 2 · Overlay the pushes on the opens

Kishore had built this graph for himself months ago, because he was curious. It puts push sends and app opens on top of each other.

```plaintext
push send rate vs app opens · 22:29:30 to 22:34:00 (10 s buckets)
  sends/s    0 ... 250k 250k 250k 250k 250k 250k 250k 250k ... 60k 60k
  opens/s    0 ...   4k  31k  78k 112k 120k 118k 109k  96k ... 41k 30k
  lag (send to open, cross-correlation peak): 40 s
  open/send ratio at peak: 0.48
```

- Opens followed sends 40 seconds later, with almost the same shape.
- At the peak, opens per second were 0.48 times sends per second. That is far more than the 18% who tap a push.
- Why? People who got the push early told their friends, and screenshots spread. Phones that had no push yet opened the app anyway.

The push started it, and the crowd made it bigger.

> **Wait, why this?** *"Why not just send pushes slower, forever? Say 20,000 a second and never think about it again."* — Kishore
>
> **Reasoning and trade-offs:** A fixed slow speed is safe and simple. Sangam lived that way until Chapter 4. But then every big moment is late for everyone. At 20,000 a second, the last of 71 million phones hears about Sharan's photo an hour later, from a friend, not from Sangam. People then use the app less, and notifications feel random.
>
> Pacing to capacity means sending as fast as the system can handle the opens. It is fast when there is spare room and slower when there is not. The people most likely to open always get it first. The cost is a control loop (code that keeps adjusting the speed) that you must build and trust. It also needs good live signals about capacity.
>
> A fixed slow speed is better when you cannot measure capacity live, or when lateness does not matter because the messages are not important (weekly summaries).

### Step 3 · Where were the feed requests waiting?

Feed errors were 44% of all errors. Lalita looked at a sample of traces (records of one request's steps).

```plaintext
feed-svc · trace sample, slow requests (p99 bucket) · 22:32
  span                               p50      p99
  auth + routing                     2 ms     9 ms
  timeline read (tl:{uid})          0.6 ms   miss 23% of opens
  rebuild-svc wait (on miss)        1.9 s    timeout at 2.0 s
  celeb merge (Sitara lists)         1.1 ms   4 ms
  hydrate posts                      6 ms     31 ms

rebuild-svc · 22:32:10
  queue depth 1,402,118   in 27,600/s   out 8,000/s (cap)
  per rebuild: 180 followee reads on graph-svc
```

- 23% of the people opening had not used Sangam in over 30 days. So they had no timeline in Redis.
- Each one asked `rebuild-svc` to build a timeline, and waited for it.
- `rebuild-svc` was limited to 8,000 a second. The queue grew by 19,600 a second.
- Every waiting feed request gave up at 2 seconds. Then the app tried again after exactly 1 second, all at the same time.

It was a cache stampede with extra steps: many empty keys at once, each one expensive to fill.

### Step 4 · One like counter

```bash
$ redis-cli -h redis-counters-41 --hotkeys
[00.00%] Hot key '"likes:{p_sharan}"' found so far with counter 255
$ redis-cli -h redis-counters-41 INFO commandstats | grep incr
cmdstat_incr:calls=91420117,usec=40113402,usec_per_call=0.44
$ redis-cli -h redis-counters-41 INFO cpu | grep used_cpu_user_main
used_cpu_user_main_thread:3611.42   # main thread at 100% for the last 3 minutes
```

- Apps were sending 310,000 increments a second to one key.
- Sangam's own test shows that one shard on this hardware handles about 180,000 simple operations a second. It was serving 178,000.
- Every other key on shard 41 had to wait behind Sharan's wedding photo.

### Step 5 · Singapore's 404s

Ramesh took the regions. He took every post ID that returned 404 (not found) in Singapore. He compared when the event arrived with when the row arrived.

```sql
SELECT percentile_disc(ARRAY[0.5, 0.99]) WITHIN GROUP (ORDER BY ev_arrived - committed) AS event_lag,
       percentile_disc(ARRAY[0.5, 0.99]) WITHIN GROUP (ORDER BY row_arrived - committed) AS row_lag
FROM   sg_post_arrivals
WHERE  post_id IN (SELECT post_id FROM sg_404s WHERE ts > '22:30');

 event_lag           | row_lag
---------------------+-------------------
 {00:00:00.4,0.7}    | {00:00:02.1,05.9}
```

The event arrived first, by up to six seconds. `notify-svc` in Singapore saw the event and sent pushes. People opened the app, and it asked a local post store that did not have the row yet. Kishore remembered Chapter 2. "It's the disappearing post again. Just with an ocean in the middle."

### Red herring: a DDoS

A red herring is a clue that leads the wrong way. At 22:31, the request graph looked like an attack (DDoS, a flood of fake traffic): 2.6 million to 3.9 million in one minute. Ramesh asked about it. Lalita answered using the WAF.

```plaintext
WAF · 22:31 to 22:33
  authenticated sessions        99.2%
  app version >= 9.4            89%    (same as yesterday)
  geo match with user base      yes    (Mumbai 55 / Hyd 35 / Sgp 10, +-1)
  new IP /24s vs last hour      +2%
  top user-agent                SangamAndroid/9.4.2
```

An attack does not log in with real accounts, on current app versions, from exactly Sangam's usual places. The "attack" was Sangam's own push. Ruled out.

### Red herring: the half-done graph migration

The move to the new graph store was 60% done. `graph-svc` was writing to both the old Postgres shards and the new store (dual write). This was the newest and most worrying thing on the board, so they checked it.

- Dual writes added 3 ms, to follows only.
- Reads on the new store were 9 ms at p99 in all three regions.
- The shadow-read comparator (a background check that reads both stores and compares) samples 1% of reads. It does not slow requests.

It was ruled out and left alone. That turned out to matter later.

### The root cause

One post was cheap. The doorbell was not. 250,000 pushes a second went out, with nothing linking that speed to the cost of the opens it would cause.

| Cause of errors at 22:32 (17% of requests) | Share of errors |
|---|---|
| Feed requests timing out while waiting for inactive users' rebuilds | 44% |
| Mumbai gateway refusing requests with no priority order (dropping any request) | 27% |
| Timeouts on the like-counter shard | 18% |
| Singapore 404s because the post was not copied yet | 11% |

And here is where the extra 1.6M RPS came from:

| Source | RPS |
|---|---|
| Normal results-night level | 2.60M |
| Cold-start calls: 120,000 opens/s × 9 | 1.08M |
| App retries (fixed 1 s, no jitter) | 0.38M |
| Extra likes on Sharan's post | 0.14M |
| **Total at 22:32** | **4.20M** |

## 5 · The two-phase fix

Phase A calms the flood. Phase B paces pushes, lightens app start-up and fixes regions.

> [!IMPORTANT]
> A push is load you start yourself. Send only as fast as you can serve the app opens.

### Phase A · Stop the bleeding

"Stop the bleeding" means: stop the harm now, and fix it properly later.

| Time | Action | Side effect, or work left for later |
|---|---|---|
| 22:32 | Slow pushes to 60,000/s, most recently active devices first | The last fans hear about the post about 11 minutes after it went up. Fan clubs complain. |
| 22:36 | Degradation level 2: rough counts, no comment previews, Charcha every 5 min, lite rebuilds | The app looks less alive. It shows "1.2 Cr+" instead of exact likes. (Cr means crore, 10 million.) |
| 22:39 | Split like counter for the busy post: 64 keys, added up every 1 s | Counts are 1 s late. During the switch, a bug counted likes twice for 40 seconds. |
| 22:41 | Move 15% of Mumbai traffic to Hyderabad | About +20 ms for those users (illustrative) |
| 22:44 | Singapore notify gate: wait 10 s after `post-events` before pushing | A rough delay, not a guarantee |
| 22:48 | Remote config: apps retry with random delays, at most 2 times | 11% of installed apps run older versions that ignore it |

The reduced-mode switch, as remote config:

```yaml
# degradation.yaml (pushed via edge config, applies in about 10 s)
level: 2
level_2:
  counts: approximate          # read cached sums, round for display
  comment_preview: off         # saves 1 call per post open
  charcha_refresh_s: 300
  rebuild_mode: lite           # Sitara lists + top posts of 50 closest followees
client_retry:
  max_attempts: 2
  backoff: exponential_full_jitter   # base 500 ms, cap 8 s
```

### Phase B · The permanent fix

The next Monday, at the post-mortem (incident review), Kishore presented the timeline himself. He was nervous. Lalita had asked him to, just as Ramesh had once asked her to present the block incident.

He reached the graph of sends and opens. Then she said the line that went on the cover of the document: *"We built a faster doorbell and forgot the door."*

**Design goals:**

1. The push speed depends on how many reads the system can handle, checked again every few seconds.
2. A cold open makes at most 2 calls.
3. No single counter, post or region can be the weak point for a celebrity post.
4. A region never announces a post it cannot serve.
5. Under overload, refuse requests by priority: safety and posting are the last to be refused.
6. Finish moving the graph store with no downtime and a way to go back (rollback).

**1. Push speed linked to capacity (`notify-svc`).** Every 5 seconds, a "pacer" works out the send speed from the spare capacity right now:

```plaintext
push_rate = min over each budget b of:
              (spare_capacity_b × 0.6) ÷ (cost_b per open × opens per push)

budgets: regional gateway RPS · rebuild-svc lite rebuilds · counter shards · provider ramp
```

- The most recently active devices get the push first, region by region. So the first opens are the cheapest, because their timelines are ready.
- The speed rises from 0 to its maximum over at least 60 seconds, as FCM's guidance asks. A token bucket (a simple rate limiter) for each provider controls this.
- When a provider returns 429 (too many requests), the sender waits for the `retry-after` time.

In practice, the tightest limit is usually `rebuild-svc`. As the send order reaches less active devices, more opens need a timeline built. So the speed goes down by itself.

**2. Rich push and cleaning old tokens.**

- The push message carries a small copy of the post: author, a shortened caption, a thumbnail (small image) link and a `post_version`.
- It fits in 3.2 KB, which is under APNs's 4 KB limit. So a tap can show the post at once.
- `apns-collapse-id` is the post ID.
- Device tokens that return 410 Unregistered are deleted.

**3. Cold start through a BFF.** `GET /v3/bootstrap` returns config, me, the first feed page, the Ghanti count and Charcha in one reply. A cold open from a push is now 2 calls: bootstrap and the post.

```json
GET /v3/bootstrap?deep_link=post:9918273645512&lite_ok=true
{
  "config":  { "degrade_level": 0, "retry": { "max": 2, "jitter": "full" } },
  "me":      { "id": "u_…", "blk_ver": 912, "home_region": "mum" },
  "feed":    { "items": [ … 20 … ], "cursor": "…", "mode": "full" },
  "ghanti":  { "unread": 7 },
  "charcha": { "tags": [ … 10 … ], "as_of": "22:31:00" },
  "post_viewer_state": { "liked": false }
}
```

**4. Retries that spread out.**

- Wait longer after each failure (exponential backoff), with a fully random delay (full jitter).
- Each app has a retry budget: retries may be at most 10% of its requests.
- Obey `Retry-After`.

If every layer retries, the load multiplies at each layer. A budget puts a limit on that.

**5. Inactive users without a stampede.**

- A **lite timeline** is served at once: the Sitara lists the user follows, plus the top posts of the 50 closest followed accounts. The full rebuild runs in the background at a controlled speed.
- **Pre-warming** (building early): when a Sitara posts, `rebuild-svc` builds lite timelines for followers in push order, just before their push arrives.

**6. Like counters (`counter-svc`).**

- Busy posts get 64 split keys per region, `likes:{post_id:0}` to `likes:{post_id:63}`. The shard number is inside the `{}` hash tag (the lesson from Chapter 3), so the keys land in different slots.
- Each like picks one key at random. Each API server first adds up likes for 1 second.
- Each region adds only to its own slot. The global count is the sum of the regions. This is a G-counter.
- The screen shows a rounded number in Indian style: "1.2 Cr".

```go
// counter-svc: increments are local and commutative; reads sum.
func (c *Counter) Incr(post PostID, n int64) {
    shard := rand.Intn(c.shards(post)) // 1 for cold posts, 64 for hot ones
    c.local.Add(fmt.Sprintf("likes:{%d:%d}", post, shard), n) // flushed as INCRBY every 1 s
}
func (c *Counter) Global(post PostID) int64 {
    var total int64
    for _, r := range []Region{Mumbai, Hyderabad, Singapore} {
        total += c.regionSum(r, post) // each region's slot, replicated asynchronously
    }
    return total // eventually exact, never decreases
}
```

**7. Sitara posts cached at the edge.** The public part of a Sitara post is cached at the CDN:

```plaintext
Cache-Control: public, max-age=5, stale-while-revalidate=30, stale-if-error=300
```

When many requests miss at once, each edge location and the origin shield (one middle cache in front of our servers) send only the first one on. The others wait for its answer. This is request coalescing, the method Facebook described for live video.

Personal data ("liked by me") comes from the very small `post_viewer_state` field in bootstrap.

> **Wait, why this?** *"Why edge-cache a post for only 5 seconds? Cache it for an hour and the origin never hears about it."* — Ramesh
>
> **Reasoning and trade-offs:** The post object holds the like count, and it can be edited or removed. So it must look alive, and it must not stay long after it is removed. With `max-age=5` and stale-while-revalidate (serve the old copy while getting a new one), each edge location asks for a new copy about once every 5 seconds per object. The number of viewers does not matter, and coalescing turns many misses at once into one. So the load on the origin depends on the number of edge locations, not on the 41,700 views a second. A removed post is also cleared from the caches on purpose. The 5 seconds is the worst case if that clearing is lost.
>
> An hour would save almost nothing more. "One request per edge per 5 seconds" is already tiny. Long cache times are right for things that never change. The photo itself has an address made from its content, so it is cached for a year.

**8. A gate for notifications between regions.** This is Chapter 2's read-your-writes token, used for whole regions.

- Each region publishes a **replication watermark** for each other region. It is a time: every post saved there up to this time has arrived here.
- `notify-svc` in region R sends a push only when R's watermark for the author's home region has reached the post's save (commit) time.
- If a post is younger than 30 seconds and is not found locally, the read goes to the home region.

**9. Load shedding by priority at the gateway.**

| Priority | Traffic | Shed when |
|---|---|---|
| P0 | Posting, blocks and safety, login | Never, by design |
| P1 | Feed and post reads | Only as the last step |
| P2 | Likes and counts | Before P1 |
| P3 | Charcha, suggestions, usage tracking messages | First |

Shedding starts at P3 and moves up. CPU use and the waiting time in the gateway's queue control it.

**10. Finishing the graph-store migration.** The new store works like Facebook's TAO (objects and links on a split key-value store, with a cache that is updated on every write). It took over in the following weeks, in the order that Stripe described for its own live migrations:

1. dual write (`graph-svc` writes both stores);
2. CDC backfill (copying old data using a stream of changes) from the 32 Postgres shards;
3. shadow reads at 1%, then 10%, then 100%, with a comparator (differences were 0.002%, then fixed to zero);
4. move reads to the new store, region by region;
5. stop writes to the old store.

A reverse CDC stream (new store to old) stays on for 30 days, so going back is still possible.

### The architecture after the fix

```mermaid
flowchart LR
  app["Mobile app<br/>cold start: 2 calls"] --> cdn["CDN and shield<br/>images, Sitara posts 5 s"]
  cdn --> gw["Regional gateway<br/>priority shedding P0 to P3"]
  gw --> bff["BFF<br/>GET /v3/bootstrap"]
  bff --> feed["feed-svc"]
  bff --> counter["counter-svc<br/>64 shards, G-counters"]
  feed --> rebuild["rebuild-svc<br/>lite plus pre-warm"]
  feed --> gsvc["graph-svc<br/>new graph store"]
  gw --> core["adda-core<br/>posts"]
  core --> kafka["Kafka post-events<br/>mirrored"]
  kafka --> notify["notify-svc<br/>paced and gated"]
  wm["Replication watermarks<br/>per region"] --> notify
  gw --> headroom["Headroom signal<br/>every 5 s"]
  headroom --> notify
```

The push pacing loop and the region gate, together:

```mermaid
sequenceDiagram
  participant K as post-events in Singapore
  participant N as notify-svc Singapore
  participant W as Watermark
  participant H as Gateway headroom
  participant R as rebuild-svc
  participant P as Push providers
  K->>N: post 9918 committed 22:30:00.120
  N->>W: watermark for Mumbai at or past 22:30:00.120
  W-->>N: not yet, 22:29:58.900
  N->>W: poll again after 200 ms
  W-->>N: yes, 22:30:02.300
  N->>H: spare budget now
  H-->>N: 180,000 per s allowed
  N->>R: pre-warm next 50,000 followers in push order
  N->>P: send batch, ramping over 60 s
  P-->>N: 429 on one sender, retry-after 30
  N->>N: token bucket lowers that sender
```

And the degradation levels that the gateway and BFF move between:

```mermaid
stateDiagram-v2
  [*] --> L0
  L0 --> L1: CPU over 75 percent or queue delay over 50 ms
  L1 --> L2: CPU over 85 percent or rebuild queue over 100k
  L2 --> L3: CPU over 92 percent
  L3 --> L2: 5 min below threshold
  L2 --> L1: 5 min below threshold
  L1 --> L0: 10 min below threshold
```

- **L1:** Charcha slows and counts are rough.
- **L2:** comment previews are removed and rebuilds are lite.
- **L3:** P2 and P3 traffic is refused.

**Rehearsal: the game day (a planned practice).** Six weeks later, the team copied a post by a Sitara with 100 million followers, on a normal level of 3.0M RPS.

- Pushes were sent at a changing speed of **120,000–180,000/s**, fastest at the start.
- Peak traffic **3.9M RPS**; errors **0.04%**; feed p99 **290 ms**.
- **Zero** Singapore 404s.
- The highest CPU on a like-counter shard was **31%**.
- Cold-start calls per open: **2.1** (some older apps still made 9).

## 6 · Wait, why this? Rapid-fire questions

The team asks about counters, autoscaling and priorities.

### Q1. Why G-counters per region instead of one global counter?

*Asked by Lalita.*

**Reasoning and trade-offs:**

- With one global counter, every like in Singapore must travel to where the counter is and back, about 60 ms (illustrative). And the counter is on one shard again.
- A G-counter gives each region its own slot, and only that region adds to it.
- Additions never clash, and no request has to wait for another region.
- The total (the sum of the slots) only goes up. It becomes exact when copying between regions catches up.
- The cost: for a short time, each region shows a slightly different count. Unlikes need a second G-counter to subtract.

**A single counter is better** when one region does all the writes, or when the number must be exact at every moment, as for stock or money.

### Q2. Why not autoscale through it?

*Asked by Keerthi.*

**Reasoning and trade-offs:**

- Autoscaling means adding servers automatically. The opens arrived within about 70 seconds of the first pushes.
- New capacity takes minutes: new machines, images, and caches to fill.
- Slack's outage on 4 January 2021 is the warning. After the holidays, many apps with empty caches arrived at once. Autoscaling tried to add 1,200 servers, and the system that creates servers hit its own limits.
- Autoscaling reacts slowly. A push storm is a sudden jump.

So prepare extra servers early for events you know about (results night was known; Sharan's post was not). And control the speed of the triggers you own. **Autoscaling is better** for slow growth: the evening peak, or a slow campaign.

### Q3. Why show "1.2 Cr" instead of the exact number?

*Asked by Kalyani.*

**Reasoning and trade-offs:**

- At 310,000 likes a second, the exact number changes faster than anyone can read it.
- An exact number means reading 64 shards in three regions on every view. It is already old when it appears.
- A rounded number is honest about how exact it is. It can come from a cache that is a few seconds old, and every viewer sees the same thing.
- The cost: a creator may want the exact number to show a sponsor. An analytics page gives it later.

**Exact counts are better** for money, contest votes and anything that is audited. (The Aalo photo walk contest in Chapter 1 was decided by likes, so it needed exact ones.)

### Q4. Why is blocking P0 when likes are P2?

*Asked by Gauravi.*

**Reasoning and trade-offs:**

- A lost like is a small problem. The user just taps again.
- A lost block is a safety failure for a person who may be under attack at that moment. Chapter 4 showed what "the block arrived late" means.
- Priorities show what you value, not how much traffic there is. Blocks are a tiny part of all requests, so protecting them costs almost nothing. Posting is the product.
- The cost of strict priorities is a more complex gateway, and every endpoint must be labelled correctly.

**Treating everything the same** is only fine if you never refuse requests. At 4.2M RPS, that is not a plan.

## 7 · The cliffhanger

Weeks later, the graph move is finished. One more surprise is waiting.

**Seven weeks later. A Tuesday in early July, 11:05.**

The move to the new graph store finished three weeks ago, region by region. Reads and writes are now on the new store. On the same day, `graph-svc` stopped writing to the 32 old Postgres graph clusters.

The clusters are waiting to be shut down. The reverse CDC stream (new store to old) is still on, as planned, for the 30 days in which they can go back.

Kishore has a new habit: once a week, he opens screens that nobody is responsible for. This one shows the old servers.

```plaintext
legacy graph shards (read-only since cutover, decommission in 30 days)
  write QPS (expected 0):  3.1
  application_name:        onboarding-importer
  db user:                 importer_rw
  reverse CDC new->old:    ON (rollback window)
```

Three writes a second, to a database that nothing should be writing to. He half-remembers the name from the night of the comedian's five million doorbells. He thought it had been switched off.

At the Monday company meeting, Kalyani had announced two things:

- The board had approved shutting down the 32 old graph clusters this quarter. It saves about $380,000 a month (illustrative).
- The leaders' offsite (a meeting away from the office) would be in ten days, in Prayagraj, "at the actual Sangam" (where the rivers meet). The first morning would be a chaos game day (breaking things on purpose to test them). "We'll turn the old graph off on purpose and watch nothing happen."

Kishore stares at `3.1`. Then he opens the Why Book.

**→ Next: [Chapter 6 · The Confluence](#sc-s3-c6)**

## The maths, step by step

This section works out push speed, app opens and the busy counter.

**1. Traffic split at 22:32.**

- Reads: 2,400,000 + 620,000 + 220,000 + 180,000 + 150,000 = **3,570,000 RPS**.
- Writes: 480,000 + 60,000 + 40,000 + 50,000 = **630,000 RPS**.
- Total: 3.57M + 0.63M = **4.20M RPS**.
- Read:write = 3.57 ÷ 0.63 ≈ **5.7:1**.

**2. Where the extra 1.6M came from.**

- Normal level 2.60M + cold-start calls 1.08M + retries 0.38M + extra likes 0.14M = **4.20M**.
- Check the retries: 9% of 4.2M = 0.378M ≈ 0.38M.

**3. Fan-out, still cheap.**

- 40,000 posts/s × 0.5% Sitara = 200 posts/s in pull mode (followers fetch them when they read).
- The rest: 39,800 × 140 = **5,572,000 ZADD/s**, split across three regions by each follower's home.
- Sharan's post added **1** `ZADD`.

**4. Push time.**

- 71,000,000 ÷ 250,000/s = **284 s**, 4.7 minutes.
- At FCM's default project limit of 600,000 per minute (10,000/s), the same send would take 71,000,000 ÷ 10,000 = 7,100 s, about 2 hours.
- That is why Chapter 4's 12.4M send took 1,240 s, 20.7 minutes, at the old 10,000/s limit.

**5. What actually went out.**

- From 22:30:04 to 22:32:40 is 156 s × 250,000 = **39M** pushes.
- The remaining 71M − 39M = 32M at 60,000/s took 32,000,000 ÷ 60,000 ≈ **533 s**.
- It finished at about 22:41:33.

**6. Opens.**

- 18% × 71M = 12.78M ≈ **12.8M** opens.
- At the peak, 120,000 opens/s × 9 calls = **1,080,000 RPS**.
- With the BFF, 120,000 × 2 = 240,000 RPS. That saves **840,000 RPS**.

**7. The rebuild backlog.**

- 23% of 120,000 opens/s = **27,600 rebuilds/s**, but capacity is 8,000/s.
- The queue grows by 27,600 − 8,000 = **19,600/s**.
- After about 71 s: 19,600 × 71 ≈ **1.39M**. This is the 1.4M that Lalita saw.

**8. The like hot key.**

- 310,000 `INCR`/s arrived, against about 180,000/s per shard (Sangam's own test on its hardware).
- It served 178,000/s, so 132,000/s were timing out or waiting.

After the fix:

- 64 keys are spread across 8 shards. So 310,000 ÷ 8 = 38,750 ops/s (operations per second) per shard.
- With 1 s of adding up first in 2,000 API servers, each server sends one `INCRBY` per second for the post.
- That is **2,000 writes/s** in total, about **250 per shard**.

**9. Bandwidth for the photo.**

- 25,000,000 views ÷ 600 s = **41,667 views/s**, about 41,700.
- × 140 KB = 5.84 GB/s × 8 = **46.7 Gbit/s** from the CDN.

**10. Edge caching the post.**

- With `max-age=5`, each edge location checks each busy post again about once per 5 s.
- With, say, 200 edge locations (illustrative), that is 200 ÷ 5 = 40 requests/s to the shield.
- The shield joins them into about 1 request per 5 s to the origin: **0.2 requests/s**, compared with 41,700 views/s.

**11. Push message size.**

- Our limit is 3.2 KB = 3,277 bytes. APNs's limit is 4,096 bytes.
- That leaves 819 bytes of space for future fields.

**12. Memory and storage.**

- Timelines: 130,000,000 × 500 × 64 B = **4.16 TB**.
- Graph store: 7 TB × 3 replicas = **21 TB**.

**13. Copying between regions.**

- 40,000 posts/s × 4.2 KB = 168 MB/s × 8 ≈ **1.3 Gbit/s** to each other region (illustrative, before compression).

**14. Pacing, numbers from the rehearsal.**

- The pre-warm budget was 40,000 lite rebuilds/s × 0.6 = 24,000/s.
- Early in the send order, about 13% of devices need a rebuild: 24,000 ÷ 0.13 ≈ **185,000 pushes/s**.
- Later, about 20% do: 24,000 ÷ 0.20 = **120,000 pushes/s**.
- That is why the range was "120,000–180,000/s".

**15. Cost (illustrative).** About $14M a month ÷ 105M DAU ≈ **$0.13 per daily active user per month** (illustrative). It was about $0.16 in Chapter 4 (illustrative).

## In plain English

The same problem is told as lunchbox delivery workers facing slow lifts.

Imagine that Mumbai's dabbawalas (lunchbox delivery workers) must deliver 71 million lunchboxes in five minutes. They deliver to office buildings whose lifts carry 8,000 people a minute.

- The boxes arrive on time.
- Then everyone goes to the lifts at once, and the lobbies are full.
- People who came for something else cannot get upstairs either.

The fix is not fewer lunchboxes. It is:

- deliver only as fast as the lifts can carry people;
- give boxes first to the people nearest the lifts;
- keep one lift free for emergencies.

Where this example stops working: people can leave a lunchbox closed until it suits them. Almost nobody waits to look at a film star's wedding photo.

## Edge cases and exceptions

These are the cases that pacing and caching don't fully cover.

- **Pacing needs true capacity numbers.** The signal may be wrong (an old metric, or a region that looks healthy but is not). Then the pacer sends too fast and believes it is safe. It needs its own checks and limits.
- **Not every herd starts with a push.** A mention on TV, a cricket wicket or a news alert from another app causes the same wave of cold starts. There is no push to slow. The BFF, lite timelines, jitter and shedding still help. Pacing cannot.
- **Old app versions.** 11% of installed apps ignored the new retry config, and some still make 9 calls on a cold start. Retry budgets on the server and rate limits for each client are the backup.
- **G-counters only go up.** Unlikes need a second counter to subtract (a PN-counter). Care is also needed so the number on screen never jumps backwards when a region catches up.
- **The watermark gate chooses correct over fast.** If copying to Singapore stops, Singapore's pushes stop too. That is correct. But it needs an alert and a backup plan (read from the home region), or it looks like a silent outage.
- **5-second edge caching and removed posts.** If clearing the cache fails, the post stays visible for up to 5 seconds. Under `stale-if-error`, it can stay up to 300 seconds while our servers return errors. Cache clearing needs confirmation and retries.
- **The way back also writes data.** Any sync still running between old and new stores copies whatever arrives on its source side. Nobody checked who else still writes to the old store.

## How to use this in an interview

Here's how to talk about thundering herds in an interview.

This chapter comes up when the interviewer adds "and send a notification" to a feed design. It also comes up with "What happens when a celebrity posts?" after you have solved fan-out.

**Things to say:**

1. "A push creates load. I'll pace notifications against spare read capacity, most likely openers first, and ramp up over a minute."
2. "Cold start is a hot path (used very often). I'd join it into one bootstrap call and give apps random retry delays with a budget."
3. "Busy counters get split keys and adding up on each server first. Across regions, I'd add the G-counters of each region and show rounded numbers."
4. "In active-active, a region must not announce data it has not received. I'd gate notifications on a replication watermark."
5. "Under overload, I refuse requests by priority: analytics first, likes next, reads last, posting and safety never."

| Red flag | Strong answer |
|---|---|
| "Use a bigger push-provider plan." | Sees that the provider is not the limit; the opens are. Links the send speed to read capacity. |
| "Show exact like counts; it's just a counter." | Splits the counter, adds up first, sums G-counters from each region, rounds for the screen. |
| "Active-active, so every region has everything." | Explains copy delay, events arriving before rows, and a watermark gate on notifications. |

**Bar-raiser follow-up** (a harder question): *"Your pacer slows pushes when headroom is low. Every celebrity posts during the same cricket final. Who gets their push first, and is that fair?"*

**Answer:**

- Inside one post, the most recently active devices go first. They are the cheapest to serve and the most likely to care.
- Across posts, the pacer needs a rule. Give each post a fair share of the push budget (take turns between posts), with more weight for posts people value more. Then one 90M-follower post cannot block a 2M-follower post for ten minutes.
- Personal notifications (replies, mentions) get their own reserved budget. "Someone replied to you" must never wait behind a celebrity.

Fairness is a design choice. Write it down, as with the partition keys in Chapter 4.

## Mini-challenges

Practise these problems and then compare your working.

> **Mini-challenge:** 71M pushes go out at 250,000/s, or at 60,000/s. How long does each send take? Say app opens track the send rate. At the peak there are 0.48 opens per push sent, including friends who open without waiting for their own push. What are the peak opens per second and the cold-start RPS at 9 calls per open?

<details><summary>Answer</summary>

Send times:

- 71,000,000 ÷ 250,000 = **284 s** (4.7 minutes).
- 71,000,000 ÷ 60,000 ≈ **1,183 s** (19.7 minutes).

Peak opens: 0.48 × 250,000 = **120,000 opens/s**, compared with 0.48 × 60,000 = **28,800 opens/s**. Pacing makes the peak lower by 250,000 ÷ 60,000 ≈ **4.2×**.

Cold-start load at 9 calls: 120,000 × 9 = **1.08M RPS**, compared with 28,800 × 9 ≈ **259,000 RPS**.

The total number of opens is about the same both ways, around 12.8M. They just arrive over 20 minutes instead of 5. That is the point of pacing: the same demand, spread out so the peak fits your capacity. The cost is that the last fans hear 15 minutes later.

</details>

> **Mini-challenge:** At the peak there are 120,000 cold opens a second. A cold open costs 9 calls before the BFF and 2 after. How many requests per second does the BFF save at the peak? Also, 9% of all requests are retries with the old fixed 1-second policy. Total traffic falls from 4.2M to 3.36M and retries drop to 2%. How many retry RPS disappear?

<details><summary>Answer</summary>

**BFF saving:** 120,000 × (9 − 2) = 120,000 × 7 = **840,000 RPS**. The cold-start part of the peak falls from 1.08M to 240,000 RPS.

**Retries:**

- Before: 9% × 4.2M = **378,000 RPS**, about 0.38M.
- New total: 4.2M − 0.84M = 3.36M RPS.
- After, at 2% with jitter and a budget: 2% × 3.36M = **67,200 RPS**.
- Removed: 378,000 − 67,200 ≈ **311,000 RPS**.

Together, about 1.15M RPS of load that Sangam created itself is gone. That is more than a quarter of the incident peak, without adding one server. Retries also matter for another reason: fixed 1-second retries arrive in waves at the same moment, so their short peaks are much worse than the average.

</details>

> **Mini-challenge:** Sharan's post gets 310,000 like increments a second. The counter is sharded into 64 keys spread across 8 Redis shards, and 2,000 API pods pre-aggregate for 1 second. How many operations per second hit each shard with sharding alone, and with sharding plus pre-aggregation?

<details><summary>Answer</summary>

**Sharding alone:**

- 64 keys across 8 shards is 8 keys per shard. Each like picks a key at random.
- So each shard gets 310,000 ÷ 8 = **38,750 ops/s**.
- That is well under Sangam's measured limit of about 180,000 per shard. But it is still a big part of the time of a single-threaded shard.

**With adding up first:**

- Each of the 2,000 servers adds its likes for the post over 1 second and sends one `INCRBY` to one random key.
- That is **2,000 writes/s** in total, or 2,000 ÷ 8 = **250 writes/s per shard**.
- This is 155× fewer than sharding alone.

The cost is up to 1 second of delay in the count, and up to 1 second of lost likes if a server dies. A reader looking at "1.2 Cr" cannot see either.

</details>

## Check your understanding

1. **Recall: name the four contributing causes of errors at 22:32, with their shares.**

<details><summary>Answer</summary>

- Feed requests timing out while waiting for inactive users' rebuilds: 44%.
- Mumbai gateway refusing requests with no priority order: 27%.
- Timeouts on the like-counter shard: 18%.
- Singapore 404s, because pushes arrived before the post was copied: 11%.

The trigger behind all four was a push speed of 250,000 a second that was not linked to read capacity.

</details>

2. **Recall: what is a replication watermark, and how does `notify-svc` use it?**

<details><summary>Answer</summary>

It is a save (commit) time. A region has applied every post from another region up to that time. `notify-svc` in region R sends a push for a post only when R's watermark for the author's home region has reached the post's save time.

So a tap can always be served locally. It is Chapter 2's read-your-writes token, used for whole regions.

</details>

3. **What happens if the headroom signal feeding the pacer freezes at a healthy value during a surge?**

<details><summary>Answer</summary>

The pacer believes there is spare capacity and keeps sending at full speed. So the wave of opens can overload the gateways, just like on results night. That is why the pacer also watches the error rate and queue waiting time directly.

It does not trust a metric older than 15 seconds. When its inputs look old, it falls back to a careful fixed speed.

</details>

4. **What happens if replication from Mumbai to Singapore stalls for five minutes while a Sitara posts?**

<details><summary>Answer</summary>

The watermark in Singapore stops moving. So Singapore's `notify-svc` holds the pushes for that post. There are no 404s, but Singapore's users hear late.

Reads of new posts that are not found locally go to Mumbai, about 60 ms slower (illustrative). An alert for a stuck watermark must call someone, or the hold looks like a silent notification outage.

</details>

5. **Which would you choose for a new celebrity's posts: push fan-out to timelines, or Sitara pull mode with edge caching? Why?**

<details><summary>Answer</summary>

Sitara pull mode with edge caching. Push fan-out of a post to 90M followers means up to 90M timeline writes for each post. No cluster can take that at results-night load.

Pull mode costs one `ZADD` per post, plus a cheap merge when someone reads. The public post object can be cached at the edge for 5 s. Push is better only for authors with a smaller number of active followers.

</details>

6. **Which would you choose for cold start: a BFF bootstrap endpoint or HTTP/2 multiplexing of the 9 existing calls? Why?**

<details><summary>Answer</summary>

The BFF bootstrap. Multiplexing (many requests on one connection) saves connections and round trips. But the server still does the work of 9 requests: checking login, routing and collecting data.

A bootstrap endpoint does the work once. It can reduce parts in one place (a lite feed, no comment preview), and its parts can be cached. Multiplexing is better when the calls are independent and change on different release schedules.

</details>

7. **Quick calculation: 120,000 opens a second, 23% inactive, `rebuild-svc` at 8,000 a second. How fast does the queue grow, and how long until it holds 1 million?**

<details><summary>Answer</summary>

- Rebuild demand is 0.23 × 120,000 = 27,600/s.
- The queue grows by 27,600 − 8,000 = **19,600/s**.
- It reaches 1,000,000 after 1,000,000 ÷ 19,600 ≈ **51 seconds**, and 1.4M after about 71 s.

Every feed request behind it waits, gives up at 2 s and tries again. That is why lite timelines are served at once instead.

</details>

8. **Quick calculation: 25M views of a 140 KB image in 10 minutes. What is the CDN bandwidth in Gbit/s?**

<details><summary>Answer</summary>

- 25,000,000 ÷ 600 s ≈ 41,700 views/s.
- 41,700 × 140 KB ≈ 5.84 GB/s.
- × 8 ≈ **46.7 Gbit/s**.

The image address is made from its content, and the image never changes. So almost all views are served from the edge. Our servers see only a few requests per edge location, not one per view.

</details>

## Key takeaways

- **A push is a load test that you start on yourself.** Pace notifications against spare read capacity, most likely openers first.
- **Cold start is a hot path.** Join it into one bootstrap call, and give apps random retry delays with a budget.
- **Empty caches create herds.** Serve a cheap lite answer now, rebuild in the background, and build early ahead of the push.
- **Split busy counters, add G-counters across regions, and round for the screen.**
- **Active-active needs watermarks.** A region must never announce what it cannot serve yet.
- **Refuse requests by priority, and let the priorities show what you value:** safety and posting last.
- **A migration's way back also writes data.** Know who else is writing.

## What next?

- **Next:** [Chapter 6 · The Confluence](#sc-s3-c6): a chaos game day in Prayagraj, a forgotten writer, and the master plan for Sangam.
- **Deep dive:**
  - [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control)
  - [Quiet hours, time zones and the drop blast](#sd-case-news-feed/h-deep-dive-11-quiet-hours-time-zones-and-the-drop-blast)
  - [One million likes a second that need not be writes](#perf-m09/h-q447-one-million-likes-a-second-that-need-not-be-writes)
  - [Recovery storms, thundering herds and cold restarts](#perf-m10/h-recovery-storms-thundering-herds-and-cold-restarts-q462-q469)
- **Challenge the team:**
  - Your app has a "breaking news" push. What is its open rate per send, and what is your spare read capacity tonight? If you cannot answer both in a minute, who chooses the send speed?
  - Which of your caches would cause a stampede if every user opened the app in the same 60 seconds after a holiday?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- Apple, sending notification requests to APNs (HTTP/2, 4 KB payload, collapse ID, connection reuse): https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns
- Apple, handling notification responses from APNs (410 Unregistered, 429): https://developer.apple.com/documentation/usernotifications/handling-notification-responses-from-apns
- Firebase, FCM throttling and quotas (600,000 messages per minute per project by default): https://firebase.google.com/docs/cloud-messaging/throttling-and-quotas
- Firebase, scaling FCM sends (ramp over 60 s, honour retry-after): https://firebase.google.com/docs/cloud-messaging/scale-fcm
- Facebook Engineering, broadcasting live video to millions (request coalescing): https://engineering.fb.com/2015/12/03/ios/under-the-hood-broadcasting-live-video-to-millions/
- Slack Engineering, Slack's outage on January 4th 2021: https://slack.engineering/slacks-outage-on-january-4th-2021/
- RFC 5861, stale-while-revalidate and stale-if-error: https://www.rfc-editor.org/rfc/rfc5861
- Stripe, online migrations at scale: https://stripe.com/blog/online-migrations
- USENIX ATC 2013, TAO: Facebook's distributed data store for the social graph: https://www.usenix.org/conference/atc13/technical-sessions/presentation/bronson
