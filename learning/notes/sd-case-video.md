---
title: Case study 5 · Video upload and streaming
track: System Design
date: 2026-12-01
summary: Design PulseStream's video platform at 100 million daily users, from resumable uploads straight to Blob Storage, through a parallel transcoding pipeline, to adaptive-bitrate playback over Front Door, plus view counting and a short look at live shopping streams.
---

## In short

Video is the heaviest thing PulseStream moves. Every short video becomes **about a dozen files**: the original, several renditions at different sizes and bitrates, thumbnails and manifests. Those files have to reach the CDN before a creator's followers press play. The design that works has three parts:
1. **Uploads skip our servers** and go straight to Blob Storage.
2. **A pipeline of small, retryable steps** turns each upload into an adaptive-bitrate package.
3. **The CDN does nearly all the serving.**

> **Related tracks:** [Azure Services Field Guide: Ch 3 · Storage accounts and managed disks](#azs-storage); [Azure Services Field Guide: Ch 1 · Choosing and configuring Azure compute](#azs-compute).

Get those three right and PulseStream can carry 100 million viewers. Get them wrong, and either the egress bill or the "still processing…" spinner will sink it.

## The story

It's 19:04 on the Friday before Diwali. Anushka Rathore has just posted a 58-second teaser for the biggest Drop of her year, and her phone shows the same grey card it has shown for four minutes: **Processing… this may take a while.** Her manager screenshots it to Ishaan Kapoor with one word: "Seriously?" You open the pipeline dashboard. The transcode queue is a line pointing at the ceiling, and its oldest task was enqueued yesterday afternoon.

Year one was simple, and a little embarrassing. A creator tapped **Upload**, the phone streamed the file through PulseStream's API servers, and one of those servers ran FFmpeg *in the request* to produce a single 720p MP4. It worked fine for 100 creators.

By year five, at 100 million daily users, it fails in four ways at once:

- **Festival week.** Anushka Rathore, now at 40 million followers, uploads a teaser for her Diwali Drop at 19:00. So do 300,000 other creators. The upload API's network cards are saturated by raw video, the transcoding servers are a day behind, and Anushka's video says "processing…" for **four hours**. Ishaan Kapoor, the CEO, is not calm: "Our biggest creator's biggest launch, and we showed her a spinner."
- **Buffering in small towns.** Kunal watches from Pune on a decent connection, but his cousins in smaller towns are on patchy 3G/4G. A single 720p file at 3 Mbps either buffers forever or burns through their data plan. "Make it TikTok-smooth," Ishaan says. "Everywhere."
- **The bill.** Ira Deshpande, the CTO, opens the cloud invoice. The biggest line is not compute or databases. It's **data leaving Azure** (egress), followed by storage for videos nobody has watched in two years.
- **The day a fake product video went viral.** A video showing a prohibited item stayed live for six hours, because "moderation" was a person checking a dashboard when they had time.

You and Siddharth Nair (Sid), who now leads Core Platform, get the brief: **"Upload in seconds, playable in under a minute, smooth on any network, cheap to serve, safe to publish."** This page is that design.

> **Aha!** Video systems are really **two systems glued by storage**: a write-heavy, compute-heavy *processing* system that runs once per video, and a read-heavy, bandwidth-heavy *delivery* system that runs a million times per video. Design them separately. Optimise processing for throughput and correctness, and delivery for cache-hit ratio.

## Step 1 · Requirements

### Functional

1. **Upload** short videos (up to 3 minutes, up to about 500 MB from a phone). Uploads must **resume** after a network drop, without starting again.
2. **Process** each upload: validate it, transcode it into an adaptive-bitrate (ABR) ladder, generate thumbnails, package it for HLS and DASH, run moderation, and publish it.
3. **Play** videos smoothly on phones, tablets and the web, adapting quality to the viewer's network.
4. **Count views** and unique viewers per video, shown on the video and in creator analytics.
5. **Show status** to the creator: uploading, processing, live, or blocked with a reason.
6. **Live shopping streams** (a separate, smaller section): a creator goes live, viewers watch with a few seconds of delay and buy in the stream.

### Non-functional

| Requirement | Target | Why |
|---|---|---|
| Time from upload complete to playable | p95 under **60 seconds** for a 60-second video | Creators share immediately; followers tap the notification within minutes |
| Playback start time | p95 under **2 seconds** | Viewers swipe away quickly |
| Rebuffering ratio | Under **0.5%** of watch time | Buffering is the number one complaint |
| Upload availability | 99.95% | A failed upload loses a creator's moment |
| Durability of published video | No loss (zone-redundant storage plus geo copies of originals) | Videos are creators' livelihoods |
| Moderation before wide distribution | Automated check before the video is public | Safety and law |
| Cost | Track **cost per 1,000 views** and **cost per upload** | Egress and storage dominate |

### Out of scope

Recommendations (which videos appear in the feed; see [Case study 3](#sd-case-news-feed)), comments and chat ([Case study 4](#sd-case-chat)), DRM-protected premium films, and video editing tools in the app.

> **Boundary check:** "p95 under 60 seconds to playable" is defined for a 60-second video. A 3-minute video is three times the encoding work, so say whether the target scales with duration. Fixed targets for variable work are how teams quietly miss their own SLOs.

## Step 2 · Back-of-the-envelope

All numbers are rough, labelled assumptions. The skill is the method, not the digits. (See [Numbers every engineer should know](#sd-numbers) for the cheat sheet.)

**In plain English:** multiply a few honest guesses to find which resource hurts first. The answer is a ranking, not a forecast: bandwidth beats storage, and storage beats compute.

**The everyday analogy:** a wedding dinner planned on a napkin. Guests times plates times courses tells you whether you need a second kitchen. Where the analogy breaks: guests arrive once; viewers arrive in bursts, so every average needs a peak factor beside it.

### Uploads (the write side)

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

> **Aha!** 28 Gbps of raw video through your API servers would need a large fleet *just to move bytes* that they never read. That's the first argument for uploading **straight to Blob Storage**: the storage service is built to absorb that ingress, and your API only hands out permission slips.

**Edge cases and exceptions:**

- **4K and 60 fps recordings** are several times our 8 Mbps assumption. Limit uploads by bytes as well as duration, and offer on-device downscaling to 1080p (follow-up 4).
- **HEVC from iPhones.** Many record HEVC by default: smaller files, but the pipeline must decode HEVC. Probe the codec; never assume it.

### Renditions (the processing side)

A typical ABR ladder for short vertical video (illustrative numbers; tune per title):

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

Where the 140 MB per video goes:

```mermaid
pie title Stored per 60-second video, about 140 MB
  "ABR renditions" : 77
  "Original upload" : 60
  "Thumbnails and manifests" : 1
```

255 PB is a scary number, and that's the point. **Storage tiering and retention rules are part of the design, not an afterthought.** We'll cut it hard in Deep dive 6.

> **Boundary check:** the ladder assumes a 1080p source. Never upscale: a 480p upload gets the 480p, 360p and 240p rungs only. Audio isn't in the table either: at 96 kbps it adds about 0.7 MB per rendition per minute.

### Transcoding compute

Encoding speed varies wildly with codec, preset and hardware. We assume, roughly, that one CPU core encodes one second of one rendition in about one second (H.264, a medium-speed preset). Measure your own.

```text
Core-seconds per video     = 60 s x 5 renditions x 1
                           = 300 core-s
Core-seconds per day       = 1,000,000 x 300
                           = 300,000,000 core-s
Average cores busy         = 300,000,000 / 86,400
                           ~ 3,500 cores
Peak (x3, festival nights) ~ 10,500 cores
```

Because each video is split into chunks and the chunks are encoded **in parallel** (Deep dive 2), a 60-second video spread over 60 cores finishes encoding in a few seconds of wall-clock time. That's how we hit "playable in under 60 seconds".

**A worked example (illustrative):** suppose 300,000 uploads land in Diwali's busiest hour. That's 90 million core-seconds in 3,600 seconds: **about 25,000 cores** to keep up in real time, against the 10,500-core peak above. So the design decides **who waits**: the priority lane stays under a minute, the bulk lane stretches, and the backlog drains overnight on spot capacity.

> **Boundary check:** chunking shortens one video's wall-clock time; it doesn't reduce total core-seconds. When the fleet is saturated, more chunks just means more queued tasks.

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

That traffic **must** come from CDN edge caches, not from Blob Storage:

```text
CDN cache-hit ratio        = 97%
Origin egress              = 2.1 Tbps x 3% ~ 63 Gbps
```

Every percentage point of cache-hit ratio is worth about **21 Gbps** of origin traffic. That's why manifests, segment naming and cache keys get their own deep dive.

> **Boundary check:** "2 Mbps average delivered" is the most sensitive number on this page. A product change that moves it to 3 Mbps raises egress by half overnight, with no new users at all.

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

Look the prices up in the Azure pricing calculator for your regions. The order of magnitude almost always comes out as **egress ≫ storage ≫ encoding**.

> **Boundary check:** the formulas ignore negotiated discounts and peering, which at this scale move unit prices a lot. The ranking usually survives; the exact totals rarely do.

> **Mini-challenge:** Ishaan wants in-feed previews to start at 720p "because it looks premium". Suppose the average delivered bitrate moves from 2 to 3 Mbps. Estimate the new edge and origin egress at a 97% hit ratio.

<details><summary>Answer</summary>

Egress scales with bitrate: about 3.2 Tbps at the edge and 95 Gbps at the origin, up from 63. Same users, about 50% more delivery cost. The right reply is an A/B test of watch time against cost per 1,000 views.

</details>

## Step 3 · API design

The API never touches video bytes. It hands out **permission** (a SAS token), records **intent** (a video record) and reports **status**.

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

- `upload:complete` lets **our service** commit the block list (Put Block List). That way we check the block count, size and optional hash before anything enters the pipeline. A design where the client commits directly is also valid; then the **BlobCreated** event is the trigger. We pick server-side commit so validation happens in one place.
- IDs are **sortable, unique IDs** (a ULID here; see [Chapter 9](#sd-coordination)). They're safe to put in URLs and spread evenly across partitions.
- Playback URLs live on **our CDN hostname**, never the raw Blob hostname. That lets us change storage accounts or regions without breaking a single saved link.

**The everyday analogy:** an office reception gives a courier a visitor badge for one floor, valid for two hours, and the courier carries the boxes up alone. Reception never touches a box. Where the analogy breaks: a lost badge is cancelled at the desk, but a leaked SAS stays valid until it expires or its delegation key is revoked, so keep expiries short.

**Edge cases and exceptions:**

- **The retried create.** `POST /v1/videos` times out on a train and the app retries: two video records. Accept an `Idempotency-Key` header and return the first response to the repeat ([how an idempotency key works](#services-resilience/h-how-an-idempotency-key-works)).
- **The SAS expires mid-upload.** `upload:renew` issues a fresh SAS for the **same** blob, so staged blocks survive.

> **Mini-challenge:** A teammate proposes returning the raw `pulsemedia.blob.core.windows.net` URL for playback "to save a hop". Name two things that break.

<details><summary>Answer</summary>

Viewers bypass the CDN, so the origin pays full egress. And every saved link is welded to one storage account: no sharding accounts, moving regions or locking the origin behind Private Link without breaking links.

</details>

## Step 4 · Data model

**In plain English:** each store answers one question fast. Cosmos DB answers "tell me about this video", the read model "show me this creator's videos", Blob Storage holds bytes, and Redis holds hot counters. Like a library: a catalogue card per book, a shelf per author, a warehouse for the books.

### Cosmos DB: `videos` container, partition key `/videoId`

Point reads by `videoId` are the dominant pattern (player, status, feed hydration), so `/videoId` spreads load perfectly and every read is a 1-RU-class point read.

```json
{
  "id": "01JD8K3X7F5Q2Z9M4T6B8N0R1C",
  "videoId": "01JD8K3X7F5Q2Z9M4T6B8N0R1C",
  "creatorId": "c_anushka",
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

This is a read model for profile pages ("all of Anushka's videos, newest first"). It's built from the `videos` change feed (see [CQRS in the Services track](#services-data)). For a creator with tens of thousands of videos, add a time bucket with a hierarchical partition key (`/creatorId`, `/yearMonth`) so no single logical partition grows without limit.

### Pipeline state: Durable Functions history (or a `jobs` container, partition `/videoId`)

One orchestration instance per video, with the instance ID set to the `videoId`. That makes "start processing this video" **idempotent**: a duplicate event finds the instance already running.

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

Video IDs are random-looking ULIDs, so blob names spread across Blob Storage's internal partitions naturally. If you used a timestamp prefix, every write in the same second would land on one hot range.

### View counts

- **Hot counters:** Azure Managed Redis, `views:{videoId}` (INCRBY from aggregated batches) and `uv:{videoId}` (HyperLogLog).
- **Durable truth:** view events in **Event Hubs**, aggregated by Stream Analytics or Databricks into hourly rows (Azure Data Explorer or Cosmos DB) for creator analytics.

> **Boundary check:** a Cosmos DB logical partition is capped at 20 GB, hence the time bucket for prolific creators. And the read model is eventually consistent: a creator who opens their profile a second after uploading may not see the video yet.

**Edge cases and exceptions:**

- **Deletes.** The default (latest version) change feed doesn't emit deletes. Soft-delete with a flag and a TTL so projectors see the change. (A mode that captures deletes exists; check the current docs.)
- **Out-of-order projections.** A retried update can arrive after a newer one. Carry `_ts` or a version and ignore older writes ([materialised views with the change feed](#db-cosmos-modeling/h-materialised-views-with-the-change-feed)).

> **Mini-challenge:** Why not partition `videos` by `/creatorId`, so Anushka's videos sit together?

<details><summary>Answer</summary>

The hottest reads are point reads by `videoId`, which would then need the creator ID too or fan out across partitions. And Anushka's partition would take all her viral traffic while growing towards the 20 GB cap ([the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem)). Partition by the key you read by.

</details>

## Step 5 · High-level design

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

The three subgraphs **scale independently**:
- **Upload** is bounded by Blob Storage ingress and SAS issuance (cheap).
- **Processing** is bounded by worker cores (elastic and spot-friendly).
- **Delivery** is bounded by CDN capacity and cache-hit ratio (bought, not built).

**A worked example: Anushka's teaser, second by second (illustrative timings).**

| Time | What happens |
|---|---|
| 0–9 s | Create, SAS, then 8 blocks of 8 MB go up 4 at a time |
| 9.5 s | `upload:complete`; the API validates and commits |
| 10 s | `BlobCreated` → Event Grid → Service Bus → orchestrator |
| 12 s | Probe and split into 12 chunks; title moderation starts |
| 12–30 s | 60 encode tasks on 60 workers |
| 38 s | Package, frame moderation passes, ETag flip to `ready` |
| 40 s+ | Followers tap the notification; edges fetch segments once |

> **Boundary check:** "scale independently" stops at the joints. If Event Grid can't deliver to Service Bus, processing starves while uploads look healthy. Monitor the hand-offs, not just the three boxes.

## Step 6 · Deep dives

### Deep dive 1 · Resumable, chunked uploads straight to Blob Storage

[Chapter 10](#sd-data-pipelines) introduced the idea; here's the full algorithm at PulseStream scale.

**The everyday analogy:** posting a twelve-volume encyclopaedia as twelve numbered parcels. If volume 7 is lost, you resend volume 7, and the library shelves the set only when your covering letter lists all twelve in order: that letter is Put Block List. Where the analogy breaks: parcels with no letter are thrown away after about a week.

**The algorithm in plain English:**

1. The app calls `POST /v1/videos`. The API creates the video document (`status = uploading`) and returns a **user delegation SAS**: signed with an Entra ID-based key rather than the storage account key, scoped to **one blob**, with **write and create permission only**, valid for about 2 hours.
2. The app splits the file into **8 MB blocks** and gives each block an ID. IDs must be base64 and **the same length** for every block in a blob, so use a zero-padded counter: `"000001"` → base64.
3. The app uploads 3–4 blocks **in parallel** with Put Block, each with an MD5 so Blob Storage rejects a corrupted block.
4. If the network drops, the app keeps its local list of finished block IDs. On resume, it asks `GET /upload`. The API reads the blob's **uncommitted block list** with its own identity and returns it, so the app uploads only what's missing.
5. When every block is up, the app calls `upload:complete` with the ordered list. The API checks the count, total size and declared duration limits, then calls **Put Block List**. Only now does the blob "exist", and Event Grid fires **BlobCreated**.
6. Uncommitted blocks that are never committed are garbage-collected by Blob Storage after about a week, so abandoned uploads clean themselves up. (Check current behaviour in the Put Block documentation.)

Here's an upload that survives a dropped connection:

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
| **Through API servers** | App streams the file to our API, which writes to storage | Tiny files, early MVP | API fleet becomes a bandwidth tax; one slow upload ties up a connection |
| **Direct to Blob, single PUT** | One SAS, one request | Files under tens of MB on good networks | A dropped connection restarts from zero |
| **Direct to Blob, Put Block + Put Block List** | Blocks in parallel, resumable, commit at the end | **Phone video**, flaky networks (our choice) | Client logic for block IDs; validate before commit |
| **tus protocol server** | Open resumable-upload protocol, your own server | Multi-cloud, existing tus clients | You run the upload servers (and their bandwidth) again |

> **Watch out!** Never hand out a SAS signed with the **account key** from a public app. If it leaks, you can only revoke it by rotating the key, which breaks every other client. User delegation SAS plus stored access policies give you a narrower blast radius, and Entra ID logs who requested the key.

**A worked example:** the teaser is 61,234,567 bytes: seven full 8 MiB blocks plus a last block of 2,514,311 bytes, IDs `000001` to `000008`. Anushka uploads on a train. Blocks 1–5 land; block 6 is halfway up when the train enters a tunnel. Afterwards the app asks `GET /upload`, gets five IDs back, and sends 6, 7 and 8. Waste: half of one block, not 61 MB.

> **Boundary check:** a block blob holds up to 50,000 blocks (check current limits), so block size caps file size. Resumability covers only the upload: if the phone deletes the local file first, nothing can resume.

**Edge cases and exceptions:**

- **Block IDs of different lengths** are rejected within one blob. IDs named `block1` … `block10` without padding work for nine blocks and fail on the tenth.
- **The app is killed mid-upload.** Persist the block list to device storage after every acknowledged block, not only in memory.

> **Mini-challenge:** A release builds block IDs as `Convert.ToBase64String(Encoding.UTF8.GetBytes($"block{i}"))`. Tests with 40 MB videos pass. Predict next week's support tickets.

<details><summary>Answer</summary>

"Uploads over about 75 MB always fail." `block9` is six bytes and `block10` seven, so the encoded IDs differ in length and Blob Storage rejects block 10. Use a fixed-width counter such as `i.ToString("D6")`.

</details>

### Deep dive 2 · The transcoding pipeline as a DAG of retryable steps

One FFmpeg command that turns a whole upload into a whole package works for 100 creators. At a million uploads a day it fails in three ways: it's slow (one long serial job per video), it's fragile (a crash at 95% throws away all the work) and it's hard to scale (it can't use more than one machine).

**The everyday analogy:** one chef cooking a 300-guest banquet alone versus a brigade where each station plates in parallel and the pass assembles. Cutting at keyframes is cutting a cake along slices the baker already marked. Where the analogy breaks: the encoder's rate control restarts at each chunk, so quality can dip slightly at the joins; production pipelines tune for it.

**The algorithm in plain English:**

1. **Probe.** Run `ffprobe` to read the duration, resolution, frame rate, codecs and rotation. Reject anything that isn't really a video, is too long, or is corrupt. This is cheap and catches poison inputs early.
2. **Split at keyframes.** Cut the source into chunks of about 4–6 seconds, **aligned to keyframes (GOP boundaries)**, so each chunk decodes on its own.
3. **Fan out.** For each chunk × rendition pair, enqueue one **encode task**. A 60-second video with 12 chunks and 5 renditions is **60 small tasks** that run in parallel on 60 workers.
4. **Fan in.** When all the tasks for a rendition are done, concatenate its encoded chunks (no re-encode) and **package** them into CMAF fragmented-MP4 segments, plus HLS playlists and a DASH manifest.
5. **Thumbnails** run in parallel: sample frames, pick sharp, non-black ones, and create 3 candidates.
6. **Moderation** runs on sampled frames, the title and the caption (Deep dive 5).
7. **Publish.** Write the manifests last, flip `status` to `ready` with an ETag check, and emit `VideoPublished` for the feed and notifications.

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

**Rules that make it survive production:**

- **Every step is idempotent.** Its output is a **deterministic blob path**, such as `work/{videoId}/enc/720p/chunk_0007.mp4`. A retried step overwrites the same path. Nothing gets "half-written twice".
- **Every step records its result** in the orchestration history. A crash restarts at the **failed step**, not at the beginning.
- **Retries have limits.** Use 3 attempts with backoff for transient errors (a node evicted, a blob timeout). Permanent errors (a corrupt input, an unsupported codec) fail fast to `status = failed` with a reason the creator can read.
- **Priority lanes.** Short videos and creators with many followers go into a higher-priority queue. They have the largest audience waiting, so every minute of delay costs the most there. Every video still gets processed, so fairness doesn't suffer.
- **Version the pipeline.** Record `pipelineVersion` on the video. When you change the ladder or codec settings, you can re-process selectively.

**Orchestration options:**

| Option | How it works | Best for | Watch out |
|---|---|---|---|
| **Durable Functions** (fan-out/fan-in) | Code-defined orchestration, durable history, instance ID = `videoId` | .NET teams, moderate fan-out, a clear DAG | Orchestrator code must be deterministic; check the backend's throughput limits (the Durable Task Scheduler backend is built for higher scale — check status) |
| **Service Bus + small state machine** | Each step is a queue; a `jobs` document tracks progress with ETags | Full control, very high scale | You build the retries, timeouts and visibility yourself |
| **Argo Workflows on AKS** | A YAML DAG; each step is a container | Teams already on Kubernetes, GPU pools | Running the cluster, and the workflow controller, is yours |
| **Azure Batch** | Jobs and tasks on VM pools, including spot VMs | Huge, bursty encode farms | A coarser orchestration model; pair it with something for the DAG |
| **Partner media service** | A managed transcode API | Small teams, fast time to market | Per-minute pricing; less control over the ladder and quality |

> **Watch out!** **Azure Media Services was retired in June 2024.** Older tutorials that say "just use AMS encoding and streaming endpoints" no longer apply. On Azure today you either run your own encoders (FFmpeg on Container Apps jobs, Azure Batch or AKS) or use a partner media platform. This design runs its own.

The worker is just a loop: dequeue a task, download the chunk, run FFmpeg, upload the result, complete the message.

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

> **Aha!** Notice `-g`, `-keyint_min` and `-sc_threshold 0`. They force **keyframes at identical timestamps in every rendition**. That's what lets a player jump from 720p to 360p at a segment boundary without a glitch. Forget them, and ABR switching shows green blocks and stutter. This is one of the most common "works in the demo, breaks in prod" bugs in video.

**A worked example:** the teaser splits into 12 chunks, so 60 encode tasks. A spot node running the 720p task for chunk 7 is evicted. Its Service Bus lock expires, the message is redelivered, and another worker writes the same path, `work/01JD8K…/enc/720p/chunk_0007.mp4`. The history shows 59 done and one retried; fan-in waits a few seconds. Nobody re-encodes the other 59.

> **Boundary check:** a fan-out is as fast as its slowest task, so per-task timeouts matter more than average speed. For a 10-second clip, orchestration overhead outweighs the gain: encode short videos whole.

**Edge cases and exceptions:**

- **Audio across chunks.** AAC encoded per chunk and concatenated clicks at every join (encoder priming samples). Encode audio once, as its own task; the worker above uses `-an`.
- **Variable frame rate.** Phones often record VFR. Normalise to a constant rate in the probe step, or fixed `-g` no longer aligns keyframes across renditions.

> **Mini-challenge:** A teammate changes the worker to write `work/{videoId}/enc/720p/{Guid.NewGuid()}.mp4`. What goes wrong on a retry?

<details><summary>Answer</summary>

The retry writes a **second** file. Fan-in sees two outputs for one chunk, or one leaks storage forever. Deterministic paths make a retry an overwrite; random ones make it a duplicate. Idempotency lives in the name.

</details>

### Deep dive 3 · The ABR ladder, codecs and packaging

**In plain English:** the codec decides how small the video gets, the ladder decides which sizes exist, and packaging labels the pieces so any player can find them.

**Codecs**, explained like shipping boxes: a better codec packs the same video into a smaller box, but takes longer to pack, and not every door is wide enough to receive it.

| Codec | Compression vs H.264 (rough) | Device support | Encode cost | Licensing | Our use |
|---|---|---|---|---|---|
| **H.264 / AVC** | Baseline | Universal | Lowest | Patent pools | **Every video, every rendition**: the safety net |
| **H.265 / HEVC** | Roughly 30–50% smaller at similar quality | Most modern phones; mixed in browsers | Higher | Complex patent pools | Optional extra ladder for iOS and capable Android devices |
| **VP9** | Similar to HEVC | Android and Chrome; web | Higher | Royalty-free | Optional for web |
| **AV1** | Roughly 30% smaller than HEVC | Growing (newer chips decode in hardware) | Highest (much slower to encode in software) | Royalty-free | Only for the **most-watched** videos, where the bandwidth savings repay the encoding |

The compression figures are typical claims from public codec comparisons; real savings depend on content and settings. Measure on your own videos.

> **Aha!** Codec choice is an **economics** decision. Encoding is paid **once per video**; delivery is paid **once per view**. A video watched 50 million times saves enormous egress if it's in AV1. A video watched 40 times never repays the AV1 encode. So PulseStream encodes everything in H.264 and **re-encodes popular videos** in better codecs in a background lane. That's a "hot video upgrade" job driven by view counts.

**Per-title encoding.** A static talking-head video needs far fewer bits than fireworks over a stadium. Instead of one fixed ladder, analyse each video's complexity and pick bitrates per title (or per scene). The idea was popularised by Netflix's engineering blog. It saves bandwidth at the same visual quality, at the cost of an analysis pass.

**Packaging with CMAF.** Historically, HLS used MPEG-TS segments and DASH used fragmented MP4, so you stored everything **twice**. **CMAF** (Common Media Application Format) standardises fragmented-MP4 segments that **both** HLS and DASH can reference. You store one set of segments and write two small manifests.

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
| **2 s** | Faster start, quicker quality switches, lower live latency | 2× the requests (more CDN request cost, more overhead), worse compression (more keyframes) |
| **4 s** (our VOD choice) | A good balance for short video | — |
| **6–10 s** | Fewer requests, better compression | Slower start and switching; a bad segment hurts longer |

**A worked example: when does AV1 pay? (illustrative)** The teaser reaches 50 million views: at 7.5 MB each, about 375 TB delivered, so a 30% saving avoids roughly 112 TB of egress. A cooking clip reaches 40 views and saves 90 MB. Both cost the same AV1 encode. The rule, without prices:

```text
Re-encode in AV1 when:
  expected future views x bytes per view x saving
    x P_egress
  > extra core-hours x P_core_hour
```

> **Boundary check:** a better codec only saves bytes on devices that decode it, ideally in hardware. Software AV1 on an older phone drains the battery, so serve AV1 only to clients reporting hardware support.

**Edge cases and exceptions:**

- **HDR footage.** Recent iPhones record HDR; converting to SDR H.264 without tone mapping looks washed out. Tone-map in the pipeline.
- **Segments and GOPs.** Every segment starts on a keyframe, so segment length must be a whole multiple of the GOP: 2-second GOPs suit 4-second segments.

> **Mini-challenge:** Someone sets 5-second segments but leaves `-g` at two seconds of frames. What happens?

<details><summary>Answer</summary>

The packager can only cut at keyframes, so "5-second" segments come out at 4 or 6 seconds, unevenly. Playlist target durations stop matching reality and some players stall. Change GOP and segment length together.

</details>

### Deep dive 4 · How adaptive bitrate playback actually works

The clever part of ABR happens **in the player**, not the server. The server just publishes the menu.

**The everyday analogy:** driving through patchy fog. You choose speed by how far you can see (the buffer) and how traffic flows (throughput), and change lanes only at junctions (segment boundaries). Where the analogy breaks: a driver sees fog coming; a player learns the network worsened only after a download is already slow.

**The algorithm in plain English** (simplified; real players blend these signals):

1. **Fetch the master manifest** and see the menu: five renditions with their bandwidths.
2. **Start low.** Pick a modest rendition (say 360p) so the first frame appears fast. Startup time beats sharpness for the first two seconds.
3. **Measure as you download.** For each segment, measure throughput: segment bytes ÷ download time. Keep a smoothed estimate, such as a moving average that reacts faster to drops than to rises.
4. **Watch the buffer.** The buffer holds how many seconds of video are downloaded but not yet played.
   - If the buffer is **healthy** (above about 15 s) and throughput is comfortably above the next rendition's bandwidth, **step up** one level.
   - If the buffer is **shrinking** or below a safety threshold (about 5 s), **step down**, possibly several levels at once.
5. **Switch only at segment boundaries.** Because every rendition has keyframes at the same timestamps (Deep dive 2), the next segment can come from a different rendition seamlessly.
6. **Respect the device.** Don't fetch 1080p for a 360-pixel-wide in-feed preview, or when the user chose "data saver".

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
| **Throughput-based** | Choose the highest bitrate below measured bandwidth × safety factor | Simple, reacts fast | Jumpy on noisy mobile networks |
| **Buffer-based** (BBA-style) | Choose by buffer level: low buffer → low rendition | Fewer rebuffers, stable | Slower to reach high quality at start |
| **Hybrid / model-based** | Combine both, sometimes with predictions | The best of both | More complex; needs tuning and telemetry |

For PulseStream, use a well-tested player (the platform player on iOS, ExoPlayer/Media3 on Android, an established web player) and **tune it with your own beacon data**: start-up time, rebuffer ratio and average bitrate per network type.

> **Try this yourself:** Run FFmpeg locally to produce a 3-rendition HLS ladder from any phone video. Serve the folder with a static file server, open it in a browser HLS player, and use the browser's dev tools to throttle the network to "Slow 3G". Watch the player drop renditions in the network tab. That's ABR, live.

**A worked example:** Kunal's cousin watches the teaser on a bus leaving town (illustrative).

| Segment | Throughput | Buffer | Choice | Why |
|---|---|---|---|---|
| 1 | Unknown | 0 s | 360p | Start low for a fast first frame |
| 2 | 4.0 Mbps | 4 s | 720p | Room to step up; buffer too thin for 1080p |
| 3 | 0.9 Mbps | 6 s | 360p | Signal fades; drop two levels at once |
| 4 | 0.6 Mbps | 4 s | 240p | Buffer under the safety line |
| 5 | 2.5 Mbps | 5 s | 360p | Recovering; step up slowly |

No rebuffer, just a softer picture for a few seconds.

> **Boundary check:** ABR can't create bandwidth. Below the lowest rung, the player rebuffers whatever it does. And a 15-second video never reaches steady state, so seed the first choice from the last session's bandwidth estimate.

**Edge cases and exceptions:**

- **Wi-Fi to 4G handover** makes the throughput estimate stale. Reset or discount it on a network change.
- **Feed preloading** competes with the video playing. Preload one low-rung segment, and only when the buffer is healthy.

> **Mini-challenge:** After a release, start-up time on 3G doubles, though measured throughput is unchanged. The release preloads the next three videos at 720p. Explain.

<details><summary>Answer</summary>

Three 720p preloads share the thin 3G pipe with the current video, so its first segment arrives slowly and later segments pick lower rungs. Preload less, lower, and only behind a healthy buffer.

</details>

### Deep dive 5 · Moderation, metadata and the publish flow

**In plain English:** before anyone can watch, machines check frames, title and words. Clear passes go live, clear violations are blocked, and the uncertain middle goes to a person. The flip to "ready" happens exactly once.

**The everyday analogy:** airport security happens before the gate, not after take-off; most bags pass the scanner and a few are opened by hand. Where the analogy breaks: a video can be found unsafe after "take-off", so there's a `ready → blocked` path.

**The publish state machine:**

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

1. While encoding runs, **moderation runs in parallel**:
   - sample frames (say 1 per second, plus scene changes) and check them with **Azure AI Content Safety** image analysis
   - check the title, caption and the auto-generated transcript with Content Safety text analysis
   - optionally run **Azure AI Video Indexer** for richer insights: OCR of on-screen text, a spoken-word transcript, labels.
2. Combine the results into one decision with three outcomes:
   - **pass**: every category below its threshold
   - **block**: a severe category above a high threshold
   - **human review**: anything in between, or a high-risk category such as prohibited products on a shopping platform.
3. **Publish only after moderation passes.** The Drops business makes "publish now, review later" too risky for PulseStream. The cost is a few extra seconds before the video goes live.
4. Publishing is a **conditional update** on the video document (`status: moderating → ready`) with the ETag. Two racing processes (a retried step and a human approval, say) can't flip it twice.
5. Emit `VideoPublished` through the change feed or an outbox ([outbox pattern](#messaging-outbox)). The feed fan-out ([Case study 3](#sd-case-news-feed)) and notifications listen for it.

| Policy | Time to live | Risk | When it fits |
|---|---|---|---|
| **Moderate before publish** (our choice) | Seconds to minutes | Lowest | Commerce, minors on the platform, regulated categories |
| **Publish to followers, moderate before wide distribution** | Instant for followers | Medium | Large social platforms with strong reporting tools |
| **Publish now, moderate later** | Instant | Highest | Low-risk internal tools only |

**A worked example (illustrative):** a creator uploads a 45-second video selling a "self-defence keyring". Title text passes; one sampled frame scores mid-band for weapons. The video goes to `human review` with that frame highlighted. A reviewer sees a sharpened metal spike, which the prohibited-items list covers, and rejects it. The creator sees the reason and an appeal link, minutes after upload.

> **Boundary check:** automated moderation checks known categories at the moment it runs. It misses harms in context or untranscribed speech, and policies change after publishing. "Passed" isn't forever: keep reporting and re-moderation.

**Edge cases and exceptions:**

- **Takedown vs a year-long cache.** Blocking must stop the API returning the manifest **and** purge its paths at Front Door; for legal takedowns, purge segments too.
- **Edits after publish.** Re-run text moderation on every caption or title edit.

> **Mini-challenge:** A retried publish step and a reviewer's "reject" race on the same video, both using the ETag. What can happen?

<details><summary>Answer</summary>

The first conditional write wins; the other gets a precondition failure and re-reads. If the publish won, the reject goes through `ready → blocked` with a purge. Nothing flips twice silently ([no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates)).

</details>

### Deep dive 6 · Storage tiering and retention: taming 255 PB

Most short videos follow a **steep power law**: a burst of views in the first days, then almost nothing, forever. Only a few become evergreen.

**In plain English:** pay less for bytes nobody reads. Move old originals and unwatched segments to cheaper tiers automatically, and delete scratch files.

**The everyday analogy:** family photos. This month's live on your phone, last year's in a cupboard box, and the 2009 wedding album in the loft: cheap to keep, an evening with a ladder to fetch. Archive is the loft.

**Levers, in order of impact** (illustrative effects; measure yours):

| Lever | How | Effect |
|---|---|---|
| **Don't keep the original hot** | Move `raw/` to **Cold** after 30 days and **Archive** after 180 (lifecycle management rule) | The original is about 40% of the stored bytes; it's needed only for rare re-encodes |
| **Tier renditions by last access** | Enable **last access time tracking**; move segments not read for 60 days to **Cool**, 180 days to **Cold** | The long tail sits on cheaper tiers; reads still work (with higher per-read cost) |
| **Drop top rungs for the long tail** | After 1 year with fewer than N views, delete 1080p (keep 720p and below) | A large saving; quality loss only on videos almost nobody watches |
| **Delete temporary work** | `work/` deleted after 2 days | Avoids silent growth |
| **Re-encode on demand** | Keep the original plus one mid rendition; regenerate others if the video wakes up | The most saving, at the cost of first-viewer latency after a revival |

Here's what the lifecycle rules below do to each kind of blob:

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

(Shape only: check the current lifecycle policy schema, the tier names and early-deletion rules for Cool, Cold and Archive. **Archive** blobs must be rehydrated before reading, which takes hours, so never archive anything a viewer might stream.)

> **Watch out!** Moving data to a cooler tier is cheap to store but has **minimum storage durations** and **higher read charges**. A rule that cools segments after 7 days, on a platform where old videos regularly go viral again, can cost *more*. Base the thresholds on your own access histograms.

**A worked example:** a two-year-old cooking video of Anushka's trends after a TV mention. Its segments are in Cold: reads work at once, at a higher per-read charge, and Front Door absorbs repeats after the first miss. The original is in Archive, so a fresh AV1 encode waits hours for rehydration. Playback is instant; the upgrade isn't.

> **Boundary check:** the auto-tier back to Hot is configured only from Cool, so Cold data keeps paying cold read prices. Cooler tiers also have minimum storage durations (30, 90 and 180 days for Cool, Cold and Archive at the time of writing; check), charged even if you leave early.

**Edge cases and exceptions:**

- **The CDN hides access.** A segment served from the edge for months never touches the origin, so its last access time looks old and it gets cooled. Usually harmless, but count "unwatched" from beacons, not storage logs.
- **Cleanup that outruns retries.** `work/` is deleted after 2 days; a pipeline resumed later must re-split from `raw/`.

> **Mini-challenge:** A video sat in human review over a long weekend. On day 4 an operator resumes it and fan-in fails with "chunk not found". Why, and what's the fix?

<details><summary>Answer</summary>

The lifecycle rule deleted `work/` after 2 days. Make each step check its inputs and fall back to re-splitting from `raw/`, and alert on orchestrations older than the cleanup window.

</details>

### Deep dive 7 · CDN delivery with Front Door

The delivery path is where the money is. The goal is a **very high cache-hit ratio** with **correct** caching.

**In plain English:** keep copies of popular segments near viewers, give identical things identical names, and never reuse a name for new content.

**The everyday analogy:** a newspaper prints once and newsagents distribute. A correction goes in **tomorrow's** edition; nobody rubs out yesterday's paper in every shop. Versioned paths are tomorrow's edition.

**Cache rules (the "what lives how long" table):**

| Object | Changes? | Cache-Control from origin | Front Door caching | Why |
|---|---|---|---|---|
| Media segments `*.m4s`, `init.mp4` | **Never** (immutable, versioned paths) | `public, max-age=31536000, immutable` | Cache, ignore query string | Segments are the bulk of the bytes; cache them forever |
| VOD media playlists `index.m3u8` | No, after publish | `public, max-age=86400` | Cache | Safe because they're written once at publish |
| Master playlist `master.m3u8` | Rarely (e.g. the AV1 upgrade adds a rendition) | `public, max-age=300` | Cache | A short TTL lets an upgrade appear within minutes |
| Thumbnails | Rarely (creator picks another) | `public, max-age=86400` + versioned filename | Cache | A new choice gets a new filename |
| Live playlists | Every segment | `max-age=1` (or 2) | Cache for a second or two | Collapses thousands of identical requests into one per second |

**Rules that protect the cache-hit ratio:**

- **Immutable, versioned paths.** If a segment must change, write a **new path** (`v/{videoId}/v2/…`) and point the manifest at it. Never overwrite a cached URL and hope.
- **A normalised cache key.** Strip analytics query strings. Same object = same key.
- **Origin protection.** Point Front Door at the storage account over **Private Link** (Premium tier) so only Front Door can read `v/`. Users can't bypass the CDN and drain origin bandwidth.
- **Viral first minutes.** A new video from Anushka gets a burst of requests from many edges at once. The `VideoPublished` handler can **pre-warm** a handful of the busiest edge locations by fetching the first segments and manifests. Check what Front Door offers for request collapsing and origin shielding in your configuration, and measure your origin request rate during a test Drop.
- **Private or paid videos.** Edge caches can't verify a per-user signature unless the CDN supports token authentication. **Check Front Door's current capabilities.** There are three common designs:
  1. **Unguessable paths with the manifest behind auth.** The API returns the manifest only to entitled users. Segment URLs contain long random IDs and are cacheable. Good enough for "followers-only" content.
  2. **Short-lived signed segment URLs, validated at the origin.** Every request misses the cache, which is expensive at scale. Use this only for low-volume content.
  3. **DRM** (Widevine, FairPlay, PlayReady via a licence partner). Segments are encrypted and cacheable; the *licence* is the gate. Right for premium paid content.

Front Door rule (shape only, Bicep fragment):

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

**A worked example:** the web team adds `?sid={sessionId}` to segment URLs for debugging. Under the rule above, nothing changes. On a route someone set to cache every unique URL, each viewer's segments become unique objects, the hit ratio collapses, and origin egress climbs by tens of Gbps within minutes. A hit-ratio alert catches it; the invoice, a month late.

> **Boundary check:** `max-age=31536000` is the longest an edge **may** keep a segment, not a promise. Edges evict cold objects, so long-tail videos are mostly misses; the 97% comes from the hot set.

**Edge cases and exceptions:**

- **CORS for web players.** A player on `www.` fetching from `media.` needs CORS headers on media responses, set the same for every request so they don't split the cache.
- **Purge is a scalpel**, for takedowns and mistakes. If you purge to publish, your paths aren't versioned.

> **Mini-challenge:** `master.m3u8` gets the same year-long immutable header as segments. Next week the AV1 upgrade adds a rendition. Who sees it?

<details><summary>Answer</summary>

Almost nobody: edges and players keep the old master for up to a year. Keep the short TTL on master playlists, or publish the upgraded master at a new versioned path.

</details>

### Deep dive 8 · Counting views at 100,000 per second

A view counter looks trivial (`UPDATE videos SET views = views + 1`) and is a classic trap. Anushka's new video can take **tens of thousands of views per second**. A single counter row or document becomes the hottest object in the system, and every increment fights for the same lock or partition.

**The everyday analogy:** an election count. Each polling station tallies its own box and phones one number to the centre; voters don't each ring the returning officer. Where the analogy breaks: a beacon can vanish (the app is killed), so view counts are a slight undercount by design.

**The algorithm in plain English:**

1. **Define a view.** For example: at least 3 seconds watched, and one counted view per `(viewer, video)` per 30 minutes. Write the rule down. Creators and advertisers will ask.
2. **The client sends beacons**, batched every ~10 seconds, to a lightweight ingestion endpoint, which writes them to **Event Hubs** (partitioned by `videoId`). No database writes on the hot path.
3. **A stream job** (Azure Stream Analytics, or Spark on Databricks) dedupes by `(viewerId, videoId, 30-minute window)`, aggregates counts per video per 10 seconds, and emits **one increment per video per window**.
4. **Increment Redis** with the aggregate (`INCRBY views:{videoId} 4127`) and add viewers to a **HyperLogLog** for unique counts.
5. **Persist hourly totals** to the analytics store, the source of truth for creator analytics and payouts. The Redis number is the **display** number.
6. **Display rounded**: "1.2M views". Nobody needs exactness to the last view on a video page, and rounding hides the few seconds of lag.

The whole counting path, from beacon to display:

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

| Approach | Accuracy | Hot-key safety | Cost | Use |
|---|---|---|---|---|
| DB increment per view | Exact | **Fails** on viral videos | High | Never at this scale |
| Redis `INCR` per view | Exact | Better, but one key = one shard thread | Medium | Up to moderate per-video rates |
| **Stream aggregate → Redis `INCRBY`** (our choice) | Exact within the dedup rule, seconds late | Excellent | Low | Display counts |
| Sharded counters (`views:{id}:{0..15}`, sum on read) | Exact | Excellent | Low | When you need per-event increments |
| **HyperLogLog** for uniques | About 0.81% error | Excellent | ~12 KB per key | Unique viewers |
| Hourly batch to the analytics store | Exact, the source of truth | n/a | Low | Analytics, payouts, audits |

> **Aha!** "Exact and instant" for a counter at 100k writes/s costs a fortune. "Exact within a minute" and "approximate within 1% right now" cost almost nothing. Ask the product owner which one each screen *actually* needs. It's almost never exact-and-instant. (More on this kind of choice in [Chapter 7](#sd-consistency).)

**A worked example (illustrative):** in one 10-second window, 60,000 beacons arrive for the teaser. 18,000 are from viewers already counted in the last 30 minutes and 4,000 are under 3 seconds. The job emits one `INCRBY views:01JD8K… 38000`. Redis does two operations instead of 60,000.

> **Boundary check:** display numbers and payout numbers are different products. If a Redis failover loses a few seconds of increments, nobody is harmed. Payouts come from the durable hourly store. Never pay a creator from a cache.

**Edge cases and exceptions:**

- **The hot Event Hubs partition.** Partitioning by `videoId` puts all of a viral video's beacons in **one** partition, which has its own throughput ceiling ([Event Hubs throughput and partitions](#sd-numbers/h-event-hubs-throughput-and-partitions)). For viral traffic, partition by session hash and aggregate in two stages.
- **Bots.** Scripted views inflate payouts. Bot scoring belongs in the stream job, before the number means money.

> **Mini-challenge:** The stream job crashes and resumes from a checkpoint 2 minutes old. What happens to Anushka's displayed count, and to her payout?

<details><summary>Answer</summary>

Blind `INCRBY` replays 2 minutes of increments, so the display over-counts. The payout is safe: it comes from the durable aggregate, deduplicated by window. Make display writes idempotent per window (store window totals, or set from the durable total).

</details>

### Deep dive 9 · Live shopping streams (a short tour)

Live is a different animal: there's no "process then publish". Encoding, packaging and delivery happen **continuously** while the creator talks.

**The everyday analogy:** radio commentary of a cricket match while you watch it on TV. The radio shouts "Out!" two seconds before the bails fly on screen. Live shopping has exactly that bug, and the fix is making the commentary wait for the picture.

**The live path in plain English:**

1. **Ingest.** The creator's app or studio software pushes a stream to an ingest endpoint near them:
   - **RTMP**: old, everywhere
   - **SRT**: resilient over lossy networks
   - **WebRTC**: lowest latency, browser-native.
2. **Live transcode** into a small ladder (say 720p/480p/240p) in real time. This needs dedicated encoders sized for the number of concurrent streams.
3. **Package** into short segments, and for low latency into **partial segments** (LL-HLS or low-latency DASH with chunked CMAF).
4. **Deliver** through the CDN, with playlist TTLs of a second or two.
5. **Sync commerce to the stream.** When the creator says "Drop is open!", the purchase button must appear for viewers *at the moment they see it*, not when the server says so. Send the event with the **stream timestamp** and let the player reveal it at that point in playback (timed metadata, such as ID3 tags in HLS).

The live path, end to end:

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

| Approach | Typical glass-to-glass latency (rough) | Scale | Use at PulseStream |
|---|---|---|---|
| **WebRTC** | Under 1 second | Hard to scale to millions (needs SFU fan-out) | Co-hosting, creator–guest calls |
| **LL-HLS / LL-DASH** | About 2–5 seconds | CDN scale | **Live shopping streams**: interaction feels live |
| **Standard HLS/DASH** | About 10–30 seconds | CDN scale, cheapest | Huge broadcast events where a delay is fine |

Latencies depend heavily on segment and part sizes, the player and the network. Treat these as orders of magnitude.

> **Watch out!** With Azure Media Services retired, **live ingest and packaging on Azure means either a partner live-video platform or self-hosted ingest and packagers** (for example, open-source media servers on AKS with GPU or CPU encoders). Check current Azure Marketplace and partner offerings before you commit, and remember that the commerce timing (step 5) and chat ([Case study 4](#sd-case-chat)) are yours whichever option you pick.

**A worked example: a glass-to-glass budget (illustrative).** Phone encode 0.3 s, upload over SRT 0.3 s, live transcode about 1 s, 1-second partial segments 1 s, CDN fetch 0.2 s, player buffer of two parts 2 s: **about 4–5 seconds**. The biggest item is the buffer, on purpose: shrink it and every network wobble becomes a stall.

> **Boundary check:** LL-HLS needs a CDN that handles one-second playlist TTLs well, and ideally blocking playlist reloads. Check what Front Door supports before promising 2 seconds. And there's no re-encode for a live stream: a poor uplink is permanent.

**Edge cases and exceptions:**

- **The creator's connection drops.** Show a "back in a moment" slate, keep the stream key valid for a reconnect window, and pause the Drop timer server-side.
- **Wall clock vs presentation time.** Timed metadata must carry the stream's presentation timestamp; server wall-clock time brings the radio-ahead-of-TV bug back.

> **Mini-challenge:** Why not fix the early Buy button by delaying every push event a fixed 4 seconds?

<details><summary>Answer</summary>

Each viewer's delay differs with rendition, buffer and network, from about 2 seconds to over 10. A fixed delay is early for some and late for others. Only the presentation timestamp lines up with each viewer's picture.

</details>

## Step 7 · Bottlenecks, failure modes and scaling to 10×

| Failure | Symptom | Prevention / response |
|---|---|---|
| **Festival upload burst** | Processing queue grows; "processing…" for hours | KEDA scales workers on queue length; **spot/low-priority capacity** for the bulk lane, on-demand for the priority lane; pre-scale before known events; alert on **age of the oldest task**, not just queue length |
| **A corrupt or malicious file** | A worker crash-loops on one input | `ffprobe` validation, per-task timeouts, max delivery count → dead-letter, video marked `failed` with a reason; run FFmpeg in a **sandboxed** container with no network except storage |
| **One stuck chunk** | A video waits forever at 59 of 60 tasks | A per-task timeout + retry; an orchestrator deadline; re-split as a last resort |
| **Viral new video, cold cache** | An origin request spike | Pre-warm, origin over Private Link with a sized storage account, request collapsing where available |
| **Storage throttling on a hot account** | 503 "server busy" responses on writes | Spread accounts by `videoId` hash (several media accounts), stay within the account limits, back off with jitter |
| **Region outage** | Uploads and processing stop in one region | Upload SAS can be issued for a second region's account; originals in **GZRS/RA-GZRS**; Front Door origin groups with a secondary origin for media; processing is regional and restarts from durable state |
| **Moderation service degraded** | The publish queue backs up | Fail **closed** for commerce videos (stay in `moderating`); maybe fail open to followers-only for low-risk categories, a product decision written down in advance |
| **Egress bill shock** | Cost per 1,000 views climbs | A cost-per-view dashboard, a better codec for the hot set, a lower default rendition in feed previews, cache-hit ratio alerts |
| **View-count hot key** | Redis shard CPU spikes on one key | Aggregate in the stream job first (already done); sharded counters if needed |

**Scaling to 10× (1 billion DAU):**
- **Processing** scales linearly with workers and stays cheap if most of it runs on spot capacity.
- **Delivery** needs multi-CDN (Front Door plus a second CDN behind a smart DNS or client-side switch) and serious peering.
- **Storage** needs aggressive re-encode-on-demand for the long tail.
- **AV1** for the hot set becomes a large saving.
- **Ingest** needs regional upload accounts close to creators, with a global metadata store ([Chapter 11](#sd-multi-region)).

> **Boundary check:** this table covers failures of capacity and components, not of **meaning**, such as a ladder change that makes every new video subtly worse. Those need quality metrics (rebuffer ratio and sampled quality scores by pipeline version) and a canary for pipeline versions.

> **Mini-challenge:** Your alert fires when the encode queue passes 100,000 messages. On Diwali it fires at 18:00 and stays red, so people mute it. At 03:00 a poison input blocks the priority lane. What should the alert have been?

<details><summary>Answer</summary>

**Age of the oldest task, per lane.** A long bulk queue on a festival night is expected; a priority lane whose oldest task is 20 minutes old is an incident at any length. Alert on what creators feel, split by lane.

</details>

## The Azure blueprint

| Concern | Azure service | Why |
|---|---|---|
| Upload permission | **Video API** on Azure Container Apps, **user delegation SAS** | Keeps bytes off our servers; short, narrow, revocable permission |
| Raw and media storage | **Azure Blob Storage** (GPv2, ZRS for media, GZRS for originals; several accounts by ID hash) | Massive ingress and egress, lifecycle tiers, cheap durability |
| Upload-complete trigger | **Event Grid** system topic on `BlobCreated` (prefix `raw/`) | Push-based, filterable, no polling |
| Work buffering | **Service Bus** queues (priority and bulk lanes), DLQ | At-least-once, competing consumers, dead-lettering |
| Orchestration | **Durable Functions** (fan-out/fan-in), instance ID = `videoId` | Retries, checkpoints, an idempotent start |
| Encoding | **Container Apps jobs** with KEDA scale on queue length (CPU; GPU profiles where available — check), or **Azure Batch** with spot VMs, or **AKS** node pools | Elastic, cheap, sandboxed FFmpeg |
| Moderation | **Azure AI Content Safety** (images, text), **Azure AI Video Indexer** (OCR, transcript, labels) | Automated first pass, human review for the grey zone |
| Metadata | **Cosmos DB** (`videos` /videoId, `creatorVideos` /creatorId, change feed) | Fast point reads, read models via the change feed |
| Delivery | **Azure Front Door Premium** (caching rules, WAF, Private Link to storage) | A global edge with origin protection |
| View telemetry | **Event Hubs** → **Stream Analytics** or **Databricks** → **Azure Managed Redis** + **Azure Data Explorer** | Streaming aggregation, approximate uniques, an analytics source of truth |
| Observability | **Application Insights**, **Azure Monitor** (queue age, encode time p95, cache-hit ratio, rebuffer ratio from beacons) | You can't tune ABR or costs you can't see |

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

- **Storage:** disable shared-key auth on the media accounts where possible; Entra ID + user delegation SAS only; Private Link for Front Door's origin; versioned paths; lifecycle rules as above.
- **Event Grid:** filter `subjectBeginsWith = /blobServices/default/containers/raw/` and `eventType = Microsoft.Storage.BlobCreated`; dead-letter undeliverable events to a container.
- **Service Bus:** `MaxDeliveryCount` of about 3 for encode tasks (poison inputs reach the DLQ fast); a lock duration longer than the p99 encode time of one chunk, or renew the lock.
- **Workers:** KEDA `azure-servicebus` scale rule on queue length; scale to zero off-peak; a per-replica concurrency of 1 encode task per vCPU-sized slot; read-only container filesystem except `/tmp`.
- **Front Door:** the cache rules from Deep dive 7; WAF rate-limit rules on the upload API and view-beacon endpoints; compression off for media.

> **Boundary check:** this is one sound combination, not the only one. Availability varies by region (GPU workload profiles, Video Indexer, Front Door Premium features), so confirm each service in your regions, and check current limits for Event Grid, Service Bus and Durable Functions against Step 2's numbers.

## Trade-offs we chose

| Decision | We chose | Over | Because | We accept |
|---|---|---|---|---|
| Upload path | Direct to Blob, Put Block + server-side commit | Through API servers | Removes a 28 Gbps peak from our fleet; resumable | More client logic; validation at commit |
| Processing | Chunked, parallel encode DAG | One FFmpeg job per video | Under 60 s to playable; crash-safe retries | Orchestration complexity; chunk-boundary care |
| Codec | H.264 for all + better codecs for the hot set | AV1 for everything | Encode cost is per video; savings are per view | Two code paths; a background re-encode lane |
| Packaging | CMAF, one segment set for HLS and DASH | Separate TS and fMP4 | Half the storage and cache footprint | Very old players lack CMAF support |
| Segment length | 4 s VOD; partial segments for live | 2 s or 10 s | A balance of start time, requests and compression | Slightly slower switching than 2 s |
| Moderation | Before publish | After publish | Commerce and safety risk | Seconds of extra time to live |
| View counts | Stream aggregation + Redis + HyperLogLog | DB increments | A hot-key-proof design | Seconds of lag; ~1% error on uniques |
| Storage | Tiered by age and last access; drop top rungs on the long tail | Keep everything hot | Turns hundreds of PB into a manageable bill | Rare revivals pay a re-encode or cool-read cost |
| Media services | Self-hosted FFmpeg on Azure | Azure Media Services | **AMS was retired in June 2024** | We own the encoder fleet and its upgrades |

## Interviewer follow-ups

**1. "A creator uploads a 2-hour video by mistake. What happens?"**
The API rejects it **at intent time**: `POST /videos` declares duration and size, and the limits are checked there. If a client lies, the commit step checks total bytes, and `ffprobe` in the first pipeline step checks the real duration. The video goes to `failed` with "longer than 3 minutes" before any encoding money is spent. Uncommitted blocks expire on their own.

**2. "Two `BlobCreated` events arrive for the same upload. Do we encode twice?"**
No. Event Grid delivers at least once, so duplicates are expected. The orchestration **instance ID is the `videoId`**. Starting an instance that already exists is a no-op (check with `GetStatus` before `Start`, or rely on the framework's duplicate-instance behaviour; check your Durable Functions version). Every step writes to deterministic paths, so even a duplicate step just overwrites identical output.

**3. "Anushka's teaser goes viral 10 minutes after publishing. Walk me through the first minute of traffic."**
The `VideoPublished` event fans out to followers ([Case study 3](#sd-case-news-feed)), and notifications land on millions of phones. The first requests miss most edge caches, so the pre-warm job has already fetched the master playlist and the first few segments of the lower renditions into the busiest POPs. Most players start at 360p/480p, so those rungs get warm first. The origin sees a burst, protected by Private Link and spread across storage accounts. Within a minute the cache-hit ratio passes 95% and the origin settles. Meanwhile view beacons flow into Event Hubs; the counter updates every few seconds without touching Cosmos DB.

**4. "Why not transcode on the client phone and upload the ladder?"**
It saves server compute but costs the creator **battery, time and upload data** (five renditions instead of one), and every phone's encoder produces different quality. You also can't trust client output (malformed or malicious streams), so you'd still need to validate and often re-encode. A middle ground is **client-side compression** of a huge 4K original to a sensible 1080p before upload: it saves upload time on bad networks, and the server still owns the ladder.

**5. "How would you add DRM for a paid masterclass feature?"**
Encrypt segments with CENC (common encryption) during packaging, using keys from a key service. Integrate a DRM licence provider for Widevine, FairPlay and PlayReady. The manifest signals the DRM systems, and the player requests a licence from your licence endpoint, which checks entitlement with our API. Segments stay **cacheable** (they're encrypted), so the CDN design doesn't change. The **licence** request is the gate.

**6. "Your encoding bill doubled last month. Where do you look first?"**
1. Re-encode volume: did a ladder change trigger mass re-processing?
2. Retries: a poison input looping before reaching the DLQ?
3. The spot-to-on-demand ratio: did spot evictions push work to on-demand?
4. Preset drift: someone switched `medium` to `slow` "for quality".
5. AV1 lane criteria: is the hot-set threshold too low, so videos with 40 views get AV1?

Dashboards should show **core-seconds per uploaded minute** by lane and pipeline version. That ratio tells you which one it is in minutes.

**7. "How do you stop someone using our upload SAS to host their own files?"**
The SAS is **single-blob, write-only, short-lived**, and the blob only counts once our API commits it after validation. Uncommitted junk expires. Committed files must pass `ffprobe` (real video, within limits) and moderation before a playable URL exists. The `raw/` container isn't publicly readable, and media is served only via Front Door under our hostname. Add per-user upload rate limits ([Chapter 8](#sd-resilience)) and abuse alerts on accounts with many failed or deleted uploads.

**8. "Live shopping: the purchase button appears before viewers see the creator say 'go'. Why, and how do you fix it?"**
The commerce event travelled on a fast path (a push channel) while video travels on a slow path (encode, package, CDN, player buffer: several seconds). Fix it by **timestamping the event with the stream's presentation time** and delivering it *inside* the stream (timed metadata), or by sending it early with the timestamp and letting the player reveal it when playback reaches that moment. The server-side Drop must also enforce its own start time, so early clicks fail politely.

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

1. Why does the Video API hand out a SAS instead of accepting the upload?

<details><summary>Answer</summary>

At a 28 Gbps peak, the API fleet would exist only to move bytes it never reads. Blob Storage absorbs the ingress; the API keeps permission, validation and the commit.

</details>

2. Two `BlobCreated` events arrive for one upload. What happens?

<details><summary>Answer</summary>

Nothing bad. The orchestration instance ID is the `videoId`, and every step writes deterministic paths, so a repeat overwrites identical output.

</details>

3. Which encoder settings keep ABR switching glitch-free?

<details><summary>Answer</summary>

`-g`, `-keyint_min` and `-sc_threshold 0`: keyframes at identical timestamps in every rendition.

</details>

4. A video has 40 views. Should it get an AV1 encode?

<details><summary>Answer</summary>

No. Encoding is paid per video and repaid per view; 40 views never repay it.

</details>

5. You must take down a video whose segments are cached as immutable for a year. What do you do?

<details><summary>Answer</summary>

ETag-checked flip to `blocked`, stop returning the manifest, and purge the manifest and segment paths at Front Door. Immutable describes content, not permission to serve it.

</details>

## Key takeaways

- **Two systems glued by storage:** processing (once per video, compute-heavy) and delivery (once per view, bandwidth-heavy). Design and scale them separately.
- **Uploads go straight to Blob Storage** with narrow, short-lived user delegation SAS, in resumable blocks, committed by your service after validation.
- **Chunk, fan out, fan in.** Keyframe-aligned chunks encoded in parallel turn a 60-second video into a 60-task DAG that finishes in seconds. Make every step idempotent with deterministic output paths.
- **Keyframes at identical timestamps across renditions** make ABR switching seamless. ABR intelligence lives in the player, fed by your manifests.
- **Codec choice is economics:** H.264 everywhere, better codecs where views repay the encode.
- **CMAF** means one segment set for HLS and DASH. **Immutable, versioned paths** mean you can cache segments forever.
- **Egress dominates cost.** Cache-hit ratio is the most valuable metric you have.
- **Tier storage by age and access.** Hundreds of petabytes become a bill you can defend.
- **Never count views with a database increment.** Stream, aggregate, then increment; use HyperLogLog for uniques.
- **Azure Media Services was retired in June 2024.** Plan your own encoders, or a partner, from day one.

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
- Microsoft Learn: Azure Batch spot VMs.
- Microsoft Learn: Durable Functions fan-out/fan-in.
- Microsoft Learn: Azure AI Content Safety.
- Microsoft Learn: Azure AI Video Indexer.
- Redis documentation: HyperLogLog (PFADD, PFCOUNT).
