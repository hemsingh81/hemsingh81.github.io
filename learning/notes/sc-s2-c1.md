---
title: Chitra · Ch 1 · Fish curry in 4K
track: The Scale Chronicles
date: 2026-12-15
summary: A creator uploads one 4 GB 4K video to a platform that converts video inside the web request, and three copies of the file plus an app retry fill the only disk, take Postgres down and teach Chitra why big files and heavy work must leave the request.
---

Chitra is a small video start-up that runs everything on one server. This chapter shows how one very large upload can affect the whole site.

## Learning objectives

After reading this page, you'll be able to:

- Explain why heavy work shouldn't run inside a web request.
- Use Little's law to explain a slow site with normal traffic.
- Send large files straight to file storage.
- Use a job table so a separate worker does slow work.
- Decide which early shortcuts need a warning alarm.

## In short

Here's the whole chapter in brief. A **request** is one call from a user's app to the server.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Chitra is a small video start-up for creators, with five people. It runs everything on one VM (virtual machine, a rented server): nginx, a Django app, `ffmpeg` and Postgres. They all share one 500 GB disk.

- Uploads go through the app to the local disk.
- `ffmpeg` (a video converting tool) runs inside the web request, so the reply can say "ready".
- That worked for 40 phone clips a day.

Then a cooking creator uploads a 4.05 GB, 12-minute 4K film:

- nginx saves it to disk, Django copies it, and the app code saves it again.
- Two `ffmpeg` processes use 775% of an 800% CPU.
- The web pages can now serve only 4.4 requests a second, but 16 arrive.
- The mobile app gives up after ten minutes and uploads the whole file again.
- The disk reaches 100%. Postgres cannot write its WAL (write-ahead log, its safety record of changes).
- The site goes down on the night before an investor demo.

The fix:

- The app sends files straight to object storage (a file store run by the cloud).
- The server replies `202 Accepted` with a status.
- A separate worker machine converts the videos, one job at a time, from a job table.

| Scale card | Value |
|---|---|
| Users | 3,800 registered, 950 daily active |
| Peak RPS (requests per second) | 22 (16 page and API, 6 video byte-range) |
| Data size | 1.8 GB database, 474 GB of media on one disk |
| Speed target | none written down; measured p99 800 ms |
| Monthly cost | $1,030 (illustrative) |

> **Related tracks:** [Resumable, chunked uploads straight to blob storage](#sd-case-video/h-deep-dive-1-resumable-chunked-uploads-straight-to-blob-storage) · [Big files belong in blob storage, not in your API](#sd-data-pipelines/h-part-a-big-files-belong-in-blob-storage-not-in-your-api) · [Little's law, the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week)

## Words you need

| Word | Simple meaning |
|---|---|
| Transcode | Convert a video into another format or size |
| Rendition | One converted copy of a video, for example 720p |
| Request handler | The code that answers one request |
| Worker | A process that does one piece of work at a time |
| Object storage | A cloud file store for large files. A "bucket" is one container in it. |
| Presigned URL | A short-lived link that allows one upload to storage |
| Multipart upload | Sending a big file in many small parts |
| WAL | Write-ahead log. Postgres writes changes here first. |
| Queue / job table | A list of work waiting to be done |
| `202 Accepted` | A reply that means "I got it. I will do it later." |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| Latency / p99 | Wait time / 99 out of 100 requests are faster than this |
| Egress | Data sent out of the cloud, which you pay for |
| CDN | Servers near users that keep copies of files |
| Little's law | Busy workers = requests per second × seconds each one takes |

## Meet the cast

These are the people you'll follow in the Chitra season.

| Name | Role | What they are like |
|---|---|---|
| **Gokul Sharma** | CEO and co-founder | Ex-head of marketing at a regional TV company. He checks the site using his mother's phone in Hubballi: "the Amma test". Catchphrase: "Is it buffering? Then it's broken." |
| **Sharada Pillai** | CTO and co-founder | Wrote the Django app (one big application). Every planned shortcut costs ₹10 into the steel "debt jar" on her desk. Catchphrase: "Ship it, then make it boring." |
| **Raghunath Subramanian** | Staff Engineer (very senior engineer), joined yesterday | Fifteen years in a TV broadcaster's control room. He once looked after a transmitter during a cyclone, and often says so. Catchphrase: "In broadcast, there is no retry." |
| **Pavitra Joshi** | Junior Developer | Asks "Why, though?" until nobody can answer quickly. Writes the answers in a notebook. Tonight is page 1. |
| **Murali Gowda** | On-call SRE (keeps the site running), part-time contractor | Looks at graphs before giving opinions. His mug says "It's not DNS. (Once it was DNS.)" Eats Mysore pak during incidents. Catchphrase: "Graphs first, opinions later." |
| **Vasanth Hegde** | Cooking creator from Udupi | Friendly, loud and loyal. Has 8,000 subscribers. Catchphrase: "Taste first, talk later." His videos become very popular at the worst time. |
| **Damini Kapoor** | Head of Live Events and Partnerships | Joins later in the season, with a printed event plan. |

## 1 · The scene and the scale numbers

It's an evening in a small flat in Bengaluru. Note how small the system and its traffic are.

**Tuesday, 21:31 IST. A two-bedroom flat in Indiranagar, Bengaluru. Year 1, March.**

The dining table is Chitra's office.

- Gokul is practising tomorrow's investor slides aloud.
- Sharada is on the sofa fixing a bug in the comments form.
- Pavitra is on a beanbag, reading Postgres documents for fun.
- Raghunath, on his second day, holds the system diagram Sharada drew on Monday. It has four boxes. Three of them are the same VM.

In his kitchen in Udupi, sixty kilometres up the coast from Mangaluru, Vasanth Hegde copies a file from his new camera to his phone. His fish curry is the best thing he has ever filmed.

It is twelve minutes of 4K HEVC (a video format), very sharp. On his 100 Mbit/s home internet, he taps **Publish**. Video `1047`. 4.05 GB.

Sharada is watching the admin screen. "Our biggest upload ever is coming," she says. "Vasanth bought a camera."

Raghunath looks up. "Four gigs? And where does it go?"

Sharada starts to answer, stops, and opens the nginx settings file instead.

| Metric | Value |
|---|---|
| Registered users / creators / DAU (daily active users) | 3,800 / 420 / 950 |
| Peak viewers at the same time | 60 |
| Peak RPS | **22** = 16 page and API requests (handled by Gunicorn, the Python web server) + 6 MP4 byte-range requests (nginx sends these straight from disk) |
| Read/write ratio | 95:5 |
| Uploads | 35 a day × about 700 MB = **24.5 GB a day** of original files |
| Disk | One 500 GB SSD. **474 GB used at 21:30 (94.8%)**, so 26 GB is free. Postgres data and WAL are on the same disk. The database is 1.8 GB. |
| Response sizes | Home page about 180 KB; API JSON about 3 KB; MP4 copies at 1080p 5 Mbit/s and 720p 2.5 Mbit/s |
| Bandwidth | 60 viewers × about 3 Mbit/s = **180 Mbit/s** of a 1 Gbit/s network card (NIC) |
| Latency (measured; no SLO, meaning no agreed target) | p50 90 ms, p95 350 ms, p99 800 ms |
| Uptime target | None. Gokul tells investors "99%". |
| Team | 5. Murali is a part-time contractor. He is on call from wherever he is. |
| Monthly cost | VM $620 + disk and backups $90 + egress $260 + other $60 = **$1,030** (illustrative) |

Two numbers matter tonight.

First, the web server is almost idle:

- It has 9 Gunicorn workers. Each takes one request at a time.
- A request takes about 90 ms.
- So they can finish about 100 requests a second.
- Only 16 a second arrive.
- Busy share = 16 × 0.09 ÷ 9 = **16%**.

Second, the disk:

- Originals plus about 17.7 GB a day of MP4 copies add about 42 GB a day.
- Every Sunday, Sharada copies week-old originals to a backup store and deletes them from the server. That is the only reason the disk is not already full.
- The 26 GB free is about **15 hours** of normal growth.
- The 90% disk alert fired last Tuesday. Sharada muted it for a week ("object storage next sprint"). She put ₹10 in the debt jar.

**The business goal.** At 10:00 tomorrow, Gokul shows Chitra to a seed investor (an early funder). His slide 7 says "creators upload in 4K and publish instantly". Slide 7 is about to be tested.

**The coming spike** is not more visitors. The logs will show 16 to 18 requests a second all evening. The spike is one file: 4.05 GB, arriving at the only machine Chitra has.

## 2 · The architecture before it breaks

Chitra runs on one rented server. See how an upload moves through it.

Sharada built Chitra in eight weeks. For 40 short phone clips a day, it is a very good system. It has one VM, one process manager and one database. There are no extra parts that could wake anyone at night.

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

1. The app sends `POST /api/upload` with the whole video inside the request. nginx accepts up to 5 GB (`client_max_body_size 5g`). The default is 1 MB, and anything bigger gets a 413 error.
2. nginx collects the whole request body before it passes it on. Anything bigger than `client_body_buffer_size` (8 or 16 KB by default) goes to a **temporary file** under `client_body_temp_path`. Here that is `/var/lib/nginx/body`. So nginx needs disk space equal to the upload size. This is copy number one.
3. When the body is complete, nginx passes it to one Gunicorn worker. Django reads it. Files over 2.5 MB become a `TemporaryUploadedFile` in `/tmp`. Copy number two.
4. The app code saves the original to `/srv/media/src/1047.mov`. Copy number three.
5. The code starts two `ffmpeg` processes, one for each size. Each uses `-threads 0` ("use every CPU core"). The code **waits for both** before it replies.
6. `ffmpeg` writes `1080.mp4` and `720.mp4` with `-movflags +faststart` (the video can play while it downloads). The code adds a `videos` row and returns `201 Created`, `"status": "ready"`.
7. Viewers download the MP4s in small pieces (HTTP byte-range requests). nginx sends them from disk, without using Gunicorn.

This is the main part of the upload code, written in Week 2:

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

And this is the setting that made it "work". nginx has a matching one: `proxy_read_timeout 3600s` on `/api/upload` only. All other addresses keep the 60 s default.

```ini
# gunicorn.conf.py
workers = 9          # (2 x 4) + 1, from when the VM had 4 vCPU. Never updated.
timeout = 3600       # was 30. "So transcodes finish."
```

Gunicorn stops any worker that is silent for longer than `timeout` (default 30 s). A worker waiting in `p.wait()` is silent. So the first long video conversion was stopped, and Sharada raised the limit to one hour. The errors stopped, but that does not mean the system was healthy.

Raghunath later drew the disk cost of one upload:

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

A new video arrives and things go wrong. You'll see two shortcuts, a timeline and the war room.

### The mistake

In Week 2, Sharada took two founder shortcuts. Both were sensible at that time.

1. **`ffmpeg` runs inside the web worker, while the user waits.** Then the reply can say "ready", with no queue, worker or status page to build. At 40 phone clips a day, each took about 90 seconds to convert. That used one of nine workers for a minute and a half, a few times an hour.
2. **Uploads go through the app to the local disk.** No object storage, no CORS (browser rules for calling another site), no signed links, no second system to learn.

Two other facts turned those shortcuts into a trap.

- **The disk alert at 90% was muted** for a week, because object storage was planned for "next sprint".
- **The app thinks an upload is "stalled" after ten minutes of silence.** It then starts a new attempt from the beginning, **without closing the first connection**. This was written for weak mobile networks, where a stalled upload is usually dead. It never expected a server that is alive but busy.

Nobody decided that one upload should take the site down. The system allowed it:

- There was no CPU limit for one request.
- Web pages and video converting ran in the same place.
- Uploads were not safe to repeat, so a retry made a second full copy.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 21:31:05 | Vasanth starts uploading video `1047`: 4.05 GB, a 12-minute 4K HEVC file from his new camera. |
| 21:37:10 | nginx has the whole file in its temp folder. It passes the request to Gunicorn worker 4. Django writes it to `/tmp`, then copies it to `/srv/media/src`. |
| 21:38:20 | The code starts two `ffmpeg` processes and waits. |
| 21:40:00 | The two `ffmpeg -threads 0` processes use about 775% of the VM's 800% CPU. |
| 21:41:30 | Alert on Murali's phone: `chitra.app p99 > 8s (3 checks)`. He is on a bus with 4% battery. Sharada blames the flat's Wi-Fi. |
| 21:44:00 | 504 errors (server took too long) start on normal pages. nginx logs `upstream timed out (110: Connection timed out) while reading response header from upstream`. |
| 21:47:10 | Vasanth's app has waited ten minutes since the file arrived. It marks the upload "stalled" and **starts attempt 2 from the beginning**. Attempt 1's connection stays open. |
| 21:53:40 | Attempt 2's file is complete in nginx's temp folder. Worker 7 takes it. A second set of copies starts: `/tmp`, then `/srv/media/src`. |
| 21:56:12 | `df` shows 100%. Postgres cannot write WAL: `PANIC: could not write to file "pg_wal/xlogtemp.…": No space left on device`. Every page now returns 500. Attempt 2's copy fails with `ENOSPC` (no space). |
| 21:58:00 | Vasanth posts to his 8,000 followers: "Uploaded my best curry ever and the whole site died 😅". |
| 22:01:00 | Murali joins from the bus as incident commander (the person in charge). A war room (incident chat) opens in Slack. |
| 22:04:00 | Both `ffmpeg` processes stopped. Gunicorn restarted. |
| 22:05:00 | **The CEO interrupts.** Gokul: "Investor demo is tomorrow 10:00 and Amma just sent me a screenshot of a 500. Is it buffering? Then it's broken." |
| 22:06:00 | Murali: "Good news, the disk alert finally stopped." Pavitra: "Why?" Murali: "It can't write its own log line." |
| 22:09:00 | Leftover temp files and `/tmp` uploads deleted: 17 GB freed. |
| 22:14:00 | Postgres starts. It recovers from the WAL in 38 s. |
| 22:16:00 | The site serves pages again. It was fully down for 20 minutes. |
| 22:43:00 | Everything is healthy after Phase A. There were 47 minutes of errors or slow pages since 21:56. |
| 23:30:00 | Raghunath converts `1047` on his own computer. Vasanth's curry video is live. |

**Effect on users:** about 120 online users saw errors for 47 minutes (21:56 to 22:43). Pages were slow from 21:41. Three creators lost uploads that were in progress. No Postgres data was lost.

### The war room

```plaintext
#inc-2025-03-disk                                    Tuesday

[PagerDuty] TRIGGERED  INC-0003  chitra.app p99 > 8s (3 checks)
  source:   uptime-checker (3 of 3 locations)
  service:  chitra-web          urgency: high
  assigned: murali.gowda        21:41:30 IST
  [Acknowledge]  [Resolve]

murali.gowda     22:01  on the bus, 4% battery, the man next to me gave me a power bank.
                        I am IC (in charge). sharada, send `uptime`, `df -h /` and top 5 by CPU.
sharada.pillai   22:01  df: / 500G 500G 0 100%.   load 19.4.   two ffmpeg at 390% and 385%
murali.gowda     22:02  100%. ok. postgres?
sharada.pillai   22:02  PANIC in the log. No space left on device. it is down.
raghunath.s      22:02  two ffmpegs means one upload with two sizes. which upload
pavitra.joshi    22:03  video 1047, vasanth. 4.05 GB. started 21:31
pavitra.joshi    22:03  wait, why is there a SECOND 4 GB file in nginx temp?
                        same filename hash, different request id, started 21:47
raghunath.s      22:03  the app tried again. ten-minute stall timer. it uploaded it again.
murali.gowda     22:03  ok. plan: 1) stop both ffmpeg, restart gunicorn
                        2) free disk, ONLY temp files and /tmp uploads, I read every rm
                        3) start postgres 4) then we talk about why
murali.gowda     22:04  sharada do step 1. paste the process IDs before you kill.
sharada.pillai   22:04  ffmpeg 21877 21878. killed. gunicorn restarted.
gokul.sharma     22:05  Investor demo is tomorrow 10:00 and Amma just sent me a
                        screenshot of a 500. Is it buffering? Then it's broken.
gokul.sharma     22:05  [image: amma-500.jpg]
murali.gowda     22:05  gokul, pages should be back in 15 min. update every 5.
murali.gowda     22:06  good news, the disk alert finally stopped
pavitra.joshi    22:06  why
murali.gowda     22:06  it can't write its own log line
raghunath.s      22:06  in broadcast we said "the transmitter is very quiet tonight"
murali.gowda     22:07  list files before delete. 2 nginx files + 2 /tmp uploads, 4.1G each?
sharada.pillai   22:08  yes. plus 3 small ones from other creators
murali.gowda     22:08  nobody uses them now, both requests are dead. exact paths, no wildcard. go.
sharada.pillai   22:09  done. df: 17G free. 96.6%
murali.gowda     22:10  start postgres. watch the log.
sharada.pillai   22:14  database system is ready to accept connections. redo took 38 s
murali.gowda     22:16  pages 200. p99 1.1s, going down. gokul: we are back.
gokul.sharma     22:16  Amma confirms. 🙏 Can Vasanth's video be up for the demo?
raghunath.s      22:17  I will convert it on my computer tonight. It will be up.
                        In broadcast, there is no retry. Tonight we had two.
```

## 4 · Live debugging

The team checks one suspect at a time, graphs first. Some ideas turn out to be false.

A **red herring** is a clue that looks right but leads you the wrong way.

**22:01 to 22:40.** Graphs first, opinions later. Murali is on a bus, so Sharada types on the VM and pastes the results into Slack.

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

Two `ffmpeg` processes hold 775% of the VM's 800%. A load average of 19.4 means about 19 tasks are waiting or running on 8 cores. Raghunath reads `TIME+` (CPU time used): 92 CPU-minutes in only 24 minutes of real time.

"Four cores each, at full power, since 21:38. Converting 4K HEVC to H.264 costs a lot of CPU."

### Step 2 · Is it demand?

Gokul thinks "Vasanth's followers found us". So Murali checks how many requests arrive.

```bash
$ cut -d: -f2,3 /var/log/nginx/access.log | uniq -c | tail -5
  1012 21:52
   997 21:53
   989 21:54
  1021 21:55
   604 21:56
```

About 1,000 requests a minute is **16 to 17 requests per second**. That is the same as every evening this week. The error log shows the other half:

```plaintext
2025/03/xx 21:44:03 [error] 1201#1201: *88213 upstream timed out (110: Connection timed out)
  while reading response header from upstream, client: 10.x.x.x, server: chitra.app,
  request: "GET / HTTP/1.1", upstream: "http://unix:/run/gunicorn.sock/", host: "chitra.app"
...
2025/03/xx 21:56:12 [crit] 1201#1201: *90412 pwrite() "/var/lib/nginx/body/0000000044" failed
  (28: No space left on device)
```

The demand did not change. The server's capacity did.

### Step 3 · Who is holding the workers?

Sharada runs `py-spy` (a tool that shows what Python code is doing now) on a busy Gunicorn worker.

```plaintext
$ py-spy dump --pid 4412
Thread 4412 (idle): "MainThread"
    wait (subprocess.py:1222)
    upload (videos/views.py:31)            <- p.wait(), since 21:38:20
```

Worker 4412 (attempt 1) has been waiting in `p.wait()` since 21:38:20. The request log shows that attempt 2 held worker 4418 from 21:53:40 until its copy failed with `ENOSPC` at 21:56:12.

Now use Little's law. Between 21:53 and 21:56:

- 2 workers were held, so 7 were left.
- The CPU was very busy, so a 90 ms request took about **1.6 s**.
- Capacity = 7 ÷ 1.6 = **4.4 requests per second**.
- But 16 a second arrived.
- So the waiting list grew by **11.6 a second**.
- In nginx's 60-second time limit, that is about **700 requests**. Each became a 504.

Even with only one worker held, capacity was 8 ÷ 1.6 = 5 per second, far below 16. That is why the 504s started at 21:44, twelve minutes before the disk was full.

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

Pavitra writes on page 1 of her new notebook: *one upload = three copies + outputs. Retry = everything again.* The extra 0.6 GB of logs is from Django `DEBUG` logging. It was switched on that morning to find the comments bug.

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

(These are realistic log lines. The important part is `No space left on device`.) Postgres must write its WAL before it confirms any change. If the disk with the WAL is full, Postgres stops instead of risking broken data.

That is the correct behaviour. It is also why one creator's upload gave every viewer a 500 error.

### Red herring: "Vasanth's followers DDoSed us"

A red herring is a false clue. A DDoS is an attack that floods a site with requests.

The idea sounds sensible: a creator posts, and the site dies. But the request rate was 16 to 18 a second all evening (Step 2). The busiest visitor address sent less than 2% of requests.

```bash
$ cut -d' ' -f1 /var/log/nginx/access.log.since-2130 | sort | uniq -c | sort -rn | head -2
    412 10.x.x.17          # 1.5% of 27,904 requests
    398 10.x.x.203         # 1.4%
```

**Ruled out.** Murali writes: "His followers would have been welcome. They did not come. One file did."

### Red herring: "A slow query"

Sharada spent the day in the comments code, so she suspects a slow database query. Murali's script saves `pg_stat_statements` (Postgres query statistics) every five minutes:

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

Every query took under 2 ms, with no change until the crash. **Ruled out.** Pavitra still underlines one line: `UPDATE videos_video SET views = views + 1`. "Isn't `views` an `integer`?" Sharada: "It's fine. We have 3,800 users." (See mini-challenge 3 below. And Chapter 3.)

### The root cause

**Video converting inside the request, plus temporary copies of uploads, made each upload use about three times its size on disk. It also used up the CPU, so web pages could not run. The app's retry doubled the disk use again. The disk filled, the WAL could not be written, and Postgres stopped.**

Where the last 26 GB of free space went:

| Consumer | GB |
|---|---|
| Attempt 1: nginx temp 4.05 + Django temp 4.05 + saved original 4.05 + part of the `ffmpeg` outputs 0.45 | 12.6 |
| Attempt 2: nginx temp 4.05 + Django temp 4.05 + part of the copy of the original 3.9 | 12.0 |
| Other creators' uploads since 21:30 | 0.8 |
| `DEBUG` logs, left on since the morning | 0.6 |
| **Total** | **26.0** |

Check: 12.6 + 12.0 + 0.8 + 0.6 = 26.0 GB. That is exactly the free space at 21:30. The CPU part is in Step 3: 7 ÷ 1.6 = 4.4 requests per second against 16.

Three things made it worse:

- **One disk for everything.** Uploads, logs and the WAL shared 26 GB.
- **A muted alert.** So 94.8% full looked like "all quiet".
- **A retry that was not safe to repeat** (not idempotent). The server could not tell "the same upload again" from a new one.

## 5 · The two-phase fix

Phase A gets the site back tonight. Phase B changes how uploads and conversion work.

> [!IMPORTANT]
> Don't do heavy work inside a request. Accept the upload, create a job and let a separate worker do it.

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 22:04 | Stop both `ffmpeg` processes; restart Gunicorn | Vasanth's video is not converted. Three other creators' uploads in progress are lost. |
| 22:09 | Delete leftover nginx temp files and `/tmp` uploads, using exact paths (17 GB freed) | Done by hand and risky. One wrong `rm` path could delete originals. |
| 22:14 | Start Postgres; check that recovery worked | Nobody has ever tested a restore from backup. |
| 22:20 | `client_max_body_size 2g` on `/api/upload`; `DEBUG` logging off | 4K creators get a 413 error until Phase B. |
| 22:25 | `ffmpeg` moved out of the request. The code saves the original with `status = 'pending'` and returns `202`. A nightly cron (scheduled job) converts pending videos with `nice -n 19 -threads 2` (low priority) | "Processing" can take up to a day. |
| 22:30 | Disk alert at 80% sent to the on-call phone, and it cannot be muted | Many alerts, because the disk is always near 80%. |

The quick fix, saved at 22:31:

```bash
# crontab: nightly, deliberately slow and polite
0 2 * * *  cd /srv/chitra && nice -n 19 ./manage.py transcode_pending --threads 2
```

Raghunath reads it and nods. "That's a bandage. A good bandage. The files still go through the app. The disk is still shared. And if the cron job crashes, a video stays `pending` for ever. We fix those properly."

Sharada drops ₹10 into the debt jar. Then another ₹10. "One for the muted alert, one for the cron."

### Phase B · The permanent fix

This is three weeks of work. They plan it on Wednesday, after the investor demo. The demo went well. Gokul did not mention how the curry video was converted.

**Design goals:**

1. Uploaded files never use the app server's CPU, memory or disk.
2. A broken upload continues from where it stopped. It never starts again from zero.
3. No request does heavy work. Anything longer than about a second becomes a job.
4. Video converting runs on its own machine. It can overload itself, but never the web server.
5. The database has its own storage that nothing else can fill.
6. Only one worker takes each job at a time. If a worker crashes, its job returns to the list.

**1. Direct-to-object-storage multipart uploads with presigned URLs.**

The app asks the API for permission. Then it sends the file straight to the bucket `chitra-media`.

- With multipart upload, each part can be sent and retried on its own.
- The S3 API documents up to 10,000 parts, parts of 5 MiB to 5 GiB except the last, and multipart from about 100 MB.
- With **16 MB parts** (16,000,000 bytes), a 4.05 GB file is 253.1 parts, so **254 parts**.
- If the network drops at part 180, the upload continues at part 181.
- The app creates a `client_upload_id` (a unique ID) when the user taps. So "create upload" is safe to repeat.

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

An open standard called tus also does resumable uploads. The client sends `HEAD` to read `Upload-Offset` (how much arrived), then sends the rest with `PATCH`. A wrong offset gets `409 Conflict`. Chitra chose presigned multipart, because then the file never goes through any Chitra process.

> **Wait, why this?** *"Why signed URLs? Why not send the file through our own API? Then there is one less moving part."* — Pavitra
>
> **Reasoning and trade-offs** (Raghunath):
> - **Where the data goes.** Through the API, every byte crosses your network twice, lands on your disk and holds a worker for the whole upload. Tonight that meant three copies and a dead database. With a signed URL, the API only gives permission. That takes milliseconds and 2 KB of JSON.
> - **Resume and capacity.** If the network drops at 3.9 GB, you lose only one 16 MB part. Object storage can take thousands of parts at once. 9 Gunicorn workers can take 9.
> - **What it costs.** You must set up CORS on the bucket. The URL ends after one hour, so slow users must ask for new URLs. You need a "complete" call, and a rule that cleans up unfinished uploads. You cannot check the file while it arrives, so checks move into the conversion job. A leaked URL allows one part to one file for one hour.
> - *When the other option is better:* very small files that must be checked before you accept them. An example is a 200 KB profile photo that must be cropped, scanned and rejected in the same request. Sending it through the API is simpler, and the cost is tiny.

**2. `POST /uploads/{id}/complete` returns `202 Accepted`.**

The API joins the parts together. Then, **in one transaction** (all or nothing), it adds the video row and a job row. It replies `202 Accepted` with a status address. The app shows "Processing…". The user gets a phone notification when the video is ready.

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

The code uses `get_or_create` for both rows inside one `transaction.atomic()` block. The `UNIQUE` rule on `video_id` is the second safety net. Call "complete" twice and there is still one job.

**3. A separate 16-vCPU `tx-worker` VM.**

`tx-worker` reads originals from `chitra-media/src/` and writes MP4 copies to `chitra-media/v/`. It can run at 100% CPU all night and pages stay fast. It takes jobs like this:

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

`SKIP LOCKED` means "take the first waiting row that nobody else holds". So two workers get two different jobs. A cleaner task (the sweeper) runs every five minutes:

```sql
-- a worker that died mid-job: put its job back, up to 3 attempts
UPDATE transcode_jobs
   SET status = CASE WHEN attempts >= 3 THEN 'failed' ELSE 'queued' END,
       locked_by = NULL
 WHERE status = 'processing'
   AND locked_at < now() - interval '2 hours';
```

Raghunath frowns at `interval '2 hours'`. "That is a guess about how long a job takes. Today the longest is 21 minutes. Write the guess where people will see it." Pavitra writes it on page 3 of her notebook. Nobody writes it anywhere else. (Remember this in Chapter 3.)

> **Wait, why this?** *"Why use a Postgres table as a queue? Why not a real message broker (a queue server)?"* — Murali
>
> **Reasoning and trade-offs** (Sharada and Raghunath):
> - **One system less.** There is only one part-time SRE. A broker is one more thing to run, update, secure and pay for. Postgres is already there and backed up.
> - **All or nothing for free.** The job row is saved together with the video row. If one is cancelled, both are. With a separate broker you need an extra pattern for that (the transactional outbox).
> - **Many workers and delay.** `SKIP LOCKED` stops two workers taking the same job. Checking for jobs every 2 seconds does not matter for a 20-minute job.
> - **Where it breaks.** Constant checking puts load on the main database, and a busy job table grows with dead rows. It hurts past a few hundred jobs taken per second, or with very long locks. You cannot send one message to many readers or replay old messages. The sweeper is a home-made "dead-letter queue" (a place for failed jobs).
> - *When the other option is better:* when several services need each message, or when you need to keep and replay messages. Also when you want a ready-made failed-job queue, or when you have many hundreds of jobs a second. A managed queue arrives in Chapter 2, when one worker VM becomes six.

**4. `dl.chitra.app` serves progressive MP4 straight from object storage.**

(Progressive MP4 means one normal video file that plays while it downloads.) Video players, embedded players and the download button load `https://dl.chitra.app/v/1047/1080.mp4` in byte ranges. It comes straight from the bucket's public read address. It is simple, cheap at today's traffic, and it works.

Nobody writes it in any runbook (operations guide), because there is nothing to run.

**5. Managed Postgres on its own storage.**

The database now has its own disk, automatic backups and point-in-time restore (go back to any moment). Disk alerts are at 75%, 85% and 95%, and none can be muted. `max_connections` stays at the usual default of 100 (it can only change at server start).

That is plenty for 9 web workers and 2 conversion processes. Murali restores a backup into a test database to prove it works. It works, in 11 minutes.

**6. The `views` column.** Pavitra creates a ticket: "`videos.views` is a 32-bit `integer`. Change to `bigint`?" The team marks it "low priority, 3,800 users". She writes the ticket number on page 4.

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

This is the upload, step by step. It includes the retry that broke the site on Tuesday. Now the retry does no harm:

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

And this is the life of a job, including what the sweeper does:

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

**Practice test, three weeks later:** three 4 GB uploads at the same time, plus 20 test requests per second of browsing. They turn off the Wi-Fi of one uploader halfway.

- Web p99 **380 ms**, web CPU **18%**. The web server did not feel the uploads.
- The broken upload continued at its next missing part and finished.
- A 12-minute 4K video converts to 1080p and 720p in **21 minutes** on the 16-vCPU worker. The other two waited and finished at 42 and 63 minutes.
- Monthly cost goes up to about **$1,855** (illustrative): web VM $620, `tx-worker` $640, managed Postgres $230, object storage $45, egress $260, other $60.

At the cost line, Sharada says, "Eight hundred more a month." Gokul says, "So we do not die when a creator buys a camera? Cheap."

## 6 · Wait, why this? Rapid-fire questions

Here the team asks about easier options, such as a bigger server.

### Q1. Why not just buy a 32-vCPU VM and call it done?

*Pavitra asked this on Wednesday morning.*

**Reasoning and trade-offs:** A bigger VM gives you more time, but it does not separate the work.

- `ffmpeg -threads 0` uses every core it can see. On 32 vCPUs, two conversions use about 3,100% of 3,200%.
- The web pages get no CPU, the same as before. Only the conversions are faster.
- Three copies per upload still go to one disk.
- You pay for four times the vCPUs, and the box is idle 23 hours a day.

A separate worker changes what can go wrong. The worst a 4K upload can do is make other uploads wait. A bigger machine is the better choice when the work really belongs together and you are still far from the limit. An example is a database that needs a lot of memory. Then one bigger box is simpler than two.

### Q2. Why didn't we do it properly from day one?

*Gokul asked this, a little defensively, after the demo.*

**Reasoning and trade-offs:** At 40 uploads a day of 90-second clips, the simple path was ready a week earlier. In that week Chitra found its first 400 creators. The "proper" design needed a queue, a worker, a status API, phone notifications and an app release.

The shortcut was fine. The unwatched shortcut was not. Nothing warned that uploads had grown to 4 GB or that the disk was at 94.8%.

So the problem came the night before a demo, not in a planned sprint. Sharada writes a rule on the debt jar: "A shortcut needs a tripwire." (A tripwire is an early warning.)

Doing it properly first is better when a failure cannot be undone: money, lost user data, security, or anything you cannot simply do again.

### Q3. Why keep the 4K original at all? We only serve 1080p.

*Raghunath asked this to test the idea, because storage costs money.*

**Reasoning and trade-offs:** You cannot add quality back later.

- Video formats change (HEVC or AV1 copies, a 4K size, a better encoder).
- The only good source for converting again is the original. Converting from a 1080p copy loses more quality each time.
- Creators also ask for originals when their phone dies.

The cost is storage, often more than all the copies together. But cheap "cold" storage suits files that are written once and rarely read. Deleting originals is better for short-life content, such as stories that disappear in 24 hours, or when a legal or privacy rule says you must not keep them.

### Q4. Why `202` and polling? Why not just hold the request open until it's done?

*Pavitra asked this. She liked that the old app showed "ready" at once. (Polling means asking again and again for the status.)*

**Reasoning and trade-offs:** A request held open for 21 minutes keeps a worker busy for 21 minutes. That is Tuesday's outage in one sentence. It also hits every time limit on the way:

- Gunicorn's 30 s default.
- nginx's 60 s.
- Mobile networks and load balancers that close quiet connections.
- The app's 10-minute stall timer.

Each time you raise a limit, you hide the next failure. With `202 Accepted`, a status address and a notification, the app does not have to wait while the server works. The cost is a status address, a job table and a notification path.

Keeping the request open is better only for work that always finishes in well under a second. There, a job queue adds delay and complexity for nothing.

## 7 · The cliffhanger

Weeks later the new design is live. Watch for the next warning sign.

**Five weeks later. Friday, 20:10.**

Phase B is live. The web server has not felt an upload since then. Vasanth sent Raghunath a box of Udupi banana buns. Murali is eating dinner in front of the screen he built to watch the bucket. New dashboards are the only television he trusts.

```plaintext
dl.chitra.app · object-storage egress · Friday 20:10
  egress           930 Mbit/s   (7-day p95: 140 Mbit/s)
  top object       v/1047/1080.mp4   61% of bytes
  referrer         food page with 4.1M followers
  range requests   1,240/s
```

He puts his plate down. A food page with 4.1 million followers is sharing the fish curry video.

- Egress (data sent out) is six times its weekly p95, and rising.
- Every byte comes straight from object storage, with no cache in front.
- Every viewer gets 1080p, even if their phone cannot use it.

Gokul calls. He does not say hello.

"A national breakfast show has Vasanth on Saturday morning. Live. He will cook the curry in their studio. With our logo on the screen."

Murali looks at the egress line. It goes up to 1.02 Gbit/s.

"Which Saturday?"

"Tomorrow."

**→ Next: [Chapter 2 · The token that ate the cache](#sc-s2-c2)**

## The maths, step by step

This section works out disk space, processor use and traffic for the story.

**1. Normal web capacity (Little's law).**

- Busy workers = 16 requests/s × 0.09 s = **1.44**.
- Capacity = 9 ÷ 0.09 = **100 requests/s**.
- Busy share = 1.44 ÷ 9 = **16%**. So the web server was mostly free.

**2. The upload's size and travel time.**

- 4K HEVC at 45 Mbit/s for 12 minutes: 45 × 720 s = 32,400 Mbit.
- 32,400 Mbit ÷ 8 = 4,050 MB = **4.05 GB**.
- On 100 Mbit/s home internet: 32,400 ÷ 100 = **324 s**, about 5.4 minutes.
- With normal extra delays, that is "about 6 minutes" (21:31:05 to 21:37:10 is 6 min 5 s).

**3. Disk use for each attempt.**

- Attempt 1: 4.05 (nginx temp) + 4.05 (Django temp) + 4.05 (saved original) + 0.45 (part of outputs) = **12.6 GB**.
- Attempt 2: 4.05 + 4.05 + 3.9 (the copy that stopped when the disk filled) = **12.0 GB**.
- Add 0.8 GB of other uploads and 0.6 GB of debug logs: 12.6 + 12.0 + 0.8 + 0.6 = **26.0 GB**.
- Free space at 21:30: 500 × (1 − 0.948) = 500 × 0.052 = **26 GB**. It matches.

**4. Capacity during the incident.**

- 7 ÷ 1.6 = **4.375, about 4.4 requests/s**.
- The waiting list grows by 16 − 4.4 = **11.6/s**.
- Over 60 s: 11.6 × 60 = 696. So **about 700** requests become 504s.
- With one worker held: 8 ÷ 1.6 = 5/s, still under 16.

**5. CPU.** Two `ffmpeg` processes at 390% + 385% = 775% of 800%. Only 25% (a quarter of one core) was left for nginx, nine Gunicorn workers and Postgres.

**6. Normal disk growth.**

- Originals: 35 uploads × 0.7 GB = 24.5 GB a day.
- Copies for an average 9-minute video: (5 + 2.5) Mbit/s × 540 s = 4,050 Mbit = 506 MB.
- Times 35 videos = **17.7 GB a day**.
- Total is about 42.2 GB a day.
- 26 GB ÷ 42.2 GB × 24 h = **about 14.8 hours** until the disk fills, even with no 4K upload.

**7. Viewer bandwidth.** 60 viewers at once × about 3 Mbit/s (a mix of 1080p at 5 and 720p at 2.5) = **180 Mbit/s**. That is 18% of the 1 Gbit/s network card.

**8. Monthly egress and cost.**

- About 40 Mbit/s on average = 5 MB/s.
- × 2,592,000 s in 30 days = 12,960,000 MB, **about 13 TB**.
- At $0.02 per GB (illustrative): 12,960 × 0.02 = **$259, about $260** (illustrative).
- Total: 620 + 90 + 260 + 60 = **$1,030 a month** (illustrative).

**9. Multipart parts.** 4,050,000,000 bytes ÷ 16,000,000 bytes = 253.1, so **254 parts** (253 full and one partial). That is far under the 10,000-part limit. A dropped connection loses at most one 16 MB part.

**10. The cliffhanger.**

- 930 ÷ 140 = **6.6 times** the weekly p95.
- At 5 Mbit/s each, that is about 186 people watching 1080p at once, all billed as storage egress.
- Phase B's own bill (illustrative): 620 + 640 + 230 + 45 + 260 + 60 = **$1,855 a month** (illustrative).

## In plain English

The same problem is told as a wedding caterer cooking at the front desk.

Imagine a wedding caterer who cooks each guest's biryani at the front desk, while the guest waits.

- With ten guests an hour, nobody notices.
- Then one guest orders biryani for 200 people. The cook starts on it at the desk.
- The queue goes out of the hall and onto the road.
- The guest is told "this is taking too long". He joins the queue again and orders the 200 plates again, without cancelling the first order.
- Now two huge pots fill the only kitchen. There is no floor space left for the rice bags that every other dish needs.

Chitra's fix is a proper kitchen. Guests give their order, get a token, and are told "your plate will come". Cooking happens in a separate kitchen. The rice goes straight to the store room, not through the front hall.

Where this example does not fit: at a wedding, a token feels rude, because you expect food now. In software, `202 Accepted` plus a notification is exactly that token. Users of video apps already expect "processing". Also, unlike rice, a user can send video data to storage directly, and the caterer never touches it.

## Edge cases and exceptions

These are the cases the new design still has to handle with care.

- **Signed URL time limit.** One hour is too short for 4 GB at 5 Mbit/s (108 minutes). The app calls `create_upload` again. It returns URLs only for the missing parts.
- **Unfinished multipart uploads** cost storage until a cleanup rule deletes them.
- **The Postgres queue stops scaling** at a few hundred jobs taken per second. It also struggles when the table grows with dead rows faster than autovacuum (Postgres's automatic cleaner) can clean.
- **The sweeper's two-hour lock is a guess.** A job longer than two hours is given to a second worker while the first still runs. This is safe at 21 minutes. It will not stay safe.
- **One `tx-worker` is a single point of failure.** If it stops, uploads wait safely but nothing is converted. That is fine at 35 a day, not during a festival.
- **`dl.chitra.app` has no cache.** Every view is paid egress from storage at full quality. It is cheap at 140 Mbit/s, not at 30 Gbit/s.
- **Checks happen after upload.** `ffmpeg` is the first code to see a broken or harmful file. Check it first with `ffprobe` and size limits, and run the worker in an isolated sandbox.
- **`videos.views` is still a 32-bit `integer`.** It overflows at 2,147,483,647. That is far away with 3,800 users, but close for a very popular video.

## How to use this in an interview

Here's how to explain uploads and background jobs in an interview.

This is the first ten minutes of "Design YouTube". Show that you keep big files and heavy work out of the request path, before you talk about CDNs.

**Things to say:**

1. "Uploads go straight to object storage with signed, resumable multipart URLs. The API only gives permission and saves details."
2. "Completing an upload returns `202 Accepted` and creates a job. Separate workers convert the video. The client checks a status address or gets a notification."
3. "Each upload and each job is safe to repeat. The client creates an upload ID, and `video_id` is unique. So a retry continues instead of starting again."
4. "I would size the web servers with Little's law, including what happens when something makes each request slower."

| Red flag | Strong answer |
|---|---|
| "The API receives the file and runs `ffmpeg`, then returns the video URL." | "The API gives signed part URLs and returns `202` on complete. Workers convert in the background." |
| "If the disk fills, we'll add a bigger disk." | "App servers keep no user files. Videos live in object storage, the database has its own storage, and every disk has an alert that cannot be muted." |
| "If the upload fails, the client retries it." | "The client continues from the last saved part with the same upload ID. So a retry never makes a second copy or a second job." |

**Bar-raiser follow-up** (a harder question to test you). *"Your job table uses a two-hour lock time limit. A 4K feature film takes three hours to convert. What happens, and how would you fix it?"*

**Answer:** After two hours the sweeper puts the job back in the queue. A second worker starts it while the first still runs. So you get double work and clashing output files. A job that always crashes is retried for ever.

The fix:

- Stop guessing how long a job takes.
- Give a short lease (say five minutes). The worker renews it with a heartbeat (a regular "I am alive" signal).
- If the heartbeat stops, the job really is dead.
- Add a fencing number (a version number), so an old worker that wakes up late cannot save its result.
- Write each attempt's output to its own folder.
- Limit the number of attempts, and send repeated failures to a dead-letter queue.
- Splitting long videos into pieces also makes every task short.

## Mini-challenges

Try these short problems to practise before you read the answers.

> **Mini-challenge:** Chitra's disk is 500 GB and 94.8% full. With the old method, each 4K upload of 4.05 GB needs three full copies (nginx temp, Django temp, saved original). It also needs about 0.45 GB of part outputs early in the conversion. Ignore everything else. How many such uploads can run at the same time before the disk is full? And why did Tuesday's second attempt never finish its copy?

<details><summary>Answer</summary>

Free space is 500 × (1 − 0.948) = 26 GB.

One attempt needs 3 × 4.05 + 0.45 = 12.6 GB.

26 ÷ 12.6 = 2.06. So two attempts fit, with about 0.8 GB left (26 − 25.2). A third cannot even finish arriving.

On Tuesday that spare 0.8 GB did not exist. Other creators' uploads took 0.8 GB, and the forgotten `DEBUG` logs took 0.6 GB. That is 1.4 GB in total.

So attempt 2 had 26 − 12.6 − 1.4 = 12.0 GB. That was enough for the nginx temp file (4.05), the Django temp file (4.05) and 3.9 GB of the saved original. Then came `ENOSPC`.

The disk was full at 21:56:12, and Postgres could not write WAL.

</details>

> **Mini-challenge:** Gunicorn has 9 workers, and a page request normally takes 90 ms. During the incident, uploads hold 2 workers, and `ffmpeg` makes every other request take 1.6 s. 16 requests still arrive each second. What is the capacity? How fast does the waiting list grow? About how many requests are waiting when nginx's 60-second limit starts turning them into 504s?

<details><summary>Answer</summary>

Use Little's law. Normal capacity is 9 ÷ 0.09 = 100 requests per second. So 16 a second keeps the workers 16% busy.

During the incident, 7 workers ÷ 1.6 s = 4.375, about **4.4 requests per second**. 16 arrive, so the list grows by 16 − 4.4 = **11.6 requests every second**.

After 60 seconds, 11.6 × 60 = 696. So about **700 requests** are waiting. Every request that waits longer than 60 seconds gets a 504 from nginx. From then on the site mostly shows errors, although the number of visitors never changed.

Even with only one worker held, 8 ÷ 1.6 = 5 per second is far below 16. The real cause was the lack of CPU, not the number of held workers.

</details>

> **Mini-challenge:** Pavitra's ticket says `videos.views` is a 32-bit signed `integer`. Its maximum is 2,147,483,647. Suppose one Chitra video becomes a national hit and gets 300 counted views a second, all day and night. After how many days does the counter overflow? What breaks then, and what is the one-line database fix?

<details><summary>Answer</summary>

2,147,483,647 ÷ 300 = 7,158,278.8 seconds.

One day has 86,400 seconds.

7,158,278.8 ÷ 86,400 = **about 82.8 days**.

Then `UPDATE videos SET views = views + 1` fails with an "integer out of range" error. Every view count for that video fails. If the counter is in the same transaction as other work, that work fails too.

This really happens. In December 2014 a music video passed the largest value of YouTube's 32-bit view counter, and YouTube changed to a 64-bit counter.

The fix is `ALTER TABLE videos ALTER COLUMN views TYPE bigint;`. On a big table this rewrites every row and holds a heavy lock. So do it while the table is small, or later in safe steps (add a new column, copy, then switch).

</details>

## Check your understanding

1. **Name the three places where one 4.05 GB upload was written to disk before `ffmpeg` produced any output.**

<details><summary>Answer</summary>

1. nginx's temporary file under `client_body_temp_path` (`/var/lib/nginx/body`), because files bigger than the small `client_body_buffer_size` go to disk.
2. Django's `TemporaryUploadedFile` in `/tmp`, because big uploads are not kept in memory.
3. The saved original in `/srv/media/src`.

That is 12.15 GB before converting starts, and 12.6 GB when you count the part outputs.

</details>

2. **Why did Sharada raise Gunicorn's `timeout` from 30 to 3600 seconds, and what did that hide?**

<details><summary>Answer</summary>

Gunicorn stops and restarts any worker that is silent for longer than `timeout`, which is 30 seconds by default. A worker waiting on `ffmpeg` is silent, so long conversions were being stopped. Raising it to one hour stopped that.

But it hid the real problem: one request did minutes of heavy work and held a worker all that time.

</details>

3. **What happens if the `tx-worker` VM crashes halfway through a job after Phase B?**

<details><summary>Answer</summary>

The job row stays `processing` with an old `locked_at` time. Nothing is lost. The original is safe in object storage, and no other request is affected.

After two hours the sweeper sets the job back to `queued` (or `failed` after three attempts). The worker takes it again when it is back. The creator waits longer, and the app keeps showing "processing".

</details>

4. **What happens if the app calls `POST /uploads/{id}/complete` twice, for example after a timeout?**

<details><summary>Answer</summary>

Nothing bad. `get_or_create` on the video and the `UNIQUE` rule on `transcode_jobs.video_id` mean the second call changes nothing, inside the same transaction. There is still one video and one job. The API returns `202` again with the same status address. Completing an already completed multipart upload should also count as success.

</details>

5. **For profile pictures (under 1 MB, must be cropped and scanned before acceptance), would you use presigned uploads or stream through the API? Why?**

<details><summary>Answer</summary>

Send them through the API. The files are tiny, so disk, memory and worker time do not matter. You must check and crop them before you accept them.

Signed links would add CORS, a time limit, a "complete" call and later checking, for no benefit. Signed uploads are better for large files, which would otherwise overload the app servers.

</details>

6. **For Chitra at 35 uploads a day, would you choose a Postgres job table or a managed message queue for transcode jobs? Why?**

<details><summary>Answer</summary>

The Postgres table, for now. The job is saved together with the video row, and `SKIP LOCKED` lets several workers share the jobs safely. There is no new system for a five-person team to run.

Move to a managed queue when you need many workers on many machines or one message going to many readers. Also move when you need a built-in failed-job queue, or hundreds of jobs a second. Chapter 2 gets there.

</details>

7. **Uploads average 700 MB and arrive at 35 a day. How much original video is that per 30-day month, and how long would a fresh 500 GB disk last if nothing were deleted?**

<details><summary>Answer</summary>

35 × 0.7 GB = 24.5 GB a day.

Over 30 days, 24.5 × 30 = 735 GB a month of originals.

For originals only, a 500 GB disk would last 500 ÷ 24.5 = about 20 days.

With about 17.7 GB a day of converted copies added, it lasts only about 12 days (500 ÷ 42.2 = 11.8).

</details>

8. **A 12-minute video is encoded at 45 Mbit/s. How big is the file, and how long does it take to upload at 100 Mbit/s and at 20 Mbit/s?**

<details><summary>Answer</summary>

45 Mbit/s × 720 s = 32,400 Mbit.

32,400 ÷ 8 = 4,050 MB, so 4.05 GB.

At 100 Mbit/s: 32,400 ÷ 100 = 324 s, about 5.4 minutes.

At 20 Mbit/s: 32,400 ÷ 20 = 1,620 s, which is 27 minutes. That is why uploads must be able to resume and must never hold an app worker.

</details>

## Key takeaways

- **Never do heavy work inside a request.** Return `202 Accepted`, create a job, and let separate workers do it.
- **Send files straight to object storage.** Signed, resumable multipart uploads keep user files off your app servers' CPU, memory and disk.
- **Count the copies.** A simple upload path can write the same file three times. A retry can double that.
- **Make uploads and jobs safe to repeat.** A client upload ID plus one job per video turns retries into "continue".
- **Little's law explains "the site is slow but traffic is the same".** Capacity is workers ÷ time per request. A process that eats the CPU makes every request take longer.
- **A shortcut needs a tripwire.** Converting inside the request was a fine first shortcut. The muted disk alert turned it into an outage.
- **Keep the database's storage separate from everything else.** A full disk should never be able to stop the WAL.

## What next?

- **Next:** [Chapter 2 · The token that ate the cache](#sc-s2-c2). It has a very popular Onam video, a brand-new CDN, and a cache key that made every viewer miss the cache without anyone noticing.
- **Deep dive:**
  - [Resumable, chunked uploads straight to blob storage](#sd-case-video/h-deep-dive-1-resumable-chunked-uploads-straight-to-blob-storage): the full upload method, with commit and check steps.
  - [Big files belong in blob storage, not in your API](#sd-data-pipelines/h-part-a-big-files-belong-in-blob-storage-not-in-your-api): why big files skip the API, in general.
  - [Little's law, the one formula you'll use every week](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week): the capacity maths behind Step 3.
  - [Vertical versus horizontal scaling](#sd-scaling/h-vertical-vs-horizontal-scaling-a-bigger-truck-or-more-trucks): when "just buy a bigger VM" is the right answer.
- **Challenge the team:**
  - Chitra's `dl.chitra.app` serves MP4 straight from object storage, with no owner and no cache. Who should own a web address that has "nothing to run"?
  - If converting took 3 hours instead of 21 minutes, which parts of Phase B would still be correct, and which would break without anyone noticing?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [Series map](#sc-story)

## Sources

- Amazon S3 multipart upload limits (10,000 parts; 5 MiB to 5 GiB parts; multipart from about 100 MB): https://docs.aws.amazon.com/AmazonS3/latest/userguide/qfacts.html
- tus 1.0.0 resumable upload protocol (`HEAD`, `Upload-Offset`, `PATCH`, `409 Conflict`): https://tus.io/protocols/resumable-upload
- nginx `client_max_body_size`, `client_body_buffer_size` and temporary body files: https://nginx.org/en/docs/http/ngx_http_core_module.html#client_max_body_size
- Gunicorn settings (`timeout` default 30, silent workers killed; `workers`): https://gunicorn.org/reference/settings/
- PostgreSQL connection settings (`max_connections` typically 100, set at server start): https://www.postgresql.org/docs/current/runtime-config-connection.html
- Amazon SQS visibility timeout and dead-letter queues (the managed-queue alternative): https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html
- YouTube's 32-bit view counter and "Gangnam Style" (2014): https://www.pbs.org/newshour/arts/gangnam-style-music-video-exceeds-youtubes-view-limit
