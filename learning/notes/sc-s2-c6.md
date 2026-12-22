---
title: Chitra · Ch 6 · The path nobody owned
track: The Scale Chronicles
date: 2026-12-15
summary: Chitra reviews its whole season without blaming anyone. Then it tests in production by switching off one CDN for 5% of viewers, and finds a forgotten path. The chapter ends with the full design, ten design rules and a 45-minute interview plan.
---

After the big final, the Chitra team looks back and then runs a planned failure test. You'll learn how to review incidents fairly and find paths everyone forgot.

## Learning objectives

After reading this page, you'll be able to:

- Write a review that lists system causes and blames no one.
- Plan a failure test with limits and a way to undo it.
- Find forgotten paths from real data.
- Explain why shared storage can spread a problem.
- Present the full design in an interview.

## In short

Here's the whole chapter in brief. A **post-mortem** is a written review of what failed and why.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Three days after the kabaddi final, Chitra's team meets in a rented hall in Coorg. They write a blameless post-mortem (a review of a failure that blames no one). They do not ask who broke what. They ask which parts of the system allowed it.

Then they test the plan in the only way that really counts: in production (the live system).

- On a Sunday evening, they run a chaos game day (a planned failure test). CDN-A disappears for 5% of viewers.
- The steering (moving viewers to another CDN) works exactly as designed.
- But one thing that is on no diagram wakes up: `dl.chitra.app`. It is a server name from the first chapter. It sends MP4 video files straight from object storage (file storage).
- An old video player on partner websites switches to it on any error.
- 12,400 viewers pull about 31 Gbit/s from a storage account that also serves VOD (recorded videos) and video conversion.
- The account starts to slow down requests from parts that are not in the test.
- The stop rule triggers, and the change is undone in a minute.

A bigger storage bucket is not the fix. The fix is ownership: a list of every path, built from DNS, CDN and storage logs, with an owner and a target on each row.

The chapter then shows the full design, ten design rules, and how to use the whole season in a 45-minute interview.

| Scale card | Value |
|---|---|
| Users | 152M registered, 51M DAU (daily active users) |
| Peak (game day) | 3.1M viewers at once; about 845,000 edge RPS + 380,000 Chitra-side RPS |
| Data | media archive 9.8 PB; `chitra-media` storage egress (data sent out) 70 Gbit/s at Sunday peak |
| Latency target | video start p95 2.5 s; start success 99.5% |
| Cost | $11M a month (illustrative); the game day itself adds almost nothing |

> **Related tracks:** [GameDays](#sre-postmortems-chaos/h-gamedays) · [Contributing factors, not a root cause](#sre-postmortems-chaos/h-contributing-factors-not-a-root-cause) · [Global traffic routing](#sd-multi-region/h-global-traffic-routing-getting-users-to-a-healthy-region) · [The interview framework](#sd-interview-framework)

## Words you need

| Word | Simple meaning |
|---|---|
| Post-mortem | A written review after something went wrong |
| Blameless | It looks for system causes, not a guilty person |
| Contributing factor | One of several things that together caused the problem |
| Game day | A planned failure test in the real system |
| Blast radius | How many users the test can affect |
| Abort condition | A sign that means "stop the test now" |
| Rollback | Going back to how things were before |
| CDN | Servers close to viewers that keep copies of files |
| Pathway | One CDN choice that a player can switch to |
| Fallback | What the player does when the normal way fails |
| Object storage | A service that keeps files, such as video |
| Throttling | The service slows or refuses requests because of too much load |
| SLO | A target, for example "99.5% of video starts work" |
| Error budget | How much failure the target still allows |

## Previously on Chitra

Here's what happened on the night of the final.

The Rashtriya Kabaddi League final handled 26.8 million viewers at once and 32.2 Tbit/s, but not cleanly.

- A 9.8-second memory-cleaning pause in one chat server started a reconnect storm. 720,000 chat connections were lost for up to 15 minutes.
- A shared login service turned it into black screens for 4% of viewers for up to 3 minutes.
- Live start success ended at 99.4%, just below its 99.5% target.

On the last graph of the night, one line had no owner: `dl.chitra.app`. It was sending 1.9 Gbit/s of MP4 straight from object storage during a live match.

Gokul promised the league three more seasons, every match live. Damini sent one line to the team: "Post-mortem on Wednesday. Bring the graphs."

## 1 · The scene and the scale numbers

The team meets in Coorg. First they review the final and the whole season.

**Wednesday, 10:00. Year 4, April. A hired hall on a coffee estate in Coorg.**

The hall smells of coffee flowers and printer ink. Damini has printed everything: the plan from the final, the incident timeline, and 40 pages of graphs that Murali chose. No laptop is open. That was Sharada's rule for the morning.

Murali stands at the whiteboard. He has written one sentence at the top: **"We are here to understand what the system allowed, not who did what."**

"Rules," he says. "No names in the causes column. If you want to write a person's name, write the thing that let them do it. And nobody says sorry today. We've all done the thing."

Raghunath, from the back: "In TV, after a fault on air, we had one question. Not 'who', but 'why didn't the backup catch it'."

Pavitra's notebook is at page 211. She has three pages left.

### The post-mortem of the final

The team goes through the Chapter 5 incident as contributing factors. Each one is written as something the system did or did not do.

| Contributing factor (what the system allowed) | Action item | Owner |
|---|---|---|
| Replay buffers in memory grew by doubling into very large blocks during a surge | Off-heap buffers in fixed pages, with a size limit | chat platform |
| The practice run used 40% load and a steady message rate, never a surge | Practise the recorded super-raid surge at 100% before every final | performance team |
| The client's 5 s silence timeout was shorter than a server pause the system can survive | 25 s timeout, 10 s pings, random first delay, full jitter, `Retry-After` | mobile platform |
| Chat errors asked for a whole new session | Chat errors only reconnect; chat tickets are renewed separately | mobile platform |
| Chat connections and video token renewal shared one auth pool | Check tickets on the chat server; separate limits per caller in `auth-svc` | identity team |
| Live start success missed its target (99.4% vs 99.5%) and nobody owned the error budget during the event | Alerts on how fast the budget is used up, owned by the event leader | SRE |
| A server name on the event dashboard had no owner | Find out what `dl.chitra.app` is, and why it was busy | **unassigned** |

The last row has no owner. Nobody in the room knows who should own it. That itself is the answer to the question.

### Six chapters, six things the system allowed

After lunch, Sharada asks for something unusual. She wants the whole season on one board: every big mistake, with its date and what made it possible.

| Chapter | When | The decision that bit | What the system allowed |
|---|---|---|---|
| C1 | Year 1, March | `ffmpeg` ran inside the web request; uploads were saved first on local disk | No disk alert to on-call; a client that retried whole uploads |
| C2 | Year 1, August | Per-user tokens in the CDN cache key | A dashboard that showed requests served, not the cache hit rate |
| C3 | Year 2, October | A 20-minute visibility timeout with no heartbeat or dead-letter queue | No alert on jobs received ÷ deleted; a premiere one hour after a deadline |
| C3 | Year 2, October | `views = views + 1` on one row | No alert on lock waits; counters stored on the item they count |
| C4 | Year 3, September | Comments split by `/videoId` only | RU averages for the whole container; no graph per partition |
| C5 | Year 4, March | Replay buffers in memory plus a 5 s client timeout | Shared auth; practice runs without a surge |

Then Sharada takes two steel "debt jars" off the table. One has been full since Chapter 3 and the second is nearly full. The team puts ₹10 in for every shortcut taken on purpose, for four years. She counts the money out loud: ₹2,140.

"Two hundred and fourteen shortcuts," she says. "Most of them were right. The ones that hurt were the ones we stopped watching." The money goes to the team dinner. Pavitra notices the number and checks her notebook. She is about to start page 212.

Then Damini stands up with one sheet of paper. "The league's new season starts in six weeks. Their board wants proof that we can lose a CDN in the middle of a match and nobody notices. Not a slide. A drill." (a practice test) She looks at Murali. "Can you do it on a real Sunday?"

"Yes," Murali says. "A small one, with stop rules, at the Sunday peak. If we only test at 3 a.m., we only learn about 3 a.m."

**The game-day Sunday, in numbers:**

| Metric | Value |
|---|---|
| Registered users / DAU | 152M / 51M |
| Sunday 19:00 concurrent viewers | **3.1M** at once (mostly VOD; about 180,000 on creator live streams) |
| Edge RPS | VOD video pieces 775,000 (3.1M ÷ 4 s) + playlist files and images 70,000 = **845,000** |
| Chitra-side RPS | "still watching" signals and quality reports 103,300 (÷ 30 s) + steering 51,700 (÷ 60 s) + token renewal 5,200 (÷ 600 s) + home, search and recommendations 180,000 + comments, chat and reactions 40,000 = **about 380,000** |
| Read/write ratio | edge 100% reads; Chitra-side 62:38 |
| Payload sizes | VOD video piece about 1.2 MB; MP4 range request (part of a file) 1–4 MB; steering file about 1 KB |
| Bandwidth | edge 3.1M × 2.4 Mbit/s = **7.44 Tbit/s**; CDN shares A 32%, B 40%, C 28% |
| Shared storage account `chitra-media` | Sunday-peak egress **70 Gbit/s**. That is 70% of the account's scale target (100 Gbit/s, a scenario figure; check your provider's documented targets) |
| Data | media archive 9.8 PB (converted versions 4.1 PB, originals 5.7 PB) |
| Latency and SLOs | start time p95 2.5 s; start success 99.5%; rebuffer (stops to load) under 1%; playback availability 99.95% |
| Game-day cohort | the test group: 5% of sessions, chosen by a hash of the session id = **155,000**. Of these, **49,600** are on CDN-A and must move |
| Team | 420 |
| Monthly cost (illustrative) | **$11M** (illustrative) |

The business goal: a clean drill report for the league's board, signed by Damini, before the season starts in six weeks.

## 2 · The architecture before it breaks

This is the delivery design that the test will check.

By April, most of the full design exists. The game day will test the delivery side.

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

1. A viewer in the cohort (5% of sessions, chosen by a hash of the session id) asks `steering-svc` for its steering file. For the cohort, the file now lists only Pathways B and C.
2. To make the failure real for videos already playing, CDN-A's edge rule returns 503 (service unavailable) for cohort requests. The session hash is inside the token. Players on CDN-A see errors and switch to the next Pathway in their steering file.
3. App, TV and web players all support Content Steering. They move within seconds.
4. Partner embeds (Chitra players placed inside other websites) are different. News sites use the embed SDK (code library). Many still run version 1.8 from Year 2. It is older than Content Steering. Its error handler does this:

```javascript
// chitra-embed.js 1.8 (Year 2), simplified
player.on('error', () => {
  if (fellBack) return;
  fellBack = true;
  // "something is better than nothing": play the 720p MP4 directly
  player.src({ type: 'video/mp4', src: `https://dl.chitra.app/v/${videoId}/720.mp4` });
});
```

5. `dl.chitra.app` is a DNS name that points straight at the object-storage bucket. It was created in Chapter 1's Phase B, when it was the easiest way to send MP4 files. It never moved behind a CDN. The player fetches the MP4 in parts (HTTP range requests), about 2.5 Mbit/s per viewer. It uses the same storage account that serves VOD shield misses and converted video output.

Step 5 is not in the service list, because it is not a service. It is a DNS record, a storage setting and twelve lines of JavaScript that a web team released two years ago.

## 3 · The mistake and the war room

You'll see the plan for the test, the timeline and what the team notices.

### The mistake

There is no single mistake here. That is what makes it useful to study. There is a path that lived longer than anyone's memory of it.

- In Chapter 1, **Sharada** created `dl.chitra.app` to send MP4 files straight from object storage. With 3,800 users, that was smart: no app server in between, no VM disk, no new system.
- In Year 2, a web team (known only by its role) built the embed SDK for partner news sites. It added a fallback to `dl.chitra.app` for browsers that could not play HLS. "Something is better than nothing" is a sensible rule for a player on someone else's page.
- In Year 3, Sharada had planned to split storage ("one account per workload, next quarter"). It kept being delayed. So `chitra-media` still served VOD misses, video conversion reads and writes, small preview images and downloads.

Each decision was right on its own day. Together they made a path from a partner's web page, around the CDNs, straight into the storage account that all other work depended on.

The system allowed it:

- The service list showed services, not server names. So a DNS record pointing at a bucket had no owner.
- The game-day plan was made from the architecture diagram, and the diagram never showed the embed fallback.
- The final's dashboard had shown `dl.chitra.app` for the first time, with no owner. That last action item still had no owner when the game day began.

### Live incident timeline

| Time | Event |
|---|---|
| 18:30:00 | Briefing in the operations room. Murali reads the test card aloud: what we expect, how many users, when to stop, how to undo. |
| 18:55:00 | Normal values written down: start success 99.8%, rebuffer 0.5%, storage 503s 0.00%, `chitra-media` egress 70 Gbit/s. |
| 19:00:00 | Murali turns on the rule for the cohort: steering removes A; CDN-A returns 503 for cohort requests. |
| 19:01:00 | HLS players in the cohort move to B and C. Cohort start success 99.6%. **Hypothesis holding.** |
| 19:02:30 | Cohort viewers on SDK 1.8 start switching to `dl.chitra.app`. |
| 19:03:00 | Object-storage 503s (throttling) on `chitra-media` rise to 2%. |
| 19:03:40 | Alert: `chitra-media 503 rate > 1% for 1m`. It was not on the game-day watch list. |
| 19:04:00 | VOD shield misses slow down. Start p95 **outside** the cohort rises from 2.5 s to 3.4 s. Video conversion ready time (p95) is up 8 minutes. |
| 19:05:00 | Cause found: `dl.chitra.app` range requests at about 31 Gbit/s from 12,400 embed viewers. |
| 19:06:00 | **Stop rule met:** storage errors on a path outside the cohort. Murali: "Abort." The rule is undone. |
| 19:08:00 | Storage 503s back to 0.00%. Start p95 2.5 s. |
| 19:10:00 | **The CEO steps in,** this time as planned. Gokul arrives with a tray of tea: "Did Amma notice?" |
| 19:15:00 | Pavitra opens the service list entry for `dl.chitra.app`. Owner: "sharada (C1)". |
| 19:40:00 | Game day ends. The quick review meeting (hot wash) begins. |

**Customer impact:**

- For about 5 minutes, 2% of storage requests were refused.
- About 2,100 video starts failed, inside and outside the cohort.
- VOD start p95 outside the cohort reached 3.4 s.
- About 1,900 video conversion jobs finished up to 8 minutes late.
- Live streams were not affected.

### The war room

```plaintext
#gameday-cdn-a-5pct (created 18:30)

murali.gowda      18:30  I lead the game day. The test card is pinned. What we expect:
                         if CDN-A disappears for 5% of viewers, steering moves them
                         to B and C within 60s. Start success stays above 99%,
                         rebuffer below 1.5%. Stop if: cohort start failures > 3%
                         for 2 min, any SLO burn > 10x, or ANY other alert in the
                         media path. Undo: one switch, practised twice on Friday.
damini.kapoor     18:32  The league observer is on the call. Plan is printed.
murali.gowda      19:00  Rule applied. Cohort 155,000 viewers. 49,600 on CDN-A.
pavitra.joshi     19:01  Cohort start success 99.6%, rebuffer 0.7%. Players moving.
raghunath.s       19:01  The backup transmitter came up. This is the boring part.
                         I love it.

[PagerDuty] TRIGGERED  P2  object-storage
  alert:    chitra-media 503 rate > 1% for 1m        value: 2.0%
  scope:    NOT in game-day watch list
  service:  storage / chitra-media (shared: vod, transcode, thumbnails, dl)
  assigned: murali.gowda

murali.gowda      19:03  A different alert in the media path. That is a stop rule,
                         unless someone proves in 120 seconds it is not related.
sharada.pillai    19:04  Storage is refusing requests. Shield misses are slow. VOD
                         starts outside the cohort at 3.4s p95. This is spreading.
pavitra.joshi     19:05  Storage logs by server name: dl.chitra.app, 31 Gbit/s of
                         range requests. They come from news sites. User agent:
                         chitra-embed/1.8
murali.gowda      19:05  The embeds are going around the CDNs, straight into the
                         bucket. Stop rule met.
murali.gowda      19:06  ABORT. Undoing the Pathway rule now.
murali.gowda      19:08  Storage 503s 0.00%. Start p95 2.5s. Cohort back on A.
gokul.sharma      19:10  I brought tea. Did Amma notice?
murali.gowda      19:10  Amma isn't in the 5%.
gokul.sharma      19:10  Then put her in it next time.
pavitra.joshi     19:15  Service list, dl.chitra.app. Owner: "sharada (C1)".
                         Last change: three years ago.
sharada.pillai    19:15  I'd like to formally give ownership to the debt jar.
damini.kapoor     19:16  The league observer asks if this counts as a failed drill.
raghunath.s       19:16  Tell them it's the most successful drill we've ever run. It
                         found the thing that would have hurt us during a final.
```

## 4 · Live debugging

A planned test is debugged like a real incident. The team follows the data one step at a time.

A game day is an incident that you plan. The debugging is the same, only faster, because everyone is already watching the right graphs. Or most of the right graphs.

### Step 1 · The hypothesis, against steady state

"Hypothesis" means what you expect to happen. "Steady state" means the normal values.

```plaintext
game day · cohort (5%) vs control (95%) · 18:55-19:02
                         steady 18:55   cohort 19:01   control 19:01
  start success          99.8%          99.6%          99.8%
  rebuffer ratio         0.5%           0.7%           0.5%
  cohort on CDN-A        49,600         310            -
  steering switch p95    -              41 s           -
  storage 503s           0.00%          0.00%          0.00%
```

At 19:01, the expectation was true. Players on CDN-A had moved to B and C in under a minute. Start success stayed above 99% and rebuffering under 1.5%. Except for 310 viewers who had not moved. Pavitra pointed to them: "Who are the 310?"

### Step 2 · Who is getting throttled?

```plaintext
object storage · account chitra-media · 19:00-19:06 (1-min buckets)
                      19:00    19:02    19:03    19:04    19:05
  egress (Gbit/s)     70       84       101      102      101
  % of scale target   70%      84%      101%     102%     101%
  503 (throttled)     0.00%    0.10%    2.00%    2.10%    1.90%
  503 by caller:      shield-vod 58%   transcode 31%   dl 9%   thumbs 2%
```

The account was over its scale target. Every caller was refused, roughly in line with how many requests it sent. The embeds' 2 MB range requests were few but large. VOD shields and video conversion workers got 89% of the errors, and neither was part of the test.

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

`dl.chitra.app` with the embed SDK's user agent (the name the software sends): 31 Gbit/s from 12,400 viewers. Normally this server name carries about 2 Gbit/s of downloads.

### Step 4 · Following one embed session

The 310 slow ones were paused browser tabs. The embeds had not been slow; they had left. Pavitra picked one of the 12,400 embed viewers and followed it through the CDN and storage logs:

```plaintext
session 9f2c...e1  (cohort: yes)  page: a national news site  sdk: chitra-embed/1.8
19:00:04  CDN-A  GET /v/9031144/p2/720p/seg_00418.m4s   503 (game-day rule)
19:00:04  sdk    error -> fallback (no Content Steering support in 1.8)
19:00:05  dl     GET /v/9031144/720.mp4  Range: bytes=0-2097151        206
19:00:11  dl     GET /v/9031144/720.mp4  Range: bytes=2097152-4194303  206
...       (every 6-7 s, about 2.5 Mbit/s, straight from object storage)
```

The old SDK never asked `steering-svc` for anything. It saw an error, gave up on HLS, and went around all three CDNs to the bucket. Of the 49,600 cohort viewers on CDN-A, 12,400 were embeds on SDK 1.8: one in four.

### Red herring: CDN-B and CDN-C can't take the extra share

A red herring is a clue that looks important but is not the cause. Sharada's first worry was capacity: 49,600 viewers had just moved to B and C at the Sunday peak.

```plaintext
19:04 · CDN-B and CDN-C
  CDN-B   share 40% -> 41.1%   edge 5xx 0.02%   hit ratio 97.4%   commit used 23%
  CDN-C   share 28% -> 28.5%   edge 5xx 0.03%   hit ratio 97.1%   commit used 22%
```

A 3.1M Sunday is far below a final's 26.8M. Both CDNs were using about a quarter of their commits, with healthy cache hit rates. Their shield misses were hurt by the storage throttling; they did not cause it. **Ruled out.**

### Red herring: the Sunday re-encode backfill

The video conversion team had started a backfill (a job that reprocesses old data) at 14:00. It converted old videos into the new version `p3`. Ready time (p95) jumped by 8 minutes at 19:04. So the backfill looked like the obvious cause of the storage load.

```plaintext
transcode-orchestrator · storage traffic
  14:00-18:55   reads + writes   24.1-25.3 Gbit/s   (flat since the backfill began)
  19:00-19:06   reads + writes   24.8 Gbit/s
  task retries after storage 503: 1,940 (all after 19:03)
```

Its traffic was flat for five hours. Its retries started only after the throttling started. It suffered from the problem and was large, but did not cause it. **Ruled out.**

> **Wait, why this?** *"Why break production on purpose? We just watched a drill slow down VOD for people who never signed up for it."* — Pavitra, at the 19:40 hot wash
>
> **Reasoning and trade-offs** (Murali):
> - **Only production has the forgotten paths.** The test copy of the system (staging) had no partner news sites and no SDK 1.8 in real use. It had a storage account with 2% of production's load. This failure could not have happened there.
> - **The pain was limited by design.** 5% of viewers, stop rules that included "any other alert in the media path", and an undo practised twice. It cost about 2,100 failed starts over five minutes, 14% of one hour's error budget. A real CDN-A failure in the season's first match would have sent every embed on the internet to that bucket at once.
> - **Latency and consistency.** The test did not touch data. It only moved traffic, which can be undone within one steering period.
> - **Operational cost.** A game day needs a leader, a written card, an observer, people on call and no other big changes. It is a day of senior people's time. It is cheaper than the incident it prevents.
> - **When the alternative wins:** testing in staging is better when you cannot limit the damage. An example is anything that touches stored data, money or changes you cannot undo (a database failover with possible data loss, a change to the database structure). It is also better when the stop switch itself is not tested. Practise there first, then come to production in a small way.

### The root cause

A fallback path that nobody owned sent cohort traffic around the CDNs. It went straight into a storage account that all video work shared, and pushed it past its scale target. The steering worked. The system around it had a door that was not on the plan.

**Attribution of `chitra-media` egress at 19:05** (scale target 100 Gbit/s, a scenario figure):

| Source | Gbit/s | Note |
|---|---|---|
| VOD shield misses | 41 | Normal Sunday peak |
| Video conversion reads and writes (including the `p3` backfill) | 25 | Normal for the afternoon |
| `dl.chitra.app`, normal downloads and embeds | 2 | Normal |
| Preview images and other | 2 | Normal |
| **Subtotal before the game day** | **70** | 70% of the target |
| `dl.chitra.app`, cohort embed fallback: 12,400 × about 2.5 Mbit/s | 31 | The forgotten path |
| **Total** | **101** | **101%**: throttling |

The contributing factors, written the post-mortem way:

- a server name with no owner;
- a fallback that skipped the CDNs;
- storage shared between different kinds of work;
- a game-day plan made from a diagram, not from real traffic.

No single one would have caused an incident. Together they did.

## 5 · The two-phase fix

Phase A ends the test safely. Phase B makes every path known and owned.

> [!IMPORTANT]
> Every path that sends files needs an owner and a target. Build the list from data, not memory.

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 19:06 | Abort: undo the Pathway rule with one switch | The test is not finished. We now know what embeds do when a CDN is lost, but it is not fixed yet |
| 19:30 | `dl.chitra.app` pointed at CDN-B, with the storage bucket behind it, cache key is the path only, kept 1 day | Only one CDN; no token check, so other sites can use the cached files |
| 20:30 | Alert when `chitra-media` 503 > 0.5% for 1 min now calls the playback on-call, not only storage | More pages until storage is split |
| Monday 10:00 | Partners told SDK 1.8 is deprecated (no longer supported); SDK 3.0 released | Partners update when they choose; some never will |
| Monday 12:00 | `dl.chitra.app` added to the service list, owner: playback team, SLO: 99.9% | Ownership on paper before ownership in practice |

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

1. Every path that sends files is known, owned and measured. New ones cannot appear without anyone noticing.
2. No client path goes around the CDNs to reach storage.
3. One kind of work's load on storage can never throttle another's.
4. Fallbacks go sideways (to another Pathway), never down (to the origin or storage).
5. The game day happens on a regular calendar, not just once.

**1. `dl.chitra.app` behind all three CDNs.** It joins the steering plan like any other delivery path. Access uses signed cookies limited to a path, the same method Chapter 2 used for HLS.

CloudFront's documents suggest signed cookies when you want to give access to many files under one path without changing URLs. The cache key is the path only. Range requests are answered from cached pieces.

**2. Storage per workload.** (one storage account for each kind of work)

- `chitra-media-vod` for recorded videos;
- `chitra-media-live` for live;
- `chitra-downloads` for downloads;
- a separate one for temporary conversion files.

Object stores throttle at some level: per account, per partition or per prefix (folder path), depending on the provider. Check your provider's documented scalability targets. Separate accounts give separate limits and separate alerts.

**3. Embed SDK 3.0 falls back sideways.** It supports Content Steering. On error it moves to the next Pathway. It never builds a storage URL.

```javascript
// chitra-embed.js 3.0 (shape only)
player.on('error', async (err) => {
  const next = steering.nextPathway(err);          // B or C, from the steering manifest
  if (next) return player.switchPathway(next);
  showSlate('This video is taking a break. Back soon.');  // never a raw origin or bucket URL
});
```

**4. A path inventory built from data, not memory.** A nightly job combines three sources:

- every DNS record under `chitra.app`;
- every route in all three CDN setups;
- every different server name seen in storage access logs.

Each row needs an owner and an SLO. If not, the job fails the build (the release is blocked).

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

The first run found 1,211 rows. Fourteen had no owner. Three of them, including `dl.chitra.app`, sent files straight from storage.

**5. Game days on a calendar.** This test joins the three-monthly calendar. It runs again in two weeks at 25%.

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
> - **The lesson does not grow with the cohort.** At 5%, the forgotten path pushed storage from 70% to 101% of its target. At 50%, the same path would have sent about 310 Gbit/s to a 100 Gbit/s account and stopped VOD for everyone, not 2%. You learn the same thing with a tenth of the pain.
> - **The blast radius grows only after a clean run.** First 5%, then 25% after the fix. Then a whole CDN at a quiet hour, then a whole CDN at peak. Each step must earn the next one.
> - **Latency of learning.** Small groups give noisy numbers. So each step needs enough viewers for a clear result. 155,000 viewers gave stable percentiles within a minute.
> - **Operational cost.** More steps mean more game days. That is the price of never letting a drill become the outage.
> - **When the alternative wins:** a big cohort is better when the system has already passed smaller runs, and what you test only shows at large size. Examples are spare capacity on the other CDNs, or shield behaviour when a whole CDN's misses arrive at once. Then you go big on purpose, at a time you choose.

### The architecture after the fix

This is the master blueprint (the full design): Chitra after four years, six chapters and 214 shortcuts. It is shown in three views so each diagram stays readable.

**View 1 · Edge and delivery.** How files reach viewers, and where tokens are checked.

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

Cache rules:

- video pieces and parts never change and are kept for a year;
- VOD media playlists are kept 1 day, main playlists 5 minutes;
- live playlists are kept 1 second, with `_HLS_msn` and `_HLS_part` in the key;
- tokens are removed from every key.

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

**View 3 · Events, observability and regions.** How the parts send messages, how the system knows it is healthy, and where it runs.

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

`south-1` and `west-1` are both active for playback, video upload from live events and chat. DNS and steering move traffic between them. `sg-1` holds a read-only copy of the catalog database and is the backup region for disasters.

Live upload has two full paths: two SRT feeds, two packagers, spare playlists.

The target (SLO) panel watches:

- start success, rebuffer rate and cache hit rate per CDN;
- video conversion ready time (p95), comment post success, chat connected;
- GC pause p99 and `Pause Full` count per pod;
- jobs received ÷ deleted per queue, RU per partition, and storage egress per account.

**Results (game day 2, two weeks later, 25% blast radius):**

- 775,000 viewers in the cohort, 248,000 moved off CDN-A.
- Start success 99.7%; rebuffer 0.6%.
- `dl.chitra.app` CDN hit rate 96.4%; storage egress for downloads 4 Gbit/s.
- No alerts outside the test.

The league's board got its drill report.

### The ten design principles

Pavitra copied these onto pages 212 and 213 of her notebook, each with the chapter that taught it (by paying for it).

| # | Principle | Paid for in |
|---|---|---|
| 1 | Never do heavy work inside a request; reply 202 (accepted) and give a status. | C1, the 4K upload |
| 2 | Files go straight to and from object storage and the edge, never through app servers. | C1, the full disk |
| 3 | The cache key contains exactly what changes the answer, and nothing else. | C2, the token; C5, `_HLS_msn` |
| 4 | Every job is safe to run twice: leases, fencing epochs and outputs that do not change on repeat. | C3, three copies of every film |
| 5 | Every retry has a limit, jitter and a place to go when it gives up. | C3, the poison film; C5, the storm |
| 6 | Add counters up in groups; design busy rows away, do not tune them. | C3, the premiere |
| 7 | Choose partition keys for the busiest item, then split only what is busy. | C4, the super raid clip |
| 8 | Connections are state: accept pauses longer than your timeouts, and let the server control reconnects. | C5, the 9.8-second pause |
| 9 | Reduce quality on purpose: ladder levels, chat sampling, slow mode, each with a trigger and an owner. | C4 and C5 |
| 10 | Every path has an owner, an SLO and a place in the game-day plan. | C6, `dl.chitra.app` |

## 6 · Wait, why this? Rapid-fire questions

The team asks about blame, storage and when to run tests.

### Q1. Why blameless? Somebody did write that fallback.

*Asked by Gokul, who has run marketing teams where "who" was always the first question.*

**Reasoning and trade-offs:** Blame makes systems less safe. People hide what they are blamed for. So the next near-miss (an almost-accident) is not reported, and the company learns less each time.

The web team that wrote the SDK 1.8 fallback made a sensible choice for that time. Punishing it would teach everyone to stop writing fallbacks, or stop talking about them.

Blameless does not mean nobody is responsible. It means people are responsible for fixing the system: each action has a named owner and a date. The person whose click or code started an incident knows best what the system made easy. They tell everything only if they feel safe.

The costs: blameless reviews take longer to write. Leaders who want a name may not be satisfied. You need a meeting guide who stops the room going back to "who".

**When the alternative wins:** blame never helps in a technical post-mortem. Personal responsibility belongs in a different process. Bad behaviour on purpose, such as breaking a written safety rule deliberately or acting in bad faith, is for management, not the incident review.

### Q2. Why split storage per workload? One big account is simpler to manage.

*Asked by Sharada, who has to approve four new accounts and their access policies.*

**Reasoning and trade-offs:** Object stores throttle at some level: per account, per partition or per prefix, depending on the provider. Everything at that level shares one limit.

In one shared account, a noisy path (here, the embed fallbacks) used up the space that VOD shields and video conversion workers needed. The throttling hit all of them, roughly in line with their traffic.

Separate accounts give each kind of work its own limit, alert and owner. So one surge stays its own problem. Costs also become visible: you see the downloads bill on its own.

The costs are real:

- more accounts to protect;
- more access rules;
- more copying between accounts when one needs another's data (conversion output must end up in the VOD account);
- more places where a wrong setting can hide.

**When the alternative wins:** one account is better when total load is small, far from any limit, and one team owns everything. In Chapter 1, Chitra was right to have one bucket.

### Q3. Why run game days at the Sunday peak? A quiet Tuesday at 3 a.m. would hurt nobody.

*Asked by Damini, who has to explain the timing to the league's board.*

**Reasoning and trade-offs:** The failure you want to find only shows with real traffic. At 3 a.m. on a Tuesday, `chitra-media` runs at about 20% of its target. An extra 31 Gbit/s would cause no throttling at all.

The drill would pass, and the forgotten path would wait for a real CDN failure during a match.

Peak traffic also gives the real mix: partner players on news sites, TV apps, VOD and live together, and the afternoon conversion backfill.

The costs: real users are exposed. So the blast radius must be small, the stop rules broad, and the undo practised. Peak game days also need all senior people awake and present, which is not free.

**When the alternative wins:** quiet hours are better for the first run of a new test. They are for when you are testing the test tools themselves, not the system. These tools are the switch, the cohort choice and the automatic stop. Prove the switch works at a quiet time, then use it at peak.

### Q4. Why a path inventory? Wouldn't better documentation do the same job?

*Asked by Raghunath, playing devil's advocate, because he has seen a broadcaster's binders of wiring diagrams.*

("Devil's advocate" means arguing the other side on purpose.)

**Reasoning and trade-offs:** Documents describe what people remember. A list built from DNS, CDN settings and storage logs describes what really exists.

`dl.chitra.app` was in no diagram because nobody thought of it as part of the design. Documents miss exactly this kind of thing. An automatic list still finds it, because the bucket's logs show that name sending traffic.

It also stays current without anyone remembering to update it. A nightly job fails the build on a row with no owner. So "please update the wiki" becomes a check nobody can skip.

The costs: combining data from three CDNs and several log formats is real work. The list only sees paths that carry traffic (an unused disaster backup path is invisible until used). Someone must check every new row.

**When the alternative wins:** good documents are better for purpose: why a path exists, what it promises and who to call. The list says what is there. The documents say what it is for. You need both, and the list keeps the documents honest.

## 7 · The cliffhanger

Two weeks later, they test again. The season comes to a close.

**Two weeks later. Sunday, 19:00. Game day 2.**

The cohort is 25% this time. Gokul insisted on one change: Amma's phone in Hubballi is in it. The league's observer is on the call. Murali turns on the rule, and the room watches the graphs:

```plaintext
Game day 2 · Sunday 19:00 · blast radius 25%
  start success     99.7%    rebuffer 0.6%
  dl.chitra.app     CDN hit ratio 96.4%   storage egress 4 Gbit/s
  owner             playback team ✓
  path inventory    1,214 rows · new this week 3 · without owner 1
```

Gokul's phone buzzes. It is a screenshot from Amma: a kabaddi highlight, playing perfectly, with a thumbs-up. He holds it up for the room like a prize cup.

Pavitra is looking at the last line. There is one new row with no owner, three days old: a server name called `preview.chitra.app`, made for the league's new season trailer. Nothing is wrong with it.

Yet. She writes on page 214, the last page: *"Systems add doors by themselves. Who checks the new ones every week?"* Then she closes the notebook, and Raghunath gives her a new one.

On the first page he has written: *"Why, though? Volume 2."*

That night, driving home from the team dinner that the debt jars paid for, Murali's phone buzzes. It is a friend who is on call at **Sangam**, a fast-growing social network for photos and text.

"Every time a film star posts, our feeds melt," the friend writes. "Fan-out on write, they said. It'll scale, they said. Celebrity hot key, they said. Can your team come and talk to ours?"

("Fan-out on write" means copying each new post into every follower's feed at once.)

Murali reads it aloud. Raghunath, in the passenger seat, smiles.

"Sounds like comments on a super raid," he says. "With more mirrors."

**→ Next: [Season 3 · Sangam, Chapter 1](#sc-s3-c1)** · [The series map](#sc-story)

## The maths, step by step

Here the season's key numbers are worked out again, along with the test numbers.

**The season in one table.**

| Chapter | Users | Peak RPS | Key number | The lesson in one line |
|---|---|---|---|---|
| C1 | 3,800 | 22 | 3 × 4.05 GB per upload | Move files and heavy work out of the request |
| C2 | 210K | about 4,600 | cache hit rate 3.2% → 97.8% | The cache key decides the bill |
| C3 | 1.15M | 48,600 | 2.75× repeated work; 1,800/s on one row | Repeats must be harmless; add up counters |
| C4 | 14M | 351,000 | 40,200 vs 10,000 RU/s | Partition for the busiest key |
| C5 | 152M | 18.6M edge + 2.1M | 9.8-s pause → 720K reconnects | Without jitter and limits, pauses become storms |
| C6 | 152M | game day at 3.1M | 5% blast radius | Every path needs an owner |

**Each key number, re-derived.**

**C1.**

- A 12-minute 4K video at 45 Mbit/s: 45 × 720 = 32,400 Mbit = 4.05 GB.
- It was stored 3 times (by nginx, by Django and as the source file): 3 × 4.05 = 12.15 GB.
- Plus 0.45 GB of half-finished output = 12.6 GB per attempt.

**C2.**

- 14,000 viewers × 2.2 Mbit/s = 30.8 Gbit/s at the edge.
- With a 3.2% hit rate, the origin gets 30.8 × 0.968 = 29.8 Gbit/s, but the origin can give only 20 Gbit/s.
- With 97.8%: 30.8 × 0.022 = 0.68 Gbit/s.

**C3.**

- Needed work: 1,800 × 55 + 800 × 18 = 113,400 worker-minutes.
- With three copies of every 4K job: 1,800 × 3 × 55 + 800 × 18 = 311,400.
- 311,400 ÷ 113,400 = 2.75×.
- And 1,600 views + 200 likes = 1,800 updates a second on one row.

**C4.**

- 2,400 × 9.5 + 1,200 × 10 + 1,800 × 3 = 22,800 + 12,000 + 5,400 = 40,200 RU/s, against 10,000 per key.

**C5.**

- 12 pods × 60,000 connections = 720,000.
- They reconnected every second after a 9.8 s pause was longer than a 5 s timeout.

**Game-day traffic.**

- Video pieces: 3.1M ÷ 4 s = 775,000/s. Plus 70,000 = **845,000 edge RPS**.
- Chitra-side: 3.1M ÷ 30 = 103,333 (103,300); 3.1M ÷ 60 = 51,667 (51,700); 3.1M ÷ 600 = 5,167 (5,200).
- Plus 180,000 + 40,000.
- Sum: 103,300 + 51,700 + 5,200 + 180,000 + 40,000 = **380,200**.
- Writes: 103,300 + 40,000 = 143,300 = 38%.
- Edge egress: 3.1M × 2.4 Mbit/s = **7.44 Tbit/s**.

**The cohort.**

- 5% × 3.1M = **155,000** viewers.
- On CDN-A: 155,000 × 32% = **49,600**.
- Embeds among them: 12,400 ÷ 49,600 = **25%**.

**The forgotten path.**

- 12,400 × 2.5 Mbit/s = 31,000 Mbit/s = **31 Gbit/s**.
- Storage before: 41 + 25 + 2 + 2 = **70 Gbit/s** (70% of 100).
- After: 70 + 31 = **101 Gbit/s** (101%).

**What 50% would have done.**

- Cohort 1,550,000; on CDN-A 496,000; embeds (25%) 124,000.
- × 2.5 Mbit/s = **310 Gbit/s**, more than three times the account's whole target.

**The error budget.**

- Start success SLO 99.5%, so 0.5% of starts may fail.
- A Sunday peak hour has 3.1M starts: 3.1M × 0.005 = **15,500** failures allowed.
- The game day cost about 2,100: 2,100 ÷ 15,500 = **13.5%** of that hour's budget.

**Game day 2.**

- Cohort 25% × 3.1M = **775,000**.
- On CDN-A × 32% = **248,000**.
- Embeds 25% = 62,000.
- Still on SDK 1.8 (45%) = 27,900.
- × 2.5 Mbit/s = 69.75, about **70 Gbit/s**, now at the CDN edges.
- At a 96.4% hit rate, origin = 70 × 0.036 = **2.5 Gbit/s**.
- Plus about 1.5 Gbit/s of normal downloads = **4 Gbit/s** from storage, as the graph shows.

**The debt jars.** ₹2,140 ÷ ₹10 per shortcut = **214 shortcuts**, one for every page of Pavitra's first notebook.

## In plain English

The same lesson is told as a house with three fire exits.

Think of a house with three fire exits. All are clearly marked on the floor plan in the hallway. The family practises a fire drill every year, and everyone leaves through the three exits in good order.

This year, during the drill, the smoke machine sends people down a back corridor that nobody remembers. There is a door there that the builder added years ago and never drew on the plan. It opens straight into the neighbour's kitchen, which is full of people cooking dinner.

Nobody is hurt, because it was a drill. But now everyone knows about the fourth door. Someone gets the job of checking for new doors every month.

Where this example stops working: houses do not add doors by themselves, but systems do, every time someone releases a fallback, a DNS record or a "temporary" route. That is why Chitra's list is built from traffic every night, not drawn once and pinned to a wall.

## Edge cases and exceptions

These are the limits of testing and path lists to remember.

- **The inventory only sees paths with traffic.** A disaster backup path that is never used is invisible until the day it is needed. Such paths need test traffic, a very small number of checks, so they appear and stay tested.
- **Stop rules must not depend on the system being tested.** Suppose the game-day graphs had read from the same storage account that was throttling. Then the stop signal could have gone dark. Keep the stop switch and its signals on separate systems.
- **Cohorts chosen by hash can miss whole client types.** The embeds were in the test only because the edge rule returned errors; they ignored steering completely. Check that every kind of client is included before you trust the result.
- **Blameless isn't consequence-free.** Actions need owners and dates. A row with no owner is itself a finding.
- **Splitting storage moves the problem.** Separate accounts stop noisy neighbours. But copying between accounts adds delay, cost and access rules. Measure the copy paths too.
- **Old clients never fully die.** Some partners will run SDK 1.8 for years. The server side, with `dl.chitra.app` behind the CDNs, must be safe whatever the client does.
- **A game day spends real error budget.** If the month's budget is almost gone (as after the final), wait, or make the blast radius even smaller.

## How to use this in an interview

Use this section to turn the season into a clear interview answer.

Chapter 6 shows how to finish any system design interview: trade-offs, how it can fail, and how you would prove the design works. The whole season is one full answer to "design a creator video platform with live events". Here is how to spend 45 minutes on it.

| Minute | What to do | Chitra beat to borrow |
|---|---|---|
| 0–5 | Requirements: recorded video plus live, creators, scale, delay targets, what is not included | C5 numbers |
| 5–10 | Estimates: viewers at once × bitrate, video requests per second, storage per minute of video | C2 and C5 calculations |
| 10–20 | High-level design: upload, video conversion steps, storage, CDN, playback API | C1 and C3 Phase B |
| 20–30 | Deep dive 1: CDN cache key, token checks at the edge, shields | C2 |
| 30–38 | Deep dive 2: live: LL-HLS parts, steering, chat fan-out and reconnect control | C5 |
| 38–43 | Failures: duplicate jobs, busy keys, memory-cleaning storms, the shed ladder | C3, C4, C5 |
| 43–45 | Trade-offs and next steps: ownership, path inventory, game days | C6 |

**Things to say:**

1. "This is how I would prove the design works. I would run a game day with a written expectation and a small blast radius. It would have stop rules that include anything outside the test group."
2. "Every file path goes through the edge. No client talks to storage directly. Fallbacks move sideways to another CDN, never down to the origin."
3. "I would split storage and other shared limits per kind of work, so one noisy path cannot slow the others."
4. "I would keep a list of every path, built from DNS, CDN settings and access logs, each with an owner and an SLO."
5. "Post-mortems list system causes, with actions that have owners, not a guilty person."

| Red flag | Strong answer |
|---|---|
| "We have multi-CDN, so we're resilient." | "We have several CDNs, and we practise losing one at peak with 5% of viewers, stop rules and a practised undo." |
| "Root cause: the engineer misconfigured the SDK." | "Contributing factors: no owner for the server name, a fallback that skipped the CDN, shared storage, and a plan made from a diagram, not from traffic." |
| "Chaos engineering means randomly killing servers." | "It means an expectation about normal behaviour that can be proved wrong, a limited blast radius, clear stop rules and an undo, run on purpose at a time we choose." |

**Bar-raiser follow-up:** (a harder question) *"Your game day found the forgotten path because the cohort was large enough to throttle storage. How would you find the next forgotten path before any game day?"*

**Answer:** From data, all the time.

- A nightly job combines DNS records, CDN routes and server names seen in storage and load balancer logs. It compares them with the list of owned paths. Any unknown name, or any path sent straight from storage, fails the build.
- Add alerts for unusual egress per server name. A name that suddenly sends files during a live match (as `dl.chitra.app` did) calls its owner.
- Send test traffic to unused paths so they show up.
- Put "new server names this week" in the weekly operations meeting, because systems add doors by themselves.

## Mini-challenges

Try these problems to check what you've learnt from the season.

> **Mini-challenge:** During game day 1, 12,400 embed viewers on the old SDK switch to MP4 files straight from object storage, each at about 2.5 Mbit/s. The shared storage account was already at 70 Gbit/s of a 100 Gbit/s scale target. How much traffic does the fallback add, and where does that leave the account?

<details><summary>Answer</summary>

The fallback adds 12,400 × 2.5 Mbit/s = 31,000 Mbit/s = **31 Gbit/s**.

The account goes from 70 to 70 + 31 = **101 Gbit/s**, which is 101% of its 100 Gbit/s target.

Above the target, the storage refuses requests with 503s. It does not care who sent them. VOD shield misses (41 Gbit/s) and video conversion (25 Gbit/s) got most errors because they were most of the traffic.

The same 31 Gbit/s behind a CDN with a 96.4% hit rate would reach storage as only 31 × 0.036 = about 1.1 Gbit/s. In a separate downloads account, even the full 31 Gbit/s would only slow downloads.

</details>

> **Mini-challenge:** At 19:00 on the game-day Sunday, 3.1M viewers are watching. CDN-A serves 32% of them. The cohort is 5% of all viewers, chosen by session hash, so it has the same CDN mix as everyone else. How many are in the cohort, and how many must move off CDN-A? What if the cohort were 25%?

<details><summary>Answer</summary>

Cohort: 5% × 3,100,000 = **155,000** viewers.

The hash gives the cohort the same CDN mix as everyone, so 32% of it is on CDN-A: 155,000 × 0.32 = **49,600** must move to B or C. The other 105,400 are already on B or C. They only get a new steering file.

At 25%: 0.25 × 3,100,000 = 775,000 in the cohort. 775,000 × 0.32 = **248,000** must move, five times as many.

B and C were using about a quarter of their commits on a Sunday, so capacity was never the problem. The problem was what else the moving viewers would touch.

</details>

> **Mini-challenge:** Live start success has an SLO of 99.5%. In a Sunday peak hour, Chitra sees 3.1M video starts. How many failed starts can that hour accept and still meet 99.5%? The game day caused about 2,100 failed starts. What share of the hour's budget did it use?

<details><summary>Answer</summary>

99.5% means 0.5% of starts may fail. For the hour: 3,100,000 × 0.005 = **15,500** failed starts.

The game day used about 2,100, which is 2,100 ÷ 15,500 = **13.5%** of that hour's budget.

That is acceptable for one hour, but the budget is monthly. After the final, live starts had already missed their target for March. A game day that month would have used budget the team did not have. That is why game days check the remaining budget first.

A 50% blast radius would have slowed VOD for everyone. It would probably have used more than the whole hour's budget in a few minutes.

</details>

## Check your understanding

1. **What are the parts of a chaos experiment card?**

<details><summary>Answer</summary>

- What "normal" looks like and what should stay true during the failure (steady-state hypothesis).
- Who is affected and how many (blast radius).
- When to stop, including signals outside the test group (abort conditions).
- A practised undo (rollback).
- Named owners and observers.

Chitra's card added "any unrelated alert in the media path". That is what caught the forgotten path.

</details>

2. **What does "contributing factors, not a root cause" mean in a post-mortem?**

<details><summary>Answer</summary>

Incidents in complex systems happen when several conditions come together, not from one cause. Listing contributing factors (no owner, a fallback that skipped the CDN, shared storage, a plan made from a diagram) gives several places to fix. It also stops you ending at a person. Each factor gets an action with an owner.

</details>

3. **What would have happened if the abort conditions had watched only the cohort's metrics?**

<details><summary>Answer</summary>

The cohort's start success stayed at 99.6%, as expected. So the test would have continued while VOD starts outside the cohort slowed and video conversion fell behind. The harm was to people outside the test. Only a rule watching paths outside the cohort could see it.

</details>

4. **What if `dl.chitra.app` had been behind a CDN but still in the shared storage account?**

<details><summary>Answer</summary>

Much less harm. At a 96.4% hit rate, 31 Gbit/s at the edge becomes about 1.1 Gbit/s at storage. So the account would have stayed near 71%. But content not yet cached, or a cache clear, could still send a sudden burst to the shared account. The CDN lowers the risk. Splitting storage removes it.

</details>

5. **First run of a new experiment: 5% at Sunday peak, or 50% at 3 a.m.? Choose and justify.**

<details><summary>Answer</summary>

To test the system: 5% at peak. The failure only exists with real traffic, and 5% limits the harm. At 3 a.m. the storage account would have had lots of spare room, and the drill would have passed.

Use a quiet hour only to test the test tools first: the switch, the cohort choice and the automatic stop.

</details>

6. **One storage account with prefixes per workload, or separate accounts? Choose and justify.**

<details><summary>Answer</summary>

Separate accounts for work with very different load patterns (VOD misses, conversion, downloads). Then each limit and alert belongs to one kind of work and one owner. Folders (prefixes) in one account are fine while total load is far below the account's scale target and one team owns everything. Check where your provider throttles before you decide.

</details>

7. **Game day 2: cohort 25% of 3.1M, 32% on CDN-A, a quarter of those are embeds, and 45% of embeds still run SDK 1.8 at 2.5 Mbit/s. How much fallback traffic hits the CDN edges?**

<details><summary>Answer</summary>

775,000 × 0.32 = 248,000 on CDN-A. × 0.25 = 62,000 embeds. × 0.45 = 27,900 on SDK 1.8. × 2.5 Mbit/s = 69,750 Mbit/s, about **70 Gbit/s** at the edges. At a 96.4% hit rate, only about 2.5 Gbit/s reaches storage.

</details>

8. **An SLO of 99.5% start success over an hour with 3.1M starts: how many failures are allowed, and what share did 2,100 use?**

<details><summary>Answer</summary>

3,100,000 × 0.005 = **15,500** failures allowed. 2,100 ÷ 15,500 = **13.5%** of the hour's budget. A small, limited cost to find a path that could have failed every embed during a final.

</details>

## Key takeaways

- Write post-mortems as system causes, each with an action and an owner. Blame hides the next near-miss.
- Test in production, in a small way: a written expectation, a limited group, stop rules that watch everything outside the group, and a practised undo.
- Find forgotten paths from data (DNS, CDN settings, access logs), not from diagrams. Every path needs an owner, an SLO and a place in the game-day plan.
- No client path should reach storage directly. Fallbacks should move sideways to another Pathway, never down to the origin.
- Shared limits (storage accounts, auth pools, connection pools) turn one noisy kind of work into everyone's outage. Split them.
- The season in one line each: keep heavy work out of the request, keep the cache key correct, make repeats harmless. Partition for the busiest key, treat connections as state, and own every path.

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
