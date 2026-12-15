---
title: Chitra · Ch 5 · Twenty-five million and one pause
track: The Scale Chronicles
date: 2026-12-15
summary: The kabaddi final peaks at 26.8 million concurrent viewers and the video holds, until a 9.8-second garbage-collection pause in one chat gateway turns 60,000 instant reconnects into a storm that knocks out 720,000 chat sockets and, through a shared auth service, black-screens 4% of viewers.
---

## In short

The Rashtriya Kabaddi League final is Chitra's biggest night: 26.8 million people watching at once over three CDNs, with low-latency HLS in the app and standard HLS elsewhere. The video plan works, including a planned drop of the 1080p rung to stay inside the CDN contracts. Then comes the 7-point super raid. Chat traffic triples, one chat gateway's in-heap replay buffers balloon into huge arrays, and its Java garbage collector stops the world for 9.8 seconds. Its 60,000 phones hear 5 seconds of silence, decide the connection is dead, and reconnect at once, then every second. The reconnects push 11 more gateways into the same pause. And because chat errors call the auth service that also renews video tokens, 4% of viewers lose their picture at the next token expiry. The fix: jittered reconnects, token grace, sampling and admission control on the night; then off-heap buffers, small heaps on a low-pause collector, locally validated chat tickets and an auth service split by caller.

| Scale card | Value |
|---|---|
| Users | 152M registered, 51M DAU on a normal day |
| Peak | 26.8M concurrent viewers; 18.6M edge RPS + about 2.1M Chitra-side RPS |
| Data | egress 32.2 Tbit/s at peak; 9.0M chat sockets |
| Latency target | glass-to-glass about 5 s on LL-HLS, about 20 s on standard HLS; chat send-to-screen p95 1.5 s |
| Cost | $11M a month normally, plus $3.2M for the event (illustrative) |

**You'll learn:**

- how LL-HLS parts, blocking playlist reloads and CMAF let one packager feed low-latency and standard players at once;
- multi-CDN steering with HLS Content Steering, and degrading the bitrate ladder as planned load shedding;
- why a stop-the-world pause in a connection server becomes a reconnect storm, and why the client's timeout is part of the server's design;
- how a shared dependency turns a chat outage into a video outage, and how bulkheads and local token validation stop it;
- tiered chat fan-out with sampling, and admission control with `Retry-After`;
- a zero-downtime metadata migration that nobody noticed, which is the point.

> **Related tracks:** [Scaling WebSockets: the connection is state](#sd-scaling/h-scaling-websockets-the-connection-is-state) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Live streams, a short tour](#sd-case-video/h-deep-dive-9-live-shopping-streams-a-short-tour) · [In-process caches inflate GC pauses](#perf-m09/h-q418-in-process-product-cache-inflates-gc-pauses)

## Previously on Chitra

The comment partitions were tamed with hour buckets and adaptive shards, Kafka became the backbone, and recommendations went two-stage. But on a quiet Sunday, Murali spotted three numbers on the new `chat-gw` panel during Vasanth's sambar stream: 41,200 sockets on a system tested for 40,000, a 210 ms GC pause at p99, and 1,900 reconnects a minute after a deploy. He filed a ticket. The next morning Damini announced the rights to the RKL final, with 25 million concurrent viewers expected. Fifteen weeks of building followed: SRT ingest from the stadium, a CMAF packager, three CDNs with player-side steering, and a chat fleet of 150 gateways. Raghunath's verdict on the ticket: "Reconnects that replay from Redis will melt Redis. Keep the replay in memory."

## 1 · The scene and the scale numbers

**Sunday, 19:58. Year 4, March. The network operations room, HSR Layout.**

Twelve screens on one wall, a printed run-of-show on every desk, and Murali's mug ("It's not DNS. (Once it was DNS.)") next to a half-empty box of Mysore pak. Raghunath stands at the back, arms folded, as he once did in a playout centre. "Glass-to-glass," he says. "Everything else is commentary."

Damini is in the stadium in Hyderabad, earpiece in, run-of-show in hand. Gokul is in the league box with the commissioner. Sharada has brought the second debt jar (₹1,240). Pavitra's notebook is open at page 176, the shed ladder drawn as a staircase.

Mysuru Mavericks against Patna Panthers. Kickoff at 20:00.

| Metric | Value |
|---|---|
| Registered users / DAU | 152M / 51M on a normal day |
| Peak concurrent viewers | **26.8M**: 5.8M on LL-HLS in the app, 21.0M on standard HLS (TVs, web, older phones) |
| Edge RPS | LL-HLS 5.8M × 2 a second (one part plus one blocking playlist request) = 11.6M; standard 21.0M × 2 per 6 s = 7.0M; **18.6M** |
| Chitra-side RPS | steering 447K (26.8M ÷ 60 s) + QoE beacons 893K (÷ 30 s) + reactions 250K + catalog and API 300K + chat messages in 120K + token refresh 44.7K (÷ 600 s) = **about 2.1M** |
| Read/write ratio | edge 100% reads; Chitra-side 39:61 (beacons, reactions and chat messages are writes) |
| Payload sizes | LL-HLS part about 190 KB at 1.5 Mbit/s; blocking playlist about 6 KB; standard 6-s segment about 1.1 MB; chat message about 120 bytes on the wire |
| Egress | full ladder 26.8M × 1.5 Mbit/s = **40.2 Tbit/s**; with 1080p shed 26.8M × 1.2 = **32.2 Tbit/s**; CDN commits A 18 + B 14 + C 10 = **42 Tbit/s** |
| Origin | 2 shields per CDN; per shield about 11.7 requests a second for video; 6 shields, **about 70 RPS**, about 100 with audio |
| Chat | **9.0M WebSockets** on 150 `chat-gw` pods (60,000 each, G1 collector, 48 GB heap); sampled to 20 messages a second per viewer, batched into 4 frames a second |
| Data | catalog-v2 2.4 TB over 64 shards; chat store about 150 GB for the night; media archive 9.8 PB |
| Latency targets | glass-to-glass about 5 s (LL-HLS), about 20 s (standard); chat send-to-screen p95 1.5 s; handshake p99 300 ms; API p99 300 ms |
| SLOs | live start success 99.5%; rebuffer ratio under 1%; chat connected 99% |
| Team | 420 |
| Monthly cost (illustrative) | **$11M** normal; **$3.2M** extra for the event: CDN commits and pre-scaled compute (all illustrative) |

The business goal is on page one of Damini's run-of-show: **no dead air.** The league has three more seasons to sell. Stream this final cleanly and Chitra gets every match.

The numbers aren't fantasy. Hotstar's engineers described streaming to 25.3 million concurrent viewers in 2019; the 2023 Cricket World Cup final drew 59 million peak concurrent viewers on Disney+ Hotstar; Netflix reported 65 million concurrent streams for a November 2024 boxing event, with public buffering complaints. The lesson: live peaks don't forgive, and you can't autoscale through a match moment. You pre-scale and rehearse.

## 2 · The architecture before it breaks

Fifteen weeks of work, all of it aimed at tonight.

```mermaid
flowchart LR
  enc["Stadium encoders<br/>two SRT feeds"] --> ing["live-ingest<br/>south-1 and west-1"]
  ing --> pkg["live-packager<br/>CMAF parts and segments"]
  pkg --> org["Live origin"]
  org --> sh["Shields, two per CDN"]
  sh --> cdna["CDN-A"]
  sh --> cdnb["CDN-B"]
  sh --> cdnc["CDN-C"]
  cdna --> pl["Players<br/>LL-HLS app, HLS on TV and web"]
  cdnb --> pl
  cdnc --> pl
  pl --> steer["steering-svc<br/>Pathways A, B, C"]
  pl --> lb["Chat load balancer"]
  lb --> cgw["chat-gw<br/>150 pods, G1, 48 GB heap"]
  cgw --> bus["chat-bus<br/>Redis sharded Pub/Sub"]
  pl --> auth["auth-svc<br/>video tokens and chat"]
  cgw --> auth
```

**The video path:**

1. Two stadium encoders send redundant SRT feeds to `live-ingest` in two regions. `live-packager` cuts CMAF fragments (4-second segments of 1-second parts for LL-HLS; 6-second segments for standard HLS). CMAF is a constrained fragmented-MP4 format: media is stored once and described by more than one playlist (check the current spec for conformance details).
2. App players use LL-HLS. Each second, a player fetches the next part and makes a **blocking playlist reload**, adding `_HLS_msn` and `_HLS_part` to the URL; the server holds the request until that part exists. `EXT-X-PRELOAD-HINT` lets players request a part before it is ready. Part target 1 s, `PART-HOLD-BACK=3.0`, `CAN-BLOCK-RELOAD=YES`.
3. TVs, browsers and older phones use standard HLS: one 6-second segment and one playlist refresh every 6 s.
4. The multivariant playlist carries `EXT-X-CONTENT-STEERING`, pointing players at `steering-svc`. Every 60 s, each player reads a steering manifest ranking the Pathways (one per CDN), weighted by QoE beacons per CDN and ISP.
5. The shed ladder is planned: **L0** full; **L1** no 1080p; **L2** no 720p on one CDN; **L3** audio plus 240p for new sessions. The full ladder would need 40.2 Tbit/s of 42 Tbit/s committed (96%), so L1 starts at kickoff, on purpose.

**The chat path:**

1. The app opens `wss://chat.chitra.app`. The load balancer sends it to one of 150 `chat-gw` pods (Java on Netty, G1, 48 GB heap, 60,000 sockets each).
2. The handshake carries the session token, which `chat-gw` validates by calling `auth-svc`, the same service that renews video tokens every 10 minutes.
3. The room is split into 256 shards, `rkl-final:{0..255}`, each a channel on `chat-bus` (Redis sharded Pub/Sub). A socket joins one shard.
4. On join, `chat-gw` replays the last 200 messages from an in-heap `ReplayRing` for that shard, so 9 million joins at kickoff don't become 9 million Redis reads.
5. A per-room sampler passes 20 messages a second per viewer, batched into 4 WebSocket frames a second.

**The client rules,** shipped by the mobile team after Chapter 4's chat complaints ("chat feels laggy after a deploy"):

```kotlin
// Chat client, Android (simplified)
private const val SILENCE_TIMEOUT_MS = 5_000L   // no frame for 5 s means the socket is dead
private const val RETRY_EVERY_MS = 1_000L       // then retry every second, forever

fun onTick(now: Long) {
    if (now - lastFrameAt > SILENCE_TIMEOUT_MS) reconnectNow()
}

fun onChatError(e: ChatError) {
    if (e.isAuth) api.post("/session/refresh")   // the same auth-svc that renews video tokens
    scheduleReconnect(RETRY_EVERY_MS)
}
```

And the server's replay buffer, Raghunath's answer to the Chapter 4 ticket:

```java
// chat-gw: one ring per room shard served by this pod (simplified)
final class ReplayRing {
    private byte[] buf = new byte[1 << 20];          // 1 MB at kickoff
    private int head;

    synchronized void append(byte[] frame) {
        if (head + frame.length > buf.length) {
            buf = Arrays.copyOf(buf, buf.length * 2); // 2 MB, 4 MB, 8 MB: one big array each time
        }
        System.arraycopy(frame, 0, buf, head, frame.length);
        head += frame.length;
        // trimming to the last 200 messages happens on read
    }
}
```

Each growth allocates an array twice the size and abandons the old one. In G1, an object of at least half a region is "humongous": allocated in contiguous old-generation regions and expensive to reclaim. With this fleet's 8 MB regions (a scenario setting), every array of 4 MB or more is humongous.

## 3 · The mistake and the war room

### The mistake

There were two decisions, made by careful people for good reasons, and one shared dependency that joined them.

**Raghunath** put the replay rings in the heap. Otherwise kickoff would have meant 9 million joins asking Redis for replays in about two minutes, about 75,000 heavy reads a second. The rehearsal, at 40% of expected load, showed G1 p99 pauses of 240 ms, inside budget. But it replayed a steady chat rate, never a surge, so the rings never grew and no humongous array was allocated under load.

**The mobile team** shipped a 5-second silence timeout and fixed 1-second retries after Chapter 4, because chat "froze" for 20 seconds after gateway deploys. Nobody asked what the server would see if 60,000 clients detected the same silence at once.

The system allowed it. `auth-svc` served chat handshakes and video token refresh from one pool, with no per-caller limits. The chat client's error handler escalated any auth-looking error to a full session refresh. And the only rehearsal at full scale was for video, not for chat under a surge.

### Live incident timeline

| Time | Event |
|---|---|
| 20:00:00 | Kickoff. 22.4M concurrent. Shed level L1 (1080p removed) as planned. Egress 26.9 Tbit/s. |
| 20:41:10 | CDN-A degraded in one metro. Steering moves 20% of its share to CDN-B within 60 s. Start success 99.7%. |
| 21:12:05 | **The 7-point super raid.** 26.8M concurrent. Chat messages in: 40,000/s to 120,000/s in 8 seconds. |
| 21:12:31 | `chat-gw-087`: `To-space exhausted`, then `(Evacuation Failure)`. |
| 21:12:38 | `chat-gw-087`: `Pause Full (G1 Compaction Pause)` begins. It lasts **9,812 ms**. |
| 21:12:43 | 60,000 clients on pod 087 hit the 5-s silence timeout and reconnect at once, then every second. |
| 21:13:10 | Alerts: `auth-svc p99 > 2s` and `chat connected < 95%`. `auth-svc` at its 400,000 requests/s ceiling. |
| 21:13:20 | Pods 091 and 112 enter Full GC: handshake allocations plus replay copies for 60,000 joiners each. |
| 21:13–21:16 | 11 more pods pause in all. **720,000 sockets dropped.** |
| 21:14:00 | Chat errors trigger session refresh. Video token refresh fails for 4% of viewers. Edges return 403 at token expiry: black screens. |
| 21:15:00 | **CEO interruption.** Gokul, from the league box: "The commissioner's daughter has a spinning wheel. Amma has a spinning wheel. Is it buffering? Then it's broken." |
| 21:16:00 | Phase A begins: remote config sets reconnect jitter 0–30 s; chat errors stop calling session refresh. |
| 21:17:00 | Edge token grace: tokens accepted up to 15 min past expiry. |
| 21:18:00 | Chat sampler 20 → 5 messages a second per viewer. |
| 21:19:00 | Handshake admission 2,000/s per pod with `Retry-After`. Paused pods drained and restarted. |
| 21:24:00 | Murali: "Good news: chat is no longer toxic. Bad news: it's no longer anything." |
| 21:27:00 | Chat connected 97%. Video token errors 0.1%. |
| 21:30:00 | Shed level L2 for CDN-C, at 93% of its commit: 720p dropped for its viewers. |
| 21:44:00 | Final whistle. Mavericks by 3. Peak held. Egress 32.2 Tbit/s. |

**Customer impact:** up to 720,000 chat users disconnected for up to 15 minutes; about 1.07M viewers (4%) with black screens for up to 3 minutes; no total video outage, and no CDN or packager fault.

### The war room

```plaintext
#inc-rkl-final-live (bridge open since 19:30)

[PagerDuty] TRIGGERED  P1  auth-svc
  alert:    auth-svc p99 > 2s for 1m        value: 6.4 s
  related:  chat connected < 95% (94.1%)    chat-gw-087 not ready
  impact:   live event rkl-final, 26.8M concurrent
  assigned: murali.gowda (IC), sharada.pillai, raghunath.s

murali.gowda      21:13  IC: me. Video first, chat second. What is auth-svc doing?
sharada.pillai    21:13  400k/s and flat. That's its ceiling. Callers: mostly chat-gw
                         handshakes and /session/refresh. Video refresh is queuing.
raghunath.s       21:13  087 logged a Full GC. 9.8 seconds. In broadcast we call that
                         dead air, and we'd already be on the backup transmitter.
pavitra.joshi     21:14  Client telemetry: disconnect reason silence_timeout, 96%.
                         They all fired 5 s after 087 stopped sending frames.
murali.gowda      21:14  So one pod paused, its clients stampeded, and the stampede is
                         pausing the next pods. How many?
pavitra.joshi     21:14  091 and 112 now. Handshake rate 720k/s at the LB.
damini.kapoor     21:15  Broadcast truck says video is clean. Box says black screens.
                         Which is it?
murali.gowda      21:15  Both. 4% of video tokens can't refresh because auth is full of
                         chat. Those players get 403 at expiry. Sharada: edge grace.
gokul.sharma      21:15  The commissioner's daughter has a spinning wheel. Amma has a
                         spinning wheel. Is it buffering? Then it's broken.
murali.gowda      21:16  Gokul, it's a black screen, not buffering, and it's 4%, and
                         it's fixed in 3 minutes. Please don't refresh anything.
sharada.pillai    21:16  Remote config pushed: reconnect jitter 0-30s, chat errors no
                         longer call session refresh. Edge token grace next.
raghunath.s       21:18  Sampler to 5/s. Nobody can read 20 a second during a raid anyway.
murali.gowda      21:19  LB admission 2,000 handshakes/s per pod with Retry-After.
                         Drain and restart the paused pods, one wave at a time.
murali.gowda      21:24  Good news: chat is no longer toxic. Bad news: it's no longer
                         anything.
damini.kapoor     21:27  Run-of-show: final 17 minutes, then the trophy. Will chat be up
                         for the trophy?
murali.gowda      21:27  97% connected. It'll be up. Thin, but up.
```

## 4 · Live debugging

Graphs first, opinions later, even at 26.8 million viewers. These are the night's steps, plus one proof run on Monday.

### Step 1 · GC logs on the first pod

```plaintext
chat-gw-087 · gc.log (unified logging, trimmed)
21:12:31.402 [info][gc] GC(18231) To-space exhausted
21:12:31.815 [info][gc] GC(18231) Pause Young (Normal) (G1 Evacuation Pause) (Evacuation Failure) 46G->47G(48G) 412.6ms
21:12:38.017 [info][gc] GC(18232) Pause Full (G1 Compaction Pause) 47G->31G(48G) 9812.344ms
21:12:47.830 [info][gc] GC(18233) Pause Young (Normal) (G1 Evacuation Pause) 33G->32G(48G) 61.0ms

chat-gw-087 · heap panel
  humongous regions   1,840 (21:12:05)  ->  1,912 (21:12:30)
  allocation rate     1.1 GB/s          ->  4.8 GB/s
```

The sequence is the one G1's documentation describes: a young collection ran out of space to copy live objects into (`To-space exhausted`, `Evacuation Failure`), so G1 fell back to a **Full GC**, a stop-the-world compaction of the whole heap that the docs warn "might be very slow". For 9.8 seconds, pod 087 sent no frames and answered no pings.

### Step 2 · Why did the clients leave?

```plaintext
chat client telemetry · disconnect reasons · 21:12:40-21:13:40
  silence_timeout       96.1%    fired at pause start + 5.0 s (p50), + 5.2 s (p99)
  server_close           2.4%
  network_change         1.5%
  pods: 087 (first), then 091, 112, 064, 133, 018, 101, 076, 149, 022, 097, 055
  reconnect attempts per client in first 60 s:  p50 9, p99 31
```

Every client on pod 087 declared its socket dead at the same moment, 5 seconds after the last frame, then retried every second. A survivable pause became 60,000 handshakes a second.

### Step 3 · The load balancer and auth-svc

```plaintext
chat LB · new WebSocket handshakes/s
  21:12:00   60,000     (normal churn)
  21:13:00   410,000
  21:14:00   720,000    -> 503 from upstream auth check: 46%

auth-svc · 21:14 · capacity 400,000 req/s (one shared pool)
  p50 1.8 s   p99 6.4 s   rejected 44%
```

Every handshake called `auth-svc` to validate the session, and every client-side auth failure triggered `POST /session/refresh` to the same service. Video token refresh shared that pool.

### Step 4 · What filled the heap?

A heap histogram from pod 091, taken during its pause (all objects, not just live ones):

```plaintext
 num   #instances    #bytes        class name
   1       5,212     19.4 GB       [B  (allocated in ReplayRing.grow)
   2   2,870,114      3.1 GB       [B  (Netty pooled buffers)
   3     612,001      1.7 GB       io.netty.channel.socket.nio.NioSocketChannel
   4     540,233      0.9 GB       chitra.chat.Session
 ...
 old generation 31.8 GB, of which ReplayRing.grow arrays 61%
```

During the raid, messages tripled and grew fatter with reaction bursts. Every ring doubled: 1, 2, 4, 8 MB. From 4 MB up, each new array was humongous and each old one became humongous garbage. Then 60,000 reconnects each asked for a 200-message replay copy, and the next pods tipped over.

### Step 5 · Proof by replay (Monday, 11:00)

On Monday, the performance team replayed the recorded surge plus 60,000 reconnects against one test pod.

```plaintext
replay: rkl-final 21:11:30-21:14:00 message log + reconnect burst, one pod, 60,000 sockets
  G1, 48 GB, rings in heap        Full GC at 9.1 s into the surge (9,420 ms pause)
  G1, 48 GB, rings off-heap       no Full GC; max pause 140 ms
  ZGC, 12 GB, rings off-heap      max GC pause 0.4 ms; max stall 3 ms (incl. time to safepoint)
```

> **Wait, why this?** *"Why not just tune G1? Raise the reserve, change the region size, give it more heap. Switching collectors on a chat fleet sounds scarier than a config change."* — Pavitra, on Monday
>
> **Reasoning and trade-offs** (Raghunath):
> - **What tuning can do.** You can raise G1's reserve so evacuation is less likely to fail, enlarge regions so fewer arrays are humongous, and set a pause goal. The pause goal is a hint, not a guarantee. None of these changes the shape of the problem: a big heap full of big, long-lived arrays will, on a bad day, need a stop-the-world compaction, and its length grows with the heap.
> - **Latency.** ZGC does its expensive work concurrently and keeps pauses under about a millisecond, independent of heap size. For a server whose clients judge it by silence, the worst pause matters more than the average.
> - **Throughput and cost.** Concurrent collectors spend CPU alongside the application, so a pod does less work per core. Chitra pays for that with 300 smaller pods instead of 150 big ones. That is also a blast-radius win: a bad pod now drops 30,000 sockets, not 60,000.
> - **Operational complexity.** A new collector means new dashboards, new failure modes (allocation stalls when the collector can't keep up) and a JDK upgrade. Use generational ZGC on a current JDK, and check your JDK's docs for which modes it offers.
> - **The real fix is the data.** Rings moved off-heap remove the humongous arrays whatever collector you run. The collector change is the second layer, not the first.
> - **When the alternative wins:** G1, tuned, wins for throughput-heavy services such as batch jobs, feature pipelines and transcode orchestration, where a 200 ms pause hurts nobody and the CPU saved is real money.

### Red herring: CDN-A's metro degradation

CDN-A's graph was still amber at 21:13 from its 20:41 metro problem.

```plaintext
CDN-A · metro M3 · 20:40-21:20
  5xx at edge      0.4% (20:40) -> 3.1% (20:41) -> 0.6% (20:42, after steering)
  share of viewers 32% -> 25.6% (steering moved 20% of A's share to B)
  start success    99.7% all window; no step change at 21:12
black-screen sessions by CDN at 21:14:   A 40%  B 32%  C 28%  (matches traffic share)
```

It began 31 minutes earlier, steering handled it in 60 seconds, and the black screens were spread across all three CDNs in proportion to traffic. **Ruled out.**

### Red herring: the catalog-v2 dual-write

The `catalog-v2` migration switched reads and writes two weeks earlier; the old store still got dual writes as a rollback path. It was the newest thing in the system, so Sharada checked it.

```plaintext
catalog-v2 · 21:00-21:20
  read p99              11 ms (unchanged)
  dual-write lag p99    40 ms
  shadow-read mismatch  0.002% (none on live-event rows)
```

Flat. **Ruled out.**

### Red herring: "it's a DDoS"

720,000 handshakes a second looks like an attack. But the source networks matched Chitra's normal mobile mix, and every handshake carried a valid, recent session from a client connected two minutes earlier. **Ruled out.** It was Chitra's own app, doing exactly what it had been told.

### The root cause

One 9.8-second stop-the-world pause in one chat gateway, caused by in-heap replay buffers growing into humongous arrays during a message surge. The client's 5-second silence timeout and fixed 1-second retries turned the pause into a synchronised reconnect storm. The storm's allocations pushed 11 more pods into the same pause, and the storm's auth calls saturated a service that video also depended on.

**Attribution of auth-svc demand at 21:14** (capacity 400,000 requests a second):

| Caller | Requests/s |
|---|---|
| Normal video token refresh (26.8M ÷ 600 s) | 44,700 |
| Chat handshake validation (720,000 clients, once a second) | 720,000 |
| Session refresh from the chat error handler | 720,000 |
| SDK single retry of failed calls (about 50% of the above fail) | 742,000 |
| **Total** | **2,226,700 (5.6× capacity)** |

Video refresh was 2% of the demand. In four minutes of overload about 10.7M tokens came due (26.8M × 4 ÷ 10); about one in ten failed every attempt, and those 1.07M players got 403 at the edge.

## 5 · The two-phase fix

### Phase A · Stop the bleeding

32 minutes left. Every change had to be remote config or a load-balancer rule, not a deploy.

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 21:16 | Remote config: chat reconnect with full jitter, 0–30 s; chat errors no longer call session refresh | Chat looks frozen for up to 30 s for some users |
| 21:17 | Edge token grace: accept video tokens up to 15 min past expiry | A wider replay window for stolen tokens |
| 21:18 | Chat sampler 20 → 5 messages a second per viewer | Thinner chat during the best moment of the season |
| 21:19 | LB admission: 2,000 handshakes a second per pod, else 503 with `Retry-After` | Some users wait 30–60 s to rejoin |
| 21:19 | Drain and restart paused pods, one wave at a time | 12 pods' warm caches lost |
| 21:30 | Shed level L2: drop 720p for viewers on CDN-C (at 93% of its commit) | TV viewers on CDN-C see 540p |

```json
{
  "chat.reconnect": { "first_delay_ms": [0, 30000], "backoff": "exponential_full_jitter", "cap_ms": 60000 },
  "chat.on_auth_error": "reconnect_only",
  "chat.honour_retry_after": true
}
```

```plaintext
# edge rule, all three CDNs (shape only; check what your CDN's edge logic offers)
if token.valid_signature and now <= token.exp + 900s:
    allow            # grace window, removed at 23:00
else:
    deny 403
```

Full jitter means each client sleeps a random time between zero and the current backoff cap, rather than the cap itself; it spreads retries instead of synchronising them (the exact formula varies by write-up). With 720,000 clients drawing their first delay uniformly from 0–30 s, arrivals averaged 24,000 a second, well under the 276,000 a second that 138 healthy pods could admit.

### Phase B · The permanent fix

**Design goals:**

1. No single pause on one pod can produce more load than the fleet can absorb.
2. The client never decides alone when to reconnect; the server can always say "later".
3. A chat failure can never take video down.
4. Chat cost scales with what people can read, not with what people send.
5. Every degradation (ladder rung, sampling rate, slow mode) has a trigger and an owner.

**1. Smaller heaps, more pods, a low-pause collector.** Heap 48 GB → 12 GB; pods 150 → 300, at 30,000 sockets each; generational ZGC on a current JDK (check your JDK version). New alerts: any `Pause Full` on any pod pages immediately, and GC pause p99 above 50 ms for 5 minutes.

**2. Replay rings off-heap, in fixed pages.** No more doubling arrays.

```java
// chat-gw, Phase B: replay ring in pooled direct memory (shape only)
final class PagedReplayRing {
    private static final int PAGE = 128 * 1024;              // well under any humongous threshold
    private final ArrayDeque<ByteBuffer> pages = new ArrayDeque<>();
    private final DirectPagePool pool;                        // pre-allocated off-heap pages
    private final int maxPages;                               // bounded: about 30 s of the shard

    void append(ByteBuffer frame) {
        ByteBuffer tail = pages.peekLast();
        if (tail == null || tail.remaining() < frame.remaining()) {
            if (pages.size() == maxPages) pool.release(pages.pollFirst()); // drop the oldest page
            tail = pool.acquire();                                         // reuse, never grow
            pages.addLast(tail);
        }
        tail.put(frame);
    }
}
```

Bounded, pooled, never allocating on the hot path: a surge drops the oldest page instead of doubling memory.

**3. The client contract.** Silence timeout 25 s, with a server ping every 10 s, so one late ping is not a death sentence. The first reconnect waits a random 0–5 s, which is exactly what RFC 6455 suggests for WebSocket clients after an abnormal closure. Later attempts use exponential backoff with full jitter to a 60 s cap, and every attempt honours `Retry-After`.

**4. Chat tickets, validated locally.** At login, `auth-svc` issues a chat ticket: an Ed25519-signed blob with user id, room permissions and a 10-minute expiry. `chat-gw` holds the public keys and validates the ticket itself. A handshake costs zero calls to `auth-svc`.

```go
// chat-gw handshake (shape only): local signature check, no network call
func admit(ticket []byte) (Claims, error) {
    claims, sig, err := splitTicket(ticket)
    if err != nil {
        return Claims{}, errBadTicket
    }
    key, ok := trustedKeys[claims.KeyID]          // two active keys for rotation
    if !ok || !ed25519.Verify(key, claims.Bytes, sig) {
        return Claims{}, errBadTicket
    }
    if time.Now().After(claims.Expiry) {
        return Claims{}, errExpired                // client refreshes its ticket, not its session
    }
    return claims, nil
}
```

`auth-svc` itself gets bulkheads: separate pools and rate limits per caller, so video token refresh has its own reserved capacity that chat can never touch.

**5. Tiered fan-out with sampling.** Messages flow chat-ingest → moderation → a per-room sampler (20 messages a second normally, 5 at surge) → `chat-bus` shards `rkl-final:{0..255}` → each `chat-gw` pod subscribes only to the shards its sockets use → frames batched 4 a second. Fan-out cost is messages × viewers, so sampling is the lever that matters. Discord hit the same wall years ago: publishing to a guild with tens of thousands of online users took one to two seconds until it grouped recipients by node and sent once per node.

> **Wait, why this?** *"Why sample chat at all? People are typing because they care. Dropping their messages feels like censorship with extra steps."* — Raghunath, in the design review
>
> **Reasoning and trade-offs** (Sharada):
> - **What people can read.** At 120,000 messages a second, no human reads more than a few per second. Showing 20 a second is already a blur; showing all of them is a waterfall. Sampling chooses which blur.
> - **Cost.** Fan-out cost is messages × viewers. Full chat to 9 million sockets would be 120,000 × 9,000,000 deliveries a second, about a trillion. At 20 a second it is 180 million; at 5, 45 million. Sampling is load shedding with taste.
> - **Fairness and consistency.** Every message is still accepted, moderated and stored; the sender always sees their own. What varies is who else sees it. The sampler favours variety: a cap per user, priority for replies to people you follow, and pinned messages that bypass it.
> - **Failure modes.** A sampler bug can hide real content, so it has its own metrics: pass rate per room, per-user cap hits, and moderation-flag rates before and after sampling.
> - **When the alternative wins:** full chat wins in rooms under a few thousand viewers, where every message can be delivered and people really are talking to each other, such as Vasanth's cooking streams.

**6. LL-HLS, kept and hardened.** The video profile held all night, so Phase B tightens it rather than changing it: 4-s segments, 1-s parts, `PART-HOLD-BACK=3.0` (at least three part targets), `CAN-BLOCK-RELOAD=YES`, preload hints. Parts and segments are immutable; live playlists are `max-age=1`. And the cache key for playlists **includes** `_HLS_msn` and `_HLS_part`. That is Chapter 2's lesson in reverse: there, a per-user token in the query string split the cache for no reason; here, the query string names a different playlist version, so stripping it would serve stale playlists.

**7. Steering with caps.** Three Pathways, a 60 s steering TTL, weights from QoE beacons per CDN per ISP, and a hard cap at 90% of each CDN's commit. At 90%, the steering service moves share before the CDN's own limits do it for you.

**8. The shed ladder, with triggers and owners.**

```mermaid
stateDiagram-v2
  L0 : L0 full ladder
  L1 : L1 no 1080p
  L2 : L2 no 720p on one CDN
  L3 : L3 audio and 240p for new sessions
  [*] --> L0
  L0 --> L1 : planned egress over 90 percent of commits
  L1 --> L2 : one CDN over 90 percent for 2 min
  L2 --> L3 : two CDNs over 95 percent or origin errors
  L3 --> L2 : 10 min below 80 percent
  L2 --> L1 : 10 min below 80 percent
  L1 --> L0 : event over and below 70 percent
```

Each rung has a named owner on the run-of-show, and each step down needs only the owner's word, not a meeting.

**9. The migration that didn't make the news.** Two weeks before the final, `catalog` moved to `catalog-v2`, 64 shards keyed by `video_id`, with the expand-and-contract pattern: dual writes, a backfill, shadow reads compared in production, then reads switched, then writes. Stripe's published four-phase pattern is the model. The one dangerous step was the backfill racing with live writes, and it was designed out:

```sql
-- backfill one batch into a shard (shape only)
INSERT INTO videos_v2 (video_id, title, creator_id, state, version, updated_at)
SELECT video_id, title, creator_id, state, version, updated_at
FROM   videos_v1
WHERE  video_id BETWEEN :lo AND :hi
ON CONFLICT (video_id) DO NOTHING;      -- a live dual-write already landed: it is newer, keep it

-- every live dual-write is a guarded upsert, so an older copy never overwrites a newer one
INSERT INTO videos_v2 (...) VALUES (...)
ON CONFLICT (video_id) DO UPDATE SET title = EXCLUDED.title, state = EXCLUDED.state,
                                     version = EXCLUDED.version, updated_at = EXCLUDED.updated_at
WHERE videos_v2.version < EXCLUDED.version;
```

Shadow reads ran nine days at 0.002% mismatch, all in fields being edited at that moment. Nobody outside the team noticed, which is the only good review a migration ever gets.

### The architecture after the fix

```mermaid
flowchart LR
  app["App, TV and web players"] --> steer["steering-svc<br/>caps at 90 percent of commit"]
  app --> cdns["CDN-A, CDN-B, CDN-C<br/>edge token check"]
  cdns --> sh["Shields"]
  sh --> pkg["live-packager<br/>LL-HLS and HLS from CMAF"]
  app --> lb["Chat LB<br/>admission and Retry-After"]
  lb --> cgw["chat-gw<br/>300 pods, ZGC, 12 GB"]
  cgw --> ring["Off-heap replay rings"]
  cgw --> bus["chat-bus shards"]
  ingest["chat-ingest"] --> mod["Moderation"]
  mod --> samp["Room sampler<br/>20 or 5 per viewer"]
  samp --> bus
  app --> tok["token-svc<br/>video tokens, own pool"]
  app --> auth["auth-svc<br/>chat tickets at login"]
```

How a client reconnects now, when its pod goes away:

```mermaid
sequenceDiagram
  participant C as Chat client
  participant L as Chat LB
  participant G as chat-gw
  participant R as Replay ring
  C->>C: no frame or ping for 25 s
  C->>C: wait random 0 to 5 s
  C->>L: upgrade with signed chat ticket
  L-->>C: 503 Retry-After 12 s, pod admission full
  C->>C: wait 12 s plus jitter
  C->>L: upgrade with signed chat ticket
  L->>G: admit, under 600 per second
  G->>G: verify Ed25519 ticket locally
  G->>R: last 200 messages for shard 117
  R-->>G: pages from the pool
  G-->>C: replay batch, then live frames 4 per second
```

**Rehearsal results (five weeks later):** 10M synthetic sockets on 300 pods. Killing 10 pods (333,000 sockets): all reconnected in about 6 s, handshake p99 140 ms. Dropping every socket in one region at once (5M): reconnects spread over about 60 s by jitter and `Retry-After`, peaking at 180,000 a second (the admission cap, 300 pods × 600), handshake p99 220 ms, no second-order GC, and zero calls to `auth-svc`. Separately, 30M synthetic video sessions held 32 Tbit/s split across the three CDNs, with steering keeping each under its 90% cap.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why three CDNs? One good CDN with a big contract is simpler.

*Asked by Damini, who negotiated all three contracts.*

**Reasoning and trade-offs:** One CDN's bad day becomes yours. In June 2021, a valid customer configuration change triggered a latent bug at Fastly and about 85% of its network returned errors; it detected the problem within a minute and recovered 95% of the network in 49 minutes. Forty-nine minutes is most of a kabaddi final. With player-side Content Steering, a degraded CDN loses its share within one steering TTL (60 s here), as CDN-A did in one metro at 20:41. Three CDNs also mean three commits whose sum (42 Tbit/s) is larger than any one provider would reserve for one customer on one night. The costs: three contracts and commits, three sets of edge rules to keep identical, three log formats, and a steering service that is now critical. Configuration drift between CDNs is the classic multi-CDN bug. **When the alternative wins:** one CDN wins below the scale where commits buy you priority and capacity, and for VOD-heavy catalogues where an hour of degraded delivery can be absorbed by caches and retries.

### Q2. Why was a 5-second silence timeout wrong? Fast detection feels like good engineering.

*Asked by Murali, who wants the answer written into the client team's guidelines.*

**Reasoning and trade-offs:** A silence timeout bets that silence means death. It must exceed the worst server pause you tolerate plus one ping interval, or a living server is declared dead by every client at once. Five seconds was shorter than one bad GC pause, so one pause turned 60,000 healthy-but-quiet sockets into 60,000 reconnects, and fixed 1-second retries made them arrive in lockstep. The longer timeout costs something: a client on a genuinely dead connection takes up to 25 s to notice. Pings every 10 s make "silence" meaningful, jitter spreads the reconnects, and `Retry-After` lets the server set the pace. **When the alternative wins:** a short timeout is right when the server can't pause (no stop-the-world runtime, small state) and reconnects are cheap, such as a stateless notification stream with a few thousand clients, or a trading terminal where seconds of silence are themselves dangerous and the fleet is sized for a full reconnect.

### Q3. Why do LL-HLS URLs keep the query string in the cache key, after Chapter 2 taught us to strip it?

*Asked by Pavitra. Notebook page 189: "Same query string, opposite rule?"*

**Reasoning and trade-offs:** The rule was never "strip query strings". It was "the cache key contains exactly what changes the response, and nothing else". In Chapter 2, `?t=` was a per-user token: it changed nothing about the segment bytes, so including it split the cache into one copy per viewer. In LL-HLS, `_HLS_msn=4812&_HLS_part=2` asks for a specific future version of the playlist, and the server blocks until that version exists. Strip it, and every player gets whatever playlist was cached first, which is stale, and players stall or skip. With them in the key, viewers asking for the same part share one cached response per edge, and coalescing collapses the misses. The cost: more short-lived cache entries. **When the alternative wins:** strip a parameter when it doesn't change the bytes: tokens, analytics tags, session ids. Keep it when it selects different content, such as a part number, a byte range or a language.

### Q4. Why drop 1080p at a final? People bought big TVs for this.

*Asked by Gokul, who had promised the commissioner "full HD".*

**Reasoning and trade-offs:** At 26.8M viewers, the full ladder averages 1.5 Mbit/s, which is 40.2 Tbit/s, against 42 Tbit/s of CDN commits: 96% before a single surge. Dropping 1080p brings the average to 1.2 Mbit/s and saves 8.0 Tbit/s, leaving room for steering to move a whole CDN's share if it fails. A crisp 720p final beats a 1080p one that rebuffers at the raid, and rebuffering is what viewers remember. The cost: TV viewers see a softer picture, and partners notice. **When the alternative wins:** keep the full ladder when commits have real headroom, say 30% or more above the planned peak, or when the audience is small and TV-heavy, such as a premium pay-per-view event.

## 7 · The cliffhanger

**Sunday, 21:44. The operations room.**

Final whistle: Mysuru Mavericks by three. Nobody in the operations room cheers until Murali says "Hold steady", and then everybody does.

The wall screen shows the night's last panel:

```plaintext
Final, 21:44 · live
  concurrent       26.8M     start success 99.4%   rebuffer 0.8%
  egress           32.2 Tbit/s (A 14.1 · B 11.0 · C 7.1)
  chat connected   97.2%     auth-svc 0.9× capacity
  dl.chitra.app    object-storage egress 1.9 Gbit/s   owner: —
```

Pavitra reads it twice. Start success 99.4% is under the 99.5% SLO; she notes that. Then the last line: `dl.chitra.app`, a host she has never seen on a dashboard. Progressive MP4 straight from object storage, 1.9 Gbit/s, on a night nobody was downloading anything. Owner: empty. Page 194: *"Who owns dl.chitra.app? Why is it busy during a live match?"*

On the league's stage, Gokul takes the microphone next to the commissioner. "Three more seasons," he announces. "Every match. Live. On Chitra." The hall roars.

Damini, in the stadium corridor, sends one line to the team channel: "Post-mortem on Wednesday. Bring the graphs."

**→ Next: [Chapter 6 · The path nobody owned](#sc-s2-c6)**

## The maths, step by step

**1. Viewers.** 5.8M (LL-HLS) + 21.0M (standard) = **26.8M**.

**2. Edge requests.** LL-HLS: one part and one blocking playlist request a second: 5.8M × 2 = **11.6M/s**. Standard HLS: one segment and one playlist per 6 s: 21.0M × 2 ÷ 6 = **7.0M/s**. Total **18.6M/s**. Per LL-HLS viewer per minute: 60 parts + 60 playlists = **120 requests**.

**3. Chitra-side requests.** Steering 26.8M ÷ 60 = 446,667 (447K). Beacons 26.8M ÷ 30 = 893,333 (893K). Token refresh 26.8M ÷ 600 = 44,667 (44.7K). Sum: 447 + 893 + 250 + 300 + 120 + 44.7 = **2,054.7K, about 2.1M/s**. Writes (beacons, reactions, chat): 893 + 250 + 120 = 1,263K = **61%**; reads 39%.

**4. Egress.** Full ladder 26.8M × 1.5 Mbit/s = **40.2 Tbit/s**. With 1080p shed, 26.8M × 1.2 = 32.16, about **32.2 Tbit/s**. Commits 18 + 14 + 10 = 42 Tbit/s; 40.2 ÷ 42 = **96%**, which is why L1 was planned. Saving: 26.8M × 0.3 = **8.0 Tbit/s**. At kickoff: 22.4M × 1.2 = **26.9 Tbit/s**.

**5. Origin.** Per shield, LL-HLS: 5 rungs × (1 part + 1 playlist) a second = 10/s. Standard: 5 × 2 ÷ 6 = 1.7/s. Sum 11.7/s × 6 shields = **70 RPS**. 26.8M viewers become 70 origin requests a second: that is what shields and coalescing buy.

**6. Chat fan-out.** 9.0M sockets × 20 messages a second = 180M deliveries a second, in 4 frames a second = **36M frames a second**, or 240,000 frames a second per pod. Bandwidth: 180M × 120 bytes = 21.6 GB/s = **173 Gbit/s**. Unsampled it would be 120,000 × 9.0M = about **1.08 trillion** deliveries a second.

**7. The storm.** Pause 9.8 s; timeout 5 s, so clients leave at 21:12:38 + 5 = 21:12:43. One pod: 60,000 clients × 1 a second = **60,000 handshakes a second**. Twelve pods: 12 × 60,000 = **720,000 sockets**, at 1 a second = 720,000 handshakes a second.

**8. auth-svc.** 44,700 + 720,000 + 720,000 = 1,484,700; half fail and retry once: 742,350, about 742,000. Total **2,226,700**; ÷ 400,000 = **5.6× capacity**.

**9. Black screens.** Tokens due in 4 minutes: 26.8M × 4 ÷ 10 = 10.7M. One in ten failed every attempt: **1.07M = 4%** of 26.8M.

**10. Phase A reconnects.** 720,000 over a uniform 0–30 s: 720,000 ÷ 30 = **24,000 a second**. Admission: 138 healthy pods × 2,000 = **276,000 a second**. Comfortably absorbed.

**11. Phase B fleet.** 300 pods × 30,000 = **9.0M sockets**. Admission cap 300 × 600 = **180,000 a second**. A region's 5M sockets: at the cap, 5,000,000 ÷ 180,000 = **28 s** minimum to rejoin; jitter spread it over about 60 s.

**12. Kickoff joins without in-memory replay.** 9M joins ÷ 120 s = **75,000 Redis replay reads a second**, which is why Raghunath wanted rings in memory.

**13. CDN-C at 21:30.** 9.3 Tbit/s ÷ 10 = **93%** of commit, over the 90% trigger for L2.

**14. Cost (illustrative).** Normal month $11M; event extra $3.2M; the night's share of the month's bill is about $3.2M + $11M ÷ 30 ≈ **$3.57M (illustrative)**.

## In plain English

Picture a stadium with 150 turnstiles. Each turnstile has a little light that blinks every second to say "I'm working". The fans have been told: if your turnstile's light goes dark for five seconds, it's broken, so run to another gate, and keep running every second until you get in. One turnstile jams for ten seconds. Its 60,000 fans see the light go dark, all at the same moment, and all sprint to the neighbouring gates. Those gates, swamped, jam too. Their fans sprint. And because every gate checks tickets by phoning the same ticket office, the phone lines jam, and people inside who just need a re-stamp to stay in their seats get thrown out.

Where the analogy breaks: fans can see the queue and choose to wait; phones can't see anything. That is why the server has to tell them when to come back (`Retry-After`), why each phone must wait a random time first, and why the ticket check must happen at the gate itself, without a phone call.

## Edge cases and exceptions

- **Off-heap memory still runs out.** Direct buffers live outside the collector, so leaks there are invisible to GC metrics. The page pool needs its own gauge and a hard maximum, and pods need memory limits that include it.
- **Jitter delays honest reconnects.** A phone switching networks may wait 5 s plus backoff to rejoin.
- **Local ticket validation can't see revocations instantly.** A banned user's ticket is valid until it expires (10 minutes). Bans are pushed to gateways as a deny-list, and tickets stay short.
- **Token grace widens the theft window.** Accepting tokens 15 minutes past expiry helped on the night, but it must be time-boxed and removed, or it becomes a permanent hole.
- **Steering is only as fast as its TTL.** A 60 s TTL means up to a minute on a failing CDN. Players' own error fallback should move to another Pathway, never to an origin or storage directly.
- **Kubernetes drains have a deadline.** Draining 30,000 sockets gracefully takes longer than a short termination grace period (by default about 30 s; check your platform). Gateways need a longer grace period and a pre-stop hook that stops accepting first.
- **Sampling hides content.** Moderation must run before sampling, not after, or a harmful message that wasn't sampled is never reviewed.
- **The 99.4% start success missed the 99.5% SLO.** Phase A saved the night but spent the month's live-start budget.

## How to use this in an interview

This chapter is the "design live streaming with chat" question, and the part that separates candidates is the second half: connections, pauses and reconnects.

**Things to say:**

1. "Live video and live chat scale differently. Video is cacheable bytes: CDNs, shields and coalescing turn 26.8M viewers into about 70 origin requests a second. Chat is state: every viewer is an open connection."
2. "I'll plan degradation before the event: ladder rungs, chat sampling rates, slow mode, each with a trigger and an owner."
3. "Clients reconnect with a random first delay and full jitter, honour `Retry-After`, and use a silence timeout longer than the worst pause I'll tolerate."
4. "No shared dependency between chat and video. Chat tickets are validated locally; video tokens have their own service and pool."
5. "Connection servers get small heaps, a low-pause collector and bounded off-heap buffers, and I alert on any full pause."

| Red flag | Strong answer |
|---|---|
| "One chat room, broadcast every message to every viewer." | "Shard the room, sample to what people can read, batch frames, and subscribe each gateway only to the shards it serves." |
| "Clients retry every second until they reconnect." | "Random 0–5 s first, then exponential with full jitter to a cap, and the server can push back with `Retry-After`." |
| "The gateway calls the auth service on each connect." | "Signed tickets validated at the gateway, so a reconnect storm costs zero auth calls, and auth has per-caller bulkheads." |

**Bar-raiser follow-up:** *"A whole region's chat fleet loses power during the super raid: 4.5M sockets drop at once. Walk me through the next two minutes."*

**Answer:** Clients notice within the silence timeout (25 s, or sooner on a TCP reset), wait a random 0–5 s, and try the global hostname, which now resolves to the healthy region. Admission there is capped at 600 handshakes a second per pod; with 150 healthy pods that is 90,000 a second, so 4.5M sockets take at least 50 s, and `Retry-After` spreads them over a minute or two. Handshakes cost no auth calls, so video is untouched. The surviving pods carry 60,000 sockets each, so the fleet is pre-sized at 2× for exactly this, and sampling drops to 5 a second automatically when a region is lost. Replays come from the surviving pods' rings, and gaps backfill from the chat store. Chat is thin for two minutes; video never notices.

## Mini-challenges

> **Mini-challenge:** At the peak, 26.8M viewers watch the final. With the full ladder, the average delivered bitrate is 1.5 Mbit/s; with 1080p removed it is 1.2 Mbit/s. The three CDN commits total 42 Tbit/s. How many Tbit/s does shedding 1080p save, and what share of the commits does each option use?

<details><summary>Answer</summary>

Full ladder: 26.8M × 1.5 Mbit/s = 40.2M Mbit/s = **40.2 Tbit/s**. With 1080p shed: 26.8M × 1.2 = **32.16 Tbit/s**, about 32.2. The saving is 26.8M × (1.5 − 1.2) = 26.8M × 0.3 = **8.0 Tbit/s**. Against 42 Tbit/s of commits, the full ladder uses 40.2 ÷ 42 = **96%**, leaving almost nothing for a surge or for steering to move a failing CDN's share. The shed ladder uses 32.2 ÷ 42 = **77%**, leaving about 10 Tbit/s of headroom, enough to absorb the loss of CDN-C (10 Tbit/s committed) in a pinch. That is why L1 was planned before kickoff, not triggered during the match.

</details>

> **Mini-challenge:** After Phase A, 720,000 disconnected chat clients each pick their first reconnect delay uniformly at random between 0 and 30 seconds. What is the average arrival rate of handshakes? If 138 healthy pods each admit 2,000 handshakes a second, how much headroom is there, and what would the rate have been with the old rule (all at once, then every second)?

<details><summary>Answer</summary>

A uniform delay over 30 s spreads 720,000 clients evenly: 720,000 ÷ 30 = **24,000 handshakes a second** on average. Admission capacity is 138 × 2,000 = **276,000 a second**, so arrivals use about 9% of it, an 11-fold margin. Random arrivals bunch a little, but even a second with double the average (48,000) is far under the cap. With the old rule, all 720,000 arrived within about one second of the timeout and then every second after that: **720,000 a second**, 2.6 times the admission capacity and 1.8 times `auth-svc`'s ceiling on its own. Same clients, same work, spread over 30 seconds instead of one. Jitter costs some users up to 30 s of waiting; it saves everyone else.

</details>

> **Mini-challenge:** An LL-HLS player uses 1-second parts. Each second it fetches one part and makes one blocking playlist reload. How many requests does one viewer make per minute? For 5.8M LL-HLS viewers, what is the edge request rate, and how does it compare with 5.8M viewers on standard HLS with 6-second segments?

<details><summary>Answer</summary>

Per second, one part plus one playlist = 2 requests, so per minute 2 × 60 = **120 requests** per viewer. For 5.8M viewers: 5.8M × 2 = **11.6M requests a second** at the edge. On standard HLS, each viewer makes one segment request and one playlist refresh every 6 s: 2 ÷ 6 = 0.33 a second, so 5.8M × 0.33 = about **1.93M a second**, or 20 a minute per viewer. Low latency costs 6 times the request rate for the same audience, even though the bytes are about the same (the same media, cut finer). That is why LL-HLS is reserved for the app, where low latency matters for chat and reactions, and why playlist caching with `_HLS_msn` in the key and edge coalescing are not optional.

</details>

## Check your understanding

1. **What is a humongous object in G1, and why did the replay rings create so many?**

<details><summary>Answer</summary>

An object at least half a G1 region in size. It is allocated in contiguous old-generation regions and is expensive to reclaim. The rings grew by doubling a single `byte[]`, so during the surge every ring allocated 4 MB and 8 MB arrays, which were humongous at 8 MB regions, and abandoned the old ones as humongous garbage.

</details>

2. **What do `_HLS_msn` and `_HLS_part` do, and why must they stay in the cache key?**

<details><summary>Answer</summary>

They name the media sequence number and part the client wants, and the server holds the playlist request until that part exists (blocking playlist reload). Different values mean different playlist versions. Strip them and the edge serves whichever version it cached first, so players get stale playlists.

</details>

3. **What would have happened if the silence timeout had been 25 seconds, with pings every 10 seconds, on the night?**

<details><summary>Answer</summary>

The 9.8-second pause would have been shorter than the timeout, so clients on pod 087 would have stayed connected, seen a 10-second gap in chat, and resumed. No reconnect storm, no cascade to 11 more pods, no auth saturation, and no black screens. The pause would have been a blip on a GC dashboard.

</details>

4. **What happens if the steering manifest's TTL is 10 minutes instead of 60 seconds when CDN-A degrades?**

<details><summary>Answer</summary>

Players keep using CDN-A's Pathway for up to 10 minutes after it starts failing, relying only on their own error handling. In the affected metro, start failures and rebuffering would have run for minutes instead of one, and a full CDN outage would have cost most of a half of kabaddi.

</details>

5. **Chat handshakes: call `auth-svc` each time, or validate a signed ticket locally? Choose and justify.**

<details><summary>Answer</summary>

Validate locally. A reconnect storm then costs zero calls to a shared service, and a chat failure can't reach video. The price is slower revocation (a ticket lives 10 minutes), handled with a pushed deny-list and short expiries. Call the auth service only when revocation must be instant and connection churn is low.

</details>

6. **During the final, CDN-C hits 93% of its commit. Shed 720p for everyone, or only for CDN-C's viewers? Choose and justify.**

<details><summary>Answer</summary>

Only CDN-C's viewers. The problem is one CDN's commit, not total capacity, so a per-CDN rung fixes it while A and B viewers keep 720p. Steering can also shift share away from C. Shed globally only when total egress is near the sum of all commits.

</details>

7. **300 pods each admit 600 handshakes a second. How long, at minimum, to reconnect 5M sockets?**

<details><summary>Answer</summary>

Admission capacity is 300 × 600 = 180,000 handshakes a second. 5,000,000 ÷ 180,000 = **27.8 seconds** at the very least. In the rehearsal, jitter and `Retry-After` spread it over about 60 seconds, with the peak at the cap.

</details>

8. **9.0M chat viewers receive 20 messages a second, about 120 bytes each. What is the chat egress in Gbit/s?**

<details><summary>Answer</summary>

9.0M × 20 = 180M messages a second. 180M × 120 bytes = 21.6 GB/s. × 8 = **172.8 Gbit/s**, about 173. Large, but about 0.5% of the video egress. Sampling to 5 a second cuts it to about 43 Gbit/s.

</details>

## Key takeaways

- Live video scales by caching identical bytes; live chat scales by managing connections. Design them as two systems that share nothing critical.
- A stop-the-world pause in a connection server is an outage multiplier. Keep heaps small, buffers bounded and off-heap, and pauses short, and alert on any full pause.
- The client's timeout and retry policy are part of the server's capacity plan: random first delay, full jitter, a cap, and `Retry-After`.
- Shared dependencies turn small failures into big ones. Validate tickets locally and bulkhead what must survive.
- Plan degradation before the event: ladder rungs, sampling and slow mode, each with a trigger and an owner.
- The cache key contains what changes the response: strip tokens, keep `_HLS_msn`.
- Rehearse the surge, not just the steady state.

## What next?

- **Next:** [Chapter 6 · The path nobody owned](#sc-s2-c6)
- **Deep dive:**
  - [Every gateway deploy triggers a reconnect storm](#perf-m08/h-q362-every-gateway-deploy-triggers-a-reconnect-storm)
  - [Live manifests with a 2-second TTL hammer the origin](#perf-m02/h-q84-live-manifests-with-a-2-second-ttl-hammer-the-origin)
  - [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets)
  - [Worked estimate: live comments and WebSocket connections](#sd-numbers/h-worked-estimate-3-live-comments-and-websocket-connections)
- **Challenge the team:**
  - The chat sampler decides which messages 9 million people see. Who should own its rules: engineering, trust and safety, or the league?
  - If the next final expects 40M viewers and the CDN commits can't grow, which rung of the shed ladder would you make permanent, and what would you tell the league?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 4 · Tvara Exchange](#sc-s4-c1) · [Season 5 · Kosh](#sc-s5-c1) · [Series map](#sc-story)

## Sources

- Apple, HLS Authoring Specification for Apple Devices (segment, IDR and LL-HLS part rules): https://developer.apple.com/documentation/http-live-streaming/hls-authoring-specification-for-apple-devices
- HLS second edition draft (EXT-X-PART, blocking reload, preload hints, Content Steering): https://datatracker.ietf.org/doc/html/draft-pantos-hls-rfc8216bis
- Oracle, G1 garbage collector tuning (Full GC, evacuation failure): https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-garbage-collector-tuning.html
- Oracle, the G1 collector (humongous objects): https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-g1-garbage-collector1.html
- Oracle, the Z garbage collector (JDK 17): https://docs.oracle.com/en/java/javase/17/gctuning/z-garbage-collector1.html
- RFC 6455, The WebSocket Protocol (§7.2.3, reconnect back-off): https://www.rfc-editor.org/rfc/rfc6455
- Redis Pub/Sub and sharded Pub/Sub: https://redis.io/docs/latest/develop/pubsub/
- Discord, "How Discord scaled Elixir to 5,000,000 concurrent users": https://discord.com/blog/how-discord-scaled-elixir-to-5-000-000-concurrent-users
- Fastly, summary of the June 8 outage: https://www.fastly.com/blog/summary-of-june-8-outage
- ICC, Cricket World Cup 2023 broadcast and digital records: https://www.icc-cricket.com/media-releases/biggest-cricket-world-cup-ever-smashes-broadcast-and-digital-records
- Rootconf 2019, scaling Hotstar for 25 million concurrent viewers: https://hasgeek.com/rootconf/2019-pune/sub/scaling-hotstar-com-for-25-million-concurrent-view-MjkchhLMLRkf2E64gJgUGT
- Netflix's Paul v Tyson peak concurrency (NBC New York): https://www.nbcnewyork.com/news/business/money-report/mike-tyson-jake-paul-fight-was-the-most-streamed-sporting-event-ever-netflix-says/
