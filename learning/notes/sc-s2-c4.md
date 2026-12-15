---
title: Chitra · Ch 4 · The partition that went viral
track: The Scale Chronicles
date: 2026-12-15
summary: A 7-point super raid clip sends 2,400 comments a second at one Cosmos DB partition key, 74% of them bounce with HTTP 429, and Chitra learns to partition for the hottest video instead of the average one, while building the event backbone, two-stage recommendations and the first live-chat gateway.
---

## In short

At 14 million users, Chitra's comments live in an Azure Cosmos DB container partitioned by `/videoId`, which is cheap and tidy for the average video and its three comments an hour. Then the Rashtriya Kabaddi League posts a 7-point super raid, 640,000 people watch it at once, and 2,400 of them try to comment every second. Every write lands on one partition key, and one key can never use more than about 10,000 RU/s. The clip needs 40,200. Three in four comments bounce with HTTP 429, and so do comments on about 41,000 innocent videos that share the same physical partition. Buying more throughput changes nothing, because the cap is per key, not per container. The fix: throttle and cache in the moment, then partition for the hottest video, with a hierarchical key of video, hour and shard, and sharding switched on only where it is hot.

| Scale card | Value |
|---|---|
| Users | 14M registered, 4.8M DAU |
| Peak RPS | about 351,000 (301,000 edge + 50,000 app) |
| Data | comments 240 GB, watch history 9 TB, Kafka retention 7 days |
| Latency target | comment post p99 300 ms; recommendations p99 150 ms |
| Monthly cost | $1.9M (illustrative) |

**You'll learn:**

- why a container-level throughput number can say 14% while one partition burns at 100%;
- the three partition-key tests, and the one Chitra skipped: write throughput per key;
- adaptive write sharding with a hierarchical partition key, and how to migrate to a new key with no downtime;
- where an event backbone (Kafka) beats the queue you already have, and how to key its topics;
- the two-stage shape of recommendations and the latency budget that forces it;
- which data can be eventually consistent, and which must not be.

> **Related tracks:** [Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys) · [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem) · [Kafka topics, partitions and offsets](#messaging-kafka/h-topics-partitions-and-offsets-the-logbook-has-many-volumes) · [The ranking pipeline, serving side](#sd-case-news-feed/h-deep-dive-5-the-ranking-pipeline-serving-side)

## Previously on Chitra

Chitra Utsav ended with leases, fencing epochs and a dead-letter queue, and the view counter stopped strangling the database. Comments moved into Cosmos DB, partitioned by `/videoId`: a good decision on the day it was made. On closing night one panel flickered: partition key range 3 at 100% while the container sat at 14%, with "Kaveri" holding 7.4 GB in one key. The ticket said "Utsav spike, probably transient". It was. Then Gokul introduced Damini Kapoor, Head of Live Events and Partnerships, who promised that Chitra would go live, "and we go to ten million users first." Eleven months later, they have fourteen.

## 1 · The scene and the scale numbers

**Saturday, 21:38. Year 3, September. A wedding hall in Jayanagar, Bengaluru.**

Murali Gowda holds a plate of bisi bele bath in one hand and his phone in the other. His cousin is receiving guests. Murali is receiving Grafana.

In the HSR Layout office, the Saturday skeleton crew is three people and a box of Mysore pak, with Pavitra Joshi on the comments rota. Sharada Pillai is at home with her laptop open, because Damini's first big deal goes live tonight.

The deal: the Rashtriya Kabaddi League now posts its official highlights on Chitra. Tonight is the semi-final. At 21:37, a Mysuru Mavericks raider touches three Patna Panthers defenders, escapes a tackle, and a bonus and an all-out push the raid to seven points. At 21:38, the league's social team uploads clip `9031144`, "The 7-point super raid", and posts the link to 40 million followers across its channels.

At the league's fan event, the commissioner shows the clip's live comment count on a big screen to a hall of sponsors. Damini set that up as a showcase.

Pavitra's "Why, though?" notebook is open at page 132: *"Why does the Cosmos dashboard only show the container total?"* Nobody has answered yet.

| Metric | Value |
|---|---|
| Registered users / DAU | 14M / 4.8M |
| Peak concurrent viewers | 1.1M, of which 640,000 are on `9031144` |
| Edge RPS | segments 275,000 (1.1M ÷ 4 s) + manifests and images 26,000 = **301,000** |
| App RPS | view heartbeats 36,700 (1.1M ÷ 30 s) + home and recommendations 5,800 + comment reads 3,400 + comment writes 2,900 + comment likes 1,200 = **50,000** |
| **Total peak RPS** | **about 351,000** |
| Read/write ratio | edge 100% reads; app 18:82 at this peak (heartbeats, comments and likes are writes); overall 88:12 |
| The hot clip | 2,400 comment posts/s, 1,200 comment-like patches/s, 1,800 uncached comment-page reads/s |
| Cosmos `comments` | 60,000 RU/s provisioned over 6 physical partitions (10,000 RU/s each). Measured cost: insert of a 1 KB comment 9.5 RU, a like patch 10 RU, a 20-comment page query 3 RU (scenario measurements) |
| Payload sizes | comment item about 1 KB; comment page about 14 KB of JSON; heartbeat about 300 bytes; average segment 1.2 MB (2.4 Mbit/s × 4 s) |
| Bandwidth | edge egress 1.1M × 2.4 Mbit/s = **2.64 Tbit/s** |
| Data size | comments 240 GB (about 240M comments); watch history 9 TB; media 3.1 PB; Kafka retention 7 days |
| Latency SLOs | comment post p50/p95/p99 40/120/300 ms; recommendations p99 150 ms; video start p95 2.5 s |
| Availability | comment post 99.9%; playback **99.95%** (21.6 minutes per 30 days) |
| Team | 140 engineers across 14 teams |
| Monthly cost (illustrative) | **$1.9M**: CDN $780K + compute $520K + storage $240K + databases $210K + other $150K (all illustrative) |

The business goal is on page one of Damini's run-of-show: *the league judges us by the semi-final.* If highlights work tonight, the league talks about live rights for next year's final. If not, it talks to someone else.

## 2 · The architecture before it breaks

The C3 split held: each service owns its data, and comments have their own service and store. Kafka arrived in the spring for one job: carrying `view-events` to the analytics sink. Recommendations are a nightly batch job writing 200 candidates per user into Redis, plus a small online ranker.

```mermaid
flowchart LR
  app["Mobile and web app"] --> cdn["CDN-A edge"]
  cdn --> shield["Origin shield"]
  shield --> media["Object storage<br/>VOD renditions"]
  app --> gw["API gateway"]
  gw --> csvc["comments-svc<br/>40 pods"]
  csvc --> cos["Azure Cosmos DB<br/>container comments<br/>key /videoId"]
  gw --> vsvc["view-svc<br/>aggregates counters"]
  vsvc --> stats["Postgres video_stats"]
  vsvc --> kv["Kafka view-events<br/>key videoId"]
  kv --> sink["Analytics sink"]
  gw --> reco["reco-svc<br/>nightly lists plus ranker"]
  reco --> redis["Redis chitra-cache"]
```

**The comment hot path:**

1. The app sends `POST /v1/videos/9031144/comments`; the gateway authenticates and forwards it to `comments-svc`.
2. `comments-svc` inserts a 1 KB item, `{id, videoId, userId, text, ts, likeCount}`. The partition key is `videoId`, so every comment on the clip goes to one logical partition.
3. A like is a patch, `likeCount` plus one, to the same logical partition.
4. Opening the comments tab runs `SELECT TOP 20 … WHERE c.videoId = @v ORDER BY c.ts DESC`. It is a single-partition query, about 3 RU, and nothing caches it.
5. On HTTP 429 ("too many requests"), the SDK waits for the `retry-after` hint and retries, a configurable number of times. Chitra had left the setting it shipped with.

Here is the picture that nobody drew until the night of the semi-final:

```text
container comments: 60,000 RU/s over 6 physical partitions

 P0        P1        P2        P3        P4        P5
10k RU/s  10k RU/s  10k RU/s  10k RU/s  10k RU/s  10k RU/s
 9%        10%       11%       100%      12%       10%
                               |
                    key 9031144 wants 40,200
                    + about 41,000 bystander keys
```

The code, written during the C3 split, was fine for three comments an hour:

```python
# comments-svc, Year 2 (simplified)
def post_comment(video_id: str, user_id: str, text: str) -> dict:
    item = {
        "id": ulid(), "videoId": video_id, "userId": user_id,
        "text": text, "ts": now_ms(), "likeCount": 0,
    }
    return container.create_item(item)      # partition key = videoId

def latest(video_id: str) -> list:
    return list(container.query_items(
        "SELECT TOP 20 * FROM c WHERE c.videoId = @v ORDER BY c.ts DESC",
        parameters=[{"name": "@v", "value": video_id}],
        partition_key=video_id))            # no cache: "it's 3 RU, who cares"
```

## 3 · The mistake and the war room

### The mistake

Partition-key design has three tests: does the key spread **storage**, does it let common queries hit **one partition**, and does it spread **write throughput** so no single value carries more than its share?

When Sharada and the comments team chose `/videoId` in the C3 split, they ran the first two tests with care: every comment query is "comments for this video", and the largest video, "Kaveri", held 7.4 GB, well under the 20 GB cap for one logical partition. They skipped the third, because the average video got three comments an hour and the festival's 3.8% of 429s looked like a blip.

The cap they never checked: a logical partition (one key value) lives on one physical partition, which serves at most 10,000 RU/s. So one key is capped at about 10,000 RU/s, however much the container has.

The system allowed it. The dashboard showed container-level RU as a one-hour average, with no per-partition panel, no per-key alert, and no runbook line saying "one video can only have so many comments a second." A key that is perfect for the average entity is a trap for the hottest one.

### Live incident timeline

| Time | Event |
|---|---|
| 21:38:00 | The league posts `9031144` to 40M followers across its channels. |
| 21:41:00 | 180,000 viewers on the clip. Comments at 900/s. Physical partition 3 at 61% normalised RU. |
| 21:44:20 | Partition key range 3 reaches 100% normalised RU consumption. It stays there for the next 40 minutes. |
| 21:47:00 | Alert: `comments 429 rate > 5% for 5m`. 429s are at 31%. PagerDuty pages Murali. |
| 21:49:30 | `comments-svc` p99: 45 ms to 1.9 s. |
| 21:52:00 | 640,000 viewers on the clip. 2,400 comment posts/s attempted on it; **74% get 429**. The SDK averages 2.1 attempts per request. |
| 21:55:00 | Bystanders: creators on unrelated videos can't post comments. Vasanth Hegde, 2.4M subscribers, posts: "Taste first, talk later, but I can't even talk!" |
| 21:56:30 | The commissioner's big screen shows the comment count stuck at 41,280. |
| 21:58:00 | Murali opens `#inc-comments-429` from the wedding hall, laptop balanced next to the payasam counter. |
| 22:03:00 | **CEO interruption.** Gokul: "Comments are the community. The commissioner is watching the number live on stage. Fix the number." |
| 22:05:00 | Sharada raises the `comments` container from 60,000 to 200,000 RU/s. |
| 22:11:00 | No change on the hot key. 429s still 73%. Database bill rate up 3.3× (illustrative). |
| 22:14:00 | Root cause confirmed by toggle proof (Step 4). |
| 22:16:00 | Phase A starts: slow mode on `9031144`. |
| 22:18:00 | Comment pages cached for 2 s with request coalescing. |
| 22:20:00 | Comment likes move to the C3 counter aggregator. |
| 22:24:00 | SDK retries on 429 cut to one, with jitter. Hot-clip 429s 2.1%; bystanders 0%. |
| 22:31:00 | The first comment to land on Vasanth's recipe video in 40 minutes reads "first". |
| 22:50:00 | All green. The container is set back to 60,000 RU/s. |

**Customer impact:** 37 minutes of failed comment posts (21:47 to 22:24); about 3.9M post attempts, 2.8M failed; errors on about 41,000 bystander videos; no playback impact, because video never touched this store.

### The war room

```plaintext
#inc-comments-429 (created 21:58)

[PagerDuty] TRIGGERED  P2  comments-svc
  alert:    comments 429 rate > 5% for 5m
  value:    31.4% (21:47)  →  73.9% (21:52)
  service:  comments-svc / cosmos:comments
  runbook:  https://runbooks.chitra.internal/comments/429   (last edited: never)
  assigned: murali.gowda (on call)

murali.gowda      21:58  IC: me. I'm at a wedding, so type in full sentences please.
                         Pavitra, what does the Cosmos dashboard say?
pavitra.joshi     21:59  RU consumption for the container: 14%. That's the 1-hour tile.
                         429 rate 74%. Those two numbers can't both be true.
murali.gowda      21:59  They can. Averages are where hot spots go to hide. Is there a
                         per-partition view?
gokul.sharma      22:03  Comments are the community. The commissioner is watching the
                         number live on stage. Fix the number.
gokul.sharma      22:03  Also Amma says she typed "super raid!!" four times and nothing
                         happened. Is it buffering? Then it's broken.
murali.gowda      22:03  For the record, Amma's four retries are part of our load.
sharada.pillai    22:05  Raising comments to 200k RU/s. More throughput can't hurt.
raghunath.s       22:06  It can hurt the bill. Let's watch range 3 after you do it.
pavitra.joshi     22:07  Portal: Normalized RU Consumption by PartitionKeyRangeId.
                         Range 3 = 100% since 21:44. Ranges 0,1,2,4,5 = 9-12%.
damini.kapoor     22:08  Run-of-show says the commissioner speaks again at 22:30.
                         I need either a working counter or a sentence by then.
murali.gowda      22:11  Six minutes after the raise: range 3 still 100%, 429s 73%.
                         The extra throughput went everywhere except where it hurts.
raghunath.s       22:12  Because one partition key lives on one partition. You can't buy
                         your way past a per-key cap. In broadcast we'd call this one
                         transmitter carrying every channel.
pavitra.joshi     22:13  Diagnostic logs by partition key: 9031144 is attempting
                         38,900 RU/s on its own. Next biggest key: 2,140.
murali.gowda      22:14  Proof time. Flag off writes for 9031144 for 30 seconds.
murali.gowda      22:15  Bystander 429s: 0%. Flag back on: 31% in 4 seconds. Confirmed.
                         One clip is eating partition 3 and everyone who lives there.
sharada.pillai    22:16  Slow mode on 9031144, 1 comment per user per 30s. Cache the
                         comments page. Likes to the counter path. Then retries.
murali.gowda      22:16  Do it. Roll the RU back when we're green, or the finance team
                         will open their own incident on Monday.
```

## 4 · Live debugging

### Step 1 · Container metrics against partition metrics

Murali's rule is "graphs first, opinions later", so the first graph is the one everyone was already looking at. It was lying by averaging.

```plaintext
Azure Cosmos DB · account chitra-prod · container comments · 21:58
  Provisioned throughput            60,000 RU/s
  Normalized RU consumption (1h)    14%           <- the dashboard tile
  Normalized RU consumption (1m)    25%
  HTTP 429 (1m)                     74.1% of writes to the container
  Physical partitions               6
```

25% used and 74% failing means skew, not size. A container simply short of throughput would show every partition near 100% and 429s on every video.

### Step 2 · Normalised RU consumption per partition key range

```plaintext
Normalized RU Consumption (max per minute) by PartitionKeyRangeId
range     21:40   21:44   21:48   21:52   21:56   22:00
0           9%     10%     10%     11%     10%     10%
1          10%     10%     11%     10%     11%     11%
2           9%     11%     11%     11%     12%     11%
3          41%    100%    100%    100%    100%    100%
4          12%     11%     12%     12%     12%     12%
5          10%     10%     10%     11%     10%     10%
```

Range 3 has been pinned at 100% for 14 minutes; the other five sit at 9–12%. Five-sixths of the throughput is idle while one sixth burns. At 22:05, Sharada made the obvious move and raised the container to 200,000 RU/s.

> **Wait, why this?** *"Why not just buy more RU/s? We're a 14-million-user company. Throughput is a slider."* — Pavitra, at 22:05
>
> **Reasoning and trade-offs** (Raghunath):
> - **Where the RU/s go.** Provisioned throughput is divided evenly across physical partitions. Raising it either gives each existing partition more, up to its 10,000 RU/s ceiling, or adds partitions. Either way, one partition key value lives in one physical partition, so one key's ceiling stays at about 10,000 RU/s. The clip wanted 40,200.
> - **Latency.** More throughput does nothing for the hot key's 429s, so latency for its writers stays the same: they wait for `retry-after`, then fail.
> - **Cost.** The slider is linear in money. Going from 60,000 to 200,000 RU/s multiplies that container's bill rate by 3.3 (illustrative), for zero benefit to the hot key. Forgetting to scale back is the classic way a 40-minute incident becomes a month-long cost line.
> - **Failure modes.** Scaling up can change the physical layout, and the details are the service's business. Before scaling back down, check how throughput is divided afterwards; more partitions at the old RU/s means less per partition. Check the current docs.
> - **When the alternative wins:** buying more RU/s is exactly right when load is already spread across many keys and every partition is near 100%. Chitra's Monday morning peak, with a million videos each getting a little traffic, is that case. Tonight is not.

### Step 3 · Which key? Per-key diagnostics

Cosmos DB can emit diagnostic logs that break down request charge by partition key; check what your account exposes. Chitra had turned them on in C3 and never looked.

```plaintext
Top partition keys by RU/s attempted · container comments · 22:08-22:13
partitionKey    rangeId   RU/s attempted   requests/s   429 share
9031144         3         38,900           5,410        75.2%
88213           3          2,140             410         31.0%
7710219         1          1,280             190          0.0%
(other keys on range 3: about 41,000 distinct values with traffic in the window)
```

The second row is Vasanth's Onam Sadya video from Chapter 2, still popular, living on range 3: a bystander, like 41,000 others. Even a point read of one comment on `9031144` returns 429: the partition is out of budget, so even the cheapest operation waits.

### Step 4 · Proof by toggle

A strong hypothesis deserves a cheap, reversible experiment: a flag that pauses comments on one video for 30 seconds.

```plaintext
22:14:00  flag comments.write.block[9031144] = true
22:14:04  range 3 normalised RU      100% -> 22%
22:14:04  bystander 429 rate          31% -> 0.0%
22:14:30  flag comments.write.block[9031144] = false
22:14:34  range 3 normalised RU       22% -> 100%
22:14:34  bystander 429 rate         0.0% -> 31%
```

One key, on and off, explains every bystander error: proof, not correlation.

### Step 5 · What the retries were doing

The SDK telemetry from `comments-svc` explains why the service got slow as well as failing:

```plaintext
comments-svc · cosmos client telemetry · 21:50-22:10
  requests to cosmos (hot key)       2,400/s posts + 1,200/s like patches + 1,800/s page reads
  attempts per request (avg)         2.1      (1 original + 1.1 retries)
  retry-after hints                  100-900 ms (median 480 ms)
  time in comments-svc, hot key      p50 560 ms   p99 1.9 s
  busy worker slots                  2,530 of 2,560 (40 pods x 64)
```

Little's law: hot-key requests arrive at 5,400 a second and each spends about 0.56 s in the service, mostly asleep on `retry-after`. That is about 3,000 in flight against 2,560 slots, so bystander requests on *healthy* partitions queued too. Retries didn't make partition 3 work harder; they made `comments-svc` hold its threads longer.

### Red herring: the new ranking model

At 21:30, eight minutes before the clip, the recommendations team shipped a new ranking model. Suspicious timing.

```plaintext
reco-svc · p99 latency
  21:00-21:30   80 ms
  21:30-22:00   95 ms       (new model, inside the 150 ms SLO)
  22:00         rollback to previous model
  22:00-22:10   81 ms
comments 429 rate, same window:  31% -> 74% -> 73%  (no change at 22:00)
```

Slower but inside budget, and the rollback changed nothing; the ranker never touches comments. **Ruled out**, and redeployed on Monday.

### Red herring: Kafka consumer lag on view-events

Murali's lag panel was red too:

```plaintext
$ kafka-consumer-groups --bootstrap-server kafka:9092 \
    --describe --group analytics-sink
GROUP          TOPIC        PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG
analytics-sink view-events  17         88,412,903      90,512,771      2,099,868
analytics-sink view-events  (95 others)                                0-1,200
```

Alarming, but nothing in the comments path reads Kafka. The lag is all on partition 17, because `view-events` is keyed by `videoId`: the clip's 640,000 viewers send about 21,300 heartbeats a second to one partition whose consumer drains about 19,000. Same disease, different organ. **Ruled out** as the cause of the 429s, and ticketed for Phase B.

### The root cause

One video's comment traffic needed four times what one partition key can ever get. A key-design problem, not a capacity problem. Bystanders suffered twice: they shared physical partition 3 with the hot key, and `comments-svc` slots with requests asleep on `retry-after`.

**Attribution of the hot key's RU/s demand at 21:52** (what it would cost to serve each request once):

| Source | RU/s | Share |
|---|---|---|
| New comments: 2,400/s × 9.5 RU | 22,800 | 57% |
| Like patches: 1,200/s × 10 RU | 12,000 | 30% |
| Uncached page reads: 1,800/s × 3 RU | 5,400 | 13% |
| **Total** | **40,200** | **100%** |

At best 10,000 ÷ 40,200 = 24.9% could be served, so about 75% was always going to be throttled; observed, 74%. And 30% of the cost was likes, which are counters. Chapter 3 had already taught the team what to do with those.

## 5 · The two-phase fix

### Phase A · Stop the bleeding

The commissioner was due back on stage at 22:30. Phase A: get bystanders working and the counter moving, with no redesign.

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 22:16 | Slow mode on `9031144`: one comment per user per 30 s, enforced in Redis | Real fans are blocked between comments. The commissioner notices. |
| 22:18 | Comment pages cached for 2 s in Redis, with request coalescing | New comments appear up to 2 s late. Posters see their own only because the app inserts it locally. |
| 22:20 | Comment likes moved to the C3 counter aggregator, flushed every 5 s | Like counts lag 5 s; two sources of truth for a week. |
| 22:24 | SDK retries on 429 cut to one, with full jitter and a 1 s cap | More visible failures, far fewer sleeping threads. |
| 22:30 | Damini hands the commissioner one sentence: "Slow mode is on so every fan gets a turn." The hall applauds. | A product decision made in an incident channel. It becomes a real, owned feature in Phase B. |
| 22:50 | Container throughput set back to 60,000 RU/s | None, except a reminder to check the partition layout after any scale-up (see the edge cases). |

The hotfix code was small, which is the point of Phase A:

```python
# comments-svc hotfix, deployed 22:16 to 22:24 (shape only)
SLOW_MODE = remote_config.set("comments.slow_mode")      # {"9031144": 30}, refreshed every 10 s

def allow_comment(video_id: str, user_id: str) -> bool:
    window = SLOW_MODE.get(video_id)
    if not window:
        return True
    # SET key NX EX is one atomic command in Redis: first caller wins the window
    return bool(redis.set(f"slow:{video_id}:{user_id}", 1, nx=True, ex=window))

# latest_cached(): 2 s Redis page cache; one rebuild per key via SET NX PX 500
```


The retry change was one config line in Chitra's client wrapper: one attempt, honour `retry-after`, full jitter, 1 s cap. By 22:24, slow mode had cut posts on `9031144` from 2,400/s to about 520/s, likes were in Redis, and page reads were one query per 2 s. The partition's demand fell from 40,200 RU/s to about 4,900: hot-clip 429s 2.1%, bystanders 0%.

### Phase B · The permanent fix

Ten weeks, under one heading on Sharada's whiteboard: "Partition for the hottest key".

**Design goals:**

1. No video can ever need more than one partition's throughput, however viral.
2. A normal video's comments are still read from one partition.
3. Hotness is detected within about a minute; slow mode is an owned safety net meanwhile.
4. Counters never write to the items they count.
5. The key migration has zero downtime and a rollback at every step.
6. Every kind of data has a written consistency rule.

**1. A new container with a hierarchical partition key.** Partition key values can't change in place, and neither can a container's key definition, so the fix is a new container, `comments_v2`, with three levels: `/videoId`, then `/hourBucket` (for example `2027-09-18T16`), then `/shard` (0 to 15).

```json
{
  "id": "comments_v2",
  "partitionKey": {
    "paths": ["/videoId", "/hourBucket", "/shard"],
    "kind": "MultiHash",
    "version": 2
  },
  "defaultTtl": -1
}
```

The definition is shape only; check the current docs. Each full key value, such as `9031144 / 2027-09-18T16 / 7`, is its own logical partition with its own 10,000 RU/s ceiling and 20 GB cap, and different logical partitions can live on different physical partitions. Queries that name only the first level are routed to the partitions holding that prefix (check the current docs for the details). The container gets 120,000 RU/s, 12 physical partitions in this scenario.

**2. Adaptive write sharding.** Only hot videos spread their writes.

```python
# comments-svc, Phase B write path (shape only)
HOT_SHARDS = 16

def shard_for(video_id: str, comment_id: str, bucket: str) -> int:
    if hot_buckets.contains(video_id, bucket):        # local copy, refreshed every 5 s
        return xxhash32(comment_id) % HOT_SHARDS
    return 0

def post_comment(video_id: str, user_id: str, text: str) -> dict:
    if not slow_mode.allow(video_id, user_id):         # now a product feature with an owner
        raise TooFast(retry_after=slow_mode.window(video_id))
    cid = ulid()
    bucket = utc_now().strftime("%Y-%m-%dT%H")
    item = {"id": cid, "videoId": video_id, "hourBucket": bucket,
            "shard": shard_for(video_id, cid, bucket),
            "userId": user_id, "text": text, "ts": now_ms()}
    return comments_v2.create_item(item)               # about 9.5 RU, one logical partition
    # no likeCount on the item: likes are counter deltas (goal 4)
```

A stream job in `feature-pipeline` marks a video hot for the current hour bucket when its comment writes exceed 300 a second for a full minute. Marks go to a `hot_buckets` table with a 6-hour TTL.

```sql
-- feature-pipeline: flag hot buckets (streaming SQL, shape only)
INSERT INTO hot_buckets (video_id, hour_bucket, flagged_at)
SELECT video_id, hour_bucket, window_end
FROM TABLE(TUMBLE(TABLE engagement_events, DESCRIPTOR(event_time), INTERVAL '1' MINUTE))
WHERE event_type = 'comment_posted'
GROUP BY video_id, hour_bucket, window_start, window_end
HAVING COUNT(*) > 300 * 60;          -- more than 300 writes a second for the whole minute
```

The mark is per bucket, not per video, for a reason Pavitra found in review: if a video cools mid-hour, comments already in shards 1 to 15 must still be found. The reader asks "was this bucket hot?" and gets an exact answer.

> **Wait, why this?** *"Why shard only hot videos? Sixteen shards for everyone would be simpler: one code path, no detector, no flags."* — Raghunath, in design review
>
> **Reasoning and trade-offs** (Sharada):
> - **Read cost.** Uniform sharding turns every "latest comments" read into 16 queries, for every video, forever. 99.9% of videos get a few comments an hour; for them, 16-way fan-out multiplies read RU and tail latency by the slowest of 16 for no benefit.
> - **Latency.** A 16-way scatter-gather is as slow as its slowest shard; for a cold video you wait for 15 empty partitions to say "nothing here".
> - **Consistency.** Uniform shards make ordering a merge problem for everyone; adaptive keeps the common case naturally ordered.
> - **Operational complexity.** Adaptive costs a detector, a `hot_buckets` table and a one-minute blind spot. That is real complexity, and the edge cases below are where it bites.
> - **Failure modes.** If the detector stalls, hot videos stay unsharded and slow mode becomes the only protection, so the detector gets its own alert on staleness.
> - **When the alternative wins:** uniform sharding wins when most keys are hot, or when you can't tolerate a detection delay. Live chat rooms during a final, where every room that exists is busy by definition, are exactly that case. That design is coming in Chapter 5.

**3. The read path.** For a normal video, "latest 20" is one query on shard 0 of the current bucket, walking back an hour at a time until it has 20 items. For a hot bucket, it queries all 16 shards in parallel with an 80 ms deadline, takes the top 20 of each by `ts`, merges, and skips a slow shard rather than failing the page.


Pages are cached in each `comments-svc` pod for 2 s, served stale while one request revalidates (the `stale-while-revalidate` idea from RFC 5861), and coalesced so one pod makes at most one database read per video per 2 s. Discord added the same kind of coalescing in front of its message store. The Phase A Redis page cache is retired: in-process needs no network hop and has no hot key of its own. `comments-svc` grows from 40 to 60 pods.

**4. Likes become counter deltas.** A like is an `engagement-events` message; the Chapter 3 aggregator sums deltas and patches a separate `comment_stats` item every 5 s. 1,200 likes a second over about 400 distinct comments becomes about 80 patches a second.

**5. The migration, with no downtime.** Stripe's online-migration pattern has four phases: dual-write with a backfill, move reads, move writes, remove the old store. Chitra follows it, using the old container's change feed to copy history (the change feed as a relay is covered in [the outbox track](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay)).

```mermaid
stateDiagram-v2
  [*] --> DualWrite
  DualWrite --> Backfill : change feed copies history
  Backfill --> ShadowRead : row counts match per video
  ShadowRead --> Backfill : mismatch found
  ShadowRead --> ReadsOnV2 : mismatch under 0.01 percent for 7 days
  ReadsOnV2 --> WritesOnV2 : one clean week, rollback flag kept
  WritesOnV2 --> Retired : old container deleted after 30 days
  Retired --> [*]
```

The backfill writes old comments into their historical hour bucket on shard 0 under their own `id`, so replaying the feed twice changes nothing. Shadow reads compare 1% of production reads across both containers.

**6. The event backbone.** Kafka stops being "the analytics pipe" and becomes the backbone. Three topics, 96 partitions each, keyed for the hottest entity, not the average one:

```yaml
topics:
  - name: view-events
    partitions: 96
    key: sessionId        # was videoId: one viral clip pinned partition 17
    retention: 7d
    consumers: [view-svc-aggregator, analytics-sink, feature-pipeline]
  - name: engagement-events          # comments, likes, shares, follows
    partitions: 96
    key: videoId          # per-video order matters for moderation replays
    hot_key_salt: 16      # hot videos publish as videoId plus a salt 0..15
    retention: 7d
    consumers: [comment-stats, feature-pipeline, moderation, notifications]
  - name: watch-history
    partitions: 96
    key: userId           # per-user order: "continue watching" must not go backwards
    retention: 7d
    consumers: [history-svc, feature-pipeline]
```

Kafka keeps events with the same key in one partition, read in the order written, so the key is a design decision. `view-events` is summed downstream and needs no per-video order, so it is keyed by session. `engagement-events` keeps `videoId` for moderation's per-video order, and hot videos trade strict order for spread with a salt: 16 ordered sub-streams instead of one.

**7. Recommendations in two stages.** YouTube's published design follows the "classic two-stage" shape: a candidate-generation model, then a separate ranking model. Chitra's version:

| Stage | What it does | Budget (p99) |
|---|---|---|
| Candidate generation (`reco-candidates`) | Pulls about 500 candidates from subscriptions, co-watch neighbours, regional trending and the creator's recent uploads | 40 ms |
| Feature fetch | Reads user and video features from the Redis feature store, written by `feature-pipeline` from Kafka with 60 s freshness | 30 ms |
| Ranking (`reco-ranker`) | Scores 500 candidates with the ranking model, keeps 40 | 60 ms |
| Re-rank and assemble | Diversity rules (no more than 3 per creator), filters, JSON | 20 ms |
| **Total** | | **150 ms** |

**8. The live-chat foundation.** Damini's promise needs chat. `chat-gw` is a Java service on Netty holding WebSockets on `chat.chitra.app`. Messages travel over `chat-bus`, a Redis Cluster using sharded Pub/Sub (`SPUBLISH`, `SSUBSCRIBE`), which keeps each channel's traffic inside the shard that owns its slot. A room is the channel `room:{streamId}`. Pub/Sub is at-most-once, so the chat store is the record and a reconnecting client backfills its gap from it. First use: creator live streams of up to 40,000 viewers.

**9. Consistency, written down.**

| Data | Rule | Why |
|---|---|---|
| Comment list for viewers | Eventual: up to 2 s stale | Nobody can read 2,400 comments a second |
| Your own new comment | Read-your-writes: shown locally; the API skips the cache for your comments from the last 60 s | A vanishing comment is the bug people report |
| Deletion or takedown | Strong at the source, plus an immediate purge of the cached page | Safety and legal requests can't wait |
| Like counts | Eventual: up to 5 s | Counters aggregate (Chapter 3) |
| Slow-mode window | Atomic: one Redis key per user per video | Must not let a user through twice |
| Watch history | Eventual, ordered per user by key | "Continue watching" must not jump backwards |

### The architecture after the fix

```mermaid
flowchart LR
  app["Mobile and web app"] --> gw["API gateway"]
  gw --> csvc["comments-svc<br/>60 pods, 2 s page cache"]
  csvc --> cos2["Azure Cosmos DB<br/>comments_v2<br/>videoId, hourBucket, shard"]
  csvc --> hot["Redis hot_buckets<br/>and slow mode"]
  cos2 -- "change feed relay" --> eng["Kafka engagement-events"]
  gw --> vsvc["view-svc"]
  vsvc --> ve["Kafka view-events<br/>key sessionId"]
  eng --> fp["feature-pipeline<br/>stream jobs"]
  ve --> fp
  fp --> fs["Redis feature store"]
  fp --> hot
  gw --> rc["reco-candidates"]
  rc --> rr["reco-ranker"]
  rr --> fs
  app --> chat["chat-gw<br/>WebSocket on Netty"]
  chat --> bus["chat-bus<br/>Redis sharded Pub/Sub"]
```

How one comment on a hot clip flows now:

```mermaid
sequenceDiagram
  participant A as App
  participant C as comments-svc
  participant H as hot_buckets
  participant D as comments_v2
  participant K as Kafka
  A->>C: POST comment on 9031144
  C->>C: slow mode check, one per user per 30 s
  C->>H: is bucket 2027-09-18T16 hot
  H-->>C: yes, 16 shards
  C->>D: insert into shard hash of id mod 16
  D-->>C: 201 in 12 ms
  C-->>A: 201, app shows it locally at once
  D->>K: change feed relays to engagement-events
  A->>C: GET latest comments
  C->>C: in-pod cache hit, under 2 s old
  C-->>A: 20 comments
```

**Rehearsal results (week 10):** one synthetic video at 6,000 comment writes, 3,000 likes and 5,000 page reads a second for an hour. 429 rate 0.04%; write p99 38 ms; page p99 22 ms; hottest shard 3,600 RU/s of 10,000; no latency change for bystanders; `view-events` lag under 900 messages.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why an hour bucket, and not a minute or a day?

*Asked by Murali, who has to explain the dashboard to whoever is on call next.*

**Reasoning and trade-offs:** The bucket caps the size of each logical partition and makes "latest comments" a query on a small, known set of partitions. At the rehearsal rate of 6,000 comments a second, one hour holds 6,000 × 3,600 × 1 KB = 21.6 GB, or about 1.35 GB per shard across 16 shards, far under the 20 GB cap. A day bucket would hold 518 GB, or 32 GB per shard: over the cap. A minute bucket keeps partitions tiny, but scrolling back through a quiet video means walking hundreds of empty minutes. The hour is the smallest bucket that keeps a normal video's "latest 20" in one or two queries, and the largest that keeps a viral hour safe. The cost: scrolling far back on a quiet video walks hour by hour, so Chitra caps the walk at 48 buckets and then falls back to a prefix query. **When the alternative wins:** a day bucket wins for low-traffic content such as long-tail tutorials, where fewer buckets mean fewer queries; a minute bucket wins for chat history, where every minute is busy and nobody scrolls far.

### Q2. Why Kafka, and not the queue we already have?

*Asked by Sharada, who signs off on every new system the team has to run at 3 a.m.*

**Reasoning and trade-offs:** `transcode-jobs` is a work queue: one message, one consumer, deleted when done. `engagement-events` has four readers (comment stats, features, moderation, notifications), each reading at its own pace, and each sometimes needs to go back in time to rebuild a feature or re-run moderation with a new model. Kafka keeps 7 days of events, gives each consumer group its own offset, and keeps per-key order. A queue can only do that by copying every message to several queues. The costs are real: keys and partitions must be designed (partition 17 was the lesson), lag needs watching, retention costs storage, and a slow handler in the poll loop can get a consumer kicked from its group (the default `max.poll.interval.ms` is 5 minutes). There is no built-in "park this one message" either; you build retry and dead-letter topics. **When the alternative wins:** a queue wins for one consumer doing one job with uneven durations and independent retries, like transcoding. A 20-minute task would block everything behind it in a Kafka partition; in a queue it holds one lease.

### Q3. Why two stages in recommendations? Why not rank everything?

*Asked by Pavitra, in the reco team's design review. Notebook page 133.*

**Reasoning and trade-offs:** Chitra has about 5 million public videos. At an optimistic 10 microseconds per score, ranking all of them takes 50 s per home-page load, against a 150 ms budget. So work is split by cost: cheap, precomputed sources (subscriptions, co-watch neighbours, trending) find about 500 plausible videos in 40 ms, and the ranker spends real compute on those 500 in 60 ms. The trade-off is recall: a great video that no candidate source surfaces is never ranked, so each source needs its own metric ("what share of watched videos were in the candidate set?"), and source diversity matters more than any single clever one. There are also two models to version and a feature store whose freshness becomes a dependency. **When the alternative wins:** one stage wins for small catalogues of a few thousand items, such as a cooking-only app, where scoring everything fits the budget and one model is easier to debug.

### Q4. Why can't comments be instant?

*Asked by Gokul, who still has the commissioner's frozen number on his mind.*

**Reasoning and trade-offs:** They are instant for the person who matters most, the author: the app shows the comment at once and the API skips the cache for their own recent comments. For everyone else, a 2 s cache turns 1,800 page reads a second into one read per pod per 2 s, 30 a second across 60 pods. Nobody can tell: at 2,400 comments a second the "latest 20" is replaced every 8 ms, and a human reads one comment in about two seconds. Truly instant delivery means pushing every comment to every open tab, a fan-out system with its own sockets and back-pressure. The 2 s rule has costs: takedowns must purge the cache explicitly, and a creator chatting in a quiet thread may notice a short lag. **When the alternative wins:** instant wins for live chat, where the message stream is the product and people react to each other in real time. That is a different system with a different budget, and Chitra has just started building it.

## 7 · The cliffhanger

**Eleven weeks later. Sunday, 12:30. The HSR Layout office.**

The comments migration finished on Thursday. On page 141 of Pavitra's notebook: *"Why did we need a 40-minute outage to learn the third test?"* Underneath, in Raghunath's handwriting: *"Ask me about the cyclone."*

Vasanth is live from his mother's kitchen in Udupi, making sambar for 41,200 people: Chitra's biggest creator live stream yet, on the new `chat-gw`. Murali, on call, pulls up the gateway panel:

```plaintext
chat-gw · Vasanth's live "Udupi Sambar" stream · Sunday 12:30
  sockets          41,200      msgs in  310/s   fan-out out  12.8M/s
  GC (G1)          p99 pause 210 ms   heap 31 GB / 48 GB
  reconnects/min   1,900  (deploy at 12:20)
```

41,200 sockets on a system tested for 40,000. A 210 ms p99 pause on a heap two-thirds full. 1,900 reconnects a minute, ten minutes after a deploy. Nothing is red. He files a ticket anyway: *"chat-gw: GC pauses and reconnect rate, investigate before anything bigger."*

On Monday morning, the all-hands. Damini walks to the front with her printed run-of-show, the way she always does.

"We have the rights," she says. "The Rashtriya Kabaddi League final. March. Live, every minute, on Chitra." She waits for the cheer to die down. "The league expects twenty-five million concurrent viewers."

Silence. Gokul is beaming. Sharada is doing arithmetic on the back of her hand. Pavitra writes *"25,000,000"* on a new page and boxes it.

Raghunath says it quietly, but everyone hears it:

"In broadcast, there is no retry."

**→ Next: [Chapter 5 · Twenty-five million and one pause](#sc-s2-c5)**

## The maths, step by step

**1. Traffic.** Segments: 1.1M ÷ 4 s = **275,000/s**, plus 26,000 manifests and images = **301,000 edge RPS**. Heartbeats: 1.1M ÷ 30 s = 36,667, about 36,700. App: 36,700 + 5,800 + 3,400 + 2,900 + 1,200 = **50,000 RPS**. Total: **351,000 RPS**.

**2. Read/write.** App writes 36,700 + 2,900 + 1,200 = 40,800 = 82% of 50,000; reads 9,200 = 18%. Overall reads (301,000 + 9,200) ÷ 351,000 = **88.4%**.

**3. Bandwidth.** 1.1M × 2.4 Mbit/s = **2.64 Tbit/s**. One segment: 2.4 Mbit/s × 4 s = 9.6 Mbit = **1.2 MB**.

**4. The hot key.** 2,400 × 9.5 = 22,800; 1,200 × 10 = 12,000; 1,800 × 3 = 5,400. Total **40,200 RU/s** against a 10,000 ceiling: at best 10,000 ÷ 40,200 = **24.9%** served, about 75% throttled (observed 74%).

**5. The container.** 60,000 ÷ 6 = **10,000 RU/s per physical partition**; 240 GB ÷ 6 = 40 GB each, under 50 GB. At 22:00, 10,000 + 5 × 1,050 = 15,250 RU/s used = **25%** of 60,000. The one-hour tile said 14% because 46 of its 60 minutes came before the spike.

**6. The raise.** 200,000 ÷ 60,000 = **3.33×**. At $35K a month for the container (illustrative), that is about $48 an hour, rising to $160 an hour (730 hours a month, illustrative). For 45 minutes: (160 − 48) × 0.75 ≈ **$84 (illustrative)**. Forgotten for a month: about $82K (illustrative).

**7. Little's law in comments-svc.** 5,400 hot-key requests a second × 0.56 s ≈ **3,020 in flight**, against 40 × 64 = **2,560** slots.

**8. Impact.** 3.9M attempts ÷ 2,220 s ≈ 1,760 a second; 2.8M ÷ 3.9M = **72%** failed.

**9. Kafka partition 17.** 640,000 ÷ 30 = 21,333 a second in; 19,000 out; lag grows 2,333 a second. 2,100,000 ÷ 2,333 ≈ 900 s = **15 minutes**.

**10. Phase A.** About 520 posts a second × 9.5 = 4,940 RU/s, plus 1.5 RU/s of reads: **about 4,900 RU/s**, under the ceiling.

**11. Phase B.** Writes: 6,000 × 9.5 = 57,000 ÷ 16 = **3,563 RU/s per shard**. Likes: 400 comments ÷ 5 s = 80 patches × 10 RU = **800 RU/s** (was 12,000). Reads: 60 pods ÷ 2 s = 30 builds × 16 shards × 3 RU = **1,440 RU/s** (was 5,400). Buckets: 6,000 × 3,600 × 1 KB = **21.6 GB an hour**, 1.35 GB per shard; a day is 518 GB, 32 GB per shard.

**12. Recommendations.** 40 + 30 + 60 + 20 = **150 ms**. Ranking everything: 5,000,000 × 10 µs = **50 s**.

**13. Cliffhanger.** 310 messages a second × 41,200 sockets = **12.8M deliveries a second**.

**14. The bill (illustrative).** $780K + $520K + $240K + $210K + $150K = **$1.9M (illustrative)**.

## In plain English

Picture a railway station with six billing counters, where passengers queue by the first letter of their surname. On a normal day every counter gets a fair share. Then a touring team whose players are mostly Shettys and Sharmas arrives with all their fans, and every one of them is sent to the "S" counter. The queue reaches the road while five clerks sit idle. Hiring more clerks doesn't help, because the rule still sends every "S" to one window. The fix is to open "S1" to "S16" windows for crowded letters, and print the window number on the ticket.

Where the analogy breaks: a station master can see the crowd, but a database only knows the key on each item. That is why the shard number must be written into the key at write time, and why readers must know which hours were split.

## Edge cases and exceptions

- **The first minute is blind.** Hot detection needs a full minute above 300 writes a second. A clip that goes from zero to 2,400 a second in 20 seconds will hit shard 0 hard until the mark lands. Slow mode, which kicks in on a 429 rate alarm per video, and pre-marking scheduled events (league uploads are marked hot before they publish) cover the gap.
- **Scaling throughput can change the layout.** After a scale-up, the container may have more physical partitions. Scaling back down then gives each one less throughput. Check how your database divides throughput before and after, in the current docs.
- **Cross-shard order is approximate.** Merging by `ts` trusts clocks; two comments a few milliseconds apart can swap. Fine for comments, not for auction bids.
- **Hot readers are a different problem.** Sharding fixes write skew. Two million readers and no writers need caching and coalescing, not shards.
- **The salt breaks per-video order in Kafka.** A consumer needing one order per hot video must re-sort by timestamp.
- **Deletes during migration.** A comment deleted after it was copied must be deleted in the new container too. Check how your change feed reports deletes; Chitra used soft-delete updates during dual-write so the relay carried them.
- **Slow mode is a product feature, not a fix.** It protects the store by limiting people. Give it an owner and a visible message.

## How to use this in an interview

This is the "hot partition" question in disguise: comments, likes, chat, leaderboards, anything keyed by one popular entity. Estimate the *hottest* key, not the average.

**Things to say:**

1. "Before I pick a partition key, I check storage per key, single-partition reads, and write throughput per key. The third fails at viral scale."
2. "Every partitioned store has a per-key ceiling: about 10,000 RU/s per logical partition in Cosmos DB, 1,000 write units a second per partition in DynamoDB. My hottest key must fit under it."
3. "I shard only hot keys, with a detector and a per-bucket flag, so normal reads stay single-partition."
4. "Counters don't live on the item. Likes are deltas, aggregated and flushed."
5. "Consistency per data type: comments eventual by 2 s, your own comment read-your-writes, takedowns strong."

| Red flag | Strong answer |
|---|---|
| "I'll partition by `videoId` because queries are by video." | "My hottest video does 2,400 writes a second at 9.5 RU: 22,800 RU/s against a 10,000 cap. I'll add hour and shard levels for hot videos." |
| "If it throttles, we'll increase throughput." | "Throughput is split across partitions, and one key lives in one. More RU/s helps spread load, not a single hot key." |
| "Kafka keyed by `videoId` so events stay in order." | "Heartbeats are summed, so I key them by session. Where I need order, I salt hot keys and re-sort." |

**Bar-raiser follow-up:** *"Your detector needs a minute. A league clip goes from zero to 3,000 comments a second in 15 seconds. What happens in that first minute, and how do you design it away?"*

**Answer:** In that minute, shard 0 takes 3,000 × 9.5 = 28,500 RU/s against a 10,000 cap, so about two thirds is throttled. Three layers fix it. **Predict:** scheduled and verified-partner uploads are marked hot before they publish; the league's channel is hot by definition. **Absorb:** the API returns 202, the app shows the comment locally, and a per-video buffer batches inserts until the flag lands. **Protect:** automatic slow mode per video when 429s pass 2% for 10 s. Shed likes first, then page freshness, and posting last.

## Mini-challenges

> **Mini-challenge:** A cooking clip goes viral and settles at 3,000 comment writes a second, each costing 9.5 RU. It is marked hot, so writes spread evenly across 16 shards in its hour bucket. How many RU/s does each shard need, and what is the headroom against the 10,000 RU/s per-key ceiling? Would 8 shards have been enough?

<details><summary>Answer</summary>

Total demand: 3,000 × 9.5 = 28,500 RU/s. Over 16 shards: 28,500 ÷ 16 = **1,781 RU/s per shard**, about 18% of the 10,000 ceiling, leaving about 8,200 RU/s of headroom each. With 8 shards: 28,500 ÷ 8 = 3,563 RU/s, still only 36%, so 8 would have done for this clip. Chitra uses 16 because the next clip may be hotter: 16 shards raise one video's ceiling to 160,000 RU/s in principle; this container's 120,000 RU/s is the practical cap, about 12,600 writes a second. More shards cost on reads, where a hot bucket needs 16 queries instead of 8. That is why only hot buckets fan out.

</details>

> **Mini-challenge:** The super raid clip gets 1,800 comment-page reads a second, spread evenly over 60 `comments-svc` pods. Each pod keeps an in-process cache of the latest page for 2 s and coalesces concurrent misses, so only one request per pod per video goes to the database at a time. How many page builds per second reach the database? If the bucket is hot (16 shards at 3 RU each), what is the RU/s?

<details><summary>Answer</summary>

Each pod rebuilds the page at most once per 2 s; everything else in the window is served from memory, and concurrent misses wait for the one in flight. So the database sees 60 ÷ 2 = **30 page builds a second**, down from 1,800. For a hot bucket, each build queries 16 shards at 3 RU = 48 RU, so 30 × 48 = **1,440 RU/s**, against 1,800 × 3 = 5,400 RU/s uncached. The cache cuts requests 60-fold; the fan-out multiplies each by 16. A non-hot video costs just 30 × 3 = 90 RU/s. A shared Redis cache would cut builds to one per 2 s, at the price of a network hop and a hot key of its own.

</details>

> **Mini-challenge:** Sharada's container has 60,000 RU/s provisioned over 6 physical partitions. A single video's comments need 15,000 RU/s. She proposes raising the container to 120,000 RU/s. What is the most that one partition key can use before and after the raise, and what fraction of the video's demand is served in each case?

<details><summary>Answer</summary>

Before: 60,000 ÷ 6 = 10,000 RU/s per physical partition, and one key value lives on one physical partition, so the key gets at most **10,000 RU/s**: 10,000 ÷ 15,000 = 67% served, 33% throttled, and its neighbours starve. After the raise to 120,000 RU/s, partitions get more throughput up to their 10,000 maximum, or more partitions appear. Either way the key still lives on one, so its ceiling is still **10,000 RU/s** and 67% is still the best case. The raise doubles the bill rate (illustrative) and helps only keys elsewhere. The real fix is to split the key: two shards need 7,500 RU/s each, and 100% is served.

</details>

## Check your understanding

1. **What are the three partition-key tests, and which one did Chitra skip?**

<details><summary>Answer</summary>

Storage per key (no single value grows past the logical partition's limit, 20 GB in Cosmos DB), single-partition reads (the common queries name one key), and write throughput per key (no single value needs more than its partition can serve, about 10,000 RU/s). Chitra checked the first two for `/videoId` and skipped the third, because the average video got three comments an hour.

</details>

2. **Why did the dashboard show 14% RU consumption while 74% of writes failed?**

<details><summary>Answer</summary>

The tile showed a one-hour average across the whole container. One physical partition out of six was at 100% for the last 14 minutes; the other five were near 10%. Averaging across partitions and across time hid the hot spot. Per-partition, per-minute normalised consumption showed it at once. Hot spots hide in averages.

</details>

3. **What happens if the hot-video detector takes three minutes instead of one?**

<details><summary>Answer</summary>

For three minutes, a viral clip's writes all land on shard 0 of its hour bucket. Above about 1,050 comments a second (10,000 ÷ 9.5), they start to be throttled, and bystanders on the same physical partition suffer. Pre-marking scheduled uploads and an automatic per-video slow mode on a 429 alarm limit the damage. A slow detector turns a design fix back into an incident.

</details>

4. **What happens if you key `engagement-events` by `sessionId` instead of `videoId`?**

<details><summary>Answer</summary>

Load spreads evenly across all 96 partitions, so no hot partition. But events for one video land in many partitions, so no consumer sees them in per-video order. Counting likes doesn't care. Moderation replays, which need "what happened to this video, in order", would have to re-sort by timestamp. Choose the key by what the consumers need.

</details>

5. **Comment likes: patch a `likeCount` on the comment item, or aggregate deltas? Which would you choose, and why?**

<details><summary>Answer</summary>

Aggregate deltas. Patching the item turns every like into a write to the hottest partition, which was 30% of the hot key's RU demand. Deltas summed in memory and flushed every 5 s turn 1,200 writes a second into about 80, at the price of counts up to 5 s stale. Patch the item only when likes are rare and must be exact at once.

</details>

6. **A new moderation service must read every comment. Kafka or the transcode queue? Choose and justify.**

<details><summary>Answer</summary>

Kafka, via `engagement-events`. Moderation is one of several independent consumers of the same events, and it needs replay to re-check history when a model changes. A work queue would deliver each message to one consumer and delete it. The queue stays the right choice for transcode tasks, where one worker does one long job.

</details>

7. **A video gets 4,000 comment writes a second at 9.5 RU each, spread over 16 shards. How many RU/s per shard?**

<details><summary>Answer</summary>

4,000 × 9.5 = 38,000 RU/s in total. 38,000 ÷ 16 = **2,375 RU/s per shard**, about 24% of the 10,000 RU/s per-key ceiling. Unsharded, the same video would need 3.8 times what one key can ever get, and about 74% of its writes would be throttled.

</details>

8. **800,000 viewers send a heartbeat every 30 s, keyed by `videoId`, so they all land on one Kafka partition. The consumer drains 19,000 a second. How fast does lag grow?**

<details><summary>Answer</summary>

800,000 ÷ 30 = 26,667 heartbeats a second arrive on the one partition. 26,667 − 19,000 = **7,667 a second** of lag growth, which is 460,000 a minute. Keying by `sessionId` spreads the same load over 96 partitions, about 278 a second each.

</details>

## Key takeaways

- Choose the partition key for the hottest entity, not the average one. Run all three tests, and write down the hottest key's write rate next to the per-key ceiling.
- A container or cluster average hides hot spots. Alert per partition, per minute.
- More throughput spreads load; it never lifts a per-key ceiling. Fix key design, not the slider.
- Shard only what is hot, record which buckets were split, and keep the common read single-partition.
- Counters don't belong on the items they count. Aggregate deltas.
- Key event topics by what consumers need: spread when they sum, order when they replay, salt when an ordered key goes viral.
- Write the consistency rule down per data type: eventual where nobody can tell, read-your-writes for the author, strong for takedowns.

## What next?

- **Next:** [Chapter 5 · Twenty-five million and one pause](#sc-s2-c5)
- **Deep dive:**
  - [Partition key design: the three tests](#db-cosmos-partitioning/h-partition-key-design-the-three-tests)
  - [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key)
  - [Monitoring Kafka lag the way that actually helps](#messaging-kafka/h-9-monitoring-lag-the-way-that-actually-helps)
  - [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases)
- **Challenge the team:**
  - Chitra's detector marks a video hot after one minute above 300 writes a second. Should the threshold be the same for every video, or should it depend on the physical partition's current load?
  - If a creator deletes their account, how do you find and remove every comment they wrote, when comments are partitioned by video, hour and shard?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [Series map](#sc-story)

## Sources

- Azure Cosmos DB, partitioning and horizontal scaling: https://learn.microsoft.com/en-us/azure/cosmos-db/partitioning-overview
- Amazon DynamoDB, partition key design and write sharding: https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html
- Apache Kafka, introduction (keys, partitions and ordering): https://kafka.apache.org/intro
- Redis Pub/Sub and sharded Pub/Sub: https://redis.io/docs/latest/develop/pubsub/
- Redis Cluster specification (hash slots and hot keys): https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/
- RFC 5861, HTTP Cache-Control extensions for stale content: https://www.rfc-editor.org/rfc/rfc5861
- Discord, "How Discord stores trillions of messages" (2023): https://discord.com/blog/how-discord-stores-trillions-of-messages
- Stripe, "Online migrations at scale": https://stripe.com/blog/online-migrations
- Covington, Adams and Sargin, "Deep Neural Networks for YouTube Recommendations" (RecSys 2016): https://research.google/pubs/deep-neural-networks-for-youtube-recommendations/
- Apache Kafka consumer configuration (`max.poll.interval.ms`): https://docs.confluent.io/platform/current/installation/configuration/consumer-configs.html
