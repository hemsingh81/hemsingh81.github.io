---
title: Sangam · Ch 5 · Ninety million
track: The Scale Chronicles
date: 2026-12-15
summary: On results night a film star with 90 million followers posts a wedding photo, Sangam's newly fast push sender wakes 39 million phones in 156 seconds, and the cold-start herd takes traffic from 2.6 to 4.2 million requests a second.
---

## In short

Sangam is now a three-region, 240-million-user social network that has already solved the celebrity fan-out: a film star's post costs one write, not 90 million. Tonight the danger is the doorbell, not the post. After Chapter 4, the push sender was rebuilt to send 250,000 notifications a second, and nobody tied that rate to how many app opens the system could serve. When Sharan Ahuja posts a surprise wedding photo on results night, 39 million phones are woken in 156 seconds. The opens arrive as a wave of cold starts, each costing 9 API calls. Inactive users need their timelines rebuilt. One like counter takes 310,000 increments a second. In Singapore, pushes arrive before the post has replicated. Traffic jumps from 2.6 to 4.2 million requests a second and 17% of them fail. The fix couples push pacing to read capacity, cuts cold start to 2 calls, shards the like counter, edge-caches the post, gates notifications on replication, and sheds load by priority.

| Scale card | Value |
|---|---|
| Users | 240M registered, 105M DAU |
| Peak API traffic | 4.2M RPS (3.57M reads, 0.63M writes) |
| Data | 9.6B posts; 38B follow edges; timelines 4.16 TB in RAM |
| Latency target | feed p50 40 ms, p95 150 ms, p99 350 ms |
| Monthly cost | about $14M (illustrative) |

**You'll learn:**

- why a push notification is a load-generating event, and how to pace pushes against read capacity;
- how cold starts, synchronised retries and cold caches turn into a thundering herd, and how a BFF bootstrap call and jittered retries defuse it;
- how to shard a hot counter and merge it across regions with G-counters;
- how to edge-cache a celebrity post for 5 seconds and why that is enough;
- how replication watermarks stop a region from announcing data it doesn't have yet;
- how to finish a zero-downtime graph-store migration, and what a rollback path quietly leaves behind.

> **Related tracks:** [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [A G-counter in C#](#sd-multi-region/h-a-g-counter-in-c) · [Recovery storms, thundering herds and cold restarts](#perf-m10/h-recovery-storms-thundering-herds-and-cold-restarts-q462-q469) · [Backends for frontends](#dp-gateway-bff/h-pattern-backends-for-frontends)

## Previously on Sangam

Chapter 4 ended with blocks fixed and Charcha stable, and with Kishore Das staring at one number: the largest Sitara notification send of the day, 12.4 million followers, had taken 20 minutes 41 seconds, because the sender was capped at 10,000 a second. Then Kalyani announced that film star Sharan Ahuja was joining Sangam and would "post something special" on results night.

In the ten months since, Kishore rebuilt the push sender: pools of long-lived HTTP/2 connections to APNs and sharded FCM senders, taking it from 10,000 to 250,000 pushes a second, a capacity Sangam agreed with its providers. He got a standing ovation at the all-hands. Sangam also went active-active across three regions and moved its social graph to a new store. The migration is 60% done.

## 1 · The scene and the scale numbers

**Thursday, 22:00. Month 40. Results night.**

The Kolkata command centre is a long room with a wall of dashboards and a smell of filter coffee and phuchka someone smuggled in. Hyderabad and Singapore are on the bridge call. Keerthi Shetty is incident commander for the night, by roster, not because anyone expects trouble. Duckworth sits on her console. The whiteboard reads **"Days since last fan-out incident: 397."**

Kalyani Verma is not in the room. She is in a media partner's studio in Mumbai, invited as a guest commentator on "how India is online tonight". The whole country is awake, refreshing results on their phones, and the partner's anchor likes a live graph. Sangam's traffic is the graph.

Sharan Ahuja joined Sangam three months ago, has 90 million followers, and has posted twice. His agency has said nothing about tonight. Kishore, now mid-level and on the notifications team, has a panel open showing the push sender idling at 4,000 a second.

| Metric | Value |
|---|---|
| Registered users | 240M (MAU 130M) |
| DAU | 105M; results-night concurrent sessions 38M; WebSocket connections 31M |
| Normal evening peak | 1.6M RPS. Results-night baseline before 22:30: **2.6M RPS** |
| Peak (22:32) | **4.2M RPS** |
| Reads | 3.57M: feed 2.4M; post/profile 620,000; notification reads 220,000; Charcha and search 180,000; other 150,000 |
| Writes | 0.63M: likes 480,000 (of which **310,000/s on Sharan's post**); comments 60,000; posts 40,000; follows 50,000 |
| Read:write | 3.57M:0.63M, about **5.7:1** |
| Fan-out (push-mode authors) | 40,000 posts/s, 0.5% by Sitaras: 39,800 × 140 active followers = **5.57M ZADD/s**, region-local |
| Push | 90M followers → **71M** push-eligible devices; sender 250,000/s → 71M in **284 s** |
| App opens | 18% of recipients open within 3 min = **12.8M**; peak **120,000 opens/s**; a cold open = **9 API calls** |
| Inactive openers | 23% inactive more than 30 days → **27,600 timeline rebuilds/s** against `rebuild-svc` capacity of 8,000/s |
| Data | 9.6B posts; 38B follow edges; graph store 7 TB × 3 replicas; timelines 130M × 500 × 64 B = **4.16 TB** of RAM, split by home region |
| Payloads | Sharan's photo, feed rendition 140 KB; public post object 4.2 KB JSON; push payload budget 3.2 KB |
| Bandwidth | Sharan's photo: 25M views in 10 min → **46.7 Gbit/s** from the CDN; cross-region post replication about 1.3 Gbit/s per link (illustrative) |
| Regions | Mumbai 55% of users, Hyderabad 35%, Singapore 10%. RTT Mumbai–Hyderabad about 20 ms, Mumbai–Singapore about 60 ms (illustrative) |
| Latency SLO | feed p50 40 ms, p95 150 ms, p99 350 ms |
| Availability target | 99.99% reads, 99.95% posting |
| Team | 410 engineers; tonight: Keerthi (IC), three regional SREs, feed, notify and graph on call |
| Monthly cost | about $14M (illustrative) |

**The business goal.** Be the place India watches the night unfold: the partner's on-air graph, Charcha's results-night tags, and the hope that Sharan posts. No politics on Sangam's side of the screen: the company cares about traffic, not outcomes.

## 2 · The architecture before it breaks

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

1. Sharan's app calls `POST /v2/posts` in his home region, Mumbai. `adda-core` writes the post to the Mumbai post shard and an `outbox_events` row in the same transaction.
2. Because he is in Sitara mode, fan-out is one `ZADD celeb:{author_id}`. Nobody's timeline is written. This part is perfect.
3. The outbox relay publishes to `post-events`. A mirroring tool copies the event to Hyderabad and Singapore in about 0.4 s. The post row itself replicates more slowly, in 2 to 6 s under load.
4. `notify-svc` in each region sees the event and sends pushes to that region's homed followers, as fast as the sender allows: 250,000 a second in total.
5. A follower taps the push. The app cold-starts and makes **9 calls**: config, me, feed, Ghanti count, Charcha, the deep-linked post, likes for that post, the comments preview, and a WebSocket token.
6. If the follower hasn't been active for 30 days, there is no timeline in Redis, so `feed-svc` asks `rebuild-svc` to build one, synchronously, from the graph. That takes about 180 followee reads.
7. Every like on the post is an `INCR likes:{post_id}` on one key.
8. If a call fails, the app retries after exactly 1 second, up to 3 attempts.

The naive retry, in the app's networking layer:

```kotlin
// android/net/RetryPolicy.kt (before)
val policy = RetryPolicy(
    maxAttempts = 3,
    delay = 1.seconds,          // fixed: every client that failed together retries together
    retryOn = setOf(502, 503, 504, IOException::class)
)
```

Every piece was sensible alone. Together they described a machine that converts one post into a synchronised crowd.

## 3 · The mistake and the war room

### The mistake

The system allowed the rate of "please open the app" to be set without any link to "can we serve the opens?". Demand and capacity were planned by different teams. The push sender optimised time-to-deliver, and it was good at it. Four things made the wave worse: the cold start of 9 calls with synchronised fixed retries; synchronous rebuilds for inactive users; one counter key per post; and pushes sent in a region before the post had replicated there.

Kishore built the fast sender; Ramesh and Lalita reviewed it; the all-hands applauded it. Nobody did anything wrong. There was simply no wire between the doorbell and the door.

### Live incident timeline

| Time | Event |
|---|---|
| 22:00:00 | Results night. Baseline 2.6M RPS. All green. |
| 22:30:00 | Sharan posts a surprise wedding photo, no warning to anyone. Sitara mode: 1 `ZADD` to `celeb:`. Perfect. |
| 22:30:04 | `notify-svc` starts sending at 250,000 pushes/s. |
| 22:30:40 | Likes on the post reach 120,000/s. |
| 22:31:10 | App-open wave: 120,000 opens/s. Mumbai gateway CPU 92%. |
| 22:31:30 | Alerts: `rebuild-svc queue > 500k`, `redis counters shard-41 CPU 100%`, `feed p99 > 2s`. |
| 22:32:00 | Peak: **4.2M RPS**; errors 17%; feed p99 11 s. |
| 22:32:20 | Singapore: 4.1% of push-opens return 404 "post not found". |
| 22:32:40 | Kishore, watching his send-against-open overlay, throttles the sender to 60,000/s, most recently active devices first. 39M pushes are already out. |
| 22:33:00 | CEO interruption from the studio: "The anchor just said 'even Sangam is down' ON AIR." |
| 22:34:00 | Keerthi assigns three tracks: push rate (Kishore), degradation (Lalita), regions (Ramesh). |
| 22:36:00 | Degradation level 2: approximate counts, comment previews hidden, Charcha refresh every 5 min, "lite" rebuilds. |
| 22:37:30 | Dark humour, and a paper garland for Duckworth. |
| 22:39:00 | Like counter switched to 64 sharded keys through hot config. |
| 22:41:00 | 15% of Mumbai traffic shifted to Hyderabad. |
| 22:41:33 | The push send completes: the remaining 32M at 60,000/s took about 533 s. |
| 22:44:00 | Singapore notify gate: hold pushes 10 s after `post-events`. |
| 22:52:00 | Errors 0.6%; feed p99 480 ms. |
| 23:40:00 | Degradation back to level 0. All green. Kalyani leaves the studio. |

### The war room

```plaintext
#inc-3318-results-night

keerthi.shetty    22:31  IC here. gateway mumbai 92% CPU, feed p99 2.4s and rising. graphs first.

  ┌───────────────────────────────────────────────────────────────┐
  │ PAGERDUTY  [TRIGGERED]  P1  feed-svc p99 > 2s (3 regions)     │
  │ also firing: rebuild-svc queue > 500k · redis-counters-41 CPU │
  │ value: p99 2,410 ms   error rate 6.2%   since 22:31:30        │
  └───────────────────────────────────────────────────────────────┘

ramesh.bose       22:31  is this a DDoS? request rate went 2.6M -> 3.9M in 60s
lalita.krishnan   22:32  WAF says 99% authenticated, current app versions. that's us.
kishore.das       22:32  it's sharan. he posted at 22:30. pushes at 250k/s since 22:30:04.
                         opens follow sends ~40s behind. look at the overlay.
kishore.das       22:32  throttling sender to 60k/s, most-recently-active first. 39M already out.
keerthi.shetty    22:32  ack. good call. do it.
kalyani.verma     22:33  The anchor just said "even Sangam is down" ON AIR. I am smiling at
                         a camera. Tell me something good.
keerthi.shetty    22:33  something good: posting and blocks are fine. feeds are slow, not
                         gone. 10 minutes for a real answer.
keerthi.shetty    22:34  tracks. push rate: kishore. degradation: lalita. regions: ramesh.
                         everyone else, hands off the console unless asked.
lalita.krishnan   22:35  feed errors are mostly waiting on rebuild-svc. 1.4M queued. 8k/s cap.
                         going to degradation level 2: lite rebuilds, no comment previews,
                         approximate counts, charcha every 5 min.
ramesh.bose       22:35  singapore: 404s on the post. post-events arrive at +0.4s, the row
                         at +2 to +6s. we push before we have the post. (humming stops)
keerthi.shetty    22:37  good news: the block button works. bad news: so does the
                         "everyone open the app at once" button.
lalita.krishnan   22:37  duckworth is wearing a garland
keerthi.shetty    22:37  duckworth is attending a wedding. stay on task.
kishore.das       22:38  counters shard-41 at 100%. one key, likes:{p_sharan}, 310k INCR/s
                         offered, 178k served. flipping counter.sharded=64 for that post.
ramesh.bose       22:41  moved 15% of mumbai to hyderabad. +20ms for them, mumbai CPU 78%.
kishore.das       22:42  I built the sender. this is my fault.
lalita.krishnan   22:42  You built a fast sender. We all reviewed it and none of us asked
                         what the door could take. Fix now, post-mortem later, no blame.
keerthi.shetty    22:52  errors 0.6%. feed p99 480ms. holding level 2 until 23:30.
kalyani.verma     22:53  The anchor just showed our graph going back down and said "they
                         fixed it in twenty minutes". I'll take it.
```

## 4 · Live debugging

### Step 1 · Who is calling, and why now?

Keerthi's first question was the gateway's breakdown by endpoint and client state.

```plaintext
gateway · all regions · 22:32:00 (1-min window)
  total RPS                          4.20M   (22:29: 2.61M)
  requests with cold_start=true      26%     (22:29: 3%)
  requests with x-retry-attempt>=1   9%   = 0.38M RPS
  top endpoints by growth:  /v2/config +31x · /v2/me +29x · /v2/feed +1.6x
                            /v2/posts/{id} +44x · /v2/posts/{id}/likes +40x
  client app versions current (>= 9.4): 89%
```

A quarter of all requests came from apps that had just cold-started. The same 9 endpoints grew together, in the same ratio, which is the signature of an app start-up sequence, not of users doing something new.

### Step 2 · Overlay the pushes on the opens

Kishore had built this panel for himself months ago, as a curiosity.

```plaintext
push send rate vs app opens · 22:29:30 to 22:34:00 (10 s buckets)
  sends/s    0 ... 250k 250k 250k 250k 250k 250k 250k 250k ... 60k 60k
  opens/s    0 ...   4k  31k  78k 112k 120k 118k 109k  96k ... 41k 30k
  lag (send to open, cross-correlation peak): 40 s
  open/send ratio at peak: 0.48
```

Opens followed sends 40 seconds behind, almost exactly in shape. At the peak, the open rate was 0.48 times the send rate, far more than the 18% that tap a push. The early recipients told their friends, screenshots spread, and phones that had not been pushed yet opened anyway. The push was the trigger, and the crowd amplified it.

> **Wait, why this?** *"Why not just send pushes slower, forever? Say 20,000 a second and never think about it again."* — Kishore
>
> **Reasoning and trade-offs:** A fixed slow rate is safe and simple, and it is how Sangam lived until Chapter 4. But it makes every breaking moment late for everyone: at 20,000 a second, the last of 71 million phones hears about Sharan's photo an hour later, from a friend, not from Sangam. That costs engagement, and it makes notifications feel random.
>
> Pacing to capacity sends as fast as the system can absorb the opens: fast when there is headroom, slower when there isn't, and always to the most likely openers first. The cost is a control loop to build and trust, and a dependency on good real-time capacity signals.
>
> A fixed slow rate wins when you can't measure capacity in real time, or when notifications are low-value enough that lateness doesn't matter (weekly digests).

### Step 3 · Where were the feed requests waiting?

Feed errors were 44% of all errors. Lalita traced a sample.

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

Twenty-three per cent of the openers hadn't used Sangam in over 30 days, so they had no timeline in Redis. Every one of them asked `rebuild-svc` to build one, synchronously, and `rebuild-svc` was capped at 8,000 a second. The queue grew by 19,600 a second. Every waiting feed request timed out at 2 seconds, and then the app retried after exactly 1 second, all together. It was a cache stampede with extra steps: a herd of cold keys, each one expensive to fill.

### Step 4 · One like counter

```bash
$ redis-cli -h redis-counters-41 --hotkeys
[00.00%] Hot key '"likes:{p_sharan}"' found so far with counter 255
$ redis-cli -h redis-counters-41 INFO commandstats | grep incr
cmdstat_incr:calls=91420117,usec=40113402,usec_per_call=0.44
$ redis-cli -h redis-counters-41 INFO cpu | grep used_cpu_user_main
used_cpu_user_main_thread:3611.42   # main thread at 100% for the last 3 minutes
```

Clients were offering 310,000 increments a second to one key. Sangam's own benchmark puts a shard on this hardware at about 180,000 simple operations a second, and it was serving 178,000. Every other key on shard 41 waited behind Sharan's wedding photo.

### Step 5 · Singapore's 404s

Ramesh took the region track. For every post ID that returned 404 in Singapore, he compared when the event arrived with when the row arrived.

```sql
SELECT percentile_disc(ARRAY[0.5, 0.99]) WITHIN GROUP (ORDER BY ev_arrived - committed) AS event_lag,
       percentile_disc(ARRAY[0.5, 0.99]) WITHIN GROUP (ORDER BY row_arrived - committed) AS row_lag
FROM   sg_post_arrivals
WHERE  post_id IN (SELECT post_id FROM sg_404s WHERE ts > '22:30');

 event_lag           | row_lag
---------------------+-------------------
 {00:00:00.4,0.7}    | {00:00:02.1,05.9}
```

The event got there first, by up to six seconds. `notify-svc` in Singapore saw the event, sent pushes, and the opens asked a local post store that didn't have the row yet. Kishore remembered Chapter 2. "It's the disappearing post again. Just with an ocean in the middle."

### Red herring: a DDoS

At 22:31 the request curve looked like an attack: 2.6 million to 3.9 million in a minute. Ramesh asked the question; Lalita answered it from the WAF.

```plaintext
WAF · 22:31 to 22:33
  authenticated sessions        99.2%
  app version >= 9.4            89%    (same as yesterday)
  geo match with user base      yes    (Mumbai 55 / Hyd 35 / Sgp 10, +-1)
  new IP /24s vs last hour      +2%
  top user-agent                SangamAndroid/9.4.2
```

An attack doesn't log in with real accounts, on current app versions, from exactly Sangam's geography. The "attack" was Sangam's own push. Ruled out.

### Red herring: the half-done graph migration

The graph-store migration was 60% done, with `graph-svc` dual-writing to the old Postgres shards and the new store. It was the newest, scariest thing on the board, so it got checked. Dual writes added 3 ms to follows only. Reads on the new store were p99 9 ms in all three regions. The shadow-read comparator samples 1% of reads asynchronously, off the request path. Ruled out, and left alone, which turned out to matter later.

### The root cause

One post was cheap. The doorbell was not: 250,000 pushes a second, with nothing tying that rate to the cost of the opens it would cause.

| Cause of errors at 22:32 (17% of requests) | Share of errors |
|---|---|
| Feed timeouts waiting on inactive-user rebuilds | 44% |
| Mumbai gateway shedding without priorities (dropping any request) | 27% |
| Like-counter shard timeouts | 18% |
| Singapore 404s before replication | 11% |

And the extra 1.6M RPS, accounted for:

| Source | RPS |
|---|---|
| Results-night baseline | 2.60M |
| Cold-start calls: 120,000 opens/s × 9 | 1.08M |
| Client retries (fixed 1 s, no jitter) | 0.38M |
| Extra likes on Sharan's post | 0.14M |
| **Total at 22:32** | **4.20M** |

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 22:32 | Throttle pushes to 60,000/s, most recently active devices first | The last fans hear about the post about 11 minutes after it went up; fan clubs complain |
| 22:36 | Degradation level 2: approximate counts, no comment previews, Charcha every 5 min, lite rebuilds | The app looks less alive; "1.2 Cr+" instead of exact likes |
| 22:39 | Sharded like counter for the hot post: 64 keys, summed every 1 s | Counts lag 1 s; a 40-second double-count bug during the switch |
| 22:41 | Shift 15% of Mumbai traffic to Hyderabad | About +20 ms for those users (illustrative) |
| 22:44 | Singapore notify gate: hold pushes 10 s after `post-events` | A blunt delay, not a guarantee |
| 22:48 | Remote config: client retries with jitter, at most 2 | 11% of installs run older versions that ignore it |

The degradation switch, as remote config:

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

At the post-mortem the next Monday, Kishore presented the timeline himself. He was nervous. Lalita had asked him to, the way Ramesh had once asked her to present the block incident. When he got to the overlay slide, she said the line that ended up on the cover of the doc: *"We built a faster doorbell and forgot the door."*

**Design goals:**

1. The rate of pushes is set by what reads can absorb, re-measured every few seconds.
2. A cold open costs at most 2 calls.
3. No single counter, post or region can be the bottleneck for a celebrity post.
4. A region never announces a post it cannot serve.
5. Under overload, shed by priority: safety and posting last.
6. Finish the graph-store migration with zero downtime and a rollback path.

**1. Admission-coupled push pacing (`notify-svc`).** Every 5 seconds the pacer computes the send rate from live headroom:

```plaintext
push_rate = min over each budget b of:
              (spare_capacity_b × 0.6) ÷ (cost_b per open × opens per push)

budgets: regional gateway RPS · rebuild-svc lite rebuilds · counter shards · provider ramp
```

- Devices most recently active go first, region by region, so the earliest opens are the cheapest (warm timelines).
- The rate ramps from 0 to its maximum over at least 60 seconds, as FCM's guidance asks, through a token bucket per provider.
- A 429 from a provider honours `retry-after`.

In practice the binding budget is usually `rebuild-svc`: as the push order reaches less active devices, more opens need a timeline built, so the rate falls on its own.

**2. Rich push and token hygiene.** The push payload carries a post snapshot (author, a truncated caption, a thumbnail URL and a `post_version`) within a 3.2 KB budget, under APNs's 4 KB limit, so a tap renders immediately. `apns-collapse-id` is the post ID. Tokens that return 410 Unregistered are pruned.

**3. Cold start through a BFF.** `GET /v3/bootstrap` returns config, me, the first feed page, the Ghanti count and Charcha in one response. A cold open from a push is now 2 calls: bootstrap and the post.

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

**4. Retries that spread out.** Exponential backoff with full jitter, a retry budget of 10% of requests per client, and `Retry-After` respected. A layered retry multiplies load at every layer; a budget caps the multiplication.

**5. Inactive users without a stampede.**

- A **lite timeline** is served at once: followed Sitara lists plus the top posts of the 50 closest followees. The full rebuild happens in the background at a controlled rate.
- **Pre-warming**: when a Sitara posts, `rebuild-svc` builds lite timelines for followers in push order, just ahead of their push.

**6. Like counters (`counter-svc`).** Hot posts get 64 shard keys per region, `likes:{post_id:0}` to `likes:{post_id:63}` (the shard number inside the hash tag, Chapter 3's lesson, so the keys land in different slots), one chosen at random per increment, behind a 1-second aggregation in each API pod. Each region increments only its own slot; the global count is the sum of the regions, a G-counter. Display is rounded in Indian numbering: "1.2 Cr".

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

**7. Edge-cached Sitara posts.** The public part of a Sitara post is cached at the CDN:

```plaintext
Cache-Control: public, max-age=5, stale-while-revalidate=30, stale-if-error=300
```

Request coalescing at each edge and at the origin shield holds concurrent misses behind the first, the technique Facebook described for live video. Personal state ("liked by me") comes from the tiny `post_viewer_state` field in bootstrap.

> **Wait, why this?** *"Why edge-cache a post for only 5 seconds? Cache it for an hour and the origin never hears about it."* — Ramesh
>
> **Reasoning and trade-offs:** The post object carries the like count and can be edited or taken down, so it has to look alive and must not outlive a takedown by long. With `max-age=5` and stale-while-revalidate, each edge location asks upstream about once every 5 seconds per object, whatever the number of viewers, and coalescing collapses simultaneous misses into one. The origin load is set by the number of edge locations, not by the 41,700 views a second. A takedown is purged explicitly, and the 5 seconds is the worst case if a purge is lost.
>
> An hour would save almost nothing more: once origin load is "one request per edge per 5 seconds", it is already tiny. Long TTLs win for immutable things: the photo itself is content-addressed and cached for a year.

**8. A cross-region notification gate.** This is Chapter 2's read-your-writes token, scaled to regions. Each region publishes a **replication watermark**: the commit timestamp up to which it has applied every post from each other region. `notify-svc` in region R sends a push only when R's watermark for the author's home region is at or past the post's commit timestamp. Reads for posts younger than 30 seconds that miss locally fall back to the home region.

**9. Priority load shedding at the gateway.**

| Priority | Traffic | Shed when |
|---|---|---|
| P0 | Posting, blocks and safety, auth | Never, by design |
| P1 | Feed and post reads | Last resort |
| P2 | Likes and counts | Before P1 |
| P3 | Charcha, suggestions, analytics beacons | First |

Shedding starts at P3 and moves up, driven by CPU and by queueing delay at the gateway.

**10. Finishing the graph-store migration.** The new graph store (objects and associations over a sharded key-value store with a write-through cache, in the style of Facebook's TAO) took over in the following weeks, in the order Stripe described for its own online migrations:

1. dual write (`graph-svc` writes both stores);
2. CDC backfill from the 32 Postgres shards;
3. shadow reads at 1%, then 10%, then 100%, with a comparator (mismatches 0.002%, fixed to zero);
4. read cutover, region by region;
5. stop writes to the old store.

A reverse CDC stream, new store to old, stays on for 30 days so that a rollback stays possible.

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

The pacing loop and the regional gate, together:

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

And the degradation levels the gateway and BFF move between:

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

At L1, Charcha slows and counts are approximate. At L2, comment previews go and rebuilds are lite. At L3, P2 and P3 traffic is shed.

**Rehearsal: the game day.** Six weeks later, the team simulated a 100-million-follower Sitara post on a 3.0M RPS baseline.

- Pushes were paced adaptively at **120,000–180,000/s**, fastest at the start.
- Peak traffic **3.9M RPS**; errors **0.04%**; feed p99 **290 ms**.
- **Zero** Singapore 404s.
- Like-counter shard maximum CPU **31%**.
- Cold-start calls per open: **2.1** (some older apps still made 9).

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why G-counters per region instead of one global counter?

*Asked by Lalita.*

**Reasoning and trade-offs:** A global counter needs every like in Singapore to make a round trip to wherever that counter lives, about 60 ms (illustrative), and it puts the counter back on one shard. A G-counter gives each region its own slot, which only that region increments. Increments never conflict, never cross regions synchronously, and the total, the sum of the slots, only ever grows and becomes exact once replication catches up. The cost: the count is briefly different in each region, and decrements (unlikes) need a second G-counter to subtract. **A single counter wins** when one region owns all the writes, or when the number must be exact at every moment, as for stock or money.

### Q2. Why not autoscale through it?

*Asked by Keerthi.*

**Reasoning and trade-offs:** The opens arrived within about 70 seconds of the first pushes. New capacity takes minutes: nodes, images, warm caches. Slack's outage on 4 January 2021 is the warning: a predictable surge of clients with cold caches arrived after the holidays, autoscaling tried to add 1,200 servers, and the provisioning system itself hit limits. Autoscaling is a slow control loop; a push storm is a step function. Pre-scale for events you know about (results night was known; Sharan's post wasn't), and pace the triggers you control. **Autoscaling wins** for slow ramps: the evening peak, a gradual campaign.

### Q3. Why show "1.2 Cr" instead of the exact number?

*Asked by Kalyani.*

**Reasoning and trade-offs:** At 310,000 likes a second, the exact number changes faster than anyone can read it. Serving it exactly means reading 64 shards in three regions on every view, and the answer is stale by the time it renders. A rounded number is honest about its precision, can be served from a cache that is a few seconds old, and looks the same to every viewer. The cost is the creator who wants the exact figure for a sponsor deck, served from an analytics page later. **Exact counts win** for money, contest votes (the Aalo photo walk in Chapter 1 was decided by likes, and needed them exact) and anything audited.

### Q4. Why is blocking P0 when likes are P2?

*Asked by Gauravi.*

**Reasoning and trade-offs:** A dropped like is an annoyance the user retries. A dropped block is a safety failure for a person who may be under attack at that moment, and Chapter 4 showed what "the block arrived late" means. Priorities encode values, not traffic share: blocks are a tiny fraction of requests, so protecting them costs almost nothing, and posting is the product. The cost of strict priorities is a more complex gateway and the need to label every endpoint correctly. **Treat everything equally** only if you never shed, which at 4.2M RPS is not a plan.

## 7 · The cliffhanger

**Seven weeks later. A Tuesday in early July, 11:05.**

The graph-store cutover finished three weeks ago, region by region. Reads and writes are on the new store. Writes to the 32 legacy Postgres graph clusters were switched off in `graph-svc` the same day, and the clusters wait for decommission. The reverse CDC stream (new store to old) is still on, as planned, for the 30-day rollback window.

Kishore has a habit now: once a week he opens panels nobody is responsible for. This one is the legacy fleet.

```plaintext
legacy graph shards (read-only since cutover, decommission in 30 days)
  write QPS (expected 0):  3.1
  application_name:        onboarding-importer
  db user:                 importer_rw
  reverse CDC new->old:    ON (rollback window)
```

Three writes a second, to a database nothing should be writing to. He half-remembers the name from the night of the comedian's five million doorbells. He thought it had been switched off.

At the Monday all-hands, Kalyani had announced two things. The board had approved decommissioning the 32 legacy graph clusters this quarter, saving about $380,000 a month (illustrative). And the leadership offsite, in ten days, would be in Prayagraj, "at the actual Sangam", with a chaos game day on the first morning. "We'll turn the old graph off on purpose and watch nothing happen."

Kishore stares at `3.1`. Then he opens the Why Book.

**→ Next: [Chapter 6 · The Confluence](#sc-s3-c6)**

## The maths, step by step

**1. Traffic split at 22:32.**

- Reads: 2,400,000 + 620,000 + 220,000 + 180,000 + 150,000 = **3,570,000 RPS**.
- Writes: 480,000 + 60,000 + 40,000 + 50,000 = **630,000 RPS**.
- Total: 3.57M + 0.63M = **4.20M RPS**. Read:write = 3.57 ÷ 0.63 ≈ **5.7:1**.

**2. Where the extra 1.6M came from.** Baseline 2.60M + cold-start calls 1.08M + retries 0.38M + extra likes 0.14M = **4.20M**. Retries check out: 9% of 4.2M = 0.378M ≈ 0.38M.

**3. Fan-out, still cheap.** 40,000 posts/s × 0.5% Sitara = 200 posts/s in pull mode. The rest: 39,800 × 140 = **5,572,000 ZADD/s**, split across three regions by follower home. Sharan's post added **1** `ZADD`.

**4. Push time.** 71,000,000 ÷ 250,000/s = **284 s**, 4.7 minutes. At FCM's default project quota of 600,000 per minute (10,000/s), the same send would take 71,000,000 ÷ 10,000 = 7,100 s, about 2 hours. That is why Chapter 4's 12.4M send took 1,240 s, 20.7 minutes, at the old 10,000/s cap.

**5. What actually went out.** From 22:30:04 to 22:32:40 is 156 s × 250,000 = **39M** pushes. The remaining 71M − 39M = 32M at 60,000/s took 32,000,000 ÷ 60,000 ≈ **533 s**, finishing at about 22:41:33.

**6. Opens.** 18% × 71M = 12.78M ≈ **12.8M** opens. At the peak, 120,000 opens/s × 9 calls = **1,080,000 RPS**. With the BFF, 120,000 × 2 = 240,000 RPS: a saving of **840,000 RPS**.

**7. The rebuild backlog.** 23% of 120,000 opens/s = **27,600 rebuilds/s**, against 8,000/s capacity. The queue grows 27,600 − 8,000 = **19,600/s**. After about 71 s: 19,600 × 71 ≈ **1.39M**, the 1.4M Lalita saw.

**8. The like hot key.** 310,000 `INCR`/s offered against about 180,000/s per shard (Sangam's own benchmark on its hardware). Served 178,000/s, so 132,000/s were timing out or queued.

After the fix: 310,000 increments over 64 keys spread across 8 shards is 310,000 ÷ 8 = 38,750 ops/s per shard. With 1 s pre-aggregation in 2,000 API pods, each pod sends one `INCRBY` per second for the post: **2,000 writes/s** in total, about **250 per shard**.

**9. Bandwidth for the photo.** 25,000,000 views ÷ 600 s = **41,667 views/s**, about 41,700. × 140 KB = 5.84 GB/s × 8 = **46.7 Gbit/s** from the CDN.

**10. Edge caching the post.** With `max-age=5`, each edge location revalidates each hot post about once per 5 s. With, say, 200 edge locations (illustrative), that is 200 ÷ 5 = 40 requests/s to the shield, and the shield coalesces them into about 1 request per 5 s to origin: **0.2 requests/s**, against 41,700 views/s.

**11. Push payload.** Budget 3.2 KB = 3,277 bytes, against APNs's 4,096-byte limit: 819 bytes of headroom for future fields.

**12. Memory and storage.** Timelines: 130,000,000 × 500 × 64 B = **4.16 TB**. Graph store: 7 TB × 3 replicas = **21 TB**.

**13. Cross-region replication.** 40,000 posts/s × 4.2 KB = 168 MB/s × 8 ≈ **1.3 Gbit/s** to each other region (illustrative, before compression).

**14. Pacing, rehearsal numbers.** The pre-warm budget was 40,000 lite rebuilds/s × 0.6 = 24,000/s. Early in the push order about 13% of devices need a rebuild: 24,000 ÷ 0.13 ≈ **185,000 pushes/s**. Later, about 20%: 24,000 ÷ 0.20 = **120,000 pushes/s**. Hence "120,000–180,000/s".

**15. Cost (illustrative).** About $14M a month ÷ 105M DAU ≈ **$0.13 per daily active user per month** (illustrative), down from about $0.16 in Chapter 4 (illustrative).

## In plain English

Imagine Mumbai's dabbawalas told to deliver 71 million lunchboxes in five minutes, to office buildings whose lifts carry 8,000 people a minute. The boxes arrive on time. Then everyone heads for the lifts at once, the lobbies jam, and the people who came for something else can't get upstairs either. The fix isn't fewer lunchboxes. It's pacing deliveries to what the lifts can carry, sending the boxes to the people nearest the lifts first, and keeping one lift reserved for emergencies.

Where the analogy breaks: people can leave a lunchbox unopened until it's convenient. Almost nobody waits to look at a film star's wedding photo.

## Edge cases and exceptions

- **Pacing needs honest headroom.** If the headroom signal is wrong (a stale metric, a region that looks healthy but isn't), the pacer sends too fast with confidence. It needs its own sanity limits.
- **Not every herd starts with a push.** A TV mention, a cricket wicket or a news alert from another app causes the same cold-start wave with no push to pace. The BFF, lite timelines, jitter and shedding still help; pacing can't.
- **Old app versions.** 11% of installs ignored the new retry config, and some still make 9 calls on a cold start. Server-side retry budgets and per-client rate limits are the backstop.
- **G-counters only grow.** Unlikes need a second counter to subtract (a PN-counter), and a display that never jumps backwards needs care when a region catches up.
- **The watermark gate trades lateness for correctness.** If replication to Singapore stalls, Singapore's pushes stall too. That is correct, but it needs an alert and a fallback (reads from the home region) or a stall looks like a silent outage.
- **5-second edge caching and takedowns.** If a takedown purge fails, the post stays visible for up to 5 seconds, or up to 300 seconds under `stale-if-error` while the origin is erroring. Takedown purges need confirmation and retries.
- **Rollback paths are writers too.** Any sync left running between the old and new stores copies whatever lands on its source side. Nobody checked who else still writes to the old store.

## How to use this in an interview

This chapter appears whenever the interviewer adds "and send a notification" to a feed design, or asks, "What happens when a celebrity posts?" after you've already solved fan-out.

**Things to say:**

1. "A push is a load-generating event. I'll pace notifications against read headroom, most likely openers first, ramping over a minute."
2. "Cold start is a hot path. I'd collapse it into one bootstrap call and give clients jittered retries with a budget."
3. "Hot counters get sharded keys and local pre-aggregation; across regions I'd sum per-region G-counters and show rounded numbers."
4. "In active-active, a region must not announce data it hasn't received. I'd gate notifications on a replication watermark."
5. "Under overload I shed by priority: analytics first, likes next, reads last, posting and safety never."

| Red flag | Strong answer |
|---|---|
| "Use a bigger push-provider plan." | Notices the provider isn't the bottleneck; the opens are. Couples the send rate to read capacity. |
| "Show exact like counts; it's just a counter." | Shards the counter, pre-aggregates, sums per-region G-counters, rounds for display. |
| "Active-active, so every region has everything." | Explains replication lag, events arriving before rows, and a watermark gate on notifications. |

**Bar-raiser follow-up:** *"Your pacer slows pushes when headroom is low. Every celebrity posts during the same cricket final. Who gets their push first, and is that fair?"*

**Answer:** Within one post, the most recently active devices go first, because they're cheapest to serve and most likely to care. Across posts, the pacer needs a policy: give each post a fair share of the push budget (round-robin by post), weighted by expected value, so one 90M-follower post can't starve a 2M-follower one for ten minutes. Personal notifications (replies, mentions) get their own reserved budget, because "someone replied to you" must never wait behind a celebrity. Fairness is a design choice: write it down, as with the partition keys in Chapter 4.

## Mini-challenges

> **Mini-challenge:** 71M pushes go out at 250,000/s, or at 60,000/s. How long does each send take? If app opens track the send rate (0.48 opens per push sent at the peak, including friends who open without waiting for their own push), what are the peak opens per second and the cold-start RPS at 9 calls per open?

<details><summary>Answer</summary>

Send times: 71,000,000 ÷ 250,000 = **284 s** (4.7 minutes); 71,000,000 ÷ 60,000 ≈ **1,183 s** (19.7 minutes).

Peak opens: 0.48 × 250,000 = **120,000 opens/s**, against 0.48 × 60,000 = **28,800 opens/s**. Pacing flattens the peak by 250,000 ÷ 60,000 ≈ **4.2×**.

Cold-start load at 9 calls: 120,000 × 9 = **1.08M RPS**, against 28,800 × 9 ≈ **259,000 RPS**. Total opens are about the same either way, around 12.8M; they arrive over 20 minutes instead of 5. That is the whole point of pacing: the same demand, spread so the peak fits the capacity you have. The cost is that the last fans hear 15 minutes later.

</details>

> **Mini-challenge:** At the peak there are 120,000 cold opens a second. A cold open costs 9 calls before the BFF and 2 after. How many requests per second does the BFF save at the peak? And if 9% of all requests are retries with the old fixed 1-second policy, how many retry RPS disappear when total traffic falls from 4.2M to 3.36M and retries drop to 2%?

<details><summary>Answer</summary>

BFF saving: 120,000 × (9 − 2) = 120,000 × 7 = **840,000 RPS**. The peak's cold-start component falls from 1.08M to 240,000 RPS.

Retries before: 9% × 4.2M = **378,000 RPS**, about 0.38M. New total: 4.2M − 0.84M = 3.36M RPS. Retries after, at 2% with jitter and a budget: 2% × 3.36M = **67,200 RPS**. Retry RPS removed: 378,000 − 67,200 ≈ **311,000 RPS**.

Together that is about 1.15M RPS of self-inflicted load gone, more than a quarter of the incident peak, without adding one server. Retries also matter beyond their count: fixed 1-second retries arrive in synchronised waves, so their instantaneous peaks are much worse than the average.

</details>

> **Mini-challenge:** Sharan's post gets 310,000 like increments a second. The counter is sharded into 64 keys spread across 8 Redis shards, and 2,000 API pods pre-aggregate for 1 second. How many operations per second hit each shard with sharding alone, and with sharding plus pre-aggregation?

<details><summary>Answer</summary>

Sharding alone: 64 keys across 8 shards is 8 keys per shard, and increments pick a key at random, so each shard gets 310,000 ÷ 8 = **38,750 ops/s**. That is well under Sangam's measured ceiling of about 180,000 per shard, but still a large share of a single-threaded shard's time.

With pre-aggregation: each of the 2,000 pods sums its likes for the post over 1 second and sends one `INCRBY` to one random key. That is **2,000 writes/s** in total, or 2,000 ÷ 8 = **250 writes/s per shard**, a 155× reduction from sharding alone.

The cost is up to 1 second of delay in the count and up to 1 second of lost increments if a pod dies, both invisible to a reader looking at "1.2 Cr".

</details>

## Check your understanding

1. **Recall: name the four contributing causes of errors at 22:32, with their shares.**

<details><summary>Answer</summary>

Feed timeouts waiting on inactive-user rebuilds, 44%; Mumbai gateway shedding without priorities, 27%; like-counter shard timeouts, 18%; Singapore 404s because pushes arrived before the post replicated, 11%. The trigger behind all four was a push rate of 250,000 a second that was not coupled to read capacity.

</details>

2. **Recall: what is a replication watermark, and how does `notify-svc` use it?**

<details><summary>Answer</summary>

It is the commit timestamp up to which a region has applied every post from another region. `notify-svc` in region R sends a push for a post only when R's watermark for the author's home region has reached the post's commit timestamp, so a tap can always be served locally. It is Chapter 2's read-your-writes token applied to whole regions.

</details>

3. **What happens if the headroom signal feeding the pacer freezes at a healthy value during a surge?**

<details><summary>Answer</summary>

The pacer believes there is spare capacity and keeps sending at its maximum, so the open wave can overload the gateways just as on results night. That's why the pacer also watches error rate and queueing delay directly, refuses to trust a metric older than 15 seconds, and falls back to a conservative fixed rate when its inputs look stale.

</details>

4. **What happens if replication from Mumbai to Singapore stalls for five minutes while a Sitara posts?**

<details><summary>Answer</summary>

The watermark in Singapore stops advancing, so Singapore's `notify-svc` holds pushes for that post: no 404s, but Singapore's users hear late. Reads of young posts that miss locally fall back to Mumbai, at about 60 ms extra (illustrative). A watermark-stall alert must page, or the hold looks like a silent notification outage.

</details>

5. **Which would you choose for a new celebrity's posts: push fan-out to timelines, or Sitara pull mode with edge caching? Why?**

<details><summary>Answer</summary>

Sitara pull mode with edge caching. Push fan-out of a 90M-follower post means up to 90M timeline writes per post, which no cluster absorbs at results-night load. Pull mode costs one `ZADD` per post plus a cheap merge at read time, and the public post object can be cached at the edge for 5 s. Push wins only for authors with modest active followings.

</details>

6. **Which would you choose for cold start: a BFF bootstrap endpoint or HTTP/2 multiplexing of the 9 existing calls? Why?**

<details><summary>Answer</summary>

The BFF bootstrap. Multiplexing saves connections and round trips, but the server still does 9 requests' worth of authentication, routing and fan-in. A bootstrap endpoint does the work once, can degrade parts (a lite feed, no comment preview) in one place, and is cacheable in pieces. Multiplexing wins when the calls are independent and change on different release cycles.

</details>

7. **Quick calculation: 120,000 opens a second, 23% inactive, `rebuild-svc` at 8,000 a second. How fast does the queue grow, and how long until it holds 1 million?**

<details><summary>Answer</summary>

Rebuild demand is 0.23 × 120,000 = 27,600/s. The queue grows at 27,600 − 8,000 = **19,600/s**. It reaches 1,000,000 after 1,000,000 ÷ 19,600 ≈ **51 seconds**, and 1.4M after about 71 s. Every feed request behind it waits, times out at 2 s and retries, which is why lite timelines are served immediately instead.

</details>

8. **Quick calculation: 25M views of a 140 KB image in 10 minutes. What is the CDN bandwidth in Gbit/s?**

<details><summary>Answer</summary>

25,000,000 ÷ 600 s ≈ 41,700 views/s. Then 41,700 × 140 KB ≈ 5.84 GB/s, and × 8 ≈ **46.7 Gbit/s**. Because the image is content-addressed and immutable, nearly all of it is served from the edge; the origin sees a handful of requests per edge location, not per view.

</details>

## Key takeaways

- **A push is a load test you schedule on yourself.** Pace notifications against read headroom, most likely openers first.
- **Cold start is a hot path.** Collapse it into a bootstrap call, and give clients jittered retries with a budget.
- **Cold caches make herds.** Serve a cheap lite answer now, rebuild in the background, and pre-warm ahead of the push.
- **Shard hot counters, sum G-counters across regions, round for display.**
- **Active-active needs watermarks.** A region must never announce what it can't yet serve.
- **Shed by priority, and let the priorities encode values:** safety and posting last.
- **A migration's rollback path is a writer too.** Know who else is writing.

## What next?

- **Next:** [Chapter 6 · The Confluence](#sc-s3-c6): a chaos game day in Prayagraj, a forgotten writer, and the master blueprint for Sangam.
- **Deep dive:**
  - [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control)
  - [Quiet hours, time zones and the drop blast](#sd-case-news-feed/h-deep-dive-11-quiet-hours-time-zones-and-the-drop-blast)
  - [One million likes a second that need not be writes](#perf-m09/h-q447-one-million-likes-a-second-that-need-not-be-writes)
  - [Recovery storms, thundering herds and cold restarts](#perf-m10/h-recovery-storms-thundering-herds-and-cold-restarts-q462-q469)
- **Challenge the team:**
  - Your app has a "breaking news" push. What is its open rate per send, and what is your read headroom tonight? If you can't answer both in a minute, who sets the send rate?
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
