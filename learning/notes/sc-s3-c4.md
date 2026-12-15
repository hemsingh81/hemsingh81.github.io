---
title: Sangam · Ch 4 · The block that didn't
track: The Scale Chronicles
date: 2026-12-15
summary: On T20 final night a bot purge parks Sangam's block events behind 1.92 million unfollows on one Kafka partition, and the team learns that a block must be strongly consistent at every enforcement point.
---

## In short

Sangam now has 38 million users, a sharded social graph and Kafka between its services. Blocks travelled on the same event topic as follows, under one ordering key, and every service that enforced a block trusted a cache fed by those events. On T20 final night, Trust and Safety ran a necessary clean-up: 3.1 million bot unfollows of one cricketer's account, all on one partition, along with the block events of anyone whose key hashed there. A 19-year-old creator facing a pile-on blocked 46 accounts, and each block took between 4 and 10 minutes to work. Platform-wide, about 41,000 replies, mentions and notifications reached people who had already blocked the sender. The fix treats a block as a safety decision rather than a count: strong checks at every enforcement point, a version token so caches can prove they are fresh, a separate lane for bulk work, and a block-enforcement SLO. Trending moves off a single hot Redis key onto stream processing with count-min sketches.

| Scale card | Value |
|---|---|
| Users | 38M registered, 12M DAU |
| Peak API traffic | 310,000 RPS (267,000 reads, 43,000 writes) |
| Data | graph 1.1 TB (12.2B edge rows); timelines 672 GB in RAM |
| Latency target | feed p99 400 ms; block enforcement p99 under 1 s (the new SLO) |
| Monthly cost | about $1.9M (illustrative) |

**You'll learn:**

- why a Kafka partition key is a fairness decision, and how one bulk job can starve everyone who shares its lane;
- how to choose strong, read-your-writes or eventual consistency per decision, not per system;
- how a version token (the Zanzibar "zookie" idea) lets a cache prove it is fresh enough to enforce a block;
- how to size a count-min sketch for trending, and why sliding windows beat tumbling ones for a trending tab;
- how graph sharding, WebSockets and collapsible pushes fit together at 38 million users.

> **Related tracks:** [How to choose a consistency rule](#sd-consistency/h-how-to-choose-the-rule) · [Choose the smallest unit that needs ordering](#messaging-delivery/h-choose-the-smallest-unit-that-needs-ordering) · [Deletes, edits, privacy and blocks in a news feed](#sd-case-news-feed/h-deep-dive-6-deletes-edits-privacy-and-blocks) · [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem)

## Previously on Sangam

Chapter 3 ended on a Tuesday in November, Month 18, with Gauravi Saxena circling one number in red: the block filter's cache, `blocked:{a}:{b}`, had a TTL of 300 seconds. "So a block can take five minutes to work?" Lalita said the events usually update it within a second. "Usually," said Gauravi. Kishore wrote in the Why Book: *"Why do follower counts and blocks share a topic?"* Then Kalyani arrived with champagne: 10 million users, and **Charcha** and real-time notifications for the T20 season.

In the nine months since, the team has grown from 34 engineers to 120. Hybrid fan-out held. The graph moved onto 256 logical shards across 32 Postgres clusters. Gauravi's question went into the backlog as "tune block cache TTL", priority medium. Kishore's never made it out of the notebook. Tonight is the T20 final.

## 1 · The scene and the scale numbers

**Sunday, 20:45. Month 27. Salt Lake Sector V, Kolkata.**

The new office has a proper incident room, but most of the team is on the sofas outside it: the T20 final is on the big TV and the Charcha dashboard on the screen beside it. Bengaluru and Pune are on a video bridge, arguing about the toss.

Keerthi Shetty is on call, her dented steel flask beside Duckworth, the rubber duck, who wears a paper cap in neither team's colours. The whiteboard behind her reads: **"Days since last fan-out incident: 268."** Someone has added, in a different pen, "don't jinx it".

Ramesh Bose is humming Rabindrasangeet. Lalita Krishnan has a partition diagram on a napkin. Kishore Das owns the trending counters and keeps glancing at the trend cluster's Redis panel. Kalyani Verma is in for Charcha's first big night; her mother is at home in Behala with the app open.

Down the corridor, Gauravi's Trust and Safety team has spent a week preparing a bot purge: 3.1 million fake accounts that followed "a cricketer" in the run-up to the final. Removing them is good, necessary work, scheduled for 21:05, "when things are calm".

| Metric | Value |
|---|---|
| Registered users | 38M (MAU 21M) |
| DAU | 12M; peak concurrent WebSocket connections **4.2M** (60 `ws-gateway` nodes × 70,000) |
| Peak API RPS (21:15) | **310,000** in total |
| Reads | 267,000: feed 160,000; post/profile 62,000; notification reads 24,000; search and Charcha 18,000; other 3,000 |
| Writes | 43,000: likes 30,000; comments 7,000; posts 3,200; follows, unfollows and blocks 2,800 (blocks about 300/s) |
| Read:write | 267,000:43,000, about **6.2:1** |
| Real time | 180,000 WebSocket events/s; mobile pushes 25,000/s |
| Fan-out | 3,200 posts/s × 140 active followers (push-mode authors) = **448,000 ZADD/s** |
| Engagement stream | `engagement-events`: **1.2M events/s** (impressions, likes, hashtag uses), 256 partitions |
| Graph | 6.1B follow edges stored in both directions = 12.2B rows, about **1.1 TB** with indexes; 410M block edges |
| Timelines | 21M monthly actives × 500 entries × 64 B = **672 GB** on 64 Redis shards (about 10.5 GB each) plus replicas |
| `graph-events` topic | 48 partitions, **key = target_id**; consumer capacity about 3,200 events/s per partition; normal inflow about 60/s per partition |
| Payloads | feed page 26 KB JSON (7.5 KB gzipped); post object 3.1 KB; WebSocket event about 350 B; engagement event about 160 B; graph event about 220 B |
| Bandwidth | feed API egress 9.6 Gbit/s; WebSocket 0.5 Gbit/s; engagement ingest 1.5 Gbit/s; images at the CDN about 360 Gbit/s, origin 14.4 Gbit/s at a 96% hit ratio |
| Latency SLO | feed p50 45 ms, p95 160 ms, p99 400 ms; notification delivery p95 under 5 s; **block enforcement: never written down** |
| Availability target | 99.95% |
| Team | 120 engineers; on call tonight: Keerthi (SRE), plus feed, graph and notify secondaries |
| Monthly cost | about $1.9M (illustrative) |

**The business goal.** Charcha has to look alive on the biggest cricket night of the year: a media partner will show "what Sangam is talking about" on its post-match show. Real-time notifications shipped two months ago and top the user survey. Nobody has a goal written for blocks, because blocks "just work".

## 2 · The architecture before it breaks

Here is the part of Sangam that matters tonight: how a block travels, and how trending is counted.

```mermaid
flowchart LR
  app["Mobile app"] --> gw["API gateway"]
  gw --> gsvc["graph-svc"]
  purge["Bot-purge job<br/>Trust and Safety"] --> gsvc
  gsvc --> gdb["graphdb<br/>256 logical shards<br/>on 32 clusters"]
  gsvc --> ge["Kafka graph-events<br/>48 partitions<br/>key target_id"]
  ge --> feed["feed-svc consumer"]
  ge --> notify["notify-svc consumer"]
  ge --> reply["reply path<br/>in adda-core"]
  feed --> bc["Redis block cache<br/>TTL 300 s"]
  notify --> bc
  reply --> bc
  notify --> ws["ws-gateway<br/>60 nodes"]
  gw --> trend["Redis trend counters<br/>INCR per tag per minute"]
  cron["Ranking cron<br/>every 60 s"] --> trend
```

**The block path, step by step:**

1. A user taps **Block** on an account. The app calls `POST /v2/blocks`.
2. `graph-svc` writes the block on the blocker's shard (`blocks` table), deletes any follow edges in both directions, and returns `200` in about 6 ms. The app shows "Blocked".
3. `graph-svc` publishes `block_added` to `graph-events`. The ordering field is `target_id`: for a follow, the followee (whose count changes); for a block, **the blocker** (whose block list changes). Lalita approved that rule in the Chapter 3 design review.
4. Three consumers read `graph-events`: `feed-svc` (which also removes the blocked person's posts from the blocker's timeline), `notify-svc`, and the reply path inside `adda-core`. Each applies the event to a **block view**: a Redis set per user, `block_view:{user}`, built only from events. It exists because blocks live on the blocker's shard, so "has either of these two blocked the other?" would be two reads on two shards.
5. In front of the view sits a pair cache, `blocked:{a}:{b}`, with a TTL of 300 seconds. Every enforcement point asks the pair cache first. On a miss it checks the view in both directions and caches the answer, usually `0`, for five minutes. A view that has no entry means "no block known", so the request is allowed.
6. Search results and Charcha previews never check blocks at all. They were "read-only surfaces" when they were built.

**The reply path, the one that will hurt someone tonight:**

```ruby
# adda-core/app/services/reply_guard.rb (before)
def can_reply?(author_id, replier_id)
  key = "blocked:#{author_id}:#{replier_id}"
  cached = BlockCache.get(key)
  return cached == "0" if cached                 # trust the answer, whatever its age

  blocked = BlockView.member?(author_id, replier_id) ||   # built from graph-events,
            BlockView.member?(replier_id, author_id)      # so it is as late as the events
  BlockCache.set(key, blocked ? "1" : "0", ex: 300)       # the answer lives 5 minutes
  log(block_check: blocked ? "view_blocked" : "cache_miss_assumed_allowed")
  !blocked
end
```

It is the cache-aside shape the team used for follower counts, where it is exactly right. The trouble is what it assumes: that "the view will hear about it soon" is good enough for a block, and that a five-minute-old "not blocked" is still true.

**Trending, version one.** Every API pod that sees a hashtag runs `INCR trend:{tag}:{minute}` on a small Redis cluster, and a cron job ranks the last 15 minutes once a minute.


## 3 · The mistake and the war room

### The mistake

The system allowed a block to be treated as eventually consistent data, like a follower count, instead of as a promise made to a person. With no block-enforcement SLO, nobody had measured how long "Blocked" took to become true. And one ordering key meant a bulk job and a frightened person's safety action could share a lane.

Each decision was reasonable alone. Keying by `target_id` gave exact counts without locks. The pair cache kept 160,000 feed reads a second off the block view. The purge was good work. Nothing connected them: no bulk lane, no priority for safety events, no per-partition lag alert. The aggregate alert summed 48 partitions, and one sick partition hides well in a sum.

### Live incident timeline

| Time | Event |
|---|---|
| 20:45:00 | The final starts. 240,000 RPS. Charcha shows #T20Final at the top. |
| 21:05:00 | The Trust and Safety bot purge starts: 3.1M unfollows targeting the cricketer. Partition 17's inflow jumps to 5,200 events/s. |
| 21:06:30 | Alert: `redis trend shard CPU > 95%`. Charcha freezes on tags from 21:05. |
| 21:12:00 | A 19-year-old dance creator, facing a pile-on of abusive replies and mentions after a video went viral, starts blocking accounts. She blocks 46 in about 8 minutes. |
| 21:15:00 | Peak: **310,000 RPS**. Feed p99 380 ms. Every infrastructure panel except the trend cluster is green. |
| 21:16:22 | Her first block finally takes effect, 4 minutes 22 seconds after she tapped it. Nobody knows this yet. |
| 21:18:40 | A support escalation reaches Gauravi: "Blocked accounts' replies are still arriving." |
| 21:20:30 | Screenshots of replies still arriving spread on a rival network: "Sangam's block button doesn't work." |
| 21:21:00 | Gauravi walks into the incident room. "Stop whatever is delaying blocks. Now." Keerthi pauses the purge job. Partition 17's lag stops growing at 1.92M. |
| 21:23:00 | `graph-events` lag by partition: p17 at 1,918,442; all others under 1,000. |
| 21:25:00 | CEO interruption: a journalist is asking whether Sangam's block button "is decorative". |
| 21:27:00 | Phase A: synchronous `is_blocked` check on reply create, mention notifications and push send. |
| 21:28:30 | A joke lands badly. "Humour budget: spent" goes on the whiteboard. |
| 21:30:44 | Her last block takes effect. From her first tap to her last block working: about 19 minutes. |
| 21:31:00 | Partition 17 drained. |
| 21:35:00 | Pair-cache TTL dropped from 300 s to 10 s. |
| 21:40:00 | `notify-svc` retracts 41,000 in-app notifications delivered after a block. Gauravi's team contacts the creator directly. |
| 22:00:00 | The purge restarts on a separate topic, rate-limited to 500 events/s. |
| 22:15:00 | Charcha back, on counters pre-aggregated in each pod for 1 s. |

### The war room

```plaintext
#inc-2741-trend-cluster  (renamed 21:22 to #inc-2741-blocks-delayed)

keerthi.shetty   21:06  ack. trend cluster shard-3 CPU 98%, ops 131k/s. charcha frozen since 21:05.
                        graphs first. kishore with me.

  ┌──────────────────────────────────────────────────────────────┐
  │ PAGERDUTY  [TRIGGERED]  P2  redis-trend shard-3 CPU > 95%    │
  │ service: trend-counters   since 21:06:30   escalation: sre   │
  │ value: 98.4%   ops/s: 131,220   p99: 14.2 ms                │
  └──────────────────────────────────────────────────────────────┘

kishore.das      21:08  hotkeys: trend:{t20final}:2107. one key, ~95k INCR/s.
kalyani.verma    21:09  The partner's post-match show starts at 23:00 and they want
                        Charcha on air. Is this a 23:00 problem or a now problem?
keerthi.shetty   21:10  now problem for charcha, not for the site. feed p99 370ms. green.
gauravi.saxena   21:19  Escalation: a creator says blocked accounts are still replying to
                        her. Who owns blocks end to end tonight? Also: our bulk purge
                        started at 21:05. Could that be in the same pipe?
lalita.krishnan  21:20  It's on graph-events, same as blocks. Checking per-partition lag.
gauravi.saxena   21:21  Stop whatever is delaying blocks. Now. I'll explain the purge to
                        whoever needs it explained.
keerthi.shetty   21:21  purge job paused. lag on p17 stopped growing.
lalita.krishnan  21:23  p17 lag 1,918,442, every other partition under 1,000. The purge is
                        one target_id, so one partition. Blocks hashing to 17 queue behind it.
lalita.krishnan  21:23  I approved that key. Ordering by target for exact counts. I didn't
                        think about who else shares the lane.
ramesh.bose      21:24  We all approved it. Fix first, minutes later.
kalyani.verma    21:25  A journalist is asking if Sangam's block is "decorative". I need one
                        sentence I can say that is true. Not a sentence that sounds good.
gauravi.saxena   21:26  Then don't say "it works". Say: "Some blocks tonight took minutes
                        to apply. We are fixing it now and contacting affected users."
kalyani.verma    21:26  Sending that. Thank you.
keerthi.shetty   21:27  phase A: flag block.sync_check=on. sync is_blocked() on reply,
                        mention, push. graph-svc +18k reads/s, fine.
kishore.das      21:28  the block button works perfectly, it's just very... patient
gauravi.saxena   21:28  There is a 19-year-old reading those replies right now.
kishore.das      21:29  sorry. that was wrong of me.
keerthi.shetty   21:29  noted, and thanks. whiteboard: "humour budget: spent". back to it.
keerthi.shetty   21:31  p17 drained. block-to-enforce on new test pairs: 41ms.
gauravi.saxena   21:32  List every notification delivered after a block tonight. We retract
                        them, and my team calls her.
```

Later, Kishore wrote in the Why Book: *"Why did it feel like a numbers problem to me and a person problem to her? Because it was both, and I only looked at one."*

## 4 · Live debugging

Keerthi split the room: the trend cluster to Kishore and a Pune engineer, the block delay to Lalita, Ramesh and Gauravi. "Graphs before guesses," she said, "and Gauravi decides when we're done, not us."

### Step 1 · Reproduce the broken promise

First, the creator's own thread. The reply guard logs every decision, and Gauravi's team had her (redacted) account ID.

```bash
$ grep 'author=u_7731' /var/log/adda-core/reply_guard.log | grep '21:18:0'
21:18:02.114 reply_guard author=u_7731… replier=u_5120… block_check=cache_miss_assumed_allowed
             view=block_view:u_7731 view_partition=17 partition_applied_through=21:13:00.410
21:18:09.420 reply_guard author=u_7731… replier=u_0884… block_check=cache_hit value=0 age=212s
```

Two shapes of one failure. In the first, the pair cache missed and her block view didn't know: she had blocked that account at 21:16:40, but the view had only applied events produced up to 21:13:00. In the second, the pair cache still held a "not blocked" answer from 212 seconds before.

Then Gauravi's two test accounts, `tns_test_a` and `tns_test_b`, to see whether the problem was everywhere. B replies to A's post, A blocks B, and B replies again ten seconds later.

```bash
$ sg-cli reply --as tns_test_b --post 77310…  --text "before"
201 Created
$ sg-cli block --as tns_test_a --target tns_test_b
blocked  graph_shard=113  took=6ms  event_partition=29
$ sleep 10
$ sg-cli reply --as tns_test_b --post 77310…  --text "after"
201 Created  reply_id=88123…
$ grep 88123 /var/log/adda-core/reply_guard.log
21:24:41.902 reply_guard author=4401… replier=9902… block_check=cache_hit value=0 age=11s
$ redis-cli -h redis-blockcache-1 SISMEMBER block_view:4401 9902
(integer) 1
```

On healthy partition 29 the view had the block within half a second, but the guard never asked it: the pair cache still held the `0` from the first reply, with nearly five minutes to live. "So there are two clocks," Lalita said. "How late the view is, and how old the cached answer is. Tonight, for her, both are bad."

### Step 2 · Consumer lag, per partition

The aggregate lag alert had never fired. Lalita asked for the breakdown.

```bash
$ kafka-consumer-groups --bootstrap-server kafka-graph:9092 \
    --describe --group feed-graph
GROUP       TOPIC         PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG       CONSUMER-ID
feed-graph  graph-events  16         899,110,903     899,111,377     474       feed-graph-7
feed-graph  graph-events  17         912,447,019     914,365,461     1,918,442 feed-graph-8
feed-graph  graph-events  18         903,004,512     903,004,840     328       feed-graph-8
...
(other 43 partitions: lag 41 to 912)
```

The producer metrics showed 5,200 events a second arriving on partition 17 and 3,200 a second consumed: lag grew by 2,000 a second, 1.92 million in sixteen minutes. Paused, it drains at 3,200 a second: about 600 seconds, so 21:31.

> **Wait, why this?** *"Why not just add more consumers to the graph-events group? Scale it out and the lag goes away."* — Kishore
>
> **Reasoning and trade-offs:** Within one consumer group, each partition is owned by exactly one consumer at a time; extra consumers beyond the partition count sit idle. Partition 17 had one owner whether the group had 16 members or 160, and that owner was already running flat out at 3,200 events a second.
>
> Kafka's ordering promise is per partition, which is why one partition can't be split across consumers without giving it up. The lane was the problem, not the lane's speed: a faster consumer would shorten the stall, but a 3.1-million-event job can outrun any one consumer, and safety events would still wait behind bulk ones.
>
> Adding consumers wins when lag is spread across many partitions because the whole group is under-provisioned. It is the wrong move when one key owns the backlog.

### Step 3 · What is actually on partition 17

Ramesh sampled the partition with `kcat` and counted event types and producers.

```bash
$ kcat -b kafka-graph:9092 -t graph-events -p 17 -o -10000 -c 10000 -e -f '%s\n' \
    | jq -r '[.type, .target_id, .producer] | @tsv' | sort | uniq -c | sort -rn | head
   9958  unfollow     3310457720018  tns-bot-purge
     21  follow       ...            graph-svc
      9  block_added  ...            graph-svc
      5  block_removed ...           graph-svc
```

99.6% of the last 10,000 events were the purge: one `target_id` (the cricketer), producer `tns-bot-purge`. In between, like cars behind a lorry on a single-lane ghat road, were the follows and blocks of everyone whose key hashed to 17.

### Step 4 · How late were blocks, and for whom

The consumers log when they apply each block. At 21:36, after the drain, Lalita joined that with the commit time.

```sql
SELECT (hash_partition(target_id, 48) = 17)               AS on_p17,
       count(*)                                           AS blocks,
       percentile_disc(0.50) WITHIN GROUP (ORDER BY applied_at - committed_at) AS p50,
       percentile_disc(0.99) WITHIN GROUP (ORDER BY applied_at - committed_at) AS p99,
       max(applied_at - committed_at)                     AS worst
FROM   block_enforcement_log
WHERE  committed_at BETWEEN '21:05' AND '21:31'
GROUP  BY 1;

 on_p17 | blocks  |   p50    |   p99    |  worst
--------+---------+----------+----------+----------
 false  | 458,250 | 00:00:00.4 | 00:00:02.3 | 00:00:07.9
 true   |   9,750 | 00:05:00 | 00:09:54 | 00:10:00
```

About 9,750 blocks landed on partition 17 in the 26-minute stall window. Their delay rose by 0.625 s for every second the purge ran, peaked at 600 s for a block at 21:21, then fell to zero as the partition drained. Median: about 5 minutes.

### Step 5 · Why her, and why healthy partitions leaked too

Two things still didn't fit. Why were all of the dance creator's blocks slow, when block events go to 48 partitions? And why did the test pair on healthy partition 29 leak as well?

The first answer was in the schema. For a block, `target_id` is the blocker, so all 46 of her blocks carried her user ID as the key. Her ID hashes to partition 17. Kishore, back from the trend cluster for a minute, said what everyone was thinking: "One in 48. That's terrible luck." Lalita shook her head. "It's not luck. About 9,700 other blocks had the same luck tonight. Their owners just weren't being piled on." Kishore opened the Why Book to November and turned it round so she could read his question. She nodded.

The second answer was in what the consumers update. In November Lalita had told Gauravi that the events update the cache. They don't: a block event adds the blocked ID to `block_view:{user}`, but never touches the pair cache, because the consumer can't know which pair keys exist. So a `0` cached before the block outlives it by up to 300 seconds, on every partition, every night. In a pile-on, every account that has already replied has cached a `0`. Search keeps its own per-pod copy of block lists for 300 seconds, and the Charcha preview cards don't check at all.

"A cache that can only expire, and never be told, is a promise with a five-minute delay printed in very small type," Ramesh said, and stopped humming.

### Red herring: the trending hot key

It was loud and it was real. The trend cluster's shard 3 was pinned at 98% CPU by one key.

```bash
$ redis-cli -h redis-trend-3 --hotkeys
# Scanning the entire keyspace to find hot keys ... (maxmemory-policy allkeys-lfu)
[00.00%] Hot key '"trend:{t20final}:2107"' found so far with counter 255

$ redis-cli -h redis-trend-3 INFO stats | grep instantaneous_ops
instantaneous_ops_per_sec:131220
```

`#T20Final` alone took about 95,000 `INCR`s a second, on one key, on one single-threaded shard. Kishore's fix: count in each pod for one second, then send one `INCRBY` per tag. Six hundred pods means 600 writes a second. But was it connected to blocks?

`redis-cli --latency` on the block cache, a different cluster, showed 0.61 ms average. Block delays were zero by 21:31, and the trend fix shipped at 22:15. The hot key froze Charcha; it did not delay a single block. Ruled out, and fixed anyway.

### Red herring: "the app caches old replies"

At 21:33 an iOS engineer suggested the screenshots showed replies cached in the app before the block. A join of `notification_deliveries` against `blocks` settled it.

About 41,000 replies, mentions and notifications were delivered by Sangam's servers after the block had committed. The app showed what it was sent. Ruled out.

### The root cause

The system promised "Blocked" at the moment of the tap, but enforced it whenever an event arrived, and the event shared an ordering lane with a bulk job.

| Path of the 41,000 post-block deliveries | Share | Deliveries |
|---|---|---|
| Partition-17 lag: block events not yet applied | 88% | about 36,080 |
| Stale 300 s "not blocked" answers on healthy partitions (pair cache never told; per-pod copies in search) | 9% | about 3,690 |
| Paths with no block check at all (Charcha previews, search) | 3% | about 1,230 |
| **Total** | **100%** | **about 41,000** |

Three conditions, each harmless alone: a shared ordering key, caches with no proof of freshness, and no SLO for the property users care about most.

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 21:21 | Pause the bot purge | Bot follows linger another day |
| 21:27 | Flag `block.sync_check=on`: a synchronous `is_blocked(a,b)` call to `graph-svc` on reply create, mention notifications and push send, ignoring the pair cache and the view | +4 ms p50 on those paths; `graph-svc` read load up 18,000/s (two shard reads each, because blocks still live on the blocker's shard) |
| 21:35 | Pair-cache TTL dropped from 300 s to 10 s | Pair-cache hit ratio falls from 97% to 81%; more view lookups |
| 21:40 | Retract the 41,000 in-app notifications delivered after a block | Pushes can't be unsent; Gauravi's team contacts the most affected users |
| 22:00 | Re-run the purge on a separate, temporary topic at 500 events/s | 3.1M events at 500/s take about 1.7 hours |
| 22:15 | Pre-aggregate trending counts in each API pod for 1 s, then one `INCRBY` per tag per pod | Charcha is 1 s staler; a pod crash loses up to 1 s of counts (fine for trending) |

The 21:27 hotfix, as shipped:

```ruby
# adda-core/app/services/reply_guard.rb (hotfix, 21:27)
def can_reply?(author_id, replier_id)
  if Flags.on?("block.sync_check")
    # Ask the source of truth. Two single-shard reads inside graph-svc, about 4 ms.
    return !GraphSvc.is_blocked(author_id, replier_id, timeout_ms: 50)
  end
  legacy_can_reply?(author_id, replier_id)
rescue GraphSvc::Timeout, GraphSvc::Unavailable
  Metrics.incr("reply_guard.fail_closed")
  false   # fail closed: a delayed reply is an annoyance, a delivered one can be harm
end
```

Ramesh noted the cost: if `graph-svc` has a bad minute, nobody can reply. "For one minute," Gauravi said. "That is the right trade."

### Phase B · The permanent fix

The redesign took six weeks. Gauravi wrote the design doc's first sentence: *"When a person taps Block, the blocked account must not reach them again through any Sangam surface, starting from the moment we show the word 'Blocked'."*

**Design goals:**

1. **Never "falsely allowed" after the ack.** Brief false "blocked" answers while an unblock propagates are acceptable.
2. **An SLO for the promise:** tap to enforcement everywhere, p99 under 1 s, probed continuously.
3. **No bulk job can delay a safety action**, whatever its size.
4. **Cheap on hot paths:** no database call per feed request at 160,000 a second.
5. **Charcha survives** ten times tonight's #T20Final without a hot key.

**1. A consistency matrix in the design docs.**

| Decision | Consistency rule | Why | Mechanism |
|---|---|---|---|
| Blocks, privacy settings, account takedowns, DMs | **Strong at every enforcement point** | A wrong "allowed" can harm a person | `block_pairs` point checks; versioned caches that must prove freshness |
| Your own posts, follows and settings | **Read-your-writes** | You notice your own writes vanish (Chapter 2) | LSN tokens; `blk_ver` token for your own blocks |
| Follower counts, Charcha, suggestions, follower lists shown to others | **Eventual** | A wrong answer only looks odd for a few seconds | Events, caches with TTLs |

> **Wait, why this?** *"Why not make all graph reads strongly consistent and stop arguing about which is which?"* — Ramesh
>
> **Reasoning and trade-offs:** Follower counts and suggestions are read on almost every feed and profile request, about 222,000 RPS. Sending all of that to 32 shard primaries would multiply their load for no benefit a user could see. A follower count two seconds stale harms nobody.
>
> Strong consistency costs latency, availability (a primary in trouble now blocks the request) and money (primaries are your most expensive capacity). Spend it where a wrong answer harms a person; save it where a wrong answer only looks odd.
>
> All-strong wins in a small system where every read already hits one primary and the cost is invisible: Sangam in Chapter 1, not at 310,000 RPS.

**2. One read decides a pair.** Blocks stay on the blocker's shard for listing, but enforcement reads a pair table with both directions in one row on one shard.

```sql
-- On the pair's shard: logical shard = hash(lo_user, hi_user) mod 256.
CREATE TABLE block_pairs (
  lo_user       bigint  NOT NULL,              -- min(a, b)
  hi_user       bigint  NOT NULL,              -- max(a, b)
  lo_blocks_hi  boolean NOT NULL DEFAULT false,
  hi_blocks_lo  boolean NOT NULL DEFAULT false,
  PRIMARY KEY (lo_user, hi_user),
  CHECK (lo_user < hi_user)
);
-- On the blocker's shard: the list plus a per-user version.
CREATE TABLE blocks         (blocker_id bigint, blocked_id bigint, created_at timestamptz,
                             PRIMARY KEY (blocker_id, blocked_id));
CREATE TABLE block_versions (user_id bigint PRIMARY KEY, ver bigint NOT NULL DEFAULT 0);

-- is_blocked(a, b): one primary-key read on one shard, about 1 ms.
SELECT lo_blocks_hi OR hi_blocks_lo FROM block_pairs WHERE lo_user = :lo AND hi_user = :hi;
```

**3. A version token, so caches can prove they are fresh.** Zanzibar stores a consistency token (a "zookie") with content at write time, and later checks use a snapshot at least that fresh. It prevents "the new enemy problem": applying an old access list to new content, which is exactly what a late block is. Sangam only needs freshness per user:

```go
// graph-svc: Block(a, b). The ack is sent only after step 3.
func (s *Svc) Block(ctx context.Context, a, b UserID) (Version, error) {
    lo, hi := minmax(a, b)
    // 1. The authoritative pair row. Point checks are safe from here on.
    if err := s.pairShard(lo, hi).UpsertBlock(ctx, lo, hi, a); err != nil {
        return 0, err
    }
    // 2. Blocker's shard, one transaction: list row, version bump, outbox row.
    ver, err := s.userShard(a).BlockTx(ctx, a, b) // INSERT blocks; ver = ver + 1; outbox
    if err != nil {
        return 0, err // the client retries; Block is idempotent
    }
    // 3. Mirror versions to Redis for both people ("set if greater" in Lua).
    s.redis.SetIfGreater(ctx, "blk_ver:"+a.String(), ver)
    s.redis.Bump(ctx, "blk_ver:"+b.String())
    return ver, nil // the app shows "Blocked" and keeps ver as its token
}
```

Every enforcement point now uses one of two modes:

- **Point check** for low-volume paths: reply create (7,000/s), mention notifications, push send, DMs. Call `is_blocked`, one primary-key read. No cache at all.
- **Versioned cache** for high-volume paths: the feed filter (160,000/s), search, Charcha previews. Each pod caches a user's block set (both directions), tagged with the version it was built at, and uses it only if that tag is at least `blk_ver:{user}` and the request's token. Otherwise it refreshes first.

```go
// feed-svc: the filter's freshness rule.
func (f *Filter) blockSet(ctx context.Context, viewer UserID, token Version) BlockSet {
    want := max(token, f.redis.GetVersion(ctx, "blk_ver:"+viewer.String())) // missing => Unknown
    if bs, ok := f.l1.Get(viewer); ok && want != Unknown && bs.Ver >= want {
        return bs // provably fresh enough
    }
    return f.refresh(ctx, viewer) // graph-svc read; refills L1 tagged with the new version
}
```

The trade-off is Zanzibar's: while a change propagates you may see a false "blocked", never a false "allowed". If the Redis mirror loses keys, versions read as unknown and caches refresh: slow for a minute, still safe.

**4. Event lanes, so bulk work can never queue ahead of a person.**

```yaml
# kafka topics after the fix (shape only)
safety-events:  {partitions: 24, key: blocker_id, consumers: priority pool, page_if_max_lag_over: 30s}
graph-bulk:     {partitions: 48, key: job_id, producer_rate_limit_per_job: 2000/s, page: never}
graph-events:   {partitions: 48, key: edge_id, use: counts and suggestions, page_if_max_lag_over: 120s}
```

Enforcement no longer depends on any topic: the pair row and the version do that. `safety-events` drives the clean-ups after a block (timeline removal, retractions). Keying `graph-events` by `edge_id` keeps follow-then-unfollow of one edge in order, which is all exact counts need: increments commute.

**5. Trending on a stream (`trend-svc`),** led by Kishore, with no hot keys.

- `engagement-events` (1.2M events/s, 256 partitions) feeds a Flink job. Weighted hashtag uses are about 60,000/s.
- Each subtask builds a **count-min sketch per minute** per language and region (ε = 0.0001, δ = 0.001: width 27,183, depth 7, 761 KB). Sketches with the same shape add cell by cell, so subtasks merge partial sketches without a hot key.
- A **Top-K** of 1,000 candidates rides alongside (the idea Redis Top-K describes for trending hashtags), so only plausible tags are queried.
- A **sliding window** of 15 minutes, sliding every minute, is the sum of 15 one-minute sketches: 11.4 MB per language and region. Allowed lateness is 30 s; later events are dropped.
- **Score** = `count_15m / (baseline_same_hour_7d + 100)`, floor 20,000 uses, then a **safety filter** (tags used to target people). Charcha reads one Redis key, rewritten every 60 s.

**6. Graph sharding.** 256 logical shards on 32 clusters (8 each, so clusters can split by moving whole logical shards). `following` is keyed by `follower_id`, `followers` by `followee_id`, and Sitara follower lists sit in 64 buckets (`followee_id, bucket = hash(follower_id) mod 64`) so fan-out reads 64 small ranges in parallel.

**7. Real-time notifications.** `ws-gateway` holds 60 × 70,000 sockets with a ping every 30 s; a consistent-hash registry maps users to nodes. `notify-svc` pushes to mobile only when there is no live socket, and groups "X and 41 others liked your post" with APNs collapse IDs (at most 64 bytes) and FCM collapse keys (at most four stored per device). Every send does a last-mile `is_blocked` point check.

### The architecture after the fix

```mermaid
flowchart LR
  app["Mobile app"] --> gw["API gateway"]
  gw --> gsvc["graph-svc"]
  gsvc --> pairs["block_pairs<br/>on the pair shard"]
  gsvc --> ver["Redis blk_ver<br/>per user"]
  gsvc --> safety["Kafka safety-events<br/>24 partitions, key blocker_id"]
  jobs["Purges and imports"] --> bulk["Kafka graph-bulk<br/>2,000 per s per job"]
  gw --> point["Point checks<br/>reply, mention, push, DM"]
  point --> gsvc
  gw --> feed["feed-svc<br/>versioned block cache"]
  feed --> ver
  safety --> clean["Clean-up consumers<br/>timelines, retractions"]
  gw --> eng["Kafka engagement-events<br/>256 partitions"]
  eng --> flink["trend-svc on Flink<br/>CMS plus Top-K"]
  flink --> charcha["Charcha key<br/>refreshed every 60 s"]
```

The block, end to end, as rehearsed:

```mermaid
sequenceDiagram
  participant C as Blocker app
  participant G as graph-svc
  participant P as block_pairs shard
  participant V as Redis blk_ver
  participant O as Blocked user app
  participant R as Reply guard
  C->>G: POST /v2/blocks
  G->>P: upsert pair row
  G->>G: blocker shard tx with list row, version bump, outbox row
  G->>V: set blk_ver if greater, for both users
  G-->>C: 200 Blocked, token ver 912
  O->>R: POST reply to blocker
  R->>G: is_blocked
  G->>P: primary-key read
  P-->>G: true
  G-->>R: blocked
  R-->>O: 403 cannot reply
  Note over G,P: safety-events then drives timeline clean-up and retractions
```

**Rehearsal, six weeks later.** The team ran the T20 night again in a load-test environment, at 310,000 RPS, with the purge re-run in full.

- 2M synthetic block-then-reply probes: **zero** deliveries after the block.
- Block tap to enforcement at every point: **p99 180 ms**.
- The 3.1M purge on `graph-bulk`: `safety-events` lag stayed at **p99 0.9 s**.
- Trending: 1.2M events/s through Flink, end-to-end lag **p99 8 s**; the hottest trending key dropped from 95,000 to **600 ops/s**.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why a version token? Why not just check the database every time?

*Asked by Gauravi.*

**Reasoning and trade-offs:** For low-volume paths Sangam does exactly that: reply create, mentions, push send and DMs call `is_blocked`, one primary-key read of about 1 ms, with nothing to go stale. The feed filter is different. It runs 160,000 times a second and checks 20 authors per page, so "check the database every time" means millions of pair reads a second for answers that almost never change. The version lets a cache prove it is fresh enough, for one Redis read per request plus a refresh on the rare change. The cost is one more moving part that must be written before the ack. **The direct check wins** on low-volume paths, and anywhere you can't guarantee the version mirror is written before you reply.

### Q2. Why count-min plus Top-K instead of exact counts in a hash map?

*Asked by Lalita, playing devil's advocate in Kishore's design review.*

**Reasoning and trade-offs:** A 15-minute window sees millions of distinct tags, most used once: typos, in-jokes, spam. An exact map grows with a key space you don't control, and must be merged across subtasks. A count-min sketch is a fixed 761 KB, never under-counts, and over-counts by at most εN (here 5,400) with probability 1 − δ, far below the 20,000 floor. Top-K keeps the candidate list small. The cost is approximation, and explaining it to people who expect exact numbers. **Exact counting wins** for a small, known key space, or when the count is money, billing or votes.

### Q3. Why a sliding window and not tumbling?

*Asked by Keerthi.*

**Reasoning and trade-offs:** Tumbling 15-minute windows update the tab four times an hour, and trends jump at every edge: a tag rising at 21:14 is invisible until 21:15, then starts a fresh window with almost no data. A 15-minute window sliding every minute moves smoothly. Each event belongs to 15 windows, which would be expensive if each were counted separately; it is cheap because the job keeps one sketch per minute and sums the last 15. The cost is 15 sketches in memory instead of one. **Tumbling wins** for billing periods and reports, where each event must count exactly once.

### Q4. Why a separate bulk topic? Isn't that just more Kafka to run?

*Asked by Kalyani.*

**Reasoning and trade-offs:** It is more Kafka: a topic, a rate limiter, a dashboard, and a rule that every bulk producer uses it. What it buys is fairness. A partition is a first-come, first-served queue; put a 3.1-million-event job in front of a person's block and the person waits. Kafka has no priority inside a topic, so the lane is the priority, and in its own lane bulk work can be slow without hurting anyone. **One topic wins** only if every producer is interactive and small, which stopped being true the day the first bulk job was written.

## 7 · The cliffhanger

**Eleven weeks later. A Tuesday, 16:20.**

The block SLO has been green for 77 days. The creator posted a new video last week, with Gauravi's team helping her limit comments to followers. Charcha survived a #PujoPandal weekend without a flicker. Kishore, now on the notifications team, is looking at a panel nobody asked him to look at.

```plaintext
notify-svc · Sitara post notifications (last 24h)
  largest send: 12.4M followers   duration 20 m 41 s   rate 10,000/s (sender cap)
  app opens in first 10 min after send: 2.1M   (17% of recipients)
  gateway CPU during that window: +9% (Mumbai), +6% (Hyderabad)
  push sender: 1 FCM project, 1 APNs connection pool (12 conns)
```

Twenty minutes to tell 12.4 million people about one post. The sender is capped at 10,000 a second, the same rate as a default FCM project quota, and nobody remembers choosing it. A 50-million-follower star would take well over an hour.

Then Kalyani walks onto the floor, phone held up.

> **Kalyani:** "Sharan Ahuja is joining Sangam. *The* Sharan Ahuja. His agency says he'll 'post something special' on results night, when the whole country is awake on their phones. Ninety million followers elsewhere."

Lalita takes a napkin from her folder and writes "90,000,000" on it, then a question mark. Keerthi looks at the whiteboard: "Days since last fan-out incident: 77." Ramesh's humming stops mid-phrase.

Kishore writes in the Why Book: *"Why are pushes capped at 10,000 a second?"* He underlines it twice.

**→ Next: [Chapter 5 · Ninety Million](#sc-s3-c5)**

## The maths, step by step

**1. Traffic split at 21:15.**

- Reads: 160,000 + 62,000 + 24,000 + 18,000 + 3,000 = **267,000 RPS**.
- Writes: 30,000 + 7,000 + 3,200 + 2,800 = **43,000 RPS**.
- Total: 267,000 + 43,000 = **310,000 RPS**. Read:write = 267,000 ÷ 43,000 = **6.2:1**.

**2. Fan-out.** 3,200 posts/s × 140 active followers = **448,000 ZADD/s**. Spread over 64 timeline shards: 448,000 ÷ 64 = **7,000 ZADD/s per shard**.

**3. Timeline memory.** 21,000,000 × 500 entries × 64 B = 672,000,000,000 B = **672 GB**. Over 64 shards: 672 ÷ 64 = **10.5 GB per shard**, before replicas.

**4. Graph storage.** 6.1B edges × 2 = **12.2B rows**; 1.1 TB ÷ 12.2B ≈ **90 B per row** with indexes. Per cluster (8 of 256 logical shards): 1.1 TB ÷ 32 ≈ 34 GB.

**5. Partition 17's lag.** Inflow 5,200/s, consumption 3,200/s, so lag grows 5,200 − 3,200 = 2,000 events/s. From 21:05 to 21:21 is 16 × 60 = 960 s. Lag = 960 × 2,000 = **1,920,000 events**. Draining at 3,200/s: 1,920,000 ÷ 3,200 = **600 s**, so caught up at 21:21 + 10 min = **21:31**.

**6. How late each block was.** A partition is first in, first out. An event produced x seconds after 21:05 waits behind 2,000x events, which take 2,000x ÷ 3,200 = **0.625x seconds** to clear.

- At 21:12 (x = 420): 262.5 s, effective **21:16:22**. At 21:21 (x = 960): **600 s**, the worst case.
- After the pause, an event y seconds after 21:21 waits (1,920,000 − 3,200y) ÷ 3,200 = 600 − y seconds.
- Median: the delay rises from 0 to 600 s over 960 s, then falls from 600 to 0 over 600 s. The time spent above a delay d is (960 − 1.6d) + (600 − d) = 1,560 − 2.6d seconds out of 1,560. Setting that to half: 1,560 − 2.6d = 780, so d = **300 s, about 5 minutes**.

**7. Blocks caught on partition 17.** 300 blocks/s ÷ 48 partitions = **6.25 blocks/s** per partition. The stall window ran from 21:05 to 21:31: 26 × 60 = 1,560 s. 6.25 × 1,560 = **9,750 blocks** delayed.

**8. The creator's 19 minutes.** Her first block (21:12:00) took effect at 21:16:22, after 4.4 minutes. Her last block, at about 21:20:50 (x = 950), waited 0.625 × 950 ≈ 594 s and took effect at about 21:30:44, after 9.9 minutes. From her first tap to her last block working: 21:12:00 to 21:30:44, about **18.7 minutes, call it 19**.

**9. The 41,000 deliveries.** 88% × 41,000 = 36,080; 9% × 41,000 = 3,690; 3% × 41,000 = 1,230. Check: 36,080 + 3,690 + 1,230 = **41,000**.

**10. The trending hot key.** One key took about 95,000 `INCR`/s. With 1 s of pre-aggregation in each of 600 API pods, each pod sends one `INCRBY` per hot tag per second: **600 ops/s**, a reduction of 95,000 ÷ 600 ≈ 158×.

**11. Count-min sketch sizing.**

- Weighted hashtag events: 60,000/s. A 15-minute window holds N = 60,000 × 900 = **54,000,000**.
- ε = 0.0001, so the error bound εN = 0.0001 × 54,000,000 = **5,400**, below the 20,000 floor.
- Width w = ⌈e ÷ ε⌉ = ⌈2.71828 ÷ 0.0001⌉ = ⌈27,182.8⌉ = **27,183**. (Redis sizes width as 2 ÷ error instead; this chapter uses the classic e ÷ ε.)
- Depth d = ⌈ln(1 ÷ δ)⌉ = ⌈ln 1,000⌉ = ⌈6.91⌉ = **7**.
- Memory: 27,183 × 7 × 4 B = 761,124 B ≈ **761 KB** per sketch.
- Sliding window: 15 one-minute sketches × 761 KB = 11.4 MB per language and region.

**12. Bandwidth.**

- Feed API: 160,000 × 7.5 KB = 1.2 GB/s × 8 = **9.6 Gbit/s**.
- Engagement ingest: 1,200,000 × 160 B = 192 MB/s × 8 ≈ **1.5 Gbit/s**.
- WebSocket events: 180,000 × 350 B = 63 MB/s × 8 ≈ **0.5 Gbit/s**.
- Images: 600,000 requests/s × 75 KB = 45 GB/s × 8 = **360 Gbit/s** at the CDN; at a 96% hit ratio, origin is 4% = **14.4 Gbit/s**.

**13. The purge, re-run.** 3,100,000 events at 500/s = 6,200 s ≈ **1.7 hours** (Phase A). On `graph-bulk` at 2,000/s per job: 3,100,000 ÷ 2,000 = 1,550 s ≈ **26 minutes**, in a lane where nobody waits behind it.

**14. Cost (illustrative).** About $1.9M a month ÷ 12M DAU ≈ $0.16 per daily active user per month (illustrative).


## In plain English

Think of a housing society in Kolkata with a gate and a guard. A resident tells the office, "Please don't let this person in." The office writes it in the instruction book, which is carried to the gate every evening. If the visitor turns up this afternoon, the guard finds nothing in the book and waves them through. Tonight Sangam's book also travelled on the same van as a lorry-load of purge paperwork, so it arrived very late. A real block is a list pinned at the gate, checked on every entry, updated the moment the resident speaks (point checks), with a date on every copy so each guard knows it is today's (the version token).

Where the analogy breaks: a society has one gate. Sangam has seven enforcement points (replies, mentions, notifications, pushes, the feed, search and Charcha), and each one needs the list. Missing any one of them is the same as having no list at all.

## Edge cases and exceptions

- **What a block cannot undo.** Retracting in-app notifications doesn't unsend a push someone already saw, and nothing removes a screenshot. The promise starts at the ack because the system cannot fix the past.
- **New accounts.** A block stops one account; a determined person makes another. That needs Trust and Safety product work (account-age limits, "limit replies to followers"), not consistency.
- **Losing the version mirror.** If the `blk_ver` keys are lost, every versioned cache refreshes at once: safe, but up to 160,000 refreshes a second towards `graph-svc`. It needs a refresh rate limiter and a fall-back to point checks.
- **Multiple regions.** All of this assumes one home region. Once Sangam is active-active (Chapter 5), a block written in Mumbai must hold in a Singapore reply guard, which needs a home-region check or a replication watermark.
- **Urgent bulk jobs.** A takedown of a coordinated harassment network is bulk work and a safety action. It needs an approved path onto `safety-events`, or it becomes slow on purpose.
- **Small regions in Charcha.** A 20,000-use floor is never reached in a small language or region, so the tab stays empty. Floors must scale with each region's N.

## How to use this in an interview

This shows up when an interviewer asks for a social graph, a feed with privacy controls or trending topics, then asks, "What if a user blocks someone?"

**Things to say:**

1. "Before I pick a store, let me classify the decisions: blocks and privacy are strong at every enforcement point; your own writes are read-your-writes; counts and trending are eventual."
2. "A Kafka partition key decides who waits for whom. I'll key safety events separately and put bulk jobs in their own rate-limited lane."
3. "Caches on a safety path must prove freshness. I'd use a per-user version, the Zanzibar zookie idea: false 'blocked' while propagating is acceptable, false 'allowed' never is."
4. "I'd write an SLO for block enforcement and probe it synthetically, because the aggregate lag metric hides one sick partition."

| Red flag | Strong answer |
|---|---|
| "It's all eventually consistent; it will catch up." | Names which decisions must be strong, where they are enforced, and what each enforcement point reads. |
| "Add more consumers to fix the lag." | Notices lag is on one partition, explains one consumer per partition, and fixes the lane, not the speed. |
| "Count hashtags with `INCR` in Redis." | Spots the hot key, pre-aggregates, then moves to a stream with sketches, windows and a minimum floor. |

**Bar-raiser follow-up:** *"Your versioned cache refreshes whenever the version moves. A user with 50,000 blocks blocks one more account during a pile-on, every 10 seconds. What happens to your feed filter, and what would you change?"*

**Answer:** Each block bumps the version, so every pod serving her feed refreshes a 50,000-entry set every 10 seconds: wasteful but bounded to one user. Make refreshes incremental: store the block set as a log of changes keyed by version, so a pod at version v fetches only the few IDs added after v. Reply and mention paths stay on point checks, which don't care how many blocks she has. Same lesson as fan-out: cost proportional to the change, not the state.

## Mini-challenges

> **Mini-challenge:** A partition takes 5,200 events/s while a purge runs and its consumer manages 3,200/s. The purge runs for 16 minutes and then stops. How big is the lag when it stops, how long does the drain take, and how long did a block produced at the 8-minute mark wait?

<details><summary>Answer</summary>

Lag grows at 5,200 − 3,200 = 2,000 events/s. Sixteen minutes is 960 s, so the lag when the purge stops is 960 × 2,000 = **1,920,000 events**. With inflow back to about 60/s, the drain runs at roughly 3,200/s: 1,920,000 ÷ 3,200 = **600 s**, ten minutes.

A block produced at the 8-minute mark (x = 480 s) sits behind 2,000 × 480 = 960,000 events. Those take 960,000 ÷ 3,200 = **300 s** to clear, so the block waits five minutes. The general rule is 0.625 seconds of wait per second of purge so far. That is why more consumer threads can't help: the partition is first in, first out, and only one consumer may own it.

</details>

> **Mini-challenge:** Charcha's 15-minute window holds N = 54M weighted events. Trust and Safety wants the over-count bound under 10,000 so that a 20,000 floor is never met by noise alone, with δ = 0.001. Choose ε, the width (classic e ÷ ε), the depth and the memory per sketch with 4-byte counters.

<details><summary>Answer</summary>

The bound is εN, so εN < 10,000 means ε < 10,000 ÷ 54,000,000 ≈ **0.000185**. Take ε = 0.000185.

Width = ⌈e ÷ ε⌉ = ⌈2.71828 ÷ 0.000185⌉ ≈ ⌈14,693⌉, so about **14,700** counters per row.

Depth = ⌈ln(1 ÷ 0.001)⌉ = ⌈6.91⌉ = **7** rows.

Memory = 14,700 × 7 × 4 B = 411,600 B ≈ **412 KB** per sketch, against 761 KB for the tighter ε = 0.0001 Sangam chose. Kishore kept the tighter one: memory is cheap, and a 5,400 bound leaves more room below the floor when N spikes.

</details>

> **Mini-challenge:** Sangam sees about 300 blocks/s spread evenly over 48 partitions. One partition stalls for 26 minutes. How many blocks are delayed? If each delayed block lets through an average of 3.7 replies, mentions or notifications, how many deliveries leak, and what share of 41,000 is that?

<details><summary>Answer</summary>

Per partition: 300 ÷ 48 = **6.25 blocks/s**. Twenty-six minutes is 1,560 s, so 6.25 × 1,560 = **9,750 blocks** delayed.

At 3.7 leaked deliveries per delayed block: 9,750 × 3.7 = 36,075, about **36,080**. As a share of 41,000: 36,080 ÷ 41,000 = **88%**, which matches the attribution table.

The remaining 12% (about 4,920) came from stale "not blocked" answers in the pair cache and per-pod search copies on healthy partitions (9%), and from Charcha preview cards with no check at all (3%). Fixing only the lane would have left those 4,920 leaks in place. That is why Phase B changes the enforcement points, not just the topic layout.

</details>

## Check your understanding

1. **Recall: why did all of the dance creator's blocks land on one partition, when blocks are spread over 48?**

<details><summary>Answer</summary>

`graph-events` was keyed by `target_id`, and for a block the target was defined as the blocker, the account whose block list changes. All 46 of her blocks carried her ID as the key, so Kafka put them on the same partition, in order. Her ID hashed to 17, the partition the cricketer's purge was flooding.

</details>

2. **Recall: what does Sangam's version token guarantee, and what does it not?**

<details><summary>Answer</summary>

It guarantees a cached block set is used only if it was built at a version at least as new as the user's latest block change, so after the ack there is never a false "allowed". It does not prevent false "blocked": while an unblock propagates, a cache may still refuse the pair briefly. That is the deliberate Zanzibar-style trade.

</details>

3. **What happens if a 3.1M-event bulk job is put on `safety-events` by mistake, after the fix?**

<details><summary>Answer</summary>

Enforcement still works, because the pair row and the version decide it, not the topic. Clean-ups such as timeline removal and retractions for blockers on that partition would be delayed, and the 30-second per-partition lag alert would page within a minute. A producer allow-list on `safety-events` turns this into a rejected deploy instead of an incident.

</details>

4. **What happens to the feed filter if the Redis cluster holding `blk_ver` fails over and loses the last second of writes?**

<details><summary>Answer</summary>

Lost keys read as missing, which the filter treats as unknown, so it refreshes those users' block sets from `graph-svc` before use. Surviving keys that are one version behind are still covered by the viewer's own token. The result is safe but causes a refresh burst, which a rate limiter and a fall-back to point checks keep from hurting `graph-svc`.

</details>

5. **Which would you choose for the reply-create path, a point check or a versioned cache, and why?**

<details><summary>Answer</summary>

A point check. At about 7,000 replies a second, one 1 ms primary-key read on `block_pairs` per call is cheap. There is no cache to go stale and no mirror to trust, and this is the path where a mistake delivers harm directly to a person. Versioned caches earn their complexity only at high volume, like the feed filter at 160,000 requests a second.

</details>

6. **Which would you choose for Charcha: exact counts per window, or count-min sketches plus Top-K? Defend it.**

<details><summary>Answer</summary>

Sketches plus Top-K. The tag space is unbounded and mostly singletons, so an exact map's memory is set by spammers and typos. A count-min sketch is a fixed 761 KB, mergeable across subtasks, and over-counts by at most εN, here 5,400, well under the 20,000 floor. Exact counts would be right for a small, known tag list or anything paid or audited.

</details>

7. **Quick calculation: 600 API pods pre-aggregate hashtag counts for 1 second. #T20Final is used 95,000 times a second. How many writes per second reach Redis for that tag, before and after?**

<details><summary>Answer</summary>

Before: one `INCR` per use, **95,000 writes/s** on one key on a single-threaded shard. After: each pod sums its share for a second and sends one `INCRBY`, so at most **600 writes/s**, about 158 times fewer. The cost is up to 1 s of extra staleness and up to 1 s of counts lost if a pod crashes, both fine for trending.

</details>

8. **Quick calculation: how much RAM do 21M active users' timelines need at 500 entries of 64 bytes, and how much per shard on 64 shards?**

<details><summary>Answer</summary>

21,000,000 × 500 × 64 B = 672,000,000,000 B = **672 GB**. Over 64 shards: 672 ÷ 64 = **10.5 GB per shard**, before replicas and Redis overhead. One replica per shard doubles that to about 1.34 TB of RAM, which is why only users active in the last 30 days keep a timeline in memory.

</details>

## Key takeaways

- **A block is a promise to a person, not a row to replicate.** Make it strong at every enforcement point, from the moment you show the word "Blocked".
- **A partition key is a fairness decision.** Whatever shares a key shares a queue; give bulk work its own rate-limited lane.
- **Caches on safety paths must prove freshness.** A version token allows false "blocked", never false "allowed".
- **Choose consistency per decision.** Strong for blocks and privacy, read-your-writes for your own actions, eventual for counts and trending.
- **Aggregate lag hides one sick partition.** Alert on maximum per-partition lag, and write an SLO for what users care about.
- **Trending is a streaming problem.** Pre-aggregate, then use per-minute sketches, a sliding window, a floor and a safety filter, with no hot keys.

## What next?

- **Next:** [Chapter 5 · Ninety Million](#sc-s3-c5): a 90-million-follower post on results night, and a push sender that is suddenly too fast.
- **Deep dive:**
  - [How to choose a consistency rule](#sd-consistency/h-how-to-choose-the-rule)
  - [Deletes, edits, privacy and blocks in a news feed](#sd-case-news-feed/h-deep-dive-6-deletes-edits-privacy-and-blocks)
  - [Monitoring Kafka lag the way that actually helps](#messaging-kafka/h-9-monitoring-lag-the-way-that-actually-helps)
  - [A full mock interview: trending hashtags](#sd-interview-framework/h-a-full-mock-interview-pulsestream-s-trending-hashtags)
- **Challenge the team:**
  - Sangam's block design fails closed when `graph-svc` is down, so nobody can reply. Which other features in your own system should fail closed, and which would you dare to fail open?
  - If you had to give `safety-events` a strict priority over every other topic on the same brokers, how would you do it without a second Kafka cluster?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- Apache Kafka, introduction (events with the same key go to the same partition, in order): https://kafka.apache.org/intro
- Confluent, Kafka consumer (partitions are divided among a group's consumers; extras sit idle): https://docs.confluent.io/platform/current/clients/consumer.html
- Google Research, Zanzibar: Google's consistent, global authorization system: https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/
- AuthZed, "The new enemy problem" and zookies: https://authzed.com/blog/new-enemies
- Count-min sketch (width, depth and the εN bound): https://en.wikipedia.org/wiki/Count%E2%80%93min_sketch
- Redis, count-min sketch: https://redis.io/docs/latest/develop/data-types/probabilistic/count-min-sketch/
- Redis, Top-K: https://redis.io/docs/latest/develop/data-types/probabilistic/top-k/
- Apache Flink, windows (tumbling, sliding, allowed lateness): https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/
- Apple, sending requests to APNs (collapse ID): https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns
- Firebase, collapsible messages: https://firebase.google.com/docs/cloud-messaging/customize-messages/collapsible-message-types
