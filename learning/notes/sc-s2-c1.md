---
title: Chitra · Ch 1 · Fish curry in 4K
track: The Scale Chronicles
date: 2026-12-15
summary: A creator uploads one 4 GB 4K video to a platform that transcodes inside the web request, and three copies of the file plus an app retry fill the only disk, take Postgres down and teach Chitra why bytes and heavy work must leave the request.
---

## In short

Chitra is a five-person creator video start-up running everything on one VM: nginx, a Django monolith, `ffmpeg` and Postgres, all sharing one 500 GB disk. Uploads stream through the app to local disk, and `ffmpeg` runs synchronously inside the web worker, so the response can say "ready". That worked for 40 phone clips a day. Then a cooking creator uploads a 4.05 GB, 12-minute 4K film. nginx spools it, Django copies it, the view saves it again, and two `ffmpeg` processes eat 775% of an 800% CPU. The page tier starves to 4.4 requests per second against 16 of demand. The mobile app gives up after ten minutes and uploads the whole file again. The disk hits 100%, Postgres cannot write its WAL, and the site goes down for the night before an investor demo. The fix: presigned multipart uploads straight to object storage, a `202 Accepted` with a status, and a job table drained by a separate transcode worker.

| Scale card | Value |
|---|---|
| Users | 3,800 registered, 950 daily active |
| Peak RPS | 22 (16 page and API, 6 video byte-range) |
| Data size | 1.8 GB database, 474 GB of media on one disk |
| Latency target | none written down; observed p99 800 ms |
| Monthly cost | $1,030 (illustrative) |

**You'll learn:**

- why heavy work (transcoding) inside a request handler turns one upload into a site-wide outage, using Little's law;
- how a single upload becomes three copies on disk, and how an app retry doubles it again;
- how presigned, resumable multipart uploads keep bytes away from your app servers entirely;
- why `202 Accepted` plus a job table beats holding a request open for 20 minutes;
- how to claim jobs safely from a Postgres table with `FOR UPDATE SKIP LOCKED`, and where that stops working;
- which deliberate shortcuts are fine on Day 0, and which one bit because nobody watched it.

> **Related tracks:** [Resumable, chunked uploads straight to blob storage](#sd-case-video/h-deep-dive-1-resumable-chunked-uploads-straight-to-blob-storage) · [Big files belong in blob storage, not in your API](#sd-data-pipelines/h-part-a-big-files-belong-in-blob-storage-not-in-your-api) · [Little's law, the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week)

## Meet the cast

| Name | Role | Defining trait |
|---|---|---|
| **Gokul Sharma** | CEO and co-founder | Ex-regional-TV marketing head. His real-user monitor is his mother's phone in Hubballi: "the Amma test". Catchphrase: "Is it buffering? Then it's broken." |
| **Sharada Pillai** | CTO and co-founder | Wrote the Django monolith. Every deliberate shortcut costs ₹10 in the steel "debt jar" on her desk. Catchphrase: "Ship it, then make it boring." |
| **Raghunath Subramanian** | Staff Engineer (joined yesterday) | Fifteen years in a broadcaster's playout centre. Once babysat a transmitter through a cyclone, and mentions it often. Catchphrase: "In broadcast, there is no retry." |
| **Pavitra Joshi** | Junior Developer | Asks "Why, though?" until the room goes quiet, and writes the answers in a notebook. Tonight is page 1. |
| **Murali Gowda** | On-call SRE, part-time contractor | Graphs before opinions. His mug says "It's not DNS. (Once it was DNS.)" Runs incidents on Mysore pak. Catchphrase: "Graphs first, opinions later." |
| **Vasanth Hegde** | Cooking creator from Udupi | Warm, loud, loyal; 8,000 subscribers. Catchphrase: "Taste first, talk later." His videos go viral at the worst moment. |
| **Damini Kapoor** | Head of Live Events and Partnerships | Arrives later in the season, with a printed run-of-show. |

## 1 · The scene and the scale numbers

**Tuesday, 21:31 IST. A two-bedroom flat in Indiranagar, Bengaluru. Year 1, March.**

The dining table is Chitra's office. Gokul is rehearsing tomorrow's investor deck out loud to nobody. Sharada is on the sofa fixing a bug in the comments form. Pavitra is on a beanbag, reading Postgres docs for fun. Raghunath, on his second day, holds the architecture diagram Sharada drew on Monday. It has four boxes, and three of them are the same VM.

Sixty kilometres up the coast from Mangaluru, in his kitchen in Udupi, Vasanth Hegde copies a file from his new mirrorless camera to his phone. His fish curry is the best thing he has ever filmed: twelve minutes of 4K HEVC, every bubble of the coconut gravy in focus. On his 100 Mbit/s home fibre, he taps **Publish**. Video `1047`. 4.05 GB.

"Biggest upload ever incoming," Sharada says, watching the admin feed. "Vasanth bought a camera."

Raghunath looks up. "Four gigs? And where does it go?"

Sharada opens her mouth, closes it, and opens the nginx config instead.

| Metric | Value |
|---|---|
| Registered users / creators / DAU | 3,800 / 420 / 950 |
| Peak concurrent viewers | 60 |
| Peak RPS | **22** = 16 page and API requests (served by Gunicorn) + 6 MP4 byte-range requests (served by nginx straight from disk) |
| Read/write ratio | 95:5 |
| Uploads | 35 a day × about 700 MB = **24.5 GB a day** of originals |
| Disk | One 500 GB SSD, **474 GB used at 21:30 (94.8%)**, so 26 GB free. Postgres data and WAL live on the same disk. The database is 1.8 GB. |
| Payloads | Home page about 180 KB; API JSON about 3 KB; MP4 renditions at 1080p 5 Mbit/s and 720p 2.5 Mbit/s |
| Bandwidth | 60 viewers × about 3 Mbit/s = **180 Mbit/s** of a 1 Gbit/s NIC |
| Latency (observed; no SLO) | p50 90 ms, p95 350 ms, p99 800 ms |
| Availability target | None. Gokul tells investors "99%". |
| Team | 5. Murali is a part-time contractor, on call from wherever he happens to be. |
| Monthly cost | VM $620 + disk and backups $90 + egress $260 + misc $60 = **$1,030** (illustrative) |

Two numbers matter tonight. First, the web tier is almost idle: 9 synchronous Gunicorn workers at about 90 ms a request can finish about 100 requests a second, and demand is 16, so utilisation is 16 × 0.09 ÷ 9 = **16%**.

Second, the disk. Originals plus about 17.7 GB a day of MP4 renditions come to about 42 GB a day. Every Sunday Sharada copies week-old originals to a backup bucket and deletes them locally; that is the only reason the disk is not already full. The 26 GB free is about **15 hours** of ordinary growth. The 90% disk alert fired last Tuesday. Sharada snoozed it for a week ("object storage next sprint") and put ₹10 in the debt jar.

**The business goal.** At 10:00 tomorrow, Gokul demos Chitra to a seed investor. His slide 7 says "creators upload in 4K and publish instantly". Slide 7 is about to be tested.

**The spike that is coming** is not traffic. Access logs will show 16 to 18 requests per second all evening. The spike is one file: 4.05 GB, arriving at the only machine Chitra owns.

## 2 · The architecture before it breaks

Sharada built Chitra in eight weeks. For 40 short phone clips a day, it is a perfectly good system: one VM, one process manager, one database, and no moving parts to page anyone about.

```mermaid
flowchart LR
  phone["Creator phone<br/>Chitra app"]
  viewer["Viewers<br/>web and app"]
  subgraph vm["chitra-vm-01 · 8 vCPU · 32 GB · 500 GB SSD"]
    nginx["nginx<br/>client_max_body_size 5g"]
    body["/var/lib/nginx/body<br/>spooled request body"]
    guni["Gunicorn<br/>9 sync workers, timeout 3600"]
    view["Django upload view"]
    tmp["/tmp<br/>TemporaryUploadedFile"]
    src["/srv/media/src<br/>saved original"]
    ff["ffmpeg x2<br/>1080p and 720p MP4"]
    media["/srv/media/v<br/>MP4 renditions"]
    pg["Postgres chitra<br/>data and WAL"]
  end
  phone -- "POST /api/upload, 4.05 GB" --> nginx
  nginx --> body
  nginx -- "proxied after the full body" --> guni
  guni --> view
  view --> tmp
  view --> src
  view -- "runs and waits" --> ff
  ff --> media
  view -- "INSERT videos" --> pg
  viewer -- "GET /media MP4, byte ranges" --> nginx
  nginx -- "sendfile" --> media
```

**The upload path, step by step:**

1. The app sends `POST /api/upload` with the whole video as a multipart form body. nginx allows bodies up to 5 GB (`client_max_body_size 5g`; the default is 1 MB, and anything larger gets a 413).
2. nginx buffers the request body before it talks to the backend. Anything bigger than `client_body_buffer_size` (8 or 16 KB by default) goes to a **temporary file** under `client_body_temp_path`, here `/var/lib/nginx/body`. So nginx needs disk equal to the upload size. Copy number one.
3. When the body is complete, nginx proxies it to one Gunicorn sync worker. Django parses the multipart body. Files over 2.5 MB become a `TemporaryUploadedFile` in `/tmp`. Copy number two.
4. The view saves the original to `/srv/media/src/1047.mov`. Copy number three.
5. The view starts two `ffmpeg` processes, one per rendition, each with `-threads 0` ("use every core"), and **waits for both** before replying.
6. `ffmpeg` writes `1080.mp4` and `720.mp4` with `-movflags +faststart` (playable while downloading). The view inserts a `videos` row and returns `201 Created`, `"status": "ready"`.
7. Viewers fetch the MP4s with HTTP byte-range requests, served by nginx from disk without touching Gunicorn.

Here is the heart of the upload view, written in Week 2:

```python
# videos/views.py  (Week 2, "temporary")
@csrf_exempt
def upload(request):
    f = request.FILES["video"]                        # TemporaryUploadedFile in /tmp
    src = f"/srv/media/src/{video_id}.{ext(f.name)}"
    with open(src, "wb") as out:                      # third copy of the bytes
        for chunk in f.chunks():
            out.write(chunk)
    procs = [subprocess.Popen(["ffmpeg", "-y", "-threads", "0", "-i", src,
                               *RUNG_ARGS[r], out_path(video_id, r)])
             for r in ("1080p", "720p")]
    for p in procs:
        p.wait()                                      # inside the request. For minutes.
    Video.objects.create(id=video_id, creator=request.user, status="ready")
    return JsonResponse({"id": video_id, "status": "ready"}, status=201)
```

And the setting that made it "work", plus its twin in nginx (`proxy_read_timeout 3600s` on `/api/upload` only; every other location keeps the 60 s default):

```ini
# gunicorn.conf.py
workers = 9          # (2 x 4) + 1, from when the VM had 4 vCPU. Never updated.
timeout = 3600       # was 30. "So transcodes finish."
```

Gunicorn kills any worker silent for longer than `timeout` (default 30 s). A worker blocked in `p.wait()` is silent, so the first long transcode was killed, and Sharada raised the limit to an hour. The system stopped complaining, which is not the same as being fine. Here is one upload's disk cost, as Raghunath later drew it:

```text
One 4.05 GB upload, before the fix
  phone -> nginx temp file    4.05 GB  /var/lib/nginx/body
        -> Django temp file   4.05 GB  /tmp
        -> saved original     4.05 GB  /srv/media/src
        -> ffmpeg outputs     0.45 GB  (so far)
  ---------------------------------------------
  on disk for ONE attempt    12.60 GB
```

## 3 · The mistake and the war room

### The mistake

In Week 2, Sharada made two founder shortcuts. Both were reasonable at the time.

1. **`ffmpeg` runs synchronously inside the web worker,** so the response can say "ready" and there is no queue, worker or status page to build. At 40 phone clips a day, each transcoding in about 90 seconds, it held one of nine workers for a minute and a half, a few times an hour.
2. **Uploads stream through the app to local disk.** No object storage, no CORS, no presigned URLs, no second system to learn.

Two other facts turned those shortcuts into a trap.

- **The disk alert was snoozed** for a week at 90%, because object storage was "next sprint".
- **The app's upload manager treats ten minutes of silence as "stalled"** and starts a fresh attempt from byte zero, **without closing the first connection**. It was written for flaky mobile networks, where a stalled upload is usually dead. It had never met a server that was alive but busy.

Nobody chose "one upload takes the site down". The system allowed it: no CPU limit per request, no separation between serving pages and encoding video, and no idempotency on uploads, so a retry meant a second full copy.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 21:31:05 | Vasanth starts uploading video `1047`: 4.05 GB, a 12-minute 4K HEVC file from his new camera. |
| 21:37:10 | nginx has the whole body in its temp directory. It proxies the request to Gunicorn worker 4. Django writes the body to `/tmp`, then copies it to `/srv/media/src`. |
| 21:38:20 | The view starts two `ffmpeg` processes and waits. |
| 21:40:00 | Two `ffmpeg -threads 0` processes take about 775% of the VM's 800% CPU. |
| 21:41:30 | Uptime alert on Murali's phone: `chitra.app p99 > 8s (3 checks)`. He is on a bus with 4% battery. Sharada blames the flat's Wi-Fi. |
| 21:44:00 | 504s begin for ordinary pages: nginx logs `upstream timed out (110: Connection timed out) while reading response header from upstream`. |
| 21:47:10 | Vasanth's app has waited ten minutes since the body finished. Its upload manager marks the job "stalled" and **starts attempt 2 from byte zero**. Attempt 1's connection stays open. |
| 21:53:40 | Attempt 2's body is complete in nginx's temp directory. Worker 7 takes it. A second copy chain starts: `/tmp`, then `/srv/media/src`. |
| 21:56:12 | `df` shows 100%. Postgres cannot write WAL: `PANIC: could not write to file "pg_wal/xlogtemp.…": No space left on device`. Every page now returns 500. Attempt 2's copy fails with `ENOSPC`. |
| 21:58:00 | Vasanth posts to his 8,000 followers: "Uploaded my best curry ever and the whole site died 😅". |
| 22:01:00 | Murali joins from the bus as incident commander. War room opens in Slack. |
| 22:04:00 | Both `ffmpeg` PIDs killed; Gunicorn restarted. |
| 22:05:00 | **CEO interruption.** Gokul: "Investor demo is tomorrow 10:00 and Amma just sent me a screenshot of a 500. Is it buffering? Then it's broken." |
| 22:06:00 | Murali: "Good news, the disk alert finally stopped." Pavitra: "Why?" Murali: "It can't write its own log line." |
| 22:09:00 | Orphaned temp bodies and `/tmp` uploads deleted: 17 GB freed. |
| 22:14:00 | Postgres starts; crash recovery replays WAL in 38 s. |
| 22:16:00 | Site serving pages again. Hard down for 20 minutes. |
| 22:43:00 | All green after Phase A. 47 minutes of errors or degraded pages since 21:56. |
| 23:30:00 | Raghunath transcodes `1047` on his own workstation. Vasanth's curry is live. |

**Customer impact:** about 120 online users saw errors for 47 minutes (21:56 to 22:43), with slow pages from 21:41. Three creators' in-flight uploads were lost. No Postgres data was lost.

### The war room

```plaintext
#inc-2025-03-disk                                    Tuesday

[PagerDuty] TRIGGERED  INC-0003  chitra.app p99 > 8s (3 checks)
  source:   uptime-checker (3 of 3 locations)
  service:  chitra-web          urgency: high
  assigned: murali.gowda        21:41:30 IST
  [Acknowledge]  [Resolve]

murali.gowda     22:01  on the bus, 4% battery, power bank from the man next to me.
                        I am IC. sharada, give me `uptime`, `df -h /` and top 5 by CPU.
sharada.pillai   22:01  df: / 500G 500G 0 100%.   load 19.4.   two ffmpeg at 390% and 385%
murali.gowda     22:02  100%. ok. postgres?
sharada.pillai   22:02  PANIC in the journal. No space left on device. it's down.
raghunath.s      22:02  two ffmpegs is one upload with two renditions. which upload
pavitra.joshi    22:03  video 1047, vasanth. 4.05 GB. started 21:31
pavitra.joshi    22:03  wait, why is there a SECOND 4 GB body in nginx temp?
                        same filename hash, different request id, started 21:47
raghunath.s      22:03  the app retried. ten-minute stall timer. it uploaded it again.
murali.gowda     22:03  ok. plan: 1) kill both ffmpeg, restart gunicorn
                        2) free disk, ONLY temp bodies and /tmp uploads, I read every rm
                        3) start postgres 4) then we talk about why
murali.gowda     22:04  sharada go on 1. paste the PIDs before you kill.
sharada.pillai   22:04  ffmpeg 21877 21878. killed. gunicorn restarted.
gokul.sharma     22:05  Investor demo is tomorrow 10:00 and Amma just sent me a
                        screenshot of a 500. Is it buffering? Then it's broken.
gokul.sharma     22:05  [image: amma-500.jpg]
murali.gowda     22:05  gokul, ETA for pages back is 15 min. updates every 5.
murali.gowda     22:06  good news, the disk alert finally stopped
pavitra.joshi    22:06  why
murali.gowda     22:06  it can't write its own log line
raghunath.s      22:06  in broadcast we called that "the transmitter is very quiet tonight"
murali.gowda     22:07  list before delete. 2 nginx bodies + 2 /tmp uploads, 4.1G each?
sharada.pillai   22:08  yes. plus 3 small ones from other creators
murali.gowda     22:08  orphans now, both requests are dead. exact paths, no glob. go.
sharada.pillai   22:09  done. df: 17G avail. 96.6%
murali.gowda     22:10  start postgres. watch the journal.
sharada.pillai   22:14  database system is ready to accept connections. redo took 38 s
murali.gowda     22:16  pages 200. p99 1.1s, coming down. gokul: we're back.
gokul.sharma     22:16  Amma confirms. 🙏 Can Vasanth's video be up for the demo?
raghunath.s      22:17  I'll transcode it on my workstation tonight. It will be up.
                        In broadcast, there is no retry. Tonight we had two.
```

## 4 · Live debugging

**22:01 to 22:40.** Graphs first, opinions later. Sharada types on the VM and pastes into Slack, because Murali is on a bus.

### Step 1 · Is the box overloaded, and by what?

```bash
$ uptime
 22:01:44 up 63 days,  4:12,  2 users,  load average: 19.40, 17.92, 11.06

$ top -b -n1 -o %CPU | head -12
  PID USER     PR  NI  RES  S  %CPU %MEM   TIME+  COMMAND
21877 chitra   20   0 2.1g  R 390.2  6.6  92:41  ffmpeg -y -threads 0 -i /srv/media/src/1047.mov ... 1080.mp4
21878 chitra   20   0 1.8g  R 385.0  5.6  91:07  ffmpeg -y -threads 0 -i /srv/media/src/1047.mov ... 720.mp4
 4419 chitra   20   0 310m  R   4.1  0.9   0:41  gunicorn: worker [chitra.wsgi]
 4421 chitra   20   0 305m  S   2.0  0.9   0:38  gunicorn: worker [chitra.wsgi]
  ...   (7 of 9 Gunicorn workers busy; 2 idle)
```

Two `ffmpeg` processes hold 775% of the VM's 800%. A load average of 19.4 means about 19 tasks queuing for 8 cores. Raghunath reads `TIME+`: 92 CPU-minutes in 24 minutes of wall clock. "Four cores each, flat out, since 21:38. 4K HEVC to H.264 is expensive."

### Step 2 · Is it demand?

Gokul's theory is "Vasanth's followers found us", so Murali checks the request rate.

```bash
$ cut -d: -f2,3 /var/log/nginx/access.log | uniq -c | tail -5
  1012 21:52
   997 21:53
   989 21:54
  1021 21:55
   604 21:56
```

About 1,000 requests a minute is **16 to 17 requests per second**: the same as every evening this week. The error log tells the other half:

```plaintext
2025/03/xx 21:44:03 [error] 1201#1201: *88213 upstream timed out (110: Connection timed out)
  while reading response header from upstream, client: 10.x.x.x, server: chitra.app,
  request: "GET / HTTP/1.1", upstream: "http://unix:/run/gunicorn.sock/", host: "chitra.app"
...
2025/03/xx 21:56:12 [crit] 1201#1201: *90412 pwrite() "/var/lib/nginx/body/0000000044" failed
  (28: No space left on device)
```

The demand never changed. The capacity did.

### Step 3 · Who is holding the workers?

Sharada runs `py-spy` against a busy Gunicorn worker.

```plaintext
$ py-spy dump --pid 4412
Thread 4412 (idle): "MainThread"
    wait (subprocess.py:1222)
    upload (videos/views.py:31)            <- p.wait(), since 21:38:20
```

Worker 4412 (attempt 1) has been parked in `p.wait()` since 21:38:20. The request log shows worker 4418 held by attempt 2 from 21:53:40 until its copy failed with `ENOSPC` at 21:56:12.

Now Little's law. Between 21:53 and 21:56, 2 workers were held, so 7 remained, and on a starved CPU a 90 ms request took about **1.6 s**. Capacity = 7 ÷ 1.6 = **4.4 requests per second** against 16, so the backlog grew by **11.6 a second**: about **700 requests** within nginx's 60-second read timeout, each becoming a 504. Even with one worker held, 8 ÷ 1.6 = 5 per second was far below 16, which is why the 504s began at 21:44, twelve minutes before the disk filled.

### Step 4 · Where did 26 GB go in 25 minutes?

```bash
$ df -h /
Filesystem      Size  Used Avail Use% Mounted on
/dev/sda1       500G  500G     0 100% /

$ du -sh /var/lib/nginx/body /tmp /srv/media/src /srv/media/v/1047 /var/log/chitra
8.1G    /var/lib/nginx/body
8.1G    /tmp
7.9G    /srv/media/src          (today: 1047.mov 4.05G + 1047.mov.part 3.9G)
455M    /srv/media/v/1047
13G     /var/log/chitra         (+0.6G since this morning)
```

Pavitra writes on page 1 of her new notebook: *one upload = three copies + outputs. Retry = everything again.* The extra 0.6 GB of logs is Django `DEBUG` logging, switched on that morning to chase the comments bug.

### Step 5 · Why did the database die?

```plaintext
$ journalctl -u postgresql --since 21:55 | tail -4
Mar xx 21:56:12 chitra-vm-01 postgres[1088]: PANIC:  could not write to file
  "pg_wal/xlogtemp.1088": No space left on device
Mar xx 21:56:12 chitra-vm-01 postgres[901]: LOG:  server process (PID 1088) was
  terminated by signal 6: Aborted
Mar xx 21:56:13 chitra-vm-01 postgres[901]: LOG:  all server processes terminated;
  reinitializing
```

(Realistic log lines; the important part is `No space left on device`.) Postgres must write its WAL before it confirms any change. With the WAL on the full disk it stops rather than risk corruption: the right behaviour, and the reason one creator's upload became every viewer's 500.

### Red herring: "Vasanth's followers DDoSed us"

A reasonable theory: a creator posts, the site dies. But the request rate was 16 to 18 a second all evening (Step 2), and the busiest client IP sent under 2% of requests.

```bash
$ cut -d' ' -f1 /var/log/nginx/access.log.since-2130 | sort | uniq -c | sort -rn | head -2
    412 10.x.x.17          # 1.5% of 27,904 requests
    398 10.x.x.203         # 1.4%
```

**Ruled out.** "His followers would have been welcome," Murali writes. "They didn't come. One file did."

### Red herring: "A slow query"

Sharada's instinct, after a day in the comments code. Murali's snapshot script saves `pg_stat_statements` every five minutes:

```sql
SELECT calls, round(mean_exec_time::numeric, 2) AS mean_ms, left(query, 55) AS query
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 4;

 calls | mean_ms | query
-------+---------+---------------------------------------------------------
 41120 |    1.92 | SELECT "videos_video"."id", "videos_video"."title", ...
 18804 |    0.61 | SELECT "comments_comment"."id", ... WHERE "video_id" =
  9612 |    0.44 | UPDATE "videos_video" SET "views" = ("videos_video"."vi
   120 |    0.88 | INSERT INTO "videos_video" ("id", "creator_id", ...
-- snapshot at 21:50: identical means to 21:00, 20:00 and last Tuesday
```

Every query was under 2 ms, unchanged until the crash. **Ruled out.** Pavitra underlines one line anyway: `UPDATE videos_video SET views = views + 1`. "Isn't `views` an `integer`?" Sharada: "It's fine. We have 3,800 users." (Mini-challenge 3 below. And Chapter 3.)

### The root cause

**Synchronous transcoding plus spooled uploads multiplied every upload's disk footprint by about three, and pinned the CPU so the web tier starved. The app's retry doubled the disk footprint again. The disk filled, the WAL could not be written, and Postgres stopped.**

Attribution of the last 26 GB of free space:

| Consumer | GB |
|---|---|
| Attempt 1: nginx temp 4.05 + Django temp 4.05 + saved original 4.05 + partial `ffmpeg` outputs 0.45 | 12.6 |
| Attempt 2: nginx temp 4.05 + Django temp 4.05 + partial copy of the original 3.9 | 12.0 |
| Other creators' uploads since 21:30 | 0.8 |
| `DEBUG` logs, left on since the morning | 0.6 |
| **Total** | **26.0** |

Check: 12.6 + 12.0 + 0.8 + 0.6 = 26.0 GB, exactly the free space at 21:30. The CPU half is Step 3: 7 ÷ 1.6 = 4.4 requests per second against 16.

Three amplifiers: **one disk for everything** (uploads, logs and the WAL shared 26 GB); **a muted alert**, so 94.8% looked like silence; and **a non-idempotent retry**, so the server could not tell "the same upload again" from a new one.

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 22:04 | Kill both `ffmpeg` PIDs; restart Gunicorn | Vasanth's video is not processed. Three other creators' in-flight uploads are lost. |
| 22:09 | Delete orphaned nginx temp bodies and `/tmp` uploads, by exact path (17 GB freed) | Manual and risky: one wrong `rm` path from deleting originals. |
| 22:14 | Start Postgres; verify crash recovery | Backups have never been test-restored. |
| 22:20 | `client_max_body_size 2g` on `/api/upload`; `DEBUG` logging off | 4K creators are blocked with a 413 until Phase B. |
| 22:25 | `ffmpeg` out of the request: the view saves the original with `status = 'pending'` and returns `202`; a nightly cron transcodes pending videos with `nice -n 19 -threads 2` | "Processing" can take up to a day. |
| 22:30 | Disk alert at 80% wired to the pager, and made unsnoozable | Alert noise on a disk that is permanently near 80%. |

The hotfix cron, committed at 22:31:

```bash
# crontab: nightly, deliberately slow and polite
0 2 * * *  cd /srv/chitra && nice -n 19 ./manage.py transcode_pending --threads 2
```

Raghunath reads it and nods. "That's a bandage. Good bandage. The bytes still pass through the app, the disk is still shared, and a crash in the cron leaves a video `pending` for ever. We fix those properly."

Sharada drops ₹10 into the debt jar. Then another ₹10. "One for the snooze, one for the cron."

### Phase B · The permanent fix

Three weeks of work, planned on Wednesday after the investor demo (which went well; Gokul did not mention how the curry got transcoded).

**Design goals:**

1. Upload bytes never touch the app server's CPU, memory or disk.
2. An interrupted upload resumes; it never restarts from zero.
3. No request does heavy work. Anything over about a second is a job.
4. Transcoding runs on its own machine, so it can starve itself but never the web tier.
5. The database lives on storage that nothing else can fill.
6. Every job is claimed by exactly one worker at a time, and a crashed worker's job comes back.

**1. Direct-to-object-storage multipart uploads with presigned URLs.**

The app asks the API for permission, then sends bytes straight to the bucket `chitra-media`. Multipart upload (the S3 API documents up to 10,000 parts, parts of 5 MiB to 5 GiB except the last, and multipart from about 100 MB) lets each part be sent and retried on its own. With **16 MB parts** (16,000,000 bytes), a 4.05 GB file is 253.1, so **254 parts**. A drop at part 180 resumes at part 181. The app's `client_upload_id` (a UUID made at tap time) makes "create upload" idempotent.

```python
# uploads/views.py  (shape only: check your storage SDK's current API)
PART = 16_000_000

def create_upload(request):
    body = json.loads(request.body)
    up, created = Upload.objects.get_or_create(
        client_upload_id=body["client_upload_id"],          # idempotency key
        defaults={"creator": request.user, "size": body["size_bytes"]})
    if created:
        up.storage_upload_id = start_multipart(up)           # one per upload, ever
        up.save()
    done = stored_part_numbers(up)                           # resume, don't restart
    urls = {n: presign_part(up, n, expires=3600)
            for n in range(1, math.ceil(up.size / PART) + 1) if n not in done}
    return JsonResponse({"video_id": up.video_id, "upload_urls": urls})
```

The open alternative is tus, a resumable upload protocol: the client sends `HEAD` to read `Upload-Offset`, then `PATCH`es from there (a mismatch gets `409 Conflict`). Chitra chose presigned multipart because the bytes then never pass through any Chitra process at all.

> **Wait, why this?** *"Why presigned URLs instead of streaming the upload through our own API? It's one less moving part."* — Pavitra
>
> **Reasoning and trade-offs** (Raghunath):
> - **Where the bytes go.** Through the API, every byte crosses your NIC twice, lands on your disk and holds a worker for the whole upload: tonight, three copies and a dead database. With a presigned URL the API only grants permission, in milliseconds and 2 KB of JSON.
> - **Resumability and capacity.** A drop at 3.9 GB costs one 16 MB part. Object storage absorbs thousands of parallel parts; 9 Gunicorn workers absorb 9.
> - **What it costs.** CORS on the bucket; URL expiry (one hour), so slow clients must ask for fresh URLs; a "complete" call, plus a lifecycle rule for abandoned uploads; and no inline inspection, so validation moves into the transcode job. A leaked URL allows one part to one key for an hour.
> - *When the alternative wins:* tiny files that need inline validation before you accept them, such as a 200 KB avatar that must be cropped, scanned and rejected in the same request. Streaming through the API is simpler there, and the disk and CPU cost is noise.

**2. `POST /uploads/{id}/complete` returns `202 Accepted`.**

The API assembles the parts, then **in one transaction** inserts the video row and a job row, and replies `202 Accepted` with a status URL. The app shows "Processing…"; a push notification fires when the video is ready.

```sql
CREATE TABLE transcode_jobs (
  id          bigserial PRIMARY KEY,
  video_id    bigint UNIQUE NOT NULL REFERENCES videos(id),  -- one job per video
  status      text NOT NULL DEFAULT 'queued',   -- queued | processing | ready | failed
  attempts    int  NOT NULL DEFAULT 0,
  locked_by   text,
  locked_at   timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX transcode_jobs_queued ON transcode_jobs (id) WHERE status = 'queued';
```

The view runs `get_or_create` for both rows inside one `transaction.atomic()` block. The `UNIQUE` on `video_id` is the second line of idempotency: complete twice, still one job.

**3. A separate 16-vCPU `tx-worker` VM.**

`tx-worker` reads originals from `chitra-media/src/` and writes MP4 renditions to `chitra-media/v/`. It can run at 100% CPU all night without slowing a page view. It claims jobs like this:

```sql
-- claim one job; many workers can run this at once without clashing
WITH next AS (
  SELECT id FROM transcode_jobs
   WHERE status = 'queued'
   ORDER BY id
   FOR UPDATE SKIP LOCKED
   LIMIT 1
)
UPDATE transcode_jobs j
   SET status = 'processing', locked_by = %(worker)s,
       locked_at = now(), attempts = attempts + 1
  FROM next
 WHERE j.id = next.id
RETURNING j.id, j.video_id, j.attempts;
```

`SKIP LOCKED` means "lock the first queued row nobody else holds", so two workers get two different jobs. A sweeper runs every five minutes:

```sql
-- a worker that died mid-job: put its job back, up to 3 attempts
UPDATE transcode_jobs
   SET status = CASE WHEN attempts >= 3 THEN 'failed' ELSE 'queued' END,
       locked_by = NULL
 WHERE status = 'processing'
   AND locked_at < now() - interval '2 hours';
```

Raghunath frowns at `interval '2 hours'`. "That's a guess about job length. Today the longest is 21 minutes. Write the guess down where people will see it." Pavitra writes it on page 3 of her notebook. Nobody writes it anywhere else. (Remember this in Chapter 3.)

> **Wait, why this?** *"Why a Postgres table as a queue, and not a real message broker?"* — Murali
>
> **Reasoning and trade-offs** (Sharada and Raghunath):
> - **One fewer system.** With one part-time SRE, a broker is another thing to run, patch, secure and pay for. Postgres is already there and backed up.
> - **Atomicity for free.** The job row commits with the video row; roll back and neither exists. With an external broker you need the transactional outbox pattern for that.
> - **Competing consumers and latency.** `SKIP LOCKED` prevents double-claiming; a 2-second polling delay is invisible on a 20-minute job.
> - **Where it breaks.** Polling loads the primary and a busy job table bloats. Past a few hundred claims a second, or with very long locks, it hurts. No fan-out, no replay, and the sweeper is a home-made dead-letter queue.
> - *When the alternative wins:* when you need fan-out to several consumers, retention and replay, a managed dead-letter queue, or many hundreds of jobs a second. A managed queue arrives in Chapter 2, when one VM of workers becomes six.

**4. `dl.chitra.app` serves progressive MP4 straight from object storage.**

Players, embeds and the download button fetch `https://dl.chitra.app/v/1047/1080.mp4` with byte ranges, straight from the bucket's public read endpoint. It is simple, cheap at today's traffic, and it works. It goes into nobody's runbook, because it has nothing to run.

**5. Managed Postgres on its own storage.**

Its own disk, automated backups and point-in-time restore; disk alerts at 75%, 85% and 95%, none snoozable. `max_connections` stays at the typical default of 100 (it can only change at server start): plenty for 9 web workers and 2 transcode processes. Murali restores a backup into a scratch instance to prove it works. It does, in 11 minutes.

**6. The `views` column.** Pavitra files a ticket: "`videos.views` is a 32-bit `integer`. Change to `bigint`?" It is triaged as "low priority, 3,800 users". She writes the ticket number on page 4.

### The architecture after the fix

```mermaid
flowchart LR
  phone["Creator phone"]
  viewer["Viewers"]
  web["chitra-web<br/>nginx plus Gunicorn<br/>pages and API only"]
  pg["Managed Postgres<br/>videos, uploads,<br/>transcode_jobs"]
  bucket["Object storage<br/>chitra-media<br/>src and v"]
  worker["tx-worker VM<br/>16 vCPU, ffmpeg"]
  dl["dl.chitra.app<br/>progressive MP4"]
  push["Push notifications"]
  phone -- "1. create upload, get part URLs" --> web
  phone -- "2. PUT 254 parts directly" --> bucket
  phone -- "3. complete, 202 Accepted" --> web
  web -- "video row and job row, one transaction" --> pg
  worker -- "claim job, SKIP LOCKED" --> pg
  worker -- "read original, write MP4" --> bucket
  worker -- "ready" --> push
  viewer -- "pages and JSON" --> web
  viewer -- "MP4 byte ranges" --> dl
  dl --> bucket
```

The upload, as a sequence, including the retry that killed the site on Tuesday and is now harmless:

```mermaid
sequenceDiagram
  participant App as Chitra app
  participant API as chitra-web
  participant S3 as Object storage
  participant DB as Postgres
  participant W as tx-worker
  App->>API: POST /uploads with client_upload_id
  API->>S3: create multipart upload
  API-->>App: 254 presigned part URLs
  App->>S3: PUT parts 1 to 180
  Note over App,S3: network drops at part 181
  App->>API: POST /uploads again, same client_upload_id
  API->>S3: list parts already stored
  API-->>App: URLs for parts 181 to 254 only
  App->>S3: PUT parts 181 to 254
  App->>API: POST /uploads/1047/complete
  API->>S3: complete multipart upload
  API->>DB: INSERT video and job in one transaction
  API-->>App: 202 Accepted with status URL
  W->>DB: claim job with SKIP LOCKED
  W->>S3: read original, write 1080p and 720p
  W->>DB: status ready
  W-->>App: push notification, video ready
```

And the job's life, as the sweeper sees it:

```mermaid
stateDiagram-v2
  [*] --> queued: complete called
  queued --> processing: worker claims with SKIP LOCKED
  processing --> ready: both renditions written
  processing --> queued: sweeper, locked over 2 h, attempts under 3
  processing --> failed: sweeper, attempts reached 3
  ready --> [*]
  failed --> [*]
```

**Rehearsal, three weeks later:** three simultaneous 4 GB uploads plus 20 requests per second of synthetic browsing, with the Wi-Fi pulled on one uploader halfway through.

- Web p99 **380 ms**, web CPU **18%**: the web tier did not notice the uploads.
- The interrupted upload resumed at its next missing part and completed.
- A 12-minute 4K source transcodes to 1080p and 720p in **21 minutes** on the 16-vCPU worker; the other two queued behind it and finished at 42 and 63 minutes.
- Monthly cost rises to about **$1,855** (illustrative): web VM $620, `tx-worker` $640, managed Postgres $230, object storage $45, egress $260, misc $60.

Sharada, at the cost line: "Eight hundred more a month." Gokul: "To not die when a creator buys a camera? Cheap."

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why not just buy a 32-vCPU VM and call it done?

*Asked by Pavitra, on Wednesday morning.*

**Reasoning and trade-offs:** A bigger VM buys time, not isolation. `ffmpeg -threads 0` uses every core it can see, so on 32 vCPUs two encodes take about 3,100% of 3,200% and the web tier starves exactly as before, just with faster encodes. Three copies per upload still land on one disk, and you pay four times the vCPU for a box idle 23 hours a day. Separation changes the failure mode, not just the ceiling: with a separate worker, the worst a 4K upload can do is make other uploads wait. Vertical scaling wins when the work genuinely belongs together (a database that needs one big memory, say) and the ceiling is still far away, so one bigger box is simpler than two.

### Q2. Why didn't we do it properly from day one?

*Asked by Gokul, slightly defensively, at the demo debrief.*

**Reasoning and trade-offs:** At 40 uploads a day of 90-second clips, the synchronous path shipped a week earlier, and that week found Chitra its first 400 creators. The "proper" design meant a queue, a worker, a status API, push notifications and an app release. The debt was fine. The unmonitored debt was not: nothing said uploads had grown to 4 GB or the disk was at 94.8%, so the debt came due the night before a demo instead of in a planned sprint. The rule Sharada writes on the debt jar: "A shortcut needs a tripwire." Doing it properly first wins when the failure is irreversible: money, lost user data, security, or anything you cannot simply redo.

### Q3. Why keep the 4K original at all? We only serve 1080p.

*Asked by Raghunath, playing devil's advocate, because it costs money.*

**Reasoning and trade-offs:** You cannot add quality back later. Codecs change (HEVC or AV1 renditions, a 4K rung, a better encoder), and the only good input for a re-encode is the original; re-encoding a 1080p rendition compounds artefacts. Creators also ask for originals when their phone dies. The cost is storage, often more than all renditions combined, but cold storage tiers suit "written once, read rarely". Discarding wins for throwaway or ephemeral content, such as stories that vanish in 24 hours, or when a legal or privacy rule says you must not keep the source.

### Q4. Why `202` and polling? Why not just hold the request open until it's done?

*Asked by Pavitra, who liked that the old app showed "ready" instantly.*

**Reasoning and trade-offs:** A request held open for 21 minutes pins a worker for 21 minutes: Tuesday's outage in one sentence. It also fights every timeout on the way: Gunicorn's 30 s default, nginx's 60 s, carriers and load balancers that drop idle connections, and the app's 10-minute stall timer. Each raise hides the next failure. `202 Accepted`, a status URL and a push notification decouple the client's patience from the server's work. The cost is a status endpoint, a job table and a notification path. Holding the request open wins only for work that reliably finishes in well under a second, where a job queue adds latency and complexity for nothing.

## 7 · The cliffhanger

**Five weeks later. Friday, 20:10.**

Phase B is live, and the web tier has not noticed an upload since. Vasanth sent Raghunath a box of Udupi banana buns. Murali is eating dinner in front of the dashboard he built for the bucket, because new dashboards are the only television he trusts.

```plaintext
dl.chitra.app · object-storage egress · Friday 20:10
  egress           930 Mbit/s   (7-day p95: 140 Mbit/s)
  top object       v/1047/1080.mp4   61% of bytes
  referrer         food page with 4.1M followers
  range requests   1,240/s
```

He puts his plate down. The fish curry is being shared by a food page with 4.1 million followers. Egress is six times its weekly p95 and climbing, every byte straight out of object storage with no cache in front, at 1080p whatever the viewer's phone can handle. Gokul calls. He does not say hello.

"A national breakfast show is featuring Vasanth on Saturday morning. Live. Cooking the curry in their studio. With our logo on the screen."

Murali looks at the egress line. It ticks up to 1.02 Gbit/s.

"Which Saturday?"

"Tomorrow."

**→ Next: [Chapter 2 · The token that ate the cache](#sc-s2-c2)**

## The maths, step by step

**1. Normal web capacity (Little's law).** Busy workers = 16 requests/s × 0.09 s = **1.44**; capacity = 9 ÷ 0.09 = **100 requests/s**; utilisation = 1.44 ÷ 9 = **16%**.

**2. The upload's size and travel time.**

- 4K HEVC at 45 Mbit/s for 12 minutes: 45 × 720 s = 32,400 Mbit.
- 32,400 Mbit ÷ 8 = 4,050 MB = **4.05 GB**.
- On 100 Mbit/s home fibre: 32,400 ÷ 100 = **324 s**, about 5.4 minutes, so "about 6 minutes" with real-world overhead (21:31:05 to 21:37:10 is 6 min 5 s).

**3. Disk footprint per attempt.**

- Attempt 1: 4.05 (nginx temp) + 4.05 (Django temp) + 4.05 (saved original) + 0.45 (partial outputs) = **12.6 GB**.
- Attempt 2: 4.05 + 4.05 + 3.9 (the copy that was interrupted by the full disk) = **12.0 GB**.
- Plus 0.8 GB of other uploads and 0.6 GB of debug logs: 12.6 + 12.0 + 0.8 + 0.6 = **26.0 GB**.
- Free space at 21:30: 500 × (1 − 0.948) = 500 × 0.052 = **26 GB**. It matches.

**4. Degraded capacity.** 7 ÷ 1.6 = **4.375, about 4.4 requests/s**; backlog grows 16 − 4.4 = **11.6/s**; over 60 s, 11.6 × 60 = 696, **about 700** requests become 504s. With one worker held, 8 ÷ 1.6 = 5/s, still under 16.

**5. CPU.** Two `ffmpeg` processes at 390% + 385% = 775% of 800%, leaving 25% (a quarter of one core) for nginx, nine Gunicorn workers and Postgres.

**6. Normal disk growth.**

- Originals: 35 uploads × 0.7 GB = 24.5 GB a day.
- Renditions: (5 + 2.5) Mbit/s × 540 s for an average 9-minute video = 4,050 Mbit = 506 MB; × 35 = **17.7 GB a day**.
- Total about 42.2 GB a day; 26 GB ÷ 42.2 GB × 24 h = **about 14.8 hours** until the disk fills with no 4K upload at all.

**7. Viewer bandwidth.** 60 concurrent viewers × about 3 Mbit/s (a mix of 1080p at 5 and 720p at 2.5) = **180 Mbit/s**, 18% of the 1 Gbit/s NIC.

**8. Monthly egress and cost.** About 40 Mbit/s average = 5 MB/s; × 2,592,000 s in 30 days = 12,960,000 MB, **about 13 TB**. At $0.02 per GB (illustrative): 12,960 × 0.02 = **$259, about $260** (illustrative). Total 620 + 90 + 260 + 60 = **$1,030 a month** (illustrative).

**9. Multipart parts.** 4,050,000,000 bytes ÷ 16,000,000 bytes = 253.1, so **254 parts** (253 full, one partial), well under the 10,000-part limit. A dropped connection costs at most one 16 MB part.

**10. The cliffhanger.** 930 ÷ 140 = **6.6 times** the weekly p95; at 5 Mbit/s that is about 186 simultaneous 1080p streams, all billed as storage egress. Phase B's own bill (illustrative): 620 + 640 + 230 + 45 + 260 + 60 = **$1,855 a month** (illustrative).

## In plain English

Imagine a wedding caterer who cooks every guest's biryani at the reception desk, while the guest waits. With ten guests an hour, nobody notices. Then one guest orders biryani for 200, and the cook starts on it at the desk. The queue backs out of the hall onto the road. The guest, told "taking too long", rejoins the queue and orders the 200 plates again without cancelling the first. Two huge pots now fill the only kitchen, and there is no floor left for the rice sacks every other dish needs.

Chitra's fix is a proper kitchen: guests drop their order, get a token, and are told "your plate will come". Cooking happens in a separate kitchen, and the rice goes straight to the store room, not through the reception hall.

Where the analogy breaks: at a wedding a token feels rude, because you expect food now. In software, `202 Accepted` plus a push notification is exactly that token, and video app users already expect "processing". And unlike rice, the guest can deliver video bytes to the store room directly, without the caterer ever touching them.

## Edge cases and exceptions

- **Presigned URL expiry.** One hour is too short for 4 GB at 5 Mbit/s (108 minutes); the app re-calls `create_upload`, which returns URLs only for the missing parts.
- **Abandoned multipart uploads** cost storage until a lifecycle rule aborts them.
- **The Postgres queue stops scaling** at a few hundred claims a second, or when the table bloats faster than autovacuum keeps up.
- **The sweeper's two-hour lock is a guess.** A job longer than two hours is handed to a second worker while the first still runs. Safe at 21 minutes; it will not stay safe.
- **One `tx-worker` is a single point of failure.** Uploads queue safely but nothing is processed: fine at 35 a day, not during a festival.
- **`dl.chitra.app` has no cache.** Every view is object-storage egress at the full progressive bitrate: cheap at 140 Mbit/s, not at 30 Gbit/s.
- **Validation happens after upload.** The first code to see a corrupt or malicious file is `ffmpeg`. Probe with `ffprobe` and size limits first, and sandbox the worker.
- **`videos.views` is still a 32-bit `integer`.** It overflows at 2,147,483,647: far off at 3,800 users, near for a viral video.

## How to use this in an interview

This is the opening ten minutes of "Design YouTube": show you keep bytes and heavy work out of the request path before you discuss CDNs.

**Things to say:**

1. "Uploads go straight to object storage with presigned, resumable multipart URLs. The API only grants permission and records metadata."
2. "Completing an upload returns `202 Accepted` and creates a job. Transcoding happens on separate workers; the client polls a status endpoint or gets a push."
3. "Each upload and each job is idempotent: a client-generated upload ID and a unique constraint on `video_id`, so retries resume instead of restarting."
4. "I'd size the web tier with Little's law, including what happens when something stretches service time."

| Red flag | Strong answer |
|---|---|
| "The API receives the file and runs `ffmpeg`, then returns the video URL." | "The API hands out presigned part URLs and returns `202` on complete; workers transcode asynchronously." |
| "If the disk fills, we'll add a bigger disk." | "App servers keep no user bytes. Media lives in object storage, the database on its own storage, and every disk has a non-snoozable alert." |
| "If the upload fails, the client retries it." | "The client resumes from the last stored part with the same upload ID, so a retry never creates a second copy or a second job." |

**Bar-raiser follow-up.** *"Your job table uses a two-hour lock timeout. A 4K feature film takes three hours to transcode. What happens, and how would you fix it?"*

**Answer:** After two hours the sweeper re-queues the job, so a second worker starts it while the first still runs: double the work, clashing outputs, and a deterministic crash retried for ever. Stop guessing job length: hold a short lease (say five minutes) renewed by a heartbeat; a missed heartbeat means the job really is dead. Add a fencing epoch so a late, zombie worker cannot commit its output, write outputs to per-attempt paths, cap attempts and send repeated failures to a dead-letter queue. Splitting long videos into chunks also makes every task short.

## Mini-challenges

> **Mini-challenge:** Chitra's disk is 500 GB and 94.8% full. Each 4K upload of 4.05 GB, handled the old way, needs three full copies (nginx temp, Django temp, saved original) plus about 0.45 GB of partial outputs before the encode is far along. Ignoring everything else, how many such upload attempts can be in flight at once before the disk is full? And why did the second attempt on Tuesday never finish its copy?

<details><summary>Answer</summary>

Free space is 500 × (1 − 0.948) = 26 GB. One attempt needs 3 × 4.05 + 0.45 = 12.6 GB. So 26 ÷ 12.6 = 2.06: two attempts fit, with about 0.8 GB to spare (26 − 25.2), and a third cannot even finish spooling.

On Tuesday the spare 0.8 GB did not exist. Other creators' uploads took 0.8 GB and the forgotten `DEBUG` logs took 0.6 GB, 1.4 GB in total. That left 26 − 12.6 − 1.4 = 12.0 GB for attempt 2: enough for the nginx temp file (4.05), the Django temp file (4.05) and 3.9 GB of the saved original, and then `ENOSPC`. The disk was full at 21:56:12, and Postgres could not write WAL.

</details>

> **Mini-challenge:** Gunicorn has 9 sync workers and a page request normally takes 90 ms. During the incident, 2 workers are held by uploads and `ffmpeg` stretches every remaining request to 1.6 s. Demand stays at 16 requests per second. What is the capacity, how fast does the backlog grow, and roughly how many requests are waiting when nginx's 60-second read timeout starts turning them into 504s?

<details><summary>Answer</summary>

Use Little's law. Normal capacity is 9 ÷ 0.09 = 100 requests per second, so 16 of demand is 16% utilisation.

During the incident: 7 workers ÷ 1.6 s = 4.375, about **4.4 requests per second**. Demand is 16, so the backlog grows by 16 − 4.4 = **11.6 requests every second**.

After 60 seconds, 11.6 × 60 = 696, about **700 requests** are queued. Every request that has waited longer than 60 seconds gets a 504 from nginx, so from that point the site mostly serves errors, even though request volume never changed. Even with only one worker held, 8 ÷ 1.6 = 5 per second is far below 16: the trigger was the CPU starvation, not the number of held workers.

</details>

> **Mini-challenge:** Pavitra's ticket says `videos.views` is a 32-bit signed `integer`, whose maximum is 2,147,483,647. Suppose one Chitra video becomes a national hit and averages 300 counted views a second, around the clock. How many days until its counter overflows? What breaks when it does, and what is the one-line schema fix?

<details><summary>Answer</summary>

2,147,483,647 ÷ 300 = 7,158,278.8 seconds. Divide by 86,400 seconds a day: 7,158,278.8 ÷ 86,400 = **about 82.8 days**.

At that point `UPDATE videos SET views = views + 1` fails with an "integer out of range" error. Every view write for that video errors, and if the counter shares a transaction with anything else, that fails too. This is not hypothetical: in December 2014 a music video passed the largest value of YouTube's 32-bit view counter, and YouTube moved to a 64-bit counter.

The fix is `ALTER TABLE videos ALTER COLUMN views TYPE bigint;`. On a big table that rewrites every row under a heavy lock, so do it while the table is small, or with an expand-and-contract migration later.

</details>

## Check your understanding

1. **Name the three places one 4.05 GB upload was written to disk before `ffmpeg` produced any output.**

<details><summary>Answer</summary>

nginx's temporary body file under `client_body_temp_path` (`/var/lib/nginx/body`), because bodies larger than the small `client_body_buffer_size` spill to disk; Django's `TemporaryUploadedFile` in `/tmp`, because large uploads are not held in memory; and the saved original in `/srv/media/src`. That is 12.15 GB before encoding starts, and 12.6 GB once the partial outputs are counted.

</details>

2. **Why did Sharada raise Gunicorn's `timeout` from 30 to 3600 seconds, and what did that hide?**

<details><summary>Answer</summary>

Gunicorn kills and restarts any worker that is silent for longer than `timeout`, which defaults to 30 seconds. A sync worker waiting on `ffmpeg` is silent, so long transcodes were being killed. Raising it to an hour stopped the kills but hid the real problem: a request was doing minutes of heavy work and holding a worker the whole time.

</details>

3. **What happens if the `tx-worker` VM crashes halfway through a job after Phase B?**

<details><summary>Answer</summary>

The job row stays `processing` with an old `locked_at`. Nothing is lost: the original is safe in object storage and no other request is affected. After two hours the sweeper resets the job to `queued` (or `failed` after three attempts), and the worker picks it up again when it is back. The creator waits longer, and the app keeps showing "processing".

</details>

4. **What happens if the app calls `POST /uploads/{id}/complete` twice, for example after a timeout?**

<details><summary>Answer</summary>

Nothing bad. `get_or_create` on the video and the `UNIQUE` constraint on `transcode_jobs.video_id` make the second call a no-op inside the same transaction, so there is still one video and one job. The API returns `202` again with the same status URL. Completing an already-completed multipart upload should be treated as success too.

</details>

5. **For profile pictures (under 1 MB, must be cropped and scanned before acceptance), would you use presigned uploads or stream through the API? Why?**

<details><summary>Answer</summary>

Stream through the API. The files are tiny, so the disk, memory and worker time are negligible, and you need to validate and crop them inline before accepting. A presigned flow would add CORS, an expiry window, a completion call and asynchronous validation for no gain. Presigned uploads win for large media, where the bytes would otherwise dominate the app servers.

</details>

6. **For Chitra at 35 uploads a day, would you choose a Postgres job table or a managed message queue for transcode jobs? Why?**

<details><summary>Answer</summary>

The Postgres table, for now. The job commits atomically with the video row, `SKIP LOCKED` gives safe competing consumers, and there is no new system for a five-person team to run. Move to a managed queue when you need many workers across machines, fan-out, a built-in dead-letter queue, or hundreds of jobs a second, which Chapter 2 reaches.

</details>

7. **Uploads average 700 MB and arrive at 35 a day. How much original video is that per 30-day month, and how long would a fresh 500 GB disk last if nothing were deleted?**

<details><summary>Answer</summary>

35 × 0.7 GB = 24.5 GB a day. Over 30 days, 24.5 × 30 = 735 GB a month of originals. A 500 GB disk would last 500 ÷ 24.5 = about 20 days for originals alone, and only about 12 days once roughly 17.7 GB a day of renditions are added (500 ÷ 42.2 = 11.8).

</details>

8. **A 12-minute video is encoded at 45 Mbit/s. How big is the file, and how long does it take to upload at 100 Mbit/s and at 20 Mbit/s?**

<details><summary>Answer</summary>

45 Mbit/s × 720 s = 32,400 Mbit, and 32,400 ÷ 8 = 4,050 MB, so 4.05 GB. At 100 Mbit/s: 32,400 ÷ 100 = 324 s, about 5.4 minutes. At 20 Mbit/s: 32,400 ÷ 20 = 1,620 s, 27 minutes, which is why uploads must be resumable and must never hold an app worker.

</details>

## Key takeaways

- **Never do heavy work inside a request.** Return `202 Accepted`, create a job, and let separate workers do the work.
- **Bytes go straight to object storage.** Presigned, resumable multipart uploads keep user files off your app servers' CPU, memory and disk.
- **Count the copies.** A naive upload path can write the same file three times; a retry can double that.
- **Make uploads and jobs idempotent.** A client upload ID plus a unique job per video turns retries into resumes.
- **Little's law explains "the site is slow but traffic is flat".** Capacity is workers ÷ service time, and a CPU hog stretches service time for everyone.
- **A shortcut needs a tripwire.** The synchronous transcode was a fine Day-0 shortcut; the snoozed disk alert was what turned it into an outage.
- **Separate the database's storage from everything else.** A full disk should never be able to stop the WAL.

## What next?

- **Next:** [Chapter 2 · The token that ate the cache](#sc-s2-c2): a viral Onam video, a brand-new CDN, and a cache key that quietly made every viewer a cache miss.
- **Deep dive:**
  - [Resumable, chunked uploads straight to blob storage](#sd-case-video/h-deep-dive-1-resumable-chunked-uploads-straight-to-blob-storage): the full upload algorithm, with commit and validation steps.
  - [Big files belong in blob storage, not in your API](#sd-data-pipelines/h-part-a-big-files-belong-in-blob-storage-not-in-your-api): why bytes skip the API, in general.
  - [Little's law, the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week): the capacity maths behind Step 3.
  - [Vertical versus horizontal scaling](#sd-scaling/h-vertical-vs-horizontal-scaling-a-bigger-truck-or-more-trucks): when "just buy a bigger VM" is the right answer.
- **Challenge the team:**
  - Chitra's `dl.chitra.app` serves MP4 straight from object storage with no owner and no cache. Who should own a hostname that has "nothing to run"?
  - If transcoding took 3 hours instead of 21 minutes, which parts of Phase B would still be correct, and which would quietly break?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [Series map](#sc-story)

## Sources

- Amazon S3 multipart upload limits (10,000 parts; 5 MiB to 5 GiB parts; multipart from about 100 MB): https://docs.aws.amazon.com/AmazonS3/latest/userguide/qfacts.html
- tus 1.0.0 resumable upload protocol (`HEAD`, `Upload-Offset`, `PATCH`, `409 Conflict`): https://tus.io/protocols/resumable-upload
- nginx `client_max_body_size`, `client_body_buffer_size` and temporary body files: https://nginx.org/en/docs/http/ngx_http_core_module.html#client_max_body_size
- Gunicorn settings (`timeout` default 30, silent workers killed; `workers`): https://gunicorn.org/reference/settings/
- PostgreSQL connection settings (`max_connections` typically 100, set at server start): https://www.postgresql.org/docs/current/runtime-config-connection.html
- Amazon SQS visibility timeout and dead-letter queues (the managed-queue alternative): https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html
- YouTube's 32-bit view counter and "Gangnam Style" (2014): https://www.pbs.org/newshour/arts/gangnam-style-music-video-exceeds-youtubes-view-limit
