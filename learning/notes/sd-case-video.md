---
title: Case study 5 · Video upload and streaming
track: System Design
date: 2026-12-01
summary: Design PulseStream's video platform for 100 million daily users, covering uploads that resume and go straight to Blob Storage, parallel transcoding, playback that adjusts to the network through Front Door, view counting and a short look at live shopping streams.
---

The video is 58 seconds long. Its creator waits four hours until anybody can watch it. After this page, you can design an upload that survives a lost connection, and a pipeline that makes a video ready in under a minute. You can also say which part of video costs the most, and why.

## Learning objectives

After reading this page, you'll be able to:

- Design uploads that go straight to storage and can resume.
- Build a processing pipeline from small steps that are safe to retry.
- Explain how adaptive bitrate playback works.
- Cut storage and delivery costs with tiers and caching.
- Count views at very high speed.

## In short

Video is the heaviest thing PulseStream moves. Every short video becomes **about a dozen files**:

- the original
- several renditions (copies at different sizes and bitrates)
- thumbnails (small preview pictures) and manifests (files that list the video pieces).

Those files must reach the CDN before a creator's followers press play. The design has three parts:

1. **Uploads skip our servers.** They go straight to Blob Storage.
2. **A pipeline of small steps** turns each upload into a video that changes quality with the network. Each step can be tried again.
3. **The CDN does nearly all the sending** to viewers.

> **Related tracks:** [Azure Services Field Guide: Ch 3 · Storage accounts and managed disks](#azs-storage); [Azure Services Field Guide: Ch 1 · Choosing and configuring Azure compute](#azs-compute).

If these three are right, PulseStream can serve 100 million viewers. If they are wrong, one of two things will hurt badly:

- the egress bill (the cost of data leaving the cloud), or
- the "still processing…" loading icon.

## Words you need

| Word | Simple meaning |
|---|---|
| Upload | Send a file from your device to the server |
| Blob Storage | Azure's storage for large files |
| Transcode | Turn a video into another format or size |
| Rendition | One copy of the video at one size and quality |
| Bitrate | How many bits of video play each second. More bits means better quality. |
| ABR (adaptive bitrate) | The player changes quality as the network changes |
| Manifest | A text file that lists the video pieces and qualities |
| Segment | A small piece of video, a few seconds long |
| CDN | Servers near viewers that keep copies of files |
| Cache-hit ratio | The share of requests the CDN answers from its own copy |
| Origin | The place the CDN gets a file from when it has no copy |
| Egress | Data sent out of the cloud. You pay for it. |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| SAS (shared access signature) | A short-lived link that gives limited access to one file |

## The story

It is 19:04 on the Friday before Diwali. Priya has just posted a 58-second teaser for her biggest Drop of the year.

For four minutes, her phone has shown the same grey card: **Processing… this may take a while.** Her manager takes a screenshot and sends it to Rajesh with one word: "Seriously?"

You open the pipeline dashboard. The transcode queue is very long and still growing. Its oldest task has been waiting since yesterday afternoon.

In year one, the design was simple, and a little embarrassing:

- A creator tapped **Upload**.
- The phone sent the file through PulseStream's API servers.
- One server ran FFmpeg (a free video tool) *inside the request* to make one 720p MP4.

It worked fine for 100 creators.

By year five there are 100 million daily users. Now it fails in four ways at once:

- **Festival week.** Priya now has 40 million followers. At 19:00 she uploads a teaser for her Diwali Drop. So do 300,000 other creators.
  - Raw video fills the network cards of the upload API.
  - The transcoding servers are a day behind.
  - Priya's video says "processing…" for **four hours**.
  - Rajesh, the CEO, is upset: "Our biggest creator's biggest launch, and we showed her a loading icon."
- **Buffering in small towns** (the video stops to load). Raju watches from Pune on a good connection. His cousins in smaller towns have weak 3G/4G. One 720p file at 3 Mbps either buffers forever or uses up their data plan. "Make it as smooth as TikTok," Rajesh says. "Everywhere."
- **The bill.** Meera, the CTO, opens the cloud invoice. The biggest line is not compute or databases. It is **data leaving Azure** (egress). Next is storage for videos nobody has watched in two years.
- **A fake product video spread fast.** A video showing a banned item stayed live for six hours. "Moderation" (checking content) was one person looking at a dashboard when they had time.

Amit now leads Core Platform. You and Amit get the task: **"Upload in seconds, playable in under a minute, smooth on any network, cheap to serve, safe to publish."** This page is that design.

> **Aha!** A video system is really **two systems joined by storage**:
> - *processing*: many writes and heavy compute. It runs once per video.
> - *delivery*: many reads and heavy network use. It runs a million times per video.
>
> Design them separately. Tune processing for speed of work (throughput) and correct results. Tune delivery for cache-hit ratio.

## Step 1 · Requirements

### Functional

"If an upload breaks, they press Upload again," says Amit. "Is *resume* worth the work?"

"At 450 of 500 MB, on a phone, on a train?" you ask. "Nobody presses it twice."

1. **Upload** short videos (up to 3 minutes, up to about 500 MB from a phone). If the network drops, the upload must **resume**. It must not start again.
2. **Process** each upload:
   - check it
   - transcode it into an adaptive-bitrate (ABR) ladder (a set of quality levels)
   - make thumbnails
   - package it for HLS and DASH (two common streaming formats)
   - run moderation
   - publish it.
3. **Play** videos smoothly on phones, tablets and the web. Quality changes to suit the viewer's network.
4. **Count views** and unique viewers for each video. Show them on the video and in creator analytics.
5. **Show status** to the creator: uploading, processing, live, or blocked with a reason.
6. **Live shopping streams** (a separate, smaller section): a creator goes live. Viewers watch a few seconds behind and buy inside the stream.

### Non-functional

"When does the first minute start?" asks Suresh. "When Priya taps Upload?"

"No, when her upload is complete," you say. "We can't make her network faster. Everything after that is our work."

| Requirement | Target | Why |
|---|---|---|
| Time from upload complete to playable | p95 under **60 seconds** for a 60-second video | Creators share at once. Followers tap the notification within minutes. |
| Playback start time | p95 under **2 seconds** | Viewers swipe away quickly |
| Rebuffering ratio (share of time the video stops to load) | Under **0.5%** of watch time | Buffering is the number one complaint |
| Upload availability | 99.95% | If an upload fails, the creator loses the moment |
| Durability of published video | No loss (zone-redundant storage plus geo copies of originals) | Creators earn their living from videos |
| Moderation before wide distribution | An automatic check before the video is public | Safety and law |
| Cost | Track **cost per 1,000 views** and **cost per upload** | Egress and storage are most of the cost |

### Out of scope

We do not cover these:

- recommendations (which videos appear in the feed; see [Case study 3](#sd-case-news-feed))
- comments and chat ([Case study 4](#sd-case-chat))
- premium films protected with DRM (copy protection)
- video editing tools in the app.

> **Boundary check:** "p95 under 60 seconds to playable" is for a 60-second video. A 3-minute video needs three times the encoding work. So say if the target grows with the length. A fixed target for work of changing size is how teams miss their own SLOs (service targets) without noticing.

## Step 2 · Back-of-the-envelope

All numbers are rough guesses, and we label them. The method matters, not the exact digits. (See [Numbers every engineer should know](#sd-numbers) for the cheat sheet.)

**In plain English:** multiply a few honest guesses to find which resource runs out first. The answer is an order of problems, not a forecast. Network use (bandwidth) is a bigger problem than storage. Storage is a bigger problem than compute.

**The everyday analogy:** planning a wedding dinner on a napkin. Guests × plates × courses tells you if you need a second kitchen. But guests arrive once, and viewers arrive in sudden waves. So every average also needs a peak factor.

### Uploads (the write side)

DAU means daily active users.

```text
DAU                        = 100,000,000
Share of DAU who upload    = 1% per day
Uploads per day            = 1,000,000
Average upload duration    = 60 s
Phone recording bitrate    ~ 8 Mbps (1080p)
Average raw file           = 8 Mbps x 60 s = 480 Mb
                           ~ 60 MB

Upload rate (average)      = 1,000,000 / 86,400 s
                           ~ 12 uploads/s
Upload rate (peak, x5)     ~ 60 uploads/s
Raw ingest per day         = 1,000,000 x 60 MB = 60 TB/day
Ingest bandwidth (average) = 60 TB / 86,400 s ~ 0.7 GB/s
                           ~ 5.6 Gbps
Ingest bandwidth (peak x5) ~ 28 Gbps
```

"28 gigabits a second," Ritu reads aloud. "Through which machines?"

"Today, through our API servers," says Amit. "They only pass the bytes on. They never look at them."

> **Aha!** At peak, 28 Gbps of raw video would go through your API servers. You would need many servers *just to move bytes* they never read. This is the first reason to upload **straight to Blob Storage**. The storage service is built to take in that much data. Your API only gives out permission slips.

**Edge cases and exceptions:**

- **4K and 60 fps recordings** are several times bigger than our 8 Mbps guess. Limit uploads by size in bytes as well as length. Offer to shrink to 1080p on the phone (follow-up 4).
- **HEVC from iPhones.** Many iPhones record HEVC (a newer video format) by default. The files are smaller, but the pipeline must be able to read HEVC. Check the codec (the video format). Never guess it.

### Renditions (the processing side)

A typical ABR ladder for short vertical video (illustrative numbers; tune for each video):

| Rendition | Resolution (vertical) | Video bitrate (H.264) |
|---|---|---|
| 1080p | 1080 × 1920 | 5.0 Mbps |
| 720p | 720 × 1280 | 3.0 Mbps |
| 480p | 480 × 854 | 1.2 Mbps |
| 360p | 360 × 640 | 0.7 Mbps |
| 240p | 240 × 426 | 0.4 Mbps |
| **Total** | | **10.3 Mbps** |

```text
Renditions per 60 s video  = 10.3 Mbps x 60 s = 618 Mb
                           ~ 77 MB
Plus thumbnails, manifests ~ 1 MB
Plus the original          ~ 60 MB
Stored per video           ~ 140 MB
Stored per day             = 1,000,000 x 140 MB
                           = 140 TB/day
Five years (no deletion)   = 140 TB x 365 x 5 ~ 255 PB
```

Look at the second slice of the 140 MB. It's the original, and hardly anybody needs it again:

```mermaid
pie title Stored per 60-second video, about 140 MB
  "ABR renditions" : 77
  "Original upload" : 60
  "Thumbnails and manifests" : 1
```

"255 PB, if we never delete anything," says Nisha. "And who still watches a video from two years ago?"

"Almost nobody," you say. "But we keep five copies of it, and the original too."

**The design must include cheaper storage tiers and rules for how long to keep files. Do not add them later.** Deep dive 6 cuts the number a lot.

> **Boundary check:** the ladder assumes a 1080p source. Never make a video bigger than the source. A 480p upload gets only the 480p, 360p and 240p levels. Audio is not in the table. At 96 kbps it adds about 0.7 MB per rendition per minute.

### Transcoding compute

Encoding speed changes a lot with codec, preset (speed setting) and hardware. We roughly assume this: one CPU core encodes one second of one rendition in about one second (H.264, medium-speed preset). Measure your own.

```text
Core-seconds per video     = 60 s x 5 renditions x 1
                           = 300 core-s
Core-seconds per day       = 1,000,000 x 300
                           = 300,000,000 core-s
Average cores busy         = 300,000,000 / 86,400
                           ~ 3,500 cores
Peak (x3, festival nights) ~ 10,500 cores
```

We cut each video into chunks and encode the chunks **in parallel** (Deep dive 2). A 60-second video spread over 60 cores finishes encoding in a few seconds of real time. That is how we reach "playable in under 60 seconds".

**A worked example (illustrative):** say 300,000 uploads arrive in Diwali's busiest hour.

- That is 90 million core-seconds in 3,600 seconds.
- So we need **about 25,000 cores** to keep up.
- The peak above is only 10,500 cores.

So the design must decide **who waits**:

- The priority lane stays under a minute.
- The bulk lane takes longer.
- The waiting work is finished overnight on spot capacity (cheap spare machines that can be taken back).

For example, Priya's teaser goes into the priority lane, because millions wait for it. A long clip for 12 followers can wait until the night.

> **Boundary check:** chunks make one video finish sooner. They do not reduce the total core-seconds. When all workers are busy, more chunks only means more tasks waiting.

### Views and delivery (the read side)

```text
Videos watched per DAU/day = 30
Views per day              = 100,000,000 x 30
                           = 3,000,000,000
View rate (average)        = 3e9 / 86,400 ~ 35,000 views/s
View rate (peak, x3)       ~ 100,000 views/s

Average watched time       = 30 s
Average delivered bitrate  ~ 2 Mbps (mix of 360p-1080p)
Bytes per view             = 2 Mbps x 30 s = 60 Mb = 7.5 MB
Egress per day             = 3e9 x 7.5 MB = 22.5 PB/day
Egress bandwidth (average) = 22.5 PB / 86,400 s
                           ~ 260 GB/s ~ 2.1 Tbps
```

That traffic **must** come from CDN edge caches (copies near viewers), not from Blob Storage:

```text
CDN cache-hit ratio        = 97%
Origin egress              = 2.1 Tbps x 3% ~ 63 Gbps
```

Each 1% of cache-hit ratio is worth about **21 Gbps** of origin traffic. That is why manifests, segment names and cache keys get their own deep dive.

> **Boundary check:** "2 Mbps average delivered" is the most sensitive number on this page. A product change could move it to 3 Mbps. Then egress rises by half overnight, with no new users at all.

### Segment request rate

```text
Segment length             = 4 s
Segments per 30 s view     ~ 8 (plus 1-2 manifests)
Segment requests (average) = 35,000 views/s x 9
                           ~ 315,000 req/s
Segment requests (peak)    ~ 900,000 req/s,
                           almost all served at the edge
```

### Metadata and counters

A view beacon is a small message the player sends to report viewing.

```text
Video metadata document    ~ 2 KB
Metadata per day           = 1,000,000 x 2 KB = 2 GB (tiny)
View beacons               ~ 35,000/s avg, 100,000/s peak
                           -> stream, no DB row per view
```

### Cost drivers (formulas, never hard-coded prices)

```text
Delivery cost/day =
    (edge GB delivered x P_cdn_egress)
  + (origin GB x P_origin_egress)
  + (requests x P_cdn_request)

Storage cost/month =
    sum over tiers (GB in tier x P_tier)
  + (reads/writes x P_ops)
  + (tier changes x P_early_deletion, if any)

Encoding cost/day =
    core-hours x P_core_hour
    (spot/low-priority capacity can cut P_core_hour
     a lot, at the price of evictions)

Cost per 1,000 views =
    (delivery + storage + encoding for the period)
  / (views / 1,000)
```

Look up the prices for your regions in the Azure pricing calculator. The order by size almost always comes out as **egress ≫ storage ≫ encoding** (≫ means "much bigger than").

> **Boundary check:** the formulas leave out agreed discounts and peering (direct network links). At this size, these change unit prices a lot. The order usually stays the same. The exact totals rarely do.

> **Mini-challenge:** Rajesh wants previews in the feed to start at 720p "because it looks premium". Say the average delivered bitrate moves from 2 to 3 Mbps. Estimate the new edge and origin egress at a 97% hit ratio.

<details><summary>Answer</summary>

Egress grows with bitrate. It becomes about 3.2 Tbps at the edge and 95 Gbps at the origin, up from 63. The users are the same, but delivery costs about 50% more. The right reply is an A/B test (try both on real users): compare watch time with cost per 1,000 views.

</details>

## Step 3 · API design

The API never touches video bytes. It does three things:

- gives **permission** (a SAS token)
- saves **intent** (a video record)
- reports **status**.

```http
POST /v1/videos
{ "title": "Diwali Drop teaser", "durationSec": 58, "sizeBytes": 61234567,
  "contentType": "video/mp4", "visibility": "public" }

201 Created
{ "videoId": "01JD8K3X7F5Q2Z9M4T6B8N0R1C",
  "upload": {
    "blobUrl": "https://pulsemedia.blob.core.windows.net/raw/01JD8K.../source.mp4?<user-delegation-SAS>",
    "blockSizeBytes": 8388608,
    "expiresAt": "…+2h" },
  "status": "uploading" }
```

```http
GET /v1/videos/{videoId}/upload        → { "committed": false, "uploadedBlockIds": ["MDAwMDAx", …] }
POST /v1/videos/{videoId}/upload:renew → new SAS for a resumed upload (same blob)
POST /v1/videos/{videoId}/upload:complete
{ "blockIds": ["MDAwMDAx", "MDAwMDAy", …], "sha256": "…" }   → 202 Accepted, status "processing"

GET  /v1/videos/{videoId}
{ "videoId": "…", "status": "ready", "durationSec": 58,
  "playback": { "hls": "https://media.pulsestream.example/v/01JD8K…/master.m3u8",
                "dash": "https://media.pulsestream.example/v/01JD8K…/manifest.mpd" },
  "thumbnails": ["…/thumb_0.jpg", "…/thumb_1.jpg"], "views": "1.2M" }

POST /v1/views:batch   (client beacons, every ~10 s of playback, batched)
{ "events": [ { "videoId": "…", "sessionId": "…", "positionSec": 12, "rendition": "720p", "rebuffered": false } ] }
```

Design notes:

- `upload:complete` lets **our service** commit the block list (Put Block List). Commit means "join the uploaded pieces into one file". First we check the block count, size and optional hash (a fingerprint). Only then does it enter the pipeline.
  - A design where the client commits directly is also valid. Then the **BlobCreated** event starts the pipeline.
  - We choose to commit on the server, so all checks happen in one place.
- IDs are **sortable, unique IDs** (a ULID here; see [Chapter 9](#sd-coordination)). They are safe to put in URLs. They spread evenly across partitions (parts of the database).
- Playback URLs use **our CDN hostname**, never the raw Blob hostname. Then we can change storage accounts or regions without breaking any saved link.

**The everyday analogy:** an office reception gives a courier a visitor badge for one floor, valid for two hours. The courier carries the boxes up alone. Reception never touches a box. But the desk can cancel a lost badge. A leaked SAS stays valid until it expires or its delegation key is revoked (cancelled). So keep expiry times short.

**Edge cases and exceptions:**

- **The repeated create.** `POST /v1/videos` times out on a train and the app tries again. Now there are two video records. Accept an `Idempotency-Key` header. For a repeat, return the first response ([how an idempotency key works](#services-resilience/h-how-an-idempotency-key-works)).
- **The SAS expires during the upload.** `upload:renew` gives a new SAS for the **same** blob (file). So the blocks already sent are kept.

> **Mini-challenge:** A teammate wants to return the raw `pulsemedia.blob.core.windows.net` URL for playback "to save a hop". Name two things that break.

<details><summary>Answer</summary>

1. Viewers skip the CDN, so the origin pays the full egress.
2. Every saved link is tied to one storage account. You cannot split accounts, move regions or lock the origin behind Private Link (a private network path) without breaking links.

</details>

## Step 4 · Data model

**In plain English:** each store answers one question fast.

- Cosmos DB answers "tell me about this video".
- The read model (a copy shaped for one question) answers "show me this creator's videos".
- Blob Storage holds the bytes.
- Redis holds the busy counters.

It is like a library: one card per book, one shelf per author, and a warehouse for the books.

### Cosmos DB: `videos` container, partition key `/videoId`

The partition key decides which part of the database stores a record. Most reads ask for one video by `videoId` (player, status, feed details). So `/videoId` spreads the load very evenly. Every read is a cheap read of about 1 RU (request unit, Cosmos DB's cost measure).

```json
{
  "id": "01JD8K3X7F5Q2Z9M4T6B8N0R1C",
  "videoId": "01JD8K3X7F5Q2Z9M4T6B8N0R1C",
  "creatorId": "c_priya",
  "status": "ready",
  "statusHistory": [
    { "s": "uploading", "at": "…" }, { "s": "processing", "at": "…" },
    { "s": "moderating", "at": "…" }, { "s": "ready", "at": "…" } ],
  "title": "Diwali Drop teaser",
  "durationSec": 58,
  "source": { "path": "raw/01JD8K…/source.mp4", "codec": "h264", "width": 1080, "height": 1920, "fps": 30 },
  "renditions": [ { "name": "1080p", "bitrateKbps": 5000, "codec": "h264" }, { "name": "720p", "bitrateKbps": 3000, "codec": "h264" } ],
  "manifest": { "hls": "v/01JD8K…/master.m3u8", "dash": "v/01JD8K…/manifest.mpd" },
  "moderation": { "state": "passed", "checkedAt": "…", "flags": [] },
  "visibility": "public",
  "pipelineVersion": 7,
  "_etag": "…"
}
```

### Cosmos DB: `creatorVideos` container, partition key `/creatorId`

This is a read model for profile pages ("all of Priya's videos, newest first"). It is built from the `videos` change feed, which is a list of changes (see [CQRS in the Services track](#services-data)).

Some creators have tens of thousands of videos. For them, add a time bucket with a hierarchical (two-level) partition key (`/creatorId`, `/yearMonth`). Then no single logical partition grows without limit. For example, Priya's videos from March are in one bucket, and those from April in the next.

### Pipeline state: Durable Functions history (or a `jobs` container, partition `/videoId`)

There is one orchestration (a workflow run) per video. Its instance ID is the `videoId`. This makes "start processing this video" **idempotent**. A repeated event finds that the run has already started.

### Blob Storage layout (storage account `pulsemedia`)

```text
raw/{videoId}/source.mp4
  <- original; Hot for 30 days, then Cold, then Archive
work/{videoId}/chunks/chunk_0007.mp4
  <- temporary; deleted by lifecycle rule after 2 days
v/{videoId}/master.m3u8
  <- HLS master playlist
v/{videoId}/manifest.mpd
  <- DASH manifest
v/{videoId}/720p/init.mp4
  <- CMAF init segment
v/{videoId}/720p/seg_00001.m4s
  <- CMAF media segments, shared by HLS and DASH
v/{videoId}/thumbs/thumb_0.jpg
```

Video IDs are ULIDs that look random. So file names spread naturally across Blob Storage's internal partitions. If names started with a time, all writes in the same second would hit one busy range.

### View counts

"The number on the screen and the number in the report are not the same," says Rajesh. "Which one is right?"

"The report," says Nisha. "The counter on the screen only has to be fast. We pay creators from the rows."

- **Fast counters:** Azure Managed Redis, `views:{videoId}` (INCRBY, which adds a number, from grouped batches) and `uv:{videoId}` (HyperLogLog, which counts unique items roughly).
- **The lasting record:** view events go to **Event Hubs**. Stream Analytics or Databricks adds them into hourly rows (Azure Data Explorer or Cosmos DB) for creator analytics.

> **Boundary check:** a Cosmos DB logical partition can hold at most 20 GB. That is why very busy creators need the time bucket. Also, the read model is eventually consistent (it updates a little later). A creator who opens their profile one second after uploading may not see the video yet.

**Edge cases and exceptions:**

- **Deletes.** The default (latest version) change feed does not send deletes. So mark the record as deleted and give it a TTL (time to live), so the copies can see the change. (A mode that captures deletes exists; check the current docs.)
- **Updates in the wrong order.** A retried update can arrive after a newer one. Keep `_ts` or a version number, and ignore older writes ([materialised views with the change feed](#db-cosmos-modeling/h-materialised-views-with-the-change-feed)).

> **Mini-challenge:** Why not partition `videos` by `/creatorId`, so that Priya's videos stay together?

<details><summary>Answer</summary>

The busiest reads ask for one video by `videoId`. They would then need the creator ID too, or search all partitions. Also, Priya's partition would get all her viral traffic while it grows towards the 20 GB limit ([the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem)). Partition by the key you read by.

</details>

## Step 5 · High-level design

Look for Blob Storage. It stands between the three boxes, so an upload never waits for an encoder:

```mermaid
flowchart TB
  subgraph Upload["Upload path"]
    A["Creator app"] -->|"1 · POST /videos"| API["Video API"]
    API -->|"2 · user delegation SAS"| A
    A -->|"3 · Put Block × N, parallel"| RAW["Blob: raw/"]
    A -->|"4 · upload:complete"| API
    API -->|"5 · Put Block List + validate"| RAW
  end
  subgraph Process["Processing path"]
    RAW -.->|"BlobCreated"| EG["Event Grid"]
    EG --> Q["Service Bus queue"]
    Q --> ORCH["Orchestrator per videoId"]
    ORCH --> W["Transcode workers<br/>chunk × rendition"]
    ORCH --> MOD["Moderation"]
    W --> MEDIA["Blob: v/ segments + manifests"]
    ORCH --> DB["Cosmos DB videos"]
  end
  subgraph Deliver["Delivery path"]
    V["Viewer app"] --> FD["Front Door edge cache"]
    FD -.->|"cache miss"| MEDIA
    V -->|"view beacons"| EH["Event Hubs"]
  end
```

The three boxes **scale separately**:

- **Upload** is limited by how fast Blob Storage takes in data and how fast we give out SAS links (cheap).
- **Processing** is limited by worker cores. We can add or remove them, and use spot machines.
- **Delivery** is limited by CDN capacity and cache-hit ratio. We buy this; we do not build it.

**A worked example: Priya's teaser, second by second (illustrative timings).**

| Time | What happens |
|---|---|
| 0–9 s | Create, get the SAS, then send 8 blocks of 8 MB, 4 at a time |
| 9.5 s | `upload:complete`; the API checks and commits |
| 10 s | `BlobCreated` → Event Grid → Service Bus → orchestrator |
| 12 s | Read the file details and split into 12 chunks; title moderation starts |
| 12–30 s | 60 encode tasks on 60 workers |
| 38 s | Package; frame moderation passes; status changes to `ready` with an ETag check |
| 40 s+ | Followers tap the notification; each edge fetches the segments once |

> **Why a Service Bus queue behind Event Grid, and not Event Grid alone?** Event Grid sees the new file at once. But it pushes, also when all encoders are busy, and it gives up after 24 hours at most. In the queue, 1,000 uploads simply wait, and workers take them one by one. **I'd change when** the reaction is small, such as one thumbnail, and a repeat does no harm. [Duel in detail](#why-messaging/h-service-bus-or-event-grid)

> **Boundary check:** "scale separately" stops at the joins. If Event Grid cannot deliver to Service Bus, processing gets no work, but uploads still look healthy. Watch the hand-offs, not only the three boxes.

## Step 6 · Deep dives

**ABR** (adaptive bitrate) means the player changes video quality to suit your network.

> [!IMPORTANT]
> Cache-hit ratio matters most for cost. It is the share of requests that the CDN answers without going to storage.

### Deep dive 1 · Resumable, chunked uploads straight to Blob Storage

[Chapter 10](#sd-data-pipelines) introduced the idea. Here is the full method at PulseStream size.

**The everyday analogy:** you post a twelve-volume encyclopaedia as twelve numbered parcels. If volume 7 is lost, you send only volume 7 again. The library puts the set on the shelf only when your covering letter lists all twelve in order. That letter is Put Block List. But the library throws parcels without a letter away after about a week.

**The algorithm in plain English:**

1. The app calls `POST /v1/videos`. The API creates the video record (`status = uploading`) and returns a **user delegation SAS**. This SAS is:
   - signed with a key tied to Entra ID (Azure's sign-in service), not the storage account key
   - limited to **one blob**
   - for **write and create only**
   - valid for about 2 hours.
2. The app splits the file into **8 MB blocks** and gives each block an ID. IDs must be base64 (a text encoding) and **the same length** for every block in a blob. So use a number padded with zeros: `"000001"` → base64.
3. The app uploads 3–4 blocks **in parallel** with Put Block. Each has an MD5 checksum, so Blob Storage rejects a damaged block.
4. If the network drops, the app keeps its own list of finished block IDs. To resume, it asks `GET /upload`. The API reads the blob's **uncommitted block list** (blocks sent but not yet joined) with its own identity. The app then uploads only the missing blocks.
5. When all blocks are sent, the app calls `upload:complete` with the list in order.
   - The API checks the count, total size and the length limit.
   - Then it calls **Put Block List**.
   - Only now does the blob "exist", and Event Grid sends **BlobCreated**.
6. Blob Storage deletes blocks that are never committed after about a week. So abandoned uploads clean themselves up. (Check current behaviour in the Put Block documentation.)

This upload survives a dropped connection:

```mermaid
sequenceDiagram
  participant A as Creator app
  participant API as Video API
  participant B as Blob Storage raw
  participant EG as Event Grid
  A->>API: POST /v1/videos with size and duration
  API-->>A: videoId and a one-blob, write-only SAS
  par 3 to 4 blocks at a time
    A->>B: Put Block 000001 with its MD5
  and
    A->>B: Put Block 000002 with its MD5
  end
  Note over A,B: The network drops halfway
  A->>API: GET upload status
  API->>B: read the uncommitted block list
  API-->>A: block IDs already uploaded
  A->>B: Put Block for the missing IDs only
  A->>API: upload complete, with the ordered block IDs
  API->>API: check count, size and limits
  API->>B: Put Block List
  B-)EG: BlobCreated starts the pipeline
```

```csharp
// Shape only — check names against the Azure.Storage.Blobs version you install.
public async Task<Uri> CreateUploadSasAsync(string videoId, CancellationToken ct)
{
    var service = new BlobServiceClient(new Uri("https://pulsemedia.blob.core.windows.net"),
                                        new DefaultAzureCredential());

    // A user delegation key is signed by Entra ID; cache it (valid up to 7 days) and reuse.
    UserDelegationKey key = await _keyCache.GetOrAddAsync(() =>
        service.GetUserDelegationKeyAsync(DateTimeOffset.UtcNow.AddMinutes(-5),
                                          DateTimeOffset.UtcNow.AddHours(12), ct));

    var blob = service.GetBlobContainerClient("raw").GetBlobClient($"{videoId}/source.mp4");

    var sas = new BlobSasBuilder
    {
        BlobContainerName = "raw",
        BlobName          = $"{videoId}/source.mp4",
        Resource          = "b",                                  // one blob only
        StartsOn          = DateTimeOffset.UtcNow.AddMinutes(-5),  // tolerate clock skew
        ExpiresOn         = DateTimeOffset.UtcNow.AddHours(2),
        Protocol          = SasProtocol.Https
    };
    sas.SetPermissions(BlobSasPermissions.Create | BlobSasPermissions.Write);  // no read, no delete, no list

    return new BlobUriBuilder(blob.Uri)
    {
        Sas = sas.ToSasQueryParameters(key, service.AccountName)
    }.ToUri();
}
```

```csharp
// Server-side commit after validation — shape only.
public async Task CompleteUploadAsync(string videoId, IReadOnlyList<string> blockIds, CancellationToken ct)
{
    var blob = _raw.GetBlockBlobClient($"{videoId}/source.mp4");
    BlockList uncommitted = await blob.GetBlockListAsync(BlockListTypes.Uncommitted, cancellationToken: ct);

    var have = uncommitted.UncommittedBlocks.ToDictionary(b => b.Name, b => b.SizeLong);
    if (blockIds.Any(id => !have.ContainsKey(id))) throw new UploadIncompleteException(videoId);

    long total = blockIds.Sum(id => have[id]);
    if (total > MaxUploadBytes) throw new UploadTooLargeException(videoId, total);

    // Committing is idempotent for the same list: a retried "complete" does no harm.
    await blob.CommitBlockListAsync(blockIds,
        new CommitBlockListOptions { HttpHeaders = new BlobHttpHeaders { ContentType = "video/mp4" } }, ct);

    await _videos.PatchStatusAsync(videoId, VideoStatus.Processing, ct);  // BlobCreated will start the pipeline
}
```

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Through API servers** | The app sends the file to our API, which writes it to storage | Tiny files, early first version (MVP) | The API servers spend their bandwidth moving files. One slow upload holds a connection open. |
| **Direct to Blob, single PUT** | One SAS, one request | Files under tens of MB on good networks | If the connection drops, it starts again from zero |
| **Direct to Blob, Put Block + Put Block List** | Blocks go in parallel, can resume, commit at the end | **Phone video**, unreliable networks (our choice) | The client must manage block IDs. Check before commit. |
| **tus protocol server** | An open protocol for resumable uploads, on your own server | Multi-cloud, existing tus clients | You run the upload servers (and pay their bandwidth) again |

> **Watch out!** A public app must never get a SAS signed with the **account key**. If it leaks, you can only cancel it by changing the key, and that breaks every other client. A user delegation SAS plus stored access policies limits the damage. Entra ID also records who asked for the key.

**A worked example:** the teaser is 61,234,567 bytes. That is seven full 8 MiB blocks plus a last block of 2,514,311 bytes, with IDs `000001` to `000008`.

- Priya uploads on a train.
- Blocks 1–5 arrive. Block 6 is half sent when the train enters a tunnel.
- Later the app asks `GET /upload`, gets back five IDs, and sends 6, 7 and 8.
- Wasted data: half of one block, not 61 MB.

> **Boundary check:** a block blob holds at most 50,000 blocks (check current limits). So the block size limits the file size. Resume covers only the upload. If the phone deletes its local file first, nothing can resume.

**Edge cases and exceptions:**

- **Block IDs of different lengths** are rejected within one blob. IDs named `block1` … `block10` without padding work for nine blocks and fail on the tenth.
- **The app is closed during the upload.** Save the block list on the device after every confirmed block, not only in memory.

> **Mini-challenge:** A release builds block IDs as `Convert.ToBase64String(Encoding.UTF8.GetBytes($"block{i}"))`. Tests with 40 MB videos pass. What will users report next week?

<details><summary>Answer</summary>

"Uploads over about 75 MB always fail." `block9` is six bytes and `block10` is seven. So the encoded IDs have different lengths, and Blob Storage rejects block 10. Use a fixed-width number such as `i.ToString("D6")`.

</details>

### Deep dive 2 · The transcoding pipeline as a DAG of retryable steps

A DAG is a set of steps in a fixed order with no loops. One FFmpeg command that does everything for one upload works for 100 creators. At a million uploads a day it fails in three ways:

- It is slow: one long job per video, one step after another.
- It breaks easily: a crash at 95% loses all the work.
- It is hard to scale: it cannot use more than one machine.

**The everyday analogy:** one chef cooks a 300-guest dinner alone. Or a team of chefs, where each station fills plates at the same time and one person puts them together. We cut at keyframes (full pictures in the video), like cutting a cake along lines the baker already marked. But the encoder's quality control restarts at each chunk, so quality can drop slightly at the joins. Real pipelines are tuned for this.

**The algorithm in plain English:**

1. **Probe** (inspect the file). Run `ffprobe` to read the length, resolution, frame rate, codecs and rotation. Reject anything that is not really a video, is too long, or is damaged. This is cheap and catches bad files early.
2. **Split at keyframes.** Cut the source into chunks of about 4–6 seconds. Cut only at keyframes (GOP boundaries; a GOP is a group of frames that starts with a keyframe). Then each chunk can be read on its own.
3. **Fan out** (send the work to many workers). For each chunk × rendition pair, add one **encode task** to the queue. A 60-second video with 12 chunks and 5 renditions is **60 small tasks**. They run in parallel on 60 workers.
4. **Fan in** (collect the results). When all tasks for one rendition are done, join its encoded chunks without encoding again. Then **package** them into CMAF fragmented-MP4 segments, plus HLS playlists and a DASH manifest.
5. **Thumbnails** run at the same time: take sample frames, pick sharp ones that are not black, and make 3 choices.
6. **Moderation** checks sample frames, the title and the caption (Deep dive 5).
7. **Publish.** Write the manifests last. Change `status` to `ready` with an ETag check (a version check). Send a `VideoPublished` event for the feed and notifications.

```mermaid
flowchart TB
  P["Probe and validate"] --> S["Split at keyframes<br/>12 chunks"]
  P --> T["Thumbnails"]
  P --> M1["Moderation: title and caption"]
  S --> E1["Encode chunk × 1080p"]
  S --> E2["Encode chunk × 720p"]
  S --> E3["Encode chunk × 480p · 360p · 240p"]
  E1 --> K["Concat + package CMAF<br/>HLS and DASH manifests"]
  E2 --> K
  E3 --> K
  S --> M2["Moderation: sampled frames"]
  K --> PUB["Publish: status ready"]
  T --> PUB
  M1 --> PUB
  M2 --> PUB
```

**Rules that keep it working in production:**

- **Every step is idempotent.** It writes its output to a **fixed, predictable path**, such as `work/{videoId}/enc/720p/chunk_0007.mp4`. A retried step writes over the same path. You never get two half-written copies.
- **Every step saves its result** in the workflow history. After a crash, work restarts at the **failed step**, not from the beginning.
- **Retries have limits.**
  - For short-lived errors (a machine taken away, a storage timeout), try 3 times, waiting longer each time.
  - For permanent errors (a damaged file, an unsupported codec), stop at once with `status = failed` and a reason the creator can read.
- **Priority lanes.** Short videos and creators with many followers go into a higher-priority queue. More people are waiting for them, so each minute of delay costs more. Every video is still processed, so it stays fair.
- **Give the pipeline a version.** Save `pipelineVersion` on the video. When you change the ladder or codec settings, you can reprocess only some videos.

**Orchestration options:**

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Durable Functions** (fan-out/fan-in) | The workflow is written as code. History is saved. Instance ID = `videoId`. | .NET teams, medium fan-out, a clear DAG | The orchestrator code must give the same result on every replay (deterministic). Check the backend's speed limits (the Durable Task Scheduler backend is built for higher scale — check status). |
| **Service Bus + small state machine** | Each step is a queue. A `jobs` record tracks progress with ETags. | Full control, very high scale | You build the retries, timeouts and monitoring yourself |
| **Argo Workflows on AKS** | A YAML DAG. Each step is a container. | Teams already on Kubernetes, GPU pools | You must run the cluster and the workflow controller |
| **Azure Batch** | Jobs and tasks on pools of VMs, including spot VMs | Very large encoding with sudden peaks | Simpler workflow features. Add another tool for the DAG. |
| **Partner media service** | A managed transcode API | Small teams that need to launch fast | You pay per minute, with less control of the ladder and quality |

> **Watch out!** **Azure Media Services was retired in June 2024.** Old guides that say "just use AMS encoding and streaming endpoints" no longer work. On Azure today you run your own encoders (FFmpeg on Container Apps jobs, Azure Batch or AKS) or use a partner media platform. This design runs its own.

The worker is a simple loop: take a task, download the chunk, run FFmpeg, upload the result, mark the message done.

```csharp
// Container Apps job worker (KEDA scales replicas on queue length) — shape only.
public sealed class EncodeWorker(ServiceBusProcessor processor, BlobContainerClient work) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        processor.ProcessMessageAsync += async args =>
        {
            var task = args.Message.Body.ToObjectFromJson<EncodeTask>();   // videoId, chunk, rendition, settings
            var input  = Path.Combine(Path.GetTempPath(), $"{task.VideoId}_{task.Chunk}.mp4");
            var output = Path.Combine(Path.GetTempPath(), $"{task.VideoId}_{task.Chunk}_{task.Rendition}.mp4");

            await work.GetBlobClient(task.ChunkPath).DownloadToAsync(input, stop);

            // -g = GOP size fixed so every rendition has keyframes at the same timestamps (needed for ABR switching)
            var args0 = $"-y -i {input} -c:v libx264 -preset medium -b:v {task.BitrateKbps}k " +
                        $"-maxrate {task.BitrateKbps * 1.2:F0}k -bufsize {task.BitrateKbps * 2}k " +
                        $"-vf scale=-2:{task.Height} -g {task.Fps * 2} -keyint_min {task.Fps * 2} -sc_threshold 0 " +
                        $"-an {output}";   // no audio here: it's encoded once for the whole file, so chunk joins don't click
            await FfmpegRunner.RunAsync(args0, timeout: TimeSpan.FromMinutes(5), stop);

            // Deterministic output path: a retry overwrites, never duplicates.
            await work.GetBlobClient(task.OutputPath).UploadAsync(output, overwrite: true, stop);
            await args.CompleteMessageAsync(args.Message, stop);
        };
        processor.ProcessErrorAsync += e => { /* log; transient errors retry via redelivery, max delivery count → DLQ */ return Task.CompletedTask; };
        await processor.StartProcessingAsync(stop);
        await Task.Delay(Timeout.Infinite, stop);
    }
}
```

> **Aha!** Look at `-g`, `-keyint_min` and `-sc_threshold 0`. They force **keyframes at the same times in every rendition**. Then a player can jump from 720p to 360p between segments with no visible fault. If you forget them, quality switching shows green blocks and stutter. This is one of the most common video bugs that "works in the demo, breaks in production".

**A worked example:** the teaser splits into 12 chunks, so there are 60 encode tasks.

- A spot machine running the 720p task for chunk 7 is taken away.
- Its Service Bus lock expires, and the message is delivered again.
- Another worker writes the same path, `work/01JD8K…/enc/720p/chunk_0007.mp4`.
- The history shows 59 done and one retried. Fan-in waits a few seconds.
- Nobody encodes the other 59 again.

> **Boundary check:** fan-out is only as fast as its slowest task. So a time limit per task matters more than average speed. For a 10-second clip, the cost of managing the workflow is bigger than the gain. Encode short videos whole.

**Edge cases and exceptions:**

- **Audio across chunks.** Say you encode AAC audio per chunk and join it. You hear a click at every join, because the encoder adds extra samples at the start. Encode audio once, as its own task. The worker above uses `-an` (no audio).
- **Variable frame rate (VFR).** Phones often record this way. Change it to a constant rate in the probe step. If not, a fixed `-g` no longer lines up keyframes across renditions.

> **Mini-challenge:** A teammate changes the worker to write `work/{videoId}/enc/720p/{Guid.NewGuid()}.mp4`. What goes wrong on a retry?

<details><summary>Answer</summary>

The retry writes a **second** file. Fan-in sees two outputs for one chunk, or one file stays in storage forever. With fixed paths, a retry writes over the old file. With random paths, it makes a copy. The file name is what makes the step idempotent.

</details>

### Deep dive 3 · The ABR ladder, codecs and packaging

**In plain English:**

- The codec decides how small the video gets.
- The ladder decides which sizes exist.
- Packaging labels the pieces so any player can find them.

**Codecs** are like shipping boxes. A better codec packs the same video into a smaller box. But it takes longer to pack, and not every device can open it.

| Codec | Compression vs H.264 (rough) | Device support | Encode cost | Licensing | Our use |
|---|---|---|---|---|---|
| **H.264 / AVC** | Baseline | Works everywhere | Lowest | Patent pools | **Every video, every rendition**: the safe fallback |
| **H.265 / HEVC** | Roughly 30–50% smaller at similar quality | Most modern phones; only some browsers | Higher | Complex patent pools | Optional extra ladder for iOS and newer Android devices |
| **VP9** | Similar to HEVC | Android and Chrome; web | Higher | Royalty-free | Optional for web |
| **AV1** | Roughly 30% smaller than HEVC | Growing (newer chips can decode it) | Highest (much slower to encode in software) | Royalty-free | Only for the **most-watched** videos, where the bandwidth saved pays for the encoding |

The compression figures are typical claims from public codec tests. Real savings depend on the content and settings. Measure on your own videos.

> **Aha!** Choosing a codec is a **money** decision. You pay for encoding **once per video**. You pay for delivery **once per view**. A video watched 50 million times saves a lot of egress in AV1. A video watched 40 times never pays back the AV1 encode. So PulseStream encodes everything in H.264. Later, in a background queue, it **encodes popular videos again** in better codecs. View counts start this "popular video upgrade" job.

**Per-title encoding** means choosing settings for each video. A person talking to the camera needs far fewer bits than fireworks over a stadium. So do not use one fixed ladder.

Study how complex each video is, and pick bitrates for each title (or each scene). Netflix's engineering blog made this idea popular. It saves bandwidth at the same visible quality. The cost is an extra analysis step.

**Packaging with CMAF.** In the past, HLS used MPEG-TS segments and DASH used fragmented MP4. So you stored everything **twice**. **CMAF** (Common Media Application Format) is a standard fragmented-MP4 segment that **both** HLS and DASH can use. You store one set of segments and write two small manifests.

```plaintext
# master.m3u8 (HLS master playlist) — illustrative
#EXTM3U
#EXT-X-VERSION:7
#EXT-X-INDEPENDENT-SEGMENTS
#EXT-X-STREAM-INF:BANDWIDTH=5500000,RESOLUTION=1080x1920,CODECS="avc1.640028,mp4a.40.2"
1080p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=3300000,RESOLUTION=720x1280,CODECS="avc1.64001f,mp4a.40.2"
720p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=1350000,RESOLUTION=480x854,CODECS="avc1.4d401e,mp4a.40.2"
480p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=360x640,CODECS="avc1.4d401e,mp4a.40.2"
360p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=480000,RESOLUTION=240x426,CODECS="avc1.42c015,mp4a.40.2"
240p/index.m3u8
```

```plaintext
# 720p/index.m3u8 (media playlist for one rendition) — illustrative
#EXTM3U
#EXT-X-VERSION:7
#EXT-X-TARGETDURATION:4
#EXT-X-PLAYLIST-TYPE:VOD
#EXT-X-MAP:URI="init.mp4"
#EXTINF:4.000,
seg_00001.m4s
#EXTINF:4.000,
seg_00002.m4s
…
#EXT-X-ENDLIST
```

**Segment length** is a trade-off:

| Segment length | Pros | Cons |
|---|---|---|
| **2 s** | Starts faster, changes quality faster, less delay for live | 2× the requests (more CDN request cost, more extra data), weaker compression (more keyframes) |
| **4 s** (our VOD choice) | A good balance for short video | — |
| **6–10 s** | Fewer requests, better compression | Slower to start and switch; a bad segment hurts for longer |

VOD means video on demand, so not live.

**A worked example: when is AV1 worth it? (illustrative)**

- The teaser reaches 50 million views. At 7.5 MB each, that is about 375 TB delivered. Even with a careful guess of 30% saved, you avoid roughly 112 TB of egress.
- A cooking clip reaches 40 views and saves 90 MB.
- Both cost the same AV1 encode.

The rule, without prices:

```text
Re-encode in AV1 when:
  expected future views x bytes per view x saving
    x P_egress
  > extra core-hours x P_core_hour
```

> **Boundary check:** a better codec saves bytes only on devices that can decode it, ideally in hardware. Software AV1 on an older phone drains the battery. So send AV1 only to apps that report hardware support.

**Edge cases and exceptions:**

- **HDR footage** (high dynamic range). Recent iPhones record HDR. If you convert it to normal (SDR) H.264 without tone mapping (adjusting the colours), it looks pale. Tone-map in the pipeline.
- **Segments and GOPs.** Every segment starts on a keyframe. So the segment length must be a whole multiple of the GOP: 2-second GOPs fit 4-second segments.

> **Mini-challenge:** Someone sets 5-second segments but leaves `-g` at two seconds of frames. What happens?

<details><summary>Answer</summary>

The packager can only cut at keyframes. So "5-second" segments come out as 4 or 6 seconds, unevenly. The playlist's target length no longer matches the real one, and some players stop. Change GOP and segment length together.

</details>

### Deep dive 4 · How adaptive bitrate playback actually works

"So our server sees the weak network of Raju's cousin and sends a smaller video?" asks Amit.

"No," says Ritu. "The clever part happens **in the player**, on the phone. The server only publishes the menu of choices. The phone orders, one piece at a time."

**The everyday analogy:** driving through patches of fog. You choose your speed by how far you can see (the buffer) and how the traffic moves (throughput). You change lanes only at junctions (segment edges). But a driver sees fog coming. A player learns the network got worse only after a download is already slow.

**The algorithm in plain English** (simplified; real players mix these signals):

1. **Fetch the master manifest** and see the menu: five renditions with the bandwidth each needs.
2. **Start low.** Pick a modest rendition (say 360p), so the first picture appears fast. In the first two seconds, starting fast matters more than sharpness.
3. **Measure while downloading.** For each segment, measure throughput (real network speed): segment bytes ÷ download time. Keep a smoothed estimate, such as a moving average that reacts faster to drops than to rises.
4. **Watch the buffer.** The buffer is how many seconds of video are downloaded but not yet played.
   - If the buffer is **healthy** (above about 15 s) and speed is well above what the next rendition needs, **step up** one level.
   - If the buffer is **shrinking** or below a safe limit (about 5 s), **step down**, maybe several levels at once.
5. **Switch only between segments.** All renditions have keyframes at the same times (Deep dive 2). So the next segment can come from another rendition smoothly.
6. **Respect the device.** Do not fetch 1080p for a small preview 360 pixels wide, or when the user chose "data saver".

```mermaid
sequenceDiagram
  participant P as Player
  participant E as Front Door edge
  P->>E: GET master.m3u8
  E-->>P: menu of 5 renditions
  P->>E: GET 360p/seg_00001.m4s
  E-->>P: 4 s of video, fast download
  Note over P: buffer growing, throughput high
  P->>E: GET 720p/seg_00002.m4s
  E-->>P: 4 s of video
  Note over P: network drops, buffer shrinking
  P->>E: GET 360p/seg_00003.m4s
  E-->>P: 4 s of video
```

| Player strategy | Idea | Strength | Weakness |
|---|---|---|---|
| **Throughput-based** | Choose the highest bitrate below the measured bandwidth × a safety factor | Simple, reacts fast | Changes too often on unstable mobile networks |
| **Buffer-based** (BBA-style) | Choose by buffer level: low buffer → low rendition | Fewer stops, stable | Takes longer to reach high quality at the start |
| **Hybrid / model-based** | Use both, sometimes with predictions | The best of both | More complex; needs tuning and measurement data |

For PulseStream, use a well-tested player (the built-in player on iOS, ExoPlayer/Media3 on Android, a well-known web player). **Tune it with your own beacon data**: start-up time, rebuffer ratio and average bitrate for each network type.

> **Try this yourself:**
> 1. Run FFmpeg on your computer to make a 3-rendition HLS ladder from any phone video.
> 2. Serve the folder with a static file server.
> 3. Open it in a browser HLS player.
> 4. In the browser's dev tools, slow the network to "Slow 3G".
>
> Watch the player move to lower renditions in the network tab. That is ABR, live.

**A worked example:** Raju's cousin watches the teaser on a bus leaving town (illustrative).

| Segment | Throughput | Buffer | Choice | Why |
|---|---|---|---|---|
| 1 | Unknown | 0 s | 360p | Start low for a fast first picture |
| 2 | 4.0 Mbps | 4 s | 720p | Room to go up; buffer too small for 1080p |
| 3 | 0.9 Mbps | 6 s | 360p | Signal gets weak; go down two levels at once |
| 4 | 0.6 Mbps | 4 s | 240p | Buffer is below the safe limit |
| 5 | 2.5 Mbps | 5 s | 360p | Getting better; go up slowly |

The video never stops to load. For a few seconds, the picture only gets softer.

> **Boundary check:** ABR cannot create bandwidth. If the network is slower than the lowest level needs, the player stops to load whatever it does. Also, a 15-second video ends before the player settles. So base the first choice on the bandwidth seen in the last session.

**Edge cases and exceptions:**

- **Moving from Wi-Fi to 4G** makes the speed estimate out of date. Reset it, or trust it less, when the network changes.
- **Loading feed videos early** competes with the video that is playing. Preload only one low-quality segment, and only when the buffer is healthy.

> **Mini-challenge:** After a release, start-up time on 3G doubles, but measured speed is the same. The release preloads the next three videos at 720p. Explain.

<details><summary>Answer</summary>

Three 720p preloads share the small 3G connection with the current video. So its first segment arrives slowly, and later segments use lower levels. Preload fewer videos, at lower quality, and only when the buffer is healthy.

</details>

### Deep dive 5 · Moderation, metadata and the publish flow

**In plain English:** before anyone can watch, machines check the pictures, title and words.

- Clearly fine videos go live.
- Clear rule breaks are blocked.
- Unsure cases go to a person.

The change to "ready" happens exactly once.

**The everyday analogy:** airport security happens before the gate, not after take-off. Most bags pass the scanner, and a few are opened by hand. But a video can be found unsafe after "take-off". So there is a `ready → blocked` path.

**The publish state machine** (the allowed statuses and moves between them):

```mermaid
flowchart TB
  U["uploading"] --> PR["processing"]
  PR --> MO["moderating"]
  MO -->|"automated pass"| RD["ready"]
  MO -->|"uncertain"| HR["human review"]
  HR -->|"approve"| RD
  HR -->|"reject"| BL["blocked with reason"]
  MO -->|"clear violation"| BL
  PR -->|"permanent error"| FL["failed with reason"]
  RD -->|"report upheld"| BL
```

**The algorithm in plain English:**

1. **Moderation runs at the same time** as encoding:
   - take sample frames (say 1 per second, plus scene changes) and check them with **Azure AI Content Safety** image analysis
   - check the title, caption and the automatic transcript (spoken words as text) with Content Safety text analysis
   - optionally run **Azure AI Video Indexer** for more detail: text shown on screen (OCR), a transcript of speech, labels.
2. Combine the results into one of three decisions:
   - **pass**: every category is below its limit
   - **block**: a serious category is above a high limit
   - **human review**: anything in between, or a high-risk category such as banned products on a shopping platform.
3. **Publish only after moderation passes.** PulseStream sells through Drops, so "publish now, review later" is too risky. The cost is a few extra seconds before the video goes live.
4. Publishing is a **conditional update** on the video record (`status: moderating → ready`) with the ETag. That means "change it only if nobody else changed it". So two processes (say a retried step and a human approval) cannot change it twice.
5. Send `VideoPublished` through the change feed or an outbox (a table of messages waiting to be sent; [outbox pattern](#messaging-outbox)). The feed update ([Case study 3](#sd-case-news-feed)) and notifications listen for it.

| Policy | Time to live | Risk | When it fits |
|---|---|---|---|
| **Moderate before publish** (our choice) | Seconds to minutes | Lowest | Shopping, children on the platform, regulated categories |
| **Publish to followers, moderate before wide distribution** | At once for followers | Medium | Large social platforms with strong reporting tools |
| **Publish now, moderate later** | At once | Highest | Only low-risk internal tools |

**A worked example (illustrative):**

- A creator uploads a 45-second video selling a "self-defence keyring".
- The title text passes. One sample frame gets a middle score for weapons.
- The video goes to `human review` with that frame highlighted.
- A reviewer sees a sharpened metal spike. The banned-items list covers it, so the reviewer rejects the video.
- Minutes after upload, the creator sees the reason and a link to appeal.

> **Boundary check:** automatic moderation checks known categories at the time it runs. It misses harm that depends on context, or speech with no transcript. Rules can also change after publishing. "Passed" is not forever. Keep user reports and repeat checks.

**Edge cases and exceptions:**

- **Takedown with a year-long cache.** Blocking must stop the API returning the manifest **and** purge (delete cached copies of) its paths at Front Door. For legal takedowns, purge the segments too.
- **Edits after publishing.** Run text moderation again on every caption or title edit.

> **Mini-challenge:** A retried publish step and a reviewer's "reject" run at the same time on one video. Both use the ETag. What can happen?

<details><summary>Answer</summary>

The first conditional write wins. The other one fails the check and reads the record again. If publish won, the reject goes through `ready → blocked` with a purge. Nothing changes twice without anyone knowing ([no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates)).

</details>

### Deep dive 6 · Storage tiering and retention: taming 255 PB

Most short videos follow the same pattern (a power law): many views in the first days, then almost none, forever. Only a few stay popular. For example, everybody wants to see a Diwali teaser before Diwali. In March, hardly anybody opens it.

**In plain English:** pay less for bytes nobody reads. Move old originals and unwatched segments to cheaper storage tiers automatically. Delete temporary files.

**The everyday analogy:** family photos. This month's photos are on your phone. Last year's are in a box in the cupboard. The 2009 wedding album is in the loft: cheap to keep, but you need a ladder and an evening to get it. Archive is the loft.

**Actions, from the biggest effect to the smallest** (illustrative effects; measure yours):

| Lever | How | Effect |
|---|---|---|
| **Don't keep the original hot** | Move `raw/` to **Cold** after 30 days and **Archive** after 180 (a lifecycle management rule, which moves files by age) | The original is about 40% of stored bytes. It is needed only for rare re-encodes. |
| **Tier renditions by last access** | Turn on **last access time tracking**. Move segments not read for 60 days to **Cool**, and for 180 days to **Cold**. | Rarely watched videos sit on cheaper tiers. Reads still work, but each read costs more. |
| **Drop top levels for rarely watched videos** | After 1 year with fewer than N views, delete 1080p (keep 720p and below) | A large saving. Quality drops only on videos that almost nobody watches. |
| **Delete temporary work** | `work/` is deleted after 2 days | Stops it growing unnoticed |
| **Re-encode on demand** | Keep the original plus one middle rendition. Make the others again if the video gets views again. | Saves the most, but the first new viewer has to wait |

This is what the lifecycle rules below do to each kind of blob:

```mermaid
stateDiagram-v2
  state "Original, Hot" as RawHot
  state "Original, Cold" as RawCold
  state "Original, Archive" as RawArchive
  state "Segments, Hot" as SegHot
  state "Segments, Cool" as SegCool
  state "Segments, Cold" as SegCold
  state "Work chunks" as Work
  [*] --> RawHot: upload committed
  RawHot --> RawCold: 30 days after modification
  RawCold --> RawArchive: 180 days after modification
  [*] --> SegHot: video published
  SegHot --> SegCool: 60 days since the last read
  SegCool --> SegHot: read again, auto-tiered back
  SegCool --> SegCold: 180 days since the last read
  [*] --> Work: pipeline writes chunks
  Work --> [*]: deleted after 2 days
  note right of RawArchive: must be rehydrated before any read, so never for streaming
```

```json
{
  "rules": [
    { "name": "raw-to-cold-then-archive", "enabled": true, "type": "Lifecycle",
      "definition": {
        "filters": { "blobTypes": [ "blockBlob" ], "prefixMatch": [ "raw/" ] },
        "actions": { "baseBlob": {
          "tierToCold":    { "daysAfterModificationGreaterThan": 30 },
          "tierToArchive": { "daysAfterModificationGreaterThan": 180 } } } } },
    { "name": "media-by-last-access", "enabled": true, "type": "Lifecycle",
      "definition": {
        "filters": { "blobTypes": [ "blockBlob" ], "prefixMatch": [ "v/" ] },
        "actions": { "baseBlob": {
          "enableAutoTierToHotFromCool": true,
          "tierToCool": { "daysAfterLastAccessTimeGreaterThan": 60 },
          "tierToCold": { "daysAfterLastAccessTimeGreaterThan": 180 } } } } },
    { "name": "work-cleanup", "enabled": true, "type": "Lifecycle",
      "definition": {
        "filters": { "blobTypes": [ "blockBlob" ], "prefixMatch": [ "work/" ] },
        "actions": { "baseBlob": { "delete": { "daysAfterModificationGreaterThan": 2 } } } } }
  ]
}
```

(This shows the shape only. Check the current lifecycle policy format, the tier names and early-deletion rules for Cool, Cold and Archive. **Archive** blobs must be rehydrated (brought back) before reading, which takes hours. So never archive anything a viewer might stream.)

> **Watch out!** Cooler tiers are cheap to store in, but have **minimum storage periods** and **higher read charges**. Say a rule cools segments after 7 days, on a platform where old videos often become popular again. It can cost *more*. Set the limits from your own data on how often files are read.

**A worked example:** a two-year-old cooking video of Priya's becomes popular after a TV mention.

- Its segments are in Cold. Reads work at once, at a higher price per read.
- Front Door serves repeat requests after the first one.
- The original is in Archive, so a new AV1 encode waits hours for it.

Playback works at once. The upgrade does not.

> **Boundary check:** automatic move back to Hot works only from Cool. So Cold data keeps paying Cold read prices. Cooler tiers also have minimum storage periods (30, 90 and 180 days for Cool, Cold and Archive at the time of writing; check). You pay for them even if you move files out early.

**Edge cases and exceptions:**

- **The CDN hides reads.** A segment served from the edge for months never reaches the origin. So its last access time looks old, and it gets cooled. This is usually fine. But count "unwatched" from beacons, not storage logs.
- **Cleanup runs before a retry.** `work/` is deleted after 2 days. A pipeline restarted later must split `raw/` again.

> **Mini-challenge:** A video waited in human review over a long weekend. On day 4 someone restarts it, and fan-in fails with "chunk not found". Why, and how do you fix it?

<details><summary>Answer</summary>

The lifecycle rule deleted `work/` after 2 days. Make each step check its inputs, and split `raw/` again if they are missing. Also alert on workflows older than the cleanup period.

</details>

### Deep dive 7 · CDN delivery with Front Door

Delivery is where most of the money goes. The goal is a **very high cache-hit ratio** with **correct** caching. For example, a million people watch Priya's teaser. Each edge should ask storage for it once, not once per viewer.

**In plain English:**

- Keep copies of popular segments near viewers.
- Give identical things identical names.
- Never reuse a name for new content.

**The everyday analogy:** a newspaper is printed once, and newsagents hand it out. A correction goes in **tomorrow's** edition. Nobody rubs out yesterday's paper in every shop. A new version in the file path is tomorrow's edition.

**Cache rules** (what is kept for how long):

| Object | Changes? | Cache-Control from origin | Front Door caching | Why |
|---|---|---|---|---|
| Media segments `*.m4s`, `init.mp4` | **Never** (fixed content, versioned paths) | `public, max-age=31536000, immutable` | Cache, ignore query string | Segments are most of the bytes, so cache them forever |
| VOD media playlists `index.m3u8` | No, after publish | `public, max-age=86400` | Cache | Safe, because they are written once at publish |
| Master playlist `master.m3u8` | Rarely (e.g. the AV1 upgrade adds a rendition) | `public, max-age=300` | Cache | A short TTL lets an upgrade appear within minutes |
| Thumbnails | Rarely (the creator picks another) | `public, max-age=86400` + versioned filename | Cache | A new choice gets a new filename |
| Live playlists | Every segment | `max-age=1` (or 2) | Cache for a second or two | Turns thousands of identical requests into one per second |

**Rules that protect the cache-hit ratio:**

- **Versioned paths that never change.** If a segment must change, write a **new path** (`v/{videoId}/v2/…`) and point the manifest to it. Never write over a cached URL and hope.
- **A clean cache key.** Remove tracking query strings. Same object = same key.
- **Protect the origin.** Connect Front Door to the storage account over **Private Link** (Premium tier), so only Front Door can read `v/`. Then users cannot skip the CDN and use up origin bandwidth.
- **The first viral minutes.** A new video from Priya gets many requests from many edges at once. The `VideoPublished` handler can **pre-warm** (load in advance) a few of the busiest edge locations by fetching the first segments and manifests. Check what Front Door offers for request collapsing (joining identical requests) and origin shielding in your setup. Measure your origin request rate during a test Drop.
- **Private or paid videos.** An edge cache cannot check a signature for each user unless the CDN supports token authentication. **Check what Front Door can do today.** There are three common designs:
  1. **Paths that cannot be guessed, with the manifest behind sign-in.** The API gives the manifest only to users who are allowed. Segment URLs contain long random IDs and can be cached. This is good enough for "followers-only" content.
  2. **Short-lived signed segment URLs, checked at the origin.** Every request misses the cache, which is expensive at scale. Use this only for low-volume content.
  3. **DRM** (Widevine, FairPlay, PlayReady through a licence partner). Segments are encrypted and can be cached. The *licence* controls access. This is right for premium paid content.

A Front Door rule (shape only, Bicep fragment):

```bicep
// Cache media segments for a year, ignore query strings. Check the current Front Door rules engine schema.
resource segRule 'Microsoft.Cdn/profiles/ruleSets/rules@2024-02-01' = {
  name: 'cacheSegments'
  parent: mediaRuleSet
  properties: {
    order: 1
    conditions: [
      {
        name: 'UrlFileExtension'
        parameters: {
          typeName: 'DeliveryRuleUrlFileExtensionMatchConditionParameters'
          operator: 'Equal'
          matchValues: [ 'm4s', 'mp4' ]
          transforms: [ 'Lowercase' ]
        }
      }
    ]
    actions: [
      {
        name: 'RouteConfigurationOverride'
        parameters: {
          typeName: 'DeliveryRuleRouteConfigurationOverrideActionParameters'
          cacheConfiguration: {
            queryStringCachingBehavior: 'IgnoreQueryString'
            cacheBehavior: 'OverrideAlways'
            cacheDuration: '365.00:00:00'
            isCompressionEnabled: 'Disabled'   // video is already compressed
          }
        }
      }
    ]
  }
}
```

**A worked example:** the web team adds `?sid={sessionId}` to segment URLs to help debugging.

- Under the rule above, nothing changes.
- On a route set to cache every unique URL, each viewer's segments become separate objects.
- Then the hit ratio falls sharply, and origin egress rises by tens of Gbps within minutes.
- A hit-ratio alert catches it at once. The invoice shows it a month late.

> **Boundary check:** `max-age=31536000` is the longest an edge **may** keep a segment. It is not a promise. Edges remove files that are rarely asked for. So rarely watched videos mostly miss the cache. The 97% comes from the popular videos.

**Edge cases and exceptions:**

- **CORS for web players** (the browser rule for calling another domain). A player on `www.` fetching from `media.` needs CORS headers on media responses. Send the same headers for every request, so they do not split the cache.
- **Use purge only for special cases**: takedowns and mistakes. If you need to purge to publish, your paths are not versioned.

> **Mini-challenge:** `master.m3u8` gets the same one-year immutable header as segments. Next week the AV1 upgrade adds a rendition. Who sees it?

<details><summary>Answer</summary>

Almost nobody. Edges and players keep the old master for up to a year. Keep the short TTL on master playlists, or publish the upgraded master at a new versioned path.

</details>

### Deep dive 8 · Counting views at 100,000 per second

A view counter looks very easy (`UPDATE videos SET views = views + 1`). It is a classic trap. Priya's new video can get **tens of thousands of views per second**. A single counter row or record becomes the busiest object in the system. Every add has to wait for the same lock or partition. For example, the counter stands at 500, and two phones report a view together. One has to wait until the other has written 501.

**The everyday analogy:** counting an election. Each polling station counts its own box and phones one number to the centre. Voters do not each phone the officer in charge. But a beacon can be lost (the app is closed). So view counts are a little low, and we accept that.

**The algorithm in plain English:**

1. **Define a view.** For example: at least 3 seconds watched, and one counted view per `(viewer, video)` every 30 minutes. Write the rule down. Creators and advertisers will ask.
2. **The client sends beacons** in groups every ~10 seconds to a small receiving service. It writes them to **Event Hubs** (split by `videoId`). No database write happens on this busy path.
3. **A stream job** (Azure Stream Analytics, or Spark on Databricks):
   - removes duplicates by `(viewerId, videoId, 30-minute window)`
   - adds up counts per video every 10 seconds
   - sends **one increment per video per window**.
4. **Add to Redis** with that total (`INCRBY views:{videoId} 4127`), and add viewers to a **HyperLogLog** for unique counts.
5. **Save hourly totals** to the analytics store. This is the true record for creator analytics and payments. The Redis number is only the number we **show**.
6. **Show rounded numbers**: "1.2M views". Nobody needs the exact last view on a video page. Rounding also hides the few seconds of delay.

The whole counting path, from beacon to screen:

```mermaid
flowchart LR
  p["Player beacons<br/>batched every 10 s"] --> ing["Ingestion endpoint"]
  ing --> eh["Event Hubs<br/>partitioned by videoId"]
  eh --> sa["Stream Analytics<br/>dedupe per viewer per 30 min,<br/>aggregate per 10 s"]
  sa -->|"one INCRBY per video per window"| red["Azure Managed Redis<br/>views counter + HyperLogLog"]
  sa -->|"hourly totals"| adx["Azure Data Explorer<br/>the source of truth"]
  red --> show["Video page<br/>1.2M views"]
  adx --> pay["Creator analytics<br/>and payouts"]
```

```csharp
// After the stream job emits per-window aggregates — shape only (StackExchange.Redis).
public async Task ApplyAsync(VideoWindowAggregate a)
{
    IDatabase db = _redis.GetDatabase();
    var batch = db.CreateBatch();
    var views   = batch.StringIncrementAsync($"views:{a.VideoId}", a.CountedViews);
    var uniques = batch.HyperLogLogAddAsync($"uv:{a.VideoId}", a.ViewerIds.Select(id => (RedisValue)id).ToArray());
    batch.Execute();
    await Task.WhenAll(views, uniques);   // surface failures, so the job doesn't checkpoint a lost increment
}

public async Task<(long views, long uniques)> ReadAsync(string videoId)
{
    IDatabase db = _redis.GetDatabase();
    var views   = (long)await db.StringGetAsync($"views:{videoId}");
    var uniques = await db.HyperLogLogLengthAsync($"uv:{videoId}");   // ~0.81% standard error, ~12 KB per key
    return (views, uniques);
}
```

| Approach | Accuracy | Hot-key safety (a hot key is one very busy key) | Cost | Use |
|---|---|---|---|---|
| DB increment per view | Exact | **Fails** on viral videos | High | Never at this scale |
| Redis `INCR` per view | Exact | Better, but one key = one shard thread | Medium | Fine up to medium rates per video |
| **Stream aggregate → Redis `INCRBY`** (our choice) | Exact within the duplicate rule, seconds late | Excellent | Low | Counts shown on screen |
| Sharded counters (`views:{id}:{0..15}`, sum on read) | Exact | Excellent | Low | When you need to add every event |
| **HyperLogLog** for uniques | About 0.81% error | Excellent | ~12 KB per key | Unique viewers |
| Hourly batch to the analytics store | Exact, the true record | n/a | Low | Analytics, payments, audits |

> **Aha!** A counter that is "exact and instant" at 100k writes/s costs a great deal. "Exact within a minute" and "roughly right, within 1%, now" cost almost nothing. Ask the product owner which one each screen *really* needs. It is almost never exact and instant. (More on this kind of choice in [Chapter 7](#sd-consistency).)

**A worked example (illustrative):** in one 10-second window, 60,000 beacons arrive for the teaser.

- 18,000 are from viewers already counted in the last 30 minutes.
- 4,000 are under 3 seconds.
- The job sends one `INCRBY views:01JD8K… 38000`.
- Redis does two operations instead of 60,000.

> **Boundary check:** the number on screen and the number for payment are different things. If a Redis failover (switch to a backup) loses a few seconds of counts, nobody is hurt. Payments come from the lasting hourly store. Never pay a creator from a cache.

**Edge cases and exceptions:**

- **The busy Event Hubs partition.** If you split by `videoId`, all beacons of a viral video go in **one** partition. It has its own speed limit ([Event Hubs throughput and partitions](#sd-numbers/h-event-hubs-throughput-and-partitions)). For viral traffic, split by a hash of the session and add up in two stages.
- **Bots.** Fake views raise payments. The stream job should score and remove bots before the number is used for money.

> **Mini-challenge:** The stream job crashes and restarts from a checkpoint (saved position) 2 minutes old. What happens to Priya's shown count, and to her payment?

<details><summary>Answer</summary>

A plain `INCRBY` adds the last 2 minutes again, so the shown count is too high. The payment is safe. It comes from the lasting totals, with duplicates removed by window. Make screen updates safe to repeat for each window (store window totals, or set the value from the lasting total).

</details>

### Deep dive 9 · Live shopping streams (a short tour)

Live video is different. There is no "process, then publish". Encoding, packaging and delivery happen **all the time** while the creator talks.

**The everyday analogy:** you listen to cricket on the radio while you watch it on TV. The radio shouts "Out!" two seconds before you see the bails fall on screen. Live shopping has exactly that bug. The fix is to make the commentary wait for the picture.

**The live path in plain English:**

1. **Ingest** (receive the video). The creator's app or studio software sends a stream to a receiving point near them, using one of these:
   - **RTMP**: old, supported everywhere
   - **SRT**: works well on networks that lose data
   - **WebRTC**: the least delay, built into browsers.
2. **Live transcode** into a small ladder (say 720p/480p/240p) as the video arrives. This needs special encoders, sized for the number of streams at the same time.
3. **Package** into short segments. For low delay, use **partial segments** (LL-HLS or low-latency DASH with chunked CMAF).
4. **Deliver** through the CDN. Keep playlists cached for only a second or two.
5. **Match shopping to the stream.** The creator says "Drop is open!". The buy button must appear *when the viewer sees that moment*, not when the server says so. Send the event with the **stream timestamp** (the time inside the video). The player then shows the button at that point (timed metadata, such as ID3 tags in HLS).

The live path from start to end:

```mermaid
flowchart LR
  cr["Creator app<br/>or studio software"] -->|"RTMP, SRT or WebRTC"| ing["Ingest endpoint<br/>near the creator"]
  ing --> tx["Live transcode<br/>720p, 480p, 240p"]
  tx --> pk["Package<br/>LL-HLS partial segments"]
  pk --> cdn["CDN<br/>playlist TTL 1 to 2 s"]
  cdn --> pl["Viewer's player"]
  ev["Drop is open event<br/>with the stream timestamp"] -.->|"timed metadata"| pk
  pl -->|"reveals Buy at that moment"| buy["Purchase button"]
```

| Approach | Typical glass-to-glass latency (rough; delay from camera to screen) | Scale | Use at PulseStream |
|---|---|---|---|
| **WebRTC** | Under 1 second | Hard to grow to millions (needs SFU servers that forward the stream) | Co-hosting, calls between creator and guest |
| **LL-HLS / LL-DASH** | About 2–5 seconds | CDN scale | **Live shopping streams**: talking back and forth feels live |
| **Standard HLS/DASH** | About 10–30 seconds | CDN scale, cheapest | Huge broadcast events where a delay is fine |

The delay depends a lot on segment and part sizes, the player and the network. Treat these numbers as rough sizes only.

> **Watch out!** Azure Media Services is retired. So **live ingest and packaging on Azure now need one of two things**. One is a partner live-video platform. The other is your own ingest and packaging servers (for example, open-source media servers on AKS with GPU or CPU encoders).

> Check current Azure Marketplace and partner offers before you decide. Remember that shopping timing (step 5) and chat ([Case study 4](#sd-case-chat)) are your job with either choice.

**A worked example: where the delay goes (illustrative).**

| Step | Delay |
|---|---|
| Phone encode | 0.3 s |
| Upload over SRT | 0.3 s |
| Live transcode | about 1 s |
| 1-second partial segments | 1 s |
| CDN fetch | 0.2 s |
| Player buffer of two parts | 2 s |

The total is **about 4–5 seconds**. The biggest item is the buffer, on purpose. If you make it smaller, every small network problem stops the video.

> **Boundary check:** LL-HLS needs a CDN that handles one-second playlist caching well, and ideally blocking playlist reloads (the server holds the request until new data is ready). Check what Front Door supports before you promise 2 seconds. A live stream cannot be encoded again. A bad upload connection leaves bad quality for good.

**Edge cases and exceptions:**

- **The creator's connection drops.** Show a "back in a moment" screen. Keep the stream key valid for a while so they can reconnect. Pause the Drop timer on the server.
- **Clock time vs video time.** Timed metadata must carry the stream's presentation timestamp (time inside the video). If you use the server clock, the radio-before-TV bug comes back.

> **Mini-challenge:** Why not fix the early Buy button by delaying every push message by a fixed 4 seconds?

<details><summary>Answer</summary>

Each viewer's delay is different, because of rendition, buffer and network: from about 2 seconds to over 10. A fixed delay is too early for some and too late for others. Only the presentation timestamp matches each viewer's picture.

</details>

### Transcode by audience size and cache near viewers

**Transcode just in time.** Transcoding means making extra copies of a video at different quality levels. If you make the full set for every stream, you pay for copies that nobody watches, because most streams have very few viewers. So match the work to the audience. A small stream can be passed through as the creator sent it, plus perhaps one low quality for weak phones. When viewers grow past a threshold, start the other qualities. Pass-through still needs packaging into HLS or CMAF, which is cheap CPU work. It only works if every player can play the source: a common codec, a sensible bitrate and regular keyframes (full pictures). Check this at upload and transcode the streams that fail. Track GPU hours per viewer hour, and startup errors for small streams.

**Cache inside the office.** Imagine 80 staff in one office watching a live town hall at 2 Mbps each (for illustration). That is 160 Mbps on one 100 Mbps link. The same bytes cross the link 80 times. When the link is full, the router's queue grows, and small urgent messages such as card payments time out first.

First protect the urgent traffic with priority rules (quality of service) on the branch router. Then stop the repeats: a cache at the office fetches each video segment once and serves everyone, or a peer-to-peer player lets devices share segments. For a planned event, lower the top quality too, but don't rely on that alone. Test with a rehearsal, and watch link use and dropped packets per office.

### Split a very large fan-out into batches

**Fan-out** means starting many tasks at once. **Fan-in** means collecting all their results. Starting them is cheap. Collecting can hurt, because one orchestration keeps a history of every task it started and every result it got. It reads that history again each time it wakes up.

One teacher can send 2,000 pupils to count trees. She can't easily take 2,000 reports herself. Class leaders can collect them and bring her 20 totals.

Do the same with Durable Functions:

1. Split the work into batches, for example 500 items each (for illustration).
2. A parent orchestration starts one **sub-orchestration** (a child workflow) per batch.
3. Each child runs its items, stores large results in Blob Storage or a database, and returns a short summary.
4. The parent adds up only the summaries.

Each history stays small. A failed batch can be run again alone. Make every task **idempotent** (safe to repeat), and limit how many run at once, so the database isn't flooded. For very large or simple jobs, a queue with workers may fit better than an orchestration.

### Separate lanes for long, short and urgent work

If all jobs share one queue and one group of workers, a two-hour video job can block a two-second photo job. An urgent takedown (removing harmful content) can wait behind thousands of ordinary updates. Urgent work is only as fast as the queue it stands in.

A supermarket has a small-basket till for this reason.

Give each kind of work its own queue and its own workers, with its own scaling rule:

| Lane | Example | What you watch |
|---|---|---|
| Urgent | Remove a video | Age of the oldest message |
| Short | Make a thumbnail | Waiting time |
| Long | Transcode a film | Finish time and cost |

Keep a little spare capacity for the urgent lane, also further down, such as in the database. For a removal, don't stop at "message sent". List every place that shows the item: feeds, search, caches, recommendations. Each one confirms, and an alarm fires if one is silent after the agreed time.

The mistake is adding a priority flag to one queue that still delivers in arrival order.

## Step 7 · Bottlenecks, failure modes and scaling to 10×

A bottleneck is the part that limits the whole system.

"59 of 60 tasks are done," says Suresh. "That sounds good."

"For Priya it's the same as zero of 60," you say. "Her video can't play until the last one is back. So one stuck chunk has its own row."

| Failure | Symptom | Prevention / response |
|---|---|---|
| **Festival upload peak** | The processing queue grows; "processing…" for hours | KEDA (automatic scaling tool) adds workers as the queue grows. Use **spot/low-priority capacity** for the bulk lane and normal (on-demand) machines for the priority lane. Add machines before known events. Alert on **age of the oldest task**, not only queue length. |
| **A damaged or harmful file** | A worker keeps crashing on one file | Check with `ffprobe`. Set a time limit per task. After the maximum delivery count, move it to the dead-letter queue (a queue for failed messages). Mark the video `failed` with a reason. Run FFmpeg in a **locked-down** container with no network except storage. |
| **One stuck chunk** | A video waits forever at 59 of 60 tasks | A time limit and retry per task; a deadline for the whole workflow; split again as a last resort |
| **Viral new video, empty cache** | A sudden peak of requests at the origin | Pre-warm; origin over Private Link with a storage account of the right size; request collapsing where available |
| **Storage limits on a busy account** | 503 "server busy" errors on writes | Spread files over several media accounts by a hash of `videoId`; stay within account limits; wait and retry with random delays |
| **Region outage** | Uploads and processing stop in one region | Give upload SAS links for an account in a second region. Keep originals in **GZRS/RA-GZRS** (copies in another region). Front Door uses a second origin for media. Processing restarts from saved state. |
| **Moderation service working badly** | The publish queue grows | Fail **closed** for shopping videos (keep them in `moderating`). Maybe show low-risk categories to followers only. This is a product decision, written down in advance. |
| **A surprisingly high egress bill** | Cost per 1,000 views goes up | A cost-per-view dashboard; a better codec for popular videos; lower default quality in feed previews; cache-hit ratio alerts |
| **Very busy view-count key** | CPU jumps on one Redis shard for one key | Add up in the stream job first (already done); split the counter into several if needed |

**Scaling to 10× (1 billion DAU):**

- **Processing** grows in line with the number of workers. It stays cheap if most of it runs on spot capacity.
- **Delivery** needs more than one CDN (Front Door plus a second CDN, chosen by smart DNS or by the app) and strong direct network links.
- **Storage** needs much more re-encode-on-demand for rarely watched videos.
- **AV1** for popular videos becomes a large saving.
- **Ingest** needs upload accounts in regions close to creators, with one global metadata store ([Chapter 11](#sd-multi-region)).

> **Boundary check:** this table covers failures of capacity and parts. It does not cover wrong **results**, such as a ladder change that makes every new video slightly worse. Catch those with quality measures (rebuffer ratio and sample quality scores for each pipeline version) and a canary (a small test group) for new pipeline versions.

> **Mini-challenge:** Your alert fires when the encode queue passes 100,000 messages. On Diwali it fires at 18:00 and stays red, so people mute it. At 03:00 a bad file blocks the priority lane. What should the alert have been?

<details><summary>Answer</summary>

**Age of the oldest task, for each lane.** A long bulk queue on a festival night is normal. A priority lane whose oldest task is 20 minutes old is a serious problem, whatever its length. Alert on what creators feel, one lane at a time.

</details>

## The Azure blueprint

"Why do we run FFmpeg ourselves?" asks Meera. "Isn't there a finished Azure service for video?"

"There was one. Azure Media Services was retired in June 2024," you say. "So we run our own encoders, or we pay a partner."

| Concern | Azure service | Why |
|---|---|---|
| Upload permission | **Video API** on Azure Container Apps, **user delegation SAS** | Keeps bytes off our servers. Permission is short, narrow and can be cancelled. |
| Raw and media storage | **Azure Blob Storage** (GPv2, ZRS for media, GZRS for originals; several accounts by ID hash) | Handles huge amounts in and out, has cheaper tiers, keeps data safely at low cost |
| Upload-complete trigger | **Event Grid** system topic on `BlobCreated` (prefix `raw/`) | It pushes events, can filter them, and needs no polling |
| Work queue | **Service Bus** queues (priority and bulk lanes), DLQ (dead-letter queue) | Delivers at least once, shares work between workers, sets aside failed messages |
| Orchestration | **Durable Functions** (fan-out/fan-in), instance ID = `videoId` | Retries, checkpoints, a start that is safe to repeat |
| Encoding | **Container Apps jobs** with KEDA scaling on queue length (CPU; GPU profiles where available — check), or **Azure Batch** with spot VMs, or **AKS** node pools | Can grow and shrink, cheap, FFmpeg runs locked down |
| Moderation | **Azure AI Content Safety** (images, text), **Azure AI Video Indexer** (OCR, transcript, labels) | A first automatic check, with human review for unclear cases |
| Metadata | **Cosmos DB** (`videos` /videoId, `creatorVideos` /creatorId, change feed) | Fast reads by ID; extra read copies built from the change feed |
| Delivery | **Azure Front Door Premium** (caching rules, WAF web firewall, Private Link to storage) | Servers close to viewers worldwide, with a protected origin |
| View data | **Event Hubs** → **Stream Analytics** or **Databricks** → **Azure Managed Redis** + **Azure Data Explorer** | Adds up events as they arrive, counts uniques roughly, keeps the true record |
| Monitoring | **Application Insights**, **Azure Monitor** (queue age, encode time p95, cache-hit ratio, rebuffer ratio from beacons) | You cannot tune quality or costs you cannot see |

> **Why Container Apps jobs for encoding, and not Functions?** The encoder is FFmpeg, a program that must be in the image. A job runs any container, and one job is one chunk with a start and an end. A Flex instance of Functions has at most 4,096 MB of memory, and code-only apps bring no system packages. **I'd change when** the step is a few lines of code, such as saving a status. [Duel in detail](#why-functions/h-functions-or-a-container-apps-job)

```mermaid
flowchart TB
  subgraph Edge["Global edge"]
    FD["Azure Front Door Premium<br/>caching rules + WAF"]
  end
  subgraph Region["Primary region, zone-redundant"]
    ACA["Video API<br/>Container Apps"]
    ST1["Blob raw/<br/>GZRS"]
    ST2["Blob v/ media<br/>ZRS, several accounts"]
    EG["Event Grid<br/>BlobCreated"]
    SB["Service Bus<br/>priority + bulk"]
    DF["Durable Functions<br/>orchestrator"]
    JOBS["Container Apps jobs<br/>FFmpeg workers"]
    CS["AI Content Safety<br/>Video Indexer"]
    COS["Cosmos DB<br/>videos"]
    EH["Event Hubs<br/>view beacons"]
    RED["Azure Managed Redis<br/>counters"]
  end
  ACA --> ST1
  ST1 --> EG --> SB --> DF
  DF --> JOBS --> ST2
  DF --> CS
  DF --> COS
  FD -->|"Private Link origin"| ST2
  EH --> RED
```

Key configuration:

- **Storage:** turn off shared-key sign-in on media accounts where possible. Use only Entra ID + user delegation SAS. Use Private Link for Front Door's origin, versioned paths, and the lifecycle rules above.
- **Event Grid:** filter on `subjectBeginsWith = /blobServices/default/containers/raw/` and `eventType = Microsoft.Storage.BlobCreated`. Send events that cannot be delivered to a container.
- **Service Bus:** `MaxDeliveryCount` of about 3 for encode tasks, so bad files reach the DLQ fast. The lock must last longer than the p99 encode time of one chunk, or renew it.
- **Workers:** a KEDA `azure-servicebus` scale rule on queue length. Scale to zero in quiet hours. Each copy runs 1 encode task per vCPU-sized slot. The container file system is read-only except `/tmp`.
- **Front Door:** the cache rules from Deep dive 7. WAF rate limits on the upload API and view-beacon endpoints. Compression off for media.

> **Boundary check:** this is one good set of services, not the only one. What is available differs by region (GPU workload profiles, Video Indexer, Front Door Premium features). So confirm each service in your regions. Check current limits for Event Grid, Service Bus and Durable Functions against the numbers in Step 2.

## Trade-offs we chose

"Why don't we use the best codec for every video?" asks Rajesh.

"Because a video with 40 views never earns that back," says Meera. "Read the last column. Every row has its price."

| Decision | We chose | Over | Because | We accept |
|---|---|---|---|---|
| Upload path | Direct to Blob, Put Block + commit on the server | Through API servers | Removes a 28 Gbps peak from our servers; can resume | More work in the client; checks at commit time |
| Processing | Chunked, parallel encode DAG | One FFmpeg job per video | Under 60 s to playable; retries survive crashes | A more complex workflow; care needed at chunk joins |
| Codec | H.264 for all + better codecs for popular videos | AV1 for everything | Encode cost is per video; savings are per view | Two code paths; a background re-encode queue |
| Packaging | CMAF, one set of segments for HLS and DASH | Separate TS and fMP4 | Half the storage and cache space | Very old players cannot play CMAF |
| Segment length | 4 s VOD; partial segments for live | 2 s or 10 s | A balance of start time, requests and compression | Quality changes a bit slower than with 2 s |
| Moderation | Before publish | After publish | Shopping and safety risk | A few more seconds before the video is live |
| View counts | Stream totals + Redis + HyperLogLog | DB increments | Safe with very busy keys | Seconds of delay; ~1% error on uniques |
| Storage | Tiers by age and last read; drop top levels for rarely watched videos | Keep everything hot | Turns hundreds of PB into a bill we can pay | A video that becomes popular again pays a re-encode or a Cool read cost |
| Media services | Our own FFmpeg on Azure | Azure Media Services | **AMS was retired in June 2024** | We must run and upgrade the encoders |

## Interviewer follow-ups

These questions test unusual cases. Answer aloud before you read the answer.

> [!TIP]
> Check size and length limits when the upload starts, and again when it is committed. Don't trust the app.

**1. "A creator uploads a 2-hour video by mistake. What happens?"**
The API rejects it **at the start**. `POST /videos` states the length and size, and the limits are checked there. If a client lies:

- the commit step checks the total bytes
- `ffprobe`, the first pipeline step, checks the real length.

The video goes to `failed` with "longer than 3 minutes" before any money is spent on encoding. Blocks that were never committed expire by themselves.

**2. "Two `BlobCreated` events arrive for the same upload. Do we encode twice?"**
No. Event Grid delivers at least once, so we expect repeats. The workflow **instance ID is the `videoId`**. Starting a run that already exists does nothing. (Check with `GetStatus` before `Start`, or rely on how the framework handles duplicate runs; check your Durable Functions version.) Every step writes to fixed paths. So even a repeated step only writes the same output again.

**3. "Priya's teaser goes viral 10 minutes after publishing. Walk me through the first minute of traffic."**

- The `VideoPublished` event reaches followers ([Case study 3](#sd-case-news-feed)). Notifications arrive on millions of phones.
- The first requests find most edge caches empty. So the pre-warm job has already put the master playlist and the first segments of the lower renditions into the busiest POPs (edge locations).
- Most players start at 360p/480p, so those levels are cached first.
- The origin sees a sudden peak. Private Link protects it, and the load is spread over storage accounts.
- Within a minute the cache-hit ratio passes 95% and the origin calms down.
- At the same time, view beacons flow into Event Hubs. The counter updates every few seconds without touching Cosmos DB.

**4. "Why not transcode on the client phone and upload the ladder?"**
It saves server work, but it costs the creator **battery, time and upload data** (five renditions instead of one). Every phone's encoder also gives different quality. You cannot trust the client's output (it may be broken or harmful). So you would still need to check it, and often encode again.

A middle way is to **compress on the phone**: shrink a huge 4K original to a sensible 1080p before upload. This saves upload time on bad networks, and the server still makes the ladder.

**5. "How would you add DRM for a paid masterclass feature?"**

- Encrypt segments with CENC (common encryption) during packaging, using keys from a key service.
- Connect a DRM licence provider for Widevine, FairPlay and PlayReady.
- The manifest says which DRM systems are used.
- The player asks your licence endpoint for a licence. That endpoint checks with our API that the user is allowed.

Segments can still be **cached** (they are encrypted), so the CDN design stays the same. The **licence** request controls access.

**6. "Your encoding bill doubled last month. Where do you look first?"**

1. Re-encode volume: did a ladder change cause a mass reprocess?
2. Retries: is a bad file looping before it reaches the DLQ?
3. Spot vs on-demand: did spot machines being taken away push work to on-demand?
4. Preset change: did someone switch `medium` to `slow` "for quality"?
5. AV1 rules: is the popularity limit too low, so videos with 40 views get AV1?

Dashboards should show **core-seconds per uploaded minute** for each lane and pipeline version. That number tells you the cause within minutes.

**7. "How do you stop someone using our upload SAS to host their own files?"**
The SAS is for **one blob, write-only and short-lived**. The blob counts only after our API checks and commits it. Blocks that are not committed expire. Committed files must pass `ffprobe` (a real video, within limits) and moderation before any playable URL exists. The public cannot read the `raw/` container. Media is served only through Front Door under our hostname. Add upload limits per user ([Chapter 8](#sd-resilience)) and abuse alerts for accounts with many failed or deleted uploads.

**8. "Live shopping: the purchase button appears before viewers see the creator say 'go'. Why, and how do you fix it?"**
The shopping event took a fast path (a push channel). The video takes a slow path (encode, package, CDN, player buffer: several seconds). Fix it like this:

- **Stamp the event with the stream's presentation time**, and send it *inside* the stream (timed metadata).
- Or send it early with the timestamp, and let the player show the button when playback reaches that moment.

The server must also check the Drop's start time itself, so early clicks get a polite refusal.

The bug and the fix, in time order:

```mermaid
sequenceDiagram
  participant C as Creator
  participant V as Video path
  participant F as Push channel
  participant P as Viewer's player
  C->>V: says the Drop is open, at stream time T
  C->>F: Drop open event
  F-->>P: arrives in under a second
  Note over P: Bug, Buy appears before the viewer hears go
  V-->>P: video for time T, several seconds later
  Note over C,P: Fix, stamp the event with presentation time T
  C->>V: event carried inside the stream as timed metadata
  V-->>P: video and event for time T, together
  P->>P: reveal Buy when playback reaches T
```

## Check your understanding

1. Why does the Video API give out a SAS instead of accepting the upload?

<details><summary>Answer</summary>

At a 28 Gbps peak, the API servers would exist only to move bytes they never read. Blob Storage takes in the data. The API keeps the permission, the checks and the commit.

</details>

2. Two `BlobCreated` events arrive for one upload. What happens?

<details><summary>Answer</summary>

Nothing bad. The workflow instance ID is the `videoId`, and every step writes to fixed paths. So a repeat only writes the same output again.

</details>

3. Which encoder settings keep ABR switching smooth?

<details><summary>Answer</summary>

`-g`, `-keyint_min` and `-sc_threshold 0`. They give keyframes at the same times in every rendition.

</details>

4. A video has 40 views. Should it get an AV1 encode?

<details><summary>Answer</summary>

No. You pay for encoding once per video and earn it back per view. 40 views never pay it back.

</details>

5. You must take down a video whose segments are cached as immutable for a year. What do you do?

<details><summary>Answer</summary>

Change the status to `blocked` with an ETag check. Stop returning the manifest. Purge the manifest and segment paths at Front Door. "Immutable" means the content does not change. It does not mean we must keep serving it.

</details>

## Key takeaways

- **Two systems joined by storage:** processing (once per video, heavy compute) and delivery (once per view, heavy network). Design and scale them separately.
- **Uploads go straight to Blob Storage** with a narrow, short-lived user delegation SAS, in blocks that can resume. Your service commits them after checks.
- **Chunk, fan out, fan in.** Chunks cut at keyframes and encoded in parallel turn a 60-second video into a 60-task DAG that finishes in seconds. Make every step idempotent with fixed output paths.
- **Keyframes at the same times in all renditions** make ABR switching smooth. The ABR logic lives in the player, which reads your manifests.
- **Codec choice is about money:** H.264 everywhere, and better codecs only where views pay for the encode.
- **CMAF** means one set of segments for HLS and DASH. **Versioned paths that never change** mean you can cache segments forever.
- **Egress is most of the cost.** Cache-hit ratio is your most valuable measure.
- **Tier storage by age and reads.** Then hundreds of petabytes become a bill you can explain.
- **Never count views with a database increment.** Stream, add up, then increment. Use HyperLogLog for uniques.
- **Azure Media Services was retired in June 2024.** Plan your own encoders, or a partner, from the start.

## Next steps

- [Chapter 10 · Blobs, search and data pipelines](#sd-data-pipelines)
- [Case study 3 · Notifications and news feed](#sd-case-news-feed)

## Sources

- Alex Xu, *System Design Interview – An Insider's Guide*, Volume 1, chapter "Design YouTube".
- Martin Kleppmann, *Designing Data-Intensive Applications*: batch and stream processing chapters.
- RFC 8216, *HTTP Live Streaming*, and Apple's HLS authoring specification (including Low-Latency HLS).
- ISO/IEC 23009-1, *MPEG-DASH*; ISO/IEC 23000-19, *Common Media Application Format (CMAF)*.
- Netflix Technology Blog, "Per-Title Encode Optimization".
- Te-Yuan Huang et al., "A Buffer-Based Approach to Rate Adaptation", ACM SIGCOMM 2014.
- FFmpeg documentation: libx264 options, HLS and DASH muxers.
- Microsoft Learn: Azure Media Services retirement guide.
- Microsoft Learn: Put Block and Put Block List (Blob Storage REST API).
- Microsoft Learn: Create a user delegation SAS.
- Microsoft Learn: Blob Storage events with Event Grid.
- Microsoft Learn: Lifecycle management policies and last access time tracking.
- Microsoft Learn: Azure Front Door caching and rules engine.
- Microsoft Learn: Azure Container Apps jobs and KEDA scale rules.
- Microsoft Learn: Sub-orchestrations in Durable Task.
- Microsoft Learn: Azure Batch spot VMs.
- Microsoft Learn: Durable Functions fan-out/fan-in.
- Microsoft Learn: Azure AI Content Safety.
- Microsoft Learn: Azure AI Video Indexer.
- Redis documentation: HyperLogLog (PFADD, PFCOUNT).
