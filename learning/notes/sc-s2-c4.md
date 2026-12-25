---
title: Chitra · Ch 4 · The partition that went viral
track: The Scale Chronicles
date: 2026-12-15
summary: A short clip of a 7-point super raid gets 2,400 comments a second, all on one Cosmos DB partition key. 74% of them fail with HTTP 429. Chitra learns to plan its partition key for the busiest video, not the average one. It also builds an event system with Kafka, two-step recommendations and its first live-chat server.
---

Chitra has millions of users, and one sports clip is about to draw a huge crowd. This chapter shows why the way you split your data matters so much.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a partition key is.
- Test a partition key against the busiest item, not the average.
- Split writes only for very busy videos.
- Choose between an event stream and a job queue.
- Decide which data may be a little out of date.

## In short

Here's the whole chapter in brief. A **partition key** decides which group of data each item belongs to.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Chitra is a video app with 14 million users. It stores comments in Azure Cosmos DB (a Microsoft cloud database). The data is split by `/videoId`. That is cheap and simple for an average video, which gets three comments an hour.

Then the Rashtriya Kabaddi League posts a clip of a 7-point super raid. 640,000 people watch it at the same time. 2,400 of them try to comment every second.

- Every comment is written to one partition key (one group of data that must stay together).
- One key can never use more than about 10,000 RU/s (request units per second, the database's unit of work).
- The clip needs 40,200.
- Three in four comments fail with HTTP 429 (the "too many requests" error).
- About 41,000 other videos share the same physical partition (one machine-sized part of the database). Their comments fail too.

Buying more throughput (work per second) does not help. The limit is per key, not for the whole table.

The fix has two parts. First, slow down posting and cache pages to stop the damage. Then design the key for the busiest video: video, hour and shard (a small numbered slice). Only busy videos are split into shards.

| Scale card | Value |
|---|---|
| Users | 14M registered, 4.8M DAU (daily active users) |
| Peak RPS | about 351,000 (301,000 edge + 50,000 app) |
| Data | comments 240 GB, watch history 9 TB, Kafka retention 7 days |
| Latency target | comment post p99 300 ms; recommendations p99 150 ms |
| Monthly cost | $1.9M (illustrative) |

> **Related tracks:** [Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys) · [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem) · [Kafka topics, partitions and offsets](#messaging-kafka/h-topics-partitions-and-offsets-the-logbook-has-many-volumes) · [The ranking pipeline, serving side](#sd-case-news-feed/h-deep-dive-5-the-ranking-pipeline-serving-side)

## Words you need

| Word | Simple meaning |
|---|---|
| Partition key | The field that decides which part of the database stores an item |
| Physical partition | One server-sized part of the database, with its own limit |
| Logical partition | All items that have the same key value |
| RU/s | Request units per second. Cosmos DB's measure of work. |
| HTTP 429 | The error "too many requests" |
| Hot partition | One part that gets far more work than the others |
| Shard | A small numbered slice used to spread writes |
| Retry | Try the same request again after it fails |
| Cache | A saved copy, so we do not ask the database again |
| Request coalescing | Many waiting requests share one database read |
| Kafka | A system that keeps events in order, so many services can read them |
| Consumer lag | Events that are waiting and not yet read |
| Eventual consistency | A copy may be a little late, then becomes correct |
| p99 | 99 out of 100 requests are faster than this time |

## Previously on Chitra

First, a short recap of the festival fixes.

In Chitra Utsav (the last chapter), the team added leases, fencing epochs and a dead-letter queue. The view counter stopped overloading the database.

- Comments moved into Cosmos DB, split by `/videoId`. It was a good decision on that day.
- On the last night, one graph showed a warning sign. Partition key range 3 was at 100%, while the whole container (table) was at 14%. The video "Kaveri" had 7.4 GB under one key.
- The ticket said "Utsav spike, probably transient" (probably short-lived). It was.

Then Rajesh introduced Divya, Head of Live Events and Partnerships. She promised that Chitra would go live, "and we go to ten million users first." Eleven months later, they have fourteen million.

## 1 · The scene and the scale numbers

Suresh is at a wedding when this starts. Note the size Chitra has reached.

**Saturday, 21:38. Year 3, September. A wedding hall in Jayanagar, Bengaluru.**

Suresh is at a wedding. He has a plate of bisi bele bath in one hand and his phone in the other. His cousin is welcoming guests. Suresh is watching Grafana (a tool that shows graphs).

In the HSR Layout office, only three people work this Saturday. They have a box of Mysore pak. Neha is looking after comments. Meera is at home with her laptop open, because Divya's first big deal starts tonight.

The deal: the Rashtriya Kabaddi League now posts its official highlights on Chitra. Tonight is the semi-final.

- At 21:37, a Mysuru Mavericks raider (attacking player) touches three Patna Panthers defenders and escapes a tackle.
- With a bonus and an all-out, the raid scores seven points.
- At 21:38, the league uploads clip `9031144`, "The 7-point super raid".
- It sends the link to 40 million followers.

At the league's fan event, a big screen shows the clip's live comment count to a hall of sponsors. Divya planned this to show off the product.

Neha keeps a notebook of questions called "Why, though?". Page 132 says: *"Why does the Cosmos dashboard only show the container total?"* Nobody has answered yet.

| Metric | Value |
|---|---|
| Registered users / DAU | 14M / 4.8M |
| Peak concurrent viewers | 1.1M at the same time. 640,000 of them are on `9031144` |
| Edge RPS | video pieces 275,000 (1.1M ÷ 4 s) + playlist files and images 26,000 = **301,000** |
| App RPS | "still watching" signals 36,700 (1.1M ÷ 30 s) + home and recommendations 5,800 + comment reads 3,400 + comment writes 2,900 + comment likes 1,200 = **50,000** |
| **Total peak RPS** | **about 351,000** |
| Read/write ratio | edge 100% reads. App 18:82 at this peak (signals, comments and likes are writes). Overall 88:12 |
| The hot clip | 2,400 comment posts/s, 1,200 comment-like updates/s, 1,800 comment-page reads/s with no cache |
| Cosmos `comments` | 60,000 RU/s bought, over 6 physical partitions (10,000 RU/s each). Measured cost: add a 1 KB comment 9.5 RU, update a like 10 RU, read a page of 20 comments 3 RU (scenario measurements) |
| Payload sizes | one comment about 1 KB. One comment page about 14 KB of JSON. One signal about 300 bytes. Average video piece 1.2 MB (2.4 Mbit/s × 4 s) |
| Bandwidth | data sent from the edge: 1.1M × 2.4 Mbit/s = **2.64 Tbit/s** |
| Data size | comments 240 GB (about 240M comments). Watch history 9 TB. Video files 3.1 PB. Kafka keeps 7 days |
| Latency SLOs | comment post p50/p95/p99 40/120/300 ms. Recommendations p99 150 ms. Video start p95 2.5 s |
| Availability | comment post 99.9%. Playback **99.95%** (21.6 minutes of failure allowed per 30 days) |
| Team | 140 engineers in 14 teams |
| Monthly cost (illustrative) | **$1.9M**: CDN $780K + compute $520K + storage $240K + databases $210K + other $150K (all illustrative) |

The business goal is on page one of Divya's plan for the night: *the league judges us by the semi-final.* If highlights work tonight, the league will talk about live rights for next year's final. If not, it will talk to another company.

## 2 · The architecture before it breaks

This is the design after the split into services. Comments have their own database.

The split from chapter 3 is still in place. Each service owns its data. Comments have their own service and database.

Kafka arrived in the spring for one job: moving `view-events` to the analytics system. Recommendations are made by a nightly job. It saves 200 video choices per user into Redis (a fast in-memory store). A small online ranker (it sorts videos) then orders them.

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

**The comment hot path:** (the steps that run most often)

1. The app sends `POST /v1/videos/9031144/comments`. The gateway (front door) checks who the user is and passes it to `comments-svc`.
2. `comments-svc` adds a 1 KB item, `{id, videoId, userId, text, ts, likeCount}`. The partition key is `videoId`. So every comment on the clip goes to one logical partition.
3. A like is a small update, `likeCount` plus one, on the same logical partition.
4. Opening the comments tab runs `SELECT TOP 20 … WHERE c.videoId = @v ORDER BY c.ts DESC`. It reads one partition and costs about 3 RU. Nothing caches it.
5. On HTTP 429 ("too many requests"), the SDK (the database's code library) waits for the time in the `retry-after` hint and tries again. The number of retries can be set. Chitra had left the default setting.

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

This code was written during the chapter 3 split. It was fine for three comments an hour:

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

A clip goes viral. You'll see the three tests for a key and which one was skipped.

### The mistake

A partition key design has three tests:

1. Does the key spread **storage**?
2. Do the common queries read only **one partition**?
3. Does it spread **write throughput**, so no single value gets too much?

Meera and the comments team chose `/videoId`. They checked the first two tests carefully. Every comment query is "comments for this video". The largest video, "Kaveri", held 7.4 GB. That is well under the 20 GB limit for one logical partition.

They skipped the third test. The average video got three comments an hour. The 3.8% of 429 errors in the festival looked like a small, short problem.

The limit they never checked:

- A logical partition (one key value) lives on one physical partition.
- One physical partition serves at most 10,000 RU/s.
- So one key can use about 10,000 RU/s at most, however much the whole container has.

Nothing stopped this. The dashboard showed the container total as a one-hour average. There was no graph per partition, no alert per key, and no runbook (instructions for on-call) that said how many comments one video can take. A key that is perfect for the average video is a trap for the busiest one.

### Live incident timeline

| Time | Event |
|---|---|
| 21:38:00 | The league posts `9031144` to 40M followers. |
| 21:41:00 | 180,000 viewers on the clip. Comments at 900/s. Physical partition 3 at 61% of its RU. |
| 21:44:20 | Partition key range 3 reaches 100% RU use. It stays there for the next 40 minutes. |
| 21:47:00 | Alert: `comments 429 rate > 5% for 5m`. 429s are at 31%. PagerDuty (the alert tool) calls Suresh. |
| 21:49:30 | `comments-svc` p99 rises from 45 ms to 1.9 s. |
| 21:52:00 | 640,000 viewers on the clip. 2,400 comment posts/s are tried on it. **74% get 429**. The SDK makes 2.1 tries per request on average. |
| 21:55:00 | Other videos are hit too: their creators cannot post comments. Varun, 2.4M subscribers, posts: "Taste first, talk later, but I can't even talk!" |
| 21:56:30 | The big screen at the league event shows the comment count stuck at 41,280. |
| 21:58:00 | Suresh opens the chat channel `#inc-comments-429` from the wedding hall. His laptop is next to the payasam counter. |
| 22:03:00 | **The CEO steps in.** Rajesh: "Comments are the community. The commissioner is watching the number live on stage. Fix the number." |
| 22:05:00 | Meera raises the `comments` container from 60,000 to 200,000 RU/s. |
| 22:11:00 | No change on the hot key. 429s are still 73%. The database cost rate is up 3.3× (illustrative). |
| 22:14:00 | The cause is proved with an on/off test (Step 4). |
| 22:16:00 | Phase A starts: slow mode on `9031144` (limit how often a user can post). |
| 22:18:00 | Comment pages are cached for 2 s, with request coalescing. |
| 22:20:00 | Comment likes move to the counter system from chapter 3. |
| 22:24:00 | SDK retries on 429 are cut to one, with jitter (a random delay). 429s on the hot clip: 2.1%. Other videos: 0%. |
| 22:31:00 | The first comment in 40 minutes appears on Varun's recipe video. It says "first". |
| 22:50:00 | All green. The container is set back to 60,000 RU/s. |

**Customer impact:**

- Comment posts failed for 37 minutes (21:47 to 22:24).
- About 3.9M posts were tried and 2.8M failed.
- About 41,000 other videos had errors.
- Video playback was not affected, because video never used this database.

### The war room

```plaintext
#inc-comments-429 (created 21:58)

[PagerDuty] TRIGGERED  P2  comments-svc
  alert:    comments 429 rate > 5% for 5m
  value:    31.4% (21:47)  →  73.9% (21:52)
  service:  comments-svc / cosmos:comments
  runbook:  https://runbooks.chitra.internal/comments/429   (last edited: never)
  assigned: suresh (on call)

suresh            21:58  I am the incident lead. I'm at a wedding, so please type
                         in full sentences. Neha, what does the Cosmos
                         dashboard say?
neha              21:59  RU use for the container: 14%. That's the 1-hour tile.
                         429 rate is 74%. Both numbers can't be true.
suresh            21:59  They can. An average hides one busy spot. Is there a view
                         per partition?
rajesh            22:03  Comments are the community. The commissioner is watching the
                         number live on stage. Fix the number.
rajesh            22:03  Also Amma (my mother) typed "super raid!!" four times and nothing
                         happened. Is it buffering? Then it's broken.
suresh            22:03  Note: Amma's four retries are part of our load.
meera             22:05  I'm raising comments to 200k RU/s. More capacity can't hurt.
arjun             22:06  It can hurt the bill. After you do it, let's watch range 3.
neha              22:07  Portal: Normalized RU Consumption by PartitionKeyRangeId.
                         Range 3 = 100% since 21:44. Ranges 0,1,2,4,5 = 9-12%.
divya             22:08  The plan says the commissioner speaks again at 22:30.
                         By then I need a working counter, or a sentence to say.
suresh            22:11  Six minutes after the increase: range 3 still 100%,
                         429s 73%. The extra capacity went everywhere except
                         where we need it.
arjun             22:12  Because one partition key lives on one partition. Money
                         can't get you past a per-key limit. It is like one TV
                         transmitter carrying every channel.
neha              22:13  Logs by partition key: 9031144 alone is asking for
                         38,900 RU/s. The next biggest key: 2,140.
suresh            22:14  Time to prove it. Turn writes off for 9031144 for 30 seconds.
suresh            22:15  429s on other videos: 0%. Writes on again: 31% in 4 seconds.
                         Proved. One clip is using up partition 3, and everyone on
                         that partition suffers.
meera             22:16  Slow mode on 9031144, 1 comment per user per 30s. Cache the
                         comments page. Move likes to the counter path. Then retries.
suresh            22:16  Do it. Lower the RU again when we're green, or the finance
                         team will open their own incident on Monday.
```

## 4 · Live debugging

The team looks past the average numbers and tests one theory at a time.

### Step 1 · Container metrics against partition metrics

Suresh's rule is "graphs first, opinions later". The first graph was the one everyone was already looking at. It was misleading because it showed an average.

```plaintext
Azure Cosmos DB · account chitra-prod · container comments · 21:58
  Provisioned throughput            60,000 RU/s
  Normalized RU consumption (1h)    14%           <- the dashboard tile
  Normalized RU consumption (1m)    25%
  HTTP 429 (1m)                     74.1% of writes to the container
  Physical partitions               6
```

Only 25% is used, but 74% of writes fail. This means the load is uneven. It does not mean the database is too small. If it were too small, every partition would be near 100% and every video would get 429s.

### Step 2 · Normalised RU consumption per partition key range

"Normalised RU consumption" means how full each partition is, as a percentage.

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

Range 3 has been at 100% for 14 minutes. The other five are at 9–12%. So five-sixths of the capacity is unused, while one sixth is overloaded. At 22:05, Meera did the obvious thing and raised the container to 200,000 RU/s.

> **Wait, why this?** *"Why not just buy more RU/s? We're a 14-million-user company. Throughput is a slider."* — Neha, at 22:05
>
> **Reasoning and trade-offs** (Arjun):
> - **Where the RU/s go.** The bought capacity is shared equally between physical partitions. Raising it gives each partition more (up to 10,000 RU/s) or adds partitions. Either way, one key value lives in one physical partition. So one key's limit stays at about 10,000 RU/s. The clip wanted 40,200.
> - **Latency.** (delay) More capacity does nothing for the hot key's 429s. Its writers still wait for `retry-after`, then fail.
> - **Cost.** More RU/s costs more money, in a straight line. Going from 60,000 to 200,000 RU/s makes that container cost 3.3 times more (illustrative). The hot key gets nothing. If you forget to lower it again, a 40-minute incident becomes a month of extra cost.
> - **Failure modes.** Scaling up can change how partitions are laid out. The cloud service decides the details. Before scaling down again, check how capacity will be shared. More partitions at the old RU/s means less for each one. Check the current docs.
> - **When the alternative wins:** buying more RU/s is exactly right when load is spread over many keys and every partition is near 100%. Chitra's Monday morning peak is like that: a million videos, each with a little traffic. Tonight is not.

### Step 3 · Which key? Per-key diagnostics

Cosmos DB can write logs that show the cost for each partition key. Check what your account offers. Chitra had turned these logs on in chapter 3 and never looked at them.

```plaintext
Top partition keys by RU/s attempted · container comments · 22:08-22:13
partitionKey    rangeId   RU/s attempted   requests/s   429 share
9031144         3         38,900           5,410        75.2%
88213           3          2,140             410         31.0%
7710219         1          1,280             190          0.0%
(other keys on range 3: about 41,000 distinct values with traffic in the window)
```

The second row is Varun's Onam Sadya video from Chapter 2. It is still popular and lives on range 3. So it suffers too, like 41,000 others. Even reading one single comment on `9031144` returns 429. The partition has no capacity left, so even the cheapest operation must wait.

### Step 4 · Proof by toggle

When you have a strong theory, test it in a cheap way that you can undo. Here the test is a flag (an on/off switch) that stops comments on one video for 30 seconds.

```plaintext
22:14:00  flag comments.write.block[9031144] = true
22:14:04  range 3 normalised RU      100% -> 22%
22:14:04  bystander 429 rate          31% -> 0.0%
22:14:30  flag comments.write.block[9031144] = false
22:14:34  range 3 normalised RU       22% -> 100%
22:14:34  bystander 429 rate         0.0% -> 31%
```

Switching one key off and on explains every error on the other videos. This is proof, not just two things happening together.

### Step 5 · What the retries were doing

The data from the SDK in `comments-svc` shows why the service became slow as well as failing:

```plaintext
comments-svc · cosmos client telemetry · 21:50-22:10
  requests to cosmos (hot key)       2,400/s posts + 1,200/s like patches + 1,800/s page reads
  attempts per request (avg)         2.1      (1 original + 1.1 retries)
  retry-after hints                  100-900 ms (median 480 ms)
  time in comments-svc, hot key      p50 560 ms   p99 1.9 s
  busy worker slots                  2,530 of 2,560 (40 pods x 64)
```

Use Little's law (busy slots = requests per second × seconds each one takes). Hot-key requests arrive at 5,400 a second. Each spends about 0.56 s in the service, mostly just waiting for `retry-after`.

That is about 3,000 requests in progress, but there are only 2,560 slots. So requests for *healthy* partitions had to wait in a queue too. Retries did not give partition 3 more work. They made `comments-svc` keep its slots busy for longer.

### Red herring: the new ranking model

A red herring is a clue that looks important but is not the cause. At 21:30, eight minutes before the clip, the recommendations team released a new ranking model. The timing looked suspicious.

```plaintext
reco-svc · p99 latency
  21:00-21:30   80 ms
  21:30-22:00   95 ms       (new model, still inside the 150 ms target)
  22:00         went back to the old model
  22:00-22:10   81 ms
comments 429 rate, same window:  31% -> 74% -> 73%  (no change at 22:00)
```

It was slower, but still within the limit. Going back changed nothing, and the ranker never touches comments. **Ruled out.** It was released again on Monday.

### Red herring: Kafka consumer lag on view-events

Suresh's lag graph was red too:

```plaintext
$ kafka-consumer-groups --bootstrap-server kafka:9092 \
    --describe --group analytics-sink
GROUP          TOPIC        PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG
analytics-sink view-events  17         88,412,903      90,512,771      2,099,868
analytics-sink view-events  (95 others)                                0-1,200
```

This looks bad, but nothing in the comments path reads Kafka. All the lag is on partition 17. That is because `view-events` uses `videoId` as its key.

The clip's 640,000 viewers send about 21,300 signals a second to one partition. Its reader can only handle about 19,000. It is the same kind of problem in a different system.

**Ruled out** as the cause of the 429s. A ticket was opened to fix it in Phase B.

### The root cause

One video's comments needed four times more than one partition key can ever get. The key design was wrong. The database was not too small.

Other videos suffered in two ways:

- They shared physical partition 3 with the hot key.
- They shared `comments-svc` slots with requests that were just waiting on `retry-after`.

**Attribution of the hot key's RU/s demand at 21:52** (what it would cost to serve each request once):

| Source | RU/s | Share |
|---|---|---|
| New comments: 2,400/s × 9.5 RU | 22,800 | 57% |
| Like updates: 1,200/s × 10 RU | 12,000 | 30% |
| Page reads with no cache: 1,800/s × 3 RU | 5,400 | 13% |
| **Total** | **40,200** | **100%** |

At best, 10,000 ÷ 40,200 = 24.9% could be served. So about 75% was always going to be rejected. The observed figure was 74%. Also, 30% of the cost was likes, which are only counters. Chapter 3 had already taught the team how to handle counters.

## 5 · The two-phase fix

Phase A helps other videos and the night's event. Phase B redesigns the key with no downtime.

> [!IMPORTANT]
> An average can hide one full partition. Watch each partition, not only the total.

### Phase A · Stop the bleeding

The commissioner was going back on stage at 22:30. Phase A means: get other videos working and the counter moving, without redesigning anything.

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 22:16 | Slow mode on `9031144`: one comment per user per 30 s, checked in Redis | Real fans must wait between comments. The commissioner notices. |
| 22:18 | Comment pages cached for 2 s in Redis, with request coalescing | New comments can appear up to 2 s late. People see their own comment only because the app adds it on the screen itself. |
| 22:20 | Comment likes moved to the counter system from chapter 3, saved every 5 s | Like counts are up to 5 s late. For a week the number lives in two places. |
| 22:24 | SDK retries on 429 cut to one, with full jitter and a 1 s maximum wait | Users see more failures, but far fewer slots are stuck waiting. |
| 22:30 | Divya gives the commissioner one sentence: "Slow mode is on so every fan gets a turn." The hall claps. | A product decision made in an incident chat. In Phase B it becomes a real feature with an owner. |
| 22:50 | Container capacity set back to 60,000 RU/s | None. But remember to check the partition layout after any scale-up (see the edge cases). |

The quick fix needed very little code. That is the point of Phase A:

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


The retry change was one config line in Chitra's client code: one retry, obey `retry-after`, full jitter, 1 s maximum. By 22:24:

- Slow mode had cut posts on `9031144` from 2,400/s to about 520/s.
- Likes were in Redis.
- Page reads were one database query per 2 s.

The partition's need fell from 40,200 RU/s to about 4,900. 429s on the hot clip were 2.1%, and 0% on other videos.

### Phase B · The permanent fix

This took ten weeks. Meera wrote one title on the whiteboard: "Partition for the hottest key".

**Design goals:**

1. No video can ever need more than one partition can give, however popular it becomes.
2. A normal video's comments are still read from one partition.
3. A busy video is found within about a minute. Until then, slow mode is a safety net with an owner.
4. Counters never write to the items they count.
5. Moving to the new key has zero downtime, and every step can be undone.
6. Every kind of data has a written rule about how fresh it must be.

**1. A new container with a hierarchical partition key.** "Hierarchical" means the key has several levels. You cannot change a partition key value in place, or a container's key setup. So the fix is a new container, `comments_v2`, with three levels:

- `/videoId`
- `/hourBucket` (the hour, for example `2027-09-18T16`)
- `/shard` (0 to 15)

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

This shows only the shape. Check the current docs.

- Each full key value, such as `9031144 / 2027-09-18T16 / 7`, is its own logical partition.
- Each one has its own limit of 10,000 RU/s and 20 GB.
- Different logical partitions can live on different physical partitions.
- A query that names only the first level goes to the partitions that hold that video (check the current docs for details).

The container gets 120,000 RU/s and 12 physical partitions in this scenario.

**2. Adaptive write sharding.** "Adaptive" means it changes with the load. Only busy videos spread their writes over shards.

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

A job in `feature-pipeline` reads the event stream. It marks a video as hot for the current hour when its comments are over 300 a second for a full minute. The marks go into a `hot_buckets` table and are deleted after 6 hours (TTL, time to live).

```sql
-- feature-pipeline: flag hot buckets (streaming SQL, shape only)
INSERT INTO hot_buckets (video_id, hour_bucket, flagged_at)
SELECT video_id, hour_bucket, window_end
FROM TABLE(TUMBLE(TABLE engagement_events, DESCRIPTOR(event_time), INTERVAL '1' MINUTE))
WHERE event_type = 'comment_posted'
GROUP BY video_id, hour_bucket, window_start, window_end
HAVING COUNT(*) > 300 * 60;          -- more than 300 writes a second for the whole minute
```

The mark is for one hour, not for the whole video. Neha found the reason in review. If a video becomes quiet in the middle of an hour, the comments already in shards 1 to 15 must still be found. The reader asks "was this hour hot?" and gets an exact answer.

> **Wait, why this?** *"Why shard only hot videos? Sixteen shards for everyone would be simpler: one code path, no detector, no flags."* — Arjun, in design review
>
> **Reasoning and trade-offs** (Meera):
> - **Read cost.** If every video is split, every "latest comments" read becomes 16 queries, for every video, forever. 99.9% of videos get only a few comments an hour. For them this costs 16 times the queries and gives nothing.
> - **Latency.** A query to 16 places is as slow as the slowest one. For a quiet video you wait for 15 empty partitions to say "nothing here".
> - **Consistency.** With shards everywhere, every read must merge and sort. With adaptive shards, the normal case is already in order.
> - **Operational complexity.** Adaptive needs a detector, a `hot_buckets` table, and has a one-minute blind spot. That is real extra work, and the edge cases below show where it hurts.
> - **Failure modes.** If the detector stops, hot videos are not split, and slow mode is the only protection. So the detector has its own alert for old data.
> - **When the alternative wins:** splitting everything is better when most keys are busy, or when you cannot accept a delay to detect them. Live chat rooms during a final are like that: every room that exists is busy. That design comes in Chapter 5.

**3. The read path.**

- For a normal video, "latest 20" is one query on shard 0 of the current hour. If needed, it goes back one hour at a time until it has 20 comments.
- For a hot hour, it queries all 16 shards at the same time, with an 80 ms time limit. It takes the newest 20 from each (by `ts`, the time) and merges them. It skips a slow shard instead of failing the page.


Each `comments-svc` pod (one running copy of the service) keeps pages in memory for 2 s.

- While one request fetches a fresh page, others get the old one (`stale-while-revalidate`, from the web standard RFC 5861).
- Waiting requests are combined, so one pod reads the database at most once per video per 2 s.

Discord added the same kind of combining in front of its message database. The Redis page cache from Phase A is removed. A cache inside the pod needs no network call and has no hot key of its own. `comments-svc` grows from 40 to 60 pods.

**4. Likes become counter deltas.** A delta is a change, such as "+1". A like is sent as a message to `engagement-events`.

The counter service from Chapter 3 adds up the changes and updates a separate `comment_stats` item every 5 s. So 1,200 likes a second, on about 400 different comments, become about 80 updates a second.

**5. The migration, with no downtime.** Migration means moving the data. Stripe's method has four steps:

1. Write to both old and new, and copy the old data (backfill).
2. Move reads to the new one.
3. Move writes to the new one.
4. Remove the old one.

Chitra follows it. It copies history using the old container's change feed (a list of all changes). Using the change feed as a relay is explained in [the outbox track](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay).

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

The copy job writes each old comment into the hour it was posted, on shard 0, with its own `id`. So running the copy twice changes nothing. "Shadow reads" compare 1% of real reads from both containers, without showing users the new result.

**6. The event backbone.** Kafka is no longer only the pipe to analytics. It is now the main road for events. There are three topics (named event streams), with 96 partitions each. Each key is chosen for the busiest case, not the average one:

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

Kafka keeps events with the same key in one partition, and they are read in the order written. So choosing the key is a design decision.

- `view-events` is only added up later and needs no order per video. So its key is the session (one visit).
- `engagement-events` keeps `videoId`, because moderation (checking for bad content) needs the order per video.
- Hot videos give up strict order to spread the load. They add a salt (an extra random number) to the key, giving 16 ordered smaller streams instead of one.

**7. Recommendations in two stages.** YouTube's published design uses a "classic two-stage" shape. One model picks candidates (possible videos). A second model sorts them. Chitra's version:

| Stage | What it does | Budget (p99) |
|---|---|---|
| Candidate generation (`reco-candidates`) | Finds about 500 candidates from subscriptions, what similar viewers watched, local trends and the creator's new uploads | 40 ms |
| Feature fetch | Reads facts about the user and video from a fast Redis store. `feature-pipeline` fills it from Kafka, at most 60 s late | 30 ms |
| Ranking (`reco-ranker`) | Gives a score to 500 candidates and keeps the best 40 | 60 ms |
| Re-rank and assemble | Mix rules (no more than 3 per creator), filters, builds the JSON | 20 ms |
| **Total** | | **150 ms** |

> **Why Redis for the features, and not Cosmos DB?** Chitra has Cosmos DB already, so the question is fair. The features are only a copy: `feature-pipeline` fills them again from Kafka. Cosmos DB could read them in 30 ms too, but it saves each write with several copies first. Redis copies later and can lose the last seconds. Here that hurts nobody. **I'd change when** the store holds the only original. [Duel in detail](#why-redis/h-redis-or-cosmos-db)

**8. The live-chat foundation.** Divya's promise needs chat.

- `chat-gw` is a Java service built on Netty (a network library). It holds WebSockets (always-open connections) on `chat.chitra.app`.
- Messages travel over `chat-bus`. This is a Redis Cluster using sharded Pub/Sub (`SPUBLISH`, `SSUBSCRIBE`), which keeps each channel's traffic inside one shard.
- A chat room is the channel `room:{streamId}`.
- Pub/Sub is at-most-once: a message can be lost. So the chat database is the true record. A client that reconnects reads the missed messages from it.

The first use is creator live streams with up to 40,000 viewers.

**9. Consistency, written down.** Consistency means how fresh and correct the data must be.

| Data | Rule | Why |
|---|---|---|
| Comment list for viewers | Eventual: up to 2 s old | Nobody can read 2,400 comments a second |
| Your own new comment | Read-your-writes (you see your own change): shown on your screen at once. The API skips the cache for your comments from the last 60 s | People report it as a bug when their comment disappears |
| Deletion or takedown | Correct at once in the database, and the cached page is removed immediately | Safety and legal requests cannot wait |
| Like counts | Eventual: up to 5 s | Likes are added up in groups (Chapter 3) |
| Slow-mode window | Atomic (all in one step): one Redis key per user per video | A user must not get through twice |
| Watch history | Eventual, in order for each user because of the key | "Continue watching" must not jump backwards |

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

**Rehearsal results (week 10):** the team tested one fake video for an hour. Each second it had 6,000 comment writes, 3,000 likes and 5,000 page reads.

- 429 rate: 0.04%.
- Write p99: 38 ms. Page p99: 22 ms.
- Busiest shard: 3,600 RU/s out of 10,000.
- No change in delay for other videos.
- `view-events` lag: under 900 messages.

## 6 · Wait, why this? Rapid-fire questions

These questions cover hour buckets, Kafka and recommendations.

### Q1. Why an hour bucket, and not a minute or a day?

*Asked by Suresh, who has to explain the dashboard to whoever is on call next.*

**Reasoning and trade-offs:** The time bucket limits how big each logical partition gets. It also means "latest comments" reads a small, known set of partitions.

At the test rate of 6,000 comments a second:

- One hour holds 6,000 × 3,600 × 1 KB = 21.6 GB. Over 16 shards that is about 1.35 GB each, far under the 20 GB limit.
- One day would hold 518 GB, or 32 GB per shard. That is over the limit.
- A minute bucket keeps partitions tiny. But scrolling back on a quiet video means checking hundreds of empty minutes.

The hour is the smallest bucket where a normal video's "latest 20" takes one or two queries. It is also the largest that keeps a very busy hour safe.

The cost: scrolling far back on a quiet video goes hour by hour. So Chitra stops after 48 buckets and then uses one query for the whole video.

**When the alternative wins:** a day bucket is better for low-traffic content, such as rarely watched tutorials, because fewer buckets mean fewer queries. A minute bucket is better for chat history, where every minute is busy and nobody scrolls far.

### Q2. Why Kafka, and not the queue we already have?

*Asked by Meera, who signs off on every new system the team has to run at 3 a.m.*

**Reasoning and trade-offs:** `transcode-jobs` (jobs that convert video formats) is a work queue. One message goes to one worker and is deleted when done.

`engagement-events` has four readers: comment stats, features, moderation and notifications. Each reads at its own speed. Sometimes one needs to go back in time, to rebuild data or check old content with a new model.

Kafka keeps 7 days of events. It remembers each reader group's own position (offset), and keeps order per key. A queue can only do this by copying every message into several queues.

The costs are real:

- You must design keys and partitions (partition 17 was the lesson).
- You must watch the lag.
- Keeping old events costs storage.
- If your handler is too slow, Kafka removes the reader from its group (the default `max.poll.interval.ms` is 5 minutes).
- There is no built-in way to "set aside this one message". You build retry and dead-letter topics (a place for failed messages) yourself.

**When the alternative wins:** a queue is better for one reader doing one job, where jobs take different times and are retried separately, like transcoding. In a Kafka partition, a 20-minute task would block everything behind it. In a queue it holds only its own job.

### Q3. Why two stages in recommendations? Why not rank everything?

*Asked by Neha, in the reco team's design review. Notebook page 133.*

**Reasoning and trade-offs:** Chitra has about 5 million public videos. Say one score takes 10 microseconds, which is optimistic. Scoring all of them takes 50 s for each home page. The limit is 150 ms.

So the work is split by cost:

- Cheap sources, prepared in advance, find about 500 likely videos in 40 ms.
- The ranker spends its effort only on those 500, in 60 ms.

The trade-off: if no source finds a good video, it is never ranked. So each source needs its own measure ("what share of watched videos were in the candidate set?"). Having several different sources matters more than one very clever one.

There are also two models to version. The store of facts must stay fresh, so you now depend on it.

**When the alternative wins:** one stage is better for a small catalogue of a few thousand items, such as a cooking-only app. You can score everything in time, and one model is easier to debug.

### Q4. Why can't comments be instant?

*Asked by Rajesh, who still has the commissioner's frozen number on his mind.*

**Reasoning and trade-offs:** They are instant for the most important person, the writer. The app shows the comment at once, and the API skips the cache for your own recent comments.

For everyone else, a 2 s cache turns 1,800 page reads a second into one read per pod per 2 s. That is 30 a second across 60 pods. Nobody can notice. At 2,400 comments a second, the "latest 20" changes completely every 8 ms. A person needs about two seconds to read one comment.

Truly instant delivery means pushing every comment to every open screen. That is a separate system with its own connections and flow control.

The 2 s rule has costs. When content is taken down, the cache must be cleared on purpose. A creator chatting in a quiet thread may notice a small delay.

**When the alternative wins:** instant is right for live chat, where messages are the product and people reply to each other in real time. That is a different system with different limits, and Chitra has just started building it.

## 7 · The cliffhanger

Weeks later the data move is done. A new question is waiting.

**Eleven weeks later. Sunday, 12:30. The HSR Layout office.**

The comments migration finished on Thursday. Page 141 of Neha's notebook says: *"Why did we need a 40-minute outage to learn the third test?"* Under it, Arjun wrote: *"Ask me about the cyclone."*

Varun is live from his mother's kitchen in Udupi, cooking sambar for 41,200 people. It is Chitra's biggest creator live stream so far, on the new `chat-gw`. Suresh is on call. He opens the gateway graphs:

```plaintext
chat-gw · Varun's live "Udupi Sambar" stream · Sunday 12:30
  sockets          41,200      msgs in  310/s   fan-out out  12.8M/s
  GC (G1)          p99 pause 210 ms   heap 31 GB / 48 GB
  reconnects/min   1,900  (deploy at 12:20)
```

- 41,200 connections, on a system tested for 40,000.
- A 210 ms pause at p99 for garbage collection (Java cleaning memory), with memory two-thirds full.
- 1,900 reconnects a minute, ten minutes after a release.

Nothing is red. He still opens a ticket: *"chat-gw: GC pauses and reconnect rate, investigate before anything bigger."*

On Monday morning there is a meeting for everyone. Divya walks to the front with her printed plan, as she always does.

"We have the rights," she says. "The Rashtriya Kabaddi League final. March. Live, every minute, on Chitra." She waits for the cheering to stop. "The league expects twenty-five million concurrent viewers." (people watching at the same time)

Silence. Rajesh is very happy. Meera is doing sums on the back of her hand. Neha writes *"25,000,000"* on a new page and draws a box around it.

Arjun says it quietly, but everyone hears it:

"In broadcast, there is no retry."

**→ Next: [Chapter 5 · Twenty-five million and one pause](#sc-s2-c5)**

## The maths, step by step

This section works out the busy key, the retries and other numbers.

**1. Traffic.**

- Video pieces: 1.1M ÷ 4 s = **275,000/s**.
- Plus 26,000 playlist files and images = **301,000 edge RPS**.
- Signals: 1.1M ÷ 30 s = 36,667, about 36,700.
- App: 36,700 + 5,800 + 3,400 + 2,900 + 1,200 = **50,000 RPS**.
- Total: **351,000 RPS**.

**2. Read/write.**

- App writes: 36,700 + 2,900 + 1,200 = 40,800 = 82% of 50,000.
- App reads: 9,200 = 18%.
- All reads: (301,000 + 9,200) ÷ 351,000 = **88.4%**.

**3. Bandwidth.**

- 1.1M × 2.4 Mbit/s = **2.64 Tbit/s**.
- One video piece: 2.4 Mbit/s × 4 s = 9.6 Mbit = **1.2 MB**.

**4. The hot key.**

- 2,400 × 9.5 = 22,800.
- 1,200 × 10 = 12,000.
- 1,800 × 3 = 5,400.
- Total: **40,200 RU/s**, against a limit of 10,000.
- At best 10,000 ÷ 40,200 = **24.9%** is served. About 75% is rejected (observed 74%).

**5. The container.**

- 60,000 ÷ 6 = **10,000 RU/s per physical partition**.
- 240 GB ÷ 6 = 40 GB each, under 50 GB.
- At 22:00: 10,000 + 5 × 1,050 = 15,250 RU/s used = **25%** of 60,000.
- The one-hour tile showed 14% because 46 of its 60 minutes were before the spike.

**6. The raise.**

- 200,000 ÷ 60,000 = **3.33×**.
- At $35K a month for the container (illustrative), that is about $48 an hour. It rises to $160 an hour (730 hours a month, illustrative).
- For 45 minutes: (160 − 48) × 0.75 ≈ **$84 (illustrative)**.
- If forgotten for a month: about $82K (illustrative).

**7. Little's law in comments-svc.**

- 5,400 hot-key requests a second × 0.56 s ≈ **3,020 in progress**.
- There are only 40 × 64 = **2,560** slots.

**8. Impact.**

- 3.9M tries ÷ 2,220 s ≈ 1,760 a second.
- 2.8M ÷ 3.9M = **72%** failed.

**9. Kafka partition 17.**

- 640,000 ÷ 30 = 21,333 a second in.
- 19,000 a second out.
- So lag grows by 2,333 a second.
- 2,100,000 ÷ 2,333 ≈ 900 s = **15 minutes** of waiting work.

**10. Phase A.**

- About 520 posts a second × 9.5 = 4,940 RU/s, plus 1.5 RU/s of reads.
- Total **about 4,900 RU/s**, under the limit.

**11. Phase B.**

- Writes: 6,000 × 9.5 = 57,000. 57,000 ÷ 16 = **3,563 RU/s per shard**.
- Likes: 400 comments ÷ 5 s = 80 updates × 10 RU = **800 RU/s** (was 12,000).
- Reads: 60 pods ÷ 2 s = 30 page builds. 30 × 16 shards × 3 RU = **1,440 RU/s** (was 5,400).
- Buckets: 6,000 × 3,600 × 1 KB = **21.6 GB an hour**, or 1.35 GB per shard.
- A day would be 518 GB, or 32 GB per shard.

**12. Recommendations.**

- 40 + 30 + 60 + 20 = **150 ms**.
- Scoring everything: 5,000,000 × 10 µs = **50 s**.

**13. Cliffhanger.**

- 310 messages a second × 41,200 connections = **12.8M deliveries a second**.

**14. The bill (illustrative).**

- $780K + $520K + $240K + $210K + $150K = **$1.9M (illustrative)**.

## In plain English

The same idea is told with six ticket counters at a railway station.

Think of a railway station with six ticket counters. Passengers choose a counter by the first letter of their surname. On a normal day every counter gets a fair share.

Then a sports team arrives with all its fans. Most are named Shetty or Sharma. All of them must go to the "S" counter. The queue reaches the road, while five clerks have nothing to do. Hiring more clerks does not help, because the rule still sends every "S" to one window.

The fix is to open windows "S1" to "S16" for busy letters, and print the window number on the ticket.

Where this example stops working: a station manager can see the crowd. A database only knows the key on each item. That is why the shard number must be written into the key when the item is saved. It is also why readers must know which hours were split.

## Edge cases and exceptions

These cases show what the new key design still needs to watch.

- **The first minute is blind.** Finding a hot video needs a full minute above 300 writes a second. A clip that goes from zero to 2,400 a second in 20 seconds will hit shard 0 hard until it is marked. Two things cover this gap. Slow mode starts when a video's 429 alarm fires. Planned events are marked hot in advance (league uploads are marked before they are published).
- **Scaling throughput can change the layout.** After a scale-up, there may be more physical partitions. Scaling down again then gives each one less capacity. Check in the current docs how your database shares capacity before and after.
- **Order across shards is only approximate.** Merging by `ts` trusts the clocks. Two comments a few milliseconds apart can swap places. That is fine for comments, not for auction bids.
- **Many readers is a different problem.** Shards fix too many writes on one key. Two million readers and no writers need caching and combining requests, not shards.
- **The salt breaks per-video order in Kafka.** A reader that needs one order for a hot video must sort by time again.
- **Deletes during migration.** A comment deleted after it was copied must be deleted in the new container too. Check how your change feed reports deletes. Chitra marked comments as deleted (soft delete) while writing to both, so the change was copied over.
- **Slow mode is a product feature, not a fix.** It protects the database by limiting people. Give it an owner and show users a clear message.

## How to use this in an interview

Use this section to practise choosing a partition key in an interview.

This is the "hot partition" question in another form. It can be about comments, likes, chat or leaderboards: anything keyed by one popular thing. Estimate the *busiest* key, not the average one.

**Things to say:**

1. "Before I choose a partition key, I check storage per key, reads from one partition, and writes per second per key. The third one fails when something goes viral."
2. "Every partitioned database has a limit per key. It is about 10,000 RU/s per logical partition in Cosmos DB, and 1,000 write units a second per partition in DynamoDB. My busiest key must fit under it."
3. "I split only hot keys, using a detector and a flag per time bucket. So normal reads still use one partition."
4. "Counters are not stored on the item. Likes are changes that are added up and then saved."
5. "I set freshness rules per data type: comments can be 2 s old, your own comment shows at once, takedowns apply at once."

| Red flag | Strong answer |
|---|---|
| "I'll partition by `videoId` because queries are by video." | "My busiest video does 2,400 writes a second at 9.5 RU. That is 22,800 RU/s against a limit of 10,000. I'll add hour and shard levels for hot videos." |
| "If it throttles, we'll increase throughput." | "Capacity is shared between partitions, and one key lives in only one. More RU/s helps spread load, not one hot key." |
| "Kafka keyed by `videoId` so events stay in order." | "Watching signals are only added up, so I key them by session. Where I need order, I salt hot keys and sort again." |

**Bar-raiser follow-up:** (a harder question) *"Your detector needs a minute. A league clip goes from zero to 3,000 comments a second in 15 seconds. What happens in that first minute, and how do you design it away?"*

**Answer:** In that minute, shard 0 gets 3,000 × 9.5 = 28,500 RU/s against a limit of 10,000. So about two thirds are rejected. Three layers fix this.

- **Predict:** planned uploads and trusted partner uploads are marked hot before they are published. The league's channel is always treated as hot.
- **Absorb:** the API replies 202 (accepted, will do later). The app shows the comment on screen. A buffer per video collects comments and saves them in groups until the hot mark arrives.
- **Protect:** slow mode starts by itself for a video when 429s pass 2% for 10 s.

Drop likes first, then page freshness, and posting last.

## Mini-challenges

Try these problems to practise the sums on hot keys.

> **Mini-challenge:** A cooking clip goes viral and settles at 3,000 comment writes a second, each costing 9.5 RU. It is marked hot, so writes spread evenly across 16 shards in its hour bucket. How many RU/s does each shard need, and how much room is left below the 10,000 RU/s limit per key? Would 8 shards have been enough?

<details><summary>Answer</summary>

Total need: 3,000 × 9.5 = 28,500 RU/s.

With 16 shards: 28,500 ÷ 16 = **1,781 RU/s per shard**. That is about 18% of the 10,000 limit, so each has about 8,200 RU/s spare.

With 8 shards: 28,500 ÷ 8 = 3,563 RU/s, still only 36%. So 8 would have been enough for this clip.

Chitra uses 16 because the next clip may be busier. In theory, 16 shards raise one video's limit to 160,000 RU/s. In practice this container has 120,000 RU/s, about 12,600 writes a second.

More shards make reads cost more: a hot hour needs 16 queries instead of 8. That is why only hot hours are split.

</details>

> **Mini-challenge:** The super raid clip gets 1,800 comment-page reads a second, spread evenly over 60 `comments-svc` pods. Each pod keeps the latest page in memory for 2 s. It also combines requests that miss at the same time. So only one request per pod per video goes to the database at a time. How many page builds per second reach the database? If the hour is hot (16 shards at 3 RU each), what is the RU/s?

<details><summary>Answer</summary>

Each pod builds the page at most once per 2 s. All other requests are answered from memory. Requests that miss at the same time wait for the one already running.

So the database gets 60 ÷ 2 = **30 page builds a second**, down from 1,800.

For a hot hour, each build queries 16 shards at 3 RU = 48 RU. So 30 × 48 = **1,440 RU/s**. Without the cache it was 1,800 × 3 = 5,400 RU/s.

The cache cuts requests 60 times. Splitting into shards multiplies each by 16. A video that is not hot costs only 30 × 3 = 90 RU/s. A shared Redis cache would cut builds to one per 2 s. The price is an extra network call and a hot key of its own.

</details>

> **Mini-challenge:** Meera's container has 60,000 RU/s over 6 physical partitions. One video's comments need 15,000 RU/s. She wants to raise the container to 120,000 RU/s. What is the most that one partition key can use before and after the raise, and what share of the video's need is served in each case?

<details><summary>Answer</summary>

Before: 60,000 ÷ 6 = 10,000 RU/s per physical partition. One key value lives on one physical partition, so the key gets at most **10,000 RU/s**. 10,000 ÷ 15,000 = 67% served and 33% rejected. Its neighbours also get nothing.

After raising to 120,000 RU/s: partitions get more capacity, up to their 10,000 maximum, or more partitions are added. Either way the key still lives on one. So its limit is still **10,000 RU/s**, and 67% is still the best result.

The raise doubles the cost rate (illustrative) and only helps other keys. The real fix is to split the key. Two shards need 7,500 RU/s each, and then 100% is served.

</details>

## Check your understanding

1. **What are the three partition-key tests, and which one did Chitra skip?**

<details><summary>Answer</summary>

- Storage per key: no single value grows past the logical partition's limit (20 GB in Cosmos DB).
- Single-partition reads: the common queries name one key.
- Write throughput per key: no single value needs more than its partition can give (about 10,000 RU/s).

Chitra checked the first two for `/videoId` and skipped the third, because the average video got three comments an hour.

</details>

2. **Why did the dashboard show 14% RU consumption while 74% of writes failed?**

<details><summary>Answer</summary>

The tile showed a one-hour average for the whole container. One physical partition out of six was at 100% for the last 14 minutes. The other five were near 10%. Averaging over partitions and over time hid the busy spot. A view per partition, per minute, showed it at once. Averages hide hot spots.

</details>

3. **What happens if the hot-video detector takes three minutes instead of one?**

<details><summary>Answer</summary>

For three minutes, all of a viral clip's writes go to shard 0 of its hour. Above about 1,050 comments a second (10,000 ÷ 9.5), writes start to be rejected. Other videos on the same physical partition suffer too.

Marking planned uploads in advance, and automatic slow mode per video on a 429 alarm, limit the damage. A slow detector turns a design fix back into an incident.

</details>

4. **What happens if you key `engagement-events` by `sessionId` instead of `videoId`?**

<details><summary>Answer</summary>

Load spreads evenly over all 96 partitions, so there is no hot partition. But events for one video end up in many partitions. So no reader sees them in order for that video.

Counting likes does not care. Moderation replays need "what happened to this video, in order", so they would have to sort by time again. Choose the key based on what the readers need.

</details>

5. **Comment likes: patch a `likeCount` on the comment item, or aggregate deltas? Which would you choose, and why?**

<details><summary>Answer</summary>

Add up the changes (aggregate deltas). Updating the item makes every like a write to the hottest partition. That was 30% of the hot key's RU need.

Changes added in memory and saved every 5 s turn 1,200 writes a second into about 80. The price is that counts can be 5 s old. Update the item directly only when likes are rare and must be exact at once.

</details>

6. **A new moderation service must read every comment. Kafka or the transcode queue? Choose and justify.**

<details><summary>Answer</summary>

Kafka, using `engagement-events`. Moderation is one of several separate readers of the same events. It also needs to read old events again when a model changes.

A work queue gives each message to one reader and then deletes it. The queue is still the right choice for transcode tasks, where one worker does one long job.

</details>

7. **A video gets 4,000 comment writes a second at 9.5 RU each, spread over 16 shards. How many RU/s per shard?**

<details><summary>Answer</summary>

Total: 4,000 × 9.5 = 38,000 RU/s. Per shard: 38,000 ÷ 16 = **2,375 RU/s**, about 24% of the 10,000 RU/s limit per key. Without shards, the video would need 3.8 times what one key can ever get, and about 74% of its writes would be rejected.

</details>

8. **800,000 viewers send a heartbeat every 30 s, keyed by `videoId`, so they all land on one Kafka partition. The consumer drains 19,000 a second. How fast does lag grow?**

<details><summary>Answer</summary>

800,000 ÷ 30 = 26,667 signals a second arrive on the one partition. 26,667 − 19,000 = **7,667 a second** of extra lag. That is 460,000 a minute. Using `sessionId` as the key spreads the same load over 96 partitions, about 278 a second each.

</details>

## Key takeaways

- Choose the partition key for the busiest item, not the average one. Run all three tests. Write the busiest key's write rate next to the per-key limit.
- An average for the whole container or cluster hides hot spots. Set alerts per partition, per minute.
- More capacity spreads load. It never raises the limit for one key. Fix the key design, not the slider.
- Split only what is hot, record which hours were split, and keep the common read on one partition.
- Do not store counters on the items they count. Add up the changes.
- Choose event keys by what readers need: spread when they add up, keep order when they replay, salt when an ordered key goes viral.
- Write down the freshness rule for each data type: a little late where nobody can tell, instant for the writer, strict for takedowns.

## What next?

- **Next:** [Chapter 5 · Twenty-five million and one pause](#sc-s2-c5)
- **Deep dive:**
  - [Partition key design: the three tests](#db-cosmos-partitioning/h-partition-key-design-the-three-tests)
  - [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key)
  - [Monitoring Kafka lag the way that actually helps](#messaging-kafka/h-9-monitoring-lag-the-way-that-actually-helps)
  - [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases)
- **Challenge the team:**
  - Chitra's detector marks a video hot after one minute above 300 writes a second. Should this level be the same for every video, or should it depend on how busy the physical partition is now?
  - A creator deletes their account. Comments are partitioned by video, hour and shard. How do you find and remove every comment they wrote?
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
