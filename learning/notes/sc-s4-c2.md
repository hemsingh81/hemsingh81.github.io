---
title: Tvara Exchange · Ch 2 · The slow reader
track: The Scale Chronicles
date: 2026-12-15
summary: On the first market open after a television campaign, one hobbyist's charting bot on a home broadband line subscribes to every order book through a forgotten wildcard, its unbounded outbound buffer kills Tvara's WebSocket gateways one by one, and the team learns to bound every queue and to tell customers how old a price is.
---

## In short

Tvara Exchange has grown to 180,000 accounts after a television campaign. Two weeks ago, apps polling for prices over REST melted its API at 5,000 requests a second, so the team built a WebSocket gateway that pushes prices instead. On its first busy market open, one hobbyist's charting bot, running on a home broadband line, subscribed to a forgotten `depth:*` wildcard that streams every order book in full. The gateway kept writing to that socket whether or not the bot could read, and its buffer for that one client grew by about 14 MB a second until the pod ran out of memory. Then the bot reconnected to the next pod and killed that one too. For 24 minutes, most customers watched frozen prices. Every order still filled at its limit or better; the screens were stale, not the book. The fix bounds every client's queue, conflates prices for humans, adds sequence numbers, snapshots and heartbeats to every stream, and shows customers each price's age.

| Scale card | |
|---|---|
| Accounts | 180,000; 42,000 daily active; 6,500 concurrent at peak |
| Peak traffic | 5,000 RPS in the polling era; 2,700 order messages a second at today's open |
| Data | PostgreSQL 180 GB; journal about 0.3 GB a day |
| Latency target | order ack p99 under 50 ms; engine-to-screen p99 under 100 ms |
| Monthly cost | $38,000 (illustrative) |

**You'll learn:**

- why polling for prices costs far more than it seems, using Little's law on the API threads;
- how one slow WebSocket client can kill a gateway, and why a bigger heap only delays it;
- how bounded per-client queues, conflation and "stale" signals protect every other client;
- how per-symbol sequence numbers, snapshots and heartbeats make a feed recoverable;
- why reconnect storms need exponential backoff with jitter;
- why a frozen screen is not a stale fill, and how to explain that in one paragraph.

> **Related tracks:** [Market data: the prices everyone reads](#fin-trading-anatomy/h-market-data-the-prices-everyone-reads) covers L1, depth and conflation. [Backpressure](#sd-resilience/h-backpressure) explains bounded queues in general. [Connection management at 15 million sockets](#sd-case-chat/h-deep-dive-1-connection-management-at-15-million-sockets) covers gateway design for long-lived connections.

## Previously on Tvara

Chapter 1 ended with the brass bell ringing for the first time. Bhavesh Mehta's Dhara Liquidity signed on to make markets, and Shankar booked a cricket-season television campaign with the slogan **"Your price. Not a paisa worse."** Nirmala, red pen hovering, said they would need to define "worse". Kumud had spotted the warning on the quotes panel: polls up 46% in a week, each one a query.

Seven months on, Match v2's sequencer and four single-threaded shards have never double-filled an order. Tvara lists 60 stocks and has 18 engineers. But the warning came true. Two weeks ago, polling melted the API, and the team built a WebSocket gateway in nine days. Nirmala's definition of "worse" is still a draft on her desk.

## 1 · The scene and the scale numbers

**Year 1, Month 9. Monday, 09:14 IST. The same Bandra-Kurla Complex co-working space, now with eight desks.**

The campaign ran all weekend: two ads per over in every cricket broadcast. Saturday brought 31,000 sign-ups. Shankar spent Sunday reading app-store reviews aloud. This morning he's brought jalebis.

Today is the WebSocket gateway's first real market open. `tvara-stream` went live last Wednesday, after nine days of building, and so far it has only seen quiet afternoons. Dhara Liquidity is quoting all 60 symbols for the first time, through the API that Tvara opened in Month 5.

Naveen has his pager, the brick, face up on the desk. Kumud's Why Book is on page 63. Hari is watching the gateway's heap graphs on one monitor and Dhara's order rate on the other.

"Thirty seconds," Shankar says, holding a jalebi like a baton.

**Two weeks earlier: the melt.** On the first Monday of the campaign's teaser week, the app still polled for prices. Each watchlist screen asked for its quotes every 2 seconds; each depth screen asked for the full book every second.

| Polling era, two weeks ago | Value |
|---|---|
| Watchlist polls | 4,500 sessions ÷ 2 s = 2,250 RPS |
| Depth polls | 2,000 sessions ÷ 1 s = 2,000 RPS |
| Order messages | 400 a second |
| Other | 350 RPS |
| **Total** | **5,000 RPS**, 85% of it polling |
| Read/write | 4,600 : 400 = 11.5 : 1 |

The API ran on 6 pods of 200 threads each: 1,200 requests in flight at most. By Little's law, at 5,000 RPS every request had to finish in 1,200 ÷ 5,000 = **0.24 s** on average, or the queue would grow without limit. Depth responses under load took longer than that. Threads ran out, and orders queued behind price polls on the same pods. **Order acknowledgement p99 reached 8.2 s.** Customers were asking for prices so often that they couldn't place orders.

Polls were wasteful as well as slow. A watchlist poll every 2 s returned the same prices most of the time, and still cost a TLS request, authentication, a cache lookup and JSON. Pushing changes over a long-lived connection was the obvious fix. Hence `tvara-stream`, nine days, and this morning.

**Today's numbers:**

| Metric | Value |
|---|---|
| Accounts | 180,000 |
| Daily active | 42,000 |
| Peak concurrent sessions | 6,500 (4,500 on watchlists, 2,000 on depth screens) |
| Order messages at the open | 2,700 a second: retail 300, Dhara 2,400 |
| Other REST | 350 RPS |
| Engine book events | 1,200 a second normally; **6,000 a second** in the opening minutes; L1 (best bid or offer) changes 900 a second |
| WebSocket connections | 6,500 on 4 `tvara-stream` pods, about 1,625 each |
| WebSocket messages out | **290,000 a second**: watchlist 4,500 × 60 = 270,000 L1 messages (180 B) + depth 2,000 × 10 = 20,000 snapshots (1.6 KB) |
| Egress | 48.6 + 32 = 80.6 MB/s, about **645 Mbit/s**; about 161 Mbit/s per pod |
| Data | PostgreSQL 180 GB; journal about 0.3 GB a day (4.5M inputs × 64 B) |
| Latency targets | order ack p99 under 50 ms; market data engine-to-screen p99 under 100 ms |
| Availability | 99.9% during market hours |
| Team | 18 engineers |
| Monthly cost | $38,000 (illustrative) |

The hard part has moved. Orders are 2,700 a second against an engine that measured 20,000 a second per shard in testing. **The hard part is reading:** 290,000 messages a second fanned out to 6,500 screens, over networks Tvara doesn't control.

## 2 · The architecture before it breaks

```mermaid
flowchart LR
  ENG["Match v2<br/>4 shards"] -->|"output events"| MD["tvara-md<br/>builds books"]
  MD -->|"every book event"| S1["tvara-stream pod-1"]
  MD --> S2["tvara-stream pod-2"]
  MD --> S3["tvara-stream pods 3 and 4"]
  LB["Load balancer"] --> S1
  LB --> S2
  LB --> S3
  APP["Tvara app<br/>6,500 sessions"] -->|"WebSocket"| LB
  BOT["Charting bot<br/>home line, 20 Mbit/s"] -->|"subscribe depth:*"| LB
  OPS["Ops dashboard<br/>in DC1, 10 Gbit/s"] -->|"subscribe depth:*"| LB
  CORE["tvara-core<br/>REST and orders"] --> ENG
  APP -->|"orders, REST"| CORE
```

`tvara-stream` is a Netty 4.1 application on four Kubernetes pods. Each pod has a 4 GiB container limit and runs the JVM with `-Xmx3g`. `tvara-md` consumes the engine's output events, keeps a copy of every book, and sends every change to every gateway pod.

**The hot path for one price change:**

1. The engine fills an order on KESARAGRO; its output event goes to `tvara-md`.
2. `tvara-md` updates its copy of the book and sends the change to all four gateway pods.
3. Each pod looks up the connections subscribed to KESARAGRO.
4. **L1 subscribers** get the new best bid and offer on every change, about 180 bytes of JSON.
5. **Depth subscribers** get a full 20-level snapshot, about 1.6 KB, coalesced every 100 ms, so at most 10 a second per symbol.
6. For each subscriber, the gateway calls `ctx.writeAndFlush(json)`.
7. If a client disconnects, the app retries after exactly 1 s, forever.

The write loop, as shipped:

```java
// tvara-stream, BookFanout.java (as shipped)
void onBookEvent(BookEvent e) {
  for (Channel ch : registry.subscribers(e.symbol())) {     // includes "depth:*" wildcard subscribers
    ByteBuf msg = encoder.encode(ch, e);                     // L1 or full depth snapshot
    ch.writeAndFlush(msg);                                   // never checks ch.isWritable()
  }
}
```

Netty has a mechanism for exactly this situation. Each channel has a write-buffer **high water mark**, 64 KiB by default, and a low mark of 32 KiB. When more than 64 KiB is queued and not yet written to the socket, `isWritable()` returns false. But Netty only *signals*; as far as the team could tell from the docs, nothing stops an application that keeps calling `write`, so the buffer keeps growing. Netty signals; your code must listen. This code didn't.

There was one more subscription type, used by nobody outside the building. `depth:*` subscribed a connection to every book, unthrottled, sending every raw book event as a full snapshot. Kumud built it for the internal ops dashboard, a screen in DC1 that shows all 60 books at once.

> **Watch out!** TCP has flow control, but it protects the *receiver's* memory, not yours. When a reader is slow, TCP fills the kernel's send buffer and then stops accepting bytes. Everything after that waits in your process, in your heap, unless you decide otherwise.

## 3 · The mistake and the war room

### The mistake

Kumud added `*` in week one of the nine-day build. The ops dashboard needed every book, and the dashboard sat in the same data centre as the gateways, on a 10 Gbit/s link. It never fell behind, so the unbounded buffer never mattered. Hari reviewed the pull request; it looked like a convenience for an internal tool.

The subscription constant shipped in the app's JavaScript bundle, because the dashboard and the app shared a client library. A retail algo hobbyist, a customer with a home server and a keen interest in charts, read the bundle, found `depth:*`, and pointed a charting bot at it over a 20 Mbit/s home line.

At the open, `depth:*` offered 6,000 book events a second × 1.6 KB = **9.6 MB/s**. The bot's line drains **2.5 MB/s** (20 Mbit/s ÷ 8). The other 7.1 MB/s had to go somewhere.

Nobody did anything reckless. The system allowed any client to subscribe to anything, and allowed any connection to queue without limit.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 09:15:00 | Open. Book events 6,000 a second; Dhara at 2,400 order messages a second. |
| 09:15:20 | The bot subscribes `depth:*` on pod-2: 9.6 MB/s offered, 2.5 MB/s drained. |
| 09:16:30 | **Alert:** `StreamHeapHigh pod-2 heap 2.4 GiB/3 GiB` |
| 09:17:41 | pod-2 OOMKilled (exit 137). Its 1,600 clients reconnect within 5 s, all on a fixed 1 s retry. |
| 09:18:10 | Support chat: "prices frozen", "chart flat". The bot reconnects and lands on pod-4. |
| 09:20:03 | pod-4 OOMKilled. |
| 09:21:00 | Shankar, phone in hand: "Bhavesh says our prices are frozen and he's quoting blind. Are we down?" |
| 09:22:30 | pod-1 OOMKilled. Kubernetes restarts pods (40 s plus JVM warm-up); the bot kills each new one. |
| 09:24:00 | Hari suspects Dhara's 2,400 messages a second. |
| 09:26:00 | 3 of 4 pods in a crash loop; about 70% of users on frozen or flickering screens. |
| 09:31:00 | Heap dump from pod-3: one connection retains 1.62 GB. |
| 09:35:00 | pod-3 restarted with an 8 GiB limit. Its heap climbs at the same slope. |
| 09:41:00 | Naveen blocks the bot's IP at the load balancer. Pods stabilise. |
| 09:48:00 | Hotfix: wildcard subscriptions disabled. |
| 11:00:00 | Complaints: 380 "filled at a stale price" tickets out of 4,100 limit orders placed between 09:17 and 09:41. |

### The war room

```plaintext
#inc-stream-open (created 09:18 by naveen.naidu)

[PagerDuty] TRIGGERED  #31  tvara-stream
  KubePodOOMKilled   namespace=stream  pod=tvara-stream-2  exit=137  restarts=1
  preceded by: StreamHeapHigh pod-2 heap 2.4 GiB/3 GiB (09:16:30)
  since: 09:17:41     assigned: naveen.naidu

naveen.naidu      09:18  IC. pod-2 OOMKilled at 09:17:41. 1,600 clients reconnecting. Other pods
                         taking them. Heap on pod-4 climbing.
kumud.patil       09:18  support says prices frozen, charts flat. orders still going through?
sahana.s          09:19  Orders are fine. Engine p99 normal. This is market data only.
naveen.naidu      09:20  pod-4 OOMKilled. Two down.
shankar.agarwal   09:21  Bhavesh says our prices are frozen and he's quoting blind. Are we down?
naveen.naidu      09:21  Trading is up. Seeing prices is down. For most people.
shankar.agarwal   09:21  That's the same thing to a customer.
naveen.naidu      09:21  Yes. Working on it.
naveen.naidu      09:22  pod-1 OOMKilled. Restarted pods die in about two minutes each.
hari.iyengar      09:24  Dhara went from 400 to 2,700 order msgs/s at the open. More fills, more
                         book events, more fan-out. Could be the multiplier.
sahana.s          09:25  Engine says 2,700 in, 6,000 book events out. That's what we tested.
hari.iyengar      09:25  Tested on a quiet afternoon. I'll check per-pod heap against events.
naveen.naidu      09:26  3 of 4 pods crash-looping. pod-3 alive with 2,900 clients.
                         Taking a heap dump from pod-3 before it goes.
nirmala.chawla    09:27  Are customers being filled at prices they can't see?
sahana.s          09:27  Filled at the true book, at or better than their limits. They just can't
                         see the book. I'll get you numbers.
naveen.naidu      09:31  Heap dump in. Dominator: ONE ChannelOutboundBuffer, 1.62 GB.
                         Channel c-7f3a. Remote address in a home ISP range.
naveen.naidu      09:32  One customer is holding 1.6 gigabytes of our prices. That's more market
                         data than we sell.
hari.iyengar      09:33  Not Dhara, then. Dhara is on pod-3 too and its buffer is 40 KB.
kumud.patil       09:34  can we just give the pods more memory? 8 GiB limit?
naveen.naidu      09:35  Trying on pod-3. If it buys time, fine.
kumud.patil       09:38  c-7f3a is subscribed to depth:*. ...that's my wildcard.
hari.iyengar      09:38  Your wildcard did exactly what it was built to do. The gateway didn't.
naveen.naidu      09:39  pod-3 heap 3.9 GB and climbing at the same slope. More memory = later.
naveen.naidu      09:41  Blocked the remote IP at the LB. c-7f3a gone. Heaps flattening.
sahana.s          09:48  Wildcard disabled in config. Nobody can subscribe to * now.
naveen.naidu      09:50  Mitigated. Not resolved. Keep the block until the gateway can say no.
```

Shankar's brass bell sat on his desk next to the untouched jalebis. Nobody rang it.

## 4 · Live debugging

Naveen rebuilt the sequence for the post-mortem the next morning, step by step, with Hari and Kumud.

### Step 1 · Which pods, and how?

```plaintext
$ kubectl get pods -n stream
NAME              READY  STATUS     RESTARTS  AGE   LAST STATE
tvara-stream-1    1/1    Running    3         4m    OOMKilled (137) 09:22:30
tvara-stream-2    1/1    Running    4         3m    OOMKilled (137) 09:17:41
tvara-stream-3    1/1    Running    1         6m
tvara-stream-4    1/1    Running    3         2m    OOMKilled (137) 09:20:03
```

Exit code 137 means the kernel killed the process: with the 3 GiB heap pinned full and the JVM collecting back to back, heap plus native memory crossed the 4 GiB container limit. Each pod's heap graph was a saw-tooth that ended at 3 GiB.

### Step 2 · Where is the memory?

The gateway exports the heap retained by messages waiting in Netty's outbound buffers, summed per pod.

```plaintext
stream_outbound_retained_bytes{namespace="stream"} at 09:17:30
  pod-1   38 MB    pod-2   1.79 GB    pod-3   31 MB    pod-4   36 MB
```

Pod-2 has 1.8 GB of heap tied up in messages waiting to be written. The others have tens of megabytes, spread across about 1,600 clients each. So the memory isn't the subscriptions or the books. It's bytes the gateway has promised to send and hasn't.

### Step 3 · What kind of objects?

```plaintext
$ jcmd 1 GC.class_histogram | head -6      # pod-2 at 09:17:10
 num   #instances    #bytes     class name
   1:       98,412   1,236 MB   [B                     (pooled arena chunks, JSON)
   2:      488,577      47 MB   io.netty.channel.ChannelOutboundBuffer$Entry
   3:      488,610      31 MB   io.netty.buffer.PooledUnsafeHeapByteBuf
   4:      488,561      12 MB   io.netty.channel.DefaultChannelPromise
```

Almost half a million queued messages, each with a buffer, an outbound entry and a write promise. (Tvara runs Netty with heap buffers, its own setting, so heap dumps show everything.) At 6,000 events a second offered and about 1,560 a second drained, 110 seconds of backlog is 110 × 4,440 ≈ 488,000 messages: exactly what's here.

### Step 4 · Whose buffer?

The heap dump from pod-3 at 09:31, 2.6 GB used, opened in a heap analyser. The dominator tree:

```plaintext
Dominator tree (retained size)
  io.netty.channel.ChannelOutboundBuffer   @ channel c-7f3a     1.62 GB   (62%)
  io.netty.util.internal.shaded...Pool     (allocator arenas)    0.31 GB
  com.tvara.stream.Registry                (2,900 subscriptions)  0.09 GB
  ...
channel c-7f3a: remote 203.0.113.0/24 (home ISP range), user-agent "python-websockets",
                subscriptions: [depth:*], connected 09:29:04
```

One channel, connected two minutes earlier, retains 1.62 GB. Its only subscription is `depth:*`.

### Step 5 · Is the socket really stuck?

```plaintext
$ kubectl exec tvara-stream-3 -- ss -tmi state established '( sport = :8443 )' | sort -k3 -n | tail -3
ESTAB  0   0         10.4.2.17:8443   10.4.0.9:51522   ...
ESTAB  0   1,248     10.4.2.17:8443   10.4.0.9:51877   ...
ESTAB  0   4,194,304 10.4.2.17:8443   203.0.113.44:40112 ... cwnd:66 rtt:38.1/2.4 send 20.1Mbps
                                       (Send-Q at the kernel's limit; every other socket near 0)
```

The bot's socket has 4 MB in the kernel send queue, the maximum, and a measured send rate around the bot's line speed. Every other socket's queue is near zero. TCP is doing its job: it won't send faster than the receiver can take. The kernel buffer is full, so everything else waits in the JVM heap.

### Step 6 · Does the arithmetic match the clock?

- Offered to `c-7f3a`: 6,000 book events a second × 1.6 KB = **9.6 MB/s**.
- Drained: 20 Mbit/s ÷ 8 = **2.5 MB/s**.
- Backlog: 9.6 − 2.5 = **7.1 MB/s** of payload.
- Heap cost: each queued message carries a pooled buffer plus an entry object and allocator overhead, about **2×** the payload, so **14.2 MB/s** of heap.
- Headroom: the 3.0 GB heap held about 1.1 GB of other state (the other 1,600 connections and the application baseline), leaving **1.9 GB**.
- Time to death: 1,900 ÷ 14.2 ≈ **134 s**, or 2 minutes 14 seconds.

Pod-2 took 09:15:20 to 09:17:41: **2 minutes 21 seconds.** The prediction is within 5%. Pod-4 died faster, 113 s after the bot arrived, because it had already absorbed 400 of pod-2's refugees and had less headroom. The mechanism explains every death.

### Red herring 1: Dhara's quote flood

At 09:24 Hari suspected Dhara Liquidity. It was the natural suspect: order messages had jumped from 400 to 2,700 a second at the open, 2,400 of them Dhara's, every fill makes book events, and every book event fans out to thousands of screens.

The evidence said no.

1. **The engine wasn't strained.** 2,700 inputs a second against a measured 20,000 a second per shard. Matcher p99 stayed at 40 µs. Order acknowledgement p99 at the API was 31 ms, inside its 50 ms target.
2. **The fan-out was as designed.** 6,000 book events a second was the number Sahana had tested; the 290,000 messages a second to normal clients matched the plan.
3. **The heap grew on one pod at a time.** If Dhara's flow were the cause, all four pods would have grown together, because all four receive every book event. Instead, growth followed the bot from pod to pod.
4. **Dhara's own connection was healthy.** Dhara's market-data socket on pod-3 had 40 KB queued; it's in a data centre with a fat link.

**Ruled out.** Bhavesh was a victim this morning, not a cause. He quoted blind for 24 minutes and widened his spreads, which cost him money, and his customers too.

### Red herring 2: "the pods are too small"

At 09:35, under pressure, the team raised pod-3's container limit to 8 GiB and its heap to 7 GiB. It was a sensible-sounding idea: the pods were dying of memory, so give them memory.

The heap graph answered within a minute: **the slope didn't change.** Still about 14 MB a second. The bot arrived at 09:35:52; by 09:39 the heap was at 3.9 GB. Headroom was now about 7.0 − 1.1 = 5.9 GB, so the projected death was 5,900 ÷ 14.2 ≈ 415 s, about **7 minutes** instead of 2. Naveen's block at 09:41 got there first. The following week, the team reproduced it in staging with the same bot behaviour: an 8 GiB pod died after 6 minutes 58 seconds.

More memory changed *when*, not *whether*.

> **Wait, why this?** *"Why not just give the gateway more memory? Memory is cheap, and an outage isn't."* — Kumud
>
> **Reasoning and trade-offs:**
> - **Any finite heap loses to an unbounded queue.** The queue grows at offered rate minus drain rate. If that difference is positive and nothing stops it, every heap size is just a different time to death: 2 minutes at 3 GB, 7 at 7 GB, about an hour at 64 GB.
> - **Bigger heaps have costs for everyone.** More heap to scan means longer garbage-collection work and pauses for all 1,600 clients on that pod, not just the slow one. And the cost is paid on every pod, all the time, to survive one abusive client.
> - **It hides the real decision.** Someone has to decide what happens when a client can't keep up: drop its messages, skip to the latest, or disconnect it. Memory doesn't decide; it postpones.
> - **When the alternative wins:** a short burst with a known maximum size. If a client reconnects and needs a 30-second replay that is at most 2 MB, buffering it is right, because the buffer is bounded by design.

### The root cause

At 11:30 Sahana wrote it down: **"`tvara-stream` queued unlimited bytes for any client that read slower than we wrote, and allowed any client to subscribe to everything."** Kumud added, in smaller writing: *"`depth:*` turned a slow reader into a firehose."*

| Heap in use at OOM on pod-2 (3.0 GB) | Size | Share |
|---|---|---|
| `c-7f3a` outbound buffer (the bot) | 1.90 GB | 63% |
| The other 1,600 connections: buffers and subscription state | 0.45 GB | 15% |
| Application baseline: books, registries, Netty arenas | 0.65 GB | 22% |
| **Total** | **3.00 GB** | **100%** |

The 1.9 GB of headroom went, entirely, to one socket.

**The zero-slippage question.** At 11:00, support had 380 tickets saying "filled at a stale price", out of 4,100 limit orders placed during the 24 minutes. Sahana replayed every one of them against the journal. **Every fill was at its limit price or better.** Nobody was filled worse than they asked. What customers had seen was a frozen screen: a price from 09:17 while the market moved on. Some placed a limit buy at a price their screen showed, and got filled at that limit, which was above where the market had actually gone.

Nirmala wrote her paragraph that afternoon, and it went to every customer who complained, and to the regulator:

> *Between 09:17 and 09:41 on Monday, a fault in our price-streaming service stopped many customers' screens from updating. Order handling was not affected. Every order was matched against our live order book at the moment we received it, and every fill was at the customer's limit price or better. Some customers set limits based on a price on their screen that was out of date. We have changed our app to show the age of every price and to grey out prices that are not current, and we have fixed the fault.*

Ninety-two words. Shankar read it twice and said, "That's the first time I've understood what 'Not a paisa worse' actually promises."

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 09:41 | Block the bot's IP at the load balancer | Whack-a-mole: the next hobbyist has a different IP |
| 09:48 | Disable `*` subscriptions in config | The ops dashboard goes blank until it gets an internal feed |
| 10:30 | Honour `isWritable()`: stop queuing for an unwritable channel; close with code 1008 if it stays unwritable over 5 s or skips over 256 messages; keep Netty's default 32/64 KiB water marks | Customers on weak mobile links get disconnected instead of served slowly |
| 10:45 | App remote config: reconnect with exponential backoff from 1 to 30 s and full jitter | Honest users take longer to come back after a gateway restart |
| 11:30 | 4 → 8 gateway pods | About $1,900 a month more (illustrative) |

The 10:30 hotfix. It's crude: a slow client silently misses updates for up to 5 seconds, then gets disconnected and resubscribes to a fresh snapshot. But it can no longer take a pod with it.

```java
// tvara-stream, BookFanout.java (10:30 hotfix)
void onBookEvent(BookEvent e) {
  for (Channel ch : registry.subscribers(e.symbol())) {
    Conn c = conns.get(ch);
    if (!ch.isWritable()) {                                   // over the 64 KiB high water mark
      if (c.unwritableSince == 0) c.unwritableSince = System.nanoTime();
      boolean tooLong = System.nanoTime() - c.unwritableSince > FIVE_SECONDS_NANOS;
      if (++c.skipped > 256 || tooLong) {
        ch.writeAndFlush(new CloseWebSocketFrame(1008, "slow consumer"))
          .addListener(ChannelFutureListener.CLOSE);
      }
      continue;                                               // never queue for a client that can't read
    }
    c.unwritableSince = 0;
    c.skipped = 0;
    ch.writeAndFlush(encoder.encode(ch, e));
  }
}
```

Close code 1008 is RFC 6455's generic "message violates policy" code, which is the honest description. And the 10:45 reconnect change, pushed to every app through remote config:

```json
{ "ws_reconnect": { "base_ms": 1000, "cap_ms": 30000, "jitter": "full" } }
```

The app now waits a random time between 0 and min(30 s, 1 s × 2^attempt) before each retry. At 09:17:41, 1,600 clients had come back within the same second and slammed the surviving pods. Robinhood's founders described a similar "thundering herd" contributing to their March 2020 outage: a reconnect storm after a hiccup can hurt more than the hiccup.

### Phase B · The permanent fix

Sahana booked three weeks. Hari wrote the design goals on the whiteboard under Sahana's question from Chapter 1, which nobody had erased: **"Who decides the order?"** Under it he wrote a new line: *"Who decides what a slow reader gets?"*

**Design goals:**

1. **No client can hurt another.** Every queue is bounded per client, and the gateway decides in advance what happens when it's full.
2. **Every stream is gap-detectable and recoverable.** Sequence numbers, snapshots and heartbeats on every subscription.
3. **Humans get conflated prices, with their age.** A screen never shows an old price without saying so.
4. **Nobody subscribes to everything.** Limits per connection and per account; internal tools read an internal feed.

**1. `tvara-md` assigns a per-symbol `md_seq`.** It consumes the engine's sequenced outputs, maintains each book, and stamps every change with that symbol's next `md_seq`. It sends deltas to each gateway over one TCP stream, plus a full snapshot of every book every 5 s, so a gateway that restarts can rebuild in at most 5 s without asking anyone.

**2. Per-client, per-subscription state in `tvara-stream`.**

- Each connection has one bounded queue: **512 messages or 256 KB**, whichever comes first.
- **L1 subscriptions use a latest-value slot.** A new best bid or offer overwrites the slot; the gateway sends it at most every 250 ms. Intermediate values are dropped on purpose. The [market-data page](#fin-trading-anatomy/h-market-data-the-prices-everyone-reads) explains conflation; we won't repeat it here.
- **Depth subscriptions get deltas** carrying `md_seq`. If the connection's queue fills, the gateway drops that subscription's queued deltas, sends a `stale` message, and sends a fresh snapshot when the channel becomes writable again.
- **Persistent laggards** (unwritable for over 30 s) are closed with code 1008. NATS takes the same stance in its documentation: a server that can't finish writing to a client within its deadline gives up and closes the connection.

```java
// tvara-stream, per-connection fan-out (Phase B, simplified)
void onDelta(Conn c, Sub s, Delta d) {
  if (s.kind == L1) { s.slot = d.l1(); return; }              // latest value wins; timer sends it
  if (s.stale) return;                                        // waiting for a snapshot; deltas are useless
  if (c.queuedMsgs >= 512 || c.queuedBytes >= 256 * 1024) {
    c.dropQueued(s);                                          // this subscription's deltas only
    s.stale = true;
    c.sendControl(staleMsg(s.symbol));                        // {"t":"stale","s":"KESARAGRO"}
    return;
  }
  c.enqueue(s, d);
  if (c.ch.isWritable()) c.flush();
}

void onWritabilityChanged(Conn c) {
  if (!c.ch.isWritable()) { c.unwritableSince = clock.nanos(); return; }
  for (Sub s : c.subs) if (s.stale) { c.enqueue(s, snapshots.latest(s.symbol)); s.stale = false; }
  c.flush();
}
```

**3. Message shapes.** Prices in paise, so nothing is ever floating point.

```json
{"t":"d","s":"KESARAGRO","q":1834421,"b":[[21150,300]],"a":[[21160,0]]}
{"t":"h","s":"KESARAGRO","q":1834421}
{"t":"stale","s":"KESARAGRO"}
```

A delta (`"t":"d"`) lists changed bid and ask levels; a quantity of 0 deletes the level, the same convention Binance documents for its depth stream. A heartbeat (`"t":"h"`) goes out every second per subscription, carrying the latest `md_seq`, so a quiet book is distinguishable from a dead connection. The app greys any price that hasn't been confirmed by a delta or heartbeat for 3 s, and always shows its age.

**4. Gap recovery on the client.** If a delta's `q` isn't the last one plus 1, the client knows it missed something.

```typescript
// Tvara app, order-book sync (simplified)
function onDelta(d: Delta) {
  const book = books[d.s];
  if (book.resyncing) { book.buffer.push(d); return; }
  if (d.q <= book.q) return;                        // duplicate or old
  if (d.q !== book.q + 1) { void resync(d.s, d); return; }   // gap
  apply(book, d); book.q = d.q;
}

async function resync(sym: string, first: Delta) {
  const book = books[sym];
  book.resyncing = true; book.buffer = [first];
  const snap = await getJson(`/v1/depth/${sym}?levels=20`);  // snapshot carries its own q
  loadSnapshot(book, snap);                                  // book.q = snap.q
  for (const d of book.buffer) {
    if (d.q <= book.q) continue;                             // already inside the snapshot
    if (d.q !== book.q + 1) return resync(sym, d);           // still a gap: try again
    apply(book, d); book.q = d.q;
  }
  book.resyncing = false; book.buffer = [];
}
```

This is the same pattern Binance documents for keeping a local order book (buffer the stream, fetch a snapshot, discard events already in it, apply the rest, restart on a gap) and Coinbase's feed documentation describes (a sequence number more than one greater means a dropped message). For small gaps, the gateway keeps a 30-second ring of deltas per symbol and answers `resend from..to`, so most gaps never touch the REST endpoint.

**5. Limits.** 50 subscriptions per connection, 3 connections per account, 10 control messages a second per connection (Binance, for comparison, documents 5 incoming messages a second per connection), and **no wildcards**. The ops dashboard moves to an internal feed in DC1 that the public gateway doesn't serve.

> **Wait, why this?** *"Why conflate? I pay for this feed. I want every tick."* — Bhavesh
>
> **Reasoning and trade-offs:**
> - **Humans can't read every tick.** A screen that changes 15 times a second is a blur. A latest-value slot sent every 250 ms shows the current price, which is what a human acts on, and drops intermediate prices nobody could have acted on.
> - **Conflation is what makes the bound safe.** A latest-value slot is one entry per subscription however fast the book moves. That's why a slow phone can't build a backlog of L1 updates at all.
> - **Professionals get the lossless path.** Dhara's systems read every delta with `md_seq`, and recover gaps from the ring and snapshots. Later, on a dedicated feed inside the venue.
> - **The cost:** two code paths, and a rule everyone must remember.
> - **When the alternative wins:** anything that counts every change must never read the conflated path: volume, candles, surveillance, stop triggers. Those consume the lossless stream, always.

### The architecture after the fix

```mermaid
flowchart LR
  ENG["Match v2<br/>4 shards"] -->|"sequenced outputs"| MD["tvara-md<br/>per-symbol md_seq<br/>snapshot every 5 s"]
  MD -->|"deltas and snapshots"| GW["tvara-stream, 8 pods<br/>bounded queue per client<br/>L1 slot, depth deltas"]
  MD --> RING["Per-symbol ring<br/>last 30 s of deltas"]
  RING --> GW
  MD --> SNAP["GET /v1/depth<br/>snapshot with md_seq"]
  LB["Load balancer<br/>3 connections per account"] --> GW
  APP["Tvara app<br/>gap check, price age"] -->|"WebSocket"| LB
  APP -->|"resync on gap"| SNAP
  MD --> INT["Internal feed<br/>ops dashboard only"]
  PRO["Dhara and API clients<br/>lossless deltas"] -->|"WebSocket"| LB
```

A subscription's life, as the gateway sees it:

```mermaid
stateDiagram-v2
  [*] --> Live: subscribe, snapshot sent
  Live --> Stale: queue over 512 messages or 256 KB
  Stale --> Resync: channel writable again
  Resync --> Live: fresh snapshot with md_seq
  Live --> Closed: unwritable for 30 s
  Stale --> Closed: unwritable for 30 s
  Closed --> [*]: close code 1008
```

And a client recovering from a gap:

```mermaid
sequenceDiagram
  participant A as Tvara app
  participant G as tvara-stream
  participant R as Snapshot API
  G->>A: delta q 1834420
  Note over A: book q is 1834420
  G->>A: delta q 1834423
  Note over A: expected 1834421, gap detected, buffer it
  A->>G: resend from 1834421 to 1834422
  G-->>A: deltas 1834421 and 1834422 from the 30 s ring
  Note over A: apply 421, 422, then buffered 423, book q 1834423
  G->>A: stale for KESARAGRO
  A->>R: GET depth for KESARAGRO, 20 levels
  R-->>A: snapshot q 1834990
  Note over A: discard buffered deltas up to 1834990, apply the rest
```

**Results.** Fan-out after the change:

- Watchlist L1, conflated: measured **2.6 messages a second per symbol** × 12 symbols × 4,500 sessions = 140,400 messages a second × 180 B = **25.3 MB/s**.
- Depth deltas: 2,000 sessions × 40 a second = 80,000 messages a second × 60 B = **4.8 MB/s**.
- Total: **220,400 messages a second, 30.1 MB/s, about 241 Mbit/s**, down from 645.

**Rehearsal, three weeks later.** 12,000 simulated connections, 300 of them throttled to 64 kbit/s, with an opening burst of 6,000 book events a second for 10 minutes. Maximum heap **1.3 GB per pod**, **0 OOMs**. All 300 slow clients went to `stale` and recovered by snapshot. Engine-to-screen latency in region: **p50 12 ms, p95 25 ms, p99 38 ms**, inside the 100 ms target. Hari added one test to CI that the team calls "the hobbyist": a client that subscribes to 50 books and reads at 64 kbit/s. It must never move any pod's heap by more than 30 MB.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why WebSockets, not server-sent events or long polling?

*Asked by Kumud.*

**Reasoning and trade-offs:** A market-data client subscribes and unsubscribes constantly as the user moves between screens, so it needs to talk back on the same connection; WebSockets carry both directions, support binary frames, and have built-in Ping and Pong frames to check the other end is alive (RFC 6455). Long polling is polling with extra steps, and it brought back the thread pressure of the melt. Server-sent events are simpler: one-way, plain HTTP, friendly to proxies and existing infrastructure, with reconnection built into browsers. Subscriptions would need a separate REST call, and binary isn't supported. SSE wins for one-way, low-volume streams such as order-status notifications or account alerts, where its simplicity is worth more than a back channel.

### Q2. Isn't conflation hiding prices from customers?

*Asked by Nirmala.*

**Reasoning and trade-offs:** It hides intermediate prices that a human couldn't have acted on: if the best offer moves through five values in 250 ms, the screen shows the latest one. It never hides the current price, and every message now carries its age, so a customer always knows how fresh a number is. Orders are never matched against a screen; they meet the true book at their sequence number. So conflation can make a screen lag by up to 250 ms, but it can't make a fill worse. Nirmala's test was whether she could explain it in one paragraph to the regulator, and she could. Lossless wins for regulatory and audit feeds, and for anything that counts: those read every delta.

### Q3. Why sequence numbers per symbol, not per connection?

*Asked by Hari.*

**Reasoning and trade-offs:** A gap has to be repaired from somewhere, and the repair unit is a book: a snapshot of KESARAGRO with its `md_seq`. A per-connection number tells you a frame went missing but not which book is now wrong, so the client would have to resync everything it watches. Per-symbol numbers also let any gateway, the ring and the snapshot API agree on one position for each book, which is what makes "resend from 1834421" meaningful anywhere. The cost is one counter per symbol in `tvara-md`, which is nothing. A session-level sequence is still useful *in addition*, to detect lost frames on one connection; FIX sessions do exactly that. Per-connection alone wins only for single-stream feeds, such as a private order-status channel.

### Q4. Why not push prices through a CDN?

*Asked by Shankar.*

**Reasoning and trade-offs:** A CDN is brilliant at caching objects many people request: images, scripts, a delayed quote page. A live order book isn't an object. It changes thousands of times a second, each client subscribes to its own set of books, and a price that is half a second old is the wrong price. Caching it at an edge would mean either very short lifetimes, so every request goes to origin anyway, or stale prices, which is the problem being solved. Edge *relays*, long-lived connections fanned out close to users, are a different idea and come much later in this story. CDNs win for delayed or snapshot data: 15-minute delayed quotes, end-of-day charts and historical candles.

## 7 · The cliffhanger

**Four weeks later. Year 1, Month 10. A Friday, 17:20. Still Bandra-Kurla Complex.**

The gateway hasn't had an OOM since. "The hobbyist" test has caught two regressions in CI. Dhara is now Tvara's biggest client by far, with a desk account for each sector it quotes.

Hari is reading the engine dashboards, the way some people read the news.

```plaintext
ENGINE · Match v2 · shard-2 · last 4 weeks
  orders in (peak minute):   2,700/s → 6,900/s
  young GC:                  every 3.1 s   p99 pause 22 ms   max 180 ms
  allocation rate:           1.1 GB/s
  risk: accounts row lock wait (p99)   31 ms   top row: 7700412 (Dhara, CHAKRAEV desk)
```

He reads the allocation rate twice. One point one gigabytes a second of garbage, from an engine he once described as "fine at 50 orders a second". A maximum pause of 180 ms. And on the risk line, the account row of Dhara's CHAKRAEV desk, waiting 31 ms at p99 for its own lock.

He opens a note to himself and types: *"Allocation is latency. Who did I say would optimise this?"*

Across the room, Shankar is standing on a chair.

"Tvara Shunya!" he announces. "**Zero brokerage, for the first million accounts.** Launches Monday. The ads start tonight." He waves his phone. "And you've all seen this little EV maker, Chakra EV? CHAKRAEV? It's all over social media. Everyone's talking about it. Good for volumes."

Naveen looks at the brick, then at Hari's screen. "A million new accounts," he says, "and a meme stock."

Bhavesh Mehta, on speaker for the weekly client call, laughs. "Your p99 is my spread, Shankar. Make sure it stays small."

Hari closes his note without saving it. He already knows what it says.

**→ Next: [Chapter 3 · Stop the World](#sc-s4-c3)**

## The maths, step by step

**1. The polling era.** Watchlists: 4,500 ÷ 2 s = 2,250 RPS. Depth: 2,000 ÷ 1 s = 2,000 RPS. Plus orders 400 and other 350: **5,000 RPS**. Polling is 4,250 ÷ 5,000 = **85%**. Reads 4,600, writes 400: **11.5 : 1**.

**2. Little's law on the API.** 6 pods × 200 threads = 1,200 in flight. At 5,000 RPS, the average request must finish in 1,200 ÷ 5,000 = **0.24 s**, or the queue grows without limit. Depth responses under load took longer, so it did.

**3. WebSocket fan-out before the fix.**

- L1: 4,500 sessions × 60 messages a second = 270,000 × 180 B = **48.6 MB/s**.
- Depth: 2,000 × 10 snapshots a second = 20,000 × 1.6 KB = **32 MB/s**.
- Total: 290,000 messages, 80.6 MB/s × 8 = **644.8 Mbit/s**, about 161 Mbit/s for each of 4 pods.

**4. The bot.** Offered 6,000 × 1.6 KB = 9.6 MB/s; drained 20 Mbit/s ÷ 8 = 2.5 MB/s; backlog 7.1 MB/s; heap at about 2× = **14.2 MB/s**. Headroom 3.0 − 1.1 = 1.9 GB: 1,900 ÷ 14.2 = **134 s**. Observed: 141 s.

**5. The 8 GiB "fix".** Heap 7 GB, headroom 7.0 − 1.1 = 5.9 GB: 5,900 ÷ 14.2 = **415 s, about 7 minutes**.

**6. Heap attribution at OOM.** 1.90 + 0.45 + 0.65 = 3.00 GB. Shares: 1.90 ÷ 3.00 = 63%; 0.45 ÷ 3.00 = 15%; 0.65 ÷ 3.00 = 22%.

**7. Fan-out after the fix.** L1: 2.6 × 12 × 4,500 = 140,400 × 180 B = 25.27 MB/s. Depth: 2,000 × 40 = 80,000 × 60 B = 4.8 MB/s. Total **220,400 messages a second**, 30.07 MB/s × 8 = **240.6 Mbit/s**. Saving: (645 − 241) ÷ 645 = **63%**.

**8. Worst-case queued memory, now bounded.** 256 KB per connection × about 812 connections per pod (6,500 ÷ 8) = **208 MB** per pod, even if every client stalled at once. Before the fix, the bound was "until the pod dies".

**9. The reconnect storm.** Fixed 1 s retry: 1,600 clients arrive in about **one second**. Full jitter over 1 to 30 s: 1,600 ÷ 29 ≈ **55 a second**.

**10. Journal and cost.** 4.5M inputs × 64 B = 288 MB, about **0.3 GB a day**. Cost per account: $38,000 ÷ 180,000 = **$0.21 a month** (illustrative), down from $0.75.

## In plain English

Think of a dabbawala route in Mumbai. One team collects hundreds of tiffins from homes and delivers them to offices on a schedule. Suppose one office building's lift is broken, and its tiffins pile up in the lobby. If the dabbawala waits there until every tiffin goes upstairs, the whole train leaves without him, and a thousand other lunches arrive cold.

So he doesn't wait. He leaves a note at the desk ("your tiffins are delayed; collect the fresh one at 2 p.m."), carries on, and comes back with a fresh one later. That's Tvara's gateway now: one slow reader gets a `stale` note and a fresh snapshot later, and every other client gets lunch on time. And nobody, however keen, gets a standing order for every tiffin in the city.

**Where the analogy breaks:** a tiffin can wait an hour and still be lunch. A price goes stale in seconds, so the "fresh one later" must be a brand-new snapshot, not the old backlog delivered late. And a dabbawala's lobby has finite floor space; a gateway's memory looks infinite until it isn't.

## Edge cases and exceptions

- **Mobile networks look like slow readers.** A phone in a lift goes unwritable for seconds. Some honest customers will see `stale`, and a few will be disconnected after 30 s. The app must make resync fast and invisible.
- **Snapshot storms.** If a gateway restarts, thousands of clients resync at once. Snapshots must come from memory (the gateway's copy or `tvara-md`'s cache), never from PostgreSQL, and resyncs need jitter too.
- **The ring only covers 30 seconds.** A client offline for longer always needs a full snapshot. A client offline for hours on a busy book may need several attempts if the book is changing faster than it can load.
- **Conflation must never feed counting.** Candles, volume, stop triggers and surveillance read the lossless stream. Mix them up and a stop order can miss its trigger price.
- **Heartbeats prove freshness, not correctness.** A heartbeat says "nothing has changed since 1834421". If the gateway's own copy were wrong, heartbeats would confirm the wrong book.
- **Per-account limits can be evaded with more accounts.** Three connections per account doesn't stop someone with ten accounts. Per-IP connection limits and anomaly alerts help; nothing makes it impossible.
- **Phase A's skip-and-close drops updates silently for up to 5 s.** Phase B replaces silent skipping with an explicit `stale` signal, which is the version customers can trust.

## How to use this in an interview

This is the "design the market-data push" part of any exchange, trading app or live-scores interview. Interviewers want to hear what you do with a slow consumer before they ask.

**Things to say:**

1. "Push, not poll. Polling costs a full request per screen per interval, and most responses say nothing changed."
2. "Every client gets a bounded queue, and I decide up front what happens when it's full: conflate, drop to a snapshot, or disconnect. TCP flow control protects the client, not my memory."
3. "Every stream carries a per-symbol sequence number, heartbeats and a snapshot endpoint, so clients detect gaps and recover without me buffering for them."
4. "Humans get conflated prices with their age; anything that counts gets the lossless stream."
5. "Reconnects use exponential backoff with jitter, or a gateway restart becomes a self-inflicted denial of service."

| Red flag | Strong answer |
|---|---|
| "Just scale the gateway" | Scaling adds pods; one unbounded client still kills each one. Bound the queue first |
| "TCP will handle backpressure for us" | TCP stops the socket; the backlog moves into your process. Watch `isWritable()` and act |
| "Send the full book every time" | Snapshot once, then deltas with sequence numbers; snapshots only on gaps |

**Bar-raiser follow-up:** *"A gateway pod restarts at the open, and its 800 clients reconnect and each resubscribe to 20 depth books. What load does that put on your snapshot path, and how do you keep it from becoming the next outage?"*

**Answer:** That's 800 × 20 = 16,000 snapshots of about 1.6 KB, about 26 MB, wanted at once. Three defences. First, jitter: spread over 1 to 30 s, it's about 550 snapshots a second, which is trivial. Second, serve snapshots from memory: `tvara-md` rebuilds every book every 5 s, so the snapshot API reads a cached copy, never the database. Third, rate-limit per connection (say 5 snapshots a second) and send the subscription's snapshot over the WebSocket itself, so it's one connection, not 20 REST calls. Then measure it in a rehearsal by restarting a pod during a simulated open.

## Mini-challenges

> **Mini-challenge:** Suppose the hobbyist had a slower 4 Mbit/s line instead of 20 Mbit/s. The `depth:*` wildcard still offers 9.6 MB/s, queued messages still cost about 2× their payload in heap, and the pod has the same 1.9 GB of headroom. How long until the pod dies, compared with 134 s on the 20 Mbit/s line?

<details><summary>Answer</summary>

A 4 Mbit/s line drains 4 ÷ 8 = **0.5 MB/s**. The backlog grows at 9.6 − 0.5 = 9.1 MB/s of payload, which at about 2× overhead is **18.2 MB/s** of heap. Headroom 1.9 GB = 1,900 MB, so time to death is 1,900 ÷ 18.2 ≈ **104 s**, about 1 minute 44 seconds.

That's only 30 seconds faster than the 20 Mbit/s case, which is the surprising part. The offered rate, 9.6 MB/s, dominates; the drain rate barely matters once it's well below. Even a client on a fast 50 Mbit/s line (6.25 MB/s) would leave a 3.35 MB/s backlog and kill the pod in under 5 minutes. Unbounded buffering plus an unthrottled firehose fails for almost everyone outside the data centre.

</details>

> **Mini-challenge:** Before the fix, 2,000 depth sessions each received 10 full snapshots a second of 1.6 KB. After it, each receives 40 deltas a second of 60 B. Calculate both egress rates. Why does the client receive *more* messages but far fewer bytes, and when would deltas stop being cheaper than snapshots?

<details><summary>Answer</summary>

Before: 2,000 × 10 = 20,000 snapshots a second × 1.6 KB = **32 MB/s**. After: 2,000 × 40 = 80,000 deltas a second × 60 B = **4.8 MB/s**, an 85% cut.

Four times the messages, because the client now sees every change instead of a 100 ms coalesced picture, which makes its book more accurate. Far fewer bytes, because a delta carries only the levels that changed, usually one or two, instead of all 20 levels on both sides.

Deltas stop winning when nearly every level changes in every update: a 1.6 KB snapshot covers 20 levels on two sides, so once a delta must carry about 27 levels of 60 B, it's as big as the snapshot. That happens in a violent sweep through the book, which is when the gateway may simply send a snapshot instead.

</details>

> **Mini-challenge:** When pod-2 died, its 1,600 clients all reconnected after exactly 1 s. With the new backoff, suppose their reconnects spread evenly between 1 and 30 s. Roughly how many reconnects per second do the surviving pods see in each case, and why does it matter beyond the raw rate?

<details><summary>Answer</summary>

Fixed retry: all 1,600 arrive within about **one second**, roughly 1,600 a second, each wanting a TLS handshake, authentication, 12 to 50 subscriptions and snapshots. Spread evenly over 29 seconds (1 to 30 s), it's 1,600 ÷ 29 ≈ **55 a second**.

The raw rate matters because a surviving pod spends CPU on handshakes and snapshots instead of fan-out, so its own clients lag and may go stale. But synchronisation matters more: with fixed retries, every client that fails *again* comes back in the same second again, so the storm repeats. Jitter breaks that rhythm; exponential growth means persistent failures back off instead of hammering. That's how a hiccup stays a hiccup.

</details>

## Check your understanding

1. **What does Netty's `isWritable()` tell you, and what are its default thresholds?**

<details><summary>Answer</summary>

It returns false when the bytes queued on a channel and not yet written to the socket exceed the write-buffer high water mark, 64 KiB by default, and true again once they fall below the low mark, 32 KiB. It's a signal, not a brake: Netty doesn't stop an application that keeps writing. Tvara's original gateway never checked it, so the queue grew without limit.

</details>

2. **Name the four things every Tvara market-data stream now carries or offers, and what each is for.**

<details><summary>Answer</summary>

A per-symbol sequence number, to detect gaps. Heartbeats every second, so a quiet book is distinguishable from a dead connection. A snapshot (over the stream or from `GET /v1/depth`) carrying its own sequence number, to rebuild after a gap. And gap recovery: a 30-second ring for small gaps and snapshot resync for large ones. Together they make every stream recoverable without unbounded buffering.

</details>

3. **What happens if a client receives delta 1834423 when its book is at 1834420?**

<details><summary>Answer</summary>

It detects a gap, because 1834423 isn't 1834420 + 1. It buffers 1834423 and asks the gateway to resend 1834421 to 1834422 from its 30-second ring. If those arrive, it applies them in order and then the buffered delta. If the gap is too old for the ring, or a `stale` arrives, it fetches a snapshot, discards buffered deltas the snapshot already covers, and applies the rest.

</details>

4. **What happens if a watchlist symbol doesn't trade or change for 10 seconds?**

<details><summary>Answer</summary>

No deltas are sent, but heartbeats arrive every second carrying the symbol's latest sequence number. The app sees each heartbeat, knows its price is still current, and keeps it in full colour with its age showing. Without heartbeats, a quiet book and a broken connection look identical, and the app would grey a perfectly good price after 3 seconds.

</details>

5. **You're building the engine that triggers customers' stop-loss orders. Would you feed it from the conflated L1 stream or the lossless delta stream, and why?**

<details><summary>Answer</summary>

The lossless stream, without question. Conflation drops intermediate prices, and a stop's trigger price may be exactly one of them: if the price touches ₹198.00 for 80 ms between two conflated updates, a stop at ₹198.00 never fires. Anything that counts or reacts to every change, such as stops, candles, volume and surveillance, must read every delta. Conflation is only for screens.

</details>

6. **Tvara wants to push "your order filled" notifications to the app. Would you choose WebSockets or server-sent events, and why?**

<details><summary>Answer</summary>

Server-sent events are a strong choice. Notifications are one-way, low volume and per user; SSE runs over plain HTTP, gets automatic reconnection in browsers, and passes through proxies easily. No subscribe messages are needed. If the app already holds a WebSocket for prices, piggybacking on it is also reasonable, and saves a connection. A separate WebSocket just for notifications would be extra machinery for nothing.

</details>

7. **Quick calculation: after the fix, what is total market-data egress in Mbit/s, and by what percentage did it fall from 645 Mbit/s?**

<details><summary>Answer</summary>

L1: 2.6 × 12 × 4,500 = 140,400 messages a second × 180 B = 25.27 MB/s. Depth: 80,000 × 60 B = 4.8 MB/s. Total 30.07 MB/s × 8 = **240.6 Mbit/s, about 241**. The fall is (645 − 241) ÷ 645 = 404 ÷ 645 ≈ **63%**, with more accurate depth books and every price showing its age.

</details>

8. **Quick calculation: with 8 pods sharing 6,500 connections and a 256 KB bound per connection, what is the most memory queued messages can use on one pod?**

<details><summary>Answer</summary>

6,500 ÷ 8 ≈ 812 connections per pod. 812 × 256 KB = 207,872 KB, **about 208 MB**, even if every single client stalled at the same moment. With about 2× object overhead it's still under half a gigabyte, comfortably inside a 3 GB heap. Before the fix, one client could use 1.9 GB on its own.

</details>

## Key takeaways

- **Bound every queue, and decide in advance what happens when it's full.** Conflate, drop to a snapshot, or disconnect. "Grow until the pod dies" is also a decision, just a bad one.
- **More memory changes when, not whether.** An unbounded queue beats any finite heap.
- **TCP protects the receiver, not you.** When a reader is slow, the backlog moves into your process unless your code listens to `isWritable()`.
- **Every stream needs sequence numbers, heartbeats, snapshots and gap recovery.** Then clients can repair themselves instead of you buffering for them.
- **Conflate what humans read; never conflate what money reads.** Screens get the latest value with its age; stops, candles and surveillance get every delta.
- **Retries need jitter.** Synchronised reconnects turn one dead pod into an attack on the survivors.
- **A frozen screen is not a stale fill.** The book was right; the screen was old. Say so in one paragraph, and show every price's age.

## What next?

- **Next:** [Chapter 3 · Stop the World](#sc-s4-c3). Tvara Shunya brings a million accounts, a meme stock brings 38,000 orders a second, and the garbage collector starts deciding latency.
- **Deep dive:**
  - [Slow desktops back up the price server](#perf-m08/h-q377-slow-desktops-back-up-the-price-server)
  - [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets)
  - [Backpressure](#sd-resilience/h-backpressure)
  - [Connection management at 15 million sockets](#sd-case-chat/h-deep-dive-1-connection-management-at-15-million-sockets)
- **Challenge the team:**
  - Tvara disconnects a client that stays unwritable for 30 s. What's the right number for a retail phone, for a market maker, and for a regulator's audit feed, and should they even share a gateway?
  - Kumud's wildcard was harmless inside the data centre and lethal outside it. Which of your internal-only features are one leaked constant away from the public internet?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- Binance, WebSocket Streams (local order book procedure, connection limits): https://github.com/binance/binance-spot-api-docs/blob/master/web-socket-streams.md
- Coinbase Exchange, WebSocket feed overview (sequence numbers and gaps): https://docs.cdp.coinbase.com/exchange/websocket-feed/overview
- IETF, RFC 6455: The WebSocket Protocol (Ping and Pong, close codes): https://www.rfc-editor.org/rfc/rfc6455
- Netty, `WriteBufferWaterMark` source (default water marks and writability): https://raw.githubusercontent.com/netty/netty/4.1/transport/src/main/java/io/netty/channel/WriteBufferWaterMark.java
- Netty 4.1 API, `WriteBufferWaterMark`: https://netty.io/4.1/api/io/netty/channel/WriteBufferWaterMark.html
- NATS documentation, Slow Consumers: https://docs.nats.io/running-a-nats-service/nats_admin/slow_consumers
- Robinhood, "An update from Robinhood's founders" (March 2020 outage and the thundering herd): https://robinhood.com/us/en/newsroom/an-update-from-robinhoods-founders/
