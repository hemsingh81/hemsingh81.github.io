---
title: Chitra · Ch 5 · Twenty-five million and one pause
track: The Scale Chronicles
date: 2026-12-15
summary: The kabaddi final reaches 26.8 million viewers at once and the video works well. Then one chat server pauses for 9.8 seconds to clean its memory. 60,000 phones reconnect at once, chat loses 720,000 connections, and because of a shared login service, 4% of viewers get a black screen.
---

It's the night of a huge live sports final on Chitra. This chapter shows how a short pause in one chat server can spread to other parts of the system.

## Learning objectives

After reading this page, you'll be able to:

- Describe how low-delay live video reaches millions of viewers.
- Explain how a long memory-cleaning pause can start a reconnect storm.
- Set client retry rules that protect your servers.
- Stop one shared service from spreading a failure.
- Plan how to lower quality on purpose under heavy load.

## In short

Here's the whole chapter in brief. A **garbage collector** frees unused memory, and it may pause the program to do it.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

The Rashtriya Kabaddi League final is Chitra's biggest night. 26.8 million people watch at the same time. The video is sent through three CDNs (networks of servers close to viewers). The app uses LL-HLS (low-latency HLS, video with a short delay). Other devices use standard HLS.

The video plan works. This includes a planned step to remove the 1080p quality level, to stay inside the CDN contracts.

Then comes the 7-point super raid:

- Chat traffic becomes three times bigger.
- On one chat server, the memory used to replay recent messages grows into huge blocks.
- Java's garbage collector (memory cleaner) stops the whole program for 9.8 seconds.
- Its 60,000 phones get nothing for 5 seconds. They think the connection is dead. They reconnect at once, then every second.
- These reconnects push 11 more chat servers into the same pause.
- Chat errors call the login (auth) service. That service also renews video tokens (video passes). So 4% of viewers lose the picture when their pass expires.

The fix on the night: reconnect after random waits and give video tokens extra time. Show fewer chat messages and limit new connections. The fix later: move the message memory outside the garbage collector. Use small memory and a low-pause collector, check chat tickets on the chat server itself, and split the auth service by who is calling.

| Scale card | Value |
|---|---|
| Users | 152M registered, 51M DAU (daily active users) on a normal day |
| Peak | 26.8M viewers at once; 18.6M edge RPS + about 2.1M Chitra-side RPS |
| Data | egress (data sent out) 32.2 Tbit/s at peak; 9.0M chat connections |
| Latency target | glass-to-glass (camera to screen) about 5 s on LL-HLS, about 20 s on standard HLS; chat send-to-screen p95 1.5 s |
| Cost | $11M a month normally, plus $3.2M for the event (illustrative) |

> **Related tracks:** [Scaling WebSockets: the connection is state](#sd-scaling/h-scaling-websockets-the-connection-is-state) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Live streams, a short tour](#sd-case-video/h-deep-dive-9-live-shopping-streams-a-short-tour) · [In-process caches inflate GC pauses](#perf-m09/h-q418-in-process-product-cache-inflates-gc-pauses)

## Words you need

| Word | Simple meaning |
|---|---|
| CDN | Servers around the world that keep copies close to viewers |
| HLS | A way to send video as many small files plus a list of them |
| Playlist (manifest) | The list of video files a player should fetch |
| Token | A signed pass that shows you may watch or connect |
| WebSocket | A connection that stays open, so the server can send at any time |
| Garbage collector (GC) | The part of Java that frees unused memory |
| Stop-the-world pause | The whole program stops while memory is cleaned |
| Heap / off-heap | Memory the collector manages / memory outside it |
| Reconnect storm | Very many clients connect again at the same moment |
| Jitter | A random delay, so clients do not act together |
| Backoff | Waiting longer before each new retry |
| Bulkhead | A separate pool, so one user of a service cannot take it all |
| Load shedding | Dropping less important work on purpose to protect the rest |
| Sampling | Showing only some of the messages |

## Previously on Chitra

Here's a short recap of the busy comment problem.

In the last chapter, the team fixed the busy comment partitions with hour buckets and shards. Kafka became the main event system, and recommendations became two steps.

Then, on a quiet Sunday, Murali saw three numbers on the new `chat-gw` graph during Vasanth's sambar stream:

- 41,200 connections, on a system tested for 40,000;
- a 210 ms memory-cleaning pause at p99;
- 1,900 reconnects a minute after a release.

He opened a ticket. The next morning, Damini announced that Chitra had the rights to the RKL final. 25 million viewers at once were expected.

Fifteen weeks of building followed:

- video upload from the stadium using SRT (a protocol for reliable live video);
- a CMAF packager (cuts video into pieces);
- three CDNs, where the player itself can switch between them;
- a chat fleet of 150 servers.

Raghunath's answer to the ticket was: "Reconnects that replay from Redis will melt Redis. Keep the replay in memory."

## 1 · The scene and the scale numbers

You're in the operations room as the match starts. These are the biggest numbers so far.

**Sunday, 19:58. Year 4, March. The network operations room, HSR Layout.**

One wall has twelve screens. Every desk has a printed plan. Murali's mug ("It's not DNS. (Once it was DNS.)") is next to a half-empty box of Mysore pak.

Raghunath stands at the back with his arms folded, as he once did in a TV broadcast room. "Glass-to-glass," he says. "Everything else is commentary." (The time from camera to screen is what matters.)

Damini is in the stadium in Hyderabad with an earpiece and her plan. Gokul is in the league box with the commissioner. Sharada has brought a second jar for technical debt money (₹1,240). Pavitra's notebook is open at page 176. She has drawn the shed ladder (the steps for lowering quality) as a staircase.

Mysuru Mavericks play Patna Panthers. The match starts at 20:00.

| Metric | Value |
|---|---|
| Registered users / DAU | 152M / 51M on a normal day |
| Peak concurrent viewers | **26.8M** at once: 5.8M on LL-HLS in the app, 21.0M on standard HLS (TVs, web, older phones) |
| Edge RPS | LL-HLS 5.8M × 2 a second (one video part plus one blocking playlist request) = 11.6M. Standard 21.0M × 2 per 6 s = 7.0M. **18.6M** |
| Chitra-side RPS | steering (which CDN to use) 447K (26.8M ÷ 60 s) + QoE beacons (viewing quality reports) 893K (÷ 30 s) + reactions 250K + catalog and API 300K + chat messages in 120K + token refresh 44.7K (÷ 600 s) = **about 2.1M** |
| Read/write ratio | edge 100% reads. Chitra-side 39:61 (beacons, reactions and chat messages are writes) |
| Payload sizes | LL-HLS part about 190 KB at 1.5 Mbit/s. Blocking playlist about 6 KB. Standard 6-s video piece about 1.1 MB. Chat message about 120 bytes on the network |
| Egress | all quality levels: 26.8M × 1.5 Mbit/s = **40.2 Tbit/s**. With 1080p removed: 26.8M × 1.2 = **32.2 Tbit/s**. CDN promised capacity (commits): A 18 + B 14 + C 10 = **42 Tbit/s** |
| Origin | 2 shields (middle cache layers) per CDN. About 11.7 video requests a second per shield. 6 shields, **about 70 RPS**, about 100 with audio |
| Chat | **9.0M WebSockets** on 150 `chat-gw` pods (60,000 each, G1 collector, 48 GB heap). Sampled to 20 messages a second per viewer, sent in 4 groups (frames) a second |
| Data | catalog-v2 2.4 TB over 64 shards. Chat store about 150 GB for the night. Media archive 9.8 PB |
| Latency targets | glass-to-glass about 5 s (LL-HLS), about 20 s (standard). Chat send-to-screen p95 1.5 s. Handshake (connection setup) p99 300 ms. API p99 300 ms |
| SLOs | live start success 99.5%. Rebuffer ratio (time stuck loading) under 1%. Chat connected 99% |
| Team | 420 |
| Monthly cost (illustrative) | **$11M** normal. **$3.2M** extra for the event: CDN commits and servers started early (all illustrative) |

The business goal is on page one of Damini's plan: **no dead air.** (The broadcast must never go blank.) The league has three more seasons to sell. If Chitra streams this final cleanly, it gets every match.

The numbers are not made up out of nothing:

- Hotstar's engineers described streaming to 25.3 million viewers at once in 2019.
- The 2023 Cricket World Cup final had 59 million viewers at once at the peak on Disney+ Hotstar.
- Netflix reported 65 million streams at once for a boxing event in November 2024, and people complained about buffering.

The lesson: live peaks do not forgive mistakes. You cannot add servers automatically during a big match moment. You add them early and you practise.

## 2 · The architecture before it breaks

This shows the video path and the chat path built for tonight.

Fifteen weeks of work, all for tonight.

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

1. Two video encoders in the stadium send the same SRT feed to `live-ingest` in two regions, as a backup. `live-packager` cuts CMAF fragments. For LL-HLS these are 4-second pieces made of 1-second parts. For standard HLS they are 6-second pieces. CMAF is a strict form of the MP4 format. The video is stored once and can be listed by more than one playlist (check the current spec for the exact rules).
2. App players use LL-HLS. Each second, a player fetches the next part and makes a **blocking playlist reload**. It adds `_HLS_msn` and `_HLS_part` to the URL. The server holds the request until that part exists. `EXT-X-PRELOAD-HINT` lets players ask for a part before it is ready. Part target 1 s, `PART-HOLD-BACK=3.0`, `CAN-BLOCK-RELOAD=YES`.
3. TVs, browsers and older phones use standard HLS: one 6-second piece and one playlist refresh every 6 s.
4. The main playlist contains `EXT-X-CONTENT-STEERING`, which sends players to `steering-svc`. Every 60 s, each player reads a file that ranks the Pathways (one per CDN). The ranking uses quality reports for each CDN and internet provider.
5. The shed ladder is planned:
   - **L0:** full quality.
   - **L1:** no 1080p.
   - **L2:** no 720p on one CDN.
   - **L3:** audio plus 240p for new viewers.

   Full quality would need 40.2 Tbit/s of the 42 Tbit/s committed (96%). So L1 starts when the match starts, on purpose.

**The chat path:**

1. The app opens `wss://chat.chitra.app`. The load balancer sends it to one of 150 `chat-gw` pods (Java with Netty, G1 collector, 48 GB heap, 60,000 connections each).
2. The handshake (connection setup) carries the session token. `chat-gw` checks it by calling `auth-svc`. The same service renews video tokens every 10 minutes.
3. The chat room is split into 256 shards, `rkl-final:{0..255}`. Each is a channel on `chat-bus` (Redis sharded Pub/Sub). Each connection joins one shard.
4. When someone joins, `chat-gw` sends the last 200 messages from a `ReplayRing` kept in the server's memory for that shard. So 9 million joins at the start do not become 9 million Redis reads.
5. A sampler per room passes 20 messages a second to each viewer, sent in 4 WebSocket frames a second.

**The client rules,** added by the mobile team after complaints in Chapter 4 ("chat feels laggy after a deploy"):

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

And the server's replay buffer. This was Raghunath's answer to the Chapter 4 ticket:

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

Each time the buffer grows, Java creates a new block twice as large and throws away the old one. In G1 (the garbage collector), memory is split into regions. An object of at least half a region is "humongous" (very large).

It is stored in regions next to each other in the old generation (the area for long-lived data), and it is expensive to free. With this fleet's 8 MB regions (a scenario setting), every block of 4 MB or more is humongous.

## 3 · The mistake and the war room

The match is on. Look for the one shared service that joins two teams' choices.

### The mistake

Two teams made two decisions, carefully and for good reasons. One shared service connected them.

**Raghunath** put the replay buffers in the heap. Without them, the match start would mean 9 million joins asking Redis for replays in about two minutes. That is about 75,000 heavy reads a second.

The practice run used 40% of the expected load. It showed G1 p99 pauses of 240 ms, which was within the limit. But it used a steady chat rate, never a sudden jump. So the buffers never grew, and no humongous block was created under load.

**The mobile team** released a 5-second silence timeout and retries every 1 second after Chapter 4. Chat had "frozen" for 20 seconds after releases. Nobody asked what the server would see if 60,000 clients noticed the same silence at once.

Nothing in the system stopped this:

- `auth-svc` handled both chat connections and video token renewal from one shared pool, with no limit per caller.
- When the chat client saw any error that looked like a login error, it asked for a whole new session.
- The only full-size practice was for video. There was none for chat with a sudden surge.

### Live incident timeline

| Time | Event |
|---|---|
| 20:00:00 | Match starts. 22.4M viewers at once. Shed level L1 (1080p removed) as planned. Egress 26.9 Tbit/s. |
| 20:41:10 | CDN-A has problems in one city area. Steering moves 20% of its share to CDN-B within 60 s. Start success 99.7%. |
| 21:12:05 | **The 7-point super raid.** 26.8M viewers at once. Incoming chat rises from 40,000/s to 120,000/s in 8 seconds. |
| 21:12:31 | `chat-gw-087`: `To-space exhausted`, then `(Evacuation Failure)`. The collector ran out of free space. |
| 21:12:38 | `chat-gw-087`: `Pause Full (G1 Compaction Pause)` begins. It lasts **9,812 ms**. |
| 21:12:43 | The 60,000 clients on pod 087 reach the 5-s silence timeout. They reconnect at once, then every second. |
| 21:13:10 | Alerts: `auth-svc p99 > 2s` and `chat connected < 95%`. `auth-svc` is at its limit of 400,000 requests/s. |
| 21:13:20 | Pods 091 and 112 enter Full GC. The cause: new connections plus replay copies for 60,000 joiners each. |
| 21:13–21:16 | 11 more pods pause in total. **720,000 connections dropped.** |
| 21:14:00 | Chat errors trigger new session requests. Video token renewal fails for 4% of viewers. The CDN edges reply 403 (forbidden) when tokens expire: black screens. |
| 21:15:00 | **The CEO steps in.** Gokul, from the league box: "The commissioner's daughter has a spinning wheel. Amma has a spinning wheel. Is it buffering? Then it's broken." |
| 21:16:00 | Phase A begins. A remote setting adds random reconnect delay of 0–30 s. Chat errors stop asking for a new session. |
| 21:17:00 | Edge token grace: tokens are accepted up to 15 min after they expire. |
| 21:18:00 | Chat sampler goes from 20 to 5 messages a second per viewer. |
| 21:19:00 | New connections limited to 2,000/s per pod, with `Retry-After` (come back later). Paused pods are emptied and restarted. |
| 21:24:00 | Murali: "Good news: chat is no longer toxic. Bad news: it's no longer anything." |
| 21:27:00 | Chat connected 97%. Video token errors 0.1%. |
| 21:30:00 | Shed level L2 for CDN-C, at 93% of its commit: 720p removed for its viewers. |
| 21:44:00 | Match ends. Mavericks win by 3. The peak was handled. Egress 32.2 Tbit/s. |

**Customer impact:**

- Up to 720,000 chat users lost connection for up to 15 minutes.
- About 1.07M viewers (4%) had black screens for up to 3 minutes.
- Video never fully stopped, and no CDN or packager failed.

### The war room

```plaintext
#inc-rkl-final-live (call open since 19:30)

[PagerDuty] TRIGGERED  P1  auth-svc
  alert:    auth-svc p99 > 2s for 1m        value: 6.4 s
  related:  chat connected < 95% (94.1%)    chat-gw-087 not ready
  impact:   live event rkl-final, 26.8M concurrent
  assigned: murali.gowda (IC), sharada.pillai, raghunath.s

murali.gowda      21:13  I am the incident lead. Video first, chat second.
                         What is auth-svc doing?
sharada.pillai    21:13  400k/s and flat. That's its limit. Callers: mostly chat-gw
                         connections and /session/refresh. Video refresh is waiting.
raghunath.s       21:13  087 logged a Full GC. 9.8 seconds. In TV we call that dead
                         air, and we'd already be on the backup transmitter.
pavitra.joshi     21:14  Client data: disconnect reason silence_timeout, 96%.
                         They all acted 5 s after 087 stopped sending.
murali.gowda      21:14  So one pod paused, its clients all rushed back, and the rush
                         is pausing the next pods. How many?
pavitra.joshi     21:14  091 and 112 now. New connections 720k/s at the LB.
damini.kapoor     21:15  The broadcast truck says video is fine. The box says black
                         screens. Which is it?
murali.gowda      21:15  Both. 4% of video tokens can't renew because auth is full of
                         chat. Those players get 403 when the token ends. Sharada:
                         edge grace.
gokul.sharma      21:15  The commissioner's daughter has a spinning wheel. Amma has a
                         spinning wheel. Is it buffering? Then it's broken.
murali.gowda      21:16  Gokul, it's a black screen, not buffering. It's 4%, and it
                         will be fixed in 3 minutes. Please don't refresh anything.
sharada.pillai    21:16  Remote setting sent: reconnect jitter 0-30s, chat errors no
                         longer ask for a new session. Edge token grace next.
raghunath.s       21:18  Sampler to 5/s. Nobody can read 20 a second during a raid.
murali.gowda      21:19  LB limit: 2,000 new connections/s per pod with Retry-After.
                         Empty and restart the paused pods, one group at a time.
murali.gowda      21:24  Good news: chat is no longer toxic. Bad news: it's no longer
                         anything.
damini.kapoor     21:27  The plan: 17 minutes left, then the trophy. Will chat work
                         for the trophy?
murali.gowda      21:27  97% connected. It will work. Few messages, but working.
```

## 4 · Live debugging

The team works from logs and graphs while the match runs. A test on Monday adds proof.

Graphs first, opinions later, even with 26.8 million viewers. These are the steps from the night, plus one test on Monday.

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

This matches what G1's documents describe:

1. A normal cleanup ran out of free space to copy live objects into (`To-space exhausted`, `Evacuation Failure`).
2. So G1 fell back to a **Full GC**. It stops the whole program and compacts (packs together) all the memory. The documents warn it "might be very slow".
3. For 9.8 seconds, pod 087 sent nothing and answered no pings (health checks).

### Step 2 · Why did the clients leave?

```plaintext
chat client telemetry · disconnect reasons · 21:12:40-21:13:40
  silence_timeout       96.1%    fired at pause start + 5.0 s (p50), + 5.2 s (p99)
  server_close           2.4%
  network_change         1.5%
  pods: 087 (first), then 091, 112, 064, 133, 018, 101, 076, 149, 022, 097, 055
  reconnect attempts per client in first 60 s:  p50 9, p99 31
```

Every client on pod 087 decided its connection was dead at the same moment, 5 seconds after the last message. Then each retried every second. A pause the system could survive became 60,000 new connections a second.

### Step 3 · The load balancer and auth-svc

```plaintext
chat LB · new WebSocket handshakes/s
  21:12:00   60,000     (normal churn)
  21:13:00   410,000
  21:14:00   720,000    -> 503 from upstream auth check: 46%

auth-svc · 21:14 · capacity 400,000 req/s (one shared pool)
  p50 1.8 s   p99 6.4 s   rejected 44%
```

Every new connection called `auth-svc` to check the session. Every login error on the client also sent `POST /session/refresh` to the same service. Video token renewal shared that pool.

### Step 4 · What filled the heap?

A heap histogram (a count of what is using memory) from pod 091, taken during its pause. It counts all objects, not only live ones.

```plaintext
 num   #instances    #bytes        class name
   1       5,212     19.4 GB       [B  (allocated in ReplayRing.grow)
   2   2,870,114      3.1 GB       [B  (Netty pooled buffers)
   3     612,001      1.7 GB       io.netty.channel.socket.nio.NioSocketChannel
   4     540,233      0.9 GB       chitra.chat.Session
 ...
 old generation 31.8 GB, of which ReplayRing.grow arrays 61%
```

During the raid, there were three times more messages, and they were bigger because of many reactions. Every buffer doubled: 1, 2, 4, 8 MB. From 4 MB up, each new block was humongous, and each old one became humongous rubbish.

Then 60,000 reconnects each asked for a copy of the last 200 messages, and the next pods failed.

### Step 5 · Proof by replay (Monday, 11:00)

On Monday, the performance team played the recorded traffic jump, plus 60,000 reconnects, against one test pod.

```plaintext
replay: rkl-final 21:11:30-21:14:00 message log + reconnect burst, one pod, 60,000 sockets
  G1, 48 GB, rings in heap        Full GC at 9.1 s into the surge (9,420 ms pause)
  G1, 48 GB, rings off-heap       no Full GC; max pause 140 ms
  ZGC, 12 GB, rings off-heap      max GC pause 0.4 ms; max stall 3 ms (incl. time to safepoint)
```

> **Wait, why this?** *"Why not just tune G1? Raise the reserve, change the region size, give it more heap. Switching collectors on a chat fleet sounds scarier than a config change."* — Pavitra, on Monday
>
> **Reasoning and trade-offs** (Raghunath):
> - **What tuning can do.** You can raise G1's reserve so copying fails less often. You can make regions bigger, so fewer blocks are humongous. You can set a pause goal, but it is only a hint, not a promise. None of this changes the real problem. A large heap full of large, long-lived blocks will one day need a stop-the-world cleanup. The bigger the heap, the longer it takes.
> - **Latency.** (delay) ZGC (another Java collector) does its heavy work while the program keeps running. Its pauses stay under about a millisecond, whatever the heap size. Clients judge this server by silence, so the worst pause matters more than the average.
> - **Throughput and cost.** This kind of collector uses CPU at the same time as the program. So each pod does less work per CPU core. Chitra pays for that with 300 smaller pods instead of 150 big ones. That also limits damage: a bad pod now drops 30,000 connections, not 60,000.
> - **Operational complexity.** A new collector needs new graphs and brings new failure types (the program must wait when the collector cannot keep up). It also needs a Java upgrade. Use generational ZGC on a current JDK (Java kit), and check your JDK's documents for the modes it offers.
> - **The real fix is the data.** Moving buffers off-heap removes the humongous blocks with any collector. Changing the collector is the second layer, not the first.
> - **When the alternative wins:** a tuned G1 is better for services that care about total work done. Examples are batch jobs, data pipelines and video conversion control. A 200 ms pause hurts nobody there, and the saved CPU is real money.

### Red herring: CDN-A's metro degradation

A red herring is a clue that looks important but is not the cause. CDN-A's graph was still amber (warning) at 21:13 because of a city-area problem at 20:41.

```plaintext
CDN-A · metro M3 · 20:40-21:20
  5xx at edge      0.4% (20:40) -> 3.1% (20:41) -> 0.6% (20:42, after steering)
  share of viewers 32% -> 25.6% (steering moved 20% of A's share to B)
  start success    99.7% all window; no step change at 21:12
black-screen sessions by CDN at 21:14:   A 40%  B 32%  C 28%  (matches traffic share)
```

It started 31 minutes earlier. Steering handled it in 60 seconds. The black screens were spread across all three CDNs, in line with their share of traffic. **Ruled out.**

### Red herring: the catalog-v2 dual-write

The move to `catalog-v2` switched reads and writes two weeks earlier. The old database still received a copy of every write (dual-write), so the team could go back. It was the newest change, so Sharada checked it.

```plaintext
catalog-v2 · 21:00-21:20
  read p99              11 ms (unchanged)
  dual-write lag p99    40 ms
  shadow-read mismatch  0.002% (none on live-event rows)
```

The graphs were flat. **Ruled out.**

### Red herring: "it's a DDoS"

720,000 new connections a second looks like an attack (DDoS, many machines flooding a service). But the source networks looked like Chitra's normal mobile users. Every connection had a valid, recent session from a client that was connected two minutes earlier. **Ruled out.** It was Chitra's own app, doing exactly what it was told.

### The root cause

1. One chat server paused for 9.8 seconds. The cause was replay buffers in the heap growing into humongous blocks during a jump in messages.
2. The client's 5-second silence timeout and 1-second retries turned the pause into a reconnect storm, with everyone at the same time.
3. The storm's memory use pushed 11 more pods into the same pause.
4. The storm's login calls overloaded a service that video also needed.

**Attribution of auth-svc demand at 21:14** (capacity 400,000 requests a second):

| Caller | Requests/s |
|---|---|
| Normal video token renewal (26.8M ÷ 600 s) | 44,700 |
| Chat connection checks (720,000 clients, once a second) | 720,000 |
| New session requests from the chat error handler | 720,000 |
| The SDK retries each failed call once (about 50% of the above fail) | 742,000 |
| **Total** | **2,226,700 (5.6× capacity)** |

Video renewal was only 2% of the demand. In four minutes of overload, about 10.7M tokens were due for renewal (26.8M × 4 ÷ 10). About one in ten failed every try. Those 1.07M players got 403 from the edge.

## 5 · The two-phase fix

Phase A uses only settings changes, as there's little time. Phase B redesigns chat and login checks.

> [!IMPORTANT]
> The client's timeout and retry rules are part of your server design. Add random waits.

### Phase A · Stop the bleeding

There were 32 minutes left. Every change had to be a remote setting or a load balancer rule, not a new release.

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 21:16 | Remote setting: chat reconnects wait a random 0–30 s (full jitter). Chat errors no longer ask for a new session | Chat looks frozen for up to 30 s for some users |
| 21:17 | Edge token grace: accept video tokens up to 15 min after they expire | A stolen token can be used for longer |
| 21:18 | Chat sampler 20 → 5 messages a second per viewer | Less chat during the best moment of the season |
| 21:19 | LB limit: 2,000 new connections a second per pod, else 503 (busy) with `Retry-After` | Some users wait 30–60 s to get back |
| 21:19 | Empty and restart paused pods, one group at a time | 12 pods lose their stored data |
| 21:30 | Shed level L2: remove 720p for viewers on CDN-C (at 93% of its commit) | TV viewers on CDN-C see 540p |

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

"Full jitter" means each client waits a random time between zero and the current maximum wait, not the maximum itself. This spreads retries instead of lining them up (the exact formula differs between articles).

720,000 clients each chose a first wait between 0 and 30 s. So on average 24,000 arrived each second. That is far below the 276,000 a second that 138 healthy pods could accept.

### Phase B · The permanent fix

**Design goals:**

1. A pause on one pod can never create more load than the whole fleet can take.
2. The client never decides alone when to reconnect. The server can always say "later".
3. A chat failure can never stop video.
4. Chat cost grows with what people can read, not with what people send.
5. Every reduction in quality (ladder step, sampling rate, slow mode) has a trigger and an owner.

**1. Smaller heaps, more pods, a low-pause collector.**

- Heap: 48 GB → 12 GB.
- Pods: 150 → 300, with 30,000 connections each.
- Collector: generational ZGC on a current JDK (check your JDK version).
- New alerts: any `Pause Full` on any pod calls someone at once. So does a GC pause p99 above 50 ms for 5 minutes.

**2. Replay rings off-heap, in fixed pages.** No more doubling blocks.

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

The size is fixed, the pages are reused, and no new memory is created while sending messages. During a surge the oldest page is dropped instead of doubling the memory.

**3. The client contract.** (the rules every app must follow)

- Silence timeout is 25 s. The server sends a ping every 10 s, so one late ping does not mean the connection is dead.
- The first reconnect waits a random 0–5 s. This is exactly what RFC 6455 (the WebSocket standard) suggests after an unexpected close.
- Later tries wait longer each time (exponential backoff), with full jitter, up to 60 s.
- Every try obeys `Retry-After`.

**4. Chat tickets, validated locally.** At login, `auth-svc` gives a chat ticket. It is a small piece of data signed with Ed25519 (a digital signature method).

It holds the user id, room permissions and a 10-minute expiry. `chat-gw` has the public keys and checks the ticket itself. So a new connection makes no call to `auth-svc`.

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

`auth-svc` also gets bulkheads: a separate pool and rate limit for each caller. So video token renewal has its own capacity that chat can never use.

**5. Tiered fan-out with sampling.** Fan-out means sending one message to many people. Messages move in this order:

1. chat-ingest receives them.
2. Moderation checks them.
3. A sampler per room lets through 20 messages a second normally, or 5 during a surge.
4. They go to the `chat-bus` shards `rkl-final:{0..255}`.
5. Each `chat-gw` pod subscribes only to the shards its connections use.
6. Messages are sent in 4 groups a second.

The cost of fan-out is messages × viewers, so sampling is the control that matters. Discord hit the same problem years ago. Sending a message to a server group with tens of thousands of online users took one to two seconds. They fixed it by grouping receivers by machine and sending once per machine.

> **Wait, why this?** *"Why sample chat at all? People are typing because they care. Dropping their messages feels like censorship with extra steps."* — Raghunath, in the design review
>
> **Reasoning and trade-offs** (Sharada):
> - **What people can read.** With 120,000 messages a second, nobody reads more than a few a second. Showing 20 a second is already a blur. Showing all is a waterfall. Sampling chooses which blur you see.
> - **Cost.** Fan-out cost is messages × viewers. Full chat to 9 million connections would be 120,000 × 9,000,000 deliveries a second, about a trillion. At 20 a second it is 180 million. At 5, 45 million. Sampling is load shedding done with care.
> - **Fairness and consistency.** Every message is still accepted, checked and saved. The sender always sees their own. Only who else sees it changes. The sampler tries for variety: a limit per user, priority for replies to people you follow, and pinned messages that skip it.
> - **Failure modes.** A bug in the sampler can hide real content. So it has its own measures: pass rate per room, how often users hit their limit, and how many messages moderation flags before and after sampling.
> - **When the alternative wins:** full chat is better in rooms with a few thousand viewers. Every message can be delivered and people really are talking to each other, as in Vasanth's cooking streams.

**6. LL-HLS, kept and hardened.** The video setup worked all night. So Phase B only makes it stronger:

- 4-s pieces, 1-s parts, `PART-HOLD-BACK=3.0` (at least three part lengths), `CAN-BLOCK-RELOAD=YES`, preload hints.
- Parts and pieces never change once created. Live playlists are cached for 1 second (`max-age=1`).
- The cache key (the name a cached copy is stored under) for playlists **includes** `_HLS_msn` and `_HLS_part`.

The last point is Chapter 2's lesson the other way round. There, a per-user token in the URL split the cache for no reason. Here, the URL values name a different version of the playlist. Removing them would serve old playlists.

**7. Steering with caps.** There are three Pathways and the steering file is valid for 60 s. Weights come from quality reports for each CDN and internet provider. No CDN may go above 90% of its commit. At 90%, the steering service moves viewers away before the CDN's own limits do it for you.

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

Each step has a named owner in the plan. To move a step, the owner only has to say so. No meeting is needed.

**9. The migration that didn't make the news.** Two weeks before the final, the `catalog` database moved to `catalog-v2`, with 64 shards split by `video_id`. They used the "expand and contract" method:

1. Write to both.
2. Copy old data (backfill).
3. Compare reads on both in real traffic (shadow reads).
4. Switch reads, then writes.

Stripe's published four-step method is the model. The one dangerous point was the copy job running at the same time as new writes. The design removes that danger:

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

Shadow reads ran for nine days with 0.002% differences. All were in fields being edited at that moment. Nobody outside the team noticed. That is the best result a data move can get.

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

This is how a client reconnects now, when its pod goes away:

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

**Rehearsal results (five weeks later):** the team used 10M fake connections on 300 pods.

- Stopping 10 pods (333,000 connections): all reconnected in about 6 s, handshake p99 140 ms.
- Dropping every connection in one region at once (5M): jitter and `Retry-After` spread the reconnects over about 60 s. The peak was 180,000 a second (the limit, 300 pods × 600). Handshake p99 was 220 ms. There were no further GC pauses and no calls to `auth-svc`.
- Separately, 30M fake video viewers used 32 Tbit/s across the three CDNs, and steering kept each under its 90% limit.

## 6 · Wait, why this? Rapid-fire questions

These questions cover CDNs, timeouts and quality choices.

### Q1. Why three CDNs? One good CDN with a big contract is simpler.

*Asked by Damini, who negotiated all three contracts.*

**Reasoning and trade-offs:** With one CDN, its bad day is your bad day. In June 2021, a normal customer setting change at Fastly set off a hidden bug, and about 85% of its network returned errors.

Fastly found it within a minute and restored 95% of the network in 49 minutes. 49 minutes is most of a kabaddi final.

With Content Steering in the player, a failing CDN loses its share within one steering period (60 s here). That is what happened with CDN-A in one city area at 20:41. Three CDNs also give three commits that add up to 42 Tbit/s.

That is more than one company would reserve for one customer on one night.

The costs:

- three contracts and commits;
- three sets of edge rules that must stay the same;
- three log formats;
- a steering service that is now critical.

Settings slowly becoming different between CDNs is the typical multi-CDN bug.

**When the alternative wins:** one CDN is better when you are too small for commits to buy you priority and capacity. It is also fine for catalogues of recorded video, where caches and retries can absorb an hour of slow delivery.

### Q2. Why was a 5-second silence timeout wrong? Fast detection feels like good engineering.

*Asked by Murali, who wants the answer written into the client team's guidelines.*

**Reasoning and trade-offs:** A silence timeout assumes that silence means the server is dead. It must be longer than the worst server pause you accept, plus one ping interval. If not, every client at once declares a living server dead.

Five seconds was shorter than one bad GC pause. So one pause turned 60,000 healthy but quiet connections into 60,000 reconnects. The 1-second retries made them arrive all together.

The longer timeout has a cost: a client on a really dead connection takes up to 25 s to notice. Pings every 10 s give "silence" a real meaning. Jitter spreads the reconnects. `Retry-After` lets the server set the speed.

**When the alternative wins:** a short timeout is right when the server cannot pause (no stop-the-world runtime, little data in memory) and reconnects are cheap. Examples are a simple notification stream with a few thousand clients, or a trading screen. There, seconds of silence are dangerous, and the fleet is sized for everyone to reconnect.

### Q3. Why do LL-HLS URLs keep the query string in the cache key, after Chapter 2 taught us to strip it?

*Asked by Pavitra. Notebook page 189: "Same query string, opposite rule?"*

**Reasoning and trade-offs:** The rule was never "remove query strings". The rule was "the cache key contains exactly what changes the answer, and nothing else".

- In Chapter 2, `?t=` was a per-user token. It did not change the video bytes. Keeping it made one cached copy per viewer.
- In LL-HLS, `_HLS_msn=4812&_HLS_part=2` asks for a specific future version of the playlist. The server waits until that version exists. If you remove it, every player gets whatever was cached first. That is old, so players stop or skip.

With these values in the key, viewers asking for the same part share one cached answer at each edge, and requests that miss are combined. The cost: more cache entries that live a short time.

**When the alternative wins:** remove a parameter when it does not change the bytes: tokens, analytics tags, session ids. Keep it when it selects different content, such as a part number, a byte range or a language.

### Q4. Why drop 1080p at a final? People bought big TVs for this.

*Asked by Gokul, who had promised the commissioner "full HD".*

**Reasoning and trade-offs:** At 26.8M viewers, all quality levels average 1.5 Mbit/s. That is 40.2 Tbit/s, out of 42 Tbit/s of CDN commits. That is 96% before any surge. Removing 1080p lowers the average to 1.2 Mbit/s and saves 8.0 Tbit/s. This leaves room for steering to move a whole CDN's share if it fails.

A sharp 720p final is better than a 1080p one that stops to load during the raid. People remember the loading. The cost: TV viewers see a softer picture, and partners notice.

**When the alternative wins:** keep all levels when commits have real spare room, say 30% or more above the planned peak. Or when the audience is small and mostly on TV, such as a paid special event.

## 7 · The cliffhanger

The final whistle goes. One more thing is waiting to be found.

**Sunday, 21:44. The operations room.**

The match ends: Mysuru Mavericks win by three. Nobody in the operations room cheers until Murali says "Hold steady". Then everybody does.

The wall screen shows the last panel of the night:

```plaintext
Final, 21:44 · live
  concurrent       26.8M     start success 99.4%   rebuffer 0.8%
  egress           32.2 Tbit/s (A 14.1 · B 11.0 · C 7.1)
  chat connected   97.2%     auth-svc 0.9× capacity
  dl.chitra.app    object-storage egress 1.9 Gbit/s   owner: —
```

Pavitra reads it twice. Start success is 99.4%, below the 99.5% target. She writes that down.

Then she sees the last line: `dl.chitra.app`, a server name she has never seen on a graph. It sends full MP4 files straight from object storage (file storage), at 1.9 Gbit/s, on a night when nobody was downloading anything.

The owner field is empty. Page 194: *"Who owns dl.chitra.app? Why is it busy during a live match?"*

On the league's stage, Gokul takes the microphone next to the commissioner. "Three more seasons," he announces. "Every match. Live. On Chitra." The hall roars.

Damini, in the stadium corridor, sends one line to the team channel: "Post-mortem on Wednesday. Bring the graphs." (A post-mortem is a meeting to learn from a failure.)

**→ Next: [Chapter 6 · The path nobody owned](#sc-s2-c6)**

## The maths, step by step

This section works out viewers, traffic and the reconnect storm.

**1. Viewers.** 5.8M (LL-HLS) + 21.0M (standard) = **26.8M**.

**2. Edge requests.**

- LL-HLS: one part and one blocking playlist request each second: 5.8M × 2 = **11.6M/s**.
- Standard HLS: one video piece and one playlist every 6 s: 21.0M × 2 ÷ 6 = **7.0M/s**.
- Total **18.6M/s**.
- One LL-HLS viewer per minute: 60 parts + 60 playlists = **120 requests**.

**3. Chitra-side requests.**

- Steering: 26.8M ÷ 60 = 446,667 (447K).
- Beacons: 26.8M ÷ 30 = 893,333 (893K).
- Token renewal: 26.8M ÷ 600 = 44,667 (44.7K).
- Sum: 447 + 893 + 250 + 300 + 120 + 44.7 = **2,054.7K, about 2.1M/s**.
- Writes (beacons, reactions, chat): 893 + 250 + 120 = 1,263K = **61%**. Reads 39%.

**4. Egress.**

- All levels: 26.8M × 1.5 Mbit/s = **40.2 Tbit/s**.
- Without 1080p: 26.8M × 1.2 = 32.16, about **32.2 Tbit/s**.
- Commits: 18 + 14 + 10 = 42 Tbit/s.
- 40.2 ÷ 42 = **96%**, which is why L1 was planned.
- Saving: 26.8M × 0.3 = **8.0 Tbit/s**.
- At the start: 22.4M × 1.2 = **26.9 Tbit/s**.

**5. Origin.**

- Per shield, LL-HLS: 5 quality levels × (1 part + 1 playlist) each second = 10/s.
- Standard: 5 × 2 ÷ 6 = 1.7/s.
- Sum 11.7/s × 6 shields = **70 RPS**.
- So 26.8M viewers become only 70 requests a second at the origin. Shields and combining requests give you this.

**6. Chat fan-out.**

- 9.0M connections × 20 messages a second = 180M deliveries a second.
- Sent in 4 frames a second = **36M frames a second**, or 240,000 frames a second per pod.
- Bandwidth: 180M × 120 bytes = 21.6 GB/s = **173 Gbit/s**.
- Without sampling it would be 120,000 × 9.0M = about **1.08 trillion** deliveries a second.

**7. The storm.**

- Pause 9.8 s, timeout 5 s. So clients leave at 21:12:38 + 5 = 21:12:43.
- One pod: 60,000 clients × 1 a second = **60,000 new connections a second**.
- Twelve pods: 12 × 60,000 = **720,000 connections**. At 1 a second, that is 720,000 new connections a second.

**8. auth-svc.**

- 44,700 + 720,000 + 720,000 = 1,484,700.
- Half fail and retry once: 742,350, about 742,000.
- Total **2,226,700**.
- ÷ 400,000 = **5.6× capacity**.

**9. Black screens.**

- Tokens due in 4 minutes: 26.8M × 4 ÷ 10 = 10.7M.
- One in ten failed every try: **1.07M = 4%** of 26.8M.

**10. Phase A reconnects.**

- 720,000 spread evenly over 0–30 s: 720,000 ÷ 30 = **24,000 a second**.
- Limit: 138 healthy pods × 2,000 = **276,000 a second**.
- This is easily handled.

**11. Phase B fleet.**

- 300 pods × 30,000 = **9.0M connections**.
- Connection limit: 300 × 600 = **180,000 a second**.
- A region's 5M connections: at the limit, 5,000,000 ÷ 180,000 = **28 s** at the very least. Jitter spread it over about 60 s.

**12. Kickoff joins without in-memory replay.** 9M joins ÷ 120 s = **75,000 Redis replay reads a second**. This is why Raghunath wanted the buffers in memory.

**13. CDN-C at 21:30.** 9.3 Tbit/s ÷ 10 = **93%** of commit, above the 90% trigger for L2.

**14. Cost (illustrative).**

- Normal month $11M, plus $3.2M extra for the event.
- The night's share of the month's bill is about $3.2M + $11M ÷ 30 ≈ **$3.57M (illustrative)**.

## In plain English

The same failure is told as a stadium with blinking gate lights.

Think of a stadium with 150 entry gates. Each gate has a small light that blinks every second to say "I am working". The fans are told: "If your gate's light stays off for five seconds, it is broken. Run to another gate. Keep trying every second until you get in."

One gate gets stuck for ten seconds. Its 60,000 fans see the light go off, all at the same moment, and all run to the nearby gates. Those gates get too many people and get stuck too. Their fans run as well.

Every gate checks tickets by phoning the same ticket office. So the phone lines fill up. People already inside, who only need a new stamp to stay in their seats, are thrown out.

Where this example stops working: fans can see the queue and choose to wait, but phones cannot see anything. That is why the server must tell them when to come back (`Retry-After`). It is also why each phone must wait a random time first. And it is why the gate itself must check the ticket without phoning anyone.

## Edge cases and exceptions

These cases show what to keep testing before the next big event.

- **Off-heap memory still runs out.** This memory is outside the garbage collector. So GC graphs do not show leaks there. The page pool needs its own gauge and a hard maximum. Pod memory limits must include it.
- **Jitter delays honest reconnects.** A phone that changes network may wait 5 s plus backoff to get back.
- **Local ticket validation can't see revocations instantly.** A banned user's ticket works until it expires (10 minutes). Bans are sent to the chat servers as a block list, and tickets stay short.
- **Token grace gives thieves more time.** Accepting tokens 15 minutes after expiry helped on the night. But it must have an end time and be removed, or it becomes a permanent hole.
- **Steering is only as fast as its TTL** (how long the file is valid). A 60 s TTL means up to a minute on a failing CDN. The player's own error handling should move to another Pathway, never directly to the origin or storage.
- **Kubernetes drains have a deadline.** Closing 30,000 connections politely takes longer than a short shutdown time limit (by default about 30 s; check your platform). Chat servers need a longer limit and a pre-stop hook (a step run before shutdown) that first stops accepting new connections.
- **Sampling hides content.** Moderation must run before sampling, not after. Otherwise a harmful message that was not sampled is never checked.
- **The 99.4% start success missed the 99.5% SLO.** Phase A saved the night but used up the month's allowed failures for live starts.

## How to use this in an interview

Here's how to talk about live video and chat in an interview.

This chapter is the "design live streaming with chat" question. The second half is what makes a candidate stand out: connections, pauses and reconnects.

**Things to say:**

1. "Live video and live chat grow in different ways. Video is bytes that can be cached: CDNs, shields and combining requests turn 26.8M viewers into about 70 origin requests a second. Chat keeps state: every viewer is an open connection."
2. "I plan how to reduce quality before the event: ladder steps, chat sampling rates and slow mode, each with a trigger and an owner."
3. "Clients wait a random time before the first reconnect, then back off with full jitter. They obey `Retry-After`. Their silence timeout is longer than the worst pause I accept."
4. "Chat and video share no service they both depend on. Chat tickets are checked locally. Video tokens have their own service and pool."
5. "Connection servers get small heaps, a low-pause collector and fixed-size off-heap buffers. I set an alert on any full pause."

| Red flag | Strong answer |
|---|---|
| "One chat room, broadcast every message to every viewer." | "Split the room into shards. Sample down to what people can read. Send in groups. Each server listens only to the shards it serves." |
| "Clients retry every second until they reconnect." | "First a random 0–5 s. Then wait longer each time with full jitter, up to a maximum. The server can say `Retry-After`." |
| "The gateway calls the auth service on each connect." | "The server checks signed tickets itself. So a reconnect storm makes no auth calls. Auth also has a separate limit per caller." |

**Bar-raiser follow-up:** (a harder question) *"A whole region's chat fleet loses power during the super raid: 4.5M sockets drop at once. Walk me through the next two minutes."*

**Answer:**

- Clients notice within the silence timeout (25 s, or sooner if the network sends a reset). They wait a random 0–5 s.
- They try the global server name, which now points to the healthy region.
- That region accepts at most 600 new connections a second per pod. With 150 healthy pods, that is 90,000 a second. So 4.5M connections take at least 50 s, and `Retry-After` spreads them over a minute or two.
- New connections make no auth calls, so video is not affected.
- Each remaining pod carries 60,000 connections, so the fleet is sized at 2× in advance for exactly this.
- Sampling drops to 5 a second automatically when a region is lost.
- Replays come from the remaining pods' buffers. Missing messages are read from the chat database.

Chat shows few messages for two minutes. Video does not notice.

## Mini-challenges

Practise with these problems before you read the answers.

> **Mini-challenge:** At the peak, 26.8M viewers watch the final. With all quality levels, the average bitrate (data per second) is 1.5 Mbit/s. With 1080p removed it is 1.2 Mbit/s. The three CDN commits total 42 Tbit/s. How many Tbit/s does removing 1080p save, and what share of the commits does each option use?

<details><summary>Answer</summary>

All levels: 26.8M × 1.5 Mbit/s = 40.2M Mbit/s = **40.2 Tbit/s**.

Without 1080p: 26.8M × 1.2 = **32.16 Tbit/s**, about 32.2.

Saving: 26.8M × (1.5 − 1.2) = 26.8M × 0.3 = **8.0 Tbit/s**.

Out of 42 Tbit/s of commits:

- All levels use 40.2 ÷ 42 = **96%**. That leaves almost nothing for a surge, or for steering to move a failing CDN's share.
- Without 1080p uses 32.2 ÷ 42 = **77%**. That leaves about 10 Tbit/s spare, enough to cover the loss of CDN-C (10 Tbit/s committed) if needed.

That is why L1 was planned before the match, not started during it.

</details>

> **Mini-challenge:** After Phase A, 720,000 disconnected chat clients each choose a random first reconnect delay between 0 and 30 seconds. What is the average number of new connections per second? If 138 healthy pods each accept 2,000 a second, how much spare capacity is there? What would the rate be with the old rule (all at once, then every second)?

<details><summary>Answer</summary>

A random delay over 30 s spreads 720,000 clients evenly: 720,000 ÷ 30 = **24,000 new connections a second** on average.

The limit is 138 × 2,000 = **276,000 a second**. So arrivals use about 9% of it, which is 11 times spare room. Random arrivals bunch a little. But even a second with double the average (48,000) is far below the limit.

With the old rule, all 720,000 arrived within about one second of the timeout, and then every second after that: **720,000 a second**. That alone is 2.6 times the connection limit and 1.8 times the `auth-svc` limit.

Same clients and same work, spread over 30 seconds instead of one. Jitter makes some users wait up to 30 s, but it saves everyone else.

</details>

> **Mini-challenge:** An LL-HLS player uses 1-second parts. Each second it fetches one part and makes one blocking playlist reload. How many requests does one viewer make per minute? For 5.8M LL-HLS viewers, what is the edge request rate, and how does it compare with 5.8M viewers on standard HLS with 6-second pieces?

<details><summary>Answer</summary>

Each second: one part plus one playlist = 2 requests. Per minute: 2 × 60 = **120 requests** per viewer.

For 5.8M viewers: 5.8M × 2 = **11.6M requests a second** at the edge.

On standard HLS, each viewer makes one video request and one playlist refresh every 6 s. 2 ÷ 6 = 0.33 a second. So 5.8M × 0.33 = about **1.93M a second**, or 20 a minute per viewer.

Low delay costs 6 times more requests for the same audience, although the bytes are about the same (the same video, cut smaller). That is why LL-HLS is used only in the app, where low delay matters for chat and reactions.

It is also why you must keep `_HLS_msn` in the cache key and combine requests at the edge.

</details>

## Check your understanding

1. **What is a humongous object in G1, and why did the replay rings create so many?**

<details><summary>Answer</summary>

An object at least half the size of a G1 region. It is stored in neighbouring regions in the old generation and is expensive to free. The buffers grew by doubling one `byte[]`.

So during the surge every buffer created 4 MB and 8 MB blocks, which were humongous with 8 MB regions. The old ones were left as humongous rubbish.

</details>

2. **What do `_HLS_msn` and `_HLS_part` do, and why must they stay in the cache key?**

<details><summary>Answer</summary>

They name the media sequence number and the part the client wants. The server holds the playlist request until that part exists (blocking playlist reload). Different values mean different playlist versions. If you remove them, the edge serves whatever version it cached first, so players get old playlists.

</details>

3. **What would have happened if the silence timeout had been 25 seconds, with pings every 10 seconds, on the night?**

<details><summary>Answer</summary>

The 9.8-second pause is shorter than the timeout. So clients on pod 087 would have stayed connected, seen a 10-second gap in chat, and continued. No reconnect storm, no spread to 11 more pods, no auth overload and no black screens. The pause would have been a small mark on a GC graph.

</details>

4. **What happens if the steering manifest's TTL is 10 minutes instead of 60 seconds when CDN-A degrades?**

<details><summary>Answer</summary>

Players keep using CDN-A's Pathway for up to 10 minutes after it starts failing. They depend only on their own error handling. In the affected area, start failures and loading stops would have lasted minutes instead of one. A full CDN failure would have lost most of one half of the match.

</details>

5. **Chat handshakes: call `auth-svc` each time, or validate a signed ticket locally? Choose and justify.**

<details><summary>Answer</summary>

Check locally. Then a reconnect storm makes no calls to a shared service, and a chat failure cannot reach video. The price is slower cancelling (a ticket lives 10 minutes).

Handle it with a block list sent to the servers and short expiry times. Call the auth service only when cancelling must be instant and connections rarely change.

</details>

6. **During the final, CDN-C hits 93% of its commit. Shed 720p for everyone, or only for CDN-C's viewers? Choose and justify.**

<details><summary>Answer</summary>

Only CDN-C's viewers. The problem is one CDN's commit, not total capacity. So a step for that one CDN fixes it, and viewers on A and B keep 720p. Steering can also move viewers away from C. Reduce for everyone only when total egress is close to the sum of all commits.

</details>

7. **300 pods each admit 600 handshakes a second. How long, at minimum, to reconnect 5M sockets?**

<details><summary>Answer</summary>

The limit is 300 × 600 = 180,000 new connections a second. 5,000,000 ÷ 180,000 = **27.8 seconds** at the very least. In the practice run, jitter and `Retry-After` spread it over about 60 seconds, with the peak at the limit.

</details>

8. **9.0M chat viewers receive 20 messages a second, about 120 bytes each. What is the chat egress in Gbit/s?**

<details><summary>Answer</summary>

9.0M × 20 = 180M messages a second. 180M × 120 bytes = 21.6 GB/s. × 8 = **172.8 Gbit/s**, about 173. This is large, but only about 0.5% of the video egress. Sampling to 5 a second lowers it to about 43 Gbit/s.

</details>

## Key takeaways

- Live video grows by caching the same bytes. Live chat grows by managing connections. Design them as two systems that share nothing important.
- A full pause in a connection server makes an outage much bigger. Keep heaps small, buffers fixed and off-heap, and pauses short. Alert on any full pause.
- The client's timeout and retry rules are part of the server's capacity plan: a random first wait, full jitter, a maximum, and `Retry-After`.
- Shared services turn small failures into big ones. Check tickets locally, and give the important work its own separate pool.
- Plan how to reduce quality before the event: ladder steps, sampling and slow mode, each with a trigger and an owner.
- The cache key contains what changes the answer: remove tokens, keep `_HLS_msn`.
- Practise the sudden surge, not only the steady state.

## What next?

- **Next:** [Chapter 6 · The path nobody owned](#sc-s2-c6)
- **Deep dive:**
  - [Every gateway deploy triggers a reconnect storm](#perf-m08/h-q362-every-gateway-deploy-triggers-a-reconnect-storm)
  - [Live manifests with a 2-second TTL hammer the origin](#perf-m02/h-q84-live-manifests-with-a-2-second-ttl-hammer-the-origin)
  - [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets)
  - [Worked estimate: live comments and WebSocket connections](#sd-numbers/h-worked-estimate-3-live-comments-and-websocket-connections)
- **Challenge the team:**
  - The chat sampler decides which messages 9 million people see. Who should own its rules: engineering, the trust and safety team, or the league?
  - The next final expects 40M viewers and the CDN commits cannot grow. Which step of the shed ladder would you make permanent, and what would you tell the league?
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
