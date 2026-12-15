---
title: Chitra · Ch 6 · The path nobody owned
track: The Scale Chronicles
date: 2026-12-15
summary: Chitra runs a blameless post-mortem of its whole season, then a chaos game day that removes one CDN for 5% of viewers and finds a path nobody remembered, before laying out the master blueprint, ten design principles and a 45-minute interview plan.
---

## In short

Three days after the kabaddi final, Chitra's team sits in a hired hall in Coorg and writes a blameless post-mortem: not who broke what, but which parts of the system allowed it. Then they test the plan the only way that counts, in production. On a Sunday evening, a chaos game day makes CDN-A disappear for 5% of viewers. The steering works exactly as designed. But one thing nobody drew on any diagram wakes up: `dl.chitra.app`, a host from the very first chapter that serves MP4 files straight from object storage. An old partner embed falls back to it on any error, 12,400 sessions pour about 31 Gbit/s into a storage account shared with VOD and transcoding, and the account starts throttling paths outside the experiment. The abort conditions fire, and the rule is reverted in a minute. The fix isn't a bigger bucket. It is ownership: an inventory of every path, built from DNS, CDN and storage logs, with an owner and an SLO on each row. Then the master blueprint, the ten principles, and how to use the whole season in a 45-minute interview.

| Scale card | Value |
|---|---|
| Users | 152M registered, 51M DAU |
| Peak (game day) | 3.1M concurrent; about 845,000 edge RPS + 380,000 Chitra-side RPS |
| Data | media archive 9.8 PB; `chitra-media` storage egress 70 Gbit/s at Sunday peak |
| Latency target | video start p95 2.5 s; start success 99.5% |
| Cost | $11M a month (illustrative); the game day itself adds almost nothing |

**You'll learn:**

- how to write a post-mortem as contributing factors in the system, not a culprit;
- how to design a chaos experiment: steady-state hypothesis, blast radius, abort conditions and rollback;
- why forgotten paths are the most dangerous part of any architecture, and how to find them from data rather than memory;
- why shared storage turns one noisy path into everyone's outage;
- the complete Chitra blueprint, from upload to live chat, and the ten principles behind it;
- how to turn a season of incidents into a structured 45-minute system design answer.

> **Related tracks:** [GameDays](#sre-postmortems-chaos/h-gamedays) · [Contributing factors, not a root cause](#sre-postmortems-chaos/h-contributing-factors-not-a-root-cause) · [Global traffic routing](#sd-multi-region/h-global-traffic-routing-getting-users-to-a-healthy-region) · [The interview framework](#sd-interview-framework)

## Previously on Chitra

The Rashtriya Kabaddi League final held at 26.8 million concurrent viewers and 32.2 Tbit/s, but not cleanly. A 9.8-second garbage-collection pause in one chat gateway set off a reconnect storm that dropped 720,000 chat sockets for up to 15 minutes, and a shared auth service turned it into black screens for 4% of viewers for up to 3 minutes. Live start success ended at 99.4%, just under its 99.5% SLO. On the final panel of the night, one line had no owner: `dl.chitra.app`, 1.9 Gbit/s of MP4 straight from object storage during a live match. Gokul promised the league three more seasons, every match live. Damini sent one line to the team: "Post-mortem on Wednesday. Bring the graphs."

## 1 · The scene and the scale numbers

**Wednesday, 10:00. Year 4, April. A hired hall on a coffee estate in Coorg.**

The hall smells of coffee blossom and printer toner. Damini has printed everything: the run-of-show from the final, the incident timeline, and 40 pages of graphs that Murali chose. Nobody has a laptop open. That was Sharada's rule for the morning.

Murali stands at the whiteboard. He has written one sentence at the top: **"We are here to understand what the system allowed, not who did what."**

"Rules," he says. "No names in the causes column. If you find yourself writing a person's name, write the thing that let them do it instead. And nobody apologises today. We've all done the thing."

Raghunath, at the back: "In broadcast, after a fault on air, we had one question. Not 'who', but 'why didn't the backup catch it'."

Pavitra's notebook is at page 211. She has three pages left in it.

### The post-mortem of the final

The team works through the C5 incident as contributing factors. Each one is written as something the system did or failed to do.

| Contributing factor (what the system allowed) | Action item | Owner |
|---|---|---|
| Replay buffers in the heap grew by doubling into humongous arrays during a surge | Off-heap paged rings, bounded and pooled | chat platform |
| The rehearsal ran at 40% load and a steady message rate, never a surge | Rehearse the recorded super-raid surge at 100% before every final | performance team |
| The client's 5 s silence timeout was shorter than a tolerable server pause | 25 s timeout, 10 s pings, random first delay, full jitter, `Retry-After` | mobile platform |
| Chat errors escalated to a full session refresh | Chat errors only reconnect; chat tickets refresh separately | mobile platform |
| Chat handshakes and video token refresh shared one auth pool | Local ticket validation; per-caller bulkheads in `auth-svc` | identity team |
| Live start success missed its SLO (99.4% vs 99.5%) and nobody owned the error budget during the event | Burn-rate alerts on live start, owned by the event commander | SRE |
| A host on the event dashboard had no owner | Find out what `dl.chitra.app` is, and why it was busy | **unassigned** |

The last row stays unassigned. Nobody in the room is sure who should own it, which is the answer to the question.

### Six chapters, six things the system allowed

After lunch, Sharada asks for something unusual: the whole season on one board, every big mistake, with its date and the thing that made it possible.

| Chapter | When | The decision that bit | What the system allowed |
|---|---|---|---|
| C1 | Year 1, March | `ffmpeg` inside the web request; uploads spooled to local disk | No disk alert on the pager; a client that retried whole uploads |
| C2 | Year 1, August | Per-user tokens in the CDN cache key | A dashboard that showed requests served, not hit ratio |
| C3 | Year 2, October | A 20-minute visibility timeout with no heartbeat or DLQ | No alert on received ÷ deleted; a premiere an hour after a deadline |
| C3 | Year 2, October | `views = views + 1` on one row | No lock-wait alert; counters on the item they count |
| C4 | Year 3, September | Comments partitioned by `/videoId` only | Container-level RU averages; no per-partition panel |
| C5 | Year 4, March | In-heap replay rings plus a 5 s client timeout | Shared auth; rehearsals without a surge |

Then Sharada takes the two steel debt jars off the table, one full since Chapter 3 and the second nearly so. ₹10 for every deliberate shortcut, four years of them. She counts it out loud: ₹2,140. "Two hundred and fourteen shortcuts," she says. "Most of them were right. The ones that hurt were the ones we stopped watching." The money goes into the team dinner fund. Pavitra notices the number and checks her notebook: she is about to start page 212.

Then Damini stands up with a single sheet. "The league's new season opens in six weeks. Their board wants evidence that we can lose a CDN in the middle of a match and nobody notices. Not a slide. A drill." She looks at Murali. "Can you do it on a real Sunday?"

"Yes," Murali says. "Small, with abort conditions, at the Sunday peak. If we only test at 3 a.m., we only learn about 3 a.m."

**The game-day Sunday, in numbers:**

| Metric | Value |
|---|---|
| Registered users / DAU | 152M / 51M |
| Sunday 19:00 concurrent viewers | **3.1M** (mostly VOD; about 180,000 on creator live streams) |
| Edge RPS | VOD segments 775,000 (3.1M ÷ 4 s) + manifests and images 70,000 = **845,000** |
| Chitra-side RPS | heartbeats and QoE beacons 103,300 (÷ 30 s) + steering 51,700 (÷ 60 s) + token refresh 5,200 (÷ 600 s) + home, search and reco 180,000 + comments, chat and reactions 40,000 = **about 380,000** |
| Read/write ratio | edge 100% reads; Chitra-side 62:38 |
| Payload sizes | VOD segment about 1.2 MB; progressive MP4 range request 1–4 MB; steering manifest about 1 KB |
| Bandwidth | edge 3.1M × 2.4 Mbit/s = **7.44 Tbit/s**; CDN shares A 32%, B 40%, C 28% |
| Shared storage account `chitra-media` | Sunday-peak egress **70 Gbit/s**, which is 70% of the account's scale target (100 Gbit/s, a scenario figure; check your provider's documented targets) |
| Data | media archive 9.8 PB (renditions 4.1 PB, originals 5.7 PB) |
| Latency and SLOs | start time p95 2.5 s; start success 99.5%; rebuffer under 1%; playback availability 99.95% |
| Game-day cohort | 5% of sessions by session hash = **155,000**, of which **49,600** are on CDN-A and must move |
| Team | 420 |
| Monthly cost (illustrative) | **$11M** (illustrative) |

The business goal: a clean drill report for the league's board, signed by Damini, before the season opener in six weeks.

## 2 · The architecture before it breaks

By April, most of the master blueprint exists. The delivery side is what the game day will test.

```mermaid
flowchart LR
  pl["Players: app, TV, web"] --> steer["steering-svc<br/>Pathways A, B, C"]
  pl --> a["CDN-A"]
  pl --> b["CDN-B"]
  pl --> c["CDN-C"]
  emb["Partner embeds<br/>embed SDK 1.8"] --> a
  emb -.->|"on any player error"| dl["dl.chitra.app<br/>progressive MP4"]
  a --> sh["Shields, two per CDN"]
  b --> sh
  c --> sh
  sh --> st["Object storage chitra-media<br/>shared by every workload"]
  sh --> pkg["live-packager"]
  dl --> st
  tx["transcode-orchestrator<br/>and workers"] --> st
```

**The game-day path, step by step:**

1. A viewer in the cohort (5% of sessions, chosen by a hash of the session id) asks `steering-svc` for its steering manifest. For the cohort, the manifest now lists Pathways B and C only.
2. To make the failure real for sessions already playing, CDN-A's edge rule returns 503 for cohort requests (the session hash is inside the token). Players on CDN-A see errors and switch to the next Pathway in their steering manifest.
3. App, TV and web players all support Content Steering. They move within seconds.
4. Partner embeds are different. News sites embed Chitra videos with the embed SDK, and many still run version 1.8 from Year 2. It predates Content Steering. Its error handler does this:

```javascript
// chitra-embed.js 1.8 (Year 2), simplified
player.on('error', () => {
  if (fellBack) return;
  fellBack = true;
  // "something is better than nothing": play the 720p MP4 directly
  player.src({ type: 'video/mp4', src: `https://dl.chitra.app/v/${videoId}/720.mp4` });
});
```

5. `dl.chitra.app` is a DNS name pointing straight at the object-storage bucket. It was born in Chapter 1's Phase B, when it was the simplest way to serve progressive MP4. It never moved behind a CDN. The MP4 is fetched with HTTP range requests, about 2.5 Mbit/s per viewer, from the same storage account that serves VOD shield misses and transcode outputs.

Nothing about step 5 appears in the service catalogue, because it isn't a service. It is a DNS record, a storage setting and twelve lines of JavaScript in an SDK that a web team shipped two years ago.

## 3 · The mistake and the war room

### The mistake

There is no single mistake here, which is what makes it instructive. There is a path that outlived everyone's memory of it.

In Chapter 1, **Sharada** created `dl.chitra.app` to serve MP4 files straight from object storage. At 3,800 users, that was a smart move: no app server in the byte path, no VM disk, no new system. In Year 2, a web team (role-only) built the embed SDK for partner news sites and added a fallback to `dl.chitra.app` for browsers that couldn't play HLS. "Something is better than nothing" is a reasonable rule for an embed on someone else's page. In Year 3, the storage split that Sharada had planned ("one account per workload, next quarter") kept slipping, so `chitra-media` still served VOD misses, transcode reads and writes, thumbnails and downloads.

Each decision was sound on its own day. Together, they made a path that ran from a partner's web page, around the CDNs, straight into the storage account that every other workload depended on.

The system allowed it. The service catalogue listed services, not hostnames, so a DNS record pointing at a bucket had no owner. The game-day plan was built from the architecture diagram, and the diagram had never shown the embed fallback. The final's dashboard had shown `dl.chitra.app` for the first time, with an empty owner column, and the post-mortem's last action item was still unassigned when the game day began.

### Live incident timeline

| Time | Event |
|---|---|
| 18:30:00 | Pre-brief in the operations room. Murali reads the experiment card aloud: hypothesis, blast radius, abort conditions, rollback. |
| 18:55:00 | Steady state recorded: start success 99.8%, rebuffer 0.5%, storage 503s 0.00%, `chitra-media` egress 70 Gbit/s. |
| 19:00:00 | Murali applies the Pathway rule for the cohort: steering drops A; CDN-A returns 503 for cohort requests. |
| 19:01:00 | HLS players in the cohort move to B and C. Cohort start success 99.6%. **Hypothesis holding.** |
| 19:02:30 | Cohort embed sessions on SDK 1.8 start falling back to `dl.chitra.app`. |
| 19:03:00 | Object-storage 503s (throttling) on `chitra-media` climb to 2%. |
| 19:03:40 | Alert: `chitra-media 503 rate > 1% for 1m`. Not on the game-day watch list. |
| 19:04:00 | VOD shield misses slow down; start p95 **outside** the cohort rises from 2.5 s to 3.4 s. Transcode ready-time p95 up 8 minutes. |
| 19:05:00 | Cause found: `dl.chitra.app` range requests at about 31 Gbit/s from 12,400 embed sessions. |
| 19:06:00 | **Abort condition met:** storage errors on a path outside the cohort. Murali: "Abort." The Pathway rule is reverted. |
| 19:08:00 | Storage 503s back to 0.00%. Start p95 2.5 s. |
| 19:10:00 | **CEO interruption,** planned this time. Gokul arrives with a tray of tea: "Did Amma notice?" |
| 19:15:00 | Pavitra opens the service catalogue entry for `dl.chitra.app`. Owner: "sharada (C1)". |
| 19:40:00 | Game day closed. Hot wash begins. |

**Customer impact:** for about 5 minutes, 2% of storage requests were throttled; about 2,100 video starts failed across the cohort and bystanders; VOD start p95 outside the cohort reached 3.4 s; about 1,900 transcode jobs finished up to 8 minutes late. No live-stream impact.

### The war room

```plaintext
#gameday-cdn-a-5pct (created 18:30)

murali.gowda      18:30  Game day commander: me. Experiment card is pinned. Hypothesis:
                         if CDN-A vanishes for 5% of sessions, steering moves them to
                         B and C within 60s, start success stays above 99%, rebuffer
                         below 1.5%. Abort if: cohort start failures > 3% for 2 min,
                         any SLO burn > 10x, or ANY unrelated alert in the media path.
                         Rollback: one toggle, rehearsed twice on Friday.
damini.kapoor     18:32  League observer is on the call. Run-of-show printed.
murali.gowda      19:00  Rule applied. Cohort 155,000 sessions. 49,600 on CDN-A.
pavitra.joshi     19:01  Cohort start success 99.6%, rebuffer 0.7%. Players moving.
raghunath.s       19:01  Backup transmitter came up. This is the boring part. I love it.

[PagerDuty] TRIGGERED  P2  object-storage
  alert:    chitra-media 503 rate > 1% for 1m        value: 2.0%
  scope:    NOT in game-day watch list
  service:  storage / chitra-media (shared: vod, transcode, thumbnails, dl)
  assigned: murali.gowda

murali.gowda      19:03  Unrelated alert in the media path. That's an abort condition
                         unless someone proves it's unrelated in 120 seconds.
sharada.pillai    19:04  Storage is throttling. Shield misses are slow. VOD starts
                         outside the cohort at 3.4s p95. This is spreading.
pavitra.joshi     19:05  Storage logs by host: dl.chitra.app, 31 Gbit/s of range
                         requests. Referrers are news sites. User agent: chitra-embed/1.8
murali.gowda      19:05  The embeds are falling back around the CDNs, straight into
                         the bucket. Abort criteria met.
murali.gowda      19:06  ABORT. Reverting the Pathway rule now.
murali.gowda      19:08  Storage 503s 0.00%. Start p95 2.5s. Cohort back on A.
gokul.sharma      19:10  Brought tea. Did Amma notice?
murali.gowda      19:10  Amma isn't in the 5%.
gokul.sharma      19:10  Then put her in it next time.
pavitra.joshi     19:15  Service catalogue, dl.chitra.app. Owner: "sharada (C1)".
                         Last change: three years ago.
sharada.pillai    19:15  I'd like to formally transfer ownership to the debt jar.
damini.kapoor     19:16  The league observer asks if this counts as a failed drill.
raghunath.s       19:16  Tell them it's the most successful drill we've ever run. It
                         found the thing that would have bitten us during a final.
```

## 4 · Live debugging

A game day is an incident you schedule. The debugging is the same, only faster, because everyone is already watching the right graphs. Or most of the right graphs.

### Step 1 · The hypothesis, against steady state

```plaintext
game day · cohort (5%) vs control (95%) · 18:55-19:02
                         steady 18:55   cohort 19:01   control 19:01
  start success          99.8%          99.6%          99.8%
  rebuffer ratio         0.5%           0.7%           0.5%
  cohort on CDN-A        49,600         310            -
  steering switch p95    -              41 s           -
  storage 503s           0.00%          0.00%          0.00%
```

At 19:01, the hypothesis was holding: players on CDN-A had moved to B and C in under a minute, start success stayed above 99%, and rebuffering stayed under 1.5%. Except for 310 sessions that hadn't moved. Pavitra flagged them: "Who are the 310?"

### Step 2 · Who is getting throttled?

```plaintext
object storage · account chitra-media · 19:00-19:06 (1-min buckets)
                      19:00    19:02    19:03    19:04    19:05
  egress (Gbit/s)     70       84       101      102      101
  % of scale target   70%      84%      101%     102%     101%
  503 (throttled)     0.00%    0.10%    2.00%    2.10%    1.90%
  503 by caller:      shield-vod 58%   transcode 31%   dl 9%   thumbs 2%
```

The account was over its scale target, and the throttling hit every caller roughly by request count (the embeds' 2 MB range requests were few but large). VOD shields and transcode workers, neither of them part of the experiment, took 89% of the errors.

### Step 3 · Storage access logs by host

```sql
-- storage access logs, 19:02-19:05 (shape only)
SELECT request_host, user_agent_family,
       round(sum(response_bytes) * 8 / 180 / 1e9, 1) AS gbit_s,
       count(DISTINCT client_session) AS sessions
FROM   storage_access_log
WHERE  account = 'chitra-media' AND ts BETWEEN '19:02' AND '19:05'
GROUP  BY 1, 2 ORDER BY gbit_s DESC LIMIT 5;

 request_host            | user_agent_family | gbit_s | sessions
-------------------------+-------------------+--------+---------
 shield-*.cdn (vod)      | cdn-shield        |   41.2 |       -
 tx-*.internal           | tx-worker         |   24.8 |       -
 dl.chitra.app           | chitra-embed/1.8  |   31.0 |  12,400
 dl.chitra.app           | browsers, other   |    2.0 |   2,900
 thumbs.chitra.app       | cdn-shield        |    1.9 |       -
```

`dl.chitra.app` with the embed SDK's user agent: 31 Gbit/s from 12,400 sessions. Normally that host carries about 2 Gbit/s of downloads.

### Step 4 · Following one embed session

The 310 stragglers turned out to be paused tabs. The embeds hadn't straggled; they had left. Pavitra picked one of the 12,400 embed sessions and followed it through the CDN and storage logs:

```plaintext
session 9f2c...e1  (cohort: yes)  page: a national news site  sdk: chitra-embed/1.8
19:00:04  CDN-A  GET /v/9031144/p2/720p/seg_00418.m4s   503 (game-day rule)
19:00:04  sdk    error -> fallback (no Content Steering support in 1.8)
19:00:05  dl     GET /v/9031144/720.mp4  Range: bytes=0-2097151        206
19:00:11  dl     GET /v/9031144/720.mp4  Range: bytes=2097152-4194303  206
...       (every 6-7 s, about 2.5 Mbit/s, straight from object storage)
```

The old SDK never asked `steering-svc` for anything. It saw an error, gave up on HLS, and went around all three CDNs to the bucket. Of the 49,600 cohort sessions on CDN-A, 12,400 were embeds on SDK 1.8: one in four.

### Red herring: CDN-B and CDN-C can't take the extra share

Sharada's first worry was capacity: 49,600 sessions had just landed on B and C at Sunday peak.

```plaintext
19:04 · CDN-B and CDN-C
  CDN-B   share 40% -> 41.1%   edge 5xx 0.02%   hit ratio 97.4%   commit used 23%
  CDN-C   share 28% -> 28.5%   edge 5xx 0.03%   hit ratio 97.1%   commit used 22%
```

A 3.1M Sunday is far below a final's 26.8M; both CDNs were at about a quarter of their commits, with healthy hit ratios. Their shield misses were the victims of the storage throttling, not its cause. **Ruled out.**

### Red herring: the Sunday re-encode backfill

The transcode team had started a backfill at 14:00, re-encoding old videos into pipeline version `p3`. Ready-time p95 had jumped by 8 minutes at 19:04, so the backfill was the obvious suspect for loading the storage account.

```plaintext
transcode-orchestrator · storage traffic
  14:00-18:55   reads + writes   24.1-25.3 Gbit/s   (flat since the backfill began)
  19:00-19:06   reads + writes   24.8 Gbit/s
  task retries after storage 503: 1,940 (all after 19:03)
```

Flat for five hours, and its retries began only after the throttling did. It was a victim with a big footprint. **Ruled out.**

> **Wait, why this?** *"Why break production on purpose? We just watched a drill slow down VOD for people who never signed up for it."* — Pavitra, at the 19:40 hot wash
>
> **Reasoning and trade-offs** (Murali):
> - **Only production has the forgotten paths.** Staging had no partner news sites, no SDK 1.8 in the wild, and a storage account with 2% of production's load. This failure could not have happened there.
> - **The pain was bounded by design.** Five per cent of sessions, abort conditions that included "any unrelated alert in the media path", and a rollback rehearsed twice. It cost about 2,100 failed starts over five minutes, 14% of one hour's error budget. A real CDN-A outage during the league's season opener would have sent every embed on the internet to that bucket at once.
> - **Latency and consistency.** Nothing about the experiment touched data. It moved traffic, which is reversible within a steering TTL.
> - **Operational cost.** A game day needs a commander, a written card, an observer, people on call and a quiet change calendar. It is a day of senior time, and it is cheaper than the incident it prevents.
> - **When the alternative wins:** a staging test wins when you can't bound the impact, such as anything that touches stored data, money or irreversible state (a database failover with possible data loss, a schema change), or when the abort lever itself is untested. Rehearse there first, then come to production small.

### The root cause

A fallback path that nobody owned sent cohort traffic around the CDNs, straight into a storage account shared by every media workload, pushing it past its scale target. The steering worked; the system around it had a door that wasn't on the plan.

**Attribution of `chitra-media` egress at 19:05** (scale target 100 Gbit/s, a scenario figure):

| Source | Gbit/s | Note |
|---|---|---|
| VOD shield misses | 41 | Normal Sunday peak |
| Transcode reads and writes (including the `p3` backfill) | 25 | Normal for the afternoon |
| `dl.chitra.app`, normal downloads and embeds | 2 | Normal |
| Thumbnails and other | 2 | Normal |
| **Subtotal before the game day** | **70** | 70% of the target |
| `dl.chitra.app`, cohort embed fallback: 12,400 × about 2.5 Mbit/s | 31 | The forgotten path |
| **Total** | **101** | **101%**: throttling |

Contributing factors, in the post-mortem's own style: a host with no owner; a fallback that bypassed the CDNs; storage shared across workloads; a game-day plan built from a diagram rather than from traffic. No single one would have caused an incident. Together they did.

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 19:06 | Abort: revert the Pathway rule with one toggle | The experiment is incomplete; embeds' behaviour under a real CDN loss is now known but unfixed |
| 19:30 | `dl.chitra.app` re-pointed at CDN-B, with the storage bucket as origin, path-only cache key, 1-day TTL | One CDN only; no token check, so hotlinkers can ride the cache |
| 20:30 | Alert on `chitra-media` 503 > 0.5% for 1 min pages the playback on-call, not just storage | More pages until the split is done |
| Monday 10:00 | Partners told SDK 1.8 is deprecated; SDK 3.0 published | Partners update at their own pace; some never will |
| Monday 12:00 | `dl.chitra.app` added to the service catalogue, owner: playback team, SLO: 99.9% | Ownership on paper before ownership in practice |

```yaml
# CDN-B route added Sunday 19:30 (shape only)
route: dl-progressive
hostnames: [dl.chitra.app]
origin: object-storage/chitra-media     # same bucket, now behind a cache
cache_key: path_only                    # range requests served from cached chunks
ttl: 1d
query_string: ignore
```

### Phase B · The permanent fix

**Design goals:**

1. Every path that serves bytes is known, owned and measured, and new ones can't appear silently.
2. No client path bypasses the CDNs to reach storage.
3. One workload's load on storage can never throttle another's.
4. Fallbacks go sideways (to another Pathway), never down (to the origin or storage).
5. The game day becomes a calendar, not an event.

**1. `dl.chitra.app` behind all three CDNs.** The host joins the steering plan like any other delivery path. Access uses path-scoped signed cookies, the same approach Chapter 2 used for HLS: CloudFront's documentation recommends signed cookies when you want to give access to many files under one path without changing URLs. The cache key is the path only; range requests are served from cached chunks.

**2. Storage per workload.** One account for VOD renditions (`chitra-media-vod`), one for live (`chitra-media-live`), one for downloads (`chitra-downloads`), and transcode scratch on its own. Object stores throttle at some unit (per account, per partition or per prefix, depending on the provider; check your provider's documented scalability targets), so separate accounts give separate budgets and separate alerts.

**3. Embed SDK 3.0 falls back sideways.** It supports Content Steering, and its error handler moves to the next Pathway. It never constructs a storage URL.

```javascript
// chitra-embed.js 3.0 (shape only)
player.on('error', async (err) => {
  const next = steering.nextPathway(err);          // B or C, from the steering manifest
  if (next) return player.switchPathway(next);
  showSlate('This video is taking a break. Back soon.');  // never a raw origin or bucket URL
});
```

**4. A path inventory built from data, not memory.** A nightly job joins three sources: every DNS record under `chitra.app`, every route in all three CDN configurations, and every distinct host seen in storage access logs. Each row needs an owner and an SLO, or the job fails the build.

```sql
CREATE TABLE path_inventory (
  host            text,
  path_prefix     text,
  served_by       text,          -- 'cdn-a,cdn-b,cdn-c' | 'storage-direct' | 'app'
  backend         text,          -- e.g. 'chitra-media-vod'
  owner_team      text NOT NULL,
  slo             text NOT NULL, -- e.g. 'availability 99.9%, p95 TTFB 300 ms'
  in_gameday_plan boolean NOT NULL DEFAULT false,
  first_seen      date,
  last_seen       date,
  PRIMARY KEY (host, path_prefix)
);
```

```python
# path-inventory nightly check (shape only)
seen = dns_records("chitra.app") | cdn_routes(["cdn-a", "cdn-b", "cdn-c"]) | storage_hosts(days=7)
known = {(r.host, r.path_prefix) for r in inventory.rows()}
unknown = seen - known
direct = [r for r in inventory.rows() if r.served_by == "storage-direct"]
if unknown or direct:
    fail_build(f"paths without owners: {sorted(unknown)}; storage-direct paths: {direct}")
```

The first run found 1,211 rows. Fourteen had no owner. Three, including `dl.chitra.app`, served bytes straight from storage.

**5. Game days on a calendar.** This experiment joins the quarterly calendar, run again in two weeks at 25%.

```yaml
# experiment card: cdn-a-loss (shape only)
hypothesis: >
  If CDN-A is unavailable for the cohort, steering moves sessions to B and C
  within 60 s; start success stays above 99%, rebuffer below 1.5%, and no
  path outside the cohort changes by more than its normal noise.
blast_radius: { cohort: session_hash, percent: 25, max_sessions: 800000 }
abort_if:
  - cohort_start_failure_rate > 3% for 2m
  - any_slo_burn_rate > 10x
  - any_alert in [media-path, storage, auth, steering] not tagged gameday
rollback: { toggle: steering.rule.cdn-a-loss, rehearsed: true, max_seconds: 60 }
observers: [league, trust-and-safety]
owner: sre
```

> **Wait, why this?** *"Why 5% the first time, and only 25% now? If we believe the design, run it at 50% and learn more."* — Murali, asked by Gokul to defend the numbers
>
> **Reasoning and trade-offs** (Murali, answering his own question for the room):
> - **The lesson doesn't scale with the cohort.** At 5%, the forgotten path pushed storage from 70% to 101% of its target. At 50%, the same path would have sent about 310 Gbit/s at a 100 Gbit/s account and taken down VOD for everyone, not 2%. You learn the same thing with a tenth of the pain.
> - **Blast radius grows only after a clean run.** 5%, then 25% once the fix is in, then a full CDN at a quiet hour, then a full CDN at peak. Each step earns the next.
> - **Latency of learning.** Small cohorts give noisier metrics, so each step needs enough sessions for a clear signal: 155,000 sessions gave stable percentiles within a minute.
> - **Operational cost.** More steps mean more game days. That is the price of never having a drill become the outage.
> - **When the alternative wins:** a big cohort wins when the system has already passed smaller runs and the thing you're testing only shows at scale: capacity headroom on the remaining CDNs, or shield behaviour when a whole CDN's misses arrive at once. Then you go big on purpose, at a time you choose.

### The architecture after the fix

This is the master blueprint: Chitra after four years, six chapters and 214 shortcuts. It is split into three views so each diagram stays readable.

**View 1 · Edge and delivery.** How bytes reach viewers, and where tokens are checked.

```mermaid
flowchart LR
  pl["Players and SDK 3.0 embeds"] --> steer["steering-svc<br/>Pathways A, B, C, 60 s TTL"]
  pl --> tok["token-svc<br/>video tokens, own pool"]
  pl --> cdn["CDN-A, CDN-B, CDN-C<br/>edge token or signed cookie"]
  cdn --> shv["VOD shields"]
  cdn --> shl["Live shields"]
  cdn --> shd["Download shields"]
  shv --> vod["chitra-media-vod"]
  shl --> pkg["live-packager<br/>LL-HLS and HLS from CMAF"]
  shd --> dls["chitra-downloads"]
  ing["live-ingest<br/>dual SRT, two regions"] --> pkg
  pl --> lb["Chat LB<br/>admission, Retry-After"]
  lb --> cgw["chat-gw<br/>ZGC, off-heap rings"]
  pl --> gw["API gateway<br/>per-client limits"]
```

Cache rules: segments and parts immutable for a year; VOD media playlists 1 day; masters 5 minutes; live playlists 1 second, with `_HLS_msn` and `_HLS_part` in the key; tokens stripped from every key.

**View 2 · Services and data.** Who owns what.

```mermaid
flowchart LR
  gw["API gateway"] --> up["upload-svc<br/>presigned multipart"]
  gw --> pb["playback-svc<br/>manifests, shed levels L0 to L3"]
  gw --> cm["comments-svc<br/>adaptive shards"]
  gw --> rc["reco-candidates<br/>and reco-ranker"]
  gw --> vs["view-svc<br/>aggregated counters"]
  up --> orch["transcode-orchestrator<br/>chunk DAG, leases, epochs"]
  orch --> q["Task queue<br/>DLQ after 5 attempts"]
  pb --> cat["catalog-v2<br/>Postgres, 64 shards, PgBouncer"]
  cm --> cos["Azure Cosmos DB<br/>comments_v2, hierarchical key"]
  rc --> fs["Redis feature store"]
  vs --> ctr["Redis counters<br/>flushed to video_stats"]
  cgw["chat-gw and chat-ingest<br/>sampler, moderation"] --> bus["chat-bus<br/>Redis sharded Pub/Sub"]
```

**View 3 · Events, observability and regions.** How the system talks to itself, how it knows it is healthy, and where it lives.

```mermaid
flowchart LR
  cat["catalog-v2 outbox"] --> k["Kafka<br/>view-events, engagement-events,<br/>watch-history"]
  cos["comments_v2 change feed"] --> k
  k --> fp["feature-pipeline"]
  k --> mod["Moderation and notifications"]
  k --> an["Analytics"]
  slo["SLOs and burn-rate alerts"] --> oncall["On-call and event commander"]
  inv["Path inventory<br/>owner and SLO per row"] --> gd["Game-day calendar"]
  gd --> oncall
  subgraph regions["Regions"]
    s1["south-1<br/>active: playback, ingest, chat"]
    w1["west-1<br/>active: playback, ingest, chat"]
    sg["sg-1<br/>catalog replica, DR target"]
  end
  oncall --> regions
```

`south-1` and `west-1` run active-active for playback, ingest and chat, with DNS plus steering moving traffic; `sg-1` holds a catalog read replica and is the disaster-recovery target. Live ingest is dual-path end to end: two SRT feeds, two packagers, redundant playlists. The SLO panel tracks start success, rebuffer ratio, hit ratio per CDN, transcode ready p95, comment post success, chat connected, GC pause p99 and `Pause Full` count per pod, received ÷ deleted per queue, per-partition RU, and storage egress per account.

**Results (game day 2, two weeks later, 25% blast radius):** 775,000 sessions in the cohort, 248,000 moved off CDN-A. Start success 99.7%; rebuffer 0.6%; `dl.chitra.app` CDN hit ratio 96.4%; storage egress for downloads 4 Gbit/s; zero alerts outside the experiment. The league's board got its drill report.

### The ten design principles

Pavitra copied these onto pages 212 and 213 of her notebook, each with the chapter that paid for it.

| # | Principle | Paid for in |
|---|---|---|
| 1 | Never do heavy work inside a request; return 202 and a status. | C1, the 4K upload |
| 2 | Bytes go straight to and from object storage and the edge, never through app servers. | C1, the full disk |
| 3 | The cache key contains exactly what changes the response, and nothing else. | C2, the token; C5, `_HLS_msn` |
| 4 | Every job is safe to run twice: leases, fencing epochs and idempotent outputs. | C3, three copies of every film |
| 5 | Every retry has a cap, jitter and a place to go when it gives up. | C3, the poison film; C5, the storm |
| 6 | Counters aggregate; hot rows are designed out, not tuned. | C3, the premiere |
| 7 | Choose partition keys for the hottest entity, then shard only what is hot. | C4, the super raid clip |
| 8 | Connections are state: tolerate pauses longer than your timeouts, and control reconnects from the server. | C5, the 9.8-second pause |
| 9 | Degrade on purpose: ladder levels, chat sampling, slow mode, each with a trigger and an owner. | C4 and C5 |
| 10 | Every path has an owner, an SLO and a place in the game-day plan. | C6, `dl.chitra.app` |

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why blameless? Somebody did write that fallback.

*Asked by Gokul, who has run marketing teams where "who" was always the first question.*

**Reasoning and trade-offs:** Because blame makes systems less safe. People hide what they are blamed for, so the next near-miss goes unreported, and the organisation learns less each time. The web team that wrote the SDK 1.8 fallback made a reasonable choice for its day; punishing that would teach everyone to stop writing fallbacks, or stop mentioning them. Blameless doesn't mean nobody is accountable. It means accountability attaches to fixing the system: action items have named owners and dates. The person whose click or code triggered an incident is the best witness to what the system made easy, and they only testify fully if they feel safe. The costs: blameless reviews take longer to write, can feel unsatisfying to executives who want a name, and need a facilitator who stops the room drifting back to "who". **When the alternative wins:** blame wins nothing in operational post-mortems. Individual accountability belongs in a different process: deliberate misconduct, such as ignoring a written safety rule on purpose or acting in bad faith, is a matter for management, not for the incident review.

### Q2. Why split storage per workload? One big account is simpler to manage.

*Asked by Sharada, who has to approve four new accounts and their access policies.*

**Reasoning and trade-offs:** Object stores throttle at some unit: per account, per partition or per prefix, depending on the provider. Whatever that unit is, everything inside it shares one budget. In one shared account, a noisy path (here, embed fallbacks) consumed headroom that VOD shields and transcode workers needed, and the throttling hit all of them roughly by volume. Separate accounts give each workload its own throughput budget, its own alert and its own owner, so one workload's surge stays its own problem. They also make costs legible: the downloads bill is visible on its own. The costs are real: more accounts to secure, more access policies, more cross-account copies when a workload needs another's data (transcode outputs must land in the VOD account), and more places for a misconfiguration to hide. **When the alternative wins:** one account wins when total load is small, comfortably far from any scale target, and one team owns every workload. Chitra in Chapter 1 was right to have a single bucket.

### Q3. Why run game days at the Sunday peak? A quiet Tuesday at 3 a.m. would hurt nobody.

*Asked by Damini, who has to explain the timing to the league's board.*

**Reasoning and trade-offs:** The failure you want to find only exists in the real traffic shape. At 3 a.m. on a Tuesday, `chitra-media` runs at perhaps 20% of its target, and 31 Gbit/s of extra traffic would have caused no throttling at all: the drill would have passed, and the forgotten path would have waited for a real CDN outage during a match. Peak traffic also exercises the real mix: partner embeds on news sites, TV apps, VOD and live together, the afternoon's transcode backfill. The costs: real users are exposed, so the blast radius must be small, the abort conditions must be broad, and the rollback must be rehearsed. Peak game days also need everyone senior awake and present, which isn't free. **When the alternative wins:** off-peak wins for the first run of a brand-new experiment, when you are testing the experiment's own machinery (the toggle, the cohort hashing, the abort automation) rather than the system. Prove the lever works at a quiet hour; then pull it at the peak.

### Q4. Why a path inventory? Wouldn't better documentation do the same job?

*Asked by Raghunath, playing devil's advocate, because he has seen a broadcaster's binders of wiring diagrams.*

**Reasoning and trade-offs:** Docs describe what people remember; an inventory built from DNS, CDN configurations and storage access logs describes what exists. `dl.chitra.app` was in no diagram because nobody thought of it as part of the architecture, and that is exactly the class of thing documentation misses. A generated inventory finds it anyway, because the bucket's logs show the host serving traffic. It also stays current without anyone remembering to update it: a nightly job, with the build failing on an unowned row, turns "please keep the wiki updated" into a check that can't be skipped. The costs: building the joins across three CDNs and several log formats takes real engineering, the inventory only sees paths that carry traffic (a dormant disaster-recovery path is invisible until it is used), and someone has to triage every new row. **When the alternative wins:** good documentation wins for intent: why a path exists, what it promises and who to call. The inventory says what is there; the docs say what it is for. You need both, and the inventory keeps the docs honest.

## 7 · The cliffhanger

**Two weeks later. Sunday, 19:00. Game day 2.**

The cohort is 25% this time. Gokul has insisted on one change: Amma's phone in Hubballi is in it. The league's observer is on the call. Murali applies the rule, and the room watches the panel:

```plaintext
Game day 2 · Sunday 19:00 · blast radius 25%
  start success     99.7%    rebuffer 0.6%
  dl.chitra.app     CDN hit ratio 96.4%   storage egress 4 Gbit/s
  owner             playback team ✓
  path inventory    1,214 rows · new this week 3 · without owner 1
```

Gokul's phone buzzes. A screenshot from Amma: a kabaddi highlight, playing perfectly, with a thumbs-up emoji. He holds it up for the room like a trophy.

Pavitra is looking at the last line. One new row without an owner, three days old: a host called `preview.chitra.app`, created for the league's new season trailer. Nothing is wrong with it. Yet. She writes on page 214, the last page of the notebook: *"Systems add doors by themselves. Who checks the new ones every week?"* Then she closes it, and Raghunath hands her a new one. On its first page he has written: *"Why, though? Volume 2."*

That night, on the drive home from the team dinner that the debt jars paid for, Murali's phone buzzes. It is a friend who runs on-call at **Sangam**, a fast-growing photo-and-text social network.

"Every time a film star posts, our feeds melt," the friend writes. "Fan-out on write, they said. It'll scale, they said. Celebrity hot key, they said. Can your team come and talk to ours?"

Murali reads it aloud. Raghunath, in the passenger seat, smiles at the windscreen.

"Sounds like comments on a super raid," he says. "With more mirrors."

**→ Next: [Season 3 · Sangam, Chapter 1](#sc-s3-c1)** · [The series map](#sc-story)

## The maths, step by step

**The season in one table.**

| Chapter | Users | Peak RPS | Key number | The lesson in one line |
|---|---|---|---|---|
| C1 | 3,800 | 22 | 3 × 4.05 GB per upload | Bytes and heavy work leave the request |
| C2 | 210K | about 4,600 | hit ratio 3.2% → 97.8% | The cache key decides the bill |
| C3 | 1.15M | 48,600 | 2.75× duplicate work; 1,800/s on one row | Repeats must be harmless; counters aggregate |
| C4 | 14M | 351,000 | 40,200 vs 10,000 RU/s | Partition for the hottest key |
| C5 | 152M | 18.6M edge + 2.1M | 9.8-s pause → 720K reconnects | Pauses become storms without jitter and admission |
| C6 | 152M | game day at 3.1M | 5% blast radius | Every path needs an owner |

**Each key number, re-derived.**

- **C1.** A 12-minute 4K source at 45 Mbit/s: 45 × 720 = 32,400 Mbit = 4.05 GB. Spooled by nginx, copied by Django and saved as a source: 3 × 4.05 = 12.15 GB, plus 0.45 GB of partial outputs = 12.6 GB per attempt.
- **C2.** 14,000 viewers × 2.2 Mbit/s = 30.8 Gbit/s at the edge. At a 3.2% hit ratio, origin demand = 30.8 × 0.968 = 29.8 Gbit/s, against a 20 Gbit/s origin. At 97.8%: 30.8 × 0.022 = 0.68 Gbit/s.
- **C3.** Needed work: 1,800 × 55 + 800 × 18 = 113,400 worker-minutes. With three copies of every 4K job: 1,800 × 3 × 55 + 800 × 18 = 311,400. 311,400 ÷ 113,400 = 2.75×. And 1,600 views + 200 likes = 1,800 updates a second on one row.
- **C4.** 2,400 × 9.5 + 1,200 × 10 + 1,800 × 3 = 22,800 + 12,000 + 5,400 = 40,200 RU/s, against 10,000 per key.
- **C5.** 12 pods × 60,000 sockets = 720,000, reconnecting every second after a 9.8 s pause exceeded a 5 s timeout.

**Game-day traffic.** Segments: 3.1M ÷ 4 s = 775,000/s; plus 70,000 = **845,000 edge RPS**. Chitra-side: 3.1M ÷ 30 = 103,333 (103,300); 3.1M ÷ 60 = 51,667 (51,700); 3.1M ÷ 600 = 5,167 (5,200); plus 180,000 + 40,000. Sum: 103,300 + 51,700 + 5,200 + 180,000 + 40,000 = **380,200**. Writes: 103,300 + 40,000 = 143,300 = 38%. Edge egress: 3.1M × 2.4 Mbit/s = **7.44 Tbit/s**.

**The cohort.** 5% × 3.1M = **155,000** sessions. On CDN-A: 155,000 × 32% = **49,600**. Embeds among them: 12,400 ÷ 49,600 = **25%**.

**The forgotten path.** 12,400 × 2.5 Mbit/s = 31,000 Mbit/s = **31 Gbit/s**. Storage before: 41 + 25 + 2 + 2 = **70 Gbit/s** (70% of 100). After: 70 + 31 = **101 Gbit/s** (101%).

**What 50% would have done.** Cohort 1,550,000; on CDN-A 496,000; embeds (25%) 124,000; × 2.5 Mbit/s = **310 Gbit/s**, more than three times the account's whole target.

**The error budget.** Start success SLO 99.5%, so 0.5% of starts may fail. In a Sunday peak hour with 3.1M starts: 3.1M × 0.005 = **15,500** failures allowed. The game day cost about 2,100: 2,100 ÷ 15,500 = **13.5%** of that hour's budget.

**Game day 2.** Cohort 25% × 3.1M = **775,000**; on CDN-A × 32% = **248,000**; embeds 25% = 62,000; still on SDK 1.8 (45%) = 27,900; × 2.5 Mbit/s = 69.75, about **70 Gbit/s**, now at the CDN edges. At a 96.4% hit ratio, origin = 70 × 0.036 = **2.5 Gbit/s**, plus about 1.5 Gbit/s of normal downloads = **4 Gbit/s** from storage, as the panel shows.

**The debt jars.** ₹2,140 ÷ ₹10 per shortcut = **214 shortcuts**, one for every page of Pavitra's first notebook.

## In plain English

Picture a house with three fire exits, all clearly marked on the floor plan pinned in the hallway. The family runs a fire drill every year, and every year everyone files out of the three exits in good order. This year, during the drill, the smoke machine sends people down a back corridor that nobody remembers, through a door that the builder left in years ago and never drew on the plan. It opens straight into the neighbour's kitchen, which is full of people cooking dinner. Nobody is hurt, because it was a drill. But now everyone knows about the fourth door, and somebody is given the job of checking for new doors every month.

Where the analogy breaks: houses don't add doors by themselves, but systems do, every time somebody ships a fallback, a DNS record or a "temporary" route. That is why Chitra's inventory is generated from traffic every night, not drawn once and pinned to a wall.

## Edge cases and exceptions

- **The inventory only sees paths with traffic.** A disaster-recovery path that is never used is invisible until the day it is. Such paths need synthetic traffic, a tiny trickle of probes, so they appear and stay tested.
- **Abort conditions must not depend on the system under test.** If the game-day dashboard read from the same storage account that was throttling, the abort signal itself could have gone dark. Keep the abort lever and its signals on independent infrastructure.
- **Session-hash cohorts can miss whole client types.** The embeds were in the cohort only because the edge rule returned errors; they ignored steering entirely. Check that every client type is represented before you trust a cohort's results.
- **Blameless isn't consequence-free.** Action items need owners and dates, and an unassigned row is a finding in itself.
- **Splitting storage moves the problem.** Separate accounts stop noisy neighbours, but cross-account copies add latency, egress and access policies. Measure the copy paths too.
- **Old clients never fully die.** Some partners will run SDK 1.8 for years. The server side, with `dl.chitra.app` behind the CDNs, must be safe whatever the client does.
- **A game day spends real error budget.** If the month's budget is already nearly gone (as it was after the final), postpone, or shrink the blast radius further.

## How to use this in an interview

Chapter 6 is how you finish any system design interview: with trade-offs, failure modes, and how you would prove the design works. And the whole season is one complete answer to "design a creator video platform with live events". Here is how to spend 45 minutes on it.

| Minute | What to do | Chitra beat to borrow |
|---|---|---|
| 0–5 | Requirements: VOD plus live, creators, scale, latency targets, what's out of scope | C5 numbers |
| 5–10 | Estimates: concurrent viewers × bitrate, segment RPS, storage per minute of video | C2 and C5 derivations |
| 10–20 | High-level design: upload, transcode DAG, storage, CDN, playback API | C1 and C3 Phase B |
| 20–30 | Deep dive 1: CDN cache key, token auth at the edge, shields | C2 |
| 30–38 | Deep dive 2: live: LL-HLS parts, steering, chat fan-out and reconnect control | C5 |
| 38–43 | Failure modes: duplicate jobs, hot keys, GC storms, the shed ladder | C3, C4, C5 |
| 43–45 | Trade-offs and next steps: ownership, path inventory, game days | C6 |

**Things to say:**

1. "Here is how I'd prove this design works: a game day with a written hypothesis, a small blast radius and abort conditions that include anything outside the cohort."
2. "Every byte path goes through the edge. No client ever talks to storage directly, and fallbacks move sideways to another CDN, never down to the origin."
3. "I'd split storage and other shared budgets per workload, so one noisy path can't throttle the others."
4. "I'd keep an inventory of every path generated from DNS, CDN configs and access logs, each with an owner and an SLO."
5. "Post-mortems list contributing factors in the system, with owned action items, not a culprit."

| Red flag | Strong answer |
|---|---|
| "We have multi-CDN, so we're resilient." | "We have multi-CDN, and we drill losing one at peak with 5% of sessions, abort conditions and a rehearsed rollback." |
| "Root cause: the engineer misconfigured the SDK." | "Contributing factors: no owner for the host, a fallback that bypassed the CDN, shared storage, and a plan drawn from a diagram rather than traffic." |
| "Chaos engineering means randomly killing servers." | "It means a falsifiable hypothesis about steady state, a bounded blast radius, explicit abort conditions and a rollback, run on purpose at a time we choose." |

**Bar-raiser follow-up:** *"Your game day found the forgotten path because the cohort was large enough to throttle storage. How would you find the next forgotten path before any game day?"*

**Answer:** From data, continuously. A nightly job unions DNS records, CDN routes and hosts seen in storage and load-balancer access logs, and diffs them against the owned inventory; any unknown host, or any path served straight from storage, fails the build. Add egress anomaly alerts per host, so a host that suddenly serves bytes during a live match (as `dl.chitra.app` did) pages its owner. Probe dormant paths with synthetic traffic so they show up. And put "new hosts this week" on the weekly operations review, because systems add doors by themselves.

## Mini-challenges

> **Mini-challenge:** During game day 1, 12,400 embed sessions on the old SDK fall back to progressive MP4 straight from object storage, each streaming at about 2.5 Mbit/s. The shared storage account was already at 70 Gbit/s of a 100 Gbit/s scale target. How much traffic does the fallback add, and where does that leave the account?

<details><summary>Answer</summary>

The fallback adds 12,400 × 2.5 Mbit/s = 31,000 Mbit/s = **31 Gbit/s**. The account goes from 70 to 70 + 31 = **101 Gbit/s**, which is 101% of its 100 Gbit/s target. Over the target, the store throttles requests with 503s, and it does not care which workload sent them: VOD shield misses (41 Gbit/s) and transcode traffic (25 Gbit/s) took most of the errors because they were most of the traffic. The same 31 Gbit/s behind a CDN with a 96.4% hit ratio would reach storage as only 31 × 0.036 = about 1.1 Gbit/s. And in a separate downloads account, even the full 31 Gbit/s would have throttled only downloads.

</details>

> **Mini-challenge:** At 19:00 on the game-day Sunday, 3.1M sessions are playing. CDN-A carries 32% of them. The cohort is 5% of all sessions, chosen by session hash, so it has the same CDN mix as everyone else. How many sessions are in the cohort, and how many of them must move off CDN-A? What if the cohort were 25%?

<details><summary>Answer</summary>

Cohort: 5% × 3,100,000 = **155,000** sessions. Because the cohort is chosen by hash, its CDN mix matches the whole population, so 32% of it is on CDN-A: 155,000 × 0.32 = **49,600** sessions must move to B or C. The other 105,400 cohort sessions are already on B or C and see only a new steering manifest. At 25%: 0.25 × 3,100,000 = 775,000 in the cohort, and 775,000 × 0.32 = **248,000** to move, five times as many. Both B and C were at about a quarter of their commits on a Sunday, so capacity was never the question; the question was what else the moving sessions would touch.

</details>

> **Mini-challenge:** Live start success has an SLO of 99.5%. In a Sunday peak hour, Chitra sees 3.1M video starts. How many failed starts can that hour absorb and still meet 99.5% for the hour? The game day caused about 2,100 failed starts. What share of the hour's budget did it spend?

<details><summary>Answer</summary>

An SLO of 99.5% allows 0.5% of starts to fail. For the hour: 3,100,000 × 0.005 = **15,500** failed starts. The game day spent about 2,100, which is 2,100 ÷ 15,500 = **13.5%** of that hour's budget. That is affordable for one hour, but the budget is monthly: after the final, live starts had already missed their SLO for March, so a game day that month would have spent budget the team didn't have. That is why game days check the remaining budget first. A 50% blast radius would have throttled VOD for everyone, probably costing more than the hour's entire budget in a few minutes.

</details>

## Check your understanding

1. **What are the parts of a chaos experiment card?**

<details><summary>Answer</summary>

A steady-state hypothesis (what "normal" looks like and what should stay true during the fault), the blast radius (who is exposed and how many), abort conditions (when to stop, including signals outside the cohort), a rehearsed rollback, and named owners and observers. Chitra's card added "any unrelated alert in the media path", which is what caught the forgotten path.

</details>

2. **What does "contributing factors, not a root cause" mean in a post-mortem?**

<details><summary>Answer</summary>

Incidents in complex systems come from several conditions lining up, not one cause. Listing contributing factors (no owner, a fallback that bypassed the CDN, shared storage, a plan drawn from a diagram) gives several places to fix, and avoids stopping at a person. Each factor gets an action item with an owner.

</details>

3. **What would have happened if the abort conditions had watched only the cohort's metrics?**

<details><summary>Answer</summary>

The cohort's start success stayed at 99.6%, inside the hypothesis, so the experiment would have kept running while VOD starts outside the cohort slowed and transcodes fell behind. The harm was to bystanders, and only a condition covering paths outside the cohort could see it.

</details>

4. **What if `dl.chitra.app` had been behind a CDN but still in the shared storage account?**

<details><summary>Answer</summary>

Much less harm: at a 96.4% hit ratio, 31 Gbit/s at the edge becomes about 1.1 Gbit/s at storage, so the account would have stayed near 71%. But cold content or a purge could still send a burst to the shared account. The CDN reduces the risk; the storage split removes it.

</details>

5. **First run of a new experiment: 5% at Sunday peak, or 50% at 3 a.m.? Choose and justify.**

<details><summary>Answer</summary>

For testing the system, 5% at peak: the failure only exists in the real traffic shape, and 5% limits the harm. At 3 a.m. the storage account would have had plenty of headroom and the drill would have passed. Use a quiet hour only to test the experiment's own machinery first: the toggle, cohort hashing and abort automation.

</details>

6. **One storage account with prefixes per workload, or separate accounts? Choose and justify.**

<details><summary>Answer</summary>

Separate accounts for workloads with very different load shapes (VOD misses, transcode, downloads), because throttling budgets and alerts then belong to one workload and one owner. Prefixes in one account are fine while total load is far below the account's scale target and one team owns everything. Check your provider's throttling unit before deciding.

</details>

7. **Game day 2: cohort 25% of 3.1M, 32% on CDN-A, a quarter of those are embeds, and 45% of embeds still run SDK 1.8 at 2.5 Mbit/s. How much fallback traffic hits the CDN edges?**

<details><summary>Answer</summary>

775,000 × 0.32 = 248,000 on CDN-A; × 0.25 = 62,000 embeds; × 0.45 = 27,900 on SDK 1.8. × 2.5 Mbit/s = 69,750 Mbit/s, about **70 Gbit/s** at the edges. At a 96.4% hit ratio, only about 2.5 Gbit/s reaches storage.

</details>

8. **An SLO of 99.5% start success over an hour with 3.1M starts: how many failures are allowed, and what share did 2,100 use?**

<details><summary>Answer</summary>

3,100,000 × 0.005 = **15,500** failures allowed. 2,100 ÷ 15,500 = **13.5%** of the hour's budget. A small, bounded cost for finding a path that could have failed every embed during a final.

</details>

## Key takeaways

- Write post-mortems as contributing factors in the system, each with an owned action item. Blame hides the next near-miss.
- Test resilience in production, small: a written hypothesis, a bounded cohort, abort conditions that watch everything outside the cohort, and a rehearsed rollback.
- Forgotten paths are found from data (DNS, CDN configs, access logs), not from diagrams. Every path needs an owner, an SLO and a place in the game-day plan.
- No client path should reach storage directly, and fallbacks should move sideways to another Pathway, never down to the origin.
- Shared budgets (storage accounts, auth pools, connection pools) turn one noisy workload into everyone's outage. Split them by workload.
- The season in one line each: keep heavy work out of the request, keep the cache key honest, make repeats harmless, partition for the hottest key, treat connections as state, and own every path.

## What next?

- **Next:** [Season 3 · Sangam, Chapter 1](#sc-s3-c1)
- **Deep dive:**
  - [Steady state, hypothesis, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions)
  - [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days)
  - [Proving chat holds before the next cup final](#perf-m10/h-q500-proving-chat-holds-before-the-next-cup-final)
  - [Burn-rate alerting](#sre-burn-rate)
- **Challenge the team:**
  - Your path inventory has 1,214 rows and every one has an owner. How would you know if an owner has quietly stopped caring about their row?
  - The league asks to watch your next game day live. What do you show them, and what do you refuse to show them?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [Series map](#sc-story)

## Sources

- HLS second edition draft (Content Steering and Pathways): https://datatracker.ietf.org/doc/html/draft-pantos-hls-rfc8216bis
- Amazon CloudFront, choosing between signed URLs and signed cookies: https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-choosing-signed-urls-cookies.html
- Amazon CloudFront, Origin Shield: https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/origin-shield.html
- Amazon CloudFront, understanding the cache key: https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/understanding-the-cache-key.html
- RFC 6455, The WebSocket Protocol (reconnect back-off): https://www.rfc-editor.org/rfc/rfc6455
- Fastly, summary of the June 8 outage: https://www.fastly.com/blog/summary-of-june-8-outage
- Cloudflare, details of the July 2, 2019 outage: https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/
