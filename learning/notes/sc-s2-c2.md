---
title: Chitra · Ch 2 · The token that ate the cache
track: The Scale Chronicles
date: 2026-12-15
summary: An Onam cooking video becomes very popular sixteen days after Chitra launches its CDN, and a per-user token in every video piece's address turns 14,000 viewers into 14,000 private caches, so the hit ratio is 3.2%, the main server is overloaded at 20 Gbit/s and the fix is to check the token at the CDN and keep it out of the cache key.
---

Chitra now sends video through a CDN, a set of servers near viewers that keep copies of files. This chapter shows how one small cache setting can send the load back to you.

## Learning objectives

After reading this page, you'll be able to:

- Work out the traffic that video viewers create.
- Explain what a cache key is and why it matters.
- Check access tokens without breaking the cache.
- Describe what an origin shield does.
- Watch the hit ratio and alert on it.

## In short

Here's the whole chapter in brief. A **cache hit** means the CDN already has the file, so your server isn't asked.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Chitra now streams video through a CDN (servers near users that keep copies of files). It uses HLS, which cuts a video into small pieces and offers several quality levels. A copycat site was using Chitra's video links on its own pages.

To stop this, every piece's address got a token (a secret pass) for that user and session.

What went wrong:

- Sixteen days ago, a new CDN rule said: "cache on the full address, including the query string" (the part after `?`).
- So every viewer's copy of every piece became a different item in the cache.
- Nobody noticed, because the screen showed "requests served", not the hit ratio (how often the cache already had the file).
- On Onam eve, a film star shares Vasanth's sadya (feast) video with 11 million followers.
- 14,000 people watch at once. The CDN hits on only 3.2% of requests.
- 29.8 Gbit/s of demand reaches the main server (the origin), which can send at most 20.
- Video keeps pausing to load: 18.4% of watch time (rebuffering).

The fix:

- Within minutes, the CDN ignores the query string for video pieces.
- Later, the CDN checks the token itself, then removes it before looking in the cache.
- They add an origin shield (one extra cache in front of the origin).
- Video pieces never change, so they can be cached for one year.

| Scale card | Value |
|---|---|
| Users | 210,000 registered, 140,000 daily active |
| Peak RPS (requests per second) | about 4,590 (3,640 at the edge, 950 app) |
| Data size | 48 TB of video, 40 GB database |
| Speed target | API p99 400 ms; video start p95 2.5 s; rebuffer under 1% |
| Monthly cost | $38,000 (illustrative) |

> **Related tracks:** [CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door) · [CDNs and the edge](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer) · [Where to cache: the layers](#sd-caching/h-2-where-to-cache-the-layers)

## Words you need

| Word | Simple meaning |
|---|---|
| CDN | Many servers near users that keep copies of files |
| Edge / edge site | One CDN location close to users |
| Origin | Your own server, where the CDN gets files it does not have |
| Cache key | The label the CDN uses to find a stored copy |
| Hit / miss | The cache had the file / it had to ask the origin |
| Hit ratio | Share of requests the cache answers itself |
| HLS | A way to stream video as many small files |
| Segment | One small piece of video, here 4 seconds long |
| Playlist / manifest | A text file that lists the pieces |
| Rung / ladder | One quality level / the full set of quality levels |
| Rebuffering | The video stops to load more |
| TTL | How long a cache may keep a file |
| Token / HMAC | A secret pass / a way to sign it so nobody can fake it |
| Egress | Data sent out, which you pay for |
| SLO / SLI | A target you promise / the number you measure for it |

## Previously on Chitra

Start with a short reminder of the upload outage.

The team got through the breakfast show in [Chapter 1](#sc-s2-c1) the hard way. Overnight they limited MP4 quality to 720p, rented a second VM, and Murali watched the egress graph until noon.

Then came five months of building:

- Video moved to HLS with several quality levels. It uses CMAF segments (a standard piece format) of 4 seconds, with a 2-second GOP (a group of frames that starts with a full picture).
- Uploads now go into a managed queue, `transcode-jobs`. Six `tx-worker` VMs take jobs from it.
- A Postgres read replica (a read-only copy) and a Redis cache, `chitra-cache`, take the load of reading video details.
- Plain MP4 files are still served at `dl.chitra.app` for downloads and old embedded players, unchanged since Chapter 1.
- Sixteen days ago, Chitra launched its first CDN, CDN-A, in front of `media.chitra.app`.

Murali now works full-time. Sharada's debt jar is two-thirds full. Pavitra's notebook is on page 41.

## 1 · The scene and the scale numbers

It's the day before the Onam festival. Note how much bigger Chitra is now.

**Thursday, 19:30 IST. Uthradom, the day before Thiruvonam. Year 1, late August. The Indiranagar flat.**

The dining table is covered in banana leaves. Vasanth is in Bengaluru for a creator meeting. He cooked lunch for the team: a full sadya, twenty-six dishes and two kinds of payasam (sweet pudding).

The leftovers are still there. So is the camera equipment, because he filmed it all. Video `88213`, "Onam Sadya: 26 dishes, one kitchen", went up on Wednesday night.

- Gokul is lying on the floor in what he calls "a post-payasam state".
- Sharada is answering creator emails.
- Raghunath is explaining to Pavitra why TV broadcasters call a two-second freeze "dead air" and treat it like a fire.
- Murali is on the balcony, on a call with his mother about tomorrow's lunch.

At 19:30, a Malayalam film star shares `88213` with her 11 million followers. "This is what Onam tastes like. Watch till the end." Nobody in the flat sees it. The graphs do.

| Metric | Value |
|---|---|
| Registered users / DAU (daily active users) | 210,000 (95,000 a week ago) / 140,000 |
| Peak viewers at the same time | **14,000**, of whom 9,800 are watching `88213` |
| Video starts | 70 a second |
| Edge RPS | segments 3,500 (14,000 viewers ÷ 4 s) + manifests 140 (70 starts × 2) = **3,640** |
| App RPS | **950**: home page, search, video details, likes, comments, view counts |
| Total | **about 4,590 RPS** |
| Read/write (API) | 97:3 |
| Segment sizes | 1080p 2.5 MB, 720p 1.5 MB, average sent 1.1 MB |
| Edge egress | 14,000 × 2.2 Mbit/s = **30.8 Gbit/s** |
| Origin | `media-origin`: 2 nginx VMs × 10 Gbit/s network cards (NICs) = **20 Gbit/s maximum**, in front of object storage (cloud file store) |
| Storage | 38,000 videos × 9 min average: converted copies 27 TB + originals 21 TB = **48 TB**. Database 40 GB. |
| SLOs | API p50/p95/p99 60/180/400 ms; video start p95 2.5 s; rebuffer ratio under 1%; playback availability **99.9%** (43.2 minutes of allowed failure per 30 days) |
| Team | 9 |
| Monthly cost (budget) | CDN $14K + compute $9K + storage $5K + origin egress $3K + DB and cache $4K + other $3K = **$38K** (illustrative) |

The video quality ladder. Every level is H.264/AAC in CMAF fMP4 files, with 4-second segments and a 2-second GOP:

| Rung | Bitrate | Segment size (4 s) |
|---|---|---|
| 1080p | 5.0 Mbit/s | 2.5 MB |
| 720p | 3.0 Mbit/s | 1.5 MB |
| 480p | 1.4 Mbit/s | 0.7 MB |
| 360p | 0.8 Mbit/s | 0.4 MB |
| 240p | 0.4 Mbit/s | 0.2 MB |

Most Chitra viewers use phones. So the average speed sent is 2.2 Mbit/s, between 480p and 720p.

Sharada wrote the CDN plan in July. It assumed a **95% hit ratio**. Then:

- 5% of 30.8 Gbit/s misses the cache.
- 30.8 × 0.05 = **1.54 Gbit/s** reaches the origin.
- That is 8% of its 20 Gbit/s maximum. Lots of room.

**The business goal** is simple. Onam is Chitra's first festival with a big audience. Three regional brands are asking Gokul about paid recipe series. All three are watching the view count of `88213`. "Views are our sales pitch," he says from the floor. "Every pause to load is a brand leaving."

## 2 · The architecture before it breaks

This shows what happens when someone presses play, step by step.

```mermaid
flowchart LR
  player["Player<br/>app and web"]
  api["playback-api<br/>rewrites manifests,<br/>adds per-user token"]
  redis["chitra-cache<br/>Redis metadata"]
  pg["Postgres<br/>primary and replica"]
  subgraph cdn["CDN-A, about 200 edge sites"]
    edge["Edge cache<br/>key = full URL incl. query"]
  end
  origin["media-origin<br/>nginx x2, 10 Gbit/s each<br/>validates token"]
  store["Object storage<br/>renditions and originals"]
  queue["transcode-jobs<br/>managed queue"]
  tx["tx-worker x6"]
  player -- "GET /api/videos/88213/play" --> api
  api --> redis
  api --> pg
  player -- "master, playlists, segments with t and e" --> edge
  edge -- "miss: every token is a new key" --> origin
  origin --> store
  queue --> tx
  tx -- "write CMAF segments" --> store
```

**The playback path, step by step:**

1. The player calls `GET /api/videos/88213/play` on `playback-api`. It reads the video details from `chitra-cache`. If they are not there, it reads the Postgres replica.
2. `playback-api` gets the master playlist and the media playlists. It **rewrites every address** in them, adding `?t=<HMAC(user|video|exp)>&e=<exp>`. The token is for one user and one session, and works for 6 hours.
3. The player asks for the master playlist from `media.chitra.app`, which goes through CDN-A. It picks a quality level and gets that media playlist.
4. Every 4 seconds of video, the player gets the next segment, for example `/v/88213/720p/seg_00042.m4s?t=9f3c…&e=1756…`.
5. CDN-A looks in its cache using the **full address, including the query string**. If it is not there (a miss), it gets the file from `media-origin`.
6. `media-origin` (nginx) checks the token and its end time. Then it reads the segment from object storage and returns it.

The simple rewrite code in `playback-api`:

```python
# playback/manifests.py  (July: "stop the hotlinkers")
def personalise(playlist: str, user_id: int, video_id: int) -> str:
    exp = int(time.time()) + 6 * 3600
    tok = hmac_hex(KEY, f"{user_id}|{video_id}|{exp}")
    out = []
    for line in playlist.splitlines():
        if line.endswith((".m4s", ".m3u8")) or line.startswith("#EXT-X-MAP"):
            line = add_query(line, t=tok, e=exp)     # every segment URI, every user
        out.append(line)
    return "\n".join(out)
```

And this is the rule that CDN-A was given on 12 August. It uses Front Door-style names (Front Door is Azure's CDN). It shows the shape only, so check the current docs:

```json
{
  "route": "media-segments",
  "patternsToMatch": ["/v/*"],
  "cacheConfiguration": {
    "queryStringCachingBehavior": "UseQueryString",
    "compressionSettings": { "isCompressionEnabled": false }
  },
  "originGroup": "media-origin"
}
```

In Front Door's words, **Use Query String** means that every different address, including the query string, is cached as a separate item. The other choices are **Ignore Query String**, and (on Standard and Premium) **Ignore Specified** or **Include Specified** query parameters.

Other CDNs are different. CloudFront (Amazon's CDN) by default uses only the domain plus the path as the cache key. Query strings, headers and cookies are left out unless you add them.

Its documentation warns that per-user values in the key lower the hit ratio.

This is what "use the query string" does to one segment. Pavitra drew it in her notebook later that night:

```text
Same bytes, different keys
  /v/88213/720p/seg_00042.m4s?t=9f3c..&e=1756..  -> MISS
  /v/88213/720p/seg_00042.m4s?t=a71d..&e=1756..  -> MISS
  /v/88213/720p/seg_00042.m4s?t=04be..&e=1756..  -> MISS
  ... one cache object per viewer, per edge site
  9,713 requests for this path: 9,412 distinct keys
```

## 3 · The mistake and the war room

A video gets very popular and starts to pause. You'll see how two good decisions meet.

### The mistake

Two good decisions met each other.

- **In July, Sharada added per-user tokens.** A copycat site was showing Chitra's videos and keeping the ad money, while Chitra paid for the data. Signing every address stopped it within a day. It was the right choice for that problem.
- **On 12 August, Pavitra created the CDN rule.** She followed the CDN's setup guide. It advised caching on the full address "for endpoints with query parameters". That is correct for an API that returns different results for `?page=2`. But video segments never change. Only their token changes. So every viewer got a private copy.

The test system had three test users, so its low hit ratio looked unimportant. The CDN's main screen showed "requests served", which kept going up. Hit ratio was one click further. Nobody clicked. For sixteen days, fewer than a thousand people watched at once, and the origin handled the misses without problems.

The system allowed it:

- There was no alert on hit ratio.
- No test compared the number of cache keys with the number of files.
- Nobody reviewed CDN settings like code.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 19:30:00 | A Malayalam film star (11M followers) shares `88213`. |
| 19:42:00 | 8,000 viewers at once. Edge egress 17.6 Gbit/s. |
| 19:51:00 | Both `media-origin` network cards are 95% full. |
| 19:53:10 | Alert: `media-origin egress > 9 Gbit/s per node for 2m`. PagerDuty calls Murali on the balcony. |
| 19:55:00 | Rebuffer ratio 9.1%. The origin's time to first byte p99 is 6.8 s. |
| 20:01:00 | 14,000 viewers at once. Rebuffer **18.4%**. 7% of videos fail to start. |
| 20:02:30 | **The CEO interrupts.** Gokul forwards Amma's screenshot: a spinning wheel over the payasam. "Is it buffering? Then it's broken. And the cost dashboard says $670 an hour?!" (illustrative) |
| 20:04:00 | Vasanth posts: "Chitra, my sadya is stuck at the pappadam." |
| 20:05:00 | War room (incident chat) opens in `#inc-onam-origin`. Murali is incident commander. |
| 20:09:00 | The root cause is found in the CDN logs. |
| 20:12:00 | Phase A: the segment rule is set to ignore the query string. |
| 20:18:00 | Hit ratio 91%. Origin 3.1 Gbit/s. |
| 20:26:00 | Rebuffer 0.9%. |
| 20:40:00 | Origin shield turned on. Hit ratio 97%. |
| 20:45:00 | Murali: "We weren't running a CDN. We were running a very expensive way to say 'MISS' in 200 cities." |

**Effect on users:** 37 minutes of bad service (19:53 to 20:26 at the origin; viewers were recovering by 20:30). About 14,000 viewers were affected. It used 11 of the 43.2 minutes of allowed failure for the month. That is a quarter of the month, in one evening.

### The war room

```plaintext
#inc-onam-origin                                          Thursday, Uthradom

[PagerDuty] TRIGGERED  INC-0117  media-origin egress > 9 Gbit/s per node for 2m
  service:  media-origin (2 nodes)        urgency: high
  value:    9.6 Gbit/s, 9.5 Gbit/s         threshold: 9.0
  assigned: murali.gowda                  19:53:10 IST
  [Acknowledge]  [Resolve]

murali.gowda     19:54  ack. on it. origin network cards are full. who has the CDN screen
pavitra.joshi    19:54  me. requests served is way up. like 40x yesterday. looks healthy?
murali.gowda     19:55  requests served does not show health. viewer experience panel please
sharada.pillai   19:56  rebuffer 9.1% and going up. 88213 is going viral. film star share
raghunath.s      19:57  9 Gbit/s per origin server for 8,000 viewers means the CDN is
                        passing almost everything through. that is not a CDN, that is a pipe
murali.gowda     19:58  pavitra: hit ratio panel. not requests. hit ratio.
pavitra.joshi    19:59  ...3.2%. byte hit ratio 3.4%. 16-day average 4.1%
pavitra.joshi    19:59  oh no
murali.gowda     20:00  ok. we blame nobody, we collect facts. something makes every
                        request different. raghunath, sharada: what is in the URL
gokul.sharma     20:02  [image: amma-payasam-spinner.jpg]
gokul.sharma     20:02  Is it buffering? Then it's broken. And the cost dashboard says
                        $670 an hour?! (illustrative) Three brands are watching this video.
murali.gowda     20:03  gokul: we know, 15 min to first fix. please do not post yet.
gokul.sharma     20:03  Amma is not a brand but she is very upset
sharada.pillai   20:04  the queue also has a big problem btw. transcode-jobs waiting 2,340,
                        oldest 3h10m. creators posting "still processing"
murali.gowda     20:05  noted. separate thread. is the queue in the playback path?
raghunath.s      20:05  no. 88213 was published yesterday. its segments exist.
murali.gowda     20:05  then leave it for now. war room is #inc-onam-origin, I am IC (in charge),
                        sharada handles messages
pavitra.joshi    20:08  CDN logs for one segment path, last 5 min:
                        /v/88213/720p/seg_00042.m4s  different full URLs 9,412  MISS 96.9%
raghunath.s      20:09  9,412 URLs for one file. the token is in the cache key.
pavitra.joshi    20:09  the route is UseQueryString. I set that. the guide said to.
raghunath.s      20:09  the guide was right for APIs. our token made a public file look
                        personal. the system let a sensible setting do this. fix now, talk later
murali.gowda     20:10  idea: segment route -> ignore query string. side effect?
sharada.pillai   20:10  cache hits will not check tokens. other sites can fetch cached segments
                        if they know the path. for one night I accept it
murali.gowda     20:11  approved. pavitra, you make the change, raghunath reviews. go.
pavitra.joshi    20:12  deployed to media-segments route. spreading to all sites
murali.gowda     20:18  hit ratio 91%. origin 3.1 Gbit/s. rebuffer 4.2% and going down
gokul.sharma     20:19  Amma says the pappadam moved
murali.gowda     20:26  rebuffer 0.9%. next: shield, cache-control, alerts
murali.gowda     20:45  for the post-mortem: we weren't running a CDN. we were running a
                        very expensive way to say "MISS" in 200 cities.
```

## 4 · Live debugging

The team starts with what the viewer feels, then follows the data backwards.

**19:54 to 20:12.** Murali's rule: start with what the viewer feels, then follow the data backwards.

### Step 1 · Quality of experience: where is it buffering?

Quality of experience (QoE) means how good playback feels to the viewer.

```plaintext
QoE · last 15 min · all players              20:00
  rebuffer ratio        18.4%      (SLO < 1%)
  start time p95        7.9 s      (SLO 2.5 s)
  start failures        7.0%
  by region             south 18.9%  west 18.1%  north 17.6%  east 18.8%
  by CDN edge site      top 10 sites all 17-20%
  by rung               1080p 21%  720p 19%  480p 17%  360p 16%
```

The buffering is the same everywhere: every region, every edge site, every quality level. So it is not one bad edge site or one local internet provider. Something that all of them share is slow. The thing they all share is the origin.

### Step 2 · The CDN's own scorecard

```plaintext
CDN-A · media.chitra.app · route media-segments          20:00
  requests served        3,640/s       (dashboard default tile)
  request hit ratio      3.2%
  byte hit ratio         3.4%
  16-day average         4.1%
  origin fetches         3,523/s
```

A CDN in front of public video pieces should hit on more than 90% of requests. Chitra's has hit on about 4% since the day it started. At 900 viewers, that cost money that nobody had seen yet. At 14,000 viewers, it overloads the origin.

### Step 3 · The origin, from the inside

```bash
$ sar -n DEV 1 3 | grep eth0      # on media-origin-1
20:00:31   eth0   rxpck/s 61204.0   txpck/s 812440.0   rxkB/s 3911.2   txkB/s 1190144.8
20:00:32   eth0   rxpck/s 60877.0   txpck/s 809921.0   rxkB/s 3896.0   txkB/s 1187011.3

$ curl -s localhost/nginx_status
Active connections: 31240
server accepts handled requests
 9120044 9120044 18311290
Reading: 0 Writing: 30992 Waiting: 248
```

`txkB/s` is the data sent per second. 1,190,000 kB/s is 1.19 GB/s, or about **9.5 to 9.6 Gbit/s**. So a 10 Gbit/s network card is completely full. The second server shows the same.

There are 31,240 open connections, nearly all in "Writing". nginx is not slow to think. It is slow to send, because the network line is full. Time to first byte p99 is 6.8 s, because every reply waits its turn.

### Step 4 · Why is every request a miss?

Pavitra searches the CDN logs for the last five minutes. She looks at one popular segment, counted by path and by full address:

```plaintext
cdn_logs | where path == "/v/88213/720p/seg_00042.m4s" and ts > ago(5m)
         | summarize requests=count(), distinct_full_urls=dcount(url),
                     miss_pct=100.0*countif(cache_status=="MISS")/count()

path=/v/88213/720p/seg_00042.m4s   requests=9,713   distinct_full_urls=9,412
                                   cache_status=MISS 96.9%
```

Then she requests it from her own phone:

```bash
$ curl -sI "https://media.chitra.app/v/88213/720p/seg_00042.m4s?t=9f3c…&e=1756…" | grep -i x-cache
X-Cache: TCP_MISS
$ curl -sI "https://media.chitra.app/v/88213/720p/seg_00042.m4s?t=9f3c…&e=1756…" | grep -i x-cache
X-Cache: TCP_HIT
$ curl -sI "https://media.chitra.app/v/88213/720p/seg_00042.m4s?t=a71d…&e=1756…" | grep -i x-cache
X-Cache: TCP_MISS        # same file, a colleague's token
```

The same address is a hit the second time. The same file with a different token is a miss. That is the whole incident in three lines.

The few hits (3.2%) are viewers asking for their own segments again: changing quality and back, rewinding, or a player retry. All of these use the same token at the same edge site.

### Step 5 · The configuration

```bash
$ cdnctl route show media-segments --profile cdn-a | grep -i query
  queryStringCachingBehavior: UseQueryString
```

There it is. In Front Door's documentation, **Use Query String** caches each different address, including the query string, as a separate item. Every viewer's token makes a different address.

> **Wait, why this?** *"Why not just remove the tokens? Ninety-eight per cent of our videos are public anyway."* — Pavitra
>
> **Reasoning and trade-offs** (Sharada and Raghunath):
> - **What the token protects.** Not secrets: the videos are public. The token protects the *bill*. Without it, any site can show `media.chitra.app` segments. Chitra pays for the data and the copycat keeps the ad money. That is exactly what happened in July.
> - **The real fault is the key, not the token.** The CDN can check a token and then ignore it for caching. "Who may watch?" and "which stored copy is this?" are two separate questions. The bug was using one answer for both.
> - **Speed.** Checking a signed token at the edge takes microseconds. Removing the token saves nothing a viewer would notice.
> - **Operations.** Tokens mean managing keys, changing them regularly and setting an end time. Removing them removes that work and one way to fail (a badly changed key gives everyone a black screen).
> - **Problems without tokens.** Copycat sites come back. So do tools that copy whole videos, and you pay for it.
> - *When the other option is better:* if your CDN contract is a fixed price (data does not cost per byte), and the content is truly public. You must also not mind others showing it. Then removing tokens is simpler and fine. Chitra pays per gigabyte, so it keeps the token and fixes the key.

### Red herring: the transcode queue

A red herring is a false clue.

At 20:04 Sharada saw a second problem. The `transcode-jobs` queue (videos waiting to be converted) had 2,340 jobs. The oldest had waited 3 hours 10 minutes.

Creators were posting "my video is still processing". It is Onam, and many people are uploading copies of the sadya idea. It looked like the same incident: "everything about video is broken".

Murali asked one question: is the queue in the playback path?

```bash
$ chitra-admin video 88213 --status
video_id=88213  status=ready  published=Wed 21:14  pipeline=p1  rungs=5/5
$ curl -sI "https://storage.internal/chitra-media/v/88213/720p/seg_00042.m4s" | head -1
HTTP/1.1 200 OK
```

- `88213` was published on Wednesday and is fully converted. Its segments exist in storage.
- The buffering is on a finished video. The conversion workers are not in the playback path at all. Players read from the CDN, the CDN reads from `media-origin`, and `media-origin` reads from storage.
- Emptying the queue faster would not have sent one extra byte to any viewer.

**Ruled out** for this incident. But the waiting list is real. Murali opens a separate ticket, `transcode-jobs: depth and age during Onam`.

Pavitra writes on page 44 that the queue's visibility timeout is 20 minutes. (Visibility timeout: how long a taken job stays hidden from other workers.) She set it during the move to the queue ("1080p p99 is 14 minutes, so 20 is p99 plus 40%").

Nobody reads the ticket carefully. (Read it carefully in the cliffhanger.)

### The root cause

**The segment rule cached on the full address, and every address had a token for one user and session. So each viewer, at each edge site, had a private cache. 96.8% of segment requests went to the origin. The origin's 20 Gbit/s limit became the viewers' limit.**

Demand on the origin at 20:01, by source:

| Source | Gbit/s |
|---|---|
| Misses caused by per-user cache keys | 28.9 |
| Real first-time misses (first request for a segment at an edge site) | 0.6 |
| Manifests (personal to each user, so always misses) | 0.3 |
| **Total demand** | **29.8** |

```mermaid
pie title Origin demand at 20:01, Gbit/s
  "Per-user key misses" : 28.9
  "True cold misses" : 0.6
  "Manifests" : 0.3
```

Demand was 29.8 Gbit/s. The most the origin could give was 20 Gbit/s, and about 19.2 in practice (two network cards at 96%). The missing third waited in line at the origin, and then the video paused at the player.

## 5 · The two-phase fix

Phase A changes one setting quickly. Phase B redesigns how tokens and caching work.

> [!IMPORTANT]
> The cache key should hold exactly what changes the reply, and nothing else.

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 20:12 | Segment rule (`*.m4s`, `init.mp4`): **ignore query string** | Cache hits no longer check the token. A copycat who knows a path can get cached segments. |
| 20:20 | Turn on CDN-A's tiered cache (origin shield) in the origin's region. Check what your CDN offers: CloudFront calls this Origin Shield. | A shield fee, and one more step on every miss. |
| 20:25 | `Cache-Control: public, max-age=31536000, immutable` on segments; media playlists for recorded video `max-age=86400`; master playlists `max-age=300` | A bad segment can never be fixed in the same place. A fix needs a new path. |
| 20:40 | Block the copycat site's `Referer` (the "which page sent this" header) at the edge | Very easy to fake. It works for a week at most. |
| 21:30 | Alerts: request hit ratio under 85% for 10 minutes; origin egress over 5 Gbit/s | Some false alarms for two weeks while tuning. |

The headers are set at `media-origin`, so every cache along the way sees them:

```nginx
# media-origin: one rule per object type
location ~ (\.m4s|/init\.mp4)$ {
    add_header Cache-Control "public, max-age=31536000, immutable" always;
}
location ~ /v/[0-9]+/[0-9a-z]+/index\.m3u8$ {      # VOD media playlists
    add_header Cache-Control "public, max-age=86400" always;
}
location ~ /v/[0-9]+/master\.m3u8$ {
    add_header Cache-Control "public, max-age=300" always;
}
```

`immutable` (RFC 8246, an internet standard) tells caches that the file will not change while it is fresh. So clients do not even need to ask "has this changed?". The standard's own example is `max-age=31536000, immutable`: one year.

Six minutes after the rule change, the hit ratio had gone from 3.2% to 91%, as each edge site filled its cache. With the shield on, it reached 97%.

### Phase B · The permanent fix

This is two weeks of work after Onam. Raghunath leads the design. Pavitra owns the CDN settings, which are now stored in Git.

**Design goals:**

1. The cache key contains exactly what changes the reply, and nothing else.
2. The token is checked at the edge on every request, hit or miss.
3. The origin accepts traffic only from the CDN.
4. Many edge sites missing the same file become one request to the origin.
5. Segments never change. A "fix" always means a "new address".
6. Hit ratio is a measured service level (SLI) with an alert, for each rule.

**1. Edge token authentication with a clean cache key.**

The token is now tied to one video folder. It is an HMAC (a signature made with a secret key) over `path_prefix=/v/88213/ | exp | session_id | kid`. (`exp` is the end time. `kid` says which key was used.) One token covers every playlist and segment of one video, for one session.

- **Web players** get it as a cookie limited to `/v/88213/` on the `chitra.app` domain. So the browser sends it with every segment request. This is the signed-cookie idea. CloudFront's own advice is to use signed cookies for all the files of an HLS video, and signed URLs for single files.
- **App players** add `?t=` to every request, using a small hook in the player's download code.
- The edge checks the token, then **removes it before looking in the cache**. The cache key is the path only.
- Playlists are no longer rewritten for each viewer. They are the same for everyone, so they are cached too.
- Changing keys: two keys are active, chosen by `kid`. So you can add a new key before you remove the old one.

Creating the token, in `playback-api`:

```python
# playback/tokens.py
def mint(video_id: int, session_id: str, kid: str = ACTIVE_KID, ttl: int = 6 * 3600) -> str:
    exp = int(time.time()) + ttl
    prefix = f"/v/{video_id}/"
    msg = f"{prefix}|{exp}|{session_id}|{kid}".encode()
    sig = hmac.new(KEYS[kid], msg, hashlib.sha256).hexdigest()[:32]
    return f"{kid}.{exp}.{session_id}.{sig}"      # covers every file under the prefix
```

Checking it at the edge. CDN-A runs small functions at its edge sites. This shows the shape only, so check what your CDN offers for checking tokens at the edge:

```javascript
// edge function on media.chitra.app/v/*
export async function onRequest(req) {
  const url = new URL(req.url);
  const tok = url.searchParams.get("t") || cookie(req, "ct");
  if (!tok || !(await valid(tok, url.pathname))) {
    return new Response("token required", { status: 403 });
  }
  url.search = "";                                    // strip BEFORE the cache lookup
  return cachedFetch(new Request(url.toString(), req)); // cache key = path only
}

async function valid(tok, path) {
  const [kid, exp, sid, sig] = tok.split(".");
  if (!KEYS[kid] || Number(exp) < Date.now() / 1000) return false;
  const prefix = path.match(/^\/v\/\d+\//)?.[0];
  if (!prefix) return false;
  const want = await hmacHex(KEYS[kid], `${prefix}|${exp}|${sid}|${kid}`);
  return timingSafeEqual(want.slice(0, 32), sig);
}
```

> **Wait, why this?** *"Why signed cookies or a token checked at the edge? Why not signed segment URLs, like the CDN documents show?"* — Raghunath, testing the idea
>
> **Reasoning and trade-offs** (Raghunath, answering himself, then Pavitra):
> - **Signed URLs make every address different.** One signature per file per viewer is exactly tonight's bug. Unless the edge removes it, and then you have built edge token checking anyway.
> - **Coverage.** A 9-minute video has one master playlist, five media playlists and about 135 segments per quality level. A cookie or token for `/v/88213/` covers all of them with one pass. Playlists no longer need rewriting for each viewer.
> - **Speed.** Both are checked at the edge in microseconds. Neither adds an extra trip.
> - **Problems.** Cookies fail in some embedded players, smart TVs and apps that keep their own cookies. So apps need the token in the query string as a backup. A folder token can be shared while it is valid. Limit it to one video and a few hours.
> - **Cost and operations.** Signed URLs need nothing special from the client. Cookies need a domain plan (`chitra.app` cookies reach `media.chitra.app`) and care with other websites that embed the player.
> - *When the other option is better:* signed URLs are right for single files that are rarely shared. For example, a one-time download link for a creator's original file. One file, one user, nothing to share in a cache.

**2. Origin protection and an origin shield.**

- `media-origin` accepts only CDN traffic. Requests must carry a secret header that the CDN adds. Where the CDN supports it, the origin is also behind a private link. Anyone calling `media-origin` directly gets a 403 (not allowed).
- An origin shield in the origin's region sits between the edge sites and the origin. Each edge site has its own cache, so 200 edge sites can each miss the same segment once. The shield joins these misses together. As CloudFront says, as few as one request then reaches the origin.

Meta described the same idea for live video in 2015. It joined requests at the edge and again at the origin cache. This kept about 98% of segment requests at the edge.

**3. Immutable, versioned paths.**

`/v/{videoId}/p{pipelineVersion}/{rung}/seg_{n:05}.m4s`, for example `/v/88213/p1/720p/seg_00042.m4s`. If a video is converted again, it is written to a new `p2` folder, with a new master playlist pointing to it. Nothing is ever overwritten, so a one-year TTL is safe.

To remove a video, use a purge (delete it from the CDN cache). A purge is for special cases, not everyday work.

**4. The TTL table.**

| Object | TTL | Why |
|---|---|---|
| Segments and init segments | 1 year, `immutable` | The file at a given path never changes |
| Media playlists for recorded video | 1 day | They stay the same after publishing, but are cheap to refresh |
| Master playlists | 5 minutes | This is where a new version or a removal takes effect |
| Thumbnails | 1 day, versioned filenames | Creators change them, and the filename changes too |

**5. Hit ratio as a service level indicator.** Request and byte hit ratio are measured for each rule and each CDN. They have a burn-rate alert (it fires when the allowed failure is being used up too fast).

They are on the main screen instead of "requests served". Every five minutes, an automatic test asks for the same segment with two different tokens. It fails if the second is a `TCP_MISS` at the same edge site.

**6. CDN configuration as code.** Rules and TTLs are stored in Git and reviewed. One edge rule reaches every viewer at once.

Remember Cloudflare's outage of 2 July 2019: one firewall (WAF) rule was sent everywhere at once, without small steps. It used up the CPU across its web proxies for 27 minutes. Chitra's CDN changes now go to one edge region first.

### The architecture after the fix

```mermaid
flowchart LR
  player["Player<br/>app and web"]
  api["playback-api<br/>mints path-scoped token"]
  subgraph cdn["CDN-A"]
    edge["Edge sites<br/>validate token, strip it,<br/>key = path only"]
    shield["Origin shield<br/>origin's region"]
  end
  origin["media-origin<br/>CDN-only, secret header"]
  store["Object storage<br/>immutable p1 and p2 trees"]
  dl["dl.chitra.app<br/>progressive MP4, unchanged"]
  player -- "play request" --> api
  api -- "token as cookie or t" --> player
  player -- "playlists and segments" --> edge
  edge -- "about 2 percent misses" --> shield
  shield -- "one fetch per object" --> origin
  origin --> store
  dl --> store
```

`dl.chitra.app` is on the diagram because Raghunath wanted to draw everything that sends files. Nobody had time to move it behind CDN-A. It still serves downloads and the old embedded player straight from object storage. Pavitra writes it on page 52, under "later".

This is how a segment request flows now, including the miss that the shield catches:

```mermaid
sequenceDiagram
  participant P as Player
  participant E as Edge site
  participant S as Origin shield
  participant O as media-origin
  participant B as Object storage
  P->>E: GET seg_00042.m4s with token cookie
  E->>E: validate HMAC, prefix and expiry
  E->>E: strip token, look up key by path
  alt hit at the edge
    E-->>P: 200, X-Cache TCP_HIT
  else miss at the edge
    E->>S: GET by path
    alt hit at the shield
      S-->>E: 200 from shield cache
    else miss at the shield
      S->>O: GET with CDN secret header
      O->>B: read segment
      B-->>O: bytes
      O-->>S: 200, immutable, max-age one year
    end
    S-->>E: 200
    E-->>P: 200, X-Cache TCP_MISS
  end
```

**Practice test, two weeks later:** 20,000 test viewers in six regions, with a realistic mix of quality levels, skipping and new starts.

- Request hit ratio **97.8%**; byte hit ratio 98.4%.
- At the Onam peak of 14,000 viewers, origin egress would be 30.8 × 0.022 = **0.68 Gbit/s**. With all 20,000 test viewers, the measured origin egress was 0.97 Gbit/s, under 5% of its maximum.
- Video start time p95 **1.9 s**; rebuffer **0.5%**.
- The two-token test passed every five minutes for the whole run.

Gokul reads the results twice. "So it is the same CDN, the same origin, the same video. And one setting."

Raghunath: "One setting and one token. In broadcast we had a saying: the transmitter is never the problem. It's always the patch cable." (A patch cable is a small connecting wire.)

## 6 · Wait, why this? Rapid-fire questions

These questions test the new design, from shields to piece length.

### Q1. Why pay for an origin shield on top of a CDN we already pay for?

*Gokul asked this, looking at the shield fee.*

**Reasoning and trade-offs:** Each edge site has its own cache. With 200 edge sites, a new segment of a very popular video can miss 200 times, once per site. Each miss is a full download from the origin.

A shield is one more cache in front of the origin. It turns those 200 misses into about one origin request per file. For video, every edge site asks for each new segment of a popular video within seconds. So the origin sees one request instead of 200.

The costs are a fee, one extra step of delay on misses, and one more part that can fail. The delay is tens of milliseconds, too small to notice with a 4-second segment. A shield is worth it when the origin is expensive. That means you pay per gigabyte, you build files at request time, or you have only a few origin servers.

Skip it when content is rarely reused (personal replies, one-time files). Then the shield adds a step and a fee and joins nothing.

### Q2. Isn't a one-year immutable TTL dangerous? What if we ship a broken segment?

*Murali asked this. Long TTLs have hurt him before.*

**Reasoning and trade-offs:** It is dangerous only if you overwrite files in the same place. With versioned paths, a fix is a new `p2` folder plus a new master playlist. The master's TTL is 5 minutes, so players get the fix within minutes. Nobody asks for the broken `p1` segments any more, and they expire.

`immutable` saves every client an extra "has this changed?" trip for every segment. At 3,500 segment requests a second, that is real load and real delay. For urgent removal (a legal takedown, a privacy request), a purge clears the path from every edge.

The master's short TTL also stops new viewers finding it. The risk is a team that forgets the rule and overwrites `p1` "just this once". Short TTLs are better when the content at the same address really changes: live playlists change with every segment and need seconds, and master playlists need minutes.

### Q3. Why 4-second segments? Apple's guidance says 6.

*Pavitra asked this. She read Apple's HLS rules on the bus.*

**Reasoning and trade-offs:** Shorter segments mean more requests. At 14,000 viewers:

- 4-second segments mean 3,500 requests a second.
- 2-second segments would mean 7,000.
- 6-second segments about 2,333.

Shorter segments start faster and change quality faster. A player can change quality only at the start of a segment, and it needs a few segments stored before it starts.

Each segment must start with an IDR frame (a full picture). Apple's rules suggest an IDR every 2 seconds. So the segment length must be an exact multiple of the GOP: 4 seconds is two 2-second GOPs.

Apple recommends 6 seconds. That is a good default for long videos on TVs. There, start time matters less than the number of requests and good compression (longer segments compress a little better).

Chitra chose 4 because its phone viewers, watching short videos, leave if the start is slow. 6 seconds is better for TV apps and long films. There, viewers settle in and fewer, bigger requests are cheaper.

### Q4. Why not just add origin VMs? Three more and we'd have covered 29.8 Gbit/s.

*Sharada asked this. She knows how fast she can rent a VM.*

**Reasoning and trade-offs:** If each server runs at 70%, 29.8 Gbit/s needs five 10-Gbit servers. That is three more than Chitra had. But capacity is not the only cost.

You pay for every byte the origin sends, as storage reads and origin egress. That is about $670 an hour (illustrative) at this rate, and it grows with every new viewer.

The cache fix costs nothing per byte and grows with the audience for free. The 14,001st viewer of a popular segment gets it from the edge. More origin servers also do nothing about 200 edge sites each asking for the same file, or about start time.

More origin servers are the right answer only when content really cannot be cached. Examples are personal replies, DRM licence requests (DRM means copy protection), or building rarely watched videos at request time. Even then, you would add a shield.

## 7 · The cliffhanger

A few quiet days later, the review is written. Then the next hint appears.

**Sunday, 23:00. Three days after Onam.**

The post-mortem (incident review) is written. It is short and blames nobody: "A sensible CDN setting met a per-user token. The system had no hit-ratio measure, no cache-key test and no review for edge settings." Pavitra presented it herself. Vasanth sent a video message from Udupi: "Taste first, talk later. Now it tastes good."

On Sunday night, Murali checks every screen he owns. He opens the one that the war room left for later.

```plaintext
transcode-jobs · Sunday 23:00
  messages received        18,420
  messages deleted          9,870     ← received/deleted = 1.87
  jobs with >1 worker start   412
  p99 job duration          41 min    (visibility timeout: 20 min)
```

He reads it twice. Each message is received almost twice for every one that is deleted. 412 jobs were started by more than one worker. The slowest jobs take 41 minutes. But the queue gives a job to another worker after 20 minutes.

He opens a ticket: "Duplicate transcodes? received ÷ deleted 1.87." It goes on the to-do list, marked "after Utsav", because by Monday morning nobody is thinking about anything else.

On Monday at 10:00, Gokul calls everyone to a meeting in the flat. Nine people sit on chairs, the sofa and the floor.

"We're doing a festival," he says. "**Chitra Utsav.** October next year. Three days. A short-film festival for creators: we expect 2,600 films, with a real jury, prizes, and an opening premiere (first showing) that the whole country watches live on Chitra."

Raghunath: "How many films in how many hours?"

"Submissions close at six. Premiere at seven."

Pavitra opens a new page in her notebook and writes: *2,600 films. 4K? How long does a 4K film take to transcode?* Then, underneath, smaller: *20 minutes.*

**→ Next: [Chapter 3 · Utsav, three times over](#sc-s2-c3)**

## The maths, step by step

This section works out video traffic, origin load and illustrative costs.

**1. Segment requests.**

- Each viewer gets one segment every 4 seconds: 14,000 ÷ 4 = **3,500 segment requests/s**.
- Manifests: 70 starts/s × 2 (master plus one media playlist) = **140/s**.
- Edge total: 3,500 + 140 = **3,640/s**.
- Add 950 app requests = **4,590/s**.

**2. Segment sizes.** Size = bitrate × seconds ÷ 8.

- 1080p: 5.0 × 4 ÷ 8 = **2.5 MB**.
- 720p: 3.0 × 4 ÷ 8 = **1.5 MB**.
- Average sent: 2.2 × 4 ÷ 8 = **1.1 MB**.

**3. Edge egress.** 14,000 × 2.2 Mbit/s = 30,800 Mbit/s = **30.8 Gbit/s**. Check: 3,500 segments/s × 1.1 MB × 8 = 30,800 Mbit/s. ✓

**4. Origin, as planned and as it really was.**

- Planned, with a 95% hit ratio: 30.8 × 0.05 = **1.54 Gbit/s**.
- Real, with 3.2%: 30.8 × (1 − 0.032) = 30.8 × 0.968 = **29.8 Gbit/s**. The maximum was 2 × 10 = 20 Gbit/s.
- By source: 28.9 + 0.6 + 0.3 = **29.8 Gbit/s**. ✓

**5. The origin network card.** `txkB/s` 1,190,145 × 1,000 bytes × 8 = 9.52 Gbit/s per server. That is about 95% of 10 Gbit/s.

**6. The log for one path.**

- 9,713 requests had 9,412 different addresses.
- Each first request of a new key is a miss, so misses = 9,412.
- Hits = 301.
- Miss rate = 9,412 ÷ 9,713 = **96.9%**.

**7. Cost per hour (illustrative).**

- 29.8 Gbit/s ÷ 8 = 3.725 GB/s.
- × 3,600 s = **13,410 GB/hour**.
- At $0.05 per GB (illustrative): 13,410 × 0.05 = **$670.50 an hour** (illustrative).
- Over a 30-hour Onam weekend: 670 × 30 = **about $20,100** (illustrative).

The origin could only send about 19.2 Gbit/s, so the real bill was about two-thirds of this. The screen showed the cost of the demand.

**8. The sixteen quiet days (illustrative).**

- Suppose 900 viewers at once on average before Onam.
- At the edge: 900 × 2.2 = 1.98 Gbit/s.
- At a 4.1% hit ratio, the origin sent 1.98 × 0.959 = 1.90 Gbit/s.
- The plan was 1.98 × 0.05 = 0.10 Gbit/s.
- The extra was 1.8 Gbit/s = 0.225 GB/s.
- Over 16 days (1,382,400 s): 311,040 GB.
- × $0.05 = **about $15,500** (illustrative) of data cost that could have been avoided, before anyone noticed.

**9. Origin servers for the wrong design.** 29.8 Gbit/s ÷ (10 Gbit/s × 0.7) = 4.26, so **5 servers**.

**10. After the fix.**

- At 97.8%: 30.8 × 0.022 = **0.68 Gbit/s**.
- Per hour: 0.68 ÷ 8 = 0.085 GB/s × 3,600 = **306 GB**.
- × $0.05 = **about $15 an hour** (illustrative).
- That is about 44 times cheaper than $670 (illustrative).

**11. Storage.**

- All quality levels together: 5.0 + 3.0 + 1.4 + 0.8 + 0.4 = 10.6 Mbit/s.
- For a 9-minute video: 10.6 × 540 s = 5,724 Mbit = 715.5 MB.
- × 38,000 videos = **27.2 TB** of converted copies.
- Originals: 21 TB ÷ 38,000 = 553 MB each, about 8.2 Mbit/s source on average.
- Total **48 TB**.

**12. Error budget** (allowed failure time).

- 99.9% over 30 days: 0.001 × 30 × 24 × 60 = **43.2 minutes**.
- Eleven bad minutes = 11 ÷ 43.2 = **25%** of the month's budget.

## In plain English

The same idea is told using the lunch box carriers of Mumbai.

Think of Mumbai's dabbawalas (lunch box carriers). Every morning they carry thousands of tiffins (lunch boxes) from homes to offices. The system works because boxes are labelled by **where they go**: a station code, an office building, a floor. Thirty boxes for the same building travel with one carrier on one train.

Now imagine a new rule: every box must be labelled with the eater's **mobile number** instead, "for security". The boxes are just as safe. But no two labels match, so no two boxes can travel together.

Every box makes its own trip from home. The trains fill up, the platforms are blocked, and lunch arrives at four.

That is a per-user token in a cache key: good security, put on the wrong label.

The fix is to check the eater's number at the office door, and keep the place on the label. Where this example does not fit: a dabbawala cannot check a label without reading it, and after reading it he cannot forget it.

An edge server can. It reads the token, checks the signature, and then ignores the token on purpose when it chooses which stored copy to send.

## Edge cases and exceptions

These cases show where token checks and long cache times need care.

- **Personal replies must stay different in the key.** Sometimes a reply really is different for each user (where you stopped watching, a personal playlist with ads). Then keep that value in the cache key or, better, do not cache it at the edge. If you remove a value that changes the reply, one user gets another user's content.
- **Rarely watched videos** still miss at most edge sites, because nobody else near that site has watched them. The shield helps, but one viewer cannot create a hit.
- **A folder token can be shared** while it is valid. Someone can copy a cookie into a copycat tool and serve one video for six hours. A shorter end time and linking it to the session reduce this. Nothing removes it completely.
- **Cookies do not work in every player.** Some embedded players, smart TVs and apps keep their own cookies. So they need the query token as a backup, and the edge must remove that too.
- **Purges are not instant everywhere.** Something that must disappear in seconds needs the short master TTL, a list of cancelled tokens and a purge.
- **The `Referer` block** on the copycat is easy to fake and will stop working within a week. Checking the token at the edge is the real control.
- **`dl.chitra.app` has not changed.** MP4 downloads and the old embedded player still read straight from object storage, with no CDN, no shield and no hit-ratio alert. Nobody sees it because it is small today.
- **The conversion queue is a separate problem.** Fixing the CDN did nothing about double conversions, and a hit-ratio alert will never fire for it.

## How to use this in an interview

Use this section to practise explaining CDNs in an interview.

Weak video designs stop at "add a CDN". Strong candidates continue: what is the cache key, how do you control access without breaking it, what hit ratio do you expect, and what does a miss cost?

**Things to say:**

1. "Segments never change and have versioned paths, so they get a one-year TTL. Playlists get short TTLs."
2. "Access is checked at the edge: a folder token or signed cookie, checked and then removed, so the cache key is the path only."
3. "I would add an origin shield, so a popular segment costs one origin request, not one per edge site."
4. "Hit ratio is an SLI with an alert, for each rule. The maths: 30.8 Gbit/s at 95% is 1.5 Gbit/s at the origin. At 3% it is 30."

| Red flag | Strong answer |
|---|---|
| "Put a CDN in front and we're done." | "A CDN is only as good as its cache key. Segments are keyed by path, and I would check that two users' requests hit the same stored copy." |
| "Sign every segment URL per user for security." | "Signed per-user URLs give every viewer a private cache. I would use a folder token or signed cookie, checked at the edge and removed from the key." |
| "We'll watch requests served and latency." | "Request and byte hit ratio for each rule, origin egress, and rebuffer ratio, each with an alert." |

**Bar-raiser follow-up** (a harder question to test you). *"Your edge removes the token before looking in the cache. A paid video must only be seen by subscribers. What stops a non-subscriber from getting a cached paid segment?"*

**Answer:** The edge checks the token on every request, including cache hits, before it looks in the cache. It removes the token only after the check passes. So a request without a valid token for that folder gets a 403 and never reaches the cache.

Only `playback-api` creates the token, and only for users who are allowed. The token holds the video folder, an end time and a session, and is signed with a key that changes regularly. For stronger protection of paid content, add DRM.

The segments are encrypted, and the licence server (never cached) checks who is allowed. Caching encrypted segments is safe, because they are useless without a licence.

## Mini-challenges

Practise the video sums yourself before you open the answers.

> **Mini-challenge:** At 20:01 on Uthradom, 14,000 viewers watch at an average of 2.2 Mbit/s, and the CDN's request hit ratio is 3.2%. How much does the origin have to send, in Gbit/s? The origin uses 10 Gbit/s servers, which you want to run at no more than 70%. How many servers would the broken design need, and how many does Chitra have?

<details><summary>Answer</summary>

Edge egress is 14,000 × 2.2 Mbit/s = 30,800 Mbit/s = 30.8 Gbit/s.

With a 3.2% hit ratio, 96.8% comes from the origin: 30.8 × 0.968 = 29.8 Gbit/s.

At 70%, each 10 Gbit/s server carries 7 Gbit/s. 29.8 ÷ 7 = 4.26, so you need 5 servers. Chitra has 2 (20 Gbit/s maximum, about 19.2 in practice). That is why viewers saw buffering.

The better question is why you would need them at all. With the planned 95% hit ratio, the origin sends 30.8 × 0.05 = 1.54 Gbit/s. One server does that at 15% load. The correct cache key saves three servers and a much bigger bill.

</details>

> **Mini-challenge:** After Phase B, the practice test shows a 97.8% request hit ratio. Use the Onam peak of 30.8 Gbit/s at the edge. What is origin egress in Gbit/s? How many GB per hour is that, and what does an hour cost at $0.05 per GB (illustrative)? Compare it with the broken design's $670 an hour (illustrative).

<details><summary>Answer</summary>

Misses are 100 − 97.8 = 2.2% of traffic: 30.8 × 0.022 = 0.68 Gbit/s (0.6776).

Change to bytes: 0.68 Gbit/s ÷ 8 = 0.085 GB/s.

Over an hour: 0.085 × 3,600 = 306 GB.

Cost: 306 × $0.05 = about $15.30 an hour (illustrative).

The broken design moved 13,410 GB an hour for about $670 (illustrative). So the fix is about 44 times cheaper per hour for the same audience. Over a 30-hour festival weekend, that is about $460 instead of about $20,100 (illustrative). The origin now runs under 4% of its 20 Gbit/s maximum instead of over 100%.

</details>

> **Mini-challenge:** Pavitra asks whether 2-second segments would make videos start faster. At the Onam peak of 14,000 viewers, how many segment requests per second would 2-second segments create, compared with 4-second ones? The GOP stays at 2 seconds. What else must change in the video encoding, if anything? What would you measure before changing all videos?

<details><summary>Answer</summary>

Each viewer gets one segment per segment length.

With 4-second segments: 14,000 ÷ 4 = 3,500 requests a second.

With 2-second segments: 14,000 ÷ 2 = 7,000 requests a second. That is twice the requests for the same data.

Each segment must start with an IDR frame, so the segment length must be a multiple of the GOP. With today's 2-second GOP, 2-second segments still work (one GOP per segment). To go shorter, you would need a shorter GOP, which makes compression worse.

Before you change, check that videos really start faster (measure start time p95 for each quality level). Check that the CDN's price per request and the origin's requests on misses are acceptable at twice the number. And check that player buffer settings are adjusted for shorter segments.

</details>

## Check your understanding

1. **What does Front Door's "Use Query String" caching mode do, and why did it break Chitra's cache?**

<details><summary>Answer</summary>

It caches every different address, including the query string, as a separate item. Chitra's segment addresses had a token for each user and session in the query string. So every viewer's request for the same segment was a different address and a different stored item.

The request hit ratio fell to 3.2%, and almost every segment request went to the origin.

</details>

2. **What does an origin shield do that 200 independent edge caches can't?**

<details><summary>Answer</summary>

Each edge site has its own cache. So a new popular segment can miss once at every site and cause 200 origin requests. A shield is a shared cache in front of the origin that joins those misses, so as few as one request per file reaches the origin.

It matters most for viral or live content, where every site wants the same new file at once.

</details>

3. **What happens if Chitra re-encodes a video into the same `p1` path while segments are cached with `max-age=31536000, immutable`?**

<details><summary>Answer</summary>

Edges and players keep sending the old files for up to a year, and `immutable` tells clients not to check again. Some viewers might get old segments mixed with new playlists, and see glitches. That is why a new conversion must use a new `p2` path with a new master playlist.

Only the master's 5-minute TTL decides when players switch. If you overwrite in place, you need a purge.

</details>

4. **What happens if the edge strips the token from playlist requests, but `playback-api` still rewrites each viewer's media playlist with their own token inside it?**

<details><summary>Answer</summary>

The first viewer's personal playlist is cached under the plain path and sent to everyone else. So every later viewer gets segment addresses with the first viewer's token. Access control is broken: one person's token now works for everyone until it ends.

Once the cache key ignores the token, playlists must be the same for all viewers. That is why Phase B stops rewriting them.

</details>

5. **A creator wants to send a one-off private download link for a 3 GB original to their editor. Signed URL or signed cookie? Why?**

<details><summary>Answer</summary>

A signed URL. It is one file for one person. There is nothing to share in a cache and no reason to cover a whole folder.

A signed URL needs no cookie support from the editor's browser or download tool. It works when pasted anywhere, and can end after a few hours. Signed cookies are better when one pass must cover many files, like all the segments of a video.

</details>

6. **For a TV app showing 90-minute films, would you choose 4-second or 6-second segments? Why?**

<details><summary>Answer</summary>

Six seconds, which Apple recommends. TV viewers watch for a long time, so start time and quality changes matter less than the number of requests and good compression. 6-second segments need a third fewer segment requests than 4-second ones (viewers ÷ 6 instead of ÷ 4) and compress a little better.

Four seconds suits short videos on phones, where a fast start keeps people watching.

</details>

7. **A 720p rung is 3.0 Mbit/s with 4-second segments. How big is each segment, and how many segments does a 9-minute video have per rung?**

<details><summary>Answer</summary>

Segment size = 3.0 Mbit/s × 4 s = 12 Mbit, and 12 ÷ 8 = 1.5 MB.

A 9-minute video is 540 seconds. 540 ÷ 4 = 135 segments per quality level.

Across five levels that is 675 segment files, plus one init segment (a small setup file) per level and six playlists. All of them should use one folder token.

</details>

8. **Playback availability has a 99.9% SLO over 30 days. How many minutes of budget is that, and what share did Onam's 11 bad minutes use?**

<details><summary>Answer</summary>

A 30-day month has 30 × 24 × 60 = 43,200 minutes.

The budget is 0.1% of that: 43,200 × 0.001 = 43.2 minutes.

Eleven bad minutes is 11 ÷ 43.2 = 25.5%. That is about a quarter of the month's budget in one evening. It is a good reason to stop risky changes to the playback path until the next month.

</details>

## Key takeaways

- **The cache key decides the bill.** It should contain exactly what changes the reply, and nothing else.
- **Check the token at the edge, then remove it before looking in the cache.** Security and cache identity are separate questions.
- **Use folder tokens or signed cookies for HLS.** One pass covers every playlist and segment of a video. Signed URLs suit single files.
- **Shield the origin.** Each edge site caches on its own. A shield turns their misses into one request.
- **Never change a segment at a versioned path.** A one-year TTL is safe when "fix" means "new address".
- **Hit ratio is an SLI.** Put it on the main screen with an alert, and test that two users' requests hit the same stored copy.
- **Edge settings are code.** Review them, test them with more than three users, and release them in stages.

## What next?

- **Next:** [Chapter 3 · Utsav, three times over](#sc-s2-c3). It has a festival of 2,600 films, a queue that gives every 4K job to three workers, and a view counter that locks the whole API.
- **Deep dive:**
  - [CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door): a full table of cache rules for video.
  - [Where to cache: the layers](#sd-caching/h-2-where-to-cache-the-layers): browser, edge, shield, application and database caches.
  - [CDN cutover drops the image hit ratio to 40 percent](#perf-m10/h-q488-cdn-cutover-drops-the-image-hit-ratio-to-40-percent): the same kind of bug, in a war room.
  - [Worked estimate: video uploads, storage and egress](#sd-numbers/h-worked-estimate-2-video-uploads-storage-and-egress): the maths behind section 1.
- **Challenge the team:**
  - Your hit ratio is 97.8%, but most of your bill still comes from the many videos watched only once per edge site. What would you change, and what would it cost?
  - Say a token for a paid video is leaked to a piracy site. How fast can you stop it at the edge without clearing the cache for paying viewers?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [Series map](#sc-story)

## Sources

- Apple, HLS Authoring Specification for Apple Devices (6-second target durations; IDR every 2 seconds; segments start with an IDR): https://developer.apple.com/documentation/http-live-streaming/hls-authoring-specification-for-apple-devices
- RFC 8246, HTTP Immutable Responses (`Cache-Control: max-age=31536000, immutable`): https://www.rfc-editor.org/rfc/rfc8246
- Azure Front Door caching (query-string caching modes; per-edge caches; `X-Cache: TCP_HIT` and `TCP_MISS`): https://learn.microsoft.com/en-us/azure/frontdoor/front-door-caching
- Amazon CloudFront Origin Shield (consolidated requests; when it fits and when it doesn't): https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/origin-shield.html
- Amazon CloudFront, choosing between signed URLs and signed cookies (signed cookies for all files of an HLS video): https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-choosing-signed-urls-cookies.html
- Amazon CloudFront, understanding the cache key (include only values that change the response): https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/understanding-the-cache-key.html
- Meta Engineering, "Under the hood: Broadcasting live video to millions" (2015; edge and origin request coalescing): https://engineering.fb.com/2015/12/03/ios/under-the-hood-broadcasting-live-video-to-millions/
- Cloudflare, details of the 2 July 2019 outage (a global edge rule without staged rollout): https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/
