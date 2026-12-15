---
title: Chitra · Ch 2 · The token that ate the cache
track: The Scale Chronicles
date: 2026-12-15
summary: An Onam cooking video goes viral sixteen days after Chitra launches its CDN, and a per-user token in every segment URL turns 14,000 viewers into 14,000 private caches, so the hit ratio is 3.2%, the origin melts at 20 Gbit/s and the fix is to authenticate at the edge and keep the cache key honest.
---

## In short

Chitra now streams adaptive-bitrate HLS through a CDN. To stop a scraper site hotlinking its videos, every segment URL carries a per-user, per-session token in the query string. Sixteen days ago a new CDN route was set to "cache on the full URL, including the query string". Nobody noticed that this made every viewer's copy of every segment a different cache object, because the dashboard showed "requests served", not hit ratio. On Onam eve a film star shares Vasanth's sadya video to 11 million followers. 14,000 people watch at once, the CDN hits on 3.2% of requests, and 29.8 Gbit/s of demand lands on an origin that tops out at 20. Rebuffering hits 18.4%. The fix: ignore the query string for segments within minutes, then validate tokens at the edge and strip them before the cache lookup, add an origin shield, and make segments immutable with a one-year TTL.

| Scale card | Value |
|---|---|
| Users | 210,000 registered, 140,000 daily active |
| Peak RPS | about 4,590 (3,640 at the edge, 950 app) |
| Data size | 48 TB of video, 40 GB database |
| Latency target | API p99 400 ms; video start p95 2.5 s; rebuffer under 1% |
| Monthly cost | $38,000 (illustrative) |

**You'll learn:**

- how an HLS ladder turns concurrent viewers into segment requests per second and Gbit/s of egress;
- why the cache key, not the CDN, decides your hit ratio and your bill;
- how to read a CDN incident: hit ratio, `X-Cache`, distinct URLs per path, origin NIC graphs;
- token authentication at the edge with a clean cache key, using path-scoped tokens or signed cookies;
- what an origin shield does, and why immutable versioned segments can be cached for a year;
- why hit ratio must be a service level indicator with an alert, not a number nobody looks at.

> **Related tracks:** [CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door) · [CDNs and the edge](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer) · [Where to cache: the layers](#sd-caching/h-2-where-to-cache-the-layers)

## Previously on Chitra

The breakfast show in [Chapter 1](#sc-s2-c1) was survived the hard way: MP4 capped at 720p overnight, a second VM rented, and Murali watching the egress graph until noon. Then came five months of building. Video moved to an HLS ladder: CMAF segments of 4 seconds with a 2-second GOP. Uploads now feed a managed queue, `transcode-jobs`, drained by six `tx-worker` VMs. A Postgres read replica and a Redis cache, `chitra-cache`, took the metadata load. Progressive MP4 lives on at `dl.chitra.app` for downloads and old embeds, untouched since Chapter 1. And sixteen days ago Chitra launched its first CDN, CDN-A, in front of `media.chitra.app`. Murali is full-time now. Sharada's debt jar is two-thirds full. Pavitra's notebook is on page 41.

## 1 · The scene and the scale numbers

**Thursday, 19:30 IST. Uthradom, the eve of Thiruvonam. Year 1, late August. The Indiranagar flat.**

The dining table is covered in banana leaves. Vasanth, in Bengaluru for a creator meet-up, cooked lunch for the team: a full sadya, twenty-six dishes, two kinds of payasam. The leftovers are still there. So is the camera rig, because he filmed it all, and video `88213`, "Onam Sadya: 26 dishes, one kitchen", went up on Wednesday night.

Gokul is lying on the floor in what he calls "a post-payasam state". Sharada is answering creator emails. Raghunath is explaining to Pavitra why broadcasters call a two-second freeze "dead air" and treat it like a fire. Murali is on the balcony, on a call with his mother about tomorrow's lunch.

At 19:30, a Malayalam film star shares `88213` with her 11 million followers. "This is what Onam tastes like. Watch till the end." Nobody in the flat sees it. The graphs see it.

| Metric | Value |
|---|---|
| Registered users / DAU | 210,000 (95,000 a week ago) / 140,000 |
| Peak concurrent viewers | **14,000**, of whom 9,800 are on `88213` |
| Video starts | 70 a second |
| Edge RPS | segments 3,500 (14,000 viewers ÷ 4 s) + manifests 140 (70 starts × 2) = **3,640** |
| App RPS | **950**: home, search, video JSON, likes, comments, view pings |
| Total | **about 4,590 RPS** |
| Read/write (API) | 97:3 |
| Segment sizes | 1080p 2.5 MB, 720p 1.5 MB, average delivered 1.1 MB |
| Edge egress | 14,000 × 2.2 Mbit/s = **30.8 Gbit/s** |
| Origin | `media-origin`: 2 nginx VMs × 10 Gbit/s NICs = **20 Gbit/s ceiling**, in front of object storage |
| Storage | 38,000 videos × 9 min average: renditions 27 TB + originals 21 TB = **48 TB**. Database 40 GB. |
| SLOs | API p50/p95/p99 60/180/400 ms; start time p95 2.5 s; rebuffer ratio under 1%; playback availability **99.9%** (43.2 minutes of budget per 30 days) |
| Team | 9 |
| Monthly cost (budget) | CDN $14K + compute $9K + storage $5K + origin egress $3K + DB and cache $4K + other $3K = **$38K** (illustrative) |

The VOD ladder, every rung H.264/AAC in CMAF fMP4, 4-second segments, 2-second GOP:

| Rung | Bitrate | Segment size (4 s) |
|---|---|---|
| 1080p | 5.0 Mbit/s | 2.5 MB |
| 720p | 3.0 Mbit/s | 1.5 MB |
| 480p | 1.4 Mbit/s | 0.7 MB |
| 360p | 0.8 Mbit/s | 0.4 MB |
| 240p | 0.4 Mbit/s | 0.2 MB |

Chitra's audience is mostly on phones, so the average delivered bitrate is 2.2 Mbit/s, between 480p and 720p.

The CDN plan, written by Sharada in July, assumed a **95% hit ratio**. At 30.8 Gbit/s of edge egress, that means 30.8 × 0.05 = **1.54 Gbit/s** reaches the origin: 8% of its 20 Gbit/s ceiling. A comfortable margin.

**The business goal** is simple. Onam is Chitra's first festival with real reach. Gokul has three regional brands asking about sponsored recipe series, and all three are watching `88213`'s view count. "Views are the pitch deck," he says from the floor. "Every rebuffer is a brand leaving."

## 2 · The architecture before it breaks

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

1. The player calls `GET /api/videos/88213/play` on `playback-api`, which reads video metadata from `chitra-cache` (falling back to the Postgres replica).
2. `playback-api` fetches the master playlist and media playlists, and **rewrites every URI** in them, appending `?t=<HMAC(user|video|exp)>&e=<exp>`. The token is per user and per session, valid for 6 hours.
3. The player requests the master from `media.chitra.app`, served through CDN-A. It picks a rung and fetches that media playlist.
4. Every 4 seconds of playback, the player fetches the next segment, for example `/v/88213/720p/seg_00042.m4s?t=9f3c…&e=1756…`.
5. CDN-A looks up its cache using the **full URL, including the query string**. On a miss, it fetches from `media-origin`.
6. `media-origin` (nginx) validates the HMAC and expiry, then reads the segment from object storage and returns it.

The naive rewrite in `playback-api`:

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

And the route that CDN-A was given on 12 August (Front Door-style property names; shape only, check the current docs):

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

In Front Door's terms, **Use Query String** means each unique URL, including its query string, is cached as a separate asset. The other modes are **Ignore Query String**, and (on Standard and Premium) **Ignore Specified** or **Include Specified** query parameters. Other CDNs differ: CloudFront's default cache key is the domain plus the path, with query strings, headers and cookies left out unless you add them, and its documentation warns that per-user values in the key lower the hit ratio.

Here is what "use the query string" does to one segment, drawn in Pavitra's notebook later that night:

```text
Same bytes, different keys
  /v/88213/720p/seg_00042.m4s?t=9f3c..&e=1756..  -> MISS
  /v/88213/720p/seg_00042.m4s?t=a71d..&e=1756..  -> MISS
  /v/88213/720p/seg_00042.m4s?t=04be..&e=1756..  -> MISS
  ... one cache object per viewer, per edge site
  9,713 requests for this path: 9,412 distinct keys
```

## 3 · The mistake and the war room

### The mistake

Two good decisions met each other.

- **In July, Sharada added per-user tokens** because a scraper site was embedding Chitra's videos and pocketing ad money while Chitra paid the bandwidth. Signing every URI stopped it within a day. It was the right call for the problem in front of her.
- **On 12 August, Pavitra created the CDN route.** The CDN's setup guide she followed recommended caching on the full URL "for endpoints with query parameters". For an API that returns different results for `?page=2`, that advice is correct. For segments whose bytes never change but whose URLs carry a personal token, it means every viewer gets a private copy.

Staging had three test users, so the hit ratio there looked like a rounding error. The CDN's default dashboard tile showed "requests served", which went up and to the right. Hit ratio was one click deeper. Nobody clicked. For sixteen days, traffic averaged under a thousand concurrent viewers, and the origin carried the misses without complaint.

The system allowed it: no hit-ratio alert, no test that compared distinct cache keys with distinct paths, and no review of CDN configuration as code.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 19:30:00 | A Malayalam film star (11M followers) shares `88213`. |
| 19:42:00 | 8,000 concurrent viewers. Edge egress 17.6 Gbit/s. |
| 19:51:00 | Both `media-origin` NICs at 95%. |
| 19:53:10 | Alert: `media-origin egress > 9 Gbit/s per node for 2m`. PagerDuty fires to Murali on the balcony. |
| 19:55:00 | Rebuffer ratio 9.1%. Origin time to first byte p99 6.8 s. |
| 20:01:00 | 14,000 concurrent. Rebuffer **18.4%**. Start failures 7%. |
| 20:02:30 | **CEO interruption.** Gokul forwards Amma's screenshot: a spinning wheel over the payasam. "Is it buffering? Then it's broken. And the cost dashboard says $670 an hour?!" (illustrative) |
| 20:04:00 | Vasanth posts: "Chitra, my sadya is stuck at the pappadam." |
| 20:05:00 | War room opens in `#inc-onam-origin`. Murali is incident commander. |
| 20:09:00 | Root cause found in CDN logs. |
| 20:12:00 | Phase A: segment route set to ignore the query string. |
| 20:18:00 | Hit ratio 91%. Origin 3.1 Gbit/s. |
| 20:26:00 | Rebuffer 0.9%. |
| 20:40:00 | Origin shield on. Hit ratio 97%. |
| 20:45:00 | Murali: "We weren't running a CDN. We were running a very expensive way to say 'MISS' in 200 cities." |

**Impact:** 37 minutes degraded (19:53 to 20:26 at the origin, viewers recovering by 20:30), about 14,000 viewers affected, and 11 minutes of the playback SLO's 43.2-minute monthly budget burned: a quarter of the month, in one evening.

### The war room

```plaintext
#inc-onam-origin                                          Thursday, Uthradom

[PagerDuty] TRIGGERED  INC-0117  media-origin egress > 9 Gbit/s per node for 2m
  service:  media-origin (2 nodes)        urgency: high
  value:    9.6 Gbit/s, 9.5 Gbit/s         threshold: 9.0
  assigned: murali.gowda                  19:53:10 IST
  [Acknowledge]  [Resolve]

murali.gowda     19:54  ack. on it. origin NICs pinned. who's on the CDN dashboard
pavitra.joshi    19:54  me. requests served is way up. like 40x yesterday. looks healthy?
murali.gowda     19:55  requests served isn't health. QoE panel please
sharada.pillai   19:56  rebuffer 9.1% and climbing. 88213 is going viral. film star share
raghunath.s      19:57  9 Gbit/s per origin node for 8,000 viewers means the CDN is
                        passing nearly everything through. that's not a CDN, that's a pipe
murali.gowda     19:58  pavitra: hit ratio panel. not requests. hit ratio.
pavitra.joshi    19:59  ...3.2%. byte hit ratio 3.4%. 16-day average 4.1%
pavitra.joshi    19:59  oh no
murali.gowda     20:00  ok. not blaming anyone, collecting facts. something makes every
                        request unique. raghunath, sharada: what's in the URL
gokul.sharma     20:02  [image: amma-payasam-spinner.jpg]
gokul.sharma     20:02  Is it buffering? Then it's broken. And the cost dashboard says
                        $670 an hour?! (illustrative) Three brands are watching this video.
murali.gowda     20:03  gokul: we know, 15 min to first fix. please don't post yet.
gokul.sharma     20:03  Amma is not a brand but she is very upset
sharada.pillai   20:04  the queue is also on fire btw. transcode-jobs depth 2,340,
                        oldest 3h10m. creators posting "still processing"
murali.gowda     20:05  noted. separate thread. is the queue in the playback path?
raghunath.s      20:05  no. 88213 was published yesterday. its segments exist.
murali.gowda     20:05  then park it. war room is #inc-onam-origin, I'm IC, sharada comms
pavitra.joshi    20:08  CDN logs for one segment path, last 5 min:
                        /v/88213/720p/seg_00042.m4s  distinct full URLs 9,412  MISS 96.9%
raghunath.s      20:09  9,412 URLs for one file. the token is in the cache key.
pavitra.joshi    20:09  the route is UseQueryString. I set that. the guide said to.
raghunath.s      20:09  the guide was right for APIs. our token made a public file look
                        personal. the system let a sensible setting do this. fix now, talk later
murali.gowda     20:10  proposal: segment route -> ignore query string. side effect?
sharada.pillai   20:10  hits stop checking tokens. hotlinkers can fetch cached segments
                        if they know the path. for one night I'll take it
murali.gowda     20:11  approved. pavitra, you make the change, raghunath reviews. go.
pavitra.joshi    20:12  deployed to media-segments route. propagating
murali.gowda     20:18  hit ratio 91%. origin 3.1 Gbit/s. rebuffer 4.2% and falling
gokul.sharma     20:19  Amma says the pappadam moved
murali.gowda     20:26  rebuffer 0.9%. next: shield, cache-control, alerts
murali.gowda     20:45  for the post-mortem: we weren't running a CDN. we were running a
                        very expensive way to say "MISS" in 200 cities.
```

## 4 · Live debugging

**19:54 to 20:12.** Murali's rule: start at what the viewer feels, then walk the bytes backwards.

### Step 1 · Quality of experience: where is it buffering?

```plaintext
QoE · last 15 min · all players              20:00
  rebuffer ratio        18.4%      (SLO < 1%)
  start time p95        7.9 s      (SLO 2.5 s)
  start failures        7.0%
  by region             south 18.9%  west 18.1%  north 17.6%  east 18.8%
  by CDN edge site      top 10 sites all 17-20%
  by rung               1080p 21%  720p 19%  480p 17%  360p 16%
```

Buffering is the same everywhere: every region, every edge site, every rung. That rules out a single bad edge site or a regional ISP problem. Something shared by all of them is slow, and the thing everyone shares is the origin.

### Step 2 · The CDN's own scorecard

```plaintext
CDN-A · media.chitra.app · route media-segments          20:00
  requests served        3,640/s       (dashboard default tile)
  request hit ratio      3.2%
  byte hit ratio         3.4%
  16-day average         4.1%
  origin fetches         3,523/s
```

A CDN in front of public video segments should hit on more than 90% of requests. Chitra's has been hitting on about 4% since the day it launched. At 900 viewers that cost money nobody saw yet. At 14,000 viewers it costs the origin.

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

`txkB/s` of 1,190,000 kB/s is 1.19 GB/s, or about **9.5 to 9.6 Gbit/s**: a 10 Gbit/s NIC, flat out. The second node shows the same. 31,240 active connections, nearly all in "Writing": nginx is not slow to think, it is slow to send, because the wire is full. Time to first byte p99 is 6.8 s, because every response waits its turn on the NIC.

### Step 4 · Why is every request a miss?

Pavitra queries the CDN access logs for the last five minutes, grouping one popular segment by path and by full URL:

```plaintext
cdn_logs | where path == "/v/88213/720p/seg_00042.m4s" and ts > ago(5m)
         | summarize requests=count(), distinct_full_urls=dcount(url),
                     miss_pct=100.0*countif(cache_status=="MISS")/count()

path=/v/88213/720p/seg_00042.m4s   requests=9,713   distinct_full_urls=9,412
                                   cache_status=MISS 96.9%
```

And one request from her own phone, twice in a row:

```bash
$ curl -sI "https://media.chitra.app/v/88213/720p/seg_00042.m4s?t=9f3c…&e=1756…" | grep -i x-cache
X-Cache: TCP_MISS
$ curl -sI "https://media.chitra.app/v/88213/720p/seg_00042.m4s?t=9f3c…&e=1756…" | grep -i x-cache
X-Cache: TCP_HIT
$ curl -sI "https://media.chitra.app/v/88213/720p/seg_00042.m4s?t=a71d…&e=1756…" | grep -i x-cache
X-Cache: TCP_MISS        # same file, a colleague's token
```

The same URL hits the second time. The same file with a different token misses. That is the whole incident in three lines. The 3.2% of hits that do happen are viewers re-requesting their own segments: switching rungs and back, seeking backwards, or a player retry, all with the same token at the same edge site.

### Step 5 · The configuration

```bash
$ cdnctl route show media-segments --profile cdn-a | grep -i query
  queryStringCachingBehavior: UseQueryString
```

There it is. In Front Door's documentation, **Use Query String** caches each unique URL, query string included, as a separate asset. Every viewer's token makes a unique URL.

> **Wait, why this?** *"Why not just drop the tokens entirely? Ninety-eight per cent of our videos are public anyway."* — Pavitra
>
> **Reasoning and trade-offs** (Sharada and Raghunath):
> - **What the token protects.** Not secrecy: the videos are public. The token protects the *bill*. Without it, any site can embed `media.chitra.app` segments and Chitra pays the egress while the scraper keeps the ad money, which is exactly what happened in July.
> - **The real fault is the key, not the token.** A token can be checked at the edge and then ignored for caching. Authentication and cache identity are separate questions; the bug was letting one answer both.
> - **Latency.** Edge validation of an HMAC is microseconds. Dropping the token saves nothing a viewer would notice.
> - **Operations.** Tokens add key management, rotation and an expiry policy. Dropping them removes that work and one failure mode (a mis-rotated key black-screens everyone).
> - **Failure modes without tokens.** Hotlinking returns, and so do deep-link scrapers who mirror whole videos, at your expense.
> - *When the alternative would win:* if your CDN contract is flat-rate (bandwidth does not cost you per byte), the content is truly public and you don't mind others embedding it, dropping tokens is simpler and perfectly reasonable. Chitra pays per gigabyte, so it keeps the token and fixes the key.

### Red herring: the transcode queue

At 20:04 Sharada spotted a second fire: `transcode-jobs` depth 2,340, the oldest message 3 hours 10 minutes old, and creators posting "my video is still processing". It is Onam; dozens of copycat sadya videos are being uploaded. It looked like part of the same incident: "everything video is broken".

Murali asked one question: is the queue in the playback path?

```bash
$ chitra-admin video 88213 --status
video_id=88213  status=ready  published=Wed 21:14  pipeline=p1  rungs=5/5
$ curl -sI "https://storage.internal/chitra-media/v/88213/720p/seg_00042.m4s" | head -1
HTTP/1.1 200 OK
```

- `88213` was published on Wednesday and is fully transcoded. Its segments exist in storage.
- The buffering is on a finished video, and the transcode workers are not in the playback path at all: players read from the CDN, the CDN reads from `media-origin`, and `media-origin` reads from storage.
- Draining the queue faster would not have moved a single byte to a single viewer.

**Ruled out** for this incident. The queue's backlog is real, though: Murali opens a separate ticket, `transcode-jobs: depth and age during Onam`, and Pavitra notes on page 44 that the queue's visibility timeout is the 20 minutes she set during the migration ("1080p p99 is 14 minutes, so 20 is p99 plus 40%"). Nobody reads the ticket closely. (Read it closely in the cliffhanger.)

### The root cause

**The segment route cached on the full URL, and every URL carried a per-user, per-session token. So each viewer, at each edge site, had a private cache. 96.8% of segment requests went to the origin, and the origin's 20 Gbit/s ceiling became the viewers' ceiling.**

Origin demand at 20:01, by source:

| Source | Gbit/s |
|---|---|
| Misses caused by per-user cache keys | 28.9 |
| True cold misses (first request for a segment at an edge site) | 0.6 |
| Manifests (personalised, so always misses) | 0.3 |
| **Total demand** | **29.8** |

```mermaid
pie title Origin demand at 20:01, Gbit/s
  "Per-user key misses" : 28.9
  "True cold misses" : 0.6
  "Manifests" : 0.3
```

Demand was 29.8 Gbit/s. Supply was 20 Gbit/s at most, and about 19.2 in practice (two NICs at 96%). The missing third became queueing at the origin, then rebuffering at the player.

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 20:12 | Segment route (`*.m4s`, `init.mp4`): **ignore query string** | Segments are no longer token-checked on hits. A hotlinker who knows a path can fetch cached segments. |
| 20:20 | Turn on CDN-A's tiered cache (origin shield) in the origin's region. Check what your CDN offers: CloudFront calls this Origin Shield. | A shield fee, and one more hop on every miss. |
| 20:25 | `Cache-Control: public, max-age=31536000, immutable` on segments; VOD media playlists `max-age=86400`; master playlists `max-age=300` | A bad segment can never be fixed in place. Fixing it means a new path. |
| 20:40 | Block the scraper site's `Referer` at the edge | Trivially spoofable; buys a week at most. |
| 21:30 | Alerts: request hit ratio under 85% for 10 minutes; origin egress over 5 Gbit/s | Tuning noise for a fortnight. |

The headers, set at `media-origin` so every cache along the way sees them:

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

`immutable` (RFC 8246) tells caches the origin will not change the representation during its freshness lifetime, so clients should not even send conditional revalidation requests. The RFC's own example is `max-age=31536000, immutable`: one year.

Within six minutes of the route change, the hit ratio climbed from 3.2% to 91% as each edge site filled. With the shield on, it reached 97%.

### Phase B · The permanent fix

Two weeks of work after Onam, with Raghunath as design lead and Pavitra as owner of the CDN configuration, now in Git.

**Design goals:**

1. The cache key contains exactly what changes the response, and nothing else.
2. Authentication happens at the edge, on every request, hit or miss.
3. The origin accepts traffic only from the CDN.
4. Identical misses from many edge sites collapse into one origin fetch.
5. Segments are immutable: "fix" always means "new URL".
6. Hit ratio is a service level indicator with an alert, per route.

**1. Edge token authentication with a clean cache key.**

The token becomes a **path-scoped** HMAC over `path_prefix=/v/88213/ | exp | session_id | kid`. One token covers every playlist and segment of one video, for one session.

- **Web players** receive it as a cookie scoped to `/v/88213/` on the `chitra.app` domain, so the browser sends it with every segment request automatically. This is the signed-cookie idea: CloudFront's own guidance is to use signed cookies to give access to all of the files of an HLS video, and signed URLs for single files.
- **App players** use a request hook in the player's HTTP loader to append `?t=` to every request.
- The edge validates the token, then **strips it before the cache lookup**. The cache key is the path only.
- Playlists are no longer rewritten per viewer. They are identical for everyone, so they cache too.
- Key rotation: two active keys, selected by `kid`, so a new key can be introduced before the old one is retired.

Minting, in `playback-api`:

```python
# playback/tokens.py
def mint(video_id: int, session_id: str, kid: str = ACTIVE_KID, ttl: int = 6 * 3600) -> str:
    exp = int(time.time()) + ttl
    prefix = f"/v/{video_id}/"
    msg = f"{prefix}|{exp}|{session_id}|{kid}".encode()
    sig = hmac.new(KEYS[kid], msg, hashlib.sha256).hexdigest()[:32]
    return f"{kid}.{exp}.{session_id}.{sig}"      # covers every file under the prefix
```

Validation at the edge (CDN-A runs small functions at its edge sites; shape only, check what your CDN offers for edge token authentication):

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

> **Wait, why this?** *"Why signed cookies or an edge-validated token, and not signed segment URLs like the CDN docs show?"* — Raghunath, playing devil's advocate
>
> **Reasoning and trade-offs** (Raghunath, answering himself, then Pavitra):
> - **Signed URLs make every URL unique.** A signature per file per viewer is exactly tonight's bug, unless the edge strips it, in which case you have built edge token validation anyway.
> - **Coverage.** A video has a master, five media playlists and about 135 segments per rung for a 9-minute film. A cookie or token scoped to `/v/88213/` covers all of them with one credential, and playlists no longer need rewriting per viewer.
> - **Latency.** Both are validated at the edge in microseconds; neither adds a round trip.
> - **Failure modes.** Cookies fail in some embedded players, smart-TV stacks and native clients that keep their own cookie stores, so apps need the query-token fallback. A path-scoped token can be shared for its lifetime; keep it to one video and a few hours.
> - **Cost and operations.** Signed URLs need no client cooperation; cookies need a domain plan (`chitra.app` cookies reach `media.chitra.app`) and care with third-party embeds.
> - *When the alternative would win:* signed URLs are the right tool for single, rarely shared files, such as a one-off download link for a creator's original, where there is one file, one user and nothing to share a cache with.

**2. Origin protection and an origin shield.**

- `media-origin` accepts only CDN traffic: requests must carry a shared secret header that the CDN adds, and the origin sits behind a private link where the CDN supports one. Direct hits on `media-origin` get a 403.
- An origin shield in the origin's region sits between the edge sites and the origin. Each edge site keeps its own cache, so 200 edge sites can each miss the same segment once; the shield consolidates those misses so that, as CloudFront puts it, as few as one request reaches the origin. Meta described the same idea for live video in 2015: request coalescing at the edge and again at the origin cache, which kept about 98% of segment requests at the edge.

**3. Immutable, versioned paths.**

`/v/{videoId}/p{pipelineVersion}/{rung}/seg_{n:05}.m4s`, for example `/v/88213/p1/720p/seg_00042.m4s`. A re-encode writes a new `p2` tree and a new master pointing at it. Nothing is ever overwritten, so a one-year TTL is safe. Takedowns use a purge, which is the scalpel, not the everyday tool.

**4. The TTL table.**

| Object | TTL | Why |
|---|---|---|
| Segments and init segments | 1 year, `immutable` | Bytes never change at a given path |
| VOD media playlists | 1 day | Stable once published, but cheap to refresh |
| Master playlists | 5 minutes | Where a re-encode or a takedown takes effect |
| Thumbnails | 1 day, versioned filenames | Creators change them; the filename changes too |

**5. Hit ratio as a service level indicator.** Request and byte hit ratio per route, per CDN, with a burn-rate alert, on the main dashboard instead of "requests served". A synthetic check, every five minutes, fetches the same segment with two different tokens and fails if the second is a `TCP_MISS` at the same edge site.

**6. CDN configuration as code.** Routes, rules and TTLs live in Git with review. One edge rule reaches every viewer at once: Cloudflare's 2 July 2019 outage, when a single WAF rule pushed globally without a staged rollout exhausted CPU across its HTTP proxies for 27 minutes, is the public reminder. Chitra's CDN changes now roll out to one edge region first.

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

`dl.chitra.app` is on the diagram because Raghunath insisted on drawing everything that serves bytes. Nobody had time to move it behind CDN-A. It still serves downloads and the old embed player straight from object storage. Pavitra writes it on page 52, under "later".

How a segment request flows now, including the miss that the shield absorbs:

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

**Rehearsal, two weeks later:** 20,000 synthetic viewers across six regions, with a realistic mix of rungs, seeks and new starts.

- Request hit ratio **97.8%**; byte hit ratio 98.4%.
- Scaled to the Onam peak of 14,000 viewers, origin egress would be 30.8 × 0.022 = **0.68 Gbit/s**; at the full 20,000 synthetic viewers the measured origin egress was 0.97 Gbit/s, under 5% of its ceiling.
- Start time p95 **1.9 s**; rebuffer **0.5%**.
- The synthetic two-token check passed every five minutes for the whole run.

Gokul reads the results twice. "So the same CDN, the same origin, the same video. And one setting."

Raghunath: "One setting and one token. In broadcast we had a saying: the transmitter is never the problem. It's always the patch cable."

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why pay for an origin shield on top of a CDN we already pay for?

*Asked by Gokul, looking at the shield fee.*

**Reasoning and trade-offs:** Each edge site keeps its own cache. With 200 edge sites, a new segment of a viral video can miss 200 times, once per site, and each miss is a full fetch from the origin. A shield is one more cache layer in front of the origin that collapses those 200 misses to about one origin request per object. For video, where every new segment of a hot video is requested by every edge site within seconds, that is the difference between the origin seeing 200 requests and seeing one. The costs are a fee, one extra hop of latency on misses (tens of milliseconds, invisible against a 4-second segment), and one more component that can fail. A shield pays for itself when the origin is expensive: per-gigabyte egress, just-in-time packaging, or a small origin fleet. Skip it when content has low cacheability (personalised responses, one-off files), where the shield adds a hop and a fee and collapses nothing.

### Q2. Isn't a one-year immutable TTL dangerous? What if we ship a broken segment?

*Asked by Murali, who has been burned by long TTLs before.*

**Reasoning and trade-offs:** It is dangerous only if you overwrite files in place. With versioned paths, a fix is a new `p2` tree plus a new master, and the master's 5-minute TTL means players pick up the fix within minutes; the broken `p1` segments simply stop being requested and age out. `immutable` saves every client a revalidation round trip on every segment, which at 3,500 segment requests a second is real load and real latency. For urgent removal (a takedown notice, a privacy request), a purge clears the path from every edge, and the master's short TTL stops new sessions finding it. The failure mode is a team that forgets the rule and overwrites `p1` "just this once". Short TTLs win where the response genuinely changes at the same URL: live playlists, which change every segment and want seconds, and master playlists, which want minutes.

### Q3. Why 4-second segments? Apple's guidance says 6.

*Asked by Pavitra, who read the HLS authoring specification on the bus.*

**Reasoning and trade-offs:** Request rate is inversely proportional to segment length. At 14,000 viewers, 4-second segments mean 3,500 requests a second; 2-second segments would mean 7,000, and 6-second segments about 2,333. Shorter segments start faster and switch rungs faster, because a player can change bitrate only at a segment boundary and needs a few segments buffered to start. Segments must start with an IDR frame, and Apple's specification suggests an IDR every 2 seconds, so the GOP must divide the segment length exactly: 4 seconds is two 2-second GOPs. Apple's specification recommends a 6-second target duration, and that is a good default for long-form viewing on TVs, where start time matters less than request overhead and encoding efficiency (longer segments compress slightly better). Chitra chose 4 for a mobile, short-video audience that abandons slow starts. The 6-second choice wins for TV apps and long-form catalogue, where viewers settle in and fewer, larger requests are cheaper.

### Q4. Why not just add origin VMs? Three more and we'd have covered 29.8 Gbit/s.

*Asked by Sharada, who knows how fast she can rent a VM.*

**Reasoning and trade-offs:** At 70% utilisation, 29.8 Gbit/s needs five 10-Gbit nodes, three more than Chitra had. But capacity is not the only bill: every byte the origin sends is paid for as storage reads and origin egress, about $670 an hour (illustrative) at that rate, and growing with every new viewer. The cache fix costs nothing per byte and scales with the audience for free, because the 14,001st viewer of a hot segment is served from the edge. Extra origin capacity also does nothing for the 200 edge sites each fetching the same object, or for start time. Adding origin capacity is the right answer only when content is genuinely uncacheable: personalised responses, DRM licence requests, just-in-time packaging of rarely watched long-tail videos. Even then, you would shield it.

## 7 · The cliffhanger

**Sunday, 23:00. Three days after Onam.**

The post-mortem is written, blameless and short: "A sensible CDN setting met a per-user token. The system had no hit-ratio indicator, no cache-key test and no review for edge configuration." Pavitra presented it herself. Vasanth sent a video message from Udupi: "Taste first, talk later. Now it tastes good."

Murali, doing his Sunday-night review of every dashboard he owns, opens the one that the war room parked.

```plaintext
transcode-jobs · Sunday 23:00
  messages received        18,420
  messages deleted          9,870     ← received/deleted = 1.87
  jobs with >1 worker start   412
  p99 job duration          41 min    (visibility timeout: 20 min)
```

He reads it twice. Messages are being received almost twice for every one that is deleted. 412 jobs were started by more than one worker. And the slowest jobs take 41 minutes, while the queue hands a message to someone else after 20.

He opens a ticket: "Duplicate transcodes? received ÷ deleted 1.87." It goes on the backlog, labelled "after Utsav", because by Monday morning nobody is thinking about anything else.

On Monday at 10:00, Gokul calls an all-hands in the flat. Nine people, on chairs, the sofa and the floor.

"We're doing a festival," he says. "**Chitra Utsav.** October next year. Three days. A short-film festival for creators: we expect 2,600 films, with a real jury, prizes, and an opening premiere that the whole country watches live on Chitra."

Raghunath: "How many films in how many hours?"

"Submissions close at six. Premiere at seven."

Pavitra turns to a fresh page in her notebook and writes: *2,600 films. 4K? How long does a 4K film take to transcode?* Then, underneath, smaller: *20 minutes.*

**→ Next: [Chapter 3 · Utsav, three times over](#sc-s2-c3)**

## The maths, step by step

**1. Segment requests.** Each viewer fetches one segment every 4 seconds: 14,000 ÷ 4 = **3,500 segment requests/s**. Manifests: 70 starts/s × 2 (master plus one media playlist) = **140/s**. Edge total 3,500 + 140 = **3,640/s**; plus 950 app requests = **4,590/s**.

**2. Segment sizes.** Size = bitrate × duration ÷ 8. 1080p: 5.0 × 4 ÷ 8 = **2.5 MB**. 720p: 3.0 × 4 ÷ 8 = **1.5 MB**. Average delivered: 2.2 × 4 ÷ 8 = **1.1 MB**.

**3. Edge egress.** 14,000 × 2.2 Mbit/s = 30,800 Mbit/s = **30.8 Gbit/s**. Cross-check: 3,500 segments/s × 1.1 MB × 8 = 30,800 Mbit/s. ✓

**4. Origin, as planned and as it was.**

- Planned at a 95% hit ratio: 30.8 × 0.05 = **1.54 Gbit/s**.
- Actual at 3.2%: 30.8 × (1 − 0.032) = 30.8 × 0.968 = **29.8 Gbit/s**, against a ceiling of 2 × 10 = 20 Gbit/s.
- Attribution: 28.9 + 0.6 + 0.3 = **29.8 Gbit/s**. ✓

**5. The origin NIC.** `txkB/s` 1,190,145 × 1,000 bytes × 8 = 9.52 Gbit/s per node, about 95% of 10 Gbit/s.

**6. The per-path log.** 9,412 distinct URLs out of 9,713 requests: misses = 9,412 (each first request of a distinct key), hits = 301, so the miss rate is 9,412 ÷ 9,713 = **96.9%**.

**7. Cost per hour (illustrative).** 29.8 Gbit/s ÷ 8 = 3.725 GB/s × 3,600 s = **13,410 GB/hour**. At $0.05 per GB (illustrative): 13,410 × 0.05 = **$670.50 an hour** (illustrative). Over a 30-hour Onam weekend: 670 × 30 = **about $20,100** (illustrative). (The origin could only deliver about 19.2 Gbit/s, so the real bill was about two-thirds of that; the dashboard projected demand.)

**8. The sixteen quiet days (illustrative).** Suppose an average of 900 concurrent viewers before Onam: 900 × 2.2 = 1.98 Gbit/s at the edge. At a 4.1% hit ratio the origin carried 1.98 × 0.959 = 1.90 Gbit/s; the plan was 1.98 × 0.05 = 0.10 Gbit/s. The extra 1.8 Gbit/s = 0.225 GB/s × 1,382,400 s (16 days) = 311,040 GB, × $0.05 = **about $15,500** (illustrative) of avoidable egress before anyone noticed.

**9. Origin nodes for the wrong design.** 29.8 Gbit/s ÷ (10 Gbit/s × 0.7) = 4.26, so **5 nodes**.

**10. After the fix.** At 97.8%: 30.8 × 0.022 = **0.68 Gbit/s**. Per hour: 0.68 ÷ 8 = 0.085 GB/s × 3,600 = **306 GB**, × $0.05 = **about $15 an hour** (illustrative): about 44 times cheaper than $670 (illustrative).

**11. Storage.** Ladder total 5.0 + 3.0 + 1.4 + 0.8 + 0.4 = 10.6 Mbit/s. For a 9-minute video: 10.6 × 540 s = 5,724 Mbit = 715.5 MB; × 38,000 videos = **27.2 TB** of renditions. Originals of 21 TB ÷ 38,000 = 553 MB each, about 8.2 Mbit/s average source. Total **48 TB**.

**12. Error budget.** 99.9% over 30 days: 0.001 × 30 × 24 × 60 = **43.2 minutes**. Eleven bad minutes = 11 ÷ 43.2 = **25%** of the month's budget.

## In plain English

Think of Mumbai's dabbawalas. Every morning they carry thousands of tiffins from homes to offices, and the system works because tiffins are labelled by **destination**: a station code, an office building, a floor. Thirty tiffins for the same building share one carrier on one train.

Now imagine a new rule: every tiffin must be labelled with its eater's **mobile number** instead, "for security". The tiffins are just as safe, but no two labels match, so no two tiffins can share a carrier. Every box makes its own trip from home. The trains fill up, the platforms jam, and lunch arrives at four. That is a per-user token in a cache key: perfectly good security, applied to the wrong label.

The fix is to check the eater's number at the office door and keep the destination on the label. Where the analogy breaks: a dabbawala can't check a label without reading it, and once read, he can't unread it. An edge server can: it reads the token, checks the signature, then deliberately ignores the token when deciding which cached copy to serve.

## Edge cases and exceptions

- **Personalised responses must keep their variation in the key.** If a response genuinely differs by user (a resume position, a personalised master with ads), either keep that value in the cache key or, better, don't cache it at the edge. Stripping a parameter that changes the response serves one user's content to another.
- **Low-traffic long-tail videos** still miss at most edge sites, because nobody else at that site has watched them. The shield helps; it cannot conjure a hit from a single viewer.
- **A path-scoped token can be shared** for its lifetime. Someone can paste a cookie into a scraper and serve one video for six hours. Shorter expiry and session binding reduce this; nothing removes it entirely.
- **Cookies don't reach every player.** Some embedded players, smart-TV stacks and native clients keep separate cookie stores, so they need the query-token fallback, and that path must also be stripped at the edge.
- **Purges are not instant everywhere.** A takedown that must vanish in seconds needs the short master TTL and a token revocation list as well as a purge.
- **The scraper's `Referer` block** is spoofable and will fail within a week; edge token validation is the real control.
- **`dl.chitra.app` is untouched.** Progressive MP4 downloads and the old embed player still read straight from object storage, with no CDN, no shield and no hit-ratio alert. It is invisible because it is small today.
- **The transcode queue is a separate problem.** Fixing the CDN did nothing for duplicate transcodes, and a hit-ratio alert will never fire for it.

## How to use this in an interview

"Add a CDN" is where weak video designs stop. Strong candidates keep going: what is the cache key, how is access controlled without breaking it, what is the expected hit ratio, and what does a miss cost?

**Things to say:**

1. "Segments are immutable at versioned paths, so they get a one-year TTL; playlists get short TTLs."
2. "Access control happens at the edge: a path-scoped token or signed cookie, validated and then stripped, so the cache key is the path only."
3. "I'd add an origin shield, so a hot segment costs one origin fetch, not one per edge site."
4. "Hit ratio is an SLI with an alert, per route. Here's the arithmetic: 30.8 Gbit/s at 95% is 1.5 Gbit/s at the origin; at 3% it's 30."

| Red flag | Strong answer |
|---|---|
| "Put a CDN in front and we're done." | "The CDN is only as good as its cache key. Segments are keyed by path, and I'd verify that two users' requests hit the same object." |
| "Sign every segment URL per user for security." | "Signed per-user URLs give every viewer a private cache. I'd use a path-scoped token or signed cookie validated at the edge and stripped from the key." |
| "We'll watch requests served and latency." | "Request and byte hit ratio per route, origin egress, and rebuffer ratio, each with an alert." |

**Bar-raiser follow-up.** *"Your edge strips the token before the cache lookup. A premium video must only be viewable by subscribers. What stops a non-subscriber from getting a cached premium segment?"*

**Answer:** The edge validates the token on every request, hits included, before it looks in the cache. Stripping happens only after validation succeeds, so a request without a valid token for that path prefix gets a 403 and never reaches the cache. The token itself is minted by `playback-api` only for entitled users, binds the video's path prefix, an expiry and a session, and is signed with a rotating key. For stronger protection on premium content, add DRM: the segments are encrypted, and the licence server, which is never cached, enforces entitlement. Caching encrypted segments is safe because the bytes are useless without a licence.

## Mini-challenges

> **Mini-challenge:** At 20:01 on Uthradom, 14,000 viewers watch at an average of 2.2 Mbit/s and the CDN's request hit ratio is 3.2%. What is the origin's demand in Gbit/s? The origin is built from 10 Gbit/s nodes that you want to run at no more than 70% utilisation. How many nodes would the broken design need, and how many does Chitra have?

<details><summary>Answer</summary>

Edge egress is 14,000 × 2.2 Mbit/s = 30,800 Mbit/s = 30.8 Gbit/s. With a 3.2% hit ratio, 96.8% of it comes from the origin: 30.8 × 0.968 = 29.8 Gbit/s.

At 70% utilisation, each 10 Gbit/s node carries 7 Gbit/s. 29.8 ÷ 7 = 4.26, so you need 5 nodes. Chitra has 2 (a 20 Gbit/s ceiling, about 19.2 in practice), which is why viewers rebuffered.

The better question is why you would need them at all. At the planned 95% hit ratio, the origin carries 30.8 × 0.05 = 1.54 Gbit/s, which one node handles at 15% utilisation. The cache key is worth three servers and a much smaller bill.

</details>

> **Mini-challenge:** After Phase B the rehearsal shows a 97.8% request hit ratio. Using the Onam peak of 30.8 Gbit/s at the edge, what is origin egress in Gbit/s, how many GB per hour is that, and what does an hour cost at $0.05 per GB (illustrative)? Compare it with the broken design's $670 an hour (illustrative).

<details><summary>Answer</summary>

Misses are 100 − 97.8 = 2.2% of traffic: 30.8 × 0.022 = 0.68 Gbit/s (0.6776).

Convert to bytes: 0.68 Gbit/s ÷ 8 = 0.085 GB/s. Over an hour: 0.085 × 3,600 = 306 GB.

Cost: 306 × $0.05 = about $15.30 an hour (illustrative).

The broken design moved 13,410 GB an hour for about $670 (illustrative), so the fix is roughly 44 times cheaper per hour at the same audience. Over a 30-hour festival weekend that is about $460 against about $20,100 (illustrative). And the origin now runs at under 4% of its 20 Gbit/s ceiling instead of past 100%.

</details>

> **Mini-challenge:** Pavitra wonders whether 2-second segments would make starts faster. At the Onam peak of 14,000 concurrent viewers, how many segment requests per second would 2-second segments generate, compared with 4-second ones? The GOP stays at 2 seconds. What else must change in the encoding, if anything, and what would you measure before you switch the whole catalogue?

<details><summary>Answer</summary>

Each viewer fetches one segment per segment duration. With 4-second segments: 14,000 ÷ 4 = 3,500 requests a second. With 2-second segments: 14,000 ÷ 2 = 7,000 requests a second, double the request rate for the same bytes.

Segments must start with an IDR frame, so the GOP must divide the segment length. With today's 2-second GOP, 2-second segments still work (one GOP per segment), but you cannot go shorter without shortening the GOP, which costs compression efficiency.

Before switching, check that start-time gains are real (measure start time p95 by rung), that the CDN's per-request cost and the origin's request rate on misses are acceptable at double the count, and that player buffer settings are tuned for shorter segments.

</details>

## Check your understanding

1. **What does Front Door's "Use Query String" caching mode do, and why did it break Chitra's cache?**

<details><summary>Answer</summary>

It caches each unique URL, including its query string, as a separate asset. Chitra's segment URLs carried a per-user, per-session token in the query string, so every viewer's request for the same segment was a different URL and a different cache object. The request hit ratio fell to 3.2%, and almost every segment request went to the origin.

</details>

2. **What does an origin shield do that 200 independent edge caches can't?**

<details><summary>Answer</summary>

Each edge site keeps its own cache, so a new hot segment can miss once at every site and cause 200 origin fetches. A shield is a shared cache layer in front of the origin that consolidates those misses, so as few as one request per object reaches the origin. It matters most for viral or live content, where every site wants the same new object at once.

</details>

3. **What happens if Chitra re-encodes a video into the same `p1` path while segments are cached with `max-age=31536000, immutable`?**

<details><summary>Answer</summary>

Edges and players keep serving the old bytes for up to a year, and `immutable` tells clients not to revalidate. Some viewers might get old segments mixed with new playlists, producing glitches. That is why re-encodes must write a new `p2` path with a new master; only the master's 5-minute TTL decides when players switch. Overwriting in place requires a purge.

</details>

4. **What happens if the edge strips the token from playlist requests, but `playback-api` still rewrites each viewer's media playlist with their own token inside it?**

<details><summary>Answer</summary>

The first viewer's personalised playlist is cached under the plain path and served to everyone else, so every later viewer receives segment URIs carrying the first viewer's token. Access control is broken: one person's token now authorises everyone, until it expires. Playlists must be identical for all viewers once the key ignores the token, which is why Phase B stops rewriting them.

</details>

5. **A creator wants to send a one-off private download link for a 3 GB original to their editor. Signed URL or signed cookie? Why?**

<details><summary>Answer</summary>

A signed URL. It is one file for one person, so there is nothing to share a cache with and no reason to cover a whole path prefix. A signed URL needs no cookie support from the editor's browser or download tool, works when pasted into any client, and can expire in a few hours. Signed cookies win when one credential must cover many files, like all of a video's segments.

</details>

6. **For a TV app showing 90-minute films, would you choose 4-second or 6-second segments? Why?**

<details><summary>Answer</summary>

Six seconds, Apple's recommended target duration. TV viewers settle in for long sessions, so start time and rung-switch speed matter less than request overhead and encoding efficiency. Six-second segments cut segment requests by a third compared with four (viewers ÷ 6 instead of ÷ 4) and compress slightly better. Four seconds suits short, mobile-first viewing, where fast starts keep people watching.

</details>

7. **A 720p rung is 3.0 Mbit/s with 4-second segments. How big is each segment, and how many segments does a 9-minute video have per rung?**

<details><summary>Answer</summary>

Segment size = 3.0 Mbit/s × 4 s = 12 Mbit, and 12 ÷ 8 = 1.5 MB. A 9-minute video is 540 seconds, and 540 ÷ 4 = 135 segments per rung. Across five rungs that is 675 segment files, plus one init segment per rung and six playlists, all of which should share one path-scoped token.

</details>

8. **Playback availability has a 99.9% SLO over 30 days. How many minutes of budget is that, and what share did Onam's 11 bad minutes use?**

<details><summary>Answer</summary>

A 30-day month has 30 × 24 × 60 = 43,200 minutes. The budget is 0.1% of that: 43,200 × 0.001 = 43.2 minutes. Eleven bad minutes is 11 ÷ 43.2 = 25.5%, about a quarter of the month's budget in one evening, which justifies freezing risky changes to the playback path until the month resets.

</details>

## Key takeaways

- **The cache key decides the bill.** It should contain exactly what changes the response, and nothing else.
- **Authenticate at the edge, then strip the credential before the cache lookup.** Security and cache identity are separate questions.
- **Use path-scoped tokens or signed cookies for HLS.** One credential covers every playlist and segment of a video; signed URLs suit single files.
- **Shield the origin.** Each edge site caches on its own; a shield collapses their misses into one fetch.
- **Make segments immutable at versioned paths.** A one-year TTL is safe when "fix" means "new URL".
- **Hit ratio is an SLI.** Put it on the main dashboard with an alert, and test that two users' requests hit the same object.
- **Edge configuration is code.** Review it, test it with more than three users, and roll it out in stages.

## What next?

- **Next:** [Chapter 3 · Utsav, three times over](#sc-s2-c3): a festival of 2,600 films, a queue that hands every 4K job to three workers, and a view counter that locks the whole API.
- **Deep dive:**
  - [CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door): a full cache-rules table for video.
  - [Where to cache: the layers](#sd-caching/h-2-where-to-cache-the-layers): browser, edge, shield, application and database caches.
  - [CDN cutover drops the image hit ratio to 40 percent](#perf-m10/h-q488-cdn-cutover-drops-the-image-hit-ratio-to-40-percent): the same class of bug, in a war room.
  - [Worked estimate: video uploads, storage and egress](#sd-numbers/h-worked-estimate-2-video-uploads-storage-and-egress): the arithmetic behind section 1.
- **Challenge the team:**
  - Your hit ratio is 97.8%, but your bill is still dominated by the long tail of videos watched once per edge site. What would you change, and what would it cost?
  - If a premium video's token leaks to a piracy site, how fast can you stop it at the edge without purging the cache for paying viewers?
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
