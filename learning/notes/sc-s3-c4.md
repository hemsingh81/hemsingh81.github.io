---
title: Sangam · Ch 4 · The block that didn't
track: The Scale Chronicles
date: 2026-12-15
summary: On the night of the T20 final, a clean-up of bot accounts delays Sangam's block events behind 1.92 million unfollows on one Kafka partition, and the team learns that every place that enforces a block must see it at once.
---

Sangam now has tens of millions of users, and blocking someone must truly work. This chapter shows how a message queue choice can turn into a safety problem.

## Learning objectives

After reading this page, you'll be able to:

- Explain how a Kafka key decides which messages wait behind others.
- Choose strong or eventual consistency for each decision.
- Use a version number to check that a cache is fresh enough.
- Count trending topics on a stream of events.
- Set a target for how fast a safety action must work.

## In short

Here's the whole chapter in brief. A Kafka **partition** is one lane of messages, handled in order.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Sangam now has 38 million users. Its social graph (who follows whom) is split across many databases. This split is called sharding. The services talk to each other through Kafka (a system that passes messages in order).

- Block events went on the same Kafka topic (message stream) as follow events, with the same kind of ordering key.
- Every service that enforced a block trusted a cache (a fast, temporary copy). Those events fed the cache.
- On T20 final night, the Trust and Safety team ran a needed clean-up: 3.1 million bot (fake account) unfollows of one cricketer's account.
- All of them went to one partition (one lane of the topic). Block events of anyone whose key mapped to that lane waited behind them.
- A 19-year-old creator was being attacked by many people at once. She blocked 46 accounts. Each block took between 4 and 10 minutes to work.
- Across the whole platform, about 41,000 replies, mentions and notifications reached people who had already blocked the sender.

The fix treats a block as a safety decision, not a count:

- strong checks everywhere a block is enforced;
- a version number, so each cache can prove its copy is new enough;
- a separate lane for bulk (very large) jobs;
- a written target for how fast a block must work.

Trending also moves off one overloaded Redis key. It now uses stream processing (counting events as they arrive) with count-min sketches (a small structure that gives close, not exact, counts).

| Scale card | Value |
|---|---|
| Users | 38M registered, 12M DAU (daily active users) |
| Peak API traffic | 310,000 RPS (requests per second): 267,000 reads, 43,000 writes |
| Data | graph 1.1 TB (12.2B edge rows); timelines 672 GB in RAM |
| Latency target | feed p99 400 ms; block enforcement p99 under 1 s (the new SLO, a written target) |
| Monthly cost | about $1.9M (illustrative) |

> **Related tracks:** [How to choose a consistency rule](#sd-consistency/h-how-to-choose-the-rule) · [Choose the smallest unit that needs ordering](#messaging-delivery/h-choose-the-smallest-unit-that-needs-ordering) · [Deletes, edits, privacy and blocks in a news feed](#sd-case-news-feed/h-deep-dive-6-deletes-edits-privacy-and-blocks) · [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem)

## Words you need

| Word | Simple meaning |
|---|---|
| Kafka topic | A named stream of messages |
| Partition | One lane of a topic. Messages in a lane are read in order. |
| Partition key | The value that decides which lane a message goes to |
| Consumer | A program that reads messages from Kafka |
| Lag | How many messages are still waiting to be read |
| Cache | A fast, temporary copy of data |
| TTL | Time to live: how long a cached answer is kept |
| Strong consistency | Every read sees the newest write at once |
| Eventual consistency | Copies catch up after a short delay |
| Read-your-writes | You always see your own changes |
| SLO | Service level objective: a written target you measure |
| Enforcement point | A place in the code that must obey the block |
| Fan-out | Copying one new post to many followers' timelines |
| Hot key | One key that gets far more traffic than others |
| p99 | 99 out of 100 cases are faster than this time |

## Previously on Sangam

First, look back at where the last chapter ended.

Chapter 3 ended on a Tuesday in November, in Month 18. Gauravi Saxena circled one number in red. The block filter's cache, `blocked:{a}:{b}`, kept each answer for 300 seconds.

- "So a block can take five minutes to work?" she asked.
- Lalita said the events usually update it within a second.
- "Usually," said Gauravi.
- Kishore wrote in the Why Book (his notebook of "why" questions): *"Why do follower counts and blocks share a topic?"*

Then Kalyani arrived with champagne. Sangam had 10 million users, and it was time to build **Charcha** and live notifications for the T20 season.

In the nine months since then:

- The team grew from 34 engineers to 120.
- Hybrid fan-out (two ways of building timelines, mixed) kept working.
- The graph moved onto 256 logical shards on 32 Postgres clusters.
- Gauravi's question went onto the to-do list as "tune block cache TTL", with medium priority.
- Kishore's question stayed in the notebook.

Tonight is the T20 final.

## 1 · The scene and the scale numbers

It's the night of a big cricket final. Note the size Sangam has reached.

**Sunday, 20:45. Month 27. Salt Lake Sector V, Kolkata.**

The new office has a proper incident room (a room for handling outages). But most of the team is on the sofas outside it. The T20 final is on the big TV, and the Charcha dashboard is on the screen next to it.

The Bengaluru and Pune teams are on a video call, arguing about the toss.

- **Keerthi Shetty** is on call. Her dented steel flask sits next to Duckworth, the rubber duck, who wears a paper cap in neither team's colours.
- The whiteboard behind her says: **"Days since last fan-out incident: 268."** Someone has added, in a different pen, "don't jinx it".
- **Ramesh Bose** is humming a Tagore song (Rabindrasangeet).
- **Lalita Krishnan** has drawn a partition diagram on a napkin.
- **Kishore Das** owns the trending counters. He keeps looking at the Redis screen for the trend cluster.
- **Kalyani Verma** is here for Charcha's first big night. Her mother is at home in Behala with the app open.

Down the corridor, Gauravi's Trust and Safety team has spent a week preparing a bot clean-up (purge). 3.1 million fake accounts had started following "a cricketer" before the final. Removing them is good, needed work. It is planned for 21:05, "when things are calm".

| Metric | Value |
|---|---|
| Registered users | 38M (MAU, monthly active users, 21M) |
| DAU (daily active users) | 12M. At the peak, **4.2M** live WebSocket (always-open) connections (60 `ws-gateway` servers × 70,000) |
| Peak API RPS (21:15) | **310,000** in total |
| Reads | 267,000: feed 160,000; post/profile 62,000; notification reads 24,000; search and Charcha 18,000; other 3,000 |
| Writes | 43,000: likes 30,000; comments 7,000; posts 3,200; follows, unfollows and blocks 2,800 (blocks about 300/s) |
| Read:write | 267,000:43,000, about **6.2:1** |
| Real time | 180,000 WebSocket events/s; mobile pushes 25,000/s |
| Fan-out | 3,200 posts/s × 140 active followers (for authors in push mode) = **448,000 ZADD/s** (ZADD adds an item to a Redis list) |
| Engagement stream | `engagement-events`: **1.2M events/s** (views, likes, hashtag uses), 256 partitions |
| Graph | 6.1B follow links, stored in both directions = 12.2B rows, about **1.1 TB** with indexes; 410M block links |
| Timelines | 21M monthly actives × 500 entries × 64 B = **672 GB** on 64 Redis shards (about 10.5 GB each), plus replicas (copies) |
| `graph-events` topic | 48 partitions, **key = target_id**. A consumer can handle about 3,200 events/s per partition. Normal arrivals are about 60/s per partition. |
| Message sizes | feed page 26 KB JSON (7.5 KB compressed); post object 3.1 KB; WebSocket event about 350 B; engagement event about 160 B; graph event about 220 B |
| Bandwidth | feed API sends out 9.6 Gbit/s; WebSocket 0.5 Gbit/s; engagement input 1.5 Gbit/s; images at the CDN about 360 Gbit/s, our own servers 14.4 Gbit/s (the CDN serves 96% itself) |
| Latency SLO | feed p50 45 ms, p95 160 ms, p99 400 ms; notification delivery p95 under 5 s; **block enforcement: never written down** |
| Availability target | 99.95% |
| Team | 120 engineers. On call tonight: Keerthi (SRE, keeps the site running), plus backup people for feed, graph and notify |
| Monthly cost | about $1.9M (illustrative) |

**The business goal.**

- Charcha must look alive on the biggest cricket night of the year. A media partner will show "what Sangam is talking about" on its show after the match.
- Live notifications launched two months ago and are first in the user survey.
- Nobody has written a goal for blocks, because blocks "just work".

## 2 · The architecture before it breaks

This shows how a block travels through the system, and how trends are counted.

Here is the part of Sangam that matters tonight: how a block travels, and how trending topics are counted.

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
2. `graph-svc` saves the block on the blocker's shard (the `blocks` table). It deletes follow links in both directions. It returns `200` (success) in about 6 ms. The app shows "Blocked".
3. `graph-svc` sends `block_added` to `graph-events`. The ordering field is `target_id`.
   - For a follow, this is the person being followed, because their count changes.
   - For a block, it is **the blocker**, because their block list changes.
   - Lalita approved this rule in the Chapter 3 design review.
4. Three consumers read `graph-events`: `feed-svc`, `notify-svc` and the reply code inside `adda-core`.
   - `feed-svc` also removes the blocked person's posts from the blocker's timeline.
   - Each one writes the event into a **block view**: one Redis set per user, `block_view:{user}`, built only from events.
   - The view exists because blocks are stored on the blocker's shard. Without it, "has either person blocked the other?" would need two reads on two shards.
5. In front of the view is a pair cache, `blocked:{a}:{b}`, with a TTL of 300 seconds.
   - Every enforcement point asks the pair cache first.
   - If there is no answer, it checks the view in both directions. It then saves the answer, usually `0` (not blocked), for five minutes.
   - If the view has no entry, that means "no block known", so the request is allowed.
6. Search results and Charcha previews never check blocks at all. When they were built, they were treated as "read-only screens".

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

This pattern is called cache-aside (read the cache first, and fill it on a miss). The team used it for follower counts, where it is exactly right. The problem is what it assumes:

- that "the view will hear about it soon" is good enough for a block;
- that a "not blocked" answer from five minutes ago is still true.

**Trending, version one.**

- Every API server that sees a hashtag runs `INCR trend:{tag}:{minute}` (add 1) on a small Redis cluster.
- A scheduled job ranks the last 15 minutes, once a minute.


## 3 · The mistake and the war room

The final starts. You'll see why some data can arrive late and some can't.

### The mistake

The system treated a block like a follower count, as data that can arrive later (eventual consistency). But a block is a promise made to a person.

- There was no SLO for block enforcement, so nobody had measured how long "Blocked" took to become true.
- One ordering key meant that a bulk job and a frightened person's safety action could share one lane.

Each decision made sense on its own:

- Using `target_id` as the key gave exact counts without locks.
- The pair cache kept 160,000 feed reads a second away from the block view.
- The purge was good work.

But nothing connected these decisions. There was no bulk lane, no priority for safety events, and no lag alert for each partition. The one alert added up all 48 partitions, so one sick partition was easy to miss in the total.

### Live incident timeline

| Time | Event |
|---|---|
| 20:45:00 | The final starts. 240,000 RPS. Charcha shows #T20Final at the top. |
| 21:05:00 | The Trust and Safety bot purge starts: 3.1M unfollows of the cricketer. Arrivals on partition 17 jump to 5,200 events/s. |
| 21:06:30 | Alert: `redis trend shard CPU > 95%`. Charcha stops updating. It shows tags from 21:05. |
| 21:12:00 | A 19-year-old dance creator's video goes viral. Many people send abusive replies and mentions. She starts blocking accounts. She blocks 46 in about 8 minutes. |
| 21:15:00 | Peak: **310,000 RPS**. Feed p99 is 380 ms. Every infrastructure graph is green except the trend cluster. |
| 21:16:22 | Her first block finally works, 4 minutes 22 seconds after she tapped it. Nobody knows this yet. |
| 21:18:40 | A support case reaches Gauravi: "Blocked accounts' replies are still arriving." |
| 21:20:30 | Screenshots of the replies spread on a rival network: "Sangam's block button doesn't work." |
| 21:21:00 | Gauravi walks into the incident room. "Stop whatever is delaying blocks. Now." Keerthi pauses the purge job. Partition 17's lag stops growing at 1.92M. |
| 21:23:00 | `graph-events` lag by partition: p17 has 1,918,442. All others are under 1,000. |
| 21:25:00 | The CEO interrupts: a journalist is asking if Sangam's block button "is decorative" (only for show). |
| 21:27:00 | Phase A: a direct `is_blocked` check is added on new replies, mention notifications and push sending. |
| 21:28:30 | A joke goes badly. "Humour budget: spent" (no more jokes) goes on the whiteboard. |
| 21:30:44 | Her last block starts working. From her first tap to her last block working: about 19 minutes. |
| 21:31:00 | Partition 17 has no backlog left. |
| 21:35:00 | The pair cache TTL is cut from 300 s to 10 s. |
| 21:40:00 | `notify-svc` removes 41,000 in-app notifications that were delivered after a block. Gauravi's team contacts the creator directly. |
| 22:00:00 | The purge restarts on a separate topic, limited to 500 events/s. |
| 22:15:00 | Charcha is back. Each API server now adds up counts for 1 s before writing. |

### The war room

```plaintext
#inc-2741-trend-cluster  (renamed 21:22 to #inc-2741-blocks-delayed)

keerthi.shetty   21:06  seen. trend cluster shard-3 CPU 98%, 131k ops/s. charcha stuck since 21:05.
                        graphs first. kishore, work with me.

  ┌──────────────────────────────────────────────────────────────┐
  │ PAGERDUTY  [TRIGGERED]  P2  redis-trend shard-3 CPU > 95%    │
  │ service: trend-counters   since 21:06:30   escalation: sre   │
  │ value: 98.4%   ops/s: 131,220   p99: 14.2 ms                │
  └──────────────────────────────────────────────────────────────┘

kishore.das      21:08  hot keys: trend:{t20final}:2107. one key, about 95k INCR/s.
kalyani.verma    21:09  The partner's show starts at 23:00 and they want
                        Charcha on air. Must we fix it by 23:00, or right now?
keerthi.shetty   21:10  right now for charcha, not for the site. feed p99 370ms. green.
gauravi.saxena   21:19  Support case: a creator says blocked accounts are still replying
                        to her. Who owns blocks from start to end tonight? Also: our bulk
                        purge started at 21:05. Could it be using the same pipe?
lalita.krishnan  21:20  It's on graph-events, same as blocks. Checking lag per partition.
gauravi.saxena   21:21  Stop whatever is delaying blocks. Now. I'll explain the purge to
                        anyone who needs it explained.
keerthi.shetty   21:21  purge job paused. lag on p17 stopped growing.
lalita.krishnan  21:23  p17 lag 1,918,442, every other partition under 1,000. The purge is
                        one target_id, so one partition. Blocks that map to 17 wait behind it.
lalita.krishnan  21:23  I approved that key. Order by target, for exact counts. I didn't
                        think about who else shares the lane.
ramesh.bose      21:24  We all approved it. Fix first, meeting notes later.
kalyani.verma    21:25  A journalist is asking if Sangam's block is "decorative". I need one
                        true sentence I can say. Not one that only sounds good.
gauravi.saxena   21:26  Then don't say "it works". Say: "Some blocks tonight took minutes
                        to apply. We are fixing it now and contacting affected users."
kalyani.verma    21:26  Sending that. Thank you.
keerthi.shetty   21:27  phase A: flag block.sync_check=on. direct is_blocked() on reply,
                        mention, push. graph-svc +18k reads/s, fine.
kishore.das      21:28  the block button works perfectly, it's just very... patient
gauravi.saxena   21:28  There is a 19-year-old reading those replies right now.
kishore.das      21:29  sorry. that was wrong of me.
keerthi.shetty   21:29  noted, and thanks. whiteboard: "humour budget: spent". back to work.
keerthi.shetty   21:31  p17 backlog cleared. block takes effect on new test pairs in 41ms.
gauravi.saxena   21:32  List every notification delivered after a block tonight. We remove
                        them, and my team calls her.
```

Later, Kishore wrote in the Why Book: *"Why did it feel like a numbers problem to me and a person problem to her? Because it was both, and I only looked at one."*

## 4 · Live debugging

The team splits in two, one group per problem. They reproduce the broken promise first.

Keerthi split the team:

- Kishore and a Pune engineer took the trend cluster.
- Lalita, Ramesh and Gauravi took the slow blocks.

"Graphs before guesses," she said. "And Gauravi decides when we're done, not us."

### Step 1 · Reproduce the broken promise

First, they looked at the creator's own thread. The reply guard (the code that allows or refuses a reply) logs every decision. Gauravi's team had her account ID (hidden here).

```bash
$ grep 'author=u_7731' /var/log/adda-core/reply_guard.log | grep '21:18:0'
21:18:02.114 reply_guard author=u_7731… replier=u_5120… block_check=cache_miss_assumed_allowed
             view=block_view:u_7731 view_partition=17 partition_applied_through=21:13:00.410
21:18:09.420 reply_guard author=u_7731… replier=u_0884… block_check=cache_hit value=0 age=212s
```

This shows two kinds of the same failure:

- **First line:** the pair cache had no answer, and her block view did not know yet. She had blocked that account at 21:16:40. But the view had only applied events sent up to 21:13:00.
- **Second line:** the pair cache still held a "not blocked" answer from 212 seconds earlier.

Then they used Gauravi's two test accounts, `tns_test_a` and `tns_test_b`, to see if the problem was everywhere. B replies to A's post. A blocks B. B replies again ten seconds later.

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

Partition 29 was healthy. The view had the block within half a second. But the guard never asked the view. The pair cache still held the `0` from the first reply, with nearly five minutes left.

"So there are two clocks," Lalita said. "How late the view is, and how old the cached answer is. Tonight, for her, both are bad."

### Step 2 · Consumer lag, per partition

The total lag alert had never fired. Lalita asked for the numbers for each partition.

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

- 5,200 events a second were arriving on partition 17.
- 3,200 a second were being processed.
- So the lag grew by 2,000 a second: 1.92 million in sixteen minutes.
- With the purge paused, the backlog clears at 3,200 a second. That is about 600 seconds, so it ends at 21:31.

> **Wait, why this?** *"Why not just add more consumers to the graph-events group? Scale it out and the lag goes away."* — Kishore
>
> **Reasoning and trade-offs:** Inside one consumer group, each partition belongs to exactly one consumer at a time. If there are more consumers than partitions, the extra ones do nothing. Partition 17 had one owner, whether the group had 16 members or 160. That owner was already at full speed: 3,200 events a second.
>
> Kafka only promises order inside one partition. So you cannot split a partition between consumers and still keep the order. The problem was the shared lane, not its speed. A faster consumer would make the delay shorter. But a 3.1-million-event job can still be too big for any one consumer, and safety events would still wait behind bulk events.
>
> Adding consumers helps when lag is spread over many partitions, because the whole group is too small. It does not help when one key causes the whole backlog.

### Step 3 · What is actually on partition 17

Ramesh took a sample of the partition with `kcat` (a tool that reads Kafka). He counted the event types and who sent them.

```bash
$ kcat -b kafka-graph:9092 -t graph-events -p 17 -o -10000 -c 10000 -e -f '%s\n' \
    | jq -r '[.type, .target_id, .producer] | @tsv' | sort | uniq -c | sort -rn | head
   9958  unfollow     3310457720018  tns-bot-purge
     21  follow       ...            graph-svc
      9  block_added  ...            graph-svc
      5  block_removed ...           graph-svc
```

99.6% of the last 10,000 events came from the purge: one `target_id` (the cricketer), sent by `tns-bot-purge`. Mixed in between were the follows and blocks of everyone whose key mapped to 17. They were stuck, like cars behind a lorry on a one-lane mountain road.

### Step 4 · How late were blocks, and for whom

The consumers log the time when they apply each block. At 21:36, after the backlog cleared, Lalita compared that with the time each block was saved.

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

- About 9,750 blocks landed on partition 17 in the 26-minute stall (stuck period).
- Their delay grew by 0.625 s for every second the purge ran.
- The worst was 600 s, for a block made at 21:21.
- Then the delay fell to zero as the partition cleared.
- The median (middle value) was about 5 minutes.

### Step 5 · Why her, and why healthy partitions leaked too

Two things still did not make sense:

- Why were all of the dance creator's blocks slow, when block events are spread over 48 partitions?
- Why did the test pair on healthy partition 29 also leak?

**First answer: the key.** For a block, `target_id` is the blocker. So all 46 of her blocks used her user ID as the key. Her ID maps to partition 17.

Kishore came back from the trend cluster for a minute. He said what everyone was thinking: "One in 48. That's terrible luck." Lalita shook her head.

"It's not luck. About 9,700 other blocks had the same luck tonight. Their owners just weren't being attacked." Kishore opened the Why Book at November and turned it so she could read his question. She nodded.

**Second answer: what the consumers update.**

- In November, Lalita had told Gauravi that the events update the cache. They do not.
- A block event adds the blocked ID to `block_view:{user}`. It never touches the pair cache, because the consumer cannot know which pair keys exist.
- So a `0` saved before the block stays for up to 300 seconds after it. This happens on every partition, every night.
- In a group attack, every account that has already replied has a saved `0`.
- Search keeps its own copy of block lists on each server for 300 seconds.
- The Charcha preview cards do not check at all.

"A cache that can only expire, and is never told about changes, is a promise with a five-minute delay written in very small letters," Ramesh said. He stopped humming.

### Red herring: the trending hot key

A red herring is a clue that leads the wrong way. This one was loud, and it was real. One key kept the CPU of the trend cluster's shard 3 at 98%.

```bash
$ redis-cli -h redis-trend-3 --hotkeys
# Scanning the entire keyspace to find hot keys ... (maxmemory-policy allkeys-lfu)
[00.00%] Hot key '"trend:{t20final}:2107"' found so far with counter 255

$ redis-cli -h redis-trend-3 INFO stats | grep instantaneous_ops
instantaneous_ops_per_sec:131220
```

`#T20Final` alone got about 95,000 `INCR`s a second. That was one key on one shard, and a Redis shard uses only one CPU thread for commands.

Kishore's fix: each server counts for one second, then sends one `INCRBY` (add many at once) for each tag. With six hundred servers, that is 600 writes a second.

But was this connected to blocks?

- `redis-cli --latency` on the block cache (a different cluster) showed 0.61 ms on average.
- Block delays were back to zero by 21:31. The trend fix went live only at 22:15.

The hot key stopped Charcha from updating. It did not delay a single block. It was ruled out, and they fixed it anyway.

### Red herring: "the app caches old replies"

At 21:33, an iOS engineer suggested that the screenshots showed old replies, saved in the app before the block. They compared the delivery records (`notification_deliveries`) with the `blocks` table to check.

Sangam's servers had delivered about 41,000 replies, mentions and notifications after the block was saved. The app only showed what it was sent. Ruled out.

### The root cause

The system promised "Blocked" at the moment of the tap. But it only enforced the block when an event arrived. And that event shared a lane with a bulk job.

| Path of the 41,000 post-block deliveries | Share | Deliveries |
|---|---|---|
| Lag on partition 17: block events not applied yet | 88% | about 36,080 |
| Old 300 s "not blocked" answers on healthy partitions. The pair cache was never told. Search also had copies on each server. | 9% | about 3,690 |
| Paths with no block check at all (Charcha previews, search) | 3% | about 1,230 |
| **Total** | **100%** | **about 41,000** |

There were three conditions. Each one is harmless alone:

- a shared ordering key;
- caches that could not prove their answer was new;
- no SLO for the thing users care about most.

## 5 · The two-phase fix

Phase A stops the harm now. Phase B treats a block as a safety decision.

> [!IMPORTANT]
> A block is a promise to a person. It must work as soon as the app says "Blocked".

### Phase A · Stop the bleeding

"Stop the bleeding" means: stop the harm now, and fix it properly later.

| Time | Action | Side effect, or work left for later |
|---|---|---|
| 21:21 | Pause the bot purge | Bot follows stay one more day |
| 21:27 | Turn on the flag `block.sync_check=on`. New replies, mention notifications and push sending now call `is_blocked(a,b)` on `graph-svc` and wait for the answer. They skip the pair cache and the view. | These paths get +4 ms slower at p50. `graph-svc` gets 18,000 more reads a second (two shard reads each, because blocks are still on the blocker's shard). |
| 21:35 | Cut the pair cache TTL from 300 s to 10 s | The cache answers 81% of checks instead of 97%, so there are more view lookups |
| 21:40 | Remove the 41,000 in-app notifications delivered after a block | Pushes cannot be unsent. Gauravi's team contacts the most affected users. |
| 22:00 | Run the purge again on a separate, temporary topic at 500 events/s | 3.1M events at 500/s take about 1.7 hours |
| 22:15 | Each API server adds up trending counts for 1 s, then sends one `INCRBY` per tag | Charcha is 1 s older. If a server crashes, up to 1 s of counts is lost (fine for trending). |

The 21:27 quick fix, as released:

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

If `graph-svc` does not answer, the reply is refused. This is called "fail closed". Ramesh noted the cost: if `graph-svc` has a bad minute, nobody can reply. "For one minute," Gauravi said. "That is the right trade."

### Phase B · The permanent fix

The new design took six weeks. Gauravi wrote the first sentence of the design document: *"When a person taps Block, the blocked account must not reach them again through any Sangam surface, starting from the moment we show the word 'Blocked'."*

**Design goals:**

1. **Never say "allowed" wrongly after "Blocked" is shown.** A short, wrong "blocked" while an unblock is spreading is acceptable.
2. **A written target for the promise:** from tap to enforcement everywhere, p99 under 1 s, tested all the time.
3. **No bulk job can delay a safety action**, however big the job is.
4. **Cheap on busy paths:** no database call for each feed request, at 160,000 a second.
5. **Charcha keeps working** with ten times tonight's #T20Final traffic, with no hot key.

**1. A consistency table in the design documents.**

| Decision | Consistency rule | Why | How |
|---|---|---|---|
| Blocks, privacy settings, account removals, DMs (private messages) | **Strong at every enforcement point** | A wrong "allowed" can harm a person | Direct checks of `block_pairs`. Caches with versions that must prove they are new enough. |
| Your own posts, follows and settings | **Read-your-writes** | You notice if your own changes disappear (Chapter 2) | LSN tokens (a position in the database log). A `blk_ver` token for your own blocks. |
| Follower counts, Charcha, suggestions, follower lists shown to others | **Eventual** | A wrong answer only looks odd for a few seconds | Events, caches with TTLs |

> **Wait, why this?** *"Why not make all graph reads strongly consistent and stop arguing about which is which?"* — Ramesh
>
> **Reasoning and trade-offs:** Follower counts and suggestions are read on almost every feed and profile request, about 222,000 RPS. Sending all of that to the main databases (primaries) of 32 shard clusters would multiply their load. Users would see no benefit. A follower count that is two seconds old harms nobody.
>
> Strong consistency has a cost:
>
> - more delay;
> - lower availability (if the primary is in trouble, the request is blocked);
> - more money (primaries are your most expensive capacity).
>
> Pay this cost where a wrong answer harms a person. Save it where a wrong answer only looks odd.
>
> "Everything strong" is the better choice in a small system, where every read already goes to one primary and the cost cannot be seen. That was Sangam in Chapter 1, not at 310,000 RPS.

**2. One read decides a pair.** Blocks stay on the blocker's shard for showing the list. But enforcement reads a pair table. It holds both directions in one row on one shard.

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

**3. A version token, so caches can prove they are fresh.**

- Zanzibar (Google's permission system) saves a consistency token, called a "zookie", with content when it is written. Later checks must use data at least that new.
- This stops "the new enemy problem": using an old access list on new content. A late block is exactly that.
- Sangam only needs freshness for each user.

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

- **Point check** (ask the database directly) for low-traffic paths: new replies (7,000/s), mention notifications, push sending and DMs. It calls `is_blocked`, one primary-key read. There is no cache at all.
- **Versioned cache** for high-traffic paths: the feed filter (160,000/s), search and Charcha previews.
  - Each server caches a user's block set (both directions), with the version it was built at.
  - It uses the copy only if that version is at least as new as `blk_ver:{user}` and the request's token.
  - If not, it reloads first.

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

The trade-off is the same as in Zanzibar. While a change is spreading, you may see a wrong "blocked", but never a wrong "allowed". If the Redis copy of versions loses keys, the version reads as unknown and caches reload. That is slow for a minute, but still safe.

**4. Event lanes, so bulk work can never be in front of a person.**

```yaml
# kafka topics after the fix (shape only)
safety-events:  {partitions: 24, key: blocker_id, consumers: priority pool, page_if_max_lag_over: 30s}
graph-bulk:     {partitions: 48, key: job_id, producer_rate_limit_per_job: 2000/s, page: never}
graph-events:   {partitions: 48, key: edge_id, use: counts and suggestions, page_if_max_lag_over: 120s}
```

Enforcement no longer depends on any topic. The pair row and the version decide it.

- `safety-events` runs the clean-up after a block (removing timeline posts and notifications).
- `graph-events` now uses `edge_id` (one follow link) as its key. This keeps "follow, then unfollow" of the same link in order. That is all that exact counts need, because additions give the same total in any order.

**5. Trending on a stream (`trend-svc`),** led by Kishore, with no hot keys.

- `engagement-events` (1.2M events/s, 256 partitions) feeds a Flink job (Flink processes streams). Hashtag uses, after weighting, are about 60,000/s.
- Each part of the job builds one **count-min sketch per minute** for each language and region.
  - Settings: ε = 0.0001, δ = 0.001. This gives width 27,183, depth 7, size 761 KB.
  - Sketches of the same shape can be added cell by cell. So the parts can merge their sketches with no hot key.
- A **Top-K** list of 1,000 candidate tags is kept next to it (Redis Top-K describes this idea for trending hashtags). Only likely tags are looked up.
- A **sliding window** of 15 minutes, moving every minute, is the sum of 15 one-minute sketches: 11.4 MB per language and region. Events may arrive up to 30 s late. Later ones are dropped.
- **Score** = `count_15m / (baseline_same_hour_7d + 100)`, with a minimum of 20,000 uses. Then a **safety filter** removes tags used to target people.
- Charcha reads one Redis key, rewritten every 60 s.

**6. Graph sharding.**

- There are 256 logical shards on 32 clusters (8 each). A cluster can be split by moving whole logical shards.
- `following` is stored by `follower_id`, and `followers` by `followee_id`.
- Sitara (celebrity) follower lists are split into 64 buckets (`followee_id, bucket = hash(follower_id) mod 64`). So fan-out reads 64 small ranges at the same time.

**7. Real-time notifications.**

- `ws-gateway` holds 60 × 70,000 open connections and sends a ping every 30 s. A consistent-hash list records which server each user is on.
- `notify-svc` sends a mobile push only when the user has no live connection.
- It groups messages such as "X and 41 others liked your post". It uses APNs (Apple) collapse IDs (at most 64 bytes) and FCM (Google) collapse keys (at most four stored per device).
- Every send does one last `is_blocked` check.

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

The block from start to end, as tested in practice:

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

**Rehearsal (practice run), six weeks later.** The team ran the T20 night again in a load-test copy of the system, at 310,000 RPS, with the full purge.

- 2M test cases of "block, then reply": **zero** deliveries after the block.
- From block tap to enforcement everywhere: **p99 180 ms**.
- The 3.1M purge on `graph-bulk`: `safety-events` lag stayed at **p99 0.9 s**.
- Trending: 1.2M events/s through Flink, with a total delay of **p99 8 s**. The busiest trending key fell from 95,000 to **600 operations/s**.

## 6 · Wait, why this? Rapid-fire questions

These questions cover version tokens, counting methods and separate topics.

### Q1. Why a version token? Why not just check the database every time?

*Asked by Gauravi.*

**Reasoning and trade-offs:**

- On low-traffic paths, Sangam does exactly that. New replies, mentions, push sending and DMs call `is_blocked`: one primary-key read of about 1 ms, with no copy that can get old.
- The feed filter is different. It runs 160,000 times a second and checks 20 authors per page. "Check the database every time" would mean millions of pair reads a second, for answers that almost never change.
- The version lets a cache prove it is new enough. It costs one Redis read per request, plus a reload when something changes, which is rare.
- The cost is one more moving part, which must be written before "Blocked" is shown.

**The direct check is better** on low-traffic paths, and anywhere you cannot promise that the version is written before you reply.

### Q2. Why count-min plus Top-K instead of exact counts in a hash map?

*Asked by Lalita, arguing the other side on purpose in Kishore's design review.*

**Reasoning and trade-offs:**

- A 15-minute window sees millions of different tags. Most are used once: typing mistakes, private jokes, spam.
- An exact map grows with the number of tags, which you do not control. It must also be merged across the parts of the job.
- A count-min sketch is always 761 KB. It never counts too low. It counts too high by at most εN (here 5,400), with probability 1 − δ. That is far below the minimum of 20,000.
- Top-K keeps the candidate list small.
- The cost: the numbers are approximate, and you must explain this to people who expect exact numbers.

**Exact counting is better** for a small, known set of keys, or when the count is money, billing or votes.

### Q3. Why a sliding window and not tumbling?

*Asked by Keerthi.*

**Reasoning and trade-offs:**

- Tumbling windows are fixed blocks that do not overlap. With 15-minute blocks, the tab updates four times an hour, and trends jump at each edge. A tag rising at 21:14 cannot be seen until 21:15. Then a new block starts with almost no data.
- A 15-minute window that moves every minute changes smoothly.
- Each event belongs to 15 windows. Counting each window separately would be expensive. It is cheap because the job keeps one sketch per minute and adds up the last 15.
- The cost is 15 sketches in memory instead of one.

**Tumbling is better** for billing periods and reports, where each event must be counted exactly once.

### Q4. Why a separate bulk topic? Isn't that just more Kafka to run?

*Asked by Kalyani.*

**Reasoning and trade-offs:**

- Yes, it is more Kafka: a topic, a rate limiter (a speed limit), a dashboard, and a rule that every bulk sender must use it.
- What you get is fairness. A partition is a first-come, first-served queue. If a 3.1-million-event job is in front of a person's block, the person waits.
- Kafka has no priority inside a topic. So the separate lane is the priority. In its own lane, bulk work can be slow and hurt nobody.

**One topic is better** only if every sender is a live user action and small. That stopped being true the day the first bulk job was written.

## 7 · The cliffhanger

Weeks later, the safety target is being met. A different kind of load is next.

**Eleven weeks later. A Tuesday, 16:20.**

The block SLO has been green for 77 days. The creator posted a new video last week. Gauravi's team helped her allow comments from followers only. Charcha got through a busy #PujoPandal weekend with no problem. Kishore, now on the notifications team, is looking at a screen nobody asked him to look at.

```plaintext
notify-svc · Sitara post notifications (last 24h)
  largest send: 12.4M followers   duration 20 m 41 s   rate 10,000/s (sender limit)
  app opens in first 10 min after send: 2.1M   (17% of recipients)
  gateway CPU during that window: +9% (Mumbai), +6% (Hyderabad)
  push sender: 1 FCM project, 1 APNs connection pool (12 conns)
```

It takes twenty minutes to tell 12.4 million people about one post. The sender is limited to 10,000 a second. That is the same as the default limit of one FCM project, and nobody remembers choosing it. A star with 50 million followers would take well over an hour.

Then Kalyani walks in, holding up her phone.

> **Kalyani:** "Sharan Ahuja is joining Sangam. *The* Sharan Ahuja. His agency says he'll 'post something special' on results night, when the whole country is awake on their phones. Ninety million followers elsewhere."

Lalita takes a napkin from her folder. She writes "90,000,000" on it, then a question mark. Keerthi looks at the whiteboard: "Days since last fan-out incident: 77." Ramesh stops humming in the middle of a line.

Kishore writes in the Why Book: *"Why are pushes capped at 10,000 a second?"* He underlines it twice.

**→ Next: [Chapter 5 · Ninety Million](#sc-s3-c5)**

## The maths, step by step

This section works out queue delay, block times and storage sizes.

**1. Traffic split at 21:15.**

- Reads: 160,000 + 62,000 + 24,000 + 18,000 + 3,000 = **267,000 RPS**.
- Writes: 30,000 + 7,000 + 3,200 + 2,800 = **43,000 RPS**.
- Total: 267,000 + 43,000 = **310,000 RPS**.
- Read:write = 267,000 ÷ 43,000 = **6.2:1**. So there are about six reads for each write.

**2. Fan-out.**

- 3,200 posts/s × 140 active followers = **448,000 ZADD/s**.
- Spread over 64 timeline shards: 448,000 ÷ 64 = **7,000 ZADD/s per shard**.

**3. Timeline memory.**

- 21,000,000 × 500 entries × 64 B = 672,000,000,000 B = **672 GB**.
- Over 64 shards: 672 ÷ 64 = **10.5 GB per shard**, before replicas.

**4. Graph storage.**

- 6.1B links × 2 = **12.2B rows**.
- 1.1 TB ÷ 12.2B ≈ **90 B per row**, with indexes.
- Per cluster (8 of 256 logical shards): 1.1 TB ÷ 32 ≈ 34 GB.

**5. Partition 17's lag.**

- Arrivals 5,200/s, processing 3,200/s. So the lag grows 5,200 − 3,200 = 2,000 events/s.
- From 21:05 to 21:21 is 16 × 60 = 960 s.
- Lag = 960 × 2,000 = **1,920,000 events**.
- Clearing at 3,200/s: 1,920,000 ÷ 3,200 = **600 s**.
- So it catches up at 21:21 + 10 min = **21:31**.

**6. How late each block was.** A partition is first in, first out.

- An event sent x seconds after 21:05 waits behind 2,000x events.
- Those take 2,000x ÷ 3,200 = **0.625x seconds** to clear.
- At 21:12 (x = 420): 262.5 s, so it works at **21:16:22**.
- At 21:21 (x = 960): **600 s**, the worst case.
- After the pause, an event sent y seconds after 21:21 waits (1,920,000 − 3,200y) ÷ 3,200 = 600 − y seconds.

To find the median (middle) delay:

- The delay goes up from 0 to 600 s over 960 s. Then it goes down from 600 to 0 over 600 s.
- The time spent above a delay d is (960 − 1.6d) + (600 − d) = 1,560 − 2.6d seconds, out of 1,560.
- Set that to half: 1,560 − 2.6d = 780.
- So d = **300 s, about 5 minutes**.

**7. Blocks caught on partition 17.**

- 300 blocks/s ÷ 48 partitions = **6.25 blocks/s** per partition.
- The stall ran from 21:05 to 21:31: 26 × 60 = 1,560 s.
- 6.25 × 1,560 = **9,750 blocks** delayed.

**8. The creator's 19 minutes.**

- Her first block (21:12:00) worked at 21:16:22, after 4.4 minutes.
- Her last block, at about 21:20:50 (x = 950), waited 0.625 × 950 ≈ 594 s. It worked at about 21:30:44, after 9.9 minutes.
- From her first tap to her last block working: 21:12:00 to 21:30:44, about **18.7 minutes, call it 19**.

**9. The 41,000 deliveries.**

- 88% × 41,000 = 36,080.
- 9% × 41,000 = 3,690.
- 3% × 41,000 = 1,230.
- Check: 36,080 + 3,690 + 1,230 = **41,000**.

**10. The trending hot key.**

- One key got about 95,000 `INCR`/s.
- Each of 600 API servers adds up counts for 1 s, then sends one `INCRBY` per busy tag per second.
- That is **600 operations/s**.
- 95,000 ÷ 600 ≈ 158× fewer.

**11. Count-min sketch sizing.**

- Hashtag events after weighting: 60,000/s. A 15-minute window holds N = 60,000 × 900 = **54,000,000**.
- ε = 0.0001, so the error limit εN = 0.0001 × 54,000,000 = **5,400**. This is below the minimum of 20,000.
- Width w = ⌈e ÷ ε⌉ = ⌈2.71828 ÷ 0.0001⌉ = ⌈27,182.8⌉ = **27,183**. (Redis sizes the width as 2 ÷ error instead. This chapter uses the classic e ÷ ε.)
- Depth d = ⌈ln(1 ÷ δ)⌉ = ⌈ln 1,000⌉ = ⌈6.91⌉ = **7**.
- Memory: 27,183 × 7 × 4 B = 761,124 B ≈ **761 KB** per sketch.
- Sliding window: 15 one-minute sketches × 761 KB = 11.4 MB per language and region.

**12. Bandwidth.**

- Feed API: 160,000 × 7.5 KB = 1.2 GB/s × 8 = **9.6 Gbit/s**.
- Engagement input: 1,200,000 × 160 B = 192 MB/s × 8 ≈ **1.5 Gbit/s**.
- WebSocket events: 180,000 × 350 B = 63 MB/s × 8 ≈ **0.5 Gbit/s**.
- Images: 600,000 requests/s × 75 KB = 45 GB/s × 8 = **360 Gbit/s** at the CDN. The CDN serves 96% itself, so our own servers send 4% = **14.4 Gbit/s**.

**13. The purge, run again.**

- Phase A: 3,100,000 events at 500/s = 6,200 s ≈ **1.7 hours**.
- On `graph-bulk` at 2,000/s per job: 3,100,000 ÷ 2,000 = 1,550 s ≈ **26 minutes**, in a lane where nobody waits behind it.

**14. Cost (illustrative).** About $1.9M a month ÷ 12M DAU ≈ $0.16 per daily active user per month (illustrative).


## In plain English

The same problem is told with a housing society gate and guard.

Think of a housing society in Kolkata with a gate and a guard.

- A resident tells the office, "Please don't let this person in."
- The office writes it in the instruction book. The book goes to the gate every evening.
- If the visitor comes this afternoon, the guard finds nothing in the book and lets them in.
- Tonight, Sangam's book also travelled in the same van as a lorry-load of purge papers. So it arrived very late.

A real block is different:

- a list on the wall at the gate, checked at every entry;
- updated the moment the resident speaks (point checks);
- with a date on every copy, so each guard knows it is today's (the version token).

Where this example stops working: a society has one gate. Sangam has seven enforcement points: replies, mentions, notifications, pushes, the feed, search and Charcha. Each one needs the list. Missing any one of them is the same as having no list at all.

## Edge cases and exceptions

These cases show where blocks and trends still need care.

- **What a block cannot undo.** Removing in-app notifications does not unsend a push that someone already saw. Nothing removes a screenshot. The promise starts when "Blocked" is shown, because the system cannot change the past.
- **New accounts.** A block stops one account. A determined person makes another one. That needs product work by Trust and Safety (account-age limits, "limit replies to followers"), not consistency.
- **Losing the version copy.** If the `blk_ver` keys are lost, every versioned cache reloads at once. This is safe, but it can send up to 160,000 reloads a second to `graph-svc`. It needs a limit on reload speed, and a fall-back to point checks.
- **More than one region.** All of this assumes one home region. When Sangam runs in two regions at once (Chapter 5), a block written in Mumbai must also work in a Singapore reply guard. That needs a check with the home region, or a marker showing how far copying has reached.
- **Urgent bulk jobs.** Removing an organised group of abusers is bulk work and also a safety action. It needs an approved way onto `safety-events`, or it will be slow by design.
- **Small regions in Charcha.** A small language or region never reaches 20,000 uses, so its tab stays empty. The minimum must grow or shrink with each region's N.

## How to use this in an interview

Use this section to practise explaining consistency choices in an interview.

This comes up when an interviewer asks for a social graph, a feed with privacy controls, or trending topics, and then asks, "What if a user blocks someone?"

**Things to say:**

1. "Before I choose a database, let me sort the decisions. Blocks and privacy are strong at every enforcement point. Your own changes are read-your-writes. Counts and trending are eventual."
2. "A Kafka partition key decides who waits for whom. I'll give safety events their own key and topic, and put bulk jobs in their own lane with a speed limit."
3. "Caches on a safety path must prove they are fresh. I'd use a version per user, the Zanzibar zookie idea. A wrong 'blocked' while a change spreads is acceptable. A wrong 'allowed' never is."
4. "I'd write an SLO for block enforcement and test it with fake users, because the total lag number hides one sick partition."

| Red flag | Strong answer |
|---|---|
| "It's all eventually consistent; it will catch up." | Says which decisions must be strong, where they are enforced, and what each enforcement point reads. |
| "Add more consumers to fix the lag." | Sees that the lag is on one partition. Explains one consumer per partition. Fixes the lane, not the speed. |
| "Count hashtags with `INCR` in Redis." | Sees the hot key. Adds up counts first, then moves to a stream with sketches, windows and a minimum. |

**Bar-raiser follow-up** (a harder question): *"Your versioned cache refreshes whenever the version moves. A user with 50,000 blocks blocks one more account during a pile-on, every 10 seconds. What happens to your feed filter, and what would you change?"*

**Answer:**

- Each block raises the version. So every server that serves her feed reloads a 50,000-entry set every 10 seconds. This is wasteful, but only for one user.
- Make the reload send only the changes. Store the block set as a list of changes, numbered by version. A server at version v then fetches only the few IDs added after v.
- Reply and mention paths stay on point checks. They do not care how many blocks she has.

The lesson is the same as with fan-out: the cost should depend on the size of the change, not the size of the data.

## Mini-challenges

Try these problems to check what you've learnt about lanes and lag.

> **Mini-challenge:** A partition takes 5,200 events/s while a purge runs and its consumer manages 3,200/s. The purge runs for 16 minutes and then stops. How big is the lag when it stops, how long does the drain take, and how long did a block produced at the 8-minute mark wait?

<details><summary>Answer</summary>

- The lag grows at 5,200 − 3,200 = 2,000 events/s.
- Sixteen minutes is 960 s. So the lag when the purge stops is 960 × 2,000 = **1,920,000 events**.
- Arrivals go back to about 60/s, so the backlog clears at roughly 3,200/s: 1,920,000 ÷ 3,200 = **600 s**, ten minutes.

A block sent at the 8-minute mark (x = 480 s) is behind 2,000 × 480 = 960,000 events. Those take 960,000 ÷ 3,200 = **300 s** to clear. So the block waits five minutes.

The general rule: 0.625 seconds of waiting for each second the purge has run. More consumer threads cannot help. The partition is first in, first out, and only one consumer may own it.

</details>

> **Mini-challenge:** Charcha's 15-minute window holds N = 54M weighted events. Trust and Safety wants the over-count bound under 10,000 so that a 20,000 floor is never met by noise alone, with δ = 0.001. Choose ε, the width (classic e ÷ ε), the depth and the memory per sketch with 4-byte counters.

<details><summary>Answer</summary>

The limit is εN. So εN < 10,000 means ε < 10,000 ÷ 54,000,000 ≈ **0.000185**. Take ε = 0.000185.

- Width = ⌈e ÷ ε⌉ = ⌈2.71828 ÷ 0.000185⌉ ≈ ⌈14,693⌉, so about **14,700** counters per row.
- Depth = ⌈ln(1 ÷ 0.001)⌉ = ⌈6.91⌉ = **7** rows.
- Memory = 14,700 × 7 × 4 B = 411,600 B ≈ **412 KB** per sketch.

Compare that with 761 KB for the stricter ε = 0.0001 that Sangam chose. Kishore kept the stricter one. Memory is cheap, and a 5,400 limit leaves more space below the minimum when N jumps.

</details>

> **Mini-challenge:** Sangam sees about 300 blocks/s spread evenly over 48 partitions. One partition stalls for 26 minutes. How many blocks are delayed? If each delayed block lets through an average of 3.7 replies, mentions or notifications, how many deliveries leak, and what share of 41,000 is that?

<details><summary>Answer</summary>

- Per partition: 300 ÷ 48 = **6.25 blocks/s**.
- Twenty-six minutes is 1,560 s.
- So 6.25 × 1,560 = **9,750 blocks** are delayed.
- At 3.7 leaked deliveries per delayed block: 9,750 × 3.7 = 36,075, about **36,080**.
- As a share of 41,000: 36,080 ÷ 41,000 = **88%**. This matches the table of causes.

The other 12% (about 4,920) had two sources:

- 9%: old "not blocked" answers in the pair cache and search copies on healthy partitions;
- 3%: Charcha preview cards with no check at all.

Fixing only the lane would have left those 4,920 leaks. That is why Phase B changes the enforcement points, not just the topics.

</details>

## Check your understanding

1. **Recall: why did all of the dance creator's blocks land on one partition, when blocks are spread over 48?**

<details><summary>Answer</summary>

`graph-events` used `target_id` as the key. For a block, the target was defined as the blocker, the account whose block list changes. All 46 of her blocks had her ID as the key.

So Kafka put them all on the same partition, in order. Her ID mapped to 17, the partition that the cricketer's purge was flooding.

</details>

2. **Recall: what does Sangam's version token guarantee, and what does it not?**

<details><summary>Answer</summary>

It guarantees that a cached block set is used only if its version is at least as new as the user's latest block change. So after "Blocked" is shown, there is never a wrong "allowed".

It does not stop a wrong "blocked". While an unblock is spreading, a cache may still refuse the pair for a short time. This is a choice on purpose, like in Zanzibar.

</details>

3. **What happens if a 3.1M-event bulk job is put on `safety-events` by mistake, after the fix?**

<details><summary>Answer</summary>

Enforcement still works, because the pair row and the version decide it, not the topic. The clean-up (removing timeline posts and notifications) would be late for blockers on that partition. The alert for 30 seconds of lag on any partition would call someone within a minute.

A list of allowed senders on `safety-events` would stop this at release time, before it becomes an incident.

</details>

4. **What happens to the feed filter if the Redis cluster holding `blk_ver` fails over and loses the last second of writes?**

<details><summary>Answer</summary>

Lost keys read as missing. The filter treats that as unknown, so it reloads those users' block sets from `graph-svc` before using them. Keys that survive but are one version behind are still covered by the viewer's own token.

The result is safe, but it causes a burst of reloads. A rate limiter and a fall-back to point checks stop this from hurting `graph-svc`.

</details>

5. **Which would you choose for the reply-create path, a point check or a versioned cache, and why?**

<details><summary>Answer</summary>

A point check. At about 7,000 replies a second, one 1 ms primary-key read on `block_pairs` per reply is cheap. There is no cache that can get old and no copy to trust.

This is also the path where a mistake harms a person directly. Versioned caches are worth the extra work only at high traffic, like the feed filter at 160,000 requests a second.

</details>

6. **Which would you choose for Charcha: exact counts per window, or count-min sketches plus Top-K? Defend it.**

<details><summary>Answer</summary>

Sketches plus Top-K. There is no limit to the number of different tags, and most are used only once. So the memory of an exact map is decided by spammers and typing mistakes.

A count-min sketch is always 761 KB, can be merged across the parts of the job, and counts too high by at most εN, here 5,400. That is well under the 20,000 minimum. Exact counts would be right for a small, known list of tags, or for anything that is paid for or audited.

</details>

7. **Quick calculation: 600 API pods pre-aggregate hashtag counts for 1 second. #T20Final is used 95,000 times a second. How many writes per second reach Redis for that tag, before and after?**

<details><summary>Answer</summary>

- Before: one `INCR` per use, so **95,000 writes/s** on one key on one single-threaded shard.
- After: each server adds up its share for a second and sends one `INCRBY`. So at most **600 writes/s**, about 158 times fewer.

The cost: counts can be up to 1 s older, and up to 1 s of counts is lost if a server crashes. Both are fine for trending.

</details>

8. **Quick calculation: how much RAM do 21M active users' timelines need at 500 entries of 64 bytes, and how much per shard on 64 shards?**

<details><summary>Answer</summary>

- 21,000,000 × 500 × 64 B = 672,000,000,000 B = **672 GB**.
- Over 64 shards: 672 ÷ 64 = **10.5 GB per shard**, before replicas and Redis's own extra memory.

One replica per shard doubles this to about 1.34 TB of RAM. That is why only users active in the last 30 days keep a timeline in memory.

</details>

## Key takeaways

- **A block is a promise to a person, not just a row to copy.** Make it strong at every enforcement point, from the moment you show the word "Blocked".
- **A partition key decides fairness.** Things that share a key share a queue. Give bulk work its own lane with a speed limit.
- **Caches on safety paths must prove they are fresh.** A version token allows a wrong "blocked", never a wrong "allowed".
- **Choose consistency for each decision.** Strong for blocks and privacy. Read-your-writes for your own actions. Eventual for counts and trending.
- **A total lag number hides one sick partition.** Alert on the highest lag of any partition, and write an SLO for what users care about.
- **Trending is a streaming problem.** Add up counts first. Then use one sketch per minute, a sliding window, a minimum and a safety filter, with no hot keys.

## What next?

- **Next:** [Chapter 5 · Ninety Million](#sc-s3-c5): a post by a star with 90 million followers on results night, and a push sender that is suddenly too fast.
- **Deep dive:**
  - [How to choose a consistency rule](#sd-consistency/h-how-to-choose-the-rule)
  - [Deletes, edits, privacy and blocks in a news feed](#sd-case-news-feed/h-deep-dive-6-deletes-edits-privacy-and-blocks)
  - [Monitoring Kafka lag the way that actually helps](#messaging-kafka/h-9-monitoring-lag-the-way-that-actually-helps)
  - [A full mock interview: trending hashtags](#sd-interview-framework/h-a-full-mock-interview-pulsestream-s-trending-hashtags)
- **Challenge the team:**
  - Sangam's block design fails closed when `graph-svc` is down, so nobody can reply. Which other features in your own system should fail closed, and which would you dare to fail open (allow by default)?
  - Say you had to give `safety-events` a strict priority over every other topic on the same brokers (Kafka servers). How would you do it without a second Kafka cluster?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- Apache Kafka, introduction (events with the same key go to the same partition, in order): https://kafka.apache.org/intro
- Confluent, Kafka consumer (partitions are divided among a group's consumers; extra consumers do nothing): https://docs.confluent.io/platform/current/clients/consumer.html
- Google Research, Zanzibar: Google's consistent, global authorization system: https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/
- AuthZed, "The new enemy problem" and zookies: https://authzed.com/blog/new-enemies
- Count-min sketch (width, depth and the εN bound): https://en.wikipedia.org/wiki/Count%E2%80%93min_sketch
- Redis, count-min sketch: https://redis.io/docs/latest/develop/data-types/probabilistic/count-min-sketch/
- Redis, Top-K: https://redis.io/docs/latest/develop/data-types/probabilistic/top-k/
- Apache Flink, windows (tumbling, sliding, allowed lateness): https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/
- Apple, sending requests to APNs (collapse ID): https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns
- Firebase, collapsible messages: https://firebase.google.com/docs/cloud-messaging/customize-messages/collapsible-message-types
