---
title: Tvara Exchange · Ch 2 · The slow reader
track: The Scale Chronicles
date: 2026-12-15
summary: On the first market open after a television campaign, one hobbyist's charting bot on a home broadband line subscribes to every order book through a forgotten wildcard, its unbounded outbound buffer kills Tvara's WebSocket gateways one by one, and the team learns to bound every queue and to tell customers how old a price is.
---

Tvara has grown fast and now sends live prices to many apps at once. This chapter shows how one slow reader can affect everyone else.

## Learning objectives

After reading this page, you'll be able to:

- Explain why asking for prices again and again is costly.
- Say how one slow client can crash a gateway.
- Set limits on queues and decide what happens when they're full.
- Help a price feed recover with sequence numbers and snapshots.
- Explain the difference between an old screen and an old-price trade.

## In short

Here's the whole chapter in brief. A **WebSocket** is a connection that stays open, so the server can push prices.

> [!TIP]
> Want to solve the mystery yourself? Jump to section 1 and come back here later.

Tvara Exchange has grown to 180,000 accounts after a television advert campaign.

- Two weeks ago, apps asked for prices again and again over REST (normal web requests). This repeated asking is called polling.
- At 5,000 requests a second, polling overloaded the API.
- So the team built a WebSocket gateway. A WebSocket is a connection that stays open. The gateway pushes prices to apps.
- On its first busy market opening, one customer's charting bot (a program that draws price charts) connected from a home internet line.
- It subscribed to a forgotten wildcard, `depth:*`. This streams the full order book of every stock.
- The gateway kept writing to that connection, even when the bot could not read fast enough.
- The waiting data for that one client grew by about 14 MB a second, until the pod (one running copy of the gateway) ran out of memory.
- Then the bot reconnected to the next pod and crashed that one too.
- For 24 minutes, most customers saw frozen prices.
- Every order still filled at its limit price or better. The screens were out of date, not the order book.

The fix:

- limit the queue for every client;
- conflate prices for people (send only the latest value, not every change);
- add sequence numbers, snapshots and heartbeats to every stream;
- show customers how old each price is.

| Scale card | |
|---|---|
| Accounts | 180,000; 42,000 daily active; 6,500 concurrent at peak |
| Peak traffic | 5,000 RPS in the polling era; 2,700 order messages a second at today's open |
| Data | PostgreSQL 180 GB; journal about 0.3 GB a day |
| Latency target | order ack p99 under 50 ms; engine-to-screen p99 under 100 ms |
| Monthly cost | $38,000 (illustrative) |

> **Related tracks:** [Market data: the prices everyone reads](#fin-trading-anatomy/h-market-data-the-prices-everyone-reads) covers L1, depth and conflation. [Backpressure](#sd-resilience/h-backpressure) explains limited queues in general. [Connection management at 15 million sockets](#sd-case-chat/h-deep-dive-1-connection-management-at-15-million-sockets) covers gateway design for connections that stay open a long time.

## Words you need

| Word | Simple meaning |
|---|---|
| Polling | The app asks "any news?" again and again |
| WebSocket | A connection that stays open, so the server can push messages |
| Gateway | The server that holds the customers' connections |
| Order book | The list of buy and sell orders still waiting |
| Top of book (L1) | Only the best buy price and best sell price |
| Depth | Several price levels on both sides of the book |
| Subscribe | Ask to get all updates for something |
| Buffer | Memory where data waits before it is sent |
| Heap | The main memory area of a Java program |
| OOM (out of memory) | The program has no memory left and is stopped |
| Conflation | Send only the latest value and skip the values in between |
| Snapshot | The full current picture at one moment |
| Delta | Only what changed since the last message |
| Heartbeat | A regular "I am still here" message |
| Jitter | A small random wait, so clients don't all act at once |

## Previously on Tvara

A short recap of the first chapter comes first.

Chapter 1 ended with the brass bell ringing for the first time. Bhavesh Mehta's Dhara Liquidity signed up to make markets (always offer to buy and sell). Shankar booked a cricket-season television campaign with the slogan **"Your price. Not a paisa worse."** Nirmala, holding her red pen, said they would need to define "worse".

Kumud had seen the warning on the price request panel: requests up 46% in a week, each one a database query.

It is now seven months later.

- Match v2's sequencer and four single-threaded shards have never double-filled an order.
- Tvara lists 60 stocks and has 18 engineers.
- But the warning came true. Two weeks ago, repeated price requests overloaded the API.
- The team built a WebSocket gateway in nine days.
- Nirmala's definition of "worse" is still a draft on her desk.

## 1 · The scene and the scale numbers

It's Monday morning after a weekend of adverts. Note the new size of the exchange.

**Year 1, Month 9. Monday, 09:14 IST. The same Bandra-Kurla Complex co-working space, now with eight desks.**

The advert campaign ran all weekend: two adverts per over in every cricket broadcast. Saturday brought 31,000 sign-ups. Shankar spent Sunday reading app-store reviews aloud. This morning he has brought jalebis (a sweet).

Today is the first real market opening for the WebSocket gateway. `tvara-stream` went live last Wednesday, after nine days of building. So far it has only seen quiet afternoons. Dhara Liquidity is sending prices for all 60 stocks for the first time, through the API that Tvara opened in Month 5.

Naveen has his pager, the brick, on the desk. Kumud's Why Book is on page 63. Hari watches the gateway's memory graphs on one monitor and Dhara's order rate on the other.

"Thirty seconds," Shankar says, waving a jalebi in the air.

**Two weeks earlier: the overload.** It was the first Monday of the campaign's first advert week. The app still asked for prices again and again. Each watchlist screen (a list of chosen stocks) asked for prices every 2 seconds. Each depth screen asked for the full book every second.

| Polling era, two weeks ago | Value |
|---|---|
| Watchlist polls | 4,500 sessions ÷ 2 s = 2,250 RPS |
| Depth polls | 2,000 sessions ÷ 1 s = 2,000 RPS |
| Order messages | 400 a second |
| Other | 350 RPS |
| **Total** | **5,000 RPS**, 85% of it polling |
| Read/write | 4,600 : 400 = 11.5 : 1 |

The API ran on 6 pods with 200 threads each. So at most 1,200 requests could be in progress at once.

- Little's law says: requests in progress = requests per second × time for each.
- At 5,000 RPS, each request had to finish in 1,200 ÷ 5,000 = **0.24 s** on average.
- If not, the queue would grow without limit.

Under load, depth responses took longer than that. The API ran out of threads, and orders waited behind price requests on the same pods. **Order confirmation p99 reached 8.2 s.** Customers asked for prices so often that they could not place orders.

Repeated requests were wasteful as well as slow. A request every 2 s mostly returned the same prices. It still cost a secure (TLS) request, a login check, a cache lookup and JSON.

The clear fix was to push changes over a connection that stays open. So the team built `tvara-stream` in nine days, and this morning is its test.

**Today's numbers:**

| Metric | Value |
|---|---|
| Accounts | 180,000 |
| Daily active | 42,000 |
| Peak users connected at once | 6,500 (4,500 on watchlists, 2,000 on depth screens) |
| Order messages at the opening | 2,700 a second: small customers 300, Dhara 2,400 |
| Other REST | 350 RPS |
| Engine book events | 1,200 a second normally; **6,000 a second** in the opening minutes; L1 (best bid or offer) changes 900 a second |
| WebSocket connections | 6,500 on 4 `tvara-stream` pods, about 1,625 each |
| WebSocket messages out | **290,000 a second**: watchlist 4,500 × 60 = 270,000 L1 messages (180 B) + depth 2,000 × 10 = 20,000 snapshots (1.6 KB) |
| Egress (data sent out) | 48.6 + 32 = 80.6 MB/s, about **645 Mbit/s**; about 161 Mbit/s per pod |
| Data | PostgreSQL 180 GB; journal about 0.3 GB a day (4.5M inputs × 64 B) |
| Delay targets | order confirmation p99 under 50 ms; price from engine to screen p99 under 100 ms |
| Availability | 99.9% during market hours |
| Team | 18 engineers |
| Monthly cost | $38,000 (illustrative) |

The hard part has changed. There are 2,700 orders a second. In testing, the engine handled 20,000 a second per shard. **Now the hard part is reading:** 290,000 messages a second go out to 6,500 screens, over networks that Tvara doesn't control.

## 2 · The architecture before it breaks

This shows the price gateway that the team has just built.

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

`tvara-stream` is a Java program built with Netty 4.1 (a networking library). It runs on four Kubernetes pods. Each pod may use at most 4 GiB of memory, and Java may use 3 GiB of it for its heap (`-Xmx3g`).

`tvara-md` reads the engine's output events, keeps a copy of every order book, and sends every change to every gateway pod.

**The main path for one price change:**

1. The engine fills an order on KESARAGRO. Its output event goes to `tvara-md`.
2. `tvara-md` updates its copy of the book and sends the change to all four gateway pods.
3. Each pod finds the connections that are subscribed to KESARAGRO.
4. **L1 subscribers** get the new best bid and offer (buy and sell price) on every change, about 180 bytes of JSON.
5. **Depth subscribers** get a full picture of 20 price levels, about 1.6 KB. Changes are combined every 100 ms, so there are at most 10 a second per stock.
6. For each subscriber, the gateway calls `ctx.writeAndFlush(json)`.
7. If a client disconnects, the app tries again after exactly 1 s, forever.

This is the sending loop, as it was released:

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

Netty has a tool for exactly this case. Each connection has a **high water mark** for its write buffer: 64 KiB by default. It also has a low mark of 32 KiB. When more than 64 KiB is waiting to be sent, `isWritable()` returns false.

But Netty only *tells* you this. As far as the team could see in the documentation, nothing stops a program that keeps calling `write`, so the buffer keeps growing. Netty warns, and your code must check the warning. This code didn't.

There was one more type of subscription, used by nobody outside the company. `depth:*` subscribed a connection to every book. It had no speed limit and sent every change as a full snapshot. Kumud built it for the internal operations dashboard, a screen in the data centre (DC1) that shows all 60 books at once.

> **Watch out!** TCP (the basic internet protocol) has flow control, but it protects the *receiver's* memory, not yours. When a reader is slow, TCP fills the operating system's send buffer and then stops taking bytes. Everything after that waits inside your program, in your memory, unless you decide something else.

## 3 · The mistake and the war room

The market opens and screens freeze. Look at the two choices behind it.

### The mistake

Kumud added `*` in week one of the nine-day build. The operations dashboard needed every book. It was in the same data centre as the gateways, on a very fast 10 Gbit/s link.

It never fell behind, so the unlimited buffer never mattered. Hari reviewed the code change. It looked like a handy feature for an internal tool.

The subscription name was inside the app's JavaScript file, because the dashboard and the app shared a code library. One customer trades with programs as a hobby. They have a home server and love charts. They read the file, found `depth:*`, and pointed a charting bot at it over a 20 Mbit/s home line.

At the opening, `depth:*` sent 6,000 book events a second × 1.6 KB = **9.6 MB/s**. The bot's line can take only **2.5 MB/s** (20 Mbit/s ÷ 8). The other 7.1 MB/s had to stay somewhere.

Nobody did anything careless. The system allowed any client to subscribe to anything, and allowed any connection to build a queue with no limit.

### Live incident timeline

| Time (IST) | Event |
|---|---|
| 09:15:00 | Market opens. Book events 6,000 a second; Dhara at 2,400 order messages a second. |
| 09:15:20 | The bot subscribes to `depth:*` on pod-2: 9.6 MB/s sent, 2.5 MB/s received. |
| 09:16:30 | **Alert:** `StreamHeapHigh pod-2 heap 2.4 GiB/3 GiB` |
| 09:17:41 | pod-2 is OOMKilled (stopped for using too much memory, exit code 137). Its 1,600 clients reconnect within 5 s, all retrying after a fixed 1 s. |
| 09:18:10 | Support chat: "prices frozen", "chart flat". The bot reconnects and reaches pod-4. |
| 09:20:03 | pod-4 is OOMKilled. |
| 09:21:00 | Shankar, phone in hand: "Bhavesh says our prices are frozen and he's quoting blind. Are we down?" ("Quoting blind" means setting prices without seeing the market.) |
| 09:22:30 | pod-1 is OOMKilled. Kubernetes restarts pods (40 s plus Java start-up time). The bot crashes each new one. |
| 09:24:00 | Hari thinks Dhara's 2,400 messages a second may be the cause. |
| 09:26:00 | 3 of 4 pods keep crashing and restarting. About 70% of users see frozen or flashing screens. |
| 09:31:00 | Heap dump (a copy of the memory) from pod-3: one connection holds 1.62 GB. |
| 09:35:00 | pod-3 is restarted with an 8 GiB limit. Its memory grows at the same speed. |
| 09:41:00 | Naveen blocks the bot's IP address at the load balancer. Pods become stable. |
| 09:48:00 | Hotfix (quick fix): wildcard subscriptions are turned off. |
| 11:00:00 | Complaints: 380 "filled at a stale price" tickets, out of 4,100 limit orders placed between 09:17 and 09:41. |

### The war room

```plaintext
#inc-stream-open (created 09:18 by naveen.naidu)

[PagerDuty] TRIGGERED  #31  tvara-stream
  KubePodOOMKilled   namespace=stream  pod=tvara-stream-2  exit=137  restarts=1
  preceded by: StreamHeapHigh pod-2 heap 2.4 GiB/3 GiB (09:16:30)
  since: 09:17:41     assigned: naveen.naidu

naveen.naidu      09:18  I'm the incident lead. pod-2 OOMKilled at 09:17:41. 1,600 clients
                         reconnecting. Other pods are taking them. Heap on pod-4 is growing.
kumud.patil       09:18  Support says prices frozen, charts flat. Are orders still going through?
sahana.s          09:19  Orders are fine. Engine p99 is normal. This is market data only.
naveen.naidu      09:20  pod-4 OOMKilled. Two are down.
shankar.agarwal   09:21  Bhavesh says our prices are frozen and he's quoting blind. Are we down?
naveen.naidu      09:21  Trading is working. Seeing prices is not working, for most people.
shankar.agarwal   09:21  That's the same thing to a customer.
naveen.naidu      09:21  Yes. Working on it.
naveen.naidu      09:22  pod-1 OOMKilled. Restarted pods crash after about two minutes each.
hari.iyengar      09:24  Dhara went from 400 to 2,700 order msgs/s at the opening. More fills, more
                         book events, more messages out. This could be what multiplies it.
sahana.s          09:25  Engine shows 2,700 in, 6,000 book events out. That's what we tested.
hari.iyengar      09:25  We tested on a quiet afternoon. I'll compare each pod's heap with events.
naveen.naidu      09:26  3 of 4 pods keep crashing. pod-3 is alive with 2,900 clients.
                         I'm taking a heap dump from pod-3 before it goes.
nirmala.chawla    09:27  Are customers being filled at prices they can't see?
sahana.s          09:27  Filled from the true book, at their limits or better. They just can't
                         see the book. I'll get you numbers.
naveen.naidu      09:31  Heap dump is ready. Biggest item: ONE ChannelOutboundBuffer, 1.62 GB.
                         Channel c-7f3a. Its address is from a home internet provider.
naveen.naidu      09:32  One customer is holding 1.6 gigabytes of our prices. That's more market
                         data than we sell.
hari.iyengar      09:33  So it's not Dhara. Dhara is on pod-3 too and its buffer is 40 KB.
kumud.patil       09:34  Can we just give the pods more memory? 8 GiB limit?
naveen.naidu      09:35  Trying it on pod-3. If it gives us time, good.
kumud.patil       09:38  c-7f3a is subscribed to depth:*. ...that's my wildcard.
hari.iyengar      09:38  Your wildcard did exactly what it was built to do. The gateway didn't.
naveen.naidu      09:39  pod-3 heap is 3.9 GB and growing at the same speed. More memory = crash later.
naveen.naidu      09:41  Blocked the remote IP at the load balancer. c-7f3a is gone. Heaps are
                         levelling off.
sahana.s          09:48  Wildcard turned off in config. Nobody can subscribe to * now.
naveen.naidu      09:50  Damage reduced. Not solved. Keep the block until the gateway can say no.
```

Shankar's brass bell sat on his desk next to the jalebis, which nobody had eaten. Nobody rang it.

## 4 · Live debugging

The team rebuilds the events the next morning, one step at a time.

The next morning, Naveen rebuilt the events step by step for the post-mortem (the written review), with Hari and Kumud.

### Step 1 · Which pods, and how?

```plaintext
$ kubectl get pods -n stream
NAME              READY  STATUS     RESTARTS  AGE   LAST STATE
tvara-stream-1    1/1    Running    3         4m    OOMKilled (137) 09:22:30
tvara-stream-2    1/1    Running    4         3m    OOMKilled (137) 09:17:41
tvara-stream-3    1/1    Running    1         6m
tvara-stream-4    1/1    Running    3         2m    OOMKilled (137) 09:20:03
```

Exit code 137 means the operating system killed the process. The 3 GiB heap was full, and Java was cleaning memory again and again. Heap plus other memory went over the 4 GiB limit of the container.

Each pod's heap graph rose and dropped like the teeth of a saw, and each rise ended at 3 GiB.

### Step 2 · Where is the memory?

The gateway reports how much heap is held by messages waiting to be sent, added up per pod.

```plaintext
stream_outbound_retained_bytes{namespace="stream"} at 09:17:30
  pod-1   38 MB    pod-2   1.79 GB    pod-3   31 MB    pod-4   36 MB
```

Pod-2 has 1.8 GB of heap full of messages waiting to be written. Each other pod has only tens of megabytes, spread over about 1,600 clients. So the memory is not used by subscriptions or order books. It is data that the gateway has promised to send but has not sent.

### Step 3 · What kind of objects?

```plaintext
$ jcmd 1 GC.class_histogram | head -6      # pod-2 at 09:17:10
 num   #instances    #bytes     class name
   1:       98,412   1,236 MB   [B                     (pooled arena chunks, JSON)
   2:      488,577      47 MB   io.netty.channel.ChannelOutboundBuffer$Entry
   3:      488,610      31 MB   io.netty.buffer.PooledUnsafeHeapByteBuf
   4:      488,561      12 MB   io.netty.channel.DefaultChannelPromise
```

There are almost half a million waiting messages. Each has a buffer, a queue entry and a write promise (an object that reports when the write is done). Tvara chose to keep Netty's buffers on the heap, so heap dumps show everything.

- 6,000 events a second go in, and about 1,560 a second go out.
- After 110 seconds, the waiting list is 110 × 4,440 ≈ 488,000 messages.
- That matches what we see.

### Step 4 · Whose buffer?

The heap dump from pod-3 at 09:31 used 2.6 GB. It was opened in a heap analysis tool. The dominator tree (a list of which objects hold the most memory):

```plaintext
Dominator tree (retained size)
  io.netty.channel.ChannelOutboundBuffer   @ channel c-7f3a     1.62 GB   (62%)
  io.netty.util.internal.shaded...Pool     (allocator arenas)    0.31 GB
  com.tvara.stream.Registry                (2,900 subscriptions)  0.09 GB
  ...
channel c-7f3a: remote 203.0.113.0/24 (home ISP range), user-agent "python-websockets",
                subscriptions: [depth:*], connected 09:29:04
```

One connection, opened two minutes earlier, holds 1.62 GB. Its only subscription is `depth:*`.

### Step 5 · Is the socket really stuck?

```plaintext
$ kubectl exec tvara-stream-3 -- ss -tmi state established '( sport = :8443 )' | sort -k3 -n | tail -3
ESTAB  0   0         10.4.2.17:8443   10.4.0.9:51522   ...
ESTAB  0   1,248     10.4.2.17:8443   10.4.0.9:51877   ...
ESTAB  0   4,194,304 10.4.2.17:8443   203.0.113.44:40112 ... cwnd:66 rtt:38.1/2.4 send 20.1Mbps
                                       (Send-Q at the kernel's limit; every other socket near 0)
```

The bot's connection has 4 MB waiting in the operating system's send queue, which is the maximum. It sends at about the bot's line speed. Every other connection has almost nothing waiting.

TCP is doing its job: it won't send faster than the receiver can take. The system buffer is full, so everything else waits in the Java heap.

### Step 6 · Does the arithmetic match the clock?

- Sent to `c-7f3a`: 6,000 book events a second × 1.6 KB = **9.6 MB/s**.
- Received: 20 Mbit/s ÷ 8 = **2.5 MB/s**.
- Waiting data grows: 9.6 − 2.5 = **7.1 MB/s** of message content.
- Heap cost: each waiting message also has a buffer, an entry object and memory management extra. In total about **2×** the content, so **14.2 MB/s** of heap.
- Free space: the 3.0 GB heap already held about 1.1 GB of other data (the other 1,600 connections and the normal program). That leaves **1.9 GB**.
- Time until crash: 1,900 ÷ 14.2 ≈ **134 s**, or 2 minutes 14 seconds.

Pod-2 ran from 09:15:20 to 09:17:41: **2 minutes 21 seconds.** Our calculation is within 5%. Pod-4 crashed faster, 113 s after the bot arrived. It had already taken 400 of pod-2's clients, so it had less free space. This explanation fits every crash.

### Red herring 1: Dhara's quote flood

At 09:24 Hari suspected Dhara Liquidity. This was a natural idea:

- order messages had jumped from 400 to 2,700 a second at the opening;
- 2,400 of them were Dhara's;
- every fill creates book events;
- every book event goes out to thousands of screens.

The evidence said no.

1. **The engine was not under stress.** It got 2,700 inputs a second, and tests showed 20,000 a second per shard. Matcher p99 stayed at 40 µs. Order confirmation p99 at the API was 31 ms, inside its 50 ms target.
2. **The messages sent out were as planned.** 6,000 book events a second was the number Sahana had tested. The 290,000 messages a second to normal clients matched the plan.
3. **The heap grew on one pod at a time.** All four pods get every book event. So if Dhara's orders were the cause, all four would have grown together. Instead, the growth moved with the bot from pod to pod.
4. **Dhara's own connection was healthy.** Its price connection on pod-3 had 40 KB waiting. Dhara is in a data centre with a fast link.

**Dhara was not the cause.** Bhavesh suffered from the problem this morning; he did not create it. He set prices without seeing the market for 24 minutes. So he made the gap between his buy and sell prices wider. This cost him money, and it cost his customers too.

### Red herring 2: "the pods are too small"

At 09:35, under pressure, the team raised pod-3's memory limit to 8 GiB and its heap to 7 GiB. The idea sounded sensible: the pods were crashing from lack of memory, so give them more.

The heap graph answered within a minute: **the growth speed did not change.** It was still about 14 MB a second.

- The bot arrived at 09:35:52. By 09:39 the heap was at 3.9 GB.
- Free space was now about 7.0 − 1.1 = 5.9 GB.
- So the pod would crash in about 5,900 ÷ 14.2 ≈ 415 s, about **7 minutes** instead of 2.

Naveen's block at 09:41 happened first. The next week, the team repeated it in staging (a test environment) with the same bot behaviour. An 8 GiB pod crashed after 6 minutes 58 seconds.

More memory changed *when* it crashed, not *whether* it crashed.

> **Wait, why this?** *"Why not just give the gateway more memory? Memory is cheap, and an outage isn't."* — Kumud
>
> **Reasoning and trade-offs:**
> - **A queue with no limit will fill any amount of memory.** The queue grows at (send speed minus receive speed). If that is above zero and nothing stops it, a bigger heap only means a later crash. It takes 2 minutes at 3 GB, 7 at 7 GB, about an hour at 64 GB.
> - **A bigger heap costs everyone.** Java has more memory to clean, so its cleaning pauses get longer. All 1,600 clients on that pod feel them, not only the slow one. You pay this on every pod, all the time, just to survive one bad client.
> - **It hides the real decision.** Someone must decide what happens when a client can't keep up. You can drop its messages, jump to the latest one, or disconnect it. More memory doesn't decide this. It only delays it.
> - **When the other choice is better:** a short burst with a known maximum size. Suppose a client reconnects and needs the last 30 seconds again, at most 2 MB. Keeping it in memory is right, because the size has a limit.

### The root cause

At 11:30 Sahana wrote it down: **"`tvara-stream` queued unlimited bytes for any client that read slower than we wrote, and allowed any client to subscribe to everything."** Kumud added, in smaller writing: *"`depth:*` turned a slow reader into a huge flood of data."*

| Heap in use at OOM on pod-2 (3.0 GB) | Size | Share |
|---|---|---|
| `c-7f3a` waiting data (the bot) | 1.90 GB | 63% |
| The other 1,600 connections: buffers and subscription data | 0.45 GB | 15% |
| Normal program memory: books, registries, Netty memory pools | 0.65 GB | 22% |
| **Total** | **3.00 GB** | **100%** |

All 1.9 GB of free space was used by one connection.

**The zero-slippage question.** (Slippage means getting a worse price than expected.) At 11:00, support had 380 tickets saying "filled at a stale price". They came from 4,100 limit orders placed during the 24 minutes. Sahana replayed every one of them against the journal.

**Every fill was at its limit price or better.** Nobody got a worse price than they asked for.

What customers had seen was a frozen screen. It showed a price from 09:17 while the market kept moving. Some customers placed a limit buy at the price on their screen. They were filled at that limit, which was higher than the real market price by then.

Nirmala wrote her paragraph that afternoon. It was sent to every customer who complained, and to the regulator:

> *Between 09:17 and 09:41 on Monday, a fault in our price-streaming service stopped many customers' screens from updating. Order handling was not affected. Every order was matched against our live order book at the moment we received it, and every fill was at the customer's limit price or better. Some customers set limits based on a price on their screen that was out of date. We have changed our app to show the age of every price and to grey out prices that are not current, and we have fixed the fault.*

It was ninety-two words. Shankar read it twice and said, "That's the first time I've understood what 'Not a paisa worse' really promises."

## 5 · The two-phase fix

Phase A is a quick block. Phase B puts limits and repair rules on every stream.

> [!IMPORTANT]
> Limit every queue, and decide in advance what happens when it's full.

### Phase A · Stop the bleeding

| Time | Action | Side effect or debt it creates |
|---|---|---|
| 09:41 | Block the bot's IP at the load balancer | Only a temporary block: the next hobby user has a different IP |
| 09:48 | Turn off `*` subscriptions in config | The operations dashboard goes blank until it gets an internal feed |
| 10:30 | Check `isWritable()`: stop queuing for a connection that can't take more. Close it with code 1008 if this lasts over 5 s or it misses over 256 messages. Keep Netty's default 32/64 KiB water marks | Customers on weak mobile networks are disconnected instead of served slowly |
| 10:45 | App remote config: reconnect with exponential backoff (waits that double) from 1 to 30 s, with full jitter (random wait) | Normal users take longer to return after a gateway restart |
| 11:30 | 4 → 8 gateway pods | About $1,900 a month more (illustrative) |

This is the 10:30 hotfix. It is rough. A slow client misses updates without being told, for up to 5 seconds. Then it is disconnected and subscribes again to get a new snapshot. But it can no longer crash a pod.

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

Close code 1008 comes from RFC 6455 (the WebSocket standard). It is the general "message breaks a rule" code, which is an honest description. The 10:45 reconnect change was sent to every app through remote config (settings the app downloads):

```json
{ "ws_reconnect": { "base_ms": 1000, "cap_ms": 30000, "jitter": "full" } }
```

The app now waits a random time between 0 and min(30 s, 1 s × 2^attempt) before each retry. At 09:17:41, 1,600 clients had all come back in the same second and overloaded the other pods.

This is called a "thundering herd". Robinhood's founders said a similar effect added to their March 2020 outage. Many clients reconnecting after a small failure can do more damage than the failure itself.

### Phase B · The permanent fix

Sahana set aside three weeks. Sahana's question from Chapter 1 was still on the whiteboard: **"Who decides the order?"** Under it, Hari wrote the design goals and a new line: *"Who decides what a slow reader gets?"*

**Design goals:**

1. **No client can harm another.** Every queue has a limit per client. The gateway decides in advance what happens when it is full.
2. **Every stream can find and repair missing messages.** Sequence numbers, snapshots and heartbeats on every subscription.
3. **People get conflated prices, with their age.** A screen never shows an old price without saying so.
4. **Nobody subscribes to everything.** There are limits per connection and per account. Internal tools read an internal feed.

**1. `tvara-md` gives a sequence number per stock (`md_seq`).** It reads the engine's numbered outputs, keeps each book, and marks every change with that stock's next `md_seq`. It sends deltas (only the changes) to each gateway over one TCP stream.

It also sends a full snapshot of every book every 5 s. So a restarted gateway can rebuild in at most 5 s without asking anyone.

**2. State for each client and subscription in `tvara-stream`.**

- Each connection has one limited queue: **512 messages or 256 KB**, whichever comes first.
- **L1 subscriptions use a "latest value" slot.** A new best bid or offer replaces the old one in the slot. The gateway sends it at most every 250 ms. Values in between are dropped on purpose. The [market-data page](#fin-trading-anatomy/h-market-data-the-prices-everyone-reads) explains conflation, so we won't repeat it here.
- **Depth subscriptions get deltas** with `md_seq`. If the connection's queue is full, the gateway removes that subscription's waiting deltas and sends a `stale` message. When the connection can take data again, it sends a new snapshot.
- **Clients that stay slow** (can't take data for over 30 s) are closed with code 1008. NATS (a messaging system) does the same, according to its documentation: if the server can't finish writing to a client in time, it closes the connection.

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

**3. Message formats.** Prices are in paise, so no decimal (floating point) numbers are ever used.

```json
{"t":"d","s":"KESARAGRO","q":1834421,"b":[[21150,300]],"a":[[21160,0]]}
{"t":"h","s":"KESARAGRO","q":1834421}
{"t":"stale","s":"KESARAGRO"}
```

A delta (`"t":"d"`) lists the bid and ask levels that changed. A quantity of 0 removes the level. Binance (a large crypto exchange) documents the same rule for its depth stream.

A heartbeat (`"t":"h"`) is sent every second for each subscription, with the latest `md_seq`. So the app can tell a quiet stock from a broken connection. The app turns a price grey if no delta or heartbeat has confirmed it for 3 s. It always shows how old the price is.

**4. Repairing gaps in the app.** If a delta's `q` is not the last one plus 1, the app knows that it missed something.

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

Binance documents the same method for keeping a local copy of an order book:

1. Hold new messages aside.
2. Get a snapshot.
3. Throw away messages that are already in the snapshot.
4. Apply the rest.
5. Start again if there is a gap.

Coinbase's feed documentation says the same idea: if a sequence number is more than one higher than the last, a message was lost. For small gaps, the gateway keeps the last 30 seconds of deltas for each stock (a ring). It answers `resend from..to`, so most gaps never need the REST endpoint.

**5. Limits.**

- 50 subscriptions per connection.
- 3 connections per account.
- 10 control messages a second per connection. (Binance, for comparison, documents 5 incoming messages a second per connection.)
- **No wildcards**.

The operations dashboard moves to an internal feed in DC1 that the public gateway does not offer.

> **Wait, why this?** *"Why conflate? I pay for this feed. I want every tick."* — Bhavesh
>
> **Reasoning and trade-offs:**
> - **People can't read every change.** A screen that changes 15 times a second is impossible to read. Sending the latest value every 250 ms shows the current price, which is what a person acts on. It drops prices in between that nobody could have used.
> - **Conflation makes the limit safe.** A latest-value slot holds one item per subscription, however fast the book changes. So a slow phone can't build up a queue of L1 updates at all.
> - **Professionals get every message.** Dhara's systems read every delta with `md_seq`, and fill gaps from the ring and snapshots. Later they get a separate feed inside the venue.
> - **The cost:** two code paths, and a rule that everyone must remember.
> - **When the other choice is better:** anything that counts every change must never use the conflated path. This covers traded volume, candles (price charts), surveillance (watching for misuse) and stop orders. These always read the full stream.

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

A subscription's states, as the gateway sees them:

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

And a client repairing a gap:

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

**Results.** Messages sent out after the change:

- Watchlist L1, conflated: measured **2.6 messages a second per stock** × 12 stocks × 4,500 sessions = 140,400 messages a second × 180 B = **25.3 MB/s**.
- Depth deltas: 2,000 sessions × 40 a second = 80,000 messages a second × 60 B = **4.8 MB/s**.
- Total: **220,400 messages a second, 30.1 MB/s, about 241 Mbit/s**, down from 645.

**Test run, three weeks later.**

- 12,000 simulated connections, 300 of them slowed to 64 kbit/s.
- An opening burst of 6,000 book events a second for 10 minutes.
- Maximum heap **1.3 GB per pod**, **0 OOMs**.
- All 300 slow clients were marked `stale` and recovered with a snapshot.
- Delay from engine to screen in the same region: **p50 12 ms, p95 25 ms, p99 38 ms**, inside the 100 ms target.

Hari added one automatic test to CI (the checks that run on every code change). The team calls it "the hobbyist". A test client subscribes to 50 books and reads at 64 kbit/s. It must never raise any pod's heap by more than 30 MB.

## 6 · Wait, why this? Rapid-fire questions

These questions cover WebSockets, price updates and sequence numbers.

### Q1. Why WebSockets, not server-sent events or long polling?

*Asked by Kumud.*

**Reasoning and trade-offs:** A price app subscribes and unsubscribes all the time as the user changes screens. So it needs to send messages back on the same connection.

- WebSockets send in both directions, support binary data, and have built-in Ping and Pong messages to check the other side is alive (RFC 6455).
- Long polling (a request the server holds open until there is news) is still polling. It would bring back the thread problem from the overload.
- Server-sent events (SSE) are simpler: one direction only, normal HTTP, work well with proxies, and browsers reconnect automatically. But subscribing would need a separate REST call, and binary data is not supported.
- SSE is better for one-way streams with few messages, such as order status or account alerts. There, being simple is worth more than sending back.

### Q2. Isn't conflation hiding prices from customers?

*Asked by Nirmala.*

**Reasoning and trade-offs:** It hides only prices in between that a person could not have used. If the best sell price changes five times in 250 ms, the screen shows the last one.

- It never hides the current price.
- Every message now has its age, so the customer always knows how new a number is.
- Orders are never matched against a screen. They meet the true book at their sequence number.
- So conflation can make a screen up to 250 ms late, but it can't make a fill worse.

Nirmala's test was: can she explain it to the regulator in one paragraph? She could. A full stream is better for regulatory and audit (official checking) records, and for anything that counts. Those read every delta.

### Q3. Why sequence numbers per symbol, not per connection?

*Asked by Hari.*

**Reasoning and trade-offs:** A gap must be repaired from somewhere, and you repair one book at a time: a snapshot of KESARAGRO with its `md_seq`.

- A number per connection tells you that a message is missing, but not which book is now wrong. So the client would have to reload everything it watches.
- With numbers per stock, every gateway, the ring and the snapshot API agree on the position in each book. So "resend from 1834421" means the same everywhere.
- The cost is one counter per stock in `tvara-md`, which is almost nothing.
- A number per session is still useful *as well*, to find lost messages on one connection. FIX (the standard trading protocol) does exactly that.
- Only a number per connection is enough for a feed with one stream, such as a private order-status channel.

### Q4. Why not push prices through a CDN?

*Asked by Shankar.*

**Reasoning and trade-offs:** A CDN (servers around the world that keep copies of files) is excellent for things that many people ask for. Examples are images, scripts and a delayed price page. A live order book is not like that.

- It changes thousands of times a second.
- Each client subscribes to its own set of books.
- A price that is half a second old is the wrong price.

Keeping it at the CDN would mean very short storage times, so every request still reaches your server. Or it would mean old prices, which is the problem we are solving. Relays close to users (servers that hold open connections and pass messages on) are a different idea and come much later in this story.

CDNs are best for delayed or saved data: prices delayed by 15 minutes, end-of-day charts and old price history.

## 7 · The cliffhanger

A few calm weeks pass. Then the next warning appears on a screen.

**Four weeks later. Year 1, Month 10. A Friday, 17:20. Still Bandra-Kurla Complex.**

The gateway has not run out of memory since. "The hobbyist" test has caught two repeat bugs in CI. Dhara is now by far Tvara's biggest client, with one account for each business sector it trades.

Hari is reading the engine dashboards, the way some people read the news.

```plaintext
ENGINE · Match v2 · shard-2 · last 4 weeks
  orders in (peak minute):   2,700/s → 6,900/s
  young GC:                  every 3.1 s   p99 pause 22 ms   max 180 ms
  allocation rate:           1.1 GB/s
  risk: accounts row lock wait (p99)   31 ms   top row: 7700412 (Dhara, CHAKRAEV desk)
```

He reads the allocation rate (how fast the program creates new objects) twice. The engine creates 1.1 GB a second of objects that are soon thrown away. He once called this engine "fine at 50 orders a second".

The longest memory-cleaning pause is 180 ms. And on the risk line, the account row of Dhara's CHAKRAEV desk waits 31 ms at p99 for its own lock.

He writes a note to himself: *"Allocation is latency. Who did I say would optimise this?"* (He means that creating objects causes delay.)

Across the room, Shankar is standing on a chair.

"Tvara Shunya!" he announces. "**Zero brokerage, for the first million accounts.** (Brokerage is the fee for each trade.) Launches Monday. The adverts start tonight." He waves his phone. "And you've all seen this small electric vehicle maker, Chakra EV? CHAKRAEV? It's all over social media. Everyone's talking about it. Good for trading volume."

Naveen looks at the brick, then at Hari's screen. "A million new accounts," he says, "and a meme stock." (A meme stock is one that becomes popular on social media.)

Bhavesh Mehta, on speaker for the weekly client call, laughs. "Your p99 is my spread, Shankar. Make sure it stays small."

Hari closes his note without saving it. He already knows what it says.

**→ Next: [Chapter 3 · Stop the World](#sc-s4-c3)**

## The maths, step by step

This section works out polling load, the slow client and memory use.

**1. The polling time.**

- Watchlists: 4,500 ÷ 2 s = 2,250 RPS.
- Depth: 2,000 ÷ 1 s = 2,000 RPS.
- Plus orders 400 and other 350: **5,000 RPS**.
- Price requests are 4,250 ÷ 5,000 = **85%**.
- Reads 4,600, writes 400: **11.5 : 1**.

**2. Little's law on the API.**

- 6 pods × 200 threads = 1,200 requests in progress.
- At 5,000 RPS, the average request must finish in 1,200 ÷ 5,000 = **0.24 s**, or the queue grows without limit.
- Depth responses under load took longer, so the queue did grow.

**3. WebSocket messages before the fix.**

- L1: 4,500 sessions × 60 messages a second = 270,000 × 180 B = **48.6 MB/s**.
- Depth: 2,000 × 10 snapshots a second = 20,000 × 1.6 KB = **32 MB/s**.
- Total: 290,000 messages, 80.6 MB/s × 8 = **644.8 Mbit/s**, about 161 Mbit/s for each of 4 pods.

**4. The bot.**

- Sent: 6,000 × 1.6 KB = 9.6 MB/s.
- Received: 20 Mbit/s ÷ 8 = 2.5 MB/s.
- Waiting data grows 7.1 MB/s, and heap grows about 2× that = **14.2 MB/s**.
- Free space 3.0 − 1.1 = 1.9 GB.
- 1,900 ÷ 14.2 = **134 s**. We saw 141 s.

**5. The 8 GiB "fix".** Heap 7 GB, free space 7.0 − 1.1 = 5.9 GB: 5,900 ÷ 14.2 = **415 s, about 7 minutes**.

**6. Who used the heap at the crash.**

- Total: 1.90 + 0.45 + 0.65 = 3.00 GB.
- Bot: 1.90 ÷ 3.00 = 63%.
- Other connections: 0.45 ÷ 3.00 = 15%.
- Normal program: 0.65 ÷ 3.00 = 22%.

**7. Messages after the fix.**

- L1: 2.6 × 12 × 4,500 = 140,400 × 180 B = 25.27 MB/s.
- Depth: 2,000 × 40 = 80,000 × 60 B = 4.8 MB/s.
- Total **220,400 messages a second**, 30.07 MB/s × 8 = **240.6 Mbit/s**.
- Saving: (645 − 241) ÷ 645 = **63%**.

**8. Most waiting memory possible, now limited.**

- 256 KB per connection × about 812 connections per pod (6,500 ÷ 8) = **208 MB** per pod.
- This is true even if every client stopped reading at once.
- Before the fix, the only limit was the crash of the pod.

**9. Many reconnects at once.**

- Fixed 1 s retry: 1,600 clients arrive in about **one second**.
- Full jitter over 1 to 30 s: 1,600 ÷ 29 ≈ **55 a second**.

**10. Journal and cost.**

- 4.5M inputs × 64 B = 288 MB, about **0.3 GB a day**.
- Cost per account: $38,000 ÷ 180,000 = **$0.21 a month** (illustrative), down from $0.75.

## In plain English

The same problem is told with the lunch box carriers of Mumbai.

Think of the dabbawalas of Mumbai, who deliver lunch boxes (tiffins). One team collects hundreds of tiffins from homes and takes them to offices on a fixed schedule. Suppose the lift in one office building is broken, and its tiffins pile up in the lobby.

If the dabbawala waits until every tiffin goes upstairs, all his other deliveries wait. A thousand other lunches arrive cold.

So he doesn't wait. He leaves a note at the desk: "your tiffins are delayed; collect the fresh one at 2 p.m." He continues his round and brings a fresh one later. Tvara's gateway now works like this.

One slow reader gets a `stale` note and a new snapshot later. Every other client gets lunch on time. And nobody can order a copy of every tiffin in the city.

**Where the comparison stops working:** a tiffin can wait an hour and still be lunch. A price becomes old in seconds. So the "fresh one later" must be a completely new snapshot, not the old messages delivered late.

Also, you can see that a lobby floor is limited. A gateway's memory seems to have no limit, until it is full.

## Edge cases and exceptions

These cases show where limited queues still need thought.

- **Mobile networks look like slow readers.** A phone in a lift can't take data for some seconds. Some honest customers will see `stale`, and a few will be disconnected after 30 s. The app must reload quickly, so the user does not notice.
- **Many snapshot requests at once.** If a gateway restarts, thousands of clients reload together. Snapshots must come from memory (the gateway's copy or `tvara-md`'s cache), never from PostgreSQL. These reloads need jitter too.
- **The ring only covers 30 seconds.** A client that is offline longer always needs a full snapshot. A client offline for hours on a busy book may need several tries, if the book changes faster than it can load.
- **Conflated data must never be used for counting.** Candles, volume, stop orders and surveillance read the full stream. If you mix them up, a stop order can miss its trigger price.
- **Heartbeats prove the data is current, not that it is correct.** A heartbeat says "nothing has changed since 1834421". If the gateway's own copy were wrong, heartbeats would confirm the wrong book.
- **Someone can get around per-account limits with more accounts.** Three connections per account does not stop a person with ten accounts. Limits per IP address and alerts for unusual behaviour help. Nothing makes it impossible.
- **Phase A's skip-and-close drops updates for up to 5 s without telling anyone.** Phase B sends a clear `stale` message instead. Customers can trust that version.

## How to use this in an interview

Use this section to practise explaining live price feeds in an interview.

This is the "design how prices are pushed out" part of any exchange, trading app or live-scores interview. Interviewers want to hear how you handle a slow reader before they ask.

**Things to say:**

1. "Push, don't poll. Polling costs a full request per screen each time, and most responses say that nothing changed."
2. "Every client gets a limited queue. I decide in advance what happens when it is full: conflate, drop to a snapshot, or disconnect. TCP flow control protects the client, not my memory."
3. "Every stream has a sequence number per stock, heartbeats and a snapshot endpoint. So clients find gaps and repair them, and I don't need to keep data for them."
4. "People get conflated prices with their age. Anything that counts gets the full stream."
5. "Reconnects use exponential backoff with jitter. Otherwise a gateway restart makes our own clients overload us."

| Red flag | Strong answer |
|---|---|
| "Just scale the gateway" | Scaling adds pods, but one unlimited client still crashes each one. Limit the queue first |
| "TCP will handle backpressure for us" | TCP stops the connection, and the waiting data moves into your program. Check `isWritable()` and act. (Backpressure means slowing the sender) |
| "Send the full book every time" | Send one snapshot, then deltas with sequence numbers. Send snapshots again only for gaps |

**Bar-raiser follow-up (a harder question):** *"A gateway pod restarts at the opening. Its 800 clients reconnect and each subscribes again to 20 depth books. What load does that put on your snapshot path, and how do you stop it becoming the next outage?"*

**Answer:** That is 800 × 20 = 16,000 snapshots of about 1.6 KB each, about 26 MB, all wanted at once. I use three protections.

1. Jitter: spread over 1 to 30 s, it is about 550 snapshots a second, which is very easy.
2. Serve snapshots from memory: `tvara-md` rebuilds every book every 5 s, so the snapshot API reads a saved copy, never the database.
3. Limit the rate per connection (say 5 snapshots a second), and send the snapshot over the WebSocket itself. That is one connection, not 20 REST calls.

Then I test it by restarting a pod during a simulated market opening.

## Mini-challenges

Try these problems to check you understand queues and reconnects.

> **Mini-challenge:** Suppose the hobby user had a slower 4 Mbit/s line instead of 20 Mbit/s. The `depth:*` wildcard still sends 9.6 MB/s. Waiting messages still use about 2× their size in heap, and the pod has the same 1.9 GB free. How long until the pod crashes, compared with 134 s on the 20 Mbit/s line?

<details><summary>Answer</summary>

A 4 Mbit/s line receives 4 ÷ 8 = **0.5 MB/s**.

- Waiting content grows at 9.6 − 0.5 = 9.1 MB/s.
- At about 2× extra, heap grows **18.2 MB/s**.
- Free space is 1.9 GB = 1,900 MB.
- Time until crash: 1,900 ÷ 18.2 ≈ **104 s**, about 1 minute 44 seconds.

That is only 30 seconds faster than the 20 Mbit/s case, which is surprising. The send rate, 9.6 MB/s, matters most. The receive rate hardly matters when it is much lower.

Even a client on a fast 50 Mbit/s line (6.25 MB/s) would leave 3.35 MB/s waiting and crash the pod in under 5 minutes. A queue with no limit plus a stream with no speed limit fails for almost everyone outside the data centre.

</details>

> **Mini-challenge:** Before the fix, 2,000 depth sessions each got 10 full snapshots a second of 1.6 KB. After it, each gets 40 deltas a second of 60 B. Calculate both amounts of data sent out. Why does the client get *more* messages but many fewer bytes? When would deltas stop being cheaper than snapshots?

<details><summary>Answer</summary>

- Before: 2,000 × 10 = 20,000 snapshots a second × 1.6 KB = **32 MB/s**.
- After: 2,000 × 40 = 80,000 deltas a second × 60 B = **4.8 MB/s**, 85% less.

There are four times more messages, because the client now sees every change instead of one combined picture every 100 ms. So its copy of the book is more accurate. There are many fewer bytes, because a delta holds only the levels that changed, usually one or two, not all 20 levels on both sides.

Deltas stop being cheaper when almost every level changes in every update. A 1.6 KB snapshot covers 20 levels on two sides. So when a delta needs about 27 levels of 60 B, it is as big as the snapshot.

This happens when one very large order moves through many prices. Then the gateway may simply send a snapshot.

</details>

> **Mini-challenge:** When pod-2 crashed, its 1,600 clients all reconnected after exactly 1 s. With the new backoff, suppose their reconnects are spread evenly between 1 and 30 s. About how many reconnects per second do the other pods get in each case? Why does this matter for more than just the rate?

<details><summary>Answer</summary>

- Fixed retry: all 1,600 arrive within about **one second**, about 1,600 a second. Each wants a secure connection setup (TLS handshake), a login check, 12 to 50 subscriptions and snapshots.
- Spread evenly over 29 seconds (1 to 30 s): 1,600 ÷ 29 ≈ **55 a second**.

The rate matters because a working pod spends CPU on connection setup and snapshots instead of sending prices. So its own clients fall behind and may become stale. But timing matters even more.

With a fixed wait, every client that fails *again* comes back in the same second again, so the flood repeats. Jitter breaks this pattern. Waits that double mean that clients who keep failing try less often. Then a small failure stays small.

</details>

## Check your understanding

1. **What does Netty's `isWritable()` tell you, and what are its default thresholds?**

<details><summary>Answer</summary>

It returns false when the bytes waiting on a connection are more than the high water mark, 64 KiB by default. It returns true again when they fall below the low mark, 32 KiB. It only warns; it does not stop anything.

Netty does not stop a program that keeps writing. Tvara's first gateway never checked it, so the queue grew without limit.

</details>

2. **Name the four things every Tvara market-data stream now carries or offers, and what each is for.**

<details><summary>Answer</summary>

- A sequence number per stock, to find gaps.
- Heartbeats every second, so a quiet book looks different from a broken connection.
- A snapshot (over the stream or from `GET /v1/depth`) with its own sequence number, to rebuild after a gap.
- Gap repair: a 30-second ring for small gaps, and a snapshot reload for large ones.

Together they let every stream recover without unlimited memory.

</details>

3. **What happens if a client receives delta 1834423 when its book is at 1834420?**

<details><summary>Answer</summary>

It finds a gap, because 1834423 is not 1834420 + 1. It holds 1834423 aside and asks the gateway to send 1834421 to 1834422 again from its 30-second ring. If they arrive, it applies them in order, then the held one.

If the gap is too old for the ring, or a `stale` message arrives, it gets a snapshot. It throws away held deltas that the snapshot already contains, and applies the rest.

</details>

4. **What happens if a watchlist symbol doesn't trade or change for 10 seconds?**

<details><summary>Answer</summary>

No deltas are sent, but a heartbeat arrives every second with the stock's latest sequence number. The app sees each heartbeat and knows its price is still current. It keeps the price in full colour and shows its age.

Without heartbeats, a quiet book and a broken connection would look the same. The app would then turn a perfectly good price grey after 3 seconds.

</details>

5. **You're building the engine that triggers customers' stop-loss orders. Would you feed it from the conflated L1 stream or the lossless delta stream, and why?**

<details><summary>Answer</summary>

The full stream, with no doubt. Conflation drops prices in between, and a stop order's trigger price may be one of them. Suppose the price touches ₹198.00 for 80 ms between two conflated updates.

Then a stop at ₹198.00 never fires. Anything that counts or reacts to every change (stops, candles, volume, surveillance) must read every delta. Conflation is only for screens.

</details>

6. **Tvara wants to push "your order filled" notifications to the app. Would you choose WebSockets or server-sent events, and why?**

<details><summary>Answer</summary>

Server-sent events are a strong choice.

- Notifications go one way, are few, and are for one user.
- SSE runs over normal HTTP, browsers reconnect automatically, and it passes through proxies easily.
- No subscribe messages are needed.

If the app already has a WebSocket open for prices, it is also reasonable to use that and save a connection. A separate WebSocket only for notifications would be extra work for no benefit.

</details>

7. **Quick calculation: after the fix, what is total market-data egress in Mbit/s, and by what percentage did it fall from 645 Mbit/s?**

<details><summary>Answer</summary>

- L1: 2.6 × 12 × 4,500 = 140,400 messages a second × 180 B = 25.27 MB/s.
- Depth: 80,000 × 60 B = 4.8 MB/s.
- Total: 30.07 MB/s × 8 = **240.6 Mbit/s, about 241**.

The fall is (645 − 241) ÷ 645 = 404 ÷ 645 ≈ **63%**. Depth books are also more accurate, and every price shows its age.

</details>

8. **Quick calculation: with 8 pods sharing 6,500 connections and a 256 KB bound per connection, what is the most memory queued messages can use on one pod?**

<details><summary>Answer</summary>

6,500 ÷ 8 ≈ 812 connections per pod. 812 × 256 KB = 207,872 KB, **about 208 MB**, even if every client stopped reading at the same moment. With about 2× object overhead it is still under half a gigabyte, well inside a 3 GB heap.

Before the fix, one client alone could use 1.9 GB.

</details>

## Key takeaways

- **Limit every queue, and decide in advance what happens when it is full.** Conflate, drop to a snapshot, or disconnect. "Grow until the pod crashes" is also a decision, just a bad one.
- **More memory changes when, not whether.** A queue with no limit will fill any heap.
- **TCP protects the receiver, not you.** When a reader is slow, the waiting data moves into your program, unless your code checks `isWritable()`.
- **Every stream needs sequence numbers, heartbeats, snapshots and gap repair.** Then clients can repair themselves, and you don't need to keep data for them.
- **Conflate what people read. Never conflate what money depends on.** Screens get the latest value with its age. Stops, candles and surveillance get every delta.
- **Retries need jitter.** If all clients reconnect at the same moment, one dead pod can overload the others.
- **A frozen screen is not an old-price trade.** The book was right and the screen was old. Say so in one paragraph, and show the age of every price.

## What next?

- **Next:** [Chapter 3 · Stop the World](#sc-s4-c3). Tvara Shunya brings a million accounts, a meme stock brings 38,000 orders a second, and the garbage collector (Java's memory cleaner) starts to control the delay.
- **Deep dive:**
  - [Slow desktops back up the price server](#perf-m08/h-q377-slow-desktops-back-up-the-price-server)
  - [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets)
  - [Backpressure](#sd-resilience/h-backpressure)
  - [Connection management at 15 million sockets](#sd-case-chat/h-deep-dive-1-connection-management-at-15-million-sockets)
- **Challenge the team:**
  - Tvara disconnects a client that can't take data for 30 s. What is the right number for a normal phone user, for a market maker, and for a regulator's audit feed? Should they even share a gateway?
  - Kumud's wildcard was harmless inside the data centre and very harmful outside it. Which of your internal-only features could reach the public internet if one hidden name were found?
- **Jump to season:** [Season 1 · Haat](#sc-s1-c1) · [Season 2 · Chitra](#sc-s2-c1) · [Season 3 · Sangam](#sc-s3-c1) · [Season 5 · Kosh](#sc-s5-c1) · [The series map](#sc-story)

## Sources

- Binance, WebSocket Streams (local order book procedure, connection limits): https://github.com/binance/binance-spot-api-docs/blob/master/web-socket-streams.md
- Coinbase Exchange, WebSocket feed overview (sequence numbers and gaps): https://docs.cdp.coinbase.com/exchange/websocket-feed/overview
- IETF, RFC 6455: The WebSocket Protocol (Ping and Pong, close codes): https://www.rfc-editor.org/rfc/rfc6455
- Netty, `WriteBufferWaterMark` source (default water marks and writability): https://raw.githubusercontent.com/netty/netty/4.1/transport/src/main/java/io/netty/channel/WriteBufferWaterMark.java
- Netty 4.1 API, `WriteBufferWaterMark`: https://netty.io/4.1/api/io/netty/channel/WriteBufferWaterMark.html
- NATS documentation, Slow Consumers: https://docs.nats.io/running-a-nats-service/nats_admin/slow_consumers
- Robinhood, "An update from Robinhood's founders" (March 2020 outage and the thundering herd): https://robinhood.com/us/en/newsroom/an-update-from-robinhoods-founders/
